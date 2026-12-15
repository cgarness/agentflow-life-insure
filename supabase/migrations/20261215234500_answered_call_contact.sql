-- Display only. Never change an inbound call, route, recording or contact assignment.
-- The client supplies the exact server-issued row ID and the expected signed-in scope, never a phone.
CREATE FUNCTION public.get_answered_call_contact(
  p_call_row_id uuid, p_organization_id uuid, p_expected_agent uuid
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  identity_row jsonb;
  ani text;
  digits text;
  target_id text;
  target_type text;
  matches integer;
  result jsonb;
BEGIN
  IF actor IS NULL OR actor IS DISTINCT FROM p_expected_agent
     OR p_organization_id IS NULL OR p_organization_id IS DISTINCT FROM public.get_org_id()
     OR p_call_row_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Ring recipients can also read the identity. Only the confirmed owner can use this extra read.
  identity_row := public.get_inbound_call_identity(p_call_row_id);
  IF (identity_row->>'calls_row_id') IS DISTINCT FROM p_call_row_id::text
     OR (identity_row->>'agent_id') IS DISTINCT FROM actor::text THEN
    RETURN NULL;
  END IF;
  ani := identity_row->>'contact_phone';
  digits := public.phone_last10(ani);
  IF digits IS NULL THEN RETURN NULL; END IF;

  target_id := identity_row->>'contact_id';
  target_type := identity_row->>'contact_type';
  IF target_id IS NULL AND target_type IS NULL THEN
    -- Count across all three types before filtering by page permissions. A second owned
    -- record makes the number ambiguous even if it belongs to a different contact type.
    SELECT count(*), max(candidate.id::text), max(candidate.kind)
      INTO matches, target_id, target_type
    FROM (
      SELECT l.id, 'lead' AS kind FROM public.leads l
       WHERE l.organization_id = p_organization_id AND public.phone_last10(l.phone) = digits
         AND l.assigned_agent_id = actor AND l.user_id = actor
      UNION ALL
      SELECT c.id, 'client' FROM public.clients c
       WHERE c.organization_id = p_organization_id AND public.phone_last10(c.phone) = digits
         AND c.assigned_agent_id = actor
      UNION ALL
      SELECT r.id, 'recruit' FROM public.recruits r
       WHERE r.organization_id = p_organization_id AND public.phone_last10(r.phone) = digits
         AND r.assigned_agent_id = actor
      LIMIT 2
    ) candidate;
    IF matches <> 1 THEN RETURN NULL; END IF;
  END IF;

  -- A linked call must keep its own typed ID. Never substitute a different row for a
  -- partial, hidden, deleted or changed link. Recheck visibility and the full dialing number.
  IF target_id IS NULL OR public.has_contacts_permission(CASE target_type
    WHEN 'lead' THEN 'contacts.leads.view_assigned'
    WHEN 'client' THEN 'contacts.clients.view'
    WHEN 'recruit' THEN 'contacts.recruits.view'
  END) IS NOT TRUE THEN RETURN NULL; END IF;

  SELECT value INTO result
    FROM jsonb_array_elements(public.quick_call_visible_phone_matches(ani, p_organization_id))
   WHERE value->>'type' = target_type AND value->>'id' = target_id;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_answered_call_contact(uuid, uuid, uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_answered_call_contact(uuid, uuid, uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';
