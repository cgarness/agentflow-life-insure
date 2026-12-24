-- V1 item 09. Intersect the existing read policies only. No history rewrite,
-- elevated helper, table grant or change to message, write or non-SMS permissions.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

DO $$
BEGIN
  IF EXISTS (
    SELECT FROM (VALUES
      ('public.messages'::regclass, 'ordinary_sms_contact_scope', false),
      ('public.contact_activities'::regclass, 'contact_activities_select_org_scoped', true),
      ('public.notifications'::regclass, 'notifications_select', true),
      ('public.notifications'::regclass, 'communications_agreement_access', false)
    ) required(relation, policy, permissive)
    WHERE NOT EXISTS (
      SELECT FROM pg_catalog.pg_class c JOIN pg_catalog.pg_policy p ON p.polrelid = c.oid
      WHERE c.oid = required.relation AND c.relrowsecurity AND p.polname = required.policy
        AND p.polpermissive = required.permissive AND p.polcmd IN ('r', '*')
        AND (0 = ANY(p.polroles) OR 'authenticated'::regrole::oid = ANY(p.polroles))
    )
  ) THEN
    RAISE EXCEPTION 'Missing required SMS, activity, recipient or agreement policy';
  END IF;
END $$;

-- Both surfaces require the same typed contact as ordinary_sms_contact_scope.
-- Neither has a legacy lead_id fallback. Keep this private and security-invoker.
-- A separate PL/pgSQL statement prevents planning parent RLS before checking the
-- agency claim. Without it, get_org_id() can recurse through profiles even for
-- unrelated notifications when a session is missing its agency.
CREATE FUNCTION private.sms_preview_visible(p_org uuid, p_id uuid, p_type text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_viewer uuid := auth.uid();
  v_owner uuid;
BEGIN
  IF v_viewer IS NULL OR p_org IS NULL OR p_id IS NULL
    OR p_org::text IS DISTINCT FROM (auth.jwt()->'app_metadata'->>'organization_id') THEN
    RETURN false;
  END IF;

  CASE p_type
    WHEN 'lead' THEN
      SELECT l.user_id INTO v_owner FROM public.leads l
      WHERE l.id = p_id AND l.organization_id = p_org;
    WHEN 'client' THEN
      SELECT c.assigned_agent_id INTO v_owner FROM public.clients c
      WHERE c.id = p_id AND c.organization_id = p_org;
    WHEN 'recruit' THEN
      SELECT r.assigned_agent_id INTO v_owner FROM public.recruits r
      WHERE r.id = p_id AND r.organization_id = p_org;
    ELSE RETURN false;
  END CASE;
  -- A missing or RLS-hidden parent differs from a visible, unassigned parent.
  IF NOT FOUND THEN RETURN false; END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.profiles actor
    WHERE actor.id = v_viewer AND actor.organization_id = p_org AND actor.status = 'Active'
      AND (
        v_owner = actor.id
        OR (actor.role = 'Admin' AND public.get_user_role() IN ('Admin', 'Super Admin'))
        OR (actor.is_super_admin IS TRUE AND public.super_admin_own_org(p_org))
        OR (
          actor.role = 'Team Leader' AND public.get_user_role() = 'Team Leader'
          AND EXISTS (
            SELECT FROM public.profiles member
            WHERE member.id = v_owner AND member.organization_id = actor.organization_id
              AND member.status <> 'Deleted' AND public.is_ancestor_of(actor.id, member.id)
          )
        )
      )
  );
END $$;

-- Only the new predicate needs execute permission. Do not grant schema usage,
-- expose an RPC or change the caller's rights to read any table.
REVOKE ALL ON FUNCTION private.sms_preview_visible(uuid,uuid,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION private.sms_preview_visible(uuid,uuid,text) TO authenticated;

CREATE POLICY sms_activity_contact_scope ON public.contact_activities
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    activity_type IS DISTINCT FROM 'sms'
    OR private.sms_preview_visible(organization_id, contact_id, contact_type)
  );

CREATE POLICY inbound_sms_notification_scope ON public.notifications
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    type IS DISTINCT FROM 'inbound_sms'
    OR (
      user_id = (SELECT auth.uid())
      AND private.sms_preview_visible(
        organization_id,
        -- A separate WHERE filter would not guarantee cast order on malformed JSON.
        CASE WHEN (metadata->>'contact_id') COLLATE "C"
          ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        THEN (metadata->>'contact_id')::uuid END,
        metadata->>'contact_type'
      )
    )
  );
