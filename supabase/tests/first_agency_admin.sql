-- Requires the isolated native fixture and its signed-in synthetic operator.
BEGIN;
DO $$
BEGIN
  IF inet_server_addr() IS DISTINCT FROM inet '127.0.0.1' OR inet_client_addr() IS DISTINCT FROM inet '127.0.0.1'
    OR to_regclass('private.sec02b_writes') IS NULL OR to_regclass('net.http_request_queue') IS NULL
    OR EXISTS (SELECT FROM pg_extension WHERE extname IN ('pg_net','http','pg_cron'))
    OR EXISTS (SELECT FROM auth.users WHERE email NOT LIKE '%@fixture.example.test') THEN
    RAISE EXCEPTION 'Disposable fixture required';
  END IF;
END $$;

DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_table_privilege(role_name,'private.first_agency_requests','SELECT,INSERT,UPDATE,DELETE')
       OR has_function_privilege(role_name,'private.first_agency_context(bigint)','EXECUTE') THEN
      RAISE EXCEPTION 'Unexpected receipt access';
    END IF;
    IF has_function_privilege(role_name,'public.claim_first_agency_mail(uuid,uuid,uuid,bigint,uuid,bigint,uuid,integer,boolean)','EXECUTE')
          IS DISTINCT FROM (role_name='service_role') OR
       has_function_privilege(role_name,'public.provision_first_agency_admin(uuid,bigint,text,text,text,text,text)','EXECUTE')
          IS DISTINCT FROM (role_name='authenticated') THEN RAISE EXCEPTION 'Unexpected public grant'; END IF;
  END LOOP;
END $$;

CREATE FUNCTION pg_temp.fixture_save(k uuid, rev bigint, slug text DEFAULT 'fixture-west', email text DEFAULT 'first@fixture.example.test')
RETURNS jsonb LANGUAGE sql AS $$
 SELECT public.provision_first_agency_admin(k,rev,'Fixture West',slug,'Jordan','Smith',email)
$$;

DO $$
DECLARE owner_id constant uuid := 'ecf2bb91-0350-4542-85ec-14d914311e99'; ctx jsonb := public.automation_session_context();
  rev bigint := (ctx->>'revision')::bigint; sid uuid := (ctx->>'session_id')::uuid; home uuid := public.get_org_id();
  original_claims jsonb := auth.jwt();
  k uuid := gen_random_uuid(); absent uuid := gen_random_uuid(); result jsonb; rec jsonb; org uuid; inv uuid; dispatch jsonb;
  n_auth bigint := (SELECT count(*) FROM auth.users); n_queue bigint := (SELECT count(*) FROM net.http_request_queue);
  n_notice bigint := (SELECT count(*) FROM public.platform_admin_notifications); x text; denied boolean; other_id uuid;
BEGIN
  SELECT id INTO STRICT other_id FROM public.profiles WHERE id<>owner_id LIMIT 1;
  FOREACH x IN ARRAY ARRAY['revision','token-expired','stale-claim','revoked','inactive','agreement','view-as','unconfirmed','flag','home','platform-only'] LOOP
    denied:=false;
    BEGIN
      IF x IN ('inactive','flag','platform-only') THEN PERFORM set_config('request.jwt.claims','{}',true); END IF;
      CASE x
        WHEN 'revision' THEN UPDATE private.automation_sessions SET revision=revision+1 WHERE session_id=sid;
        WHEN 'token-expired' THEN PERFORM set_config('request.jwt.claims',jsonb_set(auth.jwt(),'{exp}','1')::text,true);
        WHEN 'stale-claim' THEN PERFORM set_config('request.jwt.claims',jsonb_set(auth.jwt(),'{is_super_admin}','false')::text,true);
        WHEN 'revoked' THEN UPDATE auth.sessions SET not_after=clock_timestamp()-interval '1 second' WHERE id=sid;
        WHEN 'inactive' THEN UPDATE public.profiles SET status='Inactive' WHERE id=owner_id;
        WHEN 'agreement' THEN DELETE FROM private.communications_agreement_acceptances WHERE actor_id=owner_id;
        WHEN 'view-as' THEN UPDATE private.automation_sessions SET target_id=other_id WHERE session_id=sid;
        WHEN 'unconfirmed' THEN UPDATE auth.users SET email_confirmed_at=NULL WHERE id=owner_id;
        WHEN 'flag' THEN UPDATE public.profiles SET is_super_admin=false WHERE id=owner_id;
        WHEN 'home' THEN PERFORM set_config('request.jwt.claims',jsonb_set(auth.jwt(),'{app_metadata,organization_id}',to_jsonb(gen_random_uuid()))::text,true);
        WHEN 'platform-only' THEN UPDATE public.profiles SET is_super_admin=false,platform_role='platform_admin' WHERE id=owner_id;
      END CASE;
      IF x IN ('inactive','flag','platform-only') THEN PERFORM set_config('request.jwt.claims',original_claims::text,true); END IF;
      BEGIN PERFORM pg_temp.fixture_save(k,rev);
      EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'Unexpected authorization: %', x; END IF;
      RAISE SQLSTATE 'P9090' USING MESSAGE='Reset fixture state';
    EXCEPTION WHEN SQLSTATE 'P9090' THEN NULL;
    END;
    IF NOT denied OR EXISTS (SELECT FROM private.first_agency_requests WHERE request_id=k) THEN RAISE EXCEPTION 'Expected refusal: %',x; END IF;
  END LOOP;
  FOREACH x IN ARRAY ARRAY['Agent','Team Leader','Admin'] LOOP
    BEGIN
      UPDATE public.profiles SET role=x WHERE id=other_id;
      PERFORM private.require_first_agency_operator(other_id,sid,rev,home,(auth.jwt()->>'exp')::bigint);
      RAISE EXCEPTION 'Unexpected operator';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
  BEGIN
    UPDATE public.profiles SET is_super_admin=true WHERE id=other_id;
    RAISE EXCEPTION 'Another platform flag permitted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE public.profiles SET role='Super Admin' WHERE id=other_id;
    RAISE EXCEPTION 'Another platform role permitted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.invitations(organization_id,email,role) VALUES(home,'role@fixture.example.test','Super Admin');
    RAISE EXCEPTION 'A Super Admin invitation was issued';
  EXCEPTION WHEN check_violation THEN NULL; END;
  result:=pg_temp.fixture_save(k,rev); org:=(result->>'organization_id')::uuid; inv:=(result->>'invitation_id')::uuid;
  IF (result->>'created')::boolean IS DISTINCT FROM true OR (SELECT count(*) FROM auth.users)<>n_auth OR
     (SELECT organization_id FROM public.profiles WHERE id=owner_id)<>home OR
     NOT EXISTS(SELECT FROM public.invitations WHERE id=inv AND organization_id=org AND role='Admin' AND
         invited_by=owner_id AND status='Pending' AND upline_id IS NULL AND team_id IS NULL AND licensed_states='[]') OR
     NOT EXISTS(SELECT FROM public.company_settings WHERE organization_id=org AND timezone='America/Chicago' AND time_format='12') OR
     (SELECT count(*) FROM public.custom_fields WHERE organization_id=org)<>3 OR
     (SELECT count(*) FROM net.http_request_queue)<>n_queue+1 OR
     (SELECT count(*) FROM public.platform_admin_notifications)<>n_notice+1 THEN RAISE EXCEPTION 'Provisioning effects'; END IF;
  rec:=pg_temp.fixture_save(k,rev);
  IF rec<>jsonb_set(result,'{created}','false') OR public.resolve_first_agency_admin(k,rev)<>rec THEN RAISE EXCEPTION 'Replay'; END IF;
  BEGIN PERFORM pg_temp.fixture_save(k,rev,'changed');
    RAISE EXCEPTION 'Changed payload permitted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN PERFORM pg_temp.fixture_save(gen_random_uuid(),rev,'fixture-west','other@fixture.example.test');
    RAISE EXCEPTION 'Slug conflict'; EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN PERFORM pg_temp.fixture_save(gen_random_uuid(),rev,'fixture-east','FIRST@fixture.example.test');
    RAISE EXCEPTION 'Recipient conflict'; EXCEPTION WHEN unique_violation THEN NULL; END;
  IF public.resolve_first_agency_admin(absent,rev)->>'state'<>'closed' THEN RAISE EXCEPTION 'Missing request'; END IF;
  BEGIN PERFORM pg_temp.fixture_save(absent,rev,'fixture-late','late@fixture.example.test');
    RAISE EXCEPTION 'Closed request'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

  BEGIN
    PERFORM set_config('request.jwt.claims','{}',true);
    UPDATE public.profiles SET is_super_admin=false WHERE id=owner_id;
    PERFORM set_config('request.jwt.claims',original_claims::text,true);
    BEGIN
      PERFORM public.claim_first_agency_mail(inv,owner_id,sid,rev,home,(auth.jwt()->>'exp')::bigint,k,0,false);
      RAISE EXCEPTION 'Revoked operator claimed mail';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    RAISE SQLSTATE 'P9090' USING MESSAGE='Reset fixture state';
  EXCEPTION WHEN SQLSTATE 'P9090' THEN NULL; END;
  dispatch:=public.claim_first_agency_mail(inv,owner_id,sid,rev,home,(auth.jwt()->>'exp')::bigint,k,0,false);
  IF dispatch->>'mode'<>'claimed' OR public.claim_first_agency_mail(inv,owner_id,sid,rev,home,(auth.jwt()->>'exp')::bigint,k,0,false)->>'mode'<>'held'
    OR public.finish_first_agency_mail(inv,gen_random_uuid(),'accepted') THEN RAISE EXCEPTION 'Dispatch claim'; END IF;
  IF NOT public.finish_first_agency_mail(inv,(dispatch->>'lease')::uuid,'declined') OR
     public.claim_first_agency_mail(inv,owner_id,sid,rev,home,(auth.jwt()->>'exp')::bigint,k,1,true)->>'mode'<>'held' THEN RAISE EXCEPTION 'Retry throttle'; END IF;
  UPDATE private.first_agency_requests SET started_at=clock_timestamp()-interval '2 minutes' WHERE request_id=k;
  dispatch:=public.claim_first_agency_mail(inv,owner_id,sid,rev,home,(auth.jwt()->>'exp')::bigint,k,1,true);
  IF dispatch->>'mode'<>'claimed' OR NOT public.finish_first_agency_mail(inv,(dispatch->>'lease')::uuid,'unknown')
    OR public.claim_first_agency_mail(inv,owner_id,sid,rev,home,(auth.jwt()->>'exp')::bigint,k,2,true)->>'mode'<>'held' THEN RAISE EXCEPTION 'Uncertain delivery'; END IF;
  DELETE FROM public.invitations WHERE id=inv;
  IF public.resolve_first_agency_admin(k,rev)->>'invitation_status'<>'unavailable' OR public.resolve_first_agency_admin(k,rev)->>'invitation_id'<>inv::text THEN RAISE EXCEPTION 'Cleanup erased receipt'; END IF;
END $$;

-- Inject definite local storage failures, including seeds whose triggers catch errors.
CREATE FUNCTION pg_temp.interrupt_first_agency_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Fixture storage interruption'; END $$;
DO $$
DECLARE table_name text; rev bigint := (public.automation_session_context()->>'revision')::bigint;
  before_orgs bigint := (SELECT count(*) FROM public.organizations); before_mail bigint := (SELECT count(*) FROM public.invitations);
  before_http bigint := (SELECT count(*) FROM net.http_request_queue); before_notice bigint := (SELECT count(*) FROM public.platform_admin_notifications);
  k uuid;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['public.organizations','public.dispositions','public.appointment_types',
    'public.pipeline_stages','public.lead_sources','public.custom_fields','public.company_settings','public.invitations','private.first_agency_requests'] LOOP
    k:=gen_random_uuid();
    EXECUTE format('CREATE TRIGGER fixture_stop BEFORE INSERT ON %s FOR EACH ROW EXECUTE FUNCTION pg_temp.interrupt_first_agency_write()',table_name);
    BEGIN
      PERFORM pg_temp.fixture_save(k,rev,'fixture-interrupted','interrupted@fixture.example.test');
      RAISE SQLSTATE 'P9999' USING MESSAGE='Partial save succeeded';
    EXCEPTION WHEN raise_exception THEN NULL; END;
    EXECUTE format('DROP TRIGGER fixture_stop ON %s',table_name);
    IF before_orgs<>(SELECT count(*) FROM public.organizations) OR before_mail<>(SELECT count(*) FROM public.invitations)
      OR before_http<>(SELECT count(*) FROM net.http_request_queue) OR before_notice<>(SELECT count(*) FROM public.platform_admin_notifications)
      OR EXISTS (SELECT FROM private.first_agency_requests WHERE request_id=k) THEN RAISE EXCEPTION 'Partial work on %',table_name; END IF;
  END LOOP;
END $$;

-- A trigger can cancel an INSERT without raising. Critical zero-row writes must also roll back.
CREATE FUNCTION pg_temp.skip_storage_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;
DO $$
DECLARE target text; k uuid; rev bigint := (public.automation_session_context()->>'revision')::bigint;
BEGIN
  FOREACH target IN ARRAY ARRAY['public.company_settings','public.invitations','private.first_agency_requests','public.custom_fields'] LOOP
    k:=gen_random_uuid();
    EXECUTE format('CREATE TRIGGER fixture_skip BEFORE INSERT ON %s FOR EACH ROW EXECUTE FUNCTION pg_temp.skip_storage_write()',target);
    BEGIN
      PERFORM pg_temp.fixture_save(k,rev,'fixture-skipped','skipped@fixture.example.test');
      RAISE SQLSTATE 'P9999' USING MESSAGE='Silent partial save succeeded';
    EXCEPTION WHEN raise_exception OR no_data_found THEN NULL; END;
    EXECUTE format('DROP TRIGGER fixture_skip ON %s',target);
    IF EXISTS (SELECT FROM public.organizations WHERE slug='fixture-skipped') OR
       EXISTS (SELECT FROM private.first_agency_requests WHERE request_id=k) THEN RAISE EXCEPTION 'Skipped write on %',target; END IF;
  END LOOP;
END $$;
ROLLBACK;
