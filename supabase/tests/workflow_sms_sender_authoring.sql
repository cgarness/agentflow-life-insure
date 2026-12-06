-- Run after scripts/tests/automations/channel-fixture.sql (sms_eligibility). Rolls back every change.
\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.sender_test_id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('aacc0000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.check_sender(condition boolean,why text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF condition IS DISTINCT FROM true THEN RAISE EXCEPTION 'SMS sender authoring: %',why; END IF;
END $$;
CREATE FUNCTION pg_temp.sender_graph(config jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('format',1,'settings','{"reentry":"once","stop_on_reply":false}'::jsonb,
    'nodes',jsonb_build_array(jsonb_build_object('type','lead_created','version',1,'id',pg_temp.sender_test_id(400),'config','{}'::jsonb),
      jsonb_build_object('type','send_sms','version',4,'id',pg_temp.sender_test_id(401),'config',config||'{"body":"Fixture follow-up."}')),
    'edges',jsonb_build_array(jsonb_build_object('source',pg_temp.sender_test_id(400),'target',pg_temp.sender_test_id(401),'id',pg_temp.sender_test_id(402))))
$$;
CREATE FUNCTION pg_temp.refuse_publish(doc uuid,rev bigint,session bigint) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    PERFORM public.publish_automation(doc,rev,session,'{"dispatch_enabled":true,"enrollment_enabled":true}');
  EXCEPTION WHEN invalid_parameter_value THEN RETURN; END;
  RAISE EXCEPTION 'Expected invalid SMS sender to block publication';
END $$;

INSERT INTO auth.users(id,email) VALUES(pg_temp.sender_test_id(12001),'workflow-sender-viewer@example.invalid');
INSERT INTO public.profiles(id,organization_id,role,status,email)
  VALUES(pg_temp.sender_test_id(12001),pg_temp.sender_test_id(1),'Agent','Active','workflow-sender-viewer@example.invalid')
  ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role=excluded.role,status=excluded.status;
UPDATE public.profiles SET is_super_admin=true WHERE id=pg_temp.sender_test_id(2);

SELECT pg_temp.check_sender(
  NOT has_function_privilege('anon','public.automation_sms_sender_options(integer,uuid)','execute')
  AND NOT has_function_privilege('authenticated','private.workflow_sms_sender_pool(uuid)','execute'),
  'public users cannot list numbers and authenticated users cannot pass a tenant to the private pool');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',pg_temp.sender_test_id(2)::text,true);
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.sender_test_id(2),'role','authenticated',
  'session_id',pg_temp.sender_test_id(100),'app_metadata',jsonb_build_object('organization_id',pg_temp.sender_test_id(1)))::text,true);
DO $$
DECLARE session bigint:=(public.automation_session_context()->>'revision')::bigint; doc uuid:=pg_temp.sender_test_id(12000);
  own uuid:=pg_temp.sender_test_id(3); foreign_id uuid:=pg_temp.sender_test_id(92); opts jsonb; issues jsonb;
  config jsonb; rev bigint:=0; published jsonb; controls jsonb:='{"dispatch_enabled":true,"enrollment_enabled":true}';
BEGIN
  opts:=public.automation_sms_sender_options(0,foreign_id);
  PERFORM pg_temp.check_sender(opts->'selected'='null'::jsonb AND
    NOT EXISTS (SELECT FROM jsonb_array_elements(opts->'items') row_ WHERE row_->>'id'=foreign_id::text)
    AND EXISTS (SELECT FROM jsonb_array_elements(opts->'items') row_ WHERE row_->>'id'=own::text
      AND row_->>'phone_number'='+12025550141' AND row_ ? 'friendly_name' AND row_-ARRAY['id','phone_number','friendly_name']='{}'),
    'number options are tenant scoped with only display fields');
  opts:=public.automation_sms_sender_options(10000,own);
  PERFORM pg_temp.check_sender(opts->'items'='[]' AND opts->'more'='false' AND opts#>>'{selected,id}'=own::text,
    'a saved number resolves independently of the page');
  FOREACH config IN ARRAY ARRAY[
    '{}'::jsonb,'{"sender_mode":"unknown"}','{"sender_mode":"specific"}','{"sender_mode":"specific","sender_number_id":"x"}',
    '{"sender_mode":"specific","sender_number_id":null}','{"sender_mode":"automatic","sender_number_id":null}',
    jsonb_build_object('sender_mode','local_presence','sender_number_id',own),
    jsonb_build_object('sender_mode','specific','sender_number_id',foreign_id)
  ] LOOP
    PERFORM public.save_automation_draft(doc,'Sender contract',pg_temp.sender_graph(config),rev,session);
    rev:=rev+1;
    issues:=public.validate_automation_draft(doc);
    PERFORM pg_temp.check_sender(jsonb_array_length(issues)=1 AND issues#>>'{0,node_id}'=pg_temp.sender_test_id(401)::text,
      'invalid config stays editable and reports a step-level review issue: '||config::text);
    PERFORM pg_temp.refuse_publish(doc,rev,session);
  END LOOP;
  FOREACH config IN ARRAY ARRAY['{"sender_mode":"automatic"}'::jsonb,
    '{"sender_mode":"local_presence","purpose":"informational"}',
    jsonb_build_object('sender_mode','specific','sender_number_id',own)] LOOP
    PERFORM public.save_automation_draft(doc,'Sender contract',pg_temp.sender_graph(config),rev,session);
    rev:=rev+1;
    PERFORM pg_temp.check_sender(public.validate_automation_draft(doc)='[]'
      AND public.automation_sms_requirements(doc)#>>'{0,purpose}'=coalesce(config->>'purpose','campaign'),
      'each valid mode publishes with the intended purpose: '||config::text);
    published:=public.publish_automation(doc,rev,session,controls);
    rev:=(published->>'revision')::bigint;
    PERFORM pg_temp.check_sender(EXISTS(SELECT FROM public.workflow_versions v WHERE v.id=(published->>'version_id')::uuid
      AND v.graph#>'{nodes,1,config}'=config||'{"body":"Fixture follow-up."}'::jsonb),'published choice is immutable graph data');
  END LOOP;
END $$;
RESET ROLE;
-- Eligibility can change between author review and clicking Publish.
UPDATE public.a2p_numbers SET pool_member=false WHERE organization_id=pg_temp.sender_test_id(1)
  AND phone_number_id=pg_temp.sender_test_id(3);
SET LOCAL ROLE authenticated;
DO $$
DECLARE doc uuid:=pg_temp.sender_test_id(12000); session bigint:=(public.automation_session_context()->>'revision')::bigint; rev bigint;
BEGIN
  SELECT automation_revision INTO STRICT rev FROM public.workflows WHERE id=doc;
  PERFORM pg_temp.check_sender(public.automation_sms_sender_options(0,pg_temp.sender_test_id(3))->'selected'='null',
    'unregistered number disappears from selector');
  PERFORM pg_temp.check_sender(public.validate_automation_draft(doc)#>>'{0,message}' LIKE '%unavailable%',
    'lost eligibility is actionable in review');
  PERFORM pg_temp.refuse_publish(doc,rev,session);
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
DO $$
DECLARE session bigint:=(public.automation_session_context()->>'revision')::bigint;
BEGIN
  PERFORM public.automation_session_transition(session,pg_temp.sender_test_id(12001));
  BEGIN
    PERFORM public.automation_sms_sender_options();
  EXCEPTION WHEN insufficient_privilege THEN RETURN; END;
  RAISE EXCEPTION 'View As must not expose the agency sender list';
END $$;
RESET ROLE;
ROLLBACK;
