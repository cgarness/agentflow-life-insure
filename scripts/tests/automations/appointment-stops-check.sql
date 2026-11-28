-- Run after appointment-stops-native.ts. Confirms from the database what the worker recorded for the two stop checks:
-- the texts handed to the provider for each lead, the reminder record's rows, and the stop rule's end the move back kept
-- on the older run. The counts match the native script's: no hour-before text for T where the stop held (leads 121, 122
-- and 127), and one where it did not, the known gaps pinned until an approved fix (leads 123 to 126). Then drops the
-- fixture's test-only functions.
\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.cid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('aacc0000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.ok(passed boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Reminder stop checks: %', message; END IF;
END $$;
-- The lead's runs on the automation by booking, r1 first.
CREATE FUNCTION pg_temp.ords(lead_n int) RETURNS TABLE(run_id uuid, ord bigint) LANGUAGE sql STABLE AS $$
  SELECT r.id,row_number() OVER (ORDER BY r.event_id,r.id) FROM private.automation_runs r
  WHERE r.organization_id=pg_temp.cid(1) AND r.workflow_id=pg_temp.cid(70) AND r.contact_id=pg_temp.cid(lead_n)
$$;
-- The texts handed to the provider for the lead, in order: the step, the run, and the message's state.
CREATE FUNCTION pg_temp.texts(lead_n int) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(string_agg(m.node_id||':r'||o.ord||':'||m.state,', ' ORDER BY m.authorized_at,m.id),'none')
  FROM private.automation_messages m JOIN pg_temp.ords(lead_n) o ON o.run_id=m.run_id
  WHERE m.organization_id=pg_temp.cid(1)
$$;
-- The record's rows for the lead's appointment: step @ time (T is where the appointment stands now) # attempt : run.
CREATE FUNCTION pg_temp.record(lead_n int) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(string_agg(g.node_id||'@'||CASE WHEN g.starts_at=a.start_time THEN 'T' ELSE 'other' END||'#'||g.attempt
      ||':r'||o.ord,', ' ORDER BY g.given_at,g.attempt),'none')
  FROM private.automation_given_steps g
  JOIN public.appointments a ON a.organization_id=g.organization_id AND a.id=g.appointment_id
  JOIN pg_temp.ords(lead_n) o ON o.run_id=g.run_id
  WHERE g.organization_id=pg_temp.cid(1) AND g.workflow_id=pg_temp.cid(70) AND a.contact_id=pg_temp.cid(lead_n)
$$;
-- How the lead's first run ended, with the stop rule's end it keeps.
CREATE FUNCTION pg_temp.first_run(lead_n int) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT r.status||':'||coalesce(r.reason,'-')||coalesce(' (kept: '||r.replaced_stop_reason||')','')
  FROM private.automation_runs r JOIN pg_temp.ords(lead_n) o ON o.run_id=r.id WHERE o.ord=1
$$;
DO $$
DECLARE n int;
BEGIN
  -- Check 1: an earlier qualifying reply, then a later one that became the latest on record.
  FOREACH n IN ARRAY ARRAY[121,122] LOOP
    PERFORM pg_temp.ok(pg_temp.texts(n)='t24:r1:accepted' AND pg_temp.record(n)='t24@T#1:r1'
        AND pg_temp.first_run(n)='stopped:Verified reply received',
      'lead '||n||', the earlier reply recorded as it arrived: only the day-before text for T: '||pg_temp.texts(n)||' / '
        ||pg_temp.record(n)||' / '||pg_temp.first_run(n));
  END LOOP;
  PERFORM pg_temp.ok(pg_temp.texts(123)='t24:r1:accepted, t1:r1:accepted' AND pg_temp.record(123)='t24@T#1:r1, t1@T#1:r1'
      AND pg_temp.first_run(123)='completed:Verified provider receipt',
    'lead 123, the earlier reply recorded late (known gap): the first run was carried on at T and gave the hour-before text: '
      ||pg_temp.texts(123)||' / '||pg_temp.record(123)||' / '||pg_temp.first_run(123));
  -- The reply watermark holds one time, the later reply's: for lead 121 after its first run ended with the earlier reply,
  -- and for leads 122 and 123 after the move to the other time started their second run.
  PERFORM pg_temp.ok((SELECT m.latest_reply_at FROM private.automation_reply_watermarks m WHERE m.organization_id=pg_temp.cid(1)
      AND m.contact_type='lead' AND m.contact_id=pg_temp.cid(121))>(SELECT r.ended_at FROM private.automation_runs r
      JOIN pg_temp.ords(121) o ON o.run_id=r.id WHERE o.ord=1),
    'lead 121: the reply watermark holds only the later reply');
  FOREACH n IN ARRAY ARRAY[122,123] LOOP
    PERFORM pg_temp.ok((SELECT m.latest_reply_at FROM private.automation_reply_watermarks m WHERE m.organization_id=pg_temp.cid(1)
        AND m.contact_type='lead' AND m.contact_id=pg_temp.cid(n))>(SELECT e.occurred_at FROM private.automation_runs r
        JOIN pg_temp.ords(n) o ON o.run_id=r.id JOIN private.automation_events e ON e.organization_id=r.organization_id
          AND e.id=r.event_id WHERE o.ord=2),
      'lead '||n||': the reply watermark holds only the later reply');
  END LOOP;
  -- Check 2: a stop the move back found on an older run, and another worker at the final send decision.
  FOREACH n IN ARRAY ARRAY[124,125,126,127] LOOP
    PERFORM pg_temp.ok(pg_temp.first_run(n)='stopped:Appointment was rescheduled (kept: Contact was reached)',
      'lead '||n||': the move back kept the stop rule''s end on the older run: '||pg_temp.first_run(n));
  END LOOP;
  FOREACH n IN ARRAY ARRAY[124,125,126] LOOP
    PERFORM pg_temp.ok(pg_temp.texts(n)='t24:r1:accepted, t1:r2:accepted' AND pg_temp.record(n)='t24@T#1:r1, t1@T#1:r2',
      'lead '||n||', the final send decision before the move back committed (known gap): the hour-before text went out: '
        ||pg_temp.texts(n)||' / '||pg_temp.record(n));
  END LOOP;
  PERFORM pg_temp.ok(pg_temp.texts(127)='t24:r1:accepted' AND pg_temp.record(127)='t24@T#1:r1'
      AND (SELECT s.reason FROM private.automation_steps s JOIN pg_temp.ords(127) o ON o.run_id=s.run_id
        WHERE o.ord=2 AND s.node_id='t1')='Stopped by a stop rule for this appointment time',
    'lead 127, the move back processed first: the hour-before text was skipped for the older run''s stop: '
      ||pg_temp.texts(127)||' / '||pg_temp.record(127));
  -- No text for any other time, and nothing for these leads outside this automation.
  PERFORM pg_temp.ok(NOT EXISTS (SELECT 1 FROM private.automation_given_steps g JOIN public.appointments a
      ON a.organization_id=g.organization_id AND a.id=g.appointment_id
    WHERE g.organization_id=pg_temp.cid(1) AND a.contact_id IN (SELECT pg_temp.cid(x) FROM generate_series(121,127) x)
      AND (g.workflow_id<>pg_temp.cid(70) OR g.starts_at<>a.start_time)),
    'nothing was given for another time or by another automation');
END $$;
DROP FUNCTION public.automation_stops_fixture_due(uuid[]),public.automation_stops_fixture_runs(uuid),
  public.automation_stops_fixture_late_reply(uuid),public.automation_stops_fixture_call(uuid,boolean),
  public.automation_stops_fixture_held_pass(integer,uuid),public.automation_stops_fixture_pass_held();
COMMIT;
NOTIFY pgrst,'reload schema';
\echo 'Verified the two stop checks from the database: no hour-before text for T where the stop held (leads 121, 122, 127); one where it did not, the known gaps (leads 123 to 126).'
