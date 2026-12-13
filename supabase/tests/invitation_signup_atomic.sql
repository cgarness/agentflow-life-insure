-- Local SEC-02c rehearsal, run with psql -v ON_ERROR_STOP=1 in the isolated
-- two-agency fixture only. The parent harness compares fingerprints at exit.
BEGIN;
SET LOCAL lock_timeout = '2s';
DO $guard$
BEGIN
  IF inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet OR
     inet_client_addr() IS DISTINCT FROM '127.0.0.1'::inet OR
     to_regclass('private.sec02b_writes') IS NULL OR
     EXISTS (SELECT FROM pg_extension WHERE extname IN ('pg_net','pg_cron','http')) OR
     EXISTS (SELECT FROM auth.users WHERE email NOT LIKE '%@fixture.example.test') THEN
    RAISE EXCEPTION 'Isolated signup fixture required';
  END IF;
END
$guard$;

DO $acl$
DECLARE
  actor text;
  rpc text;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='private.invitation_signup_attempts'::regclass) THEN
    RAISE EXCEPTION 'Missing RLS';
  END IF;
  FOREACH actor IN ARRAY ARRAY['anon','authenticated','service_role','supabase_auth_admin'] LOOP
    IF has_table_privilege(actor,'private.invitation_signup_attempts','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
       OR has_function_privilege(actor,'private.apply_invitation_signup()','EXECUTE')
       OR has_function_privilege(actor,'private.enforce_invitation_acceptance()','EXECUTE') THEN
      RAISE EXCEPTION 'Direct grant access by %', actor;
    END IF;
    FOREACH rpc IN ARRAY ARRAY['public.begin_invitation_signup(uuid,text)','public.resolve_invitation_signup(uuid)'] LOOP
      IF has_function_privilege(actor,rpc,'EXECUTE') <> (actor = 'service_role') THEN
        RAISE EXCEPTION 'Bad RPC ACL for %', actor;
      END IF;
    END LOOP;
  END LOOP;
END
$acl$;

-- A dashboard-style invitation can lack both issuer and upline. The Agent
-- and Team Leader cases with direct uplines also run through real GoTrue.
INSERT INTO public.invitations (organization_id,email,role,token,expires_at)
VALUES ('10000000-0000-4000-8000-000000000001','Sql_Test@fixture.example.test','Admin',
        '30000000-0000-4000-8100-000000000001',clock_timestamp()+interval '1 hour');

DO $attempts$
DECLARE
  tok constant uuid := '30000000-0000-4000-8100-000000000001';
  address constant text := 'sql_test@fixture.example.test';
  bad uuid := gen_random_uuid();
  grant1 jsonb;
  grant2 jsonb;
  uid uuid;
  resolution text;
  v_count integer;
BEGIN
  BEGIN
    INSERT INTO public.invitations (organization_id,email,status,accepted_at)
      VALUES ('10000000-0000-4000-8000-000000000001','forged@fixture.example.test','Accepted',now());
    RAISE EXCEPTION 'Pre-accepted invitation inserted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    UPDATE public.invitations SET accepted_at=now() WHERE token=tok;
    RAISE EXCEPTION 'Forged timestamp on pending invitation';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  UPDATE public.invitations SET expires_at='infinity' WHERE token=tok;
  IF public.begin_invitation_signup(tok,address) IS NOT NULL THEN
    RAISE EXCEPTION 'Non-finite expiry granted an attempt';
  END IF;
  UPDATE public.invitations SET expires_at=clock_timestamp()+interval '1 hour' WHERE token=tok;
  SET LOCAL ROLE service_role;
  IF public.begin_invitation_signup(tok,'sql%test@fixture.example.test') IS NOT NULL OR
     public.begin_invitation_signup(tok,NULL) IS NOT NULL OR
     public.begin_invitation_signup(gen_random_uuid(),address) IS NOT NULL THEN
    RAISE EXCEPTION 'Token or exact email check failed';
  END IF;
  grant1 := public.begin_invitation_signup(tok, '  ' || upper(address) || '  ');
  IF grant1->>'user_id' IS NULL OR grant1->>'attempt_id' IS NULL
     OR public.begin_invitation_signup(tok,address) IS DISTINCT FROM '{"busy":true}'::jsonb THEN
    RAISE EXCEPTION 'Invalid grant or double reservation';
  END IF;
  BEGIN
    UPDATE public.invitations SET status='Accepted', accepted_at=now() WHERE token=tok;
    RAISE EXCEPTION 'Old pre-accept writer still enabled';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RESET ROLE;
  UPDATE private.invitation_signup_attempts SET valid_until=clock_timestamp()-interval '1 second'
    WHERE attempt_id=(grant1->>'attempt_id')::uuid;
  SET LOCAL ROLE supabase_auth_admin;
  BEGIN
    INSERT INTO auth.users(id,email) VALUES ((grant1->>'user_id')::uuid,address);
    RAISE EXCEPTION 'Expired grant authorized an account';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RESET ROLE;
  grant2 := public.begin_invitation_signup(tok,address);
  uid := (grant2->>'user_id')::uuid;
  IF uid IS NULL OR grant2->>'user_id'=grant1->>'user_id' OR
     public.resolve_invitation_signup((grant1->>'attempt_id')::uuid) IS DISTINCT FROM 'unknown' OR
     public.resolve_invitation_signup(bad) IS DISTINCT FROM 'unknown' THEN
    RAISE EXCEPTION 'Superseded proof changed current grant';
  END IF;
  SET LOCAL ROLE supabase_auth_admin;
  BEGIN
    INSERT INTO auth.users(id,email,raw_user_meta_data)
      VALUES (bad,address,'{"signup_source":"invite","role":"Admin"}');
    RAISE EXCEPTION 'Unbound account accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES (uid,address,now());
    RAISE EXCEPTION 'Confirmed account accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO auth.users(id,email) VALUES (uid,'wrong@fixture.example.test');
    RAISE EXCEPTION 'Grant could be transferred';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RESET ROLE;

  -- Force a skipped INSERT. BEFORE may lock the row but cannot consume it.
  CREATE UNIQUE INDEX sec02c_skip_fixture ON auth.users ((true))
    WHERE email IN ('admina@fixture.example.test','sql_test@fixture.example.test');
  SET LOCAL ROLE supabase_auth_admin;
  INSERT INTO auth.users(id,email) VALUES (uid,address) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RESET ROLE;
  DROP INDEX auth.sec02c_skip_fixture;
  IF v_count <> 0 OR NOT EXISTS (
    SELECT FROM public.invitations WHERE token=tok AND status='Pending' AND accepted_at IS NULL
  ) OR EXISTS (SELECT FROM private.invitation_signup_attempts WHERE user_id=uid AND committed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Skipped insert consumed invitation';
  END IF;

  -- Roll back an actual inserted identity after the profile and both
  -- acceptance writes have run. No cleanup request may be necessary.
  BEGIN
    SET LOCAL ROLE supabase_auth_admin;
    INSERT INTO auth.users(id,email) VALUES (uid,address);
    RESET ROLE;
    IF NOT EXISTS (SELECT FROM public.invitations WHERE token=tok AND status='Accepted') THEN
      RAISE EXCEPTION 'Missing acceptance in signup transaction';
    END IF;
    RAISE EXCEPTION USING ERRCODE='ZC001', MESSAGE='forced outer abort';
  EXCEPTION WHEN SQLSTATE 'ZC001' THEN NULL;
  END;
  IF EXISTS (SELECT FROM auth.users WHERE id=uid) OR EXISTS (SELECT FROM public.profiles WHERE id=uid)
     OR EXISTS (SELECT FROM public.platform_admin_notifications WHERE subject_id=uid)
     OR NOT EXISTS (SELECT FROM public.invitations WHERE token=tok AND status='Pending' AND accepted_at IS NULL)
     OR public.resolve_invitation_signup((grant2->>'attempt_id')::uuid) IS DISTINCT FROM 'not_created' THEN
    RAISE EXCEPTION 'Aborted signup left effects';
  END IF;

  SET LOCAL ROLE supabase_auth_admin;
  BEGIN
    INSERT INTO auth.users(id,email) VALUES (uid,address);
    RAISE EXCEPTION 'Late request survived cancellation';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RESET ROLE;
  grant2 := public.begin_invitation_signup(tok,address);
  uid := (grant2->>'user_id')::uuid;
  SET LOCAL ROLE supabase_auth_admin;
  INSERT INTO auth.users(id,email,raw_user_meta_data)
    VALUES (uid,address,'{"role":"Super Admin","organization_id":"20000000-0000-4000-8000-000000000002",
          "first_name":"Local","platform_role":"platform_admin","is_super_admin":true}');
  RESET ROLE;
  IF NOT EXISTS (
    SELECT FROM public.profiles WHERE id=uid AND role='Admin' AND platform_role IS NULL
      AND is_super_admin IS NOT TRUE AND organization_id='10000000-0000-4000-8000-000000000001'
      AND upline_id IS NULL AND first_name='Local'
  ) OR (SELECT count(*) FROM public.platform_admin_notifications WHERE subject_id=uid)<>1 THEN
    RAISE EXCEPTION 'Wrong profile or notification count';
  END IF;
  BEGIN
    DELETE FROM public.invitations WHERE token=tok;
    RAISE EXCEPTION 'Deletion erased unresolved receipt';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  SET LOCAL ROLE service_role;
  resolution := public.resolve_invitation_signup((grant2->>'attempt_id')::uuid);
  IF resolution IS DISTINCT FROM 'created' OR
     public.resolve_invitation_signup((grant2->>'attempt_id')::uuid) IS DISTINCT FROM 'unknown'
     OR public.begin_invitation_signup(tok,address) IS NOT NULL THEN
    RAISE EXCEPTION 'Resolution or replay failure';
  END IF;
  BEGIN
    UPDATE public.invitations SET status='Pending', accepted_at=NULL WHERE token=tok;
    RAISE EXCEPTION 'Compensation reopened committed invitation';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  RESET ROLE;
  DELETE FROM public.invitations WHERE token=tok;
  IF NOT FOUND OR EXISTS (SELECT FROM private.invitation_signup_attempts WHERE user_id=uid) THEN
    RAISE EXCEPTION 'Resolved receipt did not follow invitation deletion';
  END IF;
END
$attempts$;

-- A tenant-level cascade may still clear an unresolved receipt. Use an
-- otherwise empty organization and a synthetic private row for this case.
DO $teardown$
DECLARE
  org uuid;
  inv uuid;
BEGIN
  INSERT INTO public.organizations(name) VALUES ('Isolated teardown') RETURNING id INTO org;
  INSERT INTO public.invitations(organization_id,email) VALUES (org,'teardown@fixture.example.test')
    RETURNING id INTO inv;
  INSERT INTO private.invitation_signup_attempts
    (invitation_id,organization_id,fingerprint,valid_until,committed_at)
    VALUES (inv,org,'\x00',now()+interval '1 minute',now());
  DELETE FROM public.organizations WHERE id=org;
  IF EXISTS (SELECT FROM public.invitations WHERE id=inv)
      OR EXISTS (SELECT FROM private.invitation_signup_attempts WHERE invitation_id=inv) THEN
    RAISE EXCEPTION 'Organization teardown left a receipt';
  END IF;
END
$teardown$;
SELECT 'PASS: private grants, exact email, blocked legacy writes, expiry, replacement, no-op, abort, late write, Admin binding and replay';
ROLLBACK;
