-- Item 06 B. Separate approval required for activation. Keep prior row and role checks.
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
      ('public.require_communications_agreement()'::regprocedure,'f8a2b3f3437943531b84652615abf1f2',false,'void'::regtype,
        ARRAY['anon','authenticated','service_role']),
      ('public.has_my_communications_agreement()','2e9ae79ec220fc52e5c78e76a812d87d',true,'boolean',ARRAY['authenticated']),
      ('public.get_my_account_verification()','436f070e6ac6124c33780f1c75e5a030',true,'jsonb',ARRAY['authenticated']),
      ('private.account_verification(boolean)','b30a868b8dc06af13e2e9cea57cb3571',false,'jsonb',NULL::text[])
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

CREATE OR REPLACE FUNCTION public.get_my_account_verification()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $state$
  SELECT private.account_verification(false)
$state$;

DO $edit$
BEGIN
  EXECUTE replace(pg_get_functiondef('public.has_my_communications_agreement()'::regprocedure), $was$  RETURN EXISTS (SELECT FROM public.profiles p WHERE p.id = actor$was$, $now$  IF private.account_verification(false)->>'step' IS DISTINCT FROM 'ready' THEN
    RETURN false;
  END IF;
  RETURN EXISTS (SELECT FROM public.profiles p WHERE p.id = actor$now$);
END $edit$;

DO $edit$
BEGIN
  EXECUTE replace(pg_get_functiondef('public.require_communications_agreement()'::regprocedure), $was$        IF pg_catalog.current_schema() = 'public' AND pg_catalog.current_setting('request.path', true) IN
            ('/rpc/get_my_account_verification', '/rpc/get_my_communications_agreement', '/rpc/accept_communications_agreement') THEN
          RETURN;
        END IF;
        IF NOT public.has_my_communications_agreement() THEN
          RAISE EXCEPTION 'Communications agreement required' USING ERRCODE = '42501';
        END IF;
$was$, $now$        IF pg_catalog.current_schema() = 'public' AND pg_catalog.current_setting('request.path', true) =
           '/rpc/get_my_account_verification' THEN RETURN; END IF;

        -- Allow agreement enrollment only *after* the current login is verified.
        IF pg_catalog.current_schema() = 'public' AND pg_catalog.current_setting('request.path', true) IN
            ('/rpc/get_my_communications_agreement', '/rpc/accept_communications_agreement') THEN
          IF public.get_my_account_verification()->>'step' = 'ready' THEN RETURN; END IF;
        ELSIF public.has_my_communications_agreement() THEN
          -- The shared RLS predicate already checked assurance and agency. Do not repeat the lookup.
          RETURN;
        ELSIF public.get_my_account_verification()->>'step' = 'ready' THEN
          RAISE EXCEPTION 'Communications agreement required' USING ERRCODE = '42501';
        END IF;
        RAISE SQLSTATE 'PT401' USING MESSAGE = 'Account verification required';
$now$);
END $edit$;

-- Fail before commit without a confirmed, active sole owner and two
-- registered authenticators. The operator must also prove separate
-- sign-ins privately before authorizing any actual activation.
DO $activate$
DECLARE
  actor uuid;
BEGIN
  SELECT p.id INTO STRICT actor
    FROM public.profiles p JOIN auth.users u ON u.id=p.id
    WHERE p.is_super_admin IS TRUE AND p.status='Active' AND p.organization_id IS NOT NULL
      AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp());
  IF (SELECT count(*) FROM auth.mfa_factors
      WHERE user_id=actor AND factor_type='totp' AND status='verified')<2 THEN
    RAISE EXCEPTION 'Two verified owner authenticators required';
  END IF;
END $activate$;

NOTIFY pgrst, 'reload schema';
COMMIT;
