-- Item 05, disposable runner only. Extend the two seeded item 04 agencies.
-- psql -XqAt -v isolated=1 -v stage=seed|verify|later|reconcile|final. Only "later" emits
-- a result, the synthetic post-cutoff journal passed back as -v events=<json>.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';
SET LOCAL TIME ZONE 'UTC';
SET LOCAL agentflow.fixture_isolated = :'isolated';
SET LOCAL agentflow.recovery_stage = :'stage';

CREATE FUNCTION pg_temp.af05(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('04000000-12ab-4abc-8def-'||lpad(n::text,12,'0'))::uuid
$$;

DO $guard$
BEGIN
  IF current_setting('agentflow.fixture_isolated') <> '1'
     OR current_setting('agentflow.recovery_stage') NOT IN ('seed','verify','later','reconcile','final')
     OR session_user <> 'postgres' OR current_user <> 'postgres'
     OR (inet_client_addr() IS NOT NULL AND inet_client_addr() NOT IN ('127.0.0.1'::inet,'::1'::inet))
     OR current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on'
     OR current_setting('cron.launch_active_jobs',true) IS DISTINCT FROM 'off'
     OR EXISTS (SELECT FROM cron.job WHERE active)
     OR NOT EXISTS (SELECT FROM private.twilio_provisioning_gate WHERE singleton AND NOT enabled)
     OR EXISTS (SELECT FROM private.workflow_engine_config WHERE supabase_url <> '')
     OR EXISTS (SELECT FROM public.sms_dispatches)
     OR (SELECT count(*) FROM auth.users) <> 2 OR (SELECT count(*) FROM public.organizations) <> 2
     OR (SELECT count(*) FROM public.leads) <> 2 OR (SELECT count(*) FROM public.clients) <> 2
     OR (SELECT count(*) FROM public.profiles) <> 2
     OR (SELECT count(*) FROM auth.sessions) <> 2
     OR EXISTS (
       SELECT FROM generate_series(1,2) n
       WHERE NOT EXISTS (
         SELECT FROM auth.users u JOIN auth.sessions s ON s.user_id=u.id
         JOIN public.profiles p ON p.id=u.id JOIN public.organizations o ON o.id=p.organization_id
         WHERE u.id=pg_temp.af05(10+n) AND u.email='af04-'||n||'@example.invalid'
           AND p.role='Agent' AND p.status='Active' AND o.id=pg_temp.af05(n) AND o.slug='af04-'||n
           AND s.id IN (pg_temp.af05(20+n),pg_temp.af05(120+n))))
  THEN RAISE EXCEPTION 'Refusing non-fixture or non-isolated recovery'; END IF;
END $guard$;

SELECT :'stage'='seed' AS seed, :'stage'='later' AS later \gset
\if :seed
-- Establish explicit lineage for the sale created by the unchanged item 04 fixture.
UPDATE public.clients c SET lead_id=l.id FROM public.leads l
WHERE c.organization_id=l.organization_id AND l.assigned_agent_id=c.assigned_agent_id
  AND c.lead_id IS NULL;

INSERT INTO public.contact_notes(id,organization_id,contact_id,contact_type,author_id,content)
SELECT pg_temp.af05(90+n),pg_temp.af05(n),pg_temp.af05(30+n),'lead',pg_temp.af05(10+n),
       E'Fixture, "quoted"\nSecond line '||n FROM generate_series(1,2) n;

-- Two playable formats, another recording subject to a later purge, and
-- an inbound call whose media belongs exclusively to the voicemail bucket.
INSERT INTO public.calls(id,organization_id,agent_id,contact_id,contact_type,lead_id,contact_phone,
                         direction,twilio_call_sid,recording_storage_path)
SELECT pg_temp.af05(60+n),pg_temp.af05(1),pg_temp.af05(11),pg_temp.af05(31),'lead',
  pg_temp.af05(31),'+12025550101',CASE WHEN n=4 THEN 'inbound' ELSE 'outbound' END,
  'CA'||repeat(n::text,32),
  CASE WHEN n<>4 THEN pg_temp.af05(1)::text||'/20261231/'||
    CASE WHEN n=2 THEN pg_temp.af05(62)::text||'.webm' ELSE 'CA'||repeat(n::text,32)||'.mp3' END END
FROM generate_series(1,4) n;
INSERT INTO public.voicemails(id,organization_id,call_id,recipient_kind,recipient_agent_id,
                              recording_sid,storage_path,status,source_cleanup_state)
VALUES (pg_temp.af05(71),pg_temp.af05(1),pg_temp.af05(64),'agent',pg_temp.af05(11),
        'RE'||repeat('4',32),pg_temp.af05(1)::text||'/20261231/RE'||repeat('4',32)||'.mp3','stored','deleted');
UPDATE public.calls SET voicemail_id=pg_temp.af05(71) WHERE id=pg_temp.af05(64);

-- This one shared resource is the only intended exception to agency separation.
INSERT INTO public.agency_groups(id,name,master_organization_id,created_by)
VALUES (pg_temp.af05(80),'Synthetic shared group',pg_temp.af05(1),pg_temp.af05(11));
INSERT INTO public.agency_group_members(id,agency_group_id,organization_id,role,status,invite_token,joined_at)
VALUES (pg_temp.af05(81),pg_temp.af05(80),pg_temp.af05(1),'leader','active',NULL,now()),
       (pg_temp.af05(82),pg_temp.af05(80),pg_temp.af05(2),'member','active',NULL,now());
INSERT INTO public.agency_group_resources(id,agency_group_id,uploaded_by_org_id,uploaded_by_user_id,title,file_url)
VALUES (pg_temp.af05(83),pg_temp.af05(80),pg_temp.af05(1),pg_temp.af05(11),
        'Synthetic practice',pg_temp.af05(80)::text||'/practice.pdf');
\endif

-- Construct this journal only on the original stack. Never infer later
-- decisions from the recovered database. One missing or changed key fails.
CREATE FUNCTION pg_temp.af05_journal(ts timestamptz) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('at',ts,'source','af05-post-stop','org',pg_temp.af05(1),
    'stop','+12025550103','dnc','+12025550103','depart',pg_temp.af05(2),
    'group',pg_temp.af05(80),'purge',pg_temp.af05(63))
$$;
\if :later
INSERT INTO public.contact_notes(id,organization_id,contact_id,contact_type,author_id,content)
VALUES (pg_temp.af05(93),pg_temp.af05(1),pg_temp.af05(31),'lead',pg_temp.af05(11),
        'Ordinary work after backup. Must be reported as missing on the recovered side.');
SELECT pg_temp.af05_journal(clock_timestamp())::text AS events \gset
\endif
\if :{?events}
SET LOCAL agentflow.recovery_events = :'events';
\endif

DO $replay$
DECLARE
  j jsonb;
  ts timestamptz;
BEGIN
  IF current_setting('agentflow.recovery_stage') NOT IN ('later','reconcile') THEN RETURN; END IF;
  j:=current_setting('agentflow.recovery_events',true)::jsonb;
  ts:=(j->>'at')::timestamptz;
  IF ts IS NULL OR NOT isfinite(ts) OR j IS DISTINCT FROM pg_temp.af05_journal(ts)
     OR NOT EXISTS (SELECT FROM public.contact_notes WHERE id=pg_temp.af05(91) AND created_at<ts)
  THEN RAISE EXCEPTION 'Incomplete or inconsistent event journal'; END IF;

  INSERT INTO public.sms_suppression_events(organization_id,source_id,phone_e164,reason,created_at)
  VALUES ((j->>'org')::uuid,j->>'source',j->>'stop','stop',ts)
  ON CONFLICT (organization_id,source_id) DO NOTHING;
  INSERT INTO public.sms_suppressions(organization_id,source_id,phone_e164,reason,created_at,retry_at)
  VALUES ((j->>'org')::uuid,j->>'source',j->>'stop','stop',ts,ts)
  ON CONFLICT (organization_id,phone_e164) DO NOTHING;
  INSERT INTO public.dnc_list(id,organization_id,phone_number,reason,added_by,created_at)
  SELECT pg_temp.af05(94),(j->>'org')::uuid,j->>'dnc','Synthetic DNC',pg_temp.af05(11),ts
  WHERE NOT EXISTS (SELECT FROM public.dnc_list WHERE id=pg_temp.af05(94));
  UPDATE public.agency_group_members SET status='left'
    WHERE organization_id=(j->>'depart')::uuid AND agency_group_id=(j->>'group')::uuid
      AND role='member' AND status='active';
  UPDATE public.calls SET recording_storage_path=NULL,recording_url=NULL
    WHERE id=(j->>'purge')::uuid AND organization_id=(j->>'org')::uuid
      AND recording_storage_path IS NOT NULL;

  IF NOT EXISTS (SELECT FROM public.sms_suppression_events e JOIN public.sms_suppressions s
          USING(organization_id,source_id,phone_e164,reason,created_at)
          WHERE e.organization_id=pg_temp.af05(1) AND e.source_id=j->>'source' AND e.reason='stop'
            AND e.phone_e164=j->>'stop' AND e.created_at=ts)
     OR NOT EXISTS (SELECT FROM public.dnc_list WHERE id=pg_temp.af05(94)
          AND phone_number=j->>'dnc' AND organization_id=pg_temp.af05(1) AND created_at=ts)
  THEN RAISE EXCEPTION 'Conflicting suppression or DNC evidence'; END IF;
END $replay$;
SET CONSTRAINTS ALL IMMEDIATE;

DO $state$
DECLARE
  stage text:=current_setting('agentflow.recovery_stage');
  changed boolean:=stage IN ('later','reconcile','final');
BEGIN
  IF (SELECT count(*) FROM public.sms_suppressions)<>1+changed::int
     OR (SELECT count(*) FROM public.sms_suppression_events)<>1+changed::int
     OR (SELECT count(*) FROM public.dnc_list)<>changed::int
     OR NOT private.sms_recipient_guard(pg_temp.af05(1),'+12025550101')
     OR private.sms_recipient_guard(pg_temp.af05(2),'+12025550101')
     OR private.sms_recipient_guard(pg_temp.af05(1),'+12025550103') IS DISTINCT FROM changed
     OR private.is_dnc_phone(pg_temp.af05(1),'+12025550103') IS DISTINCT FROM changed
     OR private.sms_recipient_guard(pg_temp.af05(2),'+12025550103')
     OR EXISTS (SELECT FROM public.sms_dispatches)
     OR EXISTS (SELECT FROM public.sms_confirmation_jobs)
     OR EXISTS (SELECT FROM cron.job WHERE active)
     OR (SELECT count(*) FROM public.wins)<>2 OR (SELECT count(*) FROM private.policy_identities)<>2
     OR (SELECT count(*) FROM public.contact_notes)<>2+(stage='later')::int
     OR (EXISTS (SELECT FROM public.contact_notes WHERE id=pg_temp.af05(93)))<>(stage='later')
  THEN RAISE EXCEPTION 'Unexpected recovery state or side effects at %',stage; END IF;
  IF NOT EXISTS (SELECT FROM public.agency_group_members WHERE id=pg_temp.af05(82)
       AND status=CASE WHEN changed THEN 'left' ELSE 'active' END)
    OR NOT EXISTS (SELECT FROM public.calls WHERE id=pg_temp.af05(63)
       AND (recording_storage_path IS NULL)=changed AND recording_url IS NULL)
    OR (stage='final' AND EXISTS (SELECT FROM auth.sessions WHERE id IN (pg_temp.af05(21),pg_temp.af05(22))))
  THEN RAISE EXCEPTION 'Stale membership, recording or session at %',stage; END IF;
  FOR n IN 1..2 LOOP
    PERFORM set_config('agentflow.session_'||n,
      (SELECT id::text FROM auth.sessions WHERE user_id=pg_temp.af05(10+n)),true);
  END LOOP;
END $state$;

-- Read with the actual authenticated SQL role. Never use the privileged
-- restore connection's effective privileges for a tenant visibility check.
-- On the target the runner requests this check only after the media purge.
SELECT :'stage'<>'reconcile' AS check_access \gset
\if :check_access
SET LOCAL ROLE authenticated;
DO $scope$
DECLARE
  stage text:=current_setting('agentflow.recovery_stage');
  changed boolean:=stage IN ('later','reconcile','final');
BEGIN
  FOR n IN 1..2 LOOP
    PERFORM set_config('request.jwt.claim.sub',pg_temp.af05(10+n)::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object(
      'sub',pg_temp.af05(10+n),'role','authenticated','session_id',current_setting('agentflow.session_'||n),
      'app_metadata',jsonb_build_object('organization_id',pg_temp.af05(n),'role','Agent'))::text,true);
    IF current_user<>'authenticated' OR auth.uid() IS DISTINCT FROM pg_temp.af05(10+n)
       OR (SELECT count(*) FROM public.leads)<>1 OR (SELECT count(*) FROM public.clients)<>1
       OR (SELECT count(*) FROM public.wins)<>1 OR (SELECT count(*) FROM public.messages)<>1
       OR (SELECT count(*) FROM public.contact_notes)<>1+(stage='later' AND n=1)::int
       OR NOT EXISTS (
          SELECT FROM public.leads l
          JOIN public.clients c ON c.lead_id=l.id AND c.organization_id=l.organization_id
          JOIN public.wins w ON w.contact_id=c.id AND w.policy_id=c.primary_policy_id AND w.organization_id=c.organization_id
          JOIN public.contact_notes cn ON cn.contact_id=l.id AND cn.organization_id=l.organization_id
          JOIN public.messages m ON m.lead_id=l.id AND m.organization_id=l.organization_id
          WHERE l.id=pg_temp.af05(30+n) AND l.organization_id=pg_temp.af05(n)
            AND l.assigned_agent_id=pg_temp.af05(10+n) AND c.assigned_agent_id=l.assigned_agent_id
            AND w.agent_id=l.assigned_agent_id AND w.premium_amount=100+n AND w.premium_snapshot
            AND cn.id=pg_temp.af05(90+n) AND cn.author_id=l.assigned_agent_id
            AND cn.content=E'Fixture, "quoted"\nSecond line '||n
            AND m.id=pg_temp.af05(40+n) AND m.body=CASE WHEN n=1 THEN 'STOP' ELSE 'Fixture reply' END)
    THEN RAISE EXCEPTION 'Signed-in case mismatch for agency % at %',n,stage; END IF;
    IF (SELECT count(*) FROM public.calls)<>(CASE WHEN n=1 THEN 4 ELSE 0 END)
       OR (SELECT count(*) FROM public.voicemails)<>(n=1)::int
       OR (n=1 AND NOT EXISTS (SELECT FROM public.calls c JOIN public.voicemails v
             ON c.voicemail_id=v.id AND v.call_id=c.id AND c.organization_id=v.organization_id
             WHERE c.contact_id=pg_temp.af05(31) AND c.agent_id=pg_temp.af05(11)
               AND v.recipient_agent_id=c.agent_id AND v.id=pg_temp.af05(71) AND v.status='stored'))
       OR (SELECT count(*) FROM public.agency_group_resources)<>(n=1 OR NOT changed)::int
    THEN RAISE EXCEPTION 'Unexpected call, mailbox or group access for agency % at %',n,stage; END IF;
  END LOOP;
END $scope$;
RESET ROLE;
\endif
COMMIT;
\if :later
\echo :events
\endif
