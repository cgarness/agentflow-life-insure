BEGIN;

-- Retain historical wording and server timestamps after transfers, account deletion or back-out.
-- An operator's agreement never creates evidence of an individual recipient's consent.
CREATE TABLE IF NOT EXISTS private.communications_agreement_acceptances (
  actor_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  version text NOT NULL,
  terms_text text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (actor_id, organization_id, version)
);
ALTER TABLE private.communications_agreement_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.communications_agreement_acceptances FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.current_communications_agreement(OUT version text, OUT terms_text text)
RETURNS record LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT '2026-11-28.1'::text,
    'I agree to the AgentFlow Communications Terms. For every lead I contact through AgentFlow, personally or through automations, I confirm that I have the permission required for the channel and purpose of that contact, including written consent when required. I will keep proof of permission, provide it on request, honor opt-outs and Do Not Call requests, and follow applicable laws and provider rules for email, text messages, and phone calls.'::text
$$;
REVOKE ALL ON FUNCTION private.current_communications_agreement() FROM PUBLIC, anon, authenticated, service_role;

-- Used at the provider handoff by trusted functions which have already resolved the acting user.
CREATE FUNCTION private.has_communications_agreement(p_actor uuid, p_org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT FROM private.communications_agreement_acceptances a
    JOIN public.profiles p ON p.id = a.actor_id AND p.organization_id = a.organization_id
    JOIN private.current_communications_agreement() t ON t.version = a.version
    WHERE a.actor_id = p_actor AND a.organization_id = p_org
      AND p.status IS DISTINCT FROM 'Inactive'
  )
$$;
REVOKE ALL ON FUNCTION private.has_communications_agreement(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Existing tenant policies prefer app_metadata.organization_id, falling back to the profile when absent.
-- A transferred user may record the new agreement before refreshing their session, but may not use the old tenant claim.
CREATE FUNCTION private.communications_agreement_requires_refresh(p_org uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(lower(nullif(auth.jwt() -> 'app_metadata' ->> 'organization_id', '')) <> p_org::text, false)
$$;
REVOKE ALL ON FUNCTION private.communications_agreement_requires_refresh(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.has_my_communications_agreement()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT FROM public.profiles p WHERE p.id = auth.uid()
    AND NOT private.communications_agreement_requires_refresh(p.organization_id)
    AND private.has_communications_agreement(p.id, p.organization_id))
$$;
REVOKE ALL ON FUNCTION public.has_my_communications_agreement() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.has_my_communications_agreement() TO authenticated;

CREATE FUNCTION public.get_my_communications_agreement()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  result jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'Authenticated user required' USING ERRCODE = '42501'; END IF;
  SELECT jsonb_build_object(
    'actor_id', actor, 'organization_id', p.organization_id, 'version', t.version,
    'terms_text', t.terms_text, 'accepted', a.accepted_at IS NOT NULL, 'accepted_at', a.accepted_at,
    'inactive', coalesce(p.status = 'Inactive', false),
    'refresh_required', private.communications_agreement_requires_refresh(p.organization_id)
  ) INTO result
  FROM private.current_communications_agreement() t
  LEFT JOIN public.profiles p ON p.id = actor
  LEFT JOIN private.communications_agreement_acceptances a
    ON a.actor_id = actor AND a.organization_id = p.organization_id AND a.version = t.version
       AND p.status IS DISTINCT FROM 'Inactive';
  RETURN result;
END
$$;
REVOKE ALL ON FUNCTION public.get_my_communications_agreement() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_communications_agreement() TO authenticated;

CREATE FUNCTION public.accept_communications_agreement(
  p_version text, p_expected_actor uuid, p_expected_organization uuid
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  org uuid;
  terms record;
BEGIN
  IF actor IS NULL OR actor IS DISTINCT FROM p_expected_actor THEN
    RAISE EXCEPTION 'Signed-in user changed. Reload the agreement.' USING ERRCODE = '42501';
  END IF;
  SELECT p.organization_id INTO org FROM public.profiles p
  WHERE p.id = actor AND p.status IS DISTINCT FROM 'Inactive' FOR SHARE;
  IF org IS NULL OR org IS DISTINCT FROM p_expected_organization THEN
    RAISE EXCEPTION 'Organization unavailable or changed. Reload the agreement.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO STRICT terms FROM private.current_communications_agreement();
  IF terms.version IS DISTINCT FROM p_version THEN
    RAISE EXCEPTION 'Agreement version changed. Reload the agreement.' USING ERRCODE = '22023';
  END IF;
  INSERT INTO private.communications_agreement_acceptances (actor_id, organization_id, version, terms_text)
    VALUES (actor, org, terms.version, terms.terms_text)
    ON CONFLICT (actor_id, organization_id, version) DO NOTHING;
  RETURN public.get_my_communications_agreement();
END
$$;
REVOKE ALL ON FUNCTION public.accept_communications_agreement(text, uuid, uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.accept_communications_agreement(text, uuid, uuid) TO authenticated;

-- Install at the authenticator/database scope and preserve the previous hook at its existing privilege level.
CREATE TABLE private.communications_agreement_hook_installation (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  previous_database_override text
);
ALTER TABLE private.communications_agreement_hook_installation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.communications_agreement_hook_installation FROM PUBLIC, anon, authenticated, service_role;
DO $install$
DECLARE
  db_oid oid := (SELECT oid FROM pg_database WHERE datname = current_database());
  authenticator_oid oid := 'authenticator'::regrole;
  old_override text;
  old_hook text;
  old_proc regprocedure;
  previous_call text := '';
  guard_body text;
BEGIN
  SELECT substr(setting, length('pgrst.db_pre_request=') + 1) INTO old_override
  FROM pg_db_role_setting s CROSS JOIN LATERAL unnest(s.setconfig) setting
  WHERE s.setdatabase = db_oid AND s.setrole = authenticator_oid
    AND starts_with(setting, 'pgrst.db_pre_request=');
  INSERT INTO private.communications_agreement_hook_installation(previous_database_override) VALUES (old_override);

  SELECT substr(setting, length('pgrst.db_pre_request=') + 1) INTO old_hook
  FROM pg_db_role_setting s CROSS JOIN LATERAL unnest(s.setconfig) setting
  WHERE s.setdatabase IN (0, db_oid) AND s.setrole IN (0, authenticator_oid)
    AND starts_with(setting, 'pgrst.db_pre_request=')
  ORDER BY (s.setrole = authenticator_oid) DESC, (s.setdatabase = db_oid) DESC LIMIT 1;
  IF nullif(old_hook, '') IS NOT NULL THEN
    old_proc := (old_hook || '()')::regprocedure;
    SELECT format('PERFORM %I.%I();', n.nspname, p.proname) INTO STRICT previous_call
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = old_proc;
  END IF;

  guard_body := format($guard$
    BEGIN
      %s
      IF current_user = 'authenticated' THEN
        IF pg_catalog.current_schema() = 'public' AND pg_catalog.current_setting('request.path', true) IN
            ('/rpc/get_my_communications_agreement', '/rpc/accept_communications_agreement') THEN
          RETURN;
        END IF;
        IF NOT public.has_my_communications_agreement() THEN
          RAISE EXCEPTION 'Communications agreement required' USING ERRCODE = '42501';
        END IF;
      END IF;
    END
  $guard$, previous_call);
  EXECUTE format('CREATE FUNCTION public.require_communications_agreement() RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS %L', guard_body);
  EXECUTE format('ALTER ROLE authenticator IN DATABASE %I SET pgrst.db_pre_request = %L',
    current_database(), 'public.require_communications_agreement');
END
$install$;
REVOKE ALL ON FUNCTION public.require_communications_agreement() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.require_communications_agreement() TO anon, authenticated, service_role;

-- Storage and Realtime operate outside PostgREST. Existing permissive policies still determine scope.
CREATE POLICY communications_agreement_access ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.has_my_communications_agreement())) WITH CHECK ((SELECT public.has_my_communications_agreement()));
DO $realtime$
DECLARE
  target record;
BEGIN
  IF to_regclass('realtime.messages') IS NOT NULL THEN
    CREATE POLICY communications_agreement_access ON realtime.messages AS RESTRICTIVE FOR ALL TO authenticated
      USING ((SELECT public.has_my_communications_agreement())) WITH CHECK ((SELECT public.has_my_communications_agreement()));
  END IF;
  FOR target IN SELECT DISTINCT schemaname, tablename FROM pg_publication_tables
                WHERE pubname = 'supabase_realtime' AND schemaname = 'public' LOOP
    EXECUTE format('CREATE POLICY communications_agreement_access ON %I.%I AS RESTRICTIVE FOR SELECT TO authenticated
      USING ((SELECT public.has_my_communications_agreement()))', target.schemaname, target.tablename);
  END LOOP;
END
$realtime$;

NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';
COMMIT;
