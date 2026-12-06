-- Run on the disposable, SMS-eligibility database after the v3 rehearsal.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Synthetic workflow sender database required';
  END IF;
END $$;
CREATE FUNCTION pg_temp.sid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('aacc0000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;

-- A new registered campaign uses the standard agency permission source. The legacy
-- fixture's website and configured-only campaign restrictions remain in place.
UPDATE public.a2p_registrations SET campaign_sid='QE'||repeat('f',32),last_synced_at=now()
 WHERE organization_id=pg_temp.sid(90);
UPDATE public.a2p_numbers SET checked_at=now() WHERE organization_id=pg_temp.sid(90);
-- Old held runs are still preserved, but this test leases only its newly created cases.
UPDATE private.automation_runs SET due_at=now()+interval '2 hours'
 WHERE organization_id=pg_temp.sid(90) AND status IN ('queued','waiting','held');
UPDATE private.automation_channel_policies SET daily_limit=100,reply_checked_at=now(),
 local_start=((clock_timestamp() AT TIME ZONE 'UTC')-interval '1 hour')::time,
 local_end=((clock_timestamp() AT TIME ZONE 'UTC')+interval '1 hour')::time
 WHERE organization_id=pg_temp.sid(90) AND channel='sms';
INSERT INTO public.area_code_mapping(area_code,state,city) VALUES
 ('202','DC','Washington'),('415','CA','San Francisco'),('650','CA','San Mateo'),('702','NV','Las Vegas')
 ON CONFLICT (area_code) DO UPDATE SET state=excluded.state,city=excluded.city;
INSERT INTO public.phone_numbers(id,organization_id,phone_number,status,assignment_type,twilio_sid,daily_call_limit)
 VALUES(pg_temp.sid(1110),pg_temp.sid(90),'+14155550181','active','agency','PN'||repeat('0',30)||'d1',500);
INSERT INTO public.a2p_numbers(organization_id,phone_number_id,phone_sid,messaging_service_sid,status,pool_member,checked_at)
 VALUES(pg_temp.sid(90),pg_temp.sid(1110),'PN'||repeat('0',30)||'d1','MG'||repeat('0',30)||'b1','registered',true,now());
UPDATE public.sms_agency_policies SET selected_phone_ids=ARRAY[pg_temp.sid(92),pg_temp.sid(1110)]
 WHERE organization_id=pg_temp.sid(90);

CREATE FUNCTION pg_temp.publish_sender(w int,mode text,version_ int DEFAULT 4,revision_ int DEFAULT 0)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  session_revision bigint:=(public.automation_session_context()->>'revision')::bigint;
  config_ jsonb:=jsonb_build_object('body','From-number test.');
  graph_ jsonb;
BEGIN
  IF version_=4 THEN config_:=config_||jsonb_build_object('sender_mode',mode); END IF;
  IF mode='specific' THEN config_:=config_||jsonb_build_object('sender_number_id',pg_temp.sid(1110)); END IF;
  graph_:=jsonb_build_object('format',1,'settings','{"reentry":"once","stop_on_reply":false}'::jsonb,
    'nodes',jsonb_build_array(jsonb_build_object('id',pg_temp.sid(1120),'type','lead_created','version',1,'config','{}'::jsonb),
      jsonb_build_object('id',pg_temp.sid(1121),'type','send_sms','version',version_,'config',config_)),
    'edges',jsonb_build_array(jsonb_build_object('id',pg_temp.sid(1122),'source',pg_temp.sid(1120),'target',pg_temp.sid(1121))));
  PERFORM public.save_automation_draft(pg_temp.sid(w),'Synthetic sender '||w,graph_,revision_,session_revision);
  PERFORM public.publish_automation(pg_temp.sid(w),revision_+1,session_revision,'{"dispatch_enabled":true,"enrollment_enabled":true}');
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',pg_temp.sid(91)::text,true);
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.sid(91),'role','authenticated','session_id',pg_temp.sid(93),
   'app_metadata',jsonb_build_object('organization_id',pg_temp.sid(90)))::text,true);
SELECT pg_temp.publish_sender(1200,'local_presence');
SELECT pg_temp.publish_sender(1201,'specific');
SELECT pg_temp.publish_sender(1202,'automatic');
SELECT pg_temp.publish_sender(1203,'local_presence');
SELECT pg_temp.publish_sender(1204,'automatic',3);
RESET ROLE;

CREATE FUNCTION pg_temp.sender_run(n int,w int,area text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE e private.automation_events; boundary uuid; destination text:='+1'||area||'555'||lpad(n::text,4,'0');
BEGIN
  INSERT INTO public.leads(id,organization_id,first_name,phone,user_id,assigned_agent_id)
    VALUES(pg_temp.sid(1300+n),pg_temp.sid(90),'Test',destination,pg_temp.sid(91),pg_temp.sid(91))
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO private.automation_recipient_facts(organization_id,contact_id,contact_type,channel,destination,timezone_name,valid_until,evidence_reference)
    SELECT pg_temp.sid(90),pg_temp.sid(1300+n),'lead','sms',destination,'UTC',now()+interval '1 day','Synthetic timezone'
    WHERE NOT EXISTS(SELECT FROM private.automation_recipient_facts WHERE organization_id=pg_temp.sid(90)
       AND contact_id=pg_temp.sid(1300+n) AND channel='sms');
  SELECT * INTO STRICT e FROM private.automation_events WHERE organization_id=pg_temp.sid(90) AND contact_id=pg_temp.sid(1300+n) AND event_type='lead_created';
  SELECT id INTO STRICT boundary FROM public.automation_intervals WHERE organization_id=e.organization_id AND workflow_id=pg_temp.sid(w) AND ends_at IS NULL;
  IF private.automation_admit_event(e,boundary)<>1 THEN RAISE EXCEPTION 'Missing sender run %, %',n,w; END IF;
  UPDATE private.automation_events SET processed_at=now() WHERE id=e.id;
END $$;
SELECT pg_temp.sender_run(n,w,area) FROM (VALUES
 (1,1200,'415'),(1,1202,'415'),(2,1200,'650'),(3,1200,'702'),(4,1200,'415'),(5,1200,'415'),
 (6,1201,'415'),(7,1201,'415'),(7,1202,'415'),(8,1201,'702'),(9,1201,'702'),(10,1200,'415'),
 (11,1200,'415'),(12,1203,'702'),(13,1200,'415'),(14,1204,'415'),(15,1200,'702'),
 (16,1200,'415'),(17,1200,'702'),(18,1200,'415')
) cases(n,w,area);
INSERT INTO private.contact_number_affinities(organization_id,phone_e164,sms_number_id,sms_number,sms_state)
 SELECT pg_temp.sid(90),phone,pg_temp.sid(92),'+12025550181','established' FROM public.leads WHERE id IN (pg_temp.sid(1304),pg_temp.sid(1306));
INSERT INTO private.contact_number_affinities(organization_id,phone_e164,voice_number_id,voice_number,voice_state)
 SELECT pg_temp.sid(90),phone,pg_temp.sid(92),'+12025550181','established' FROM public.leads WHERE id=pg_temp.sid(1305);
INSERT INTO private.contact_number_affinities(organization_id,phone_e164,sms_number_id,sms_number,sms_state)
 SELECT pg_temp.sid(90),phone,pg_temp.sid(1110),'+14155550181','established' FROM public.leads WHERE id=pg_temp.sid(1316);
INSERT INTO private.contact_number_affinities(organization_id,phone_e164,history_state)
 SELECT pg_temp.sid(90),phone,'needs_review' FROM public.leads WHERE id=pg_temp.sid(1313);
-- Its queued lead retains the original local version when this workflow changes to a fixed line.
SET LOCAL ROLE authenticated;
SELECT pg_temp.publish_sender(1203,'specific',4,2);
RESET ROLE;
COMMIT;
