-- V1 item 09. A malformed identity must reach the same refusal as an
-- absent agreement. Preserve the installed hook and the two enrollment RPCs.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- This shared definer is also used by Storage and Realtime. Never overwrite
-- an unreviewed version or carry unexpected execute privileges forward.
DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc p
    WHERE p.oid = 'public.has_my_communications_agreement()'::regprocedure
      AND p.proowner = 'postgres'::regrole AND p.prosecdef AND p.provolatile = 's'
      AND p.prorettype = 'boolean'::regtype AND NOT p.proretset
      AND p.proconfig = ARRAY['search_path=""']
      AND md5(p.prosrc) = '2ce0ff747df230830fcded79999673c7'
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('service_role', p.oid, 'EXECUTE')
      AND NOT EXISTS (
        SELECT FROM pg_catalog.aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
        WHERE a.grantee <> p.proowner AND (a.grantee <> 'authenticated'::regrole OR a.is_grantable)
      )
  ) THEN RAISE EXCEPTION 'Unexpected agreement predicate or grants'; END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION public.has_my_communications_agreement()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  claims jsonb := auth.jwt();
  scalar_sub text := nullif(current_setting('request.jwt.claim.sub', true), '');
  actor uuid;
BEGIN
  -- PostgREST uses the composite JWT. Legacy requests can supply a scalar
  -- subject. Check each supplied value separately before auth.uid() casts it.
  IF claims ? 'sub' THEN
    IF pg_catalog.pg_input_is_valid(claims->>'sub', 'uuid') IS NOT TRUE THEN RETURN false; END IF;
  ELSIF scalar_sub IS NULL THEN
    RETURN false;
  END IF;
  IF scalar_sub IS NOT NULL AND NOT pg_catalog.pg_input_is_valid(scalar_sub, 'uuid') THEN
    RETURN false;
  END IF;

  actor := auth.uid();
  IF actor IS NULL OR (claims ? 'sub' AND (claims->>'sub')::uuid IS DISTINCT FROM actor)
    OR (scalar_sub IS NOT NULL AND scalar_sub::uuid IS DISTINCT FROM actor) THEN
    RETURN false;
  END IF;

  RETURN EXISTS (SELECT FROM public.profiles p WHERE p.id = actor
    AND NOT private.communications_agreement_requires_refresh(p.organization_id)
    AND private.has_communications_agreement(p.id, p.organization_id));
END
$$;
