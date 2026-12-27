-- Roll back all synthetic history, including operator resolutions.
BEGIN;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Synthetic SMS runner required';
  END IF;
END $$;
CREATE FUNCTION pg_temp.recovery_check(ok boolean,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'SMS recovery failed: %',label; END IF; END $$;
CREATE FUNCTION pg_temp.r(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('09de0000-12ab-4abc-8def-'||lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.recovery_sid() RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT 'SM'||repeat('e',32) $$;
CREATE FUNCTION pg_temp.recovery_account() RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT 'AC'||repeat('e',32) $$;

DO $$
DECLARE
  old_observer oid:='public.observe_contact_inbound_sms(uuid,text,text,text,text,text)'::regprocedure;
  observer oid:='public.observe_receipted_inbound_sms(uuid,text,text,text,text,text)'::regprocedure;
  reviewer oid:='private.reconcile_held_inbound_sms(uuid,text,uuid,text,bytea,bytea)'::regprocedure;
  caller text;
BEGIN
  PERFORM pg_temp.recovery_check((SELECT count(*)=2 AND bool_and(proowner='postgres'::regrole
    AND 'search_path=""'=ANY(proconfig) AND prosecdef=(oid=observer))
    FROM pg_proc WHERE oid IN (observer,reviewer)),'definer only for new observation');
  FOREACH caller IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    PERFORM pg_temp.recovery_check(NOT has_function_privilege(caller,old_observer,'EXECUTE')
      AND NOT has_function_privilege(caller,reviewer,'EXECUTE')
      AND has_function_privilege(caller,observer,'EXECUTE')=(caller='service_role'),'exact authority for '||caller);
  END LOOP;
END $$;

INSERT INTO public.organizations(id,name) VALUES (pg_temp.r(1),'Recovery A'),(pg_temp.r(2),'Recovery B');
INSERT INTO auth.users(id,email) VALUES(pg_temp.r(11),'recovery11@example.invalid');
INSERT INTO public.phone_numbers(id,organization_id,phone_number,twilio_sid,status,assignment_type)
  VALUES(pg_temp.r(3),pg_temp.r(1),'+15045550194','PN'||repeat('e',32),'active','agency');
-- The independent fixture records a historic commit from an older writer.
-- Another agency holding the same SID must not enter the decision.
INSERT INTO public.messages(id,organization_id,provider_message_id,direction,from_number,to_number,body,status,created_at)
  SELECT pg_temp.r(100+n),pg_temp.r(n),pg_temp.recovery_sid(),'inbound','+15045550101','+15045550194',
    'Synthetic legacy text','received','2026-01-01T00:00:00Z' FROM generate_series(1,2) n;

SET LOCAL ROLE service_role;
SET LOCAL request.jwt.claims='{"role":"service_role"}';
DO $$
DECLARE org uuid:=pg_temp.r(1); sid text:=pg_temp.recovery_sid(); account text:=pg_temp.recovery_account();
BEGIN
  BEGIN
    PERFORM public.observe_contact_inbound_sms(org,'+15045550101','+15045550194',sid,account,'Synthetic legacy text');
    RAISE EXCEPTION 'Old observer still callable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- Already-observed stale invocations try each insert independently.
  BEGIN
    INSERT INTO public.messages(organization_id,direction,status,body,from_number,to_number,provider_message_id)
      VALUES(org,'inbound','received','Synthetic legacy text','+15045550101','+15045550194',sid);
    RAISE EXCEPTION 'Legacy message accepted';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM<>'inbound_sms_receipt_required' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.contact_activities(organization_id,contact_type,contact_id,activity_type,description)
      VALUES(org,'lead',pg_temp.r(91),'sms','Received SMS: synthetic');
    RAISE EXCEPTION 'Legacy activity accepted';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM<>'inbound_sms_receipt_required' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.notifications(organization_id,user_id,type,title,event_key)
      VALUES(org,pg_temp.r(92),'inbound_sms','Synthetic legacy alert','inbound_sms:'||sid);
    RAISE EXCEPTION 'Legacy alert accepted';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM<>'inbound_sms_receipt_required' THEN RAISE; END IF;
  END;

  PERFORM public.observe_receipted_inbound_sms(org,'+15045550101','+15045550194',sid,account,'Synthetic legacy text');
  FOR i IN 1..2 LOOP
    PERFORM pg_temp.recovery_check(public.store_inbound_sms(org,'+15045550101','+15045550194',sid,account,
      'Synthetic legacy text')='review','a signed delivery alone does not prove an old commit');
  END LOOP;
END $$;
RESET ROLE;

DO $$
DECLARE
  org uuid:=pg_temp.r(1); sid text:=pg_temp.recovery_sid(); msg uuid:=pg_temp.r(101);
  account text:=pg_temp.recovery_account();
  -- Neither commitment is derived from a SELECT against the application tables.
  provider bytea:=sha256(convert_to(jsonb_build_array(1,org,sid,account,'+15045550101','+15045550194',
    'Synthetic legacy text')::text,'UTF8'));
  committed bytea:=sha256(convert_to(jsonb_build_array(1,org,sid,msg,NULL,NULL,NULL,1767225600000000)::text,'UTF8'));
  attempt record;
BEGIN
  FOR attempt IN SELECT * FROM (VALUES
    (NULL,msg,account,provider,committed), (org,NULL,account,provider,committed),
    (org,msg,NULL,provider,committed), (org,msg,account,NULL,committed), (org,msg,account,provider,NULL),
    (org,msg,account,committed,provider), (org,msg,account,provider,provider),
    (org,msg,'AC'||repeat('f',32),provider,committed), (org,pg_temp.r(102),account,provider,committed),
    (pg_temp.r(2),pg_temp.r(102),account,provider,committed)
  ) args(o,m,a,p,c) LOOP
    PERFORM pg_temp.recovery_check(private.reconcile_held_inbound_sms(attempt.o,sid,attempt.m,attempt.a,
      attempt.p,attempt.c)=false,'missing or conflicting proof');
  END LOOP;

  INSERT INTO public.messages(id,organization_id,provider_message_id,direction,from_number,to_number,body,status)
    VALUES(pg_temp.r(103),org,sid,'inbound','+15045550101','+15045550194','Synthetic legacy text','received');
  PERFORM pg_temp.recovery_check(NOT private.reconcile_held_inbound_sms(org,sid,msg,account,provider,committed),
    'multiple rows require review');
  DELETE FROM public.messages WHERE id=pg_temp.r(103);
  UPDATE public.messages SET created_by=pg_temp.r(11) WHERE id=msg;
  PERFORM pg_temp.recovery_check(NOT private.reconcile_held_inbound_sms(org,sid,msg,account,provider,committed),
    'user-authored history');
  UPDATE public.messages SET created_by=NULL,from_number='' WHERE id=msg;
  PERFORM pg_temp.recovery_check(NOT private.reconcile_held_inbound_sms(org,sid,msg,account,provider,committed),
    'unresolvable endpoint');
  UPDATE public.messages SET from_number='+15045550101',sent_at=NULL WHERE id=msg;
  PERFORM pg_temp.recovery_check(NOT private.reconcile_held_inbound_sms(org,sid,msg,account,provider,committed),
    'missing timestamp');
  UPDATE public.messages SET sent_at=created_at,body='Changed' WHERE id=msg;
  PERFORM pg_temp.recovery_check(NOT private.reconcile_held_inbound_sms(org,sid,msg,account,provider,committed),
    'body mismatch');
  UPDATE public.messages SET body='Synthetic legacy text',contact_type='lead',contact_id=pg_temp.r(11) WHERE id=msg;
  PERFORM pg_temp.recovery_check(NOT private.reconcile_held_inbound_sms(org,sid,msg,account,provider,committed),
    'original link changed');
  UPDATE public.messages SET contact_type=NULL,contact_id=NULL WHERE id=msg;

  PERFORM pg_temp.recovery_check(private.reconcile_held_inbound_sms(org,sid,msg,account,provider,committed),
    'both independent proofs match');
  PERFORM pg_temp.recovery_check(NOT private.reconcile_held_inbound_sms(org,sid,msg,account,provider,committed),
    'already resolved');
END $$;
SET LOCAL ROLE service_role;
SELECT pg_temp.recovery_check(public.store_inbound_sms(pg_temp.r(1),'+15045550101','+15045550194',
  pg_temp.recovery_sid(),pg_temp.recovery_account(),'Synthetic legacy text')='replay','acknowledged without rewriting');
RESET ROLE;
SELECT pg_temp.recovery_check(
  (SELECT count(*)=1 AND bool_and(message_id=pg_temp.r(101)) FROM private.inbound_sms_receipts
    WHERE organization_id IN (pg_temp.r(1),pg_temp.r(2)))
  AND (SELECT count(*)=2 FROM public.messages WHERE organization_id IN (pg_temp.r(1),pg_temp.r(2)))
  AND NOT EXISTS(SELECT FROM public.contact_activities WHERE organization_id=pg_temp.r(1))
  AND NOT EXISTS(SELECT FROM public.notifications WHERE organization_id=pg_temp.r(1)),'no new effects');
ROLLBACK;
