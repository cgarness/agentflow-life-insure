-- Item 09. Pause ingress and drain the old workers first. Retain this barrier,
-- STOP and the receipts even if the application is rolled back.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- Both generations record STOP separately. Refuse an older webhook at its
-- observation step, where it still responds 503 instead of acknowledging a
-- failed write. Keep the original implementation for existing SQL dependencies.
REVOKE EXECUTE ON FUNCTION public.observe_contact_inbound_sms(uuid,text,text,text,text,text)
  FROM PUBLIC, anon, authenticated, service_role;
DO $$ BEGIN
  IF has_function_privilege('service_role','public.observe_contact_inbound_sms(uuid,text,text,text,text,text)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.store_inbound_sms(uuid,text,text,text,text,text)','EXECUTE') THEN
    RAISE EXCEPTION 'inbound_sms_writer_grants_changed';
  END IF;
END $$;
CREATE FUNCTION public.observe_receipted_inbound_sms(
  p_org uuid, p_from text, p_to text, p_sid text, p_account text, p_body text
) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.observe_contact_inbound_sms(p_org,p_from,p_to,p_sid,p_account,p_body)
$$;
REVOKE ALL ON FUNCTION public.observe_receipted_inbound_sms(uuid,text,text,text,text,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.observe_receipted_inbound_sms(uuid,text,text,text,text,text)
  TO service_role;

-- A stale worker already past observation tries separate PostgREST writes.
-- It inserts an activity even after its message fails. Reject all three old
-- service writes before any AFTER INSERT effects. The receipt RPC writes as
-- its owner, independently of the caller's claims. Do not change reader RLS.
CREATE FUNCTION private.refuse_legacy_inbound_sms() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'inbound_sms_receipt_required' USING ERRCODE = '42501';
END $$;
REVOKE ALL ON FUNCTION private.refuse_legacy_inbound_sms()
  FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER inbound_sms_message_guard BEFORE INSERT ON public.messages FOR EACH ROW
  WHEN (current_user = 'service_role' AND NEW.direction = 'inbound' AND NEW.status = 'received'
    AND NEW.created_by IS NULL AND NEW.provider_message_id IS NOT NULL)
  EXECUTE FUNCTION private.refuse_legacy_inbound_sms();
CREATE TRIGGER inbound_sms_activity_guard BEFORE INSERT ON public.contact_activities FOR EACH ROW
  WHEN (current_user = 'service_role' AND NEW.activity_type = 'sms' AND NEW.description LIKE 'Received SMS: %')
  EXECUTE FUNCTION private.refuse_legacy_inbound_sms();
CREATE TRIGGER inbound_sms_alert_guard BEFORE INSERT ON public.notifications FOR EACH ROW
  WHEN (current_user = 'service_role' AND NEW.type = 'inbound_sms' AND starts_with(NEW.event_key,'inbound_sms:'))
  EXECUTE FUNCTION private.refuse_legacy_inbound_sms();

-- Owner-only, exceptional repair during a verified drain. Require independent
-- evidence of both the signed input and the committed row (including the
-- original link). The operator validates the two external sources and binds
-- their digests. Never derive either proof from the current mutable row.
-- This comparison cannot authenticate the external sources by itself.
CREATE FUNCTION private.reconcile_held_inbound_sms(
  p_org uuid, p_sid text, p_message uuid, p_account text,
  p_provider_evidence bytea, p_commit_evidence bytea
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  h private.inbound_sms_receipts;
  m public.messages;
  src text;
  dst text;
BEGIN
  IF current_user <> 'postgres' OR p_org IS NULL OR p_sid IS NULL OR p_message IS NULL
    OR p_account IS NULL OR p_account !~ '^AC[0-9a-fA-F]{32}$'
    OR p_provider_evidence IS NULL OR octet_length(p_provider_evidence) <> 32
    OR p_commit_evidence IS NULL OR octet_length(p_commit_evidence) <> 32 THEN
    RETURN false;
  END IF;

  SELECT * INTO h FROM private.inbound_sms_receipts
    WHERE organization_id=p_org AND provider_sid=p_sid AND message_id IS NULL FOR UPDATE NOWAIT;
  IF NOT FOUND THEN RETURN false; END IF;

  -- No concurrent change or insertion of a second match during review.
  -- Run one repair per short transaction. Do not wait behind a live writer.
  LOCK TABLE public.messages IN SHARE MODE NOWAIT;
  BEGIN
    SELECT * INTO STRICT m FROM public.messages
      WHERE organization_id=p_org AND provider_message_id=p_sid LIMIT 2;
    src := private.affinity_phone(m.from_number);
    dst := private.affinity_phone(m.to_number);
  EXCEPTION WHEN no_data_found OR too_many_rows OR invalid_parameter_value THEN
    RETURN false;
  END;

  IF m.id IS DISTINCT FROM p_message OR m.direction IS DISTINCT FROM 'inbound'
    OR m.status IS DISTINCT FROM 'received' OR m.body IS NULL OR src IS NULL OR dst IS NULL
    OR h.created_at IS NULL
    OR m.created_by IS NOT NULL OR m.sent_at IS NULL OR m.created_at IS NULL OR m.created_at > h.created_at
    OR h.endpoint_fingerprint IS DISTINCT FROM sha256(convert_to(p_account||'|'||src||'|'||dst,'UTF8'))
    OR EXISTS (SELECT FROM private.contact_number_inbound_sms o
      WHERE o.organization_id=p_org AND o.provider_sid=p_sid
        AND (o.account_sid,o.phone_e164,o.number_snapshot) IS DISTINCT FROM (p_account,src,dst))
    OR p_provider_evidence IS DISTINCT FROM sha256(convert_to(
      jsonb_build_array(1,p_org,p_sid,p_account,src,dst,m.body)::text,'UTF8'))
    OR p_commit_evidence IS DISTINCT FROM sha256(convert_to(
      jsonb_build_array(1,p_org,p_sid,m.id,m.contact_type,m.contact_id,m.lead_id,
        (extract(epoch FROM m.created_at)*1000000)::bigint)::text,'UTF8')) THEN
    RETURN false;
  END IF;

  -- Resolve the hold only. Never replay contact resolution, alerts, activities
  -- or workflow events, and never change a public row or an existing receipt.
  UPDATE private.inbound_sms_receipts SET message_id=p_message
    WHERE organization_id=p_org AND provider_sid=p_sid AND message_id IS NULL;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION private.reconcile_held_inbound_sms(uuid,text,uuid,text,bytea,bytea)
  FROM PUBLIC, anon, authenticated, service_role;
