-- Disposable synthetic agencies only. Test envelopes exercise wire validation,
-- not encryption. Edge tests separately prove signature and payload integrity.
BEGIN;
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Synthetic SMS runner required';
  END IF;
END $$;
SET LOCAL statement_timeout='30s';
SET LOCAL lock_timeout='3s';

CREATE FUNCTION pg_temp.expect_retention(ok boolean,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'Inbox retention: %', label; END IF; END $$;
CREATE FUNCTION pg_temp.org(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT ('09de9000-12ab-4abc-8def-'||lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.msg(n integer) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT 'SM'||lpad(n::text,32,'c')
$$;
CREATE FUNCTION pg_temp.wrap(n integer) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT 'v1.'||repeat('A',16)||'.'||encode(sha256(convert_to(n::text,'UTF8')),'base64')
$$;
CREATE FUNCTION pg_temp.save_sms(n integer,org integer DEFAULT 1) RETURNS text LANGUAGE sql AS $$
  SELECT public.capture_inbound_sms(pg_temp.org(org),pg_temp.msg(n),repeat('a',64),pg_temp.wrap(n))
$$;
CREATE FUNCTION pg_temp.finish_sms(n integer,ticket uuid,fp text DEFAULT repeat('a',64)) RETURNS text LANGUAGE sql AS $$
  SELECT public.finish_inbound_sms(pg_temp.org(1),pg_temp.msg(n),ticket,fp,
    '+15045550148','+15045550198','AC'||repeat('c',32),'STOP')
$$;

DO $$
DECLARE t regclass; r text; f regprocedure;
BEGIN
  FOREACH t IN ARRAY ARRAY['private.inbound_sms_retention'::regclass,'private.inbound_sms_writer_gates'::regclass] LOOP
    PERFORM pg_temp.expect_retention((SELECT relrowsecurity AND relowner='postgres'::regrole
      FROM pg_class WHERE oid=t) AND NOT EXISTS (SELECT FROM pg_policy WHERE polrelid=t),'owner and RLS');
    FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
      PERFORM pg_temp.expect_retention(NOT has_table_privilege(r,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        AND NOT has_any_column_privilege(r,t,'SELECT,INSERT,UPDATE,REFERENCES'),'no direct access');
    END LOOP;
  END LOOP;
  FOREACH f IN ARRAY ARRAY[
    'public.capture_inbound_sms(uuid,text,text,text)'::regprocedure,
    'public.claim_inbound_sms(uuid,text)'::regprocedure,
    'public.finish_inbound_sms(uuid,text,uuid,text,text,text,text,text)'::regprocedure,
    'public.hold_inbound_sms(uuid,text,uuid)'::regprocedure
  ] LOOP
    PERFORM pg_temp.expect_retention((SELECT prosecdef AND proowner='postgres'::regrole
      AND 'search_path=""'=ANY(proconfig) FROM pg_proc WHERE oid=f),'pinned service functions');
    FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
      PERFORM pg_temp.expect_retention(has_function_privilege(r,f,'EXECUTE')=(r='service_role'),'service only');
    END LOOP;
  END LOOP;
END $$;

INSERT INTO public.organizations(id,name) VALUES(pg_temp.org(1),'Capture A'),(pg_temp.org(2),'Capture B');
INSERT INTO public.phone_numbers(id,organization_id,phone_number,twilio_sid,status,assignment_type)
  VALUES(pg_temp.org(3),pg_temp.org(1),'+15045550198','PN'||repeat('c',32),'active','agency');
-- Existing unreceipted history must be held instead of adopted.
INSERT INTO public.messages(organization_id,direction,from_number,to_number,provider_message_id,body,status)
  VALUES(pg_temp.org(1),'inbound','+15045550148','+15045550198',pg_temp.msg(6),'Existing','received');

SET LOCAL ROLE service_role;
SET LOCAL request.jwt.claims='{"role":"service_role"}';
DO $$
DECLARE bad text;
BEGIN
  FOREACH bad IN ARRAY ARRAY[NULL,'plaintext','v1.AA.AA',repeat('A',262145),
    'v1.'||repeat('A',16)||'.AQ==','v1.'||repeat('A',16)||'.'||repeat('x',23)] LOOP
    BEGIN
      PERFORM public.capture_inbound_sms(pg_temp.org(1),pg_temp.msg(9),repeat('a',64),bad);
      RAISE EXCEPTION 'Invalid envelope accepted';
    EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  END LOOP;
  BEGIN
    PERFORM public.capture_inbound_sms(pg_temp.org(1),pg_temp.msg(9),repeat('A',64),pg_temp.wrap(9));
    RAISE EXCEPTION 'Noncanonical fingerprint accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.claim_inbound_sms(NULL,NULL);
    RAISE EXCEPTION 'Unscoped claim accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

  PERFORM public.sms_record_suppression(pg_temp.org(1),'+15045550148','stop','inbound:'||pg_temp.msg(1));
  PERFORM pg_temp.expect_retention(pg_temp.save_sms(1)='pending','capture while paused');
  PERFORM pg_temp.expect_retention(public.capture_inbound_sms(pg_temp.org(1),pg_temp.msg(1),
    repeat('a',64),pg_temp.wrap(98))='pending','retry with different IV or ciphertext');
  PERFORM pg_temp.expect_retention(pg_temp.save_sms(1,2)='pending','independent agency');
  PERFORM pg_temp.expect_retention(public.claim_inbound_sms(pg_temp.org(1),NULL) IS NULL,'no gate');
END $$;
RESET ROLE;

SELECT pg_temp.expect_retention(EXISTS (SELECT FROM private.communications_local_sms_restrictions
  WHERE organization_id=pg_temp.org(1) AND reason='stop' AND source_id='inbound:'||pg_temp.msg(1)),
  'STOP recorded before work begins');
INSERT INTO private.inbound_sms_writer_gates(organization_id) VALUES(pg_temp.org(1)),(pg_temp.org(2));
SELECT pg_temp.expect_retention(public.claim_inbound_sms(pg_temp.org(1),pg_temp.msg(1)) IS NULL,'default closed');
UPDATE private.inbound_sms_writer_gates SET enabled=true WHERE organization_id=pg_temp.org(1);

SET LOCAL ROLE service_role;
DO $$
DECLARE item jsonb; ticket uuid;
BEGIN
  PERFORM pg_temp.expect_retention(pg_temp.save_sms(2)='pending','second due');
  item := public.claim_inbound_sms(pg_temp.org(1),NULL);
  ticket := (item->>'lease')::uuid;
  PERFORM pg_temp.expect_retention(item=jsonb_build_object('org',pg_temp.org(1),'sid',pg_temp.msg(1),
    'fingerprint',repeat('a',64),'envelope',pg_temp.wrap(1),'lease',ticket) AND ticket IS NOT NULL,
    'oldest original envelope only');
  PERFORM set_config('agentflow.first_ticket',ticket::text,true);
  PERFORM pg_temp.expect_retention(public.claim_inbound_sms(pg_temp.org(1),pg_temp.msg(1)) IS NULL,'exclusive lease');
  PERFORM pg_temp.expect_retention(public.claim_inbound_sms(pg_temp.org(2),NULL) IS NULL,'other gate stays closed');
  PERFORM pg_temp.expect_retention(pg_temp.finish_sms(1,gen_random_uuid())='held','wrong lease');
  PERFORM pg_temp.expect_retention(pg_temp.finish_sms(1,ticket,repeat('b',64))='held','wrong fingerprint');
  PERFORM pg_temp.expect_retention(NOT public.hold_inbound_sms(pg_temp.org(2),pg_temp.msg(1),ticket),'wrong agency');
  PERFORM pg_temp.expect_retention(public.finish_inbound_sms(pg_temp.org(2),pg_temp.msg(1),ticket,
    repeat('a',64),'+15045550148','+15045550198','AC'||repeat('c',32),'STOP')='held','cross-agency finish');
END $$;
RESET ROLE;
UPDATE private.inbound_sms_writer_gates SET enabled=false WHERE organization_id=pg_temp.org(1);
SELECT pg_temp.expect_retention(pg_temp.finish_sms(1,current_setting('agentflow.first_ticket')::uuid)='held','paused writer');
UPDATE private.inbound_sms_writer_gates SET enabled=true WHERE organization_id=pg_temp.org(1);
SELECT pg_temp.expect_retention(pg_temp.finish_sms(1,current_setting('agentflow.first_ticket')::uuid)='held','stale after reopen');
SELECT pg_temp.expect_retention(NOT EXISTS(SELECT FROM public.messages WHERE organization_id=pg_temp.org(1)
  AND provider_message_id=pg_temp.msg(1)),'no early side effect');

SET LOCAL ROLE service_role;
DO $$
DECLARE ticket uuid;
BEGIN
  ticket := (public.claim_inbound_sms(pg_temp.org(1),pg_temp.msg(1))->>'lease')::uuid;
  PERFORM pg_temp.expect_retention(ticket<>current_setting('agentflow.first_ticket')::uuid,'new lease');
  PERFORM public.sms_record_suppression(pg_temp.org(1),'+15045550148','stop','inbound:'||pg_temp.msg(1));
  PERFORM pg_temp.expect_retention(pg_temp.finish_sms(1,ticket)='stored','committed');
  PERFORM pg_temp.expect_retention(pg_temp.finish_sms(1,ticket)='held','lease consumed');
  PERFORM pg_temp.expect_retention(pg_temp.save_sms(1)='committed','lost acknowledgement');
  PERFORM pg_temp.expect_retention(public.capture_inbound_sms(pg_temp.org(1),pg_temp.msg(1),
    repeat('f',64),pg_temp.wrap(1))='review','committed conflict');
  PERFORM pg_temp.expect_retention(pg_temp.save_sms(1)='committed','commit stays final');

  ticket := (public.claim_inbound_sms(pg_temp.org(1),NULL)->>'lease')::uuid;
  PERFORM pg_temp.expect_retention(public.capture_inbound_sms(pg_temp.org(1),pg_temp.msg(2),
    repeat('f',64),pg_temp.wrap(88))='review','leased conflict');
  PERFORM pg_temp.expect_retention(pg_temp.finish_sms(2,ticket)='held' AND pg_temp.save_sms(2)='review','conflict holds');
  PERFORM pg_temp.expect_retention(pg_temp.save_sms(3)='pending','hold fixture');
  ticket := (public.claim_inbound_sms(pg_temp.org(1),pg_temp.msg(3))->>'lease')::uuid;
  PERFORM pg_temp.expect_retention(public.hold_inbound_sms(pg_temp.org(1),pg_temp.msg(3),ticket),'permanent failure');
  PERFORM pg_temp.expect_retention(pg_temp.save_sms(3)='review','no automatic reactivation');
  PERFORM pg_temp.expect_retention(pg_temp.save_sms(4)='pending','retry fixture');
  ticket := (public.claim_inbound_sms(pg_temp.org(1),pg_temp.msg(4))->>'lease')::uuid;
  PERFORM set_config('agentflow.expiring_ticket',ticket::text,true);
END $$;
RESET ROLE;

SELECT pg_temp.expect_retention((SELECT count(*)=1 FROM public.messages
  WHERE organization_id=pg_temp.org(1) AND provider_message_id=pg_temp.msg(1)) AND
  (SELECT count(*)=1 FROM private.communications_local_sms_restrictions
   WHERE organization_id=pg_temp.org(1) AND source_id='inbound:'||pg_temp.msg(1)),'one history and one STOP');
SELECT pg_temp.expect_retention((SELECT envelope IS NULL AND lease IS NULL AND state='committed'
  FROM private.inbound_sms_retention WHERE organization_id=pg_temp.org(1) AND provider_sid=pg_temp.msg(1))
  AND (SELECT envelope=pg_temp.wrap(2) AND state='review' FROM private.inbound_sms_retention
    WHERE organization_id=pg_temp.org(1) AND provider_sid=pg_temp.msg(2)),'erasure or immutable hold');

UPDATE private.inbound_sms_retention SET lease_until=clock_timestamp()-interval '1 second'
  WHERE organization_id=pg_temp.org(1) AND provider_sid=pg_temp.msg(4);
SELECT pg_temp.expect_retention(pg_temp.finish_sms(4,current_setting('agentflow.expiring_ticket')::uuid)='held'
  AND public.claim_inbound_sms(pg_temp.org(1),NULL) IS NULL,'expired lease and backoff');
UPDATE private.inbound_sms_retention SET next_attempt_at=clock_timestamp()-interval '1 second'
  WHERE organization_id=pg_temp.org(1) AND provider_sid=pg_temp.msg(4);
SELECT pg_temp.expect_retention((public.claim_inbound_sms(pg_temp.org(1),NULL)->>'lease')::uuid
  <>current_setting('agentflow.expiring_ticket')::uuid,'restart acquires new lease');
SELECT pg_temp.save_sms(5);
UPDATE private.inbound_sms_retention SET created_at=clock_timestamp()-interval '25 hours'
  WHERE organization_id=pg_temp.org(1) AND provider_sid=pg_temp.msg(5);
UPDATE private.inbound_sms_retention SET lease_until=clock_timestamp()-interval '1 second',
  next_attempt_at=clock_timestamp()-interval '1 second',attempts=8
  WHERE organization_id=pg_temp.org(1) AND provider_sid=pg_temp.msg(4);
SELECT pg_temp.expect_retention(public.claim_inbound_sms(pg_temp.org(1),NULL) IS NULL,'exhaustion');
SELECT pg_temp.expect_retention((SELECT count(*)=2 FROM private.inbound_sms_retention
  WHERE organization_id=pg_temp.org(1) AND provider_sid IN (pg_temp.msg(4),pg_temp.msg(5))
    AND state='review' AND envelope IS NOT NULL),'both retry limits hold ciphertext');

SET LOCAL ROLE service_role;
DO $$
DECLARE ticket uuid;
BEGIN
  PERFORM pg_temp.save_sms(6);
  ticket := (public.claim_inbound_sms(pg_temp.org(1),pg_temp.msg(6))->>'lease')::uuid;
  PERFORM pg_temp.expect_retention(pg_temp.finish_sms(6,ticket)='review','earlier public row is insufficient');
  PERFORM pg_temp.expect_retention(pg_temp.save_sms(6)='review','legacy row remains held');

  PERFORM pg_temp.expect_retention(public.store_inbound_sms(pg_temp.org(1),'+15045550148',
    '+15045550198',pg_temp.msg(7),'AC'||repeat('c',32),'STOP')='stored','prior receipt');
  PERFORM pg_temp.save_sms(7);
  ticket := (public.claim_inbound_sms(pg_temp.org(1),pg_temp.msg(7))->>'lease')::uuid;
  PERFORM pg_temp.expect_retention(pg_temp.finish_sms(7,ticket)='replay','verified prior receipt');
END $$;
RESET ROLE;
SELECT pg_temp.expect_retention((SELECT count(*)=1 FROM public.messages WHERE organization_id=pg_temp.org(1)
  AND provider_message_id=pg_temp.msg(7)) AND NOT EXISTS(SELECT FROM public.sms_dispatches
    WHERE organization_id IN (pg_temp.org(1),pg_temp.org(2))),'one replay effect and zero sends');
ROLLBACK;
