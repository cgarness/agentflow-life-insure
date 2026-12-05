-- Explicit, disposable native provider test. The caller must choose this fixture on a fresh local database.
-- Use only with isolated dummy credentials and the loopback-only channel transport.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_setting('agentflow.synthetic_channels', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'This fixture requires an explicitly selected synthetic database.';
 END IF;
END $$;
CREATE FUNCTION pg_temp.cid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('aacc0000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
INSERT INTO public.organizations(id,name,slug) VALUES(pg_temp.cid(1),'Synthetic channel acceptance','synthetic-channel-acceptance');
INSERT INTO auth.users(id,email) VALUES(pg_temp.cid(2),'synthetic-sender@example.invalid');
INSERT INTO public.profiles(id,organization_id,role,status,email) VALUES
 (pg_temp.cid(2),pg_temp.cid(1),'Admin','Active','synthetic-sender@example.invalid')
 ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role=excluded.role,status=excluded.status;
INSERT INTO public.phone_numbers(id,organization_id,phone_number,status,assignment_type,is_default,twilio_sid,daily_call_limit)
 VALUES(pg_temp.cid(3),pg_temp.cid(1),'+12025550141','active','agency',true,'PN000000000000000000000000000000a1',500);
INSERT INTO public.sms_agency_policies(organization_id,enforced,send_enabled,uv_profile_id,uv_project,sender_name,selected_phone_ids,active_from)
 VALUES(pg_temp.cid(1),true,true,pg_temp.cid(2),'jzdzeevjpootbeuniygx','Synthetic agency',ARRAY[pg_temp.cid(3)],now()-interval '1 hour');
INSERT INTO public.a2p_accounts(organization_id,account_sid,account_scope,primary_profile_sid,fee_version,fees,fees_valid_until,enabled,sms_enforced)
 VALUES(pg_temp.cid(1),'AC000000000000000000000000000000a1','master','BU000000000000000000000000000000a1','synthetic','[{"amount":0}]',now()+interval '1 day',true,true);
INSERT INTO public.a2p_registrations(organization_id,created_by,account_sid,brand_status,identity_status,campaign_status,messaging_service_sid,is_test,last_synced_at)
 VALUES(pg_temp.cid(1),pg_temp.cid(2),'AC000000000000000000000000000000a1','APPROVED','VERIFIED','VERIFIED','MG000000000000000000000000000000a1',false,now());
INSERT INTO public.a2p_numbers(organization_id,phone_number_id,phone_sid,messaging_service_sid,status,pool_member,checked_at)
 VALUES(pg_temp.cid(1),pg_temp.cid(3),'PN000000000000000000000000000000a1','MG000000000000000000000000000000a1','registered',true,now());
INSERT INTO private.contact_number_reconciliation(organization_id,complete) VALUES(pg_temp.cid(1),true);
SELECT public.set_contact_number_modes(pg_temp.cid(1),'enforced','enforced');
INSERT INTO private.automation_release_controls(organization_id,builder_visible,enrollment_enabled,dispatch_enabled) VALUES(pg_temp.cid(1),true,true,true);
INSERT INTO private.automation_channel_policies(organization_id,channel,daily_limit,local_start,local_end,reply_max_age,reply_checked_at,enabled)
 VALUES(pg_temp.cid(1),'sms',5,(clock_timestamp()-interval '1 hour')::time,(clock_timestamp()+interval '1 hour')::time,interval '1 hour',now(),true);
DO $$
DECLARE g jsonb:='{"format":1,"settings":{"reentry":"once","stop_on_reply":true},"nodes":[{"id":"start","type":"lead_created","version":1,"config":{}},{"id":"message","type":"send_sms","version":1,"config":{"body":"Fixture {{first_name}}","purpose":"informational"}}],"edges":[{"id":"next","source":"start","target":"message"}]}';
 n int; destination text; event_id_ bigint;
BEGIN
 INSERT INTO public.workflows(id,organization_id,name,status,trigger_type,automation_graph,automation_revision)
 VALUES(pg_temp.cid(4),pg_temp.cid(1),'Synthetic single action','active','manual',g,1);
 INSERT INTO public.workflow_versions(id,organization_id,workflow_id,name,revision,graph,published_at,published_by)
 VALUES(pg_temp.cid(5),pg_temp.cid(1),pg_temp.cid(4),'Synthetic single action',1,g,clock_timestamp(),pg_temp.cid(2));
 UPDATE public.workflows SET automation_version_id=pg_temp.cid(5) WHERE id=pg_temp.cid(4);
 FOR n IN 1..2 LOOP
   destination:='+1202555014'||(n+1);
   INSERT INTO public.leads(id,organization_id,first_name,phone,user_id) VALUES(pg_temp.cid(10+n),pg_temp.cid(1),'Alex',destination,pg_temp.cid(2));
   INSERT INTO private.automation_events(organization_id,event_type,source_id,source_revision,contact_id,occurred_at,processed_at)
    VALUES(pg_temp.cid(1),'lead_created',pg_temp.cid(10+n),1,pg_temp.cid(10+n),now(),now())
    ON CONFLICT(organization_id,event_type,source_id,source_revision) DO UPDATE SET processed_at=now() RETURNING id INTO event_id_;
   INSERT INTO private.automation_runs(id,organization_id,workflow_id,version_id,event_id,contact_id,contact_type,current_node_id,status,lease_token,leased_until)
    VALUES(pg_temp.cid(20+n),pg_temp.cid(1),pg_temp.cid(4),pg_temp.cid(5),event_id_,pg_temp.cid(10+n),'lead','message','queued',pg_temp.cid(30+n),now()+interval '1 hour');
   INSERT INTO private.automation_intents(organization_id,run_id,node_id,status) VALUES(pg_temp.cid(1),pg_temp.cid(20+n),'message','prepared');
   INSERT INTO private.automation_recipient_facts(organization_id,contact_id,contact_type,channel,destination,timezone_name,valid_until,evidence_reference)
    VALUES(pg_temp.cid(1),pg_temp.cid(10+n),'lead','sms',destination,'UTC',now()+interval '1 hour','Synthetic verified timezone');
   INSERT INTO public.sms_enrollments(organization_id,phone_e164,informational_confirmed) VALUES(pg_temp.cid(1),destination,true);
 END LOOP;
END $$;
COMMIT;

-- Only the custom eligibility rehearsal installs the post-agreement schema.
\if :{?sms_eligibility}
BEGIN;
CREATE FUNCTION pg_temp.sid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('aacc0000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
UPDATE private.automation_session_cutover SET visibility_cutover_at=installed_at WHERE visibility_cutover_at IS NULL;
INSERT INTO auth.sessions(id,user_id,created_at) VALUES(pg_temp.sid(100),pg_temp.sid(2),clock_timestamp());
UPDATE public.a2p_registrations SET campaign_sid='QE'||repeat('a',32) WHERE organization_id=pg_temp.sid(1);
UPDATE private.automation_channel_policies SET daily_limit=100 WHERE organization_id=pg_temp.sid(1) AND channel='sms';
INSERT INTO public.organizations(id,name,slug) VALUES(pg_temp.sid(90),'Second synthetic agency','second-synthetic-sms');
INSERT INTO public.message_templates(id,organization_id,created_by,name,type,scope,content,sms_purpose) VALUES
 (pg_temp.sid(101),pg_temp.sid(1),pg_temp.sid(2),'My inquiry','sms','personal','Following up on your inquiry.','informational'),
 (pg_temp.sid(102),pg_temp.sid(1),pg_temp.sid(2),'Agency inquiry','sms','agency','Following up on your inquiry.','informational');

INSERT INTO auth.users(id,email) VALUES(pg_temp.sid(91),'independent@example.invalid');
INSERT INTO public.profiles(id,organization_id,role,status,email) VALUES
 (pg_temp.sid(91),pg_temp.sid(90),'Admin','Active','independent@example.invalid')
 ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role=excluded.role,status=excluded.status;
INSERT INTO public.phone_numbers(id,organization_id,phone_number,status,assignment_type,is_default,twilio_sid,daily_call_limit)
 VALUES(pg_temp.sid(92),pg_temp.sid(90),'+12025550181','active','agency',true,'PN000000000000000000000000000000b1',500);
INSERT INTO public.sms_agency_policies(organization_id,enforced,send_enabled,uv_profile_id,uv_project,sender_name,selected_phone_ids,active_from)
 VALUES(pg_temp.sid(90),true,true,NULL,NULL,'Independent agency',ARRAY[pg_temp.sid(92)],now()-interval '1 hour');
INSERT INTO public.a2p_accounts(organization_id,account_sid,account_scope,primary_profile_sid,fee_version,fees,fees_valid_until,enabled,sms_enforced)
 VALUES(pg_temp.sid(90),'AC000000000000000000000000000000a1','master','BU000000000000000000000000000000b1','synthetic','[{"amount":0}]',now()+interval '1 day',true,true);
INSERT INTO public.a2p_registrations(organization_id,created_by,account_sid,brand_status,identity_status,campaign_status,messaging_service_sid,is_test,last_synced_at)
 VALUES(pg_temp.sid(90),pg_temp.sid(91),'AC000000000000000000000000000000a1','APPROVED','VERIFIED','VERIFIED','MG000000000000000000000000000000b1',false,now());
INSERT INTO public.a2p_numbers(organization_id,phone_number_id,phone_sid,messaging_service_sid,status,pool_member,checked_at)
 VALUES(pg_temp.sid(90),pg_temp.sid(92),'PN000000000000000000000000000000b1','MG000000000000000000000000000000b1','registered',true,now());
INSERT INTO private.contact_number_reconciliation(organization_id,complete) VALUES(pg_temp.sid(90),true);
SELECT public.set_contact_number_modes(pg_temp.sid(90),'enforced','enforced');
INSERT INTO private.automation_release_controls(organization_id,builder_visible,enrollment_enabled,dispatch_enabled) VALUES(pg_temp.sid(90),true,true,true);
INSERT INTO private.automation_channel_policies(organization_id,channel,daily_limit,local_start,local_end,reply_max_age,reply_checked_at,enabled)
 VALUES(pg_temp.sid(90),'sms',5,(clock_timestamp()-interval '1 hour')::time,(clock_timestamp()+interval '1 hour')::time,interval '1 hour',now(),true);

UPDATE public.a2p_registrations SET campaign_sid='QE'||repeat('b',32) WHERE organization_id=pg_temp.sid(90);
INSERT INTO auth.sessions(id,user_id,created_at) VALUES(pg_temp.sid(93),pg_temp.sid(91),clock_timestamp());
CREATE FUNCTION pg_temp.publish(n int, purpose text, body text, previous_revision bigint DEFAULT 0) RETURNS void
 LANGUAGE plpgsql AS $$
DECLARE sid bigint:=(public.automation_session_context()->>'revision')::bigint;
  requirements jsonb; cfg jsonb; graph jsonb; revision bigint:=previous_revision;
BEGIN
 cfg:=jsonb_strip_nulls(jsonb_build_object('body',body,'purpose',purpose));
 IF n IN (3,4) THEN cfg:=cfg||jsonb_build_object('template_id',pg_temp.sid(98+n)); END IF;
 graph:=jsonb_build_object('format',1,'settings','{"reentry":"once","stop_on_reply":false}'::jsonb,
   'nodes',jsonb_build_array(jsonb_build_object('type','lead_created','version',1,'id',pg_temp.sid(400),'config','{}'::jsonb),
     jsonb_build_object('type','send_sms','version',3,'id',pg_temp.sid(401),'config',cfg)),
   'edges',jsonb_build_array(jsonb_build_object('source',pg_temp.sid(400),'target',pg_temp.sid(401),'id',pg_temp.sid(402))));
 IF n=2 AND revision=0 THEN
   PERFORM public.save_automation_draft(pg_temp.sid(200+n),'Edited inquiry',jsonb_set(graph,'{nodes,1,config,body}','"Initial draft"'),revision,sid);
   revision:=revision+1;
 END IF;
 PERFORM public.save_automation_draft(pg_temp.sid(200+n),'SMS fixture '||n,graph,revision,sid);
 requirements:=public.automation_sms_requirements(pg_temp.sid(200+n));
 IF jsonb_array_length(requirements)<>1 OR requirements#>>'{0,purpose}' IS DISTINCT FROM coalesce(purpose,'campaign')
    OR requirements#>>'{0,revision}' IS DISTINCT FROM (revision+1)::text THEN
   RAISE EXCEPTION 'Incorrect review requirements: %',requirements;
 END IF;
 PERFORM public.publish_automation(pg_temp.sid(200+n),revision+1,sid,'{"dispatch_enabled":true,"enrollment_enabled":true}');
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',pg_temp.sid(2)::text,true);
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.sid(2),'role','authenticated','session_id',pg_temp.sid(100),
   'app_metadata',jsonb_build_object('organization_id',pg_temp.sid(1)))::text,true);
SELECT public.accept_communications_agreement('2026-11-28.1',pg_temp.sid(2),pg_temp.sid(1));
SELECT pg_temp.publish(n,NULL,'Following up on your inquiry.') FROM generate_series(1,4) n;
RESET ROLE;
-- A normal lead event admits all four published workflows for the same destination.
INSERT INTO public.leads(id,organization_id,first_name,phone,user_id,assigned_agent_id) VALUES
  (pg_temp.sid(300),pg_temp.sid(1),'Alex','+12025550150',pg_temp.sid(2),pg_temp.sid(2));
DO $$ BEGIN
 IF public.automation_process_events_for_org(pg_temp.sid(1),25)<>4 THEN RAISE EXCEPTION 'Expected four inquiry enrollments'; END IF;
END $$;
-- Keep the other checks independent by admitting each remaining synthetic lead only for the workflow under test.
CREATE FUNCTION pg_temp.add_run(n int,w int) RETURNS void LANGUAGE plpgsql AS $$
DECLARE destination text:='+120255501'||(n+50)::text; e private.automation_events; active_interval uuid;
BEGIN
 INSERT INTO public.leads(id,organization_id,first_name,phone,user_id,assigned_agent_id)
   VALUES(pg_temp.sid(300+n),pg_temp.sid(1),'Alex',destination,pg_temp.sid(2),pg_temp.sid(2));
 SELECT * INTO STRICT e FROM private.automation_events WHERE organization_id=pg_temp.sid(1) AND contact_id=pg_temp.sid(300+n) AND event_type='lead_created';
 SELECT id INTO STRICT active_interval FROM public.automation_intervals WHERE organization_id=e.organization_id AND workflow_id=pg_temp.sid(200+w) AND ends_at IS NULL;
 IF private.automation_admit_event(e,active_interval)<>1 THEN RAISE EXCEPTION 'Expected admission for %',n; END IF;
 UPDATE private.automation_events SET processed_at=now() WHERE id=e.id;
END $$;
SELECT pg_temp.add_run(n,1) FROM generate_series(1,12) n;
-- Re-publish after admission. The 16 existing runs must still use their original informational wording and purpose.
SET LOCAL ROLE authenticated;
SELECT pg_temp.publish(1,'marketing','Ask about our newest promotion.',2);
RESET ROLE;
SELECT pg_temp.add_run(n,1) FROM generate_series(13,15) n;
INSERT INTO private.automation_recipient_facts(organization_id,contact_id,contact_type,channel,destination,timezone_name,valid_until,evidence_reference)
 SELECT pg_temp.sid(1),id,'lead','sms',phone,'UTC',clock_timestamp()+interval '1 day','Synthetic timezone'
 FROM public.leads WHERE organization_id=pg_temp.sid(1) AND id BETWEEN pg_temp.sid(300) AND pg_temp.sid(315);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',pg_temp.sid(91)::text,true);
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.sid(91),'role','authenticated','session_id',pg_temp.sid(93),
   'app_metadata',jsonb_build_object('organization_id',pg_temp.sid(90)))::text,true);
SELECT public.accept_communications_agreement('2026-11-28.1',pg_temp.sid(91),pg_temp.sid(90));
SELECT pg_temp.publish(80,NULL,'Independent agency follow-up.');
RESET ROLE;
INSERT INTO public.leads(id,organization_id,first_name,phone,state,user_id,assigned_agent_id)
 VALUES(pg_temp.sid(900),pg_temp.sid(90),'Alex','+12025550150','CA',pg_temp.sid(91),pg_temp.sid(91)),
 (pg_temp.sid(901),pg_temp.sid(90),'Sam','+12025550151','CA',pg_temp.sid(91),pg_temp.sid(91));
SELECT public.automation_process_events_for_org(pg_temp.sid(90),25);
INSERT INTO private.automation_recipient_facts(organization_id,contact_id,contact_type,channel,destination,timezone_name,valid_until,evidence_reference)
 VALUES(pg_temp.sid(90),pg_temp.sid(900),'lead','sms','+12025550150','UTC',now()+interval '1 day','Synthetic timezone'),
 (pg_temp.sid(90),pg_temp.sid(901),'lead','sms','+12025550151','UTC',now()+interval '1 day','Synthetic timezone');
COMMIT;
\endif
