-- Explicit, disposable native test of two stop checks for the reminder record, with the real worker. Run after
-- appointment-record-check.sql on the same fresh local database, with isolated dummy credentials and the loopback-only
-- channel transport, then appointment-stops-native.ts and appointment-stops-check.sql.
-- One automation reminds a day before an appointment and an hour before it, by text, and stops on a verified reply and
-- on a reached contact. Leads 121 to 128 are booked, moved, replied for and called in the native script, as the CRM,
-- the signed SMS webhook and the dialer record them:
--   check 1 (leads 121 to 123): a reply while a reply should stop the reminders for Friday at 2 PM, a later reply that
--   becomes the latest on record, and a move away and back;
--   check 2 (leads 124 to 127): a stop the move back finds only then, on an older run, while another worker is at the
--   final send decision before that move back has been processed; lead 128 follows the same moves without a stop.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_setting('agentflow.synthetic_channels', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'This fixture requires an explicitly selected synthetic database.';
 END IF;
 IF NOT EXISTS (SELECT FROM public.organizations WHERE id='aacc0000-0000-4000-8000-000000000001') THEN
    RAISE EXCEPTION 'Run channel-fixture.sql first.';
 END IF;
END $$;
CREATE FUNCTION pg_temp.cid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('aacc0000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
-- The earlier fixtures' automations are paused now that their checks have run, so the only work due from here on is
-- this fixture's.
UPDATE public.workflows SET status='paused' WHERE organization_id=pg_temp.cid(1) AND status='active';
-- Sending hours around now, room under the daily limit and a current reply feed, for every text below.
UPDATE private.automation_channel_policies
 SET local_start=((clock_timestamp() AT TIME ZONE 'UTC')-interval '3 hours')::time,
  local_end=((clock_timestamp() AT TIME ZONE 'UTC')+interval '3 hours')::time,daily_limit=200,reply_checked_at=clock_timestamp()
 WHERE organization_id=pg_temp.cid(1) AND channel='sms';
DO $$
DECLARE g jsonb:='{"format":1,"settings":{"reentry":"once","stop_on_reply":true,"stop_on_contact":true},"nodes":[
   {"id":"start","type":"appointment_booked","version":1,"config":{}},
   {"id":"w24","type":"wait_until_before_appointment","version":1,"config":{"amount":24,"unit":"hours","late":"skip"}},
   {"id":"t24","type":"send_sms","version":1,"config":{"body":"Day before: see you {{appointment_date}} at {{appointment_time}}","purpose":"informational"}},
   {"id":"w1","type":"wait_until_before_appointment","version":1,"config":{"amount":1,"unit":"hours","late":"skip"}},
   {"id":"t1","type":"send_sms","version":1,"config":{"body":"Hour before: see you {{appointment_date}} at {{appointment_time}}","purpose":"informational"}}],
  "edges":[{"id":"a","source":"start","target":"w24"},{"id":"b","source":"w24","target":"t24"},
   {"id":"c","source":"t24","target":"w1"},{"id":"d","source":"w1","target":"t1"}]}';
 n int; destination text;
BEGIN
 INSERT INTO public.workflows(id,organization_id,name,status,trigger_type,automation_graph,automation_revision)
 VALUES(pg_temp.cid(70),pg_temp.cid(1),'Reminder stop checks','active','manual',g,1);
 INSERT INTO public.workflow_versions(id,organization_id,workflow_id,name,revision,graph,published_at,published_by)
 VALUES(pg_temp.cid(71),pg_temp.cid(1),pg_temp.cid(70),'Reminder stop checks',1,g,clock_timestamp(),pg_temp.cid(2));
 UPDATE public.workflows SET automation_version_id=pg_temp.cid(71) WHERE id=pg_temp.cid(70);
 -- Turned on from now: bookings from here on start its runs.
 INSERT INTO public.automation_intervals(organization_id,workflow_id,version_id,starts_at)
 VALUES(pg_temp.cid(1),pg_temp.cid(70),pg_temp.cid(71),clock_timestamp());
 FOR n IN 121..128 LOOP
   destination:='+1202555'||lpad(n::text,4,'0');
   INSERT INTO public.leads(id,organization_id,first_name,phone,user_id)
    VALUES(pg_temp.cid(n),pg_temp.cid(1),'Stops '||n,destination,pg_temp.cid(2));
   INSERT INTO private.automation_recipient_facts(organization_id,contact_id,contact_type,channel,destination,timezone_name,valid_until,evidence_reference)
    VALUES(pg_temp.cid(1),pg_temp.cid(n),'lead','sms',destination,'UTC',now()+interval '2 hours','Synthetic verified timezone');
   INSERT INTO public.sms_enrollments(organization_id,phone_e164,informational_confirmed) VALUES(pg_temp.cid(1),destination,true);
 END LOOP;
END $$;
-- Test-only, for appointment-stops-native.ts on this synthetic database (the loopback worker script reaches the database
-- only through PostgREST), and dropped by appointment-stops-check.sql. Only this fixture's automation, in the fixture
-- agency, and only the runs and leads named.
-- Time passes for the named runs: a run waiting for an appointment wait reaches its time (it is due a second ago, as
-- the SQL suites make it due), and a run queued or held at a text is the oldest work due anywhere, as the other
-- fixtures make their runs due, so the next lease takes exactly these runs.
CREATE FUNCTION public.automation_stops_fixture_due(p_runs uuid[]) RETURNS uuid[]
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  WITH due AS (
    UPDATE private.automation_runs r SET due_at=CASE WHEN r.status='waiting' THEN clock_timestamp()-interval '1 second'
        ELSE timestamptz '2001-01-01' END
      WHERE r.organization_id='aacc0000-0000-4000-8000-000000000001' AND r.workflow_id='aacc0000-0000-4000-8000-000000000070'
        AND r.id=ANY(p_runs) AND r.status IN ('queued','waiting','held')
      RETURNING r.id)
  SELECT coalesce(array_agg(due.id ORDER BY due.id),'{}'::uuid[]) FROM due
$$;
-- A lead's runs on this fixture's automation, by booking: how each stands, the stop rule's end a replaced run keeps,
-- its steps and messages by step, the start of the slot it follows, and the reminder record's rows it wrote. Then the
-- lead's reply watermark and the appointment changes the worker has not processed yet.
CREATE FUNCTION public.automation_stops_fixture_runs(p_contact uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT jsonb_build_object('runs',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'status',r.status,'reason',r.reason,
      'replaced_stop_reason',r.replaced_stop_reason,'node',r.current_node_id,'due_at',r.due_at,'ended_at',r.ended_at,
      'stops_from',r.stops_from,
      'slot_start',(SELECT o.scheduled_start FROM private.appointment_occurrences o
        WHERE o.organization_id=r.organization_id AND o.id=coalesce(r.anchor_id,r.reminded_for)),
      'steps',(SELECT coalesce(jsonb_object_agg(s.node_id,s.status||coalesce(':'||s.reason,'')),'{}'::jsonb)
        FROM private.automation_steps s WHERE s.organization_id=r.organization_id AND s.run_id=r.id),
      'messages',(SELECT coalesce(jsonb_object_agg(m.node_id,jsonb_build_object('state',m.state,'authorized_at',m.authorized_at)),
          '{}'::jsonb)
        FROM private.automation_messages m WHERE m.organization_id=r.organization_id AND m.run_id=r.id),
      'record',(SELECT coalesce(jsonb_agg(jsonb_build_object('node',g.node_id,'starts_at',g.starts_at,'attempt',g.attempt)
          ORDER BY g.given_at,g.attempt),'[]'::jsonb)
        FROM private.automation_given_steps g WHERE g.organization_id=r.organization_id AND g.run_id=r.id))
    ORDER BY r.event_id,r.id)
    FROM private.automation_runs r
    WHERE r.organization_id='aacc0000-0000-4000-8000-000000000001' AND r.workflow_id='aacc0000-0000-4000-8000-000000000070'
      AND r.contact_id=p_contact),'[]'::jsonb),
    'latest_reply_at',(SELECT m.latest_reply_at FROM private.automation_reply_watermarks m
      WHERE m.organization_id='aacc0000-0000-4000-8000-000000000001' AND m.contact_type='lead' AND m.contact_id=p_contact),
    'unprocessed_changes',(SELECT count(*) FROM private.automation_events e
      JOIN public.appointments a ON a.organization_id=e.organization_id AND a.id::text=e.subject->>'appointment_id'
      WHERE e.organization_id='aacc0000-0000-4000-8000-000000000001' AND a.contact_id=p_contact AND e.processed_at IS NULL))
$$;
-- A verified reply from the lead whose recording failed when it arrived. When the automation's reply observer
-- (private.automation_verified_sms_reply, on the signed webhook's private.contact_number_inbound_sms row) fails, its
-- exception handler keeps the reply for repair with the moment it was received; this writes that same repair row, and
-- only that row. The worker's repair pass records the reply later (automation_repair_messages, then
-- private.automation_repair_replies), as it would after any such failure.
CREATE FUNCTION public.automation_stops_fixture_late_reply(p_contact uuid) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE received timestamptz:=clock_timestamp(); destination text;
BEGIN
  SELECT l.phone INTO STRICT destination FROM public.leads l
    WHERE l.organization_id='aacc0000-0000-4000-8000-000000000001' AND l.id=p_contact
      AND l.id IN (SELECT ('aacc0000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid FROM generate_series(121,127) n);
  INSERT INTO private.automation_reply_recovery(organization_id,channel,event_key,data)
    VALUES('aacc0000-0000-4000-8000-000000000001','sms','SM'||replace(gen_random_uuid()::text,'-',''),
      jsonb_build_object('from',destination,'to','+12025550141','at',received));
  RETURN received;
END $$;
-- A call with the lead, as the dialer records one: under way (its length is written when it ends), then ended after
-- three minutes, a conversation that counts as reaching the contact.
CREATE FUNCTION public.automation_stops_fixture_call(p_contact uuid,p_ended boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF p_contact NOT IN (SELECT ('aacc0000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid FROM generate_series(121,127) n) THEN
    RAISE EXCEPTION 'Only this fixture''s leads.';
  END IF;
  IF NOT p_ended THEN
    INSERT INTO public.calls(id,organization_id,agent_id,contact_id,contact_type,contact_phone,direction,status,duration,started_at,
        dialer_admission_required)
      SELECT gen_random_uuid(),l.organization_id,'aacc0000-0000-4000-8000-000000000002',l.id,'lead',l.phone,'outbound',
        'connected',NULL,clock_timestamp(),false
      FROM public.leads l WHERE l.organization_id='aacc0000-0000-4000-8000-000000000001' AND l.id=p_contact;
  ELSE
    UPDATE public.calls SET status='completed',duration=180
      WHERE organization_id='aacc0000-0000-4000-8000-000000000001' AND contact_id=p_contact AND status='connected';
    IF NOT FOUND THEN RAISE EXCEPTION 'No call under way for this lead.'; END IF;
  END IF;
END $$;
-- The worker's event pass (automation_process_events), held open after it has run: its changes, among them a stop
-- rule's end the move back finds, are not committed until p_hold_ms has passed, as when a pass takes that long. While
-- it is held it keeps an advisory lock, so the native script can tell that it has run and not yet committed. It
-- returns what it processed and, read inside its own transaction just before it commits, the stop rule's end it kept
-- on the run named.
CREATE FUNCTION public.automation_stops_fixture_held_pass(p_hold_ms integer,p_watch uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE processed integer; started timestamptz:=clock_timestamp(); kept text;
  deadline timestamptz; blocked_at timestamptz;
BEGIN
  IF p_hold_ms NOT BETWEEN 100 AND 3000 THEN RAISE EXCEPTION 'Hold between 100 and 3000 ms.'; END IF;
  processed:=public.automation_process_events(25);
  PERFORM pg_advisory_xact_lock(424242,70);
  -- The first worker still owns the run lock. Witness the other worker's actual blocked SQL request before
  -- committing, even when no message is ultimately authorized and there is no handoff timestamp to compare.
  deadline:=clock_timestamp()+p_hold_ms*interval '1 millisecond';
  LOOP
    PERFORM pg_catalog.pg_stat_clear_snapshot();
    IF EXISTS (SELECT FROM pg_catalog.pg_stat_activity a
      WHERE a.datname=current_database() AND a.pid<>pg_backend_pid()
        AND pg_backend_pid()=ANY(pg_catalog.pg_blocking_pids(a.pid))
        AND a.query LIKE '%automation_begin_message%') THEN
      blocked_at:=clock_timestamp();
      EXIT;
    END IF;
    EXIT WHEN clock_timestamp()>=deadline;
    PERFORM pg_sleep(0.015);
  END LOOP;
  SELECT r.replaced_stop_reason INTO kept FROM private.automation_runs r
    WHERE r.organization_id='aacc0000-0000-4000-8000-000000000001' AND r.workflow_id='aacc0000-0000-4000-8000-000000000070'
      AND r.id=p_watch;
  RETURN jsonb_build_object('processed',processed,'kept',kept,'started_at',started,'blocked_handoff_at',blocked_at,'committing_at',clock_timestamp());
END $$;
-- Whether the held event pass has run and not yet committed.
CREATE FUNCTION public.automation_stops_fixture_pass_held() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_locks l WHERE l.locktype='advisory' AND l.classid=424242 AND l.objid=70
    AND l.objsubid=2 AND l.granted)
$$;
REVOKE ALL ON FUNCTION public.automation_stops_fixture_due(uuid[]),public.automation_stops_fixture_runs(uuid),
  public.automation_stops_fixture_late_reply(uuid),public.automation_stops_fixture_call(uuid,boolean),
  public.automation_stops_fixture_held_pass(integer,uuid),public.automation_stops_fixture_pass_held()
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.automation_stops_fixture_due(uuid[]),public.automation_stops_fixture_runs(uuid),
  public.automation_stops_fixture_late_reply(uuid),public.automation_stops_fixture_call(uuid,boolean),
  public.automation_stops_fixture_held_pass(integer,uuid),public.automation_stops_fixture_pass_held()
 TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
