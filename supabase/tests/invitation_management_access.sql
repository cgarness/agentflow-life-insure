-- Disposable fixture only. The caller supplies a populated organization. All rows roll back.
BEGIN;
DO $checks$
DECLARE org uuid; scope_actor public.profiles; scope_inv public.invitations; inv public.invitations; r name; a record; result jsonb;
  manager regprocedure:='public.manage_team_invitations(jsonb,bigint,text,uuid,uuid,jsonb)'::regprocedure;
  finish regprocedure:='public.finish_team_invitation_mail(uuid,uuid,text,text)'::regprocedure;
BEGIN
  SELECT id INTO STRICT org FROM public.organizations ORDER BY id LIMIT 1;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.invitations'::regclass) OR
     EXISTS(SELECT FROM pg_publication_tables WHERE schemaname='public' AND tablename='invitations') THEN
    RAISE EXCEPTION 'Invitation storage boundary differs';
  END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated']::name[] LOOP
    IF has_table_privilege(r,'public.invitations','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
      OR has_function_privilege(r,manager,'EXECUTE') OR has_function_privilege(r,finish,'EXECUTE')
      OR has_table_privilege(r,'private.team_invitation_events','SELECT,INSERT,DELETE,UPDATE')
      OR has_table_privilege(r,'private.team_invitation_requests','SELECT,INSERT,DELETE,UPDATE')
      OR NOT has_function_privilege(r,'public.get_invitation_by_token_rpc(text)','EXECUTE') THEN
      RAISE EXCEPTION 'Client privileges differ for %',r;
    END IF;
    FOR a IN SELECT attnum FROM pg_attribute WHERE attrelid='public.invitations'::regclass AND attnum>0 AND NOT attisdropped LOOP
      IF has_column_privilege(r,'public.invitations',a.attnum,'SELECT,INSERT,UPDATE,REFERENCES') THEN
        RAISE EXCEPTION 'Column grant survived';
      END IF;
    END LOOP;
  END LOOP;
  IF NOT (has_function_privilege('service_role',manager,'EXECUTE') AND has_function_privilege('service_role',finish,'EXECUTE')) THEN
    RAISE EXCEPTION 'Missing service privileges';
  END IF;
  INSERT INTO public.invitations(organization_id,email,first_name,last_name,role,licensed_states,commission_level)
    VALUES(org,'projection@fixture.example.test','Projection','Fixture','Agent','[{"state":"CA","licenseNumber":"synthetic"}]','80%')
    RETURNING * INTO STRICT inv;
  SELECT to_jsonb(x) INTO STRICT result FROM public.get_invitation_by_token_rpc(inv.token::text) x;
  IF (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(result) k) <>
      ARRAY['email','expires_at','first_name','last_name','org_name','role','status'] OR
      result->>'email' IS DISTINCT FROM inv.email THEN RAISE EXCEPTION 'Unexpected usable display'; END IF;
  UPDATE public.invitations SET expires_at=statement_timestamp()-interval '1 day' WHERE id=inv.id;
  SELECT to_jsonb(x) INTO STRICT result FROM public.get_invitation_by_token_rpc(inv.token::text) x;
  IF result->>'status' IS DISTINCT FROM 'Expired' OR (jsonb_strip_nulls(result)-'status'-'expires_at')<>'{}'::jsonb THEN
    RAISE EXCEPTION 'Expired invitation display exposed details';
  END IF;
  UPDATE public.invitations SET status='Revoked' WHERE id=inv.id;
  SELECT to_jsonb(x) INTO STRICT result FROM public.get_invitation_by_token_rpc(inv.token::text) x;
  IF result->>'status' IS DISTINCT FROM 'Revoked' OR (jsonb_strip_nulls(result)-'status'-'expires_at')<>'{}'::jsonb THEN
    RAISE EXCEPTION 'Revoked invitation display exposed details'; END IF;
  BEGIN
    UPDATE public.invitations SET status='Accepted' WHERE id=inv.id;
    RAISE EXCEPTION 'Signup receipt required for acceptance';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  -- Synthetic record values exercise the database's row-scoping rule without changing any profile.
  scope_actor.id:=gen_random_uuid(); scope_actor.organization_id:=org; scope_actor.role:='Team Leader'; scope_actor.is_super_admin:=false;
  scope_inv:=inv; scope_inv.invited_by:=scope_actor.id; scope_inv.upline_id:=scope_actor.id;
  IF private.can_manage_team_invitation(scope_actor,scope_inv,false) IS NOT TRUE THEN RAISE EXCEPTION 'Direct recruit hidden'; END IF;
  scope_inv.upline_id:=gen_random_uuid();
  IF private.can_manage_team_invitation(scope_actor,scope_inv,false) IS TRUE THEN RAISE EXCEPTION 'Transferred recruit visible'; END IF;
  scope_actor.role:='Admin'; scope_inv.invited_by:=NULL;
  IF private.can_manage_team_invitation(scope_actor,scope_inv,false) IS NOT TRUE THEN RAISE EXCEPTION 'Older agency invitation hidden'; END IF;
  scope_inv.organization_id:=gen_random_uuid();
  IF private.can_manage_team_invitation(scope_actor,scope_inv,true) IS TRUE THEN RAISE EXCEPTION 'Agency Admin may resend outside agency'; END IF;
  scope_actor.is_super_admin:=true;
  IF private.can_manage_team_invitation(scope_actor,scope_inv,false) IS TRUE OR
     private.can_manage_team_invitation(scope_actor,scope_inv,true) IS NOT TRUE THEN RAISE EXCEPTION 'Owner targeted scope differs'; END IF;
  scope_inv.role:='Super Admin';
  IF private.can_manage_team_invitation(scope_actor,scope_inv,true) IS TRUE THEN RAISE EXCEPTION 'Unsupported invitation authority'; END IF;
  IF EXISTS(SELECT FROM public.get_invitation_by_token_rpc('missing-fixture')) OR
    public.finish_team_invitation_mail(inv.id,gen_random_uuid(),'accepted',NULL) THEN RAISE EXCEPTION 'Unexpected lookup or settlement'; END IF;
END $checks$;
ROLLBACK;
