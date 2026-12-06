-- Rollback-only test using the production worker RPCs and synthetic provider identifiers.
\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.cid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('fc120000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.expect(ok bool,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'CRM messaging: %',label; END IF; END $$;

INSERT INTO public.organizations(id,name) VALUES(pg_temp.cid(1),'Day-one fixture'),(pg_temp.cid(11),'Another fixture');
INSERT INTO auth.users(id,email) VALUES(pg_temp.cid(2),'owner@example.invalid'),(pg_temp.cid(12),'another@example.invalid');
INSERT INTO public.profiles(id,organization_id,role,status,email) VALUES(pg_temp.cid(2),pg_temp.cid(1),'Admin','Active','owner@example.invalid'),
  (pg_temp.cid(12),pg_temp.cid(11),'Admin','Active','another@example.invalid') ON CONFLICT(id)
  DO UPDATE SET organization_id=excluded.organization_id,status=excluded.status,role=excluded.role;
UPDATE private.automation_session_cutover SET visibility_cutover_at=installed_at WHERE visibility_cutover_at IS NULL;
INSERT INTO auth.sessions(id,user_id,created_at) VALUES(pg_temp.cid(20),pg_temp.cid(2),clock_timestamp());
INSERT INTO private.automation_release_controls(organization_id,builder_visible,enrollment_enabled,dispatch_enabled)
  VALUES(pg_temp.cid(1),true,true,true);
INSERT INTO public.user_email_connections(id,organization_id,user_id,provider,provider_account_email,access_token_encrypted,status,scope,last_sync_at)
VALUES(pg_temp.cid(3),pg_temp.cid(1),pg_temp.cid(2),'google','owner@example.invalid','fixture','connected','https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly',now()),
      (pg_temp.cid(13),pg_temp.cid(11),pg_temp.cid(12),'google','another@example.invalid','fixture','connected','https://mail.google.com/',now());
INSERT INTO public.company_settings(organization_id,company_name,timezone) VALUES(pg_temp.cid(1),'Day-one fixture','America/New_York')
  ON CONFLICT (organization_id) DO UPDATE SET timezone=excluded.timezone;
SELECT pg_temp.expect(has_function_privilege('service_role','public.automation_email_route(uuid,uuid,text)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.automation_email_route(uuid,uuid,text)','EXECUTE'),'only worker can resolve live send lease');
SELECT pg_temp.expect(private.automation_table_state_zones('Tennessee')=ARRAY['America/Chicago','America/New_York'],'split state uses every callable-now zone');
SELECT pg_temp.expect(cardinality(private.automation_crm_zones(NULL,'+442079460000',NULL))=0,'unrecognized geography stays unknown');
SELECT pg_temp.expect(private.automation_crm_zones('TX',NULL,'America/Phoenix')=ARRAY['America/Phoenix'],'genuine existing zone takes precedence');
SELECT pg_temp.expect(NOT EXISTS(SELECT FROM private.automation_email_choices(pg_temp.cid(1),pg_temp.cid(12))),'other agency cannot use this inbox');
UPDATE public.user_email_connections SET scope='https://www.googleapis.com/auth/gmail.readonly' WHERE id=pg_temp.cid(3);
SELECT pg_temp.expect(NOT EXISTS(SELECT FROM private.automation_email_choices(pg_temp.cid(1),pg_temp.cid(2))),'read-only Google account excluded');
UPDATE public.user_email_connections SET scope='https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly' WHERE id=pg_temp.cid(3);

INSERT INTO private.automation_email_senders(id,organization_id,connection_id,from_email,verified_until,verification_reference,enabled)
 VALUES(pg_temp.cid(6),pg_temp.cid(1),pg_temp.cid(3),'sender@example.invalid',now()+interval '1 day','Synthetic agency verification',true);

CREATE FUNCTION pg_temp.graph(kind text,node_id uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('format',1,'settings','{"reentry":"once","stop_on_reply":true}'::jsonb,'nodes',jsonb_build_array(
    jsonb_build_object('id',pg_temp.cid(30),'type','lead_created','version',1,'config','{}'::jsonb),
    jsonb_build_object('id',node_id,'type',kind,'version',1,'config',
      CASE WHEN kind='send_sms' THEN '{"body":"Scoped test","purpose":"informational"}'::jsonb ELSE
        jsonb_build_object('subject','Fixture','body','Scoped test','sender_id',CASE WHEN node_id=pg_temp.cid(52) THEN pg_temp.cid(6) ELSE pg_temp.cid(3) END) END)),
    'edges',jsonb_build_array(jsonb_build_object('id',pg_temp.cid(33),'source',pg_temp.cid(30),'target',node_id)))
$$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',pg_temp.cid(2)::text,true);
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.cid(2),'role','authenticated','session_id',pg_temp.cid(20),
  'app_metadata',jsonb_build_object('organization_id',pg_temp.cid(1)))::text,true);
DO $$ DECLARE sv bigint:=(public.automation_session_context()->>'revision')::bigint; choose jsonb; BEGIN
  choose:=public.automation_channel_options('owner',0,pg_temp.cid(3),NULL,'email');
  PERFORM pg_temp.expect(choose#>>'{senders,0,transport}'='google' AND choose#>>'{senders,0,is_own}'='true','author sees own Gmail');
  PERFORM public.save_automation_draft(pg_temp.cid(31),'CRM email',pg_temp.graph('send_email',pg_temp.cid(34)),0,sv);
  PERFORM public.publish_automation(pg_temp.cid(31),1,sv,'{"enrollment_enabled":true,"dispatch_enabled":true}');
  PERFORM public.save_automation_draft(pg_temp.cid(51),'Resend',pg_temp.graph('send_email',pg_temp.cid(52)),0,sv);
  PERFORM public.publish_automation(pg_temp.cid(51),1,sv,'{"enrollment_enabled":true,"dispatch_enabled":true}');
  PERFORM public.save_automation_draft(pg_temp.cid(32),'CRM SMS',pg_temp.graph('send_sms',pg_temp.cid(35)),0,sv);
  PERFORM public.publish_automation(pg_temp.cid(32),1,sv,'{"enrollment_enabled":true,"dispatch_enabled":true}');
END $$;
RESET ROLE;
INSERT INTO public.leads(id,organization_id,first_name,state,phone,email) VALUES(pg_temp.cid(4),pg_temp.cid(1),'Synthetic','CA','+12025550127','receipt@example.invalid');
-- Keep the test within a window regardless of wall-clock time. This is local test data only.
INSERT INTO private.automation_channel_policies(organization_id,channel,enabled,daily_limit,local_start,local_end,reply_max_age)
 SELECT pg_temp.cid(1),channel,true,NULL,((now() AT TIME ZONE 'America/Los_Angeles')-interval '1 hour')::time,
    ((now() AT TIME ZONE 'America/Los_Angeles')+interval '1 hour')::time,interval '15 minutes'
  FROM unnest(ARRAY['sms','email']) AS channel;
SELECT pg_temp.expect(public.automation_process_events(25)=3,'one CRM lead enters the three selected published workflows');
CREATE TEMP TABLE claims AS SELECT value AS c FROM public.automation_claim_work(10) AS value;
CREATE FUNCTION pg_temp.handoff(kind text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE claim jsonb; BEGIN
  SELECT c INTO STRICT claim FROM claims WHERE c->>'node_id'=pg_temp.cid(CASE kind WHEN 'email' THEN 34 WHEN 'resend' THEN 52 ELSE 35 END)::text;
  RETURN public.automation_begin_message((claim->>'run_id')::uuid,(claim->>'lease_token')::uuid,claim->>'node_id',CASE WHEN kind='resend' THEN 'email' ELSE kind END,
    CASE WHEN kind='sms' THEN '+12025550127' ELSE 'receipt@example.invalid' END,'Fixture','Scoped test',
    CASE kind WHEN 'email' THEN pg_temp.cid(3)::text WHEN 'resend' THEN pg_temp.cid(6)::text END,CASE WHEN kind='sms' THEN '+12025550126' END);
END $$;
CREATE FUNCTION pg_temp.held(kind text,reason text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual text; BEGIN
  BEGIN PERFORM pg_temp.handoff(kind); EXCEPTION WHEN raise_exception THEN actual:=SQLERRM; END;
  PERFORM pg_temp.expect(actual=reason,'expected hold '||reason||', got '||coalesce(actual,'handoff'));
END $$;
SELECT pg_temp.held('email','The workflow owner must accept the communications agreement.');
SELECT pg_temp.held('sms','The workflow owner must accept the communications agreement.');
SELECT public.accept_communications_agreement((SELECT version FROM private.current_communications_agreement()),pg_temp.cid(2),pg_temp.cid(1));
SELECT pg_temp.held('resend','This email provider requires recorded recipient opt-in.');
-- With no recipient facts or manual reply heartbeat the existing SMS dispatch path is reached and enforces its own reservation.
DO $$ BEGIN
  BEGIN PERFORM pg_temp.handoff('sms'); RAISE EXCEPTION 'SMS sent without its CRM reservation'; EXCEPTION WHEN no_data_found THEN NULL; END;
END $$;
SELECT pg_temp.held('email','Required reply feed is stale.');
INSERT INTO public.email_sync_cursors(organization_id,connection_id,provider,cursor_value,cursor_updated_at) VALUES(pg_temp.cid(1),pg_temp.cid(3),'google','123',now());
INSERT INTO private.automation_email_suppressions(organization_id,address,reason) VALUES(pg_temp.cid(1),'receipt@example.invalid','unsubscribe');
SELECT pg_temp.held('email','skip:The recipient opted out of email');
DELETE FROM private.automation_email_suppressions WHERE organization_id=pg_temp.cid(1);
INSERT INTO private.automation_reply_recovery(organization_id,channel,event_key,data) VALUES(pg_temp.cid(1),'email','failed inbound fixture','{}');
SELECT pg_temp.held('email','Required reply feed is stale.');
DELETE FROM private.automation_reply_recovery WHERE organization_id=pg_temp.cid(1);
DO $$ DECLARE claim jsonb; route jsonb; handoff jsonb; msg_id uuid; BEGIN
  SELECT c INTO STRICT claim FROM claims WHERE c->>'node_id'=pg_temp.cid(34)::text;
  route:=public.automation_email_route((claim->>'run_id')::uuid,(claim->>'lease_token')::uuid,claim->>'node_id');
  PERFORM pg_temp.expect(route->>'transport'='google' AND route->>'owner_id'=pg_temp.cid(2)::text,'real leased sender is publisher-owned');
  PERFORM pg_temp.expect(public.automation_email_route((claim->>'run_id')::uuid,pg_temp.cid(99),claim->>'node_id') IS NULL,'wrong lease cannot claim route');
  handoff:=pg_temp.handoff('email'); msg_id:=(handoff->>'id')::uuid;
  PERFORM pg_temp.expect(handoff->>'transport'='google' AND handoff->>'reply_to'='owner@example.invalid','provider handoff identifies real mailbox');
  PERFORM public.automation_record_receipt(msg_id,'email','gmail:'||pg_temp.cid(3)||':183a9fbd1a','accepted',now(),NULL,pg_temp.cid(1));
  PERFORM public.automation_repair_messages_for_org(pg_temp.cid(1),5);
  PERFORM pg_temp.expect(EXISTS(SELECT FROM public.contact_emails WHERE automation_message_id=msg_id AND connection_id=pg_temp.cid(3)
    AND provider='google' AND external_message_id='183a9fbd1a' AND delivery_status='sent' AND internet_message_id='<'||msg_id||'@example.invalid>'),'native Google history says sent, not delivered');
END $$;
SELECT pg_temp.expect(NOT EXISTS(SELECT FROM private.automation_recipient_facts WHERE organization_id=pg_temp.cid(1)),
  'Gmail delivered without creating recipient permission facts');
SELECT pg_temp.held('resend','This email provider requires recorded recipient opt-in.');

-- Legacy sender uses the workflow creator, its actual current contact and the registered route.
INSERT INTO public.workflows(id,organization_id,name,status,trigger_type,created_by)
  VALUES(pg_temp.cid(70),pg_temp.cid(1),'Legacy email','active','manual',pg_temp.cid(2));
INSERT INTO public.workflow_nodes(id,organization_id,workflow_id,type,action_type)
  VALUES(pg_temp.cid(71),pg_temp.cid(1),pg_temp.cid(70),'action','send_email'),
        (pg_temp.cid(73),pg_temp.cid(1),pg_temp.cid(70),'action','send_sms');
INSERT INTO public.workflow_executions(id,organization_id,workflow_id,contact_id,contact_type,current_node_id)
  VALUES(pg_temp.cid(72),pg_temp.cid(1),pg_temp.cid(70),pg_temp.cid(4),'lead',pg_temp.cid(71));
CREATE FUNCTION pg_temp.legacy_email(address text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.legacy_workflow_communication_check(pg_temp.cid(72),pg_temp.cid(71),'email',address,'email');
$$;
DO $$ DECLARE why text; BEGIN
  BEGIN PERFORM pg_temp.legacy_email('former-address@example.invalid'); EXCEPTION WHEN raise_exception THEN why:=SQLERRM; END;
  PERFORM pg_temp.expect(why='Contact destination changed.','stale address refused');
  why:=NULL;
  BEGIN PERFORM pg_temp.legacy_email('receipt@example.invalid'); EXCEPTION WHEN raise_exception THEN why:=SQLERRM; END;
  PERFORM pg_temp.expect(why='This email provider requires recorded recipient opt-in.','legacy Resend cannot use the operator agreement in place of a grant');
END $$;
INSERT INTO private.automation_recipient_facts(organization_id,contact_type,contact_id,channel,destination,timezone_name,valid_until,email_permission,evidence_reference)
  VALUES(pg_temp.cid(1),'lead',pg_temp.cid(4),'email','receipt@example.invalid','America/Los_Angeles',now()+interval '1 day',true,'Synthetic affirmative email permission');

UPDATE private.automation_channel_policies SET reply_checked_at=now() WHERE organization_id=pg_temp.cid(1) AND channel='email';
SELECT pg_temp.expect(pg_temp.handoff('resend')->>'transport'='resend','Resend accepts fresh exact-destination evidence');
DO $$ DECLARE authorized jsonb; token uuid; BEGIN
  authorized:=pg_temp.legacy_email('Receipt@Example.Invalid');
  token:=(authorized->>'unsubscribe_token')::uuid;
  PERFORM pg_temp.expect(authorized->>'allowed'='true' AND token IS NOT NULL,'legacy issue with proof');
  PERFORM pg_temp.expect(NOT public.legacy_workflow_email_suppression(token,'another@example.invalid','bounce'),'signed event with another address refuses');
  PERFORM public.automation_unsubscribe(token);
  PERFORM pg_temp.expect(pg_temp.legacy_email('receipt@example.invalid')->>'issue'='skip:The recipient opted out of email','legacy unsubscribe blocks resend');
  PERFORM pg_temp.expect(private.automation_communication_issue(pg_temp.cid(1),pg_temp.cid(2),'email','receipt@example.invalid')='skip:The recipient opted out of email',
    'legacy unsubscribe reaches every email route');
END $$;
UPDATE public.workflow_executions SET current_node_id=pg_temp.cid(73) WHERE id=pg_temp.cid(72);
SELECT pg_temp.expect(public.legacy_workflow_communication_check(pg_temp.cid(72),pg_temp.cid(73),'sms','+12025550127','legacy_sms')->>'allowed'='true',
   'email opt-out does not disable SMS');
SELECT public.sms_record_suppression(pg_temp.cid(1),'+12025550127','provider_block','synthetic-provider-event');
SELECT pg_temp.expect(public.legacy_workflow_communication_check(pg_temp.cid(72),pg_temp.cid(73),'sms','+12025550127','legacy_sms')->>'issue'='skip:The recipient opted out of text messages',
   'legacy SMS blocks provider suppression in an unenrolled organization');
SELECT pg_temp.expect(NOT has_function_privilege('authenticated','public.legacy_workflow_communication_check(uuid,uuid,text,text,text)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.legacy_workflow_email_suppression(uuid,text,text)','EXECUTE'),
  'service operations unavailable to browser users');
-- A signed failure identifies the original SMS even after the workflow owner loses CRM access.
INSERT INTO private.automation_messages(id,organization_id,run_id,node_id,contact_id,contact_type,channel,recipient,sender,owner_id,body)
 SELECT pg_temp.cid(81),pg_temp.cid(1),(c->>'run_id')::uuid,'callback-fixture',pg_temp.cid(4),'lead','sms','+12025550198',
   '+12025550126',pg_temp.cid(2),'Synthetic receipt'
 FROM claims WHERE c->>'node_id'=pg_temp.cid(35)::text;
UPDATE public.profiles SET status='Inactive' WHERE id=pg_temp.cid(2);
SELECT public.automation_record_provider_receipt(pg_temp.cid(81),pg_temp.cid(1),'SM'||repeat('a',32),'failed',now(),'undelivered','21610');
SELECT pg_temp.expect(private.communication_recipient_block_reason(pg_temp.cid(1),'sms','+12025550198')='sms_opt_out',
  'signed asynchronous carrier opt-out is recorded without user access');
SELECT pg_temp.expect(private.communication_recipient_block_reason(pg_temp.cid(11),'sms','+12025550198') IS NULL,
  'signed carrier decision is limited to its organization');
-- Scoped service authorization never inherits the caller's tenant from a forged run ID.
SELECT to_regprocedure('public.automation_sms_authorization(uuid,uuid,uuid,text,text,text,text)') IS NOT NULL AS has_sms_route \gset
\if :has_sms_route
SELECT pg_temp.expect((SELECT bool_and(relrowsecurity) AND count(*)=2 FROM pg_class
  WHERE oid IN ('private.automation_sms_route_policies'::regclass,'private.automation_sms_permission_records'::regclass)),
  'RLS is enabled on both tenant inputs');
SELECT pg_temp.expect(NOT has_table_privilege('authenticated','private.automation_sms_permission_records','INSERT')
  AND NOT has_table_privilege('authenticated','private.automation_sms_route_policies','INSERT')
  AND NOT has_function_privilege('authenticated','public.automation_sms_authorization(uuid,uuid,uuid,text,text,text,text)','EXECUTE')
  AND NOT has_function_privilege('anon','public.automation_sms_authorization(uuid,uuid,uuid,text,text,text,text)','EXECUTE'),
  'browser roles cannot forge proof, opt the route in or use a leased worker authorization');
\endif
ROLLBACK;
