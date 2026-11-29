-- Run on a disposable database after the communications agreement and manual channel migrations.
\set ON_ERROR_STOP on
BEGIN;
CREATE FUNCTION pg_temp.mid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('af112911-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.expect(v boolean,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF v IS DISTINCT FROM true THEN RAISE EXCEPTION 'Manual communications: %',label; END IF; END $$;
INSERT INTO public.organizations(id,name) VALUES(pg_temp.mid(1),'Synthetic office'),(pg_temp.mid(2),'Another office');
INSERT INTO auth.users(id,email) VALUES(pg_temp.mid(10),'operator@example.invalid');
INSERT INTO public.profiles(id,organization_id,status,role,twilio_client_identity)
VALUES(pg_temp.mid(10),pg_temp.mid(1),'Active','Admin','synthetic_manual_caller')
ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,status=excluded.status,role=excluded.role,
  twilio_client_identity=excluded.twilio_client_identity;
INSERT INTO public.phone_numbers(organization_id,phone_number,assignment_type,status)
VALUES(pg_temp.mid(1),'+12025550199','agency','active');
INSERT INTO public.leads(id,organization_id,user_id,phone,email) VALUES
(pg_temp.mid(11),pg_temp.mid(1),pg_temp.mid(10),'(202) 555-0111','Ref@example.invalid'),
(pg_temp.mid(12),pg_temp.mid(1),pg_temp.mid(10),'','email-only@example.invalid'),
(pg_temp.mid(21),pg_temp.mid(2),NULL,'+12025550111','ref@example.invalid');
INSERT INTO public.calls(id,organization_id,agent_id,contact_id,contact_type,contact_phone,caller_id_used,status,direction,dialer_admission_required)
SELECT pg_temp.mid(i),pg_temp.mid(1),pg_temp.mid(10),pg_temp.mid(11),'lead','+12025550111','+12025550199','ringing','outbound',true
FROM generate_series(31,33) i;
SELECT pg_temp.expect(NOT (public.admit_twilio_outbound(pg_temp.mid(31),'synthetic_manual_caller','+12025550111','+12025550199','CA'||lpad('31',32,'0'))->>'admitted')::boolean,
  'signed voice admission checks the actual operator agreement');
SELECT pg_temp.expect(NOT public.authorize_manual_sms_destination(pg_temp.mid(1),pg_temp.mid(10),'+12025550111'),'legacy SMS blocks pending user');
INSERT INTO public.sms_dispatches(organization_id,request_key,payload_hash,phone_e164,from_number,body,purpose,actor_id,contact_id,contact_type,evidence_ids)
VALUES(pg_temp.mid(1),'manual:'||pg_temp.mid(10)||':'||pg_temp.mid(41),'fixture','+12025550111','+12025550199','fixture','manual',pg_temp.mid(10),pg_temp.mid(11),'lead','{}');
DO $$ BEGIN
  BEGIN
    UPDATE public.sms_dispatches SET state='attempting' WHERE organization_id=pg_temp.mid(1);
    RAISE EXCEPTION 'Missing agreement allowed a manual provider attempt.';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claims', jsonb_build_object('sub',pg_temp.mid(10),'role','authenticated','app_metadata',
  jsonb_build_object('organization_id',pg_temp.mid(1),'role','Admin'))::text,true);
SET LOCAL ROLE authenticated;
SELECT public.accept_communications_agreement(public.get_my_communications_agreement()->>'version',pg_temp.mid(10),pg_temp.mid(1));
SELECT pg_temp.expect(public.get_contact_communication_channels(pg_temp.mid(1),pg_temp.mid(12),'lead') =
  '{"email":null,"sms":"missing_destination","call":"missing_destination"}'::jsonb,'email-only referral is reachable');
SELECT pg_temp.expect(public.get_contact_communication_channels(pg_temp.mid(1),pg_temp.mid(11),'lead') =
  '{"email":null,"sms":null,"call":null}'::jsonb,'manual lead defaults eligible');
SELECT pg_temp.expect(public.authorize_contact_email_send(pg_temp.mid(1),pg_temp.mid(11),'lead',' ref@example.invalid '),'current email accepted');
SELECT pg_temp.expect(NOT public.authorize_contact_email_send(pg_temp.mid(1),pg_temp.mid(11),'lead','different@example.invalid'),'arbitrary mailbox refused');
SELECT public.record_contact_communication_opt_out(pg_temp.mid(1),pg_temp.mid(11),'lead','email');
SELECT pg_temp.expect(NOT public.authorize_contact_email_send(pg_temp.mid(1),pg_temp.mid(11),'lead','ref@example.invalid'),'email request blocks Gmail');
DO $$ BEGIN
  BEGIN
    PERFORM public.record_contact_communication_opt_out(pg_temp.mid(2),pg_temp.mid(21),'lead','all');
    RAISE EXCEPTION 'Unauthorized cross-tenant opt-out.';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT pg_temp.expect((public.admit_twilio_outbound(pg_temp.mid(32),'synthetic_manual_caller','+12025550111','+12025550199','CA'||lpad('32',32,'0'))->>'admitted')::boolean,'accepted user can dial');
SELECT pg_temp.expect(public.authorize_manual_sms_destination(pg_temp.mid(1),pg_temp.mid(10),'+12025550111'),'email opt-out leaves texting available');
UPDATE public.sms_dispatches SET state='attempting' WHERE organization_id=pg_temp.mid(1);
SELECT public.sms_record_suppression(pg_temp.mid(1),'+12025550111','stop','inbound:synthetic');
SELECT public.sms_record_suppression(pg_temp.mid(1),'+12025550111','stop','inbound:synthetic');
SELECT pg_temp.expect(private.communication_recipient_block_reason(pg_temp.mid(1),'sms','(202) 555-0111')='sms_opt_out' AND
  private.communication_recipient_block_reason(pg_temp.mid(1),'voice','2025550111') IS NULL,'STOP blocks SMS only');
INSERT INTO public.leads(id,organization_id,user_id,phone,email,status) VALUES
(pg_temp.mid(13),pg_temp.mid(1),pg_temp.mid(10),'2025550111',' REF@EXAMPLE.INVALID ',' Do Not Call '),
(pg_temp.mid(14),pg_temp.mid(1),pg_temp.mid(10),'unknown','','DNC');
UPDATE public.leads SET status='New' WHERE id=pg_temp.mid(13);
SELECT pg_temp.expect(private.communication_recipient_block_reason(pg_temp.mid(1),'sms','2025550111')='dnc' AND
  private.communication_recipient_block_reason(pg_temp.mid(1),'voice','+12025550111')='dnc','explicit import DNC survives later updates');
SELECT pg_temp.expect(NOT (public.admit_twilio_outbound(pg_temp.mid(33),'synthetic_manual_caller','+12025550111','+12025550199','CA'||lpad('33',32,'0'))->>'admitted')::boolean,'DNC reaches actual voice admission');
SELECT pg_temp.expect(private.communication_recipient_block_reason(pg_temp.mid(2),'sms','2025550111') IS NULL AND
  private.communication_recipient_block_reason(pg_temp.mid(2),'email','ref@example.invalid') IS NULL,'unrelated tenant remains available');
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect(public.get_contact_communication_channels(pg_temp.mid(1),pg_temp.mid(13),'lead') =
  '{"email":"email_opt_out","sms":"dnc","call":"dnc"}'::jsonb,'reimport inherits applicable restrictions');
SELECT public.record_contact_communication_opt_out(pg_temp.mid(1),pg_temp.mid(12),'lead','all');
SELECT pg_temp.expect(NOT public.authorize_contact_email_send(pg_temp.mid(1),pg_temp.mid(12),'lead','email-only@example.invalid'),'all supports referral with missing phone');
ROLLBACK;
