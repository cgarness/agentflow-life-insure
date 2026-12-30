-- V1 item 09. Authorize one typed conversation even before the first SMS.
-- This does not replace the sender's agreement, destination or delivery checks.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

DO $$
BEGIN
  IF EXISTS (
    SELECT FROM pg_catalog.pg_proc
    WHERE pronamespace = 'public'::regnamespace AND proname = 'manual_sms_contact_access'
  ) THEN
    RAISE EXCEPTION 'Unexpected existing manual SMS contact RPC';
  END IF;

  -- Bind only the reviewed predicate from 20261224180000, with parent RLS intact.
  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc p
    WHERE p.oid = 'private.sms_preview_visible(uuid,uuid,text)'::regprocedure
      AND NOT p.prosecdef AND p.provolatile = 's' AND NOT p.proretset
      AND p.prorettype = 'boolean'::regtype AND p.proconfig = ARRAY['search_path=""']
      AND md5(p.prosrc) = '1c83010d22fdb873d066e7b3d136f932'
  ) OR EXISTS (
    SELECT FROM pg_catalog.pg_class
    WHERE oid IN ('public.profiles'::regclass, 'public.leads'::regclass,
                  'public.clients'::regclass, 'public.recruits'::regclass)
      AND (NOT relrowsecurity OR NOT has_table_privilege('authenticated',oid,'SELECT'))
  ) OR EXISTS (
    SELECT FROM pg_catalog.pg_roles WHERE rolname = 'authenticated' AND (rolsuper OR rolbypassrls)
  ) OR has_schema_privilege('authenticated','private','USAGE') THEN
    RAISE EXCEPTION 'Unexpected SMS predicate, parent access or caller privileges';
  END IF;
END $$;

-- SQL RETURN binds the private function by OID at definition time. The caller
-- needs EXECUTE on that predicate, without USAGE on the private schema.
CREATE FUNCTION public.manual_sms_contact_access(p_org uuid, p_id uuid, p_type text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
RETURN CASE
  WHEN current_user <> 'authenticated' OR auth.jwt()->>'role' IS DISTINCT FROM 'authenticated'
    THEN false
  -- Check the subject before auth.uid() can cast malformed text to uuid.
  WHEN coalesce(auth.jwt()->>'sub','') COLLATE "C"
    !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN false
  WHEN auth.uid()::text IS DISTINCT FROM auth.jwt()->>'sub' THEN false
  ELSE private.sms_preview_visible(p_org,p_id,p_type)
END;

REVOKE ALL ON FUNCTION public.manual_sms_contact_access(uuid,uuid,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.manual_sms_contact_access(uuid,uuid,text) TO authenticated;

-- Reject unexpected default privileges or a changed grant on the bound predicate.
DO $$
BEGIN
  IF EXISTS (
    SELECT FROM pg_catalog.pg_proc p
    WHERE p.oid IN ('private.sms_preview_visible(uuid,uuid,text)'::regprocedure,
                    'public.manual_sms_contact_access(uuid,uuid,text)'::regprocedure)
      AND (NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
        OR has_function_privilege('anon',p.oid,'EXECUTE')
        OR has_function_privilege('service_role',p.oid,'EXECUTE')
        OR EXISTS (
          SELECT FROM pg_catalog.aclexplode(p.proacl) a
          WHERE a.grantee <> p.proowner AND (a.grantee <> 'authenticated'::regrole OR a.is_grantable)
        ))
  ) THEN
    RAISE EXCEPTION 'Unexpected manual SMS function grants';
  END IF;
END $$;
