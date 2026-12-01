-- Refuse to abandon suppressions gathered on destinations the older patch cannot represent.
DO $$ BEGIN
  IF EXISTS(SELECT FROM private.communications_local_sms_restrictions) THEN
    RAISE EXCEPTION 'Keep contact suppression enforcement active until all local restrictions have a verified equivalent.';
  END IF;
END $$;
DROP TRIGGER guard_manual_sms_agreement ON public.sms_dispatches;
DROP FUNCTION private.guard_manual_sms_agreement();
DROP FUNCTION public.authorize_manual_sms_destination(uuid,uuid,text);
DROP FUNCTION public.authorize_contact_email_send(uuid,uuid,text,text);
DROP FUNCTION public.record_contact_communication_opt_out(uuid,uuid,text,text);
DROP FUNCTION public.get_contact_communication_channels(uuid,uuid,text);
DROP FUNCTION private.contact_communication_destinations(uuid,uuid,text);
DROP TRIGGER lock_email_suppression_write ON private.automation_email_suppressions;
DROP FUNCTION private.lock_email_suppression_write();
DROP FUNCTION private.lock_communication_email(uuid,text);
DROP INDEX private.automation_email_suppressions_normalized_destination;
DROP TRIGGER contact_status_dnc ON public.leads;
DROP TRIGGER contact_status_dnc ON public.recruits;
DROP FUNCTION private.capture_contact_status_dnc();
DROP FUNCTION private.record_status_dnc(uuid,text,uuid);
-- Previously captured genuine DNC requests remain in the existing DNC list.
CREATE OR REPLACE FUNCTION private.affinity_admit_original(p_call_id uuid,p_identity text,p_to text,p_caller_id text,p_parent_sid text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE ca public.calls; p public.profiles; cl public.campaign_leads; c public.campaigns;
  prior private.dialer_outbound_admissions; v_phone text; v_allowed boolean := true; v_reason text;
BEGIN
  IF p_parent_sid IS NULL OR p_parent_sid !~ '^CA[0-9a-fA-F]{32}$' OR p_identity IS NULL THEN
    RAISE EXCEPTION 'Invalid Twilio admission identity' USING ERRCODE='42501';
  END IF;
  SELECT * INTO p FROM public.profiles WHERE twilio_client_identity=p_identity AND status='Active';
  IF NOT FOUND THEN RAISE EXCEPTION 'Twilio actor not found' USING ERRCODE='42501'; END IF;
  SELECT * INTO ca FROM public.calls WHERE id=p_call_id AND organization_id=p.organization_id FOR UPDATE;
  v_phone := private.phone_digits_e164ish(p_to);
  IF NOT FOUND OR ca.agent_id IS DISTINCT FROM p.id OR ca.direction IS DISTINCT FROM 'outbound'
     OR v_phone IS NULL OR v_phone !~ '^[1-9][0-9]{6,14}$'
     OR private.phone_digits_e164ish(ca.contact_phone) IS DISTINCT FROM v_phone
     OR private.phone_digits_e164ish(ca.caller_id_used) IS DISTINCT FROM private.phone_digits_e164ish(p_caller_id)
     OR (ca.twilio_call_sid IS NOT NULL AND ca.twilio_call_sid<>p_parent_sid) THEN
    RAISE EXCEPTION 'Outbound call identity mismatch' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.phone_numbers n WHERE n.organization_id=p.organization_id
      AND private.phone_digits_e164ish(n.phone_number)=private.phone_digits_e164ish(p_caller_id)
      AND lower(n.status)='active' AND (COALESCE(n.assignment_type,'agency')='agency'
        OR (n.assignment_type='personal' AND n.assigned_to=p.id))) THEN
    RAISE EXCEPTION 'Outbound caller ID not permitted' USING ERRCODE='42501';
  END IF;
  IF ca.campaign_lead_id IS NOT NULL THEN
    SELECT * INTO cl FROM public.campaign_leads WHERE id=ca.campaign_lead_id AND campaign_id=ca.campaign_id AND organization_id=p.organization_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Outbound campaign mismatch' USING ERRCODE='42501'; END IF;
    SELECT * INTO c FROM public.campaigns WHERE id=ca.campaign_id AND organization_id=p.organization_id;
    IF NOT FOUND OR (upper(btrim(c.type)) IN ('OPEN','OPEN POOL')
        OR (upper(btrim(c.type))='PERSONAL' AND c.user_id=p.id)
        OR (upper(btrim(c.type))='TEAM' AND c.assigned_agent_ids ? p.id::text)) IS NOT TRUE THEN
      RAISE EXCEPTION 'Outbound campaign not permitted' USING ERRCODE='42501';
    END IF;
    IF cl.status IN ('DNC','Completed','Removed','Failed','removed','Closed Won') THEN v_allowed:=false;v_reason:='lead_not_dialable'; END IF;
    IF upper(btrim(c.type)) IN ('TEAM','OPEN','OPEN POOL') AND NOT EXISTS (SELECT 1 FROM public.dialer_lead_locks
        WHERE campaign_lead_id=cl.id AND organization_id=p.organization_id AND locked_by=p.id
          AND expires_at>now() AND queue_issued_at IS NOT NULL) THEN v_allowed:=false;v_reason:='lock_lost'; END IF;
  ELSIF ca.campaign_id IS NOT NULL THEN RAISE EXCEPTION 'Missing campaign lineage' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(p.organization_id,p_to));
  SELECT * INTO prior FROM private.dialer_outbound_admissions WHERE organization_id=p.organization_id AND call_id=ca.id;
  IF FOUND AND prior.parent_sid IS DISTINCT FROM p_parent_sid THEN
    RAISE EXCEPTION 'Call already admitted under another SID' USING ERRCODE='42501';
  END IF;
  -- Even a retried webhook must not re-authorize a number after DNC commits.
  IF private.is_dnc_phone(p.organization_id,p_to) THEN v_allowed:=false;v_reason:='dnc'; END IF;
  IF prior.call_id IS NOT NULL AND NOT prior.admitted THEN v_allowed:=false;v_reason:=prior.reason; END IF;
  INSERT INTO private.dialer_outbound_admissions(organization_id,call_id,parent_sid,destination,admitted,reason)
    VALUES(p.organization_id,ca.id,p_parent_sid,'+'||v_phone,v_allowed,v_reason)
    ON CONFLICT (organization_id,call_id) DO NOTHING;
  UPDATE public.calls SET twilio_call_sid=p_parent_sid,updated_at=now() WHERE id=ca.id AND organization_id=p.organization_id;
  RETURN jsonb_build_object('admitted',v_allowed,'reason',v_reason,'organization_id',p.organization_id);
END;
$$;
CREATE OR REPLACE FUNCTION public.sms_record_suppression(p_org uuid,p_phone text,p_reason text,p_source text) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_phone text:='+'||private.phone_digits_e164ish(p_phone);
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.sms_agency_policies WHERE organization_id=p_org AND enforced) THEN RAISE EXCEPTION 'sms_not_enrolled'; END IF;
  IF p_reason IS NULL OR p_reason NOT IN ('stop','provider_block') OR p_source IS NULL OR length(p_source) NOT BETWEEN 1 AND 160
    OR v_phone !~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$' THEN RAISE EXCEPTION 'sms_input'; END IF;
  PERFORM private.sms_recipient_guard(p_org,v_phone);
  IF EXISTS(SELECT 1 FROM public.sms_suppression_events WHERE organization_id=p_org AND source_id=p_source
    AND (phone_e164<>v_phone OR reason<>p_reason)) THEN RAISE EXCEPTION 'sms_event_conflict'; END IF;
  INSERT INTO public.sms_suppression_events(organization_id,source_id,phone_e164,reason) VALUES(p_org,p_source,v_phone,p_reason) ON CONFLICT DO NOTHING;
  INSERT INTO public.sms_suppressions(organization_id,phone_e164,reason,source_id) VALUES(p_org,v_phone,p_reason,p_source) ON CONFLICT DO NOTHING;
  UPDATE public.sms_confirmation_jobs SET state='blocked' WHERE organization_id=p_org AND phone_e164=v_phone AND state='pending';
END $$;
CREATE OR REPLACE FUNCTION private.sms_recipient_guard(p_org uuid,p_phone text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(p_org,p_phone));
  RETURN private.is_dnc_phone(p_org,p_phone) OR EXISTS(SELECT 1 FROM public.sms_suppressions WHERE organization_id=p_org AND phone_e164=p_phone);
END $$;
DROP FUNCTION private.communication_recipient_block_reason(uuid,text,text);
DROP TABLE private.communications_local_sms_restrictions;
