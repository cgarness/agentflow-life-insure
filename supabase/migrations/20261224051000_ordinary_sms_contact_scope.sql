-- Ordinary SMS follows Conversations scope, even if the viewer can search a larger lead pool.
-- Additive SELECT guard only. Keep the existing tenant gate and automation history rule.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_class WHERE oid = 'public.messages'::regclass AND relrowsecurity
  ) OR NOT EXISTS (
    SELECT FROM pg_catalog.pg_policy WHERE polrelid = 'public.messages'::regclass
        AND polname = 'messages_select' AND polcmd = 'r' AND polpermissive
  ) OR NOT EXISTS (
    SELECT FROM pg_catalog.pg_policy WHERE polrelid = 'public.messages'::regclass
        AND polname = 'automation_sms_contact_scope' AND polcmd = 'r' AND NOT polpermissive
        AND 'authenticated'::regrole::oid = ANY(polroles)
  ) THEN
    RAISE EXCEPTION 'Expected message read policies are missing or incompatible';
  END IF;
END $$;

CREATE POLICY ordinary_sms_contact_scope ON public.messages
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    -- The independent automation policy still has to allow every linked message.
    automation_message_id IS NOT NULL
    OR (
      organization_id = (SELECT public.get_org_id())
      AND EXISTS (
        SELECT 1
        FROM public.profiles actor
        CROSS JOIN LATERAL (
          -- Separate ID comparisons keep primary-key lookups available under RLS.
          -- A combined expression caused repeated agency scans in the synthetic trial.
          -- Typed parents are read with the caller's RLS. Never use an old lead
          -- to authorize a converted, unresolved or untyped current contact.
          SELECT l.user_id AS owner_id
          FROM public.leads l
          WHERE messages.contact_type = 'lead' AND l.id = messages.contact_id
            AND l.organization_id = messages.organization_id
          UNION ALL
          SELECT l.user_id
          FROM public.leads l
          WHERE messages.contact_id IS NULL
            AND (messages.contact_type IS NULL OR messages.contact_type = 'lead')
            AND l.id = messages.lead_id AND l.organization_id = messages.organization_id
          UNION ALL
          SELECT c.assigned_agent_id
          FROM public.clients c
          WHERE messages.contact_type = 'client' AND c.id = messages.contact_id
            AND c.organization_id = messages.organization_id
          UNION ALL
          SELECT r.assigned_agent_id
          FROM public.recruits r
          WHERE messages.contact_type = 'recruit' AND r.id = messages.contact_id
            AND r.organization_id = messages.organization_id
        ) contact
        WHERE actor.id = (SELECT auth.uid())
          AND actor.organization_id = messages.organization_id
          AND actor.status = 'Active'
          AND (
            contact.owner_id = actor.id
            -- A former Super Admin now serving as Admin retains only the
            -- current profile's own-agency access to RLS-visible parents.
            OR (actor.role = 'Admin' AND (SELECT public.get_user_role()) IN ('Admin', 'Super Admin'))
            OR (actor.is_super_admin IS TRUE AND public.super_admin_own_org(messages.organization_id))
            OR (
              actor.role = 'Team Leader' AND (SELECT public.get_user_role()) = 'Team Leader'
              AND EXISTS (
                SELECT FROM public.profiles member
                WHERE member.id = contact.owner_id
                  AND member.organization_id = actor.organization_id
                  AND member.status <> 'Deleted'
                  AND public.is_ancestor_of(actor.id, member.id)
              )
            )
          )
      )
    )
  );
