-- Item 04, disposable databases only. Use psql -XqAt as postgres over a local socket.
-- -v isolated=1 -v seed=1 inserts data once. -v seed=0 verifies the existing rows.
-- Output is one data fingerprint. Compare only within a single upgrade database.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';
SET LOCAL TIME ZONE 'UTC';
SET LOCAL agentflow.fixture_isolated = :'isolated';
SET LOCAL agentflow.fixture_seed = :'seed';

DO $guard$
BEGIN
  IF session_user <> 'postgres' OR current_user <> 'postgres'
     OR (inet_client_addr() IS NOT NULL AND inet_client_addr() NOT IN ('127.0.0.1'::inet,'::1'::inet))
     OR current_setting('agentflow.fixture_isolated') <> '1'
     OR current_setting('agentflow.fixture_seed') NOT IN ('0','1')
     OR current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on'
     OR current_setting('cron.launch_active_jobs',true) IS DISTINCT FROM 'off'
     OR NOT EXISTS (SELECT FROM private.twilio_provisioning_gate WHERE singleton AND NOT enabled)
     OR EXISTS (SELECT FROM private.workflow_engine_config WHERE supabase_url <> '')
     OR EXISTS (SELECT FROM public.sms_dispatches)
     OR EXISTS (SELECT FROM cron.job WHERE active)
     OR EXISTS (SELECT FROM private.reporting_sale_repair_events)
     OR EXISTS (SELECT FROM auth.users WHERE email IS NULL OR email NOT IN
       ('af04-1@example.invalid','af04-2@example.invalid'))
  THEN RAISE EXCEPTION 'Item 04 requires the isolated synthetic runner'; END IF;
END $guard$;

CREATE FUNCTION pg_temp.af04(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('04000000-12ab-4abc-8def-'||lpad(n::text,12,'0'))::uuid
$$;
-- As in supabase/tests/ordinary_sms_contact_scope.sql, make reads as the actual SQL role.
CREATE FUNCTION pg_temp.af04_actor(n integer) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF current_user <> 'authenticated' THEN RAISE EXCEPTION 'Expected authenticated role'; END IF;
  PERFORM set_config('request.jwt.claim.sub',pg_temp.af04(n+10)::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object(
    'sub',pg_temp.af04(n+10),'role','authenticated','session_id',pg_temp.af04(n+20),
    'app_metadata',jsonb_build_object('organization_id',pg_temp.af04(n),'role','Agent'))::text,true);
END $$;

\if :seed
DO $empty$
BEGIN
  IF EXISTS (SELECT FROM public.organizations) OR EXISTS (SELECT FROM auth.users)
     OR EXISTS (SELECT FROM public.profiles)
     OR EXISTS (SELECT FROM public.leads) OR EXISTS (SELECT FROM public.clients)
     OR EXISTS (SELECT FROM public.messages) OR EXISTS (SELECT FROM public.wins)
     OR EXISTS (SELECT FROM public.sms_suppressions)
  THEN RAISE EXCEPTION 'Refusing to seed a populated database'; END IF;
END $empty$;

INSERT INTO private.workflow_engine_config DEFAULT VALUES ON CONFLICT (id) DO NOTHING;
UPDATE private.automation_session_cutover SET visibility_cutover_at=installed_at WHERE visibility_cutover_at IS NULL;
INSERT INTO public.organizations(id,name,slug)
SELECT pg_temp.af04(n),'Fixture agency '||n,'af04-'||n FROM generate_series(1,2) n;
-- The existing signup trigger supports direct SQL fixtures from the disposable postgres session.
INSERT INTO auth.users(id,email)
SELECT pg_temp.af04(10+n),'af04-'||n||'@example.invalid' FROM generate_series(1,2) n;
UPDATE public.profiles p SET organization_id=pg_temp.af04(n),role='Agent',status='Active'
FROM generate_series(1,2) n WHERE p.id=pg_temp.af04(10+n);
INSERT INTO auth.sessions(id,user_id,created_at)
SELECT pg_temp.af04(20+n),pg_temp.af04(10+n),visibility_cutover_at+interval '1 second'
FROM private.automation_session_cutover CROSS JOIN generate_series(1,2) n;
INSERT INTO private.communications_agreement_acceptances(actor_id,organization_id,version,terms_text)
SELECT pg_temp.af04(10+n),pg_temp.af04(n),version,terms_text
FROM private.current_communications_agreement() CROSS JOIN generate_series(1,2) n;

-- The same fictional phone occurs twice. Only the first agency has a STOP.
INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,imported_by_user_id,first_name,last_name,phone)
SELECT pg_temp.af04(30+n),pg_temp.af04(n),pg_temp.af04(10+n),pg_temp.af04(10+n),
       pg_temp.af04(10+n),'Fixture','Lead '||n,'+12025550101' FROM generate_series(1,2) n;
INSERT INTO public.messages(id,organization_id,contact_id,contact_type,lead_id,direction,body,from_number,to_number,status)
SELECT pg_temp.af04(40+n),pg_temp.af04(n),pg_temp.af04(30+n),'lead',pg_temp.af04(30+n),
       'inbound',CASE n WHEN 1 THEN 'STOP' ELSE 'Fixture reply' END,'+12025550101','+12025550102','received'
FROM generate_series(1,2) n;
INSERT INTO public.sms_suppression_events(organization_id,source_id,phone_e164,reason)
VALUES (pg_temp.af04(1),'af04-stop','+12025550101','stop');
INSERT INTO public.sms_suppressions(organization_id,source_id,phone_e164,reason)
VALUES (pg_temp.af04(1),'af04-stop','+12025550101','stop');

SET LOCAL ROLE authenticated;
DO $policy$
BEGIN
  FOR n IN 1..2 LOOP
    PERFORM pg_temp.af04_actor(n);
    PERFORM public.create_client_with_sale(pg_temp.af04(50+n),pg_temp.af04(n),
      jsonb_build_object('assigned_agent_id',pg_temp.af04(10+n),'first_name','Fixture',
        'last_name','Policy '||n,'policy_type','Term','carrier','Test Carrier',
        'premium',100+n,'sold_date','2026-01-02','payment_frequency','monthly'),true);
  END LOOP;
END $policy$;
RESET ROLE;
SET CONSTRAINTS ALL IMMEDIATE;
\endif

DO $preserved$
BEGIN
  FOR n IN 1..2 LOOP
    IF NOT EXISTS (SELECT FROM public.leads l JOIN public.profiles p ON p.id=l.assigned_agent_id
       JOIN public.messages m ON m.contact_id=l.id AND m.organization_id=l.organization_id
       WHERE l.id=pg_temp.af04(30+n) AND l.organization_id=pg_temp.af04(n)
         AND p.id=pg_temp.af04(10+n) AND l.user_id=p.id AND p.organization_id=l.organization_id
         AND m.id=pg_temp.af04(40+n) AND m.lead_id=l.id AND m.contact_type='lead'
         AND m.body=CASE n WHEN 1 THEN 'STOP' ELSE 'Fixture reply' END)
      OR NOT EXISTS (SELECT FROM public.clients c JOIN public.wins w ON w.contact_id=c.id
         AND w.organization_id=c.organization_id AND w.policy_id=c.primary_policy_id
         WHERE c.organization_id=pg_temp.af04(n) AND c.assigned_agent_id=pg_temp.af04(10+n)
           AND w.agent_id=c.assigned_agent_id AND w.premium_snapshot AND w.premium_amount=100+n)
      OR private.sms_recipient_guard(pg_temp.af04(n),'+12025550101') IS DISTINCT FROM (n=1)
    THEN RAISE EXCEPTION 'Lost ownership, sale, message or STOP for agency %',n; END IF;
  END LOOP;
  IF (SELECT count(*) FROM public.organizations)<>2 OR (SELECT count(*) FROM auth.users)<>2
    OR EXISTS (SELECT FROM public.sms_dispatches) OR (SELECT count(*) FROM public.sms_suppressions)<>1
    OR (SELECT count(*) FROM public.sms_suppression_events)<>1
    OR (SELECT count(*) FROM private.policy_identities)<>2
  THEN RAISE EXCEPTION 'Unexpected dispatch, consent history or policy identity count'; END IF;
END $preserved$;

SET LOCAL ROLE authenticated;
DO $access$
BEGIN
  FOR n IN 1..2 LOOP
    PERFORM pg_temp.af04_actor(n);
    IF (SELECT array_agg(id) FROM public.leads) IS DISTINCT FROM ARRAY[pg_temp.af04(30+n)]
      OR (SELECT array_agg(id) FROM public.messages) IS DISTINCT FROM ARRAY[pg_temp.af04(40+n)]
      OR (SELECT array_agg(organization_id) FROM public.clients) IS DISTINCT FROM ARRAY[pg_temp.af04(n)]
      OR (SELECT array_agg(organization_id) FROM public.wins) IS DISTINCT FROM ARRAY[pg_temp.af04(n)]
    THEN RAISE EXCEPTION 'Agency % did not see exactly its own lead, message, client and sale',n; END IF;
  END LOOP;
END $access$;
RESET ROLE;

-- Full-row fingerprints stay private. Ignore no columns or records in these fixture tables.
SELECT encode(sha256(convert_to(jsonb_build_array(
  (SELECT jsonb_agg(t ORDER BY t.id) FROM auth.users t),
  (SELECT jsonb_agg(t ORDER BY t.id) FROM auth.sessions t),
  (SELECT jsonb_agg(t ORDER BY t.id) FROM public.organizations t),
  (SELECT jsonb_agg(t ORDER BY t.id) FROM public.profiles t),
  (SELECT jsonb_agg(t ORDER BY t.id) FROM public.leads t),
  (SELECT jsonb_agg(t ORDER BY t.id) FROM public.messages t),
  (SELECT jsonb_agg(t ORDER BY t.id) FROM public.clients t),
  (SELECT jsonb_agg(t ORDER BY t.id) FROM public.wins t),
  (SELECT jsonb_agg(t ORDER BY t.policy_id) FROM private.policy_identities t),
  (SELECT jsonb_agg(t ORDER BY t.organization_id,t.operation_key) FROM private.policy_sale_receipts t),
  (SELECT jsonb_agg(t ORDER BY t.organization_id,t.source_id) FROM public.sms_suppression_events t),
  (SELECT jsonb_agg(t ORDER BY t.organization_id,t.phone_e164) FROM public.sms_suppressions t)
)::text,'UTF8')),'hex');
COMMIT;
