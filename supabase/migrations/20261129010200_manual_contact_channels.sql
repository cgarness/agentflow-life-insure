-- Organization and normalized destination own opt-outs across duplicates, conversions and reimports.
-- Enrolled US provider events continue to use the existing SMS bridge ledger. Other provider
-- events and staff-recorded requests have independent provenance and never enter its consent sync.
CREATE TABLE private.communications_local_sms_restrictions (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  reason text NOT NULL CHECK (reason IN ('stop','provider_block','staff_opt_out')),
  source_id text NOT NULL, recorded_by uuid, recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,phone_e164)
);
ALTER TABLE private.communications_local_sms_restrictions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.communications_local_sms_restrictions FROM PUBLIC,anon,authenticated,service_role;

-- Pipeline labels may arrive through forms, the contact editor, CSV or Sheets. Promote
-- an explicit DNC once so subsequent edits/re-imports cannot erase the recipient request.
CREATE FUNCTION private.record_status_dnc(p_org uuid,p_phone text,p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE normalized text := '+' || private.phone_digits_e164ish(p_phone);
BEGIN
  IF p_org IS NULL OR normalized IS NULL OR normalized !~ '^\+[1-9][0-9]{6,14}$' THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(p_org,normalized));
  IF NOT private.is_dnc_phone(p_org,normalized) THEN
    INSERT INTO public.dnc_list(organization_id,phone_number,reason,added_by)
      VALUES(p_org,normalized,'Contact marked Do Not Call',p_actor);
  END IF;
END $$;
CREATE FUNCTION private.capture_contact_status_dnc() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM private.record_status_dnc(NEW.organization_id,NEW.phone,auth.uid());
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.record_status_dnc(uuid,text,uuid),private.capture_contact_status_dnc()
  FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER contact_status_dnc AFTER INSERT OR UPDATE OF organization_id,phone,status ON public.leads
  FOR EACH ROW WHEN (lower(btrim(NEW.status)) IN ('dnc','do not call')) EXECUTE FUNCTION private.capture_contact_status_dnc();
CREATE TRIGGER contact_status_dnc AFTER INSERT OR UPDATE OF organization_id,phone,status ON public.recruits
  FOR EACH ROW WHEN (lower(btrim(NEW.status)) IN ('dnc','do not call')) EXECUTE FUNCTION private.capture_contact_status_dnc();

DO $backfill$
DECLARE contact record;
BEGIN
  FOR contact IN
    SELECT organization_id,private.phone_digits_e164ish(phone) AS digits FROM public.leads
      WHERE lower(btrim(status)) IN ('dnc','do not call')
    UNION
    SELECT organization_id,private.phone_digits_e164ish(phone) FROM public.recruits
      WHERE lower(btrim(status)) IN ('dnc','do not call')
    ORDER BY 1,2
  LOOP
    PERFORM private.record_status_dnc(contact.organization_id,'+' || contact.digits,NULL);
  END LOOP;
END $backfill$;

CREATE INDEX automation_email_suppressions_normalized_destination
  ON private.automation_email_suppressions(organization_id,lower(btrim(address)));

CREATE FUNCTION private.lock_communication_email(p_org uuid,p_address text) RETURNS void
LANGUAGE sql SET search_path='' AS $$
  SELECT pg_advisory_xact_lock(hashtextextended('communication-email:' || p_org::text || ':' || lower(btrim(p_address)),0))
$$;
CREATE FUNCTION private.lock_email_suppression_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM private.lock_communication_email(NEW.organization_id,NEW.address);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.lock_communication_email(uuid,text),private.lock_email_suppression_write()
  FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER lock_email_suppression_write BEFORE INSERT OR UPDATE ON private.automation_email_suppressions
  FOR EACH ROW EXECUTE FUNCTION private.lock_email_suppression_write();

CREATE FUNCTION private.communication_recipient_block_reason(p_org uuid,p_channel text,p_destination text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE email text := lower(btrim(p_destination)); phone text := '+' || private.phone_digits_e164ish(p_destination);
BEGIN
  IF p_org IS NULL THEN RAISE EXCEPTION 'Organization is required.'; END IF;
  IF p_channel='email' THEN
    IF email IS NULL OR email !~ '^[^[:space:]@<>,;:]+@[^[:space:]@<>,;:]+$' THEN RETURN 'missing_destination'; END IF;
    IF EXISTS (SELECT FROM private.automation_email_suppressions s WHERE s.organization_id=p_org
      AND lower(btrim(s.address))=email) THEN RETURN 'email_opt_out'; END IF;
  ELSIF p_channel IN ('sms','call','voice') THEN
    IF phone IS NULL OR phone !~ '^\+[1-9][0-9]{6,14}$' THEN RETURN 'missing_destination'; END IF;
    IF private.is_dnc_phone(p_org,phone) THEN RETURN 'dnc'; END IF;
    IF p_channel='sms' AND (EXISTS (SELECT FROM public.sms_suppressions s
        WHERE s.organization_id=p_org AND s.phone_e164=phone)
      OR EXISTS (SELECT FROM private.communications_local_sms_restrictions s
        WHERE s.organization_id=p_org AND s.phone_e164=phone)) THEN RETURN 'sms_opt_out'; END IF;
  ELSE RAISE EXCEPTION 'Unknown channel.';
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION private.communication_recipient_block_reason(uuid,text,text)
  FROM PUBLIC,anon,authenticated,service_role;

-- Read with authenticated contact RLS through the existing non-BYPASSRLS role. An
-- email-only referral is a valid contact even when the contact has no dialable number.
CREATE FUNCTION private.contact_communication_destinations(p_org uuid,p_contact uuid,p_type text)
RETURNS TABLE(email text,phone text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF p_org IS DISTINCT FROM public.get_org_id() OR NOT EXISTS (
    SELECT FROM public.profiles p WHERE p.id=auth.uid() AND p.organization_id=p_org
      AND p.status='Active' AND p.role=public.get_user_role()
  ) THEN RAISE EXCEPTION 'Contact unavailable.' USING ERRCODE='42501'; END IF;
  IF p_type='lead' THEN RETURN QUERY SELECT l.email,l.phone FROM public.leads l WHERE l.organization_id=p_org AND l.id=p_contact;
  ELSIF p_type='client' THEN RETURN QUERY SELECT c.email,c.phone FROM public.clients c WHERE c.organization_id=p_org AND c.id=p_contact;
  ELSIF p_type='recruit' THEN RETURN QUERY SELECT r.email,r.phone FROM public.recruits r WHERE r.organization_id=p_org AND r.id=p_contact;
  END IF;
END $$;
GRANT CREATE ON SCHEMA private TO agentflow_affinity_scope;
ALTER FUNCTION private.contact_communication_destinations(uuid,uuid,text) OWNER TO agentflow_affinity_scope;
REVOKE CREATE ON SCHEMA private FROM agentflow_affinity_scope;
REVOKE ALL ON FUNCTION private.contact_communication_destinations(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.get_contact_communication_channels(p_org uuid,p_contact uuid,p_type text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE contact record;
BEGIN
  SELECT * INTO STRICT contact FROM private.contact_communication_destinations(p_org,p_contact,p_type);
  RETURN jsonb_build_object(
    'email',private.communication_recipient_block_reason(p_org,'email',contact.email),
    'sms',private.communication_recipient_block_reason(p_org,'sms',contact.phone),
    'call',private.communication_recipient_block_reason(p_org,'call',contact.phone));
END $$;

CREATE FUNCTION public.record_contact_communication_opt_out(p_org uuid,p_contact uuid,p_type text,p_channel text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE contact record; email text; phone text;
BEGIN
  SELECT * INTO STRICT contact FROM private.contact_communication_destinations(p_org,p_contact,p_type);
  IF public.has_contacts_permission(CASE p_type WHEN 'lead' THEN 'contacts.leads.edit' WHEN 'client' THEN 'contacts.clients.edit'
    WHEN 'recruit' THEN 'contacts.recruits.edit' END) IS NOT TRUE THEN RAISE EXCEPTION 'Contact edit permission required.' USING ERRCODE='42501'; END IF;
  IF NOT private.has_communications_agreement(auth.uid(),p_org) THEN RAISE EXCEPTION 'Agreement required.' USING ERRCODE='42501'; END IF;
  IF p_channel IS NULL OR p_channel NOT IN ('email','sms','call','all') THEN RAISE EXCEPTION 'Unknown channel.'; END IF;
  email := lower(btrim(contact.email)); phone := '+' || private.phone_digits_e164ish(contact.phone);
  IF private.communication_recipient_block_reason(p_org,'email',email)='missing_destination' THEN email:=NULL; END IF;
  IF private.communication_recipient_block_reason(p_org,'call',phone)='missing_destination' THEN phone:=NULL; END IF;
  IF (p_channel='email' AND email IS NULL) OR (p_channel IN ('sms','call') AND phone IS NULL)
    OR (email IS NULL AND phone IS NULL) THEN RAISE EXCEPTION 'Contact destination unavailable.'; END IF;
  IF p_channel IN ('email','all') AND email IS NOT NULL THEN
    -- Take the existing email handoff policy lock before a staff opt-out, as public unsubscribe does.
    PERFORM 1 FROM private.automation_channel_policies WHERE organization_id=p_org AND channel='email' FOR UPDATE;
    INSERT INTO private.automation_email_suppressions(organization_id,address,reason)
      VALUES(p_org,email,'staff_opt_out') ON CONFLICT DO NOTHING;
  END IF;
  IF phone IS NOT NULL AND p_channel IN ('sms','call','all') THEN
    PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(p_org,phone));
    IF p_channel IN ('sms','all') THEN
      INSERT INTO private.communications_local_sms_restrictions(organization_id,phone_e164,reason,source_id,recorded_by)
        VALUES(p_org,phone,'staff_opt_out','contact:'||p_contact,auth.uid()) ON CONFLICT DO NOTHING;
      UPDATE public.sms_confirmation_jobs SET state='blocked' WHERE organization_id=p_org AND phone_e164=phone AND state='pending';
    END IF;
    IF p_channel IN ('call','all') AND NOT private.is_dnc_phone(p_org,phone) THEN
      INSERT INTO public.dnc_list(organization_id,phone_number,reason,added_by)
        VALUES(p_org,phone,'Contact requested no calls',auth.uid());
    END IF;
  END IF;
END $$;

-- The caller JWT and visible contact bind the mailbox used in the outgoing Gmail envelope.
CREATE FUNCTION public.authorize_contact_email_send(p_org uuid,p_contact uuid,p_type text,p_destination text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE contact record;
BEGIN
  PERFORM private.lock_communication_email(p_org,p_destination);
  SELECT * INTO STRICT contact FROM private.contact_communication_destinations(p_org,p_contact,p_type);
  RETURN private.has_communications_agreement(auth.uid(),p_org)
    AND lower(btrim(contact.email)) IS NOT DISTINCT FROM lower(btrim(p_destination))
    AND private.communication_recipient_block_reason(p_org,'email',p_destination) IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.get_contact_communication_channels(uuid,uuid,text),
  public.record_contact_communication_opt_out(uuid,uuid,text,text),
  public.authorize_contact_email_send(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_contact_communication_channels(uuid,uuid,text),
  public.record_contact_communication_opt_out(uuid,uuid,text,text),
  public.authorize_contact_email_send(uuid,uuid,text,text) TO authenticated;

-- Legacy direct texting has no dispatch intent. The service supplies the verified JWT actor.
CREATE FUNCTION public.authorize_manual_sms_destination(p_org uuid,p_actor uuid,p_phone text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(p_org,p_phone));
  RETURN private.has_communications_agreement(p_actor,p_org)
    AND private.communication_recipient_block_reason(p_org,'sms',p_phone) IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.authorize_manual_sms_destination(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_manual_sms_destination(uuid,uuid,text) TO service_role;

-- All manual dispatch modes (including first-text) cross this existing compare-and-set.
CREATE FUNCTION private.guard_manual_sms_agreement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NOT private.has_communications_agreement(NEW.actor_id,NEW.organization_id) THEN
    RAISE EXCEPTION 'Communications agreement required.' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_manual_sms_agreement() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER guard_manual_sms_agreement BEFORE UPDATE OF state ON public.sms_dispatches FOR EACH ROW
  WHEN (NEW.state='attempting' AND OLD.state='prepared' AND NEW.purpose='manual')
  EXECUTE FUNCTION private.guard_manual_sms_agreement();

CREATE OR REPLACE FUNCTION private.sms_recipient_guard(p_org uuid,p_phone text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(p_org,p_phone));
  RETURN private.communication_recipient_block_reason(p_org,'sms',p_phone) IS NOT NULL;
END $$;

CREATE OR REPLACE FUNCTION public.sms_record_suppression(p_org uuid,p_phone text,p_reason text,p_source text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_phone text:='+'||private.phone_digits_e164ish(p_phone);
BEGIN
  IF p_org IS NULL OR v_phone IS NULL OR p_reason IS NULL OR p_reason NOT IN ('stop','provider_block')
    OR p_source IS NULL OR length(p_source) NOT BETWEEN 1 AND 160 OR v_phone !~ '^\+[1-9][0-9]{6,14}$' THEN RAISE EXCEPTION 'sms_input'; END IF;
  IF v_phone !~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$' OR NOT EXISTS(
    SELECT FROM public.sms_agency_policies WHERE organization_id=p_org AND enforced
  ) THEN
    PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(p_org,v_phone));
    INSERT INTO private.communications_local_sms_restrictions(organization_id,phone_e164,reason,source_id)
      VALUES(p_org,v_phone,p_reason,p_source) ON CONFLICT DO NOTHING;
    RETURN;
  END IF;
  PERFORM private.sms_recipient_guard(p_org,v_phone);
  IF EXISTS(SELECT 1 FROM public.sms_suppression_events WHERE organization_id=p_org AND source_id=p_source
    AND (phone_e164<>v_phone OR reason<>p_reason)) THEN RAISE EXCEPTION 'sms_event_conflict'; END IF;
  INSERT INTO public.sms_suppression_events(organization_id,source_id,phone_e164,reason) VALUES(p_org,p_source,v_phone,p_reason) ON CONFLICT DO NOTHING;
  INSERT INTO public.sms_suppressions(organization_id,phone_e164,reason,source_id) VALUES(p_org,v_phone,p_reason,p_source) ON CONFLICT DO NOTHING;
  UPDATE public.sms_confirmation_jobs SET state='blocked' WHERE organization_id=p_org AND phone_e164=v_phone AND state='pending';
END $$;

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
  IF NOT private.has_communications_agreement(ca.agent_id,p.organization_id) THEN v_allowed:=false;v_reason:='agreement_required'; END IF;
  IF private.is_dnc_phone(p.organization_id,p_to) THEN v_allowed:=false;v_reason:='dnc'; END IF;
  IF prior.call_id IS NOT NULL AND NOT prior.admitted THEN v_allowed:=false;v_reason:=prior.reason; END IF;
  INSERT INTO private.dialer_outbound_admissions(organization_id,call_id,parent_sid,destination,admitted,reason)
    VALUES(p.organization_id,ca.id,p_parent_sid,'+'||v_phone,v_allowed,v_reason)
    ON CONFLICT (organization_id,call_id) DO NOTHING;
  UPDATE public.calls SET twilio_call_sid=p_parent_sid,updated_at=now() WHERE id=ca.id AND organization_id=p.organization_id;
  RETURN jsonb_build_object('admitted',v_allowed,'reason',v_reason,'organization_id',p.organization_id);
END;
$$;
