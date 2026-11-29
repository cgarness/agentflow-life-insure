-- Disposable native integration suite. All identities, queues and checks roll back together.
BEGIN;
SET LOCAL statement_timeout = '20s';
CREATE FUNCTION pg_temp.sweep_id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('008282ad-22fa-4288-a824-'||lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.check_sweep(ok boolean, note text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Scoped sweep: %',note; END IF;
END $$;

DO $fixture$
DECLARE
  org uuid; author uuid; workflow uuid; version uuid; lead uuid; interval_id uuid;
  captured private.automation_events;
  graph jsonb := '{"format":1,"settings":{"reentry":"once","stop_on_reply":false},"nodes":[
    {"id":"start","type":"lead_created","version":1,"config":{}},
    {"id":"task","type":"create_task","version":1,"config":{"title":"Call lead","task_type":"Follow Up","due_amount":5,"due_unit":"minutes"}}
  ],"edges":[{"id":"a","source":"start","target":"task"}]}';
BEGIN
  FOR n IN 1..2 LOOP
    org:=pg_temp.sweep_id(n); author:=pg_temp.sweep_id(n+10); workflow:=pg_temp.sweep_id(n+20);
    version:=pg_temp.sweep_id(n+30); lead:=pg_temp.sweep_id(n+40); interval_id:=pg_temp.sweep_id(n+50);
    INSERT INTO public.organizations(id,name) VALUES(org,'Sweep fixture '||n);
    INSERT INTO auth.users(id,email) VALUES(author,author||'@example.invalid');
    INSERT INTO public.profiles(id,organization_id,role,status) VALUES(author,org,'Admin','Active')
      ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role='Admin',status='Active';
    INSERT INTO private.automation_release_controls(organization_id,builder_visible,enrollment_enabled,dispatch_enabled)
      VALUES(org,true,true,false);
    INSERT INTO public.workflows(id,organization_id,name,status,trigger_type,automation_graph,automation_revision)
      VALUES(workflow,org,'Scoped worker fixture','active','manual',graph,1);
    INSERT INTO public.workflow_versions(id,organization_id,workflow_id,name,revision,graph,published_at,published_by)
      VALUES(version,org,workflow,'Scoped worker fixture',1,graph,clock_timestamp(),author);
    UPDATE public.workflows SET automation_version_id=version WHERE id=workflow;
    INSERT INTO public.automation_intervals(id,organization_id,workflow_id,version_id,starts_at)
      VALUES(interval_id,org,workflow,version,clock_timestamp());
    INSERT INTO public.leads(id,organization_id,first_name,assigned_agent_id,user_id)
      VALUES(lead,org,'Fixture',author,author);
    SELECT * INTO STRICT captured FROM private.automation_events WHERE organization_id=org AND source_id=lead;
    -- Seed an already-admitted, runnable step in both agencies, retaining each pending intake.
    PERFORM pg_temp.check_sweep(private.automation_admit_event(captured,interval_id)=1,'fixture admission');
    -- The next intake in each agency must still go through the real scoped admission.
    INSERT INTO public.leads(id,organization_id,first_name,assigned_agent_id,user_id)
      VALUES(pg_temp.sweep_id(n+70),org,'Second fixture',author,author);
    INSERT INTO private.automation_intake_recovery(organization_id,event_type,source_id,contact_id,contact_type,occurred_at)
      VALUES(org,'lead_created',lead,lead,'lead',captured.occurred_at);
    INSERT INTO private.automation_deferred_admissions(organization_id,event_id,interval_id,workflow_id)
      VALUES(org,captured.id,interval_id,workflow);
    UPDATE private.automation_deferred_admissions SET retry_at='-infinity' WHERE organization_id=org;
    INSERT INTO private.automation_answer_settlements(organization_id,call_id) VALUES(org,gen_random_uuid());
    INSERT INTO private.automation_reply_recovery(organization_id,channel,event_key,data)
      VALUES(org,'sms','synthetic-repair','{}');
    INSERT INTO private.automation_messages(organization_id,run_id,node_id,contact_id,contact_type,channel,recipient,sender,owner_id,body,provider_id,repair_after)
      VALUES(org,pg_temp.sweep_id(n+60),'fixture',lead,'lead','sms','+12025550101','+12025550102',author,'Fixture','fixture-provider-'||n,'-infinity');
  END LOOP;
END $fixture$;

GRANT EXECUTE ON FUNCTION pg_temp.sweep_id(integer),pg_temp.check_sweep(boolean,text) TO service_role;

-- Both agencies have active versions, enabled enrollment and all seven types of due work.
-- A null/unknown scope or a disabled control is a no-op, including maintenance and projections.
UPDATE private.automation_release_controls SET enrollment_enabled=false WHERE organization_id=pg_temp.sweep_id(1);
DO $closed$
DECLARE org uuid;
BEGIN
  FOREACH org IN ARRAY ARRAY[NULL::uuid,pg_temp.sweep_id(99),pg_temp.sweep_id(1)] LOOP
    PERFORM pg_temp.check_sweep(public.automation_process_events_for_org(org,10)=0,'closed process');
    PERFORM pg_temp.check_sweep(NOT EXISTS(SELECT FROM public.automation_claim_work_for_org(org,10)),'closed claims');
    PERFORM pg_temp.check_sweep(public.automation_repair_messages_for_org(org,20)=0,'closed repair');
  END LOOP;
  PERFORM pg_temp.check_sweep((SELECT count(*)=2 FROM private.automation_reply_recovery WHERE event_key='synthetic-repair'),'closed reply recovery');
  PERFORM pg_temp.check_sweep((SELECT count(*)=2 FROM private.automation_intake_recovery WHERE organization_id IN (pg_temp.sweep_id(1),pg_temp.sweep_id(2))),'closed intake');
END $closed$;
UPDATE private.automation_release_controls SET enrollment_enabled=true WHERE organization_id=pg_temp.sweep_id(1);
SET LOCAL ROLE service_role;
SELECT pg_temp.check_sweep(public.automation_process_events_for_org(pg_temp.sweep_id(1),10)=1,'admitted only first agency new lead');
DO $work$
DECLARE claim jsonb; result jsonb; claims integer:=0;
BEGIN
  FOR claim IN SELECT * FROM public.automation_claim_work_for_org(pg_temp.sweep_id(1),10) LOOP
    PERFORM pg_temp.check_sweep(claim->>'organization_id'=pg_temp.sweep_id(1)::text,'received correct agency');
    claims:=claims+1;
    IF claim->>'contact_id'=pg_temp.sweep_id(71)::text THEN
      result:=public.automation_create_task((claim->>'run_id')::uuid,(claim->>'lease_token')::uuid,claim->>'node_id','Call lead',null);
      PERFORM pg_temp.check_sweep(result->>'status'='created','real internal task created');
      PERFORM pg_temp.check_sweep(public.automation_finish_node((claim->>'run_id')::uuid,(claim->>'lease_token')::uuid,result->>'status',null)
        IS TRUE,'worker can finish a claimed task');
    END IF;
  END LOOP;
  PERFORM pg_temp.check_sweep(claims=2,'claimed both eligible pilot leads');
END $work$;
SELECT public.automation_repair_messages_for_org(pg_temp.sweep_id(1),20);
RESET ROLE;

DO $verify$
DECLARE
  org uuid; swept boolean; rpc text;
BEGIN
  FOR n IN 1..2 LOOP
    org:=pg_temp.sweep_id(n); swept:=n=1;
    PERFORM pg_temp.check_sweep((SELECT bool_and(processed_at IS NOT NULL) FROM private.automation_events WHERE organization_id=org)=swept,'events '||n);
    PERFORM pg_temp.check_sweep(NOT EXISTS(SELECT FROM private.automation_intake_recovery WHERE organization_id=org)=swept,'intake repairs '||n);
    PERFORM pg_temp.check_sweep(NOT EXISTS(SELECT FROM private.automation_deferred_admissions WHERE organization_id=org)=swept,'deferred admissions '||n);
    PERFORM pg_temp.check_sweep((SELECT lease_token IS NOT NULL FROM private.automation_runs WHERE organization_id=org AND contact_id=pg_temp.sweep_id(n+40))=swept,'leases '||n);
    PERFORM pg_temp.check_sweep(NOT EXISTS(SELECT FROM private.automation_answer_settlements WHERE organization_id=org)=swept,'answer settlements '||n);
    PERFORM pg_temp.check_sweep(NOT EXISTS(SELECT FROM private.automation_reply_recovery WHERE organization_id=org)=swept,'reply repairs '||n);
    PERFORM pg_temp.check_sweep((SELECT repair_after>'-infinity' FROM private.automation_messages WHERE organization_id=org)=swept,'message repairs '||n);
    PERFORM pg_temp.check_sweep((SELECT count(*)=CASE WHEN swept THEN 2 ELSE 1 END FROM private.automation_runs WHERE organization_id=org), 'no duplicate enrollment '||n);
    PERFORM pg_temp.check_sweep(EXISTS(SELECT FROM private.automation_task_receipts WHERE organization_id=org)=swept,'task created only in pilot '||n);
  END LOOP;
  FOREACH rpc IN ARRAY ARRAY['automation_process_events_for_org','automation_claim_work_for_org','automation_repair_messages_for_org'] LOOP
    PERFORM pg_temp.check_sweep(has_function_privilege('service_role','public.'||rpc||'(uuid,integer)','execute')
      AND NOT has_function_privilege('authenticated','public.'||rpc||'(uuid,integer)','execute')
      AND NOT has_function_privilege('anon','public.'||rpc||'(uuid,integer)','execute'),'RPC privileges '||rpc);
  END LOOP;
END $verify$;

-- The full back-out leaves its guard in the catalog. A forgotten scheduled tick
-- must not claim this second agency's pending work after that marker appears.
CREATE FUNCTION private.automation_v2_rollback_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RETURN NEW; END $$;
SELECT pg_temp.check_sweep(public.automation_process_events_for_org(pg_temp.sweep_id(2),10)=0
  AND NOT EXISTS(SELECT FROM public.automation_claim_work_for_org(pg_temp.sweep_id(2),10))
  AND public.automation_repair_messages_for_org(pg_temp.sweep_id(2),20)=0,'rollback fence');
SELECT pg_temp.check_sweep(EXISTS(SELECT FROM private.automation_reply_recovery WHERE organization_id=pg_temp.sweep_id(2))
  AND EXISTS(SELECT FROM private.automation_events WHERE organization_id=pg_temp.sweep_id(2) AND processed_at IS NULL),'rollback keeps pending work');
ROLLBACK;
