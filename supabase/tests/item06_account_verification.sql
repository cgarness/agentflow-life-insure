-- Run only from item06-run.sh, after both migrations. Real local Auth has
-- already created the test sessions. All test writes are rolled back.
BEGIN;
SET LOCAL search_path=public,pg_catalog;
SET LOCAL statement_timeout='20s';

DO $check$
DECLARE
  person record;
  fixture record;
  current_claims jsonb;
  owner_low jsonb;
  owner_high jsonb;
  ordinary jsonb;
  other_org uuid;
  own_org uuid;
  route text;
  target regclass;
  low boolean;
  decision jsonb;
  sample uuid := gen_random_uuid();
  seen int;
  surfaces constant regclass[] := ARRAY['storage.objects','realtime.messages','public.call_scripts',
    'public.calls','public.campaign_leads','public.campaigns','public.dnc_list','public.notifications',
    'public.phone_numbers','public.phone_settings','public.wins']::regclass[];
BEGIN
  IF current_setting('agentflow.item06_disposable',true) IS DISTINCT FROM 'yes'
     OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet OR session_user<>'fixture_admin'
     OR EXISTS (SELECT FROM auth.users WHERE email IS NULL OR email NOT LIKE '%@example.invalid')
     OR (SELECT count(*) FROM public.profiles)<>4 THEN
    RAISE EXCEPTION 'Disposable fixture required';
  END IF;
  IF has_function_privilege('anon','public.get_my_account_verification()','EXECUTE')
     OR has_function_privilege('service_role','public.get_my_account_verification()','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.get_my_account_verification()','EXECUTE')
     OR has_function_privilege('authenticated','private.account_verification(boolean)','EXECUTE')
     OR has_function_privilege('anon','private.account_verification(boolean)','EXECUTE')
     OR has_function_privilege('service_role','private.account_verification(boolean)','EXECUTE')
     OR has_table_privilege('authenticated','auth.sessions','SELECT')
     OR has_table_privilege('authenticated','auth.mfa_factors','SELECT') THEN
    RAISE EXCEPTION 'Unexpected verification function or table permissions';
  END IF;

  -- Select one ordinary login, an owner login before TOTP and a verified
  -- owner login. Never copy or persist any JWT or device secret.
  SELECT organization_id INTO STRICT own_org FROM public.profiles WHERE is_super_admin;
  SELECT organization_id INTO STRICT other_org FROM public.profiles
    WHERE NOT is_super_admin AND organization_id<>own_org LIMIT 1;
  FOR person IN
    SELECT DISTINCT ON (p.is_super_admin,s.aal) p.id,p.organization_id,p.is_super_admin,
        s.id AS sid,s.aal::text AS level
      FROM public.profiles p JOIN auth.sessions s ON s.user_id=p.id
      WHERE p.status='Active' AND (s.not_after IS NULL OR s.not_after>now())
        AND (p.is_super_admin OR p.organization_id=other_org)
      ORDER BY p.is_super_admin,s.aal,s.created_at DESC
  LOOP
    current_claims:=jsonb_build_object(
      'sub',person.id,'session_id',person.sid,'role','authenticated','aal',person.level,
      'exp',extract(epoch FROM now())::bigint+300,
      'app_metadata',jsonb_build_object('organization_id',person.organization_id),
      'amr',CASE WHEN person.level='aal2' THEN '[{"method":"password"},{"method":"totp"}]'::jsonb
        ELSE '[{"method":"password"}]'::jsonb END);
    IF person.is_super_admin AND person.level='aal2' THEN owner_high:=current_claims;
    ELSIF person.is_super_admin AND person.level='aal1' THEN owner_low:=current_claims;
    ELSIF NOT person.is_super_admin AND person.level='aal1' THEN ordinary:=current_claims; END IF;
  END LOOP;
  IF owner_high IS NULL OR owner_low IS NULL OR ordinary IS NULL THEN
    RAISE EXCEPTION 'Expected active owner logins at both levels and an agency password login';
  END IF;

  -- Two agencies per table. The restrictive SELECT policies protect published
  -- reads. For Storage and Realtime also assert the ALL policies on insert.
  FOREACH target IN ARRAY surfaces LOOP
    EXECUTE format('INSERT INTO %s (organization_id,note) VALUES ($1,$3),($2,$3)',target)
      USING own_org,other_org,sample::text;
  END LOOP;

  SET LOCAL ROLE authenticated;
  FOR fixture IN SELECT * FROM (VALUES
    (owner_low,'challenge',true), (owner_high,'ready',true), (ordinary,'ready',false)
  ) AS x(claims,step,is_owner)
  LOOP
    PERFORM set_config('request.jwt.claims',fixture.claims::text,true);
    PERFORM set_config('request.path','/rpc/get_my_account_verification',true);
    PERFORM public.require_communications_agreement();
    decision:=public.get_my_account_verification();
    IF decision IS DISTINCT FROM jsonb_build_object('actor_id',fixture.claims->>'sub','owner',fixture.is_owner,
           'active',true,'step',fixture.step) THEN RAISE EXCEPTION 'Wrong self-only status'; END IF;
    low:=fixture.step='challenge';
    IF public.has_my_communications_agreement() IS DISTINCT FROM (NOT low) THEN
      RAISE EXCEPTION 'Unexpected shared authorization predicate';
    END IF;
    FOREACH route IN ARRAY ARRAY['/profiles','/rpc/item06_owner_read',
      '/rpc/get_my_communications_agreement','/rpc/accept_communications_agreement']
    LOOP
      PERFORM set_config('request.path',route,true);
      BEGIN
        PERFORM public.require_communications_agreement();
        IF low THEN RAISE EXCEPTION 'Unverified owner request passed the pre-request hook'; END IF;
      EXCEPTION WHEN SQLSTATE 'PT401' THEN
        IF NOT low THEN RAISE; END IF;
      END;
    END LOOP;
    FOREACH target IN ARRAY surfaces LOOP
      EXECUTE format('SELECT count(*) FROM %s WHERE note=$1',target) INTO seen USING sample::text;
      IF seen<>(CASE WHEN low THEN 0 ELSE 1 END) THEN
        RAISE EXCEPTION 'Unexpected RLS visibility on %',target;
      END IF;
      IF target IN ('storage.objects'::regclass,'realtime.messages'::regclass) THEN
        BEGIN
          EXECUTE format('INSERT INTO %s (organization_id) VALUES ($1)',target)
            USING (fixture.claims->'app_metadata'->>'organization_id')::uuid;
          IF low THEN RAISE EXCEPTION 'Unverified write on %',target; END IF;
        EXCEPTION WHEN insufficient_privilege THEN
          IF NOT low THEN RAISE; END IF;
        END;
        BEGIN
          EXECUTE format('INSERT INTO %s (organization_id) VALUES ($1)',target)
            USING CASE WHEN fixture.is_owner THEN other_org ELSE own_org END;
          RAISE EXCEPTION 'Cross-agency write on %',target;
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
      END IF;
    END LOOP;
  END LOOP;

  -- A transferred profile still needs a refreshed organization claim.
  PERFORM set_config('request.jwt.claims',jsonb_set(ordinary,'{app_metadata,organization_id}',to_jsonb(own_org))::text,true);
  IF public.has_my_communications_agreement() OR
     public.get_my_communications_agreement()->>'refresh_required' IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Agency refresh required';
  END IF;
  FOREACH current_claims IN ARRAY ARRAY[
    owner_high - 'session_id', owner_high - 'sub', owner_high - 'amr',
    owner_high || '{"exp":0}'::jsonb, owner_high || '{"aal":"aal1"}'::jsonb,
    owner_high || '{"sub":"invalid"}'::jsonb,owner_high || '{"session_id":"invalid"}'::jsonb,
    ordinary || '{"is_super_admin":true}'::jsonb
  ] LOOP
    PERFORM set_config('request.jwt.claims',current_claims::text,true);
    IF public.has_my_communications_agreement() OR
       public.get_my_account_verification()->>'step' IS DISTINCT FROM 'blocked' THEN
      RAISE EXCEPTION 'Expected closed decision for incomplete or inconsistent state';
    END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claims',owner_high::text,true);
  PERFORM set_config('request.jwt.claim.sub',ordinary->>'sub',true);
  IF public.has_my_communications_agreement() OR
     public.get_my_account_verification()->>'step' IS DISTINCT FROM 'blocked' THEN
    RAISE EXCEPTION 'Conflicting identities must not open the workspace';
  END IF;
  PERFORM set_config('request.jwt.claim.sub','',true);

  -- Isolated-only fixtures, rolled back with this transaction.
  SET LOCAL ROLE fixture_admin;
  UPDATE auth.users SET deleted_at=now() WHERE id=(owner_high->>'sub')::uuid;
  SET LOCAL ROLE authenticated;
  IF public.has_my_communications_agreement() OR
     public.get_my_account_verification()->>'step' IS DISTINCT FROM 'blocked' THEN
    RAISE EXCEPTION 'Deleted owner must not open the workspace';
  END IF;
  SET LOCAL ROLE fixture_admin;
  UPDATE public.profiles SET status='Inactive' WHERE id=(ordinary->>'sub')::uuid;
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims',ordinary::text,true);
  IF public.has_my_communications_agreement() OR
     public.get_my_account_verification()->>'step' IS DISTINCT FROM 'blocked' THEN
    RAISE EXCEPTION 'Inactive agency profile must not open the workspace';
  END IF;
END $check$;
ROLLBACK;
