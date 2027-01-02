-- Item 06 A. Add the self-only status RPC before the communications agreement. No enforcement yet.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = pg_catalog,public,pg_temp;

-- Validate the reviewed installation before changing it. A different chained
-- hook, grant or publication needs its own review.
DO $preflight$
DECLARE
  published constant text[] := ARRAY['call_scripts','calls','campaign_leads','campaigns',
    'dnc_list','notifications','phone_numbers','phone_settings','wins'];
BEGIN
  IF current_user<>'postgres' OR NOT EXISTS (
    SELECT FROM pg_db_role_setting WHERE setdatabase=(SELECT oid FROM pg_database WHERE datname=current_database())
      AND setrole='authenticator'::regrole AND 'pgrst.db_pre_request=public.require_communications_agreement'=ANY(setconfig)
  ) OR NOT EXISTS (
    SELECT FROM pg_constraint WHERE conrelid='public.profiles'::regclass
      AND conname='profiles_sole_super_admin' AND contype='c' AND convalidated
      AND regexp_replace(pg_get_constraintdef(oid),'[0-9a-f-]{36}','UUID') =
        $check$CHECK (((id = 'UUID'::uuid) OR ((is_super_admin IS NOT TRUE) AND (lower(btrim(role)) IS DISTINCT FROM 'super admin'::text))))$check$
  ) THEN RAISE EXCEPTION 'Unexpected installer, pre-request hook or owner constraint'; END IF;

  IF (SELECT array_agg(tablename::text ORDER BY tablename COLLATE "C") FROM pg_publication_tables
      WHERE pubname='supabase_realtime' AND schemaname='public') IS DISTINCT FROM published
     OR (SELECT count(*) FROM pg_policies p JOIN pg_tables t USING (schemaname,tablename)
        WHERE p.policyname='communications_agreement_access' AND t.rowsecurity
          AND p.roles=ARRAY['authenticated']::name[] AND p.permissive='RESTRICTIVE'
          -- Item 09 kept the restrictive gate and added the SMS subject
          -- guard to notifications only (20261224204000).
          AND md5(p.qual)=CASE WHEN p.schemaname='public' AND p.tablename='notifications'
            THEN '19402b8065099d78a493621955cf2c79' ELSE '7a6e01d33554e2104e613134e12081d8' END
          AND ((p.schemaname='public' AND p.tablename=ANY(published) AND p.cmd='SELECT' AND p.with_check IS NULL)
            OR ((p.schemaname,p.tablename) IN (('storage','objects'),('realtime','messages'))
                AND p.cmd='ALL' AND p.with_check=p.qual)))<>11 THEN
    RAISE EXCEPTION 'Unexpected communications policy or publication';
  END IF;

  IF EXISTS (
    SELECT FROM (VALUES
      ('public.require_communications_agreement()'::regprocedure,'84b0159b65bd09a0c9a208cd013f4b8a',false,'void'::regtype,
        ARRAY['anon','authenticated','service_role']),
      ('public.has_my_communications_agreement()','2e9ae79ec220fc52e5c78e76a812d87d',true,'boolean',ARRAY['authenticated'])
    ) e(fn,body_hash,definer,result_type,allowed) JOIN pg_proc p ON p.oid=e.fn
    WHERE md5(p.prosrc)<>e.body_hash OR p.proowner<>'postgres'::regrole OR p.prosecdef<>e.definer
       OR p.prorettype<>e.result_type OR p.proretset OR p.proisstrict OR p.pronargdefaults<>0
       OR p.provolatile::text<>CASE WHEN p.prorettype='void'::regtype THEN 'v' ELSE 's' END
       OR p.proconfig IS DISTINCT FROM CASE WHEN p.prorettype<>'void'::regtype THEN ARRAY['search_path=""'] END
       OR (SELECT array_agg(pg_get_userbyid(a.grantee)::text ORDER BY pg_get_userbyid(a.grantee) COLLATE "C")
           FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner)
             IS DISTINCT FROM e.allowed
       OR EXISTS (SELECT FROM aclexplode(p.proacl) a WHERE a.grantee<>p.proowner AND a.is_grantable)
  ) THEN RAISE EXCEPTION 'Unexpected verification or agreement function, owner or permissions'; END IF;
END $preflight$;

-- A single decision for API and RLS callers. Only the SQL definer fixes
-- the installation stage. No actor or stage is supplied by the application.
CREATE FUNCTION private.account_verification(allow_initial_setup boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $decision$
DECLARE
  claims jsonb := auth.jwt();
  subject text := claims->>'sub';
  sid text := claims->>'session_id';
  scalar_sub text := nullif(current_setting('request.jwt.claim.sub',true),'');
  assurance text := claims->>'aal';
  actor uuid;
  is_owner boolean;
  used_factor uuid;
  step text := 'blocked';
  blocked constant jsonb := '{"actor_id":null,"owner":false,"active":false,"step":"blocked"}';
BEGIN
  -- Confirm both claim forms before auth.uid() casts the subject.
  IF claims->>'role' IS DISTINCT FROM 'authenticated'
     OR pg_input_is_valid(subject,'uuid') IS NOT TRUE
     OR pg_input_is_valid(sid,'uuid') IS NOT TRUE
     OR (scalar_sub IS NOT NULL AND NOT pg_input_is_valid(scalar_sub,'uuid'))
     OR coalesce(assurance,'') NOT IN ('aal1','aal2')
     OR pg_input_is_valid(claims->>'exp','bigint') IS NOT TRUE THEN
    RETURN blocked;
  END IF;
  actor := auth.uid();
  IF actor IS DISTINCT FROM subject::uuid
     OR (scalar_sub IS NOT NULL AND actor IS DISTINCT FROM scalar_sub::uuid)
     OR (claims->>'exp')::bigint <= extract(epoch FROM statement_timestamp()) THEN
    RETURN blocked;
  END IF;

  SELECT p.is_super_admin, s.factor_id INTO is_owner, used_factor
    FROM public.profiles p JOIN auth.users u ON u.id=p.id
    JOIN auth.sessions s ON s.user_id=u.id AND s.id=sid::uuid
    WHERE p.id=actor AND p.status='Active' AND p.organization_id IS NOT NULL
      AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
      AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
      AND s.aal::text=assurance;
  IF is_owner IS NULL OR (NOT is_owner AND
      (claims->>'is_super_admin'='true' OR claims->'app_metadata'->>'is_super_admin'='true')) THEN
    RETURN blocked;
  END IF;

  IF NOT is_owner THEN
    step := 'ready';
  ELSIF assurance='aal2' THEN
    -- The factor used for this session must remain verified for this owner.
    IF claims->'amr' @> '[{"method":"totp"}]'::jsonb AND EXISTS (
      SELECT FROM auth.mfa_factors f WHERE f.id=used_factor AND f.user_id=actor
        AND f.status='verified' AND f.factor_type='totp'
    ) THEN step := 'ready'; END IF;
  ELSIF EXISTS (
    SELECT FROM auth.mfa_factors f WHERE f.user_id=actor
      AND f.status='verified' AND f.factor_type='totp'
  ) THEN
    step := 'challenge';
  ELSIF allow_initial_setup AND claims->'amr' @> '[{"method":"password"}]'::jsonb
      AND NOT (claims->'amr' @> '[{"method":"recovery"}]'::jsonb)
      AND NOT EXISTS (SELECT FROM auth.mfa_factors f WHERE f.user_id=actor AND f.status='verified') THEN
    step := 'setup';
  END IF;
  RETURN jsonb_build_object('actor_id',actor,'active',true,'owner',is_owner,'step',step);
END
$decision$;
REVOKE ALL ON FUNCTION private.account_verification(boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.get_my_account_verification()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $state$
  SELECT private.account_verification(true)
$state$;
REVOKE ALL ON FUNCTION public.get_my_account_verification() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.get_my_account_verification() TO authenticated;

DO $edit$
BEGIN
  EXECUTE replace(pg_get_functiondef('public.require_communications_agreement()'::regprocedure), $was$('/rpc/get_my_communications_agreement', '/rpc/accept_communications_agreement')$was$, $now$('/rpc/get_my_account_verification', '/rpc/get_my_communications_agreement', '/rpc/accept_communications_agreement')$now$);
END $edit$;

NOTIFY pgrst, 'reload schema';
COMMIT;
