BEGIN;

-- Only the send worker may mint this recipient capability, after verifying the signed-in
-- user's contact access. A browser must never receive the recipient's unsubscribe token.
CREATE FUNCTION public.prepare_manual_email_unsubscribe(
  p_org uuid, p_actor uuid, p_contact uuid, p_type text, p_destination text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  contact_address text;
  result uuid;
BEGIN
  IF NOT private.has_communications_agreement(p_actor, p_org) THEN RETURN NULL; END IF;
  IF p_type = 'lead' THEN
    SELECT lower(btrim(l.email)) INTO contact_address FROM public.leads l
      WHERE l.organization_id = p_org AND l.id = p_contact FOR SHARE;
  ELSIF p_type = 'client' THEN
    SELECT lower(btrim(c.email)) INTO contact_address FROM public.clients c
      WHERE c.organization_id = p_org AND c.id = p_contact FOR SHARE;
  ELSIF p_type = 'recruit' THEN
    SELECT lower(btrim(r.email)) INTO contact_address FROM public.recruits r
      WHERE r.organization_id = p_org AND r.id = p_contact FOR SHARE;
  END IF;
  IF contact_address IS NULL OR contact_address IS DISTINCT FROM lower(btrim(p_destination)) THEN RETURN NULL; END IF;

  PERFORM 1 FROM private.automation_channel_policies p
    WHERE p.organization_id = p_org AND p.channel = 'email' FOR UPDATE;
  IF private.communication_recipient_block_reason(p_org, 'email', contact_address) IS NOT NULL THEN RETURN NULL; END IF;
  INSERT INTO private.legacy_workflow_email_unsubscribes(organization_id, address)
    VALUES (p_org, contact_address) ON CONFLICT DO NOTHING;
  SELECT l.token INTO STRICT result FROM private.legacy_workflow_email_unsubscribes l
    WHERE l.organization_id = p_org AND l.address = contact_address;
  RETURN result;
END
$$;
REVOKE ALL ON FUNCTION public.prepare_manual_email_unsubscribe(uuid,uuid,uuid,text,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prepare_manual_email_unsubscribe(uuid,uuid,uuid,text,text) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
