-- The SQL-standard body binds the existing indexed phone normalizer at definition
-- time. authenticated already has EXECUTE on it for the phone expression indexes.
-- Runtime reads use the caller's RLS. No private schema USAGE grant is needed.
CREATE FUNCTION public.quick_call_visible_phone_matches(
  p_phone text, p_organization_id uuid, p_search text DEFAULT NULL
) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
RETURN (
  WITH viewer AS MATERIALIZED (
    SELECT p.id, public.has_contacts_permission('contacts.leads.view_all') AS agency,
           public.has_contacts_permission('contacts.leads.view_unassigned') AS unassigned
    FROM public.profiles p
    LEFT JOIN public.role_permissions rp ON rp.organization_id = p.organization_id AND rp.role = p.role
    WHERE p.id = auth.uid() AND p.status = 'Active'
      AND p.role = public.get_user_role()
      AND p.organization_id = p_organization_id AND p.organization_id = public.get_org_id()
      -- Contacts PageGuard: Admin/platform admin bypass, otherwise the Contacts
      -- page bit for this role. Default pages apply only without a stored array.
      AND (p.role = 'Admin' OR p.is_super_admin OR (p.role IN ('Agent', 'Team Leader') AND
        CASE WHEN jsonb_typeof(rp.permissions->'p') = 'array' THEN (
          SELECT page->(CASE WHEN p.role = 'Agent' THEN 'agent' ELSE 'teamLeader' END) = 'true'::jsonb
          FROM jsonb_array_elements(rp.permissions->'p') WITH ORDINALITY AS pages(page, ord)
          WHERE page->>'name' = 'Contacts' ORDER BY ord LIMIT 1
        ) ELSE true END))
  ), team AS MATERIALIZED (
    SELECT id FROM public.get_contact_scope_agents()
  ), contacts AS NOT MATERIALIZED (
    SELECT l.id, 'lead'::text AS type, l.first_name, l.last_name, l.phone, l.user_id AS owner_id,
           (l.user_id IS NULL AND l.assigned_agent_id IS NULL AND l.imported_by_user_id = auth.uid()) AS self_import
    FROM public.leads l WHERE l.organization_id = p_organization_id
    UNION ALL
    SELECT c.id, 'client', c.first_name, c.last_name, c.phone, c.assigned_agent_id, false
    FROM public.clients c WHERE c.organization_id = p_organization_id
    UNION ALL
    SELECT r.id, 'recruit', r.first_name, r.last_name, r.phone, r.assigned_agent_id, false
    FROM public.recruits r WHERE r.organization_id = p_organization_id
  ), visible AS NOT MATERIALIZED (
    SELECT c.id, c.type, c.first_name, c.last_name, c.phone
    FROM contacts c CROSS JOIN viewer v
    WHERE c.phone IS NOT NULL AND (
      v.agency OR c.owner_id = v.id OR (v.unassigned AND c.self_import)
      -- The lead grid applies is_ancestor_of when Team is available. The
      -- client/recruit grids pass the non-deleted team agent ids directly.
      OR CASE WHEN c.type = 'lead' THEN
           EXISTS (SELECT FROM team WHERE team.id <> v.id) AND public.is_ancestor_of(v.id, c.owner_id)
         ELSE c.owner_id IN (SELECT team.id FROM team) END
    )
  ), matches AS (
    SELECT * FROM visible
    WHERE p_search IS NULL AND private.phone_digits_e164ish(phone) = private.phone_digits_e164ish(p_phone)
    UNION ALL
    (SELECT * FROM visible
     WHERE p_search IS NOT NULL AND btrim(phone) <> ''
       AND (strpos(lower(concat_ws(' ', first_name, last_name)), lower(btrim(p_search))) > 0
            OR strpos(phone, btrim(p_search)) > 0
            OR (btrim(p_search) ~ '^[0-9]+$' AND strpos(private.phone_digits_e164ish(phone), btrim(p_search)) > 0))
     ORDER BY last_name, first_name, type, id LIMIT 5)
  )
  -- NULL signals an invalid or incomplete lookup. Only an authorized complete
  -- lookup with no visible matches returns an empty array.
  SELECT CASE WHEN EXISTS (SELECT FROM viewer)
      AND ((p_search IS NULL AND btrim(p_phone) ~ '^[+]?[0-9().[:space:]-]+$'
            AND private.phone_digits_e164ish(p_phone) ~ '^[1-9][0-9]{6,14}$')
           OR (length(btrim(p_search)) >= 2 AND nullif(btrim(p_phone), '') IS NULL))
    THEN (SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.last_name, m.first_name, m.type, m.id), '[]'::jsonb)
          FROM matches m)
    END
);

REVOKE ALL ON FUNCTION public.quick_call_visible_phone_matches(text, uuid, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.quick_call_visible_phone_matches(text, uuid, text) TO authenticated;
NOTIFY pgrst, 'reload schema';
