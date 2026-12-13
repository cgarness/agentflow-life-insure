BEGIN;
SET LOCAL lock_timeout = '5s';

-- Operation receipts have no recipient data. Serialize a repeated request even across
-- different sessions of the same operator. Preserve its outcome after invitation cleanup.
CREATE TABLE private.team_invitation_requests (
  actor_id uuid NOT NULL, request_id uuid NOT NULL, organization_id uuid NOT NULL,
  invitation_id uuid NOT NULL, action text NOT NULL CHECK (action IN ('issue-copy','issue-send','resend')),
  fingerprint bytea NOT NULL, delivery text NOT NULL DEFAULT 'none'
    CHECK (delivery IN ('none','sending','accepted','declined','unknown','held')),
  lease uuid, provider_id text, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (actor_id,request_id),
  CHECK ((delivery='sending') = (lease IS NOT NULL)),
  CHECK ((delivery='accepted') = (provider_id IS NOT NULL))
);
CREATE INDEX team_invitation_delivery ON private.team_invitation_requests(invitation_id, delivery);
CREATE TABLE private.team_invitation_events (
  event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, organization_id uuid NOT NULL,
  actor_id uuid NOT NULL, invitation_id uuid, action text NOT NULL, outcome text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE private.team_invitation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.team_invitation_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY team_invitation_requests_private ON private.team_invitation_requests AS RESTRICTIVE
  FOR ALL TO PUBLIC USING(false) WITH CHECK(false);
CREATE POLICY team_invitation_events_private ON private.team_invitation_events AS RESTRICTIVE
  FOR ALL TO PUBLIC USING(false) WITH CHECK(false);
REVOKE ALL ON private.team_invitation_requests,private.team_invitation_events FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;
REVOKE ALL ON SEQUENCE private.team_invitation_events_event_id_seq FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;

-- Only the service-authenticated Edge operation can supply these claims. The Edge
-- verifies the same bearer with Auth and passes no user metadata. Lock the live
-- authority rows until the management transaction commits.
CREATE FUNCTION private.team_invitation_manager(c jsonb,required_revision bigint) RETURNS public.profiles
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE manager public.profiles;
BEGIN
  SELECT p.* INTO manager FROM public.profiles p
    JOIN auth.users u ON u.id=p.id
    JOIN auth.sessions s ON s.user_id=u.id AND s.id=(c->>'session')::uuid
    JOIN public.organizations o ON o.id=p.organization_id
    JOIN private.automation_sessions a ON a.session_id=s.id AND a.actor_id=p.id
    JOIN private.automation_session_cutover cut ON cut.singleton AND s.created_at>cut.visibility_cutover_at
    JOIN private.communications_agreement_acceptances g ON g.actor_id=p.id AND g.organization_id=o.id
    JOIN private.current_communications_agreement() terms ON terms.version=g.version
    WHERE p.id=(c->>'actor')::uuid AND p.status='Active' AND o.status='active'
      AND p.organization_id=(c->>'home')::uuid AND p.organization_id=(c->>'org')::uuid
      AND p.role=c->>'role' AND p.role=c->>'app_role'
      AND coalesce(p.is_super_admin,false)=(c->>'platform')::boolean
      AND (p.role IN ('Admin','Team Leader') OR p.is_super_admin IS TRUE)
      AND a.revision=required_revision AND a.target_id IS NULL
      AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL
      AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
      AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
    FOR SHARE OF p,u,s,o,a,cut,g;
  IF manager.id IS NULL OR NOT EXISTS(SELECT FROM auth.sessions s WHERE s.id=(c->>'session')::uuid AND
       (s.not_after IS NULL OR s.not_after>clock_timestamp())) OR NOT coalesce(to_timestamp((c->>'exp')::bigint)>clock_timestamp(),false) THEN
    RAISE EXCEPTION 'Invitation access unavailable' USING ERRCODE='42501';
  END IF;
  RETURN manager;
END $$;

CREATE FUNCTION private.can_manage_team_invitation(m public.profiles,i public.invitations,targeted_send boolean)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT i.role IN ('Agent','Team Leader','Admin') AND
    NOT EXISTS (SELECT FROM private.first_agency_requests f WHERE f.invitation_id=i.id) AND
    ((m.is_super_admin IS TRUE AND targeted_send) OR
      (i.organization_id=m.organization_id AND (m.is_super_admin IS TRUE OR m.role='Admin' OR
        (m.role='Team Leader' AND i.role='Agent' AND i.invited_by=m.id AND i.upline_id=m.id))));
$$;

CREATE FUNCTION private.team_invitation_delivery(inv uuid) RETURNS TABLE(version integer,held boolean,last_delivery text)
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT count(*)::integer,coalesce(bool_or(r.delivery IN ('unknown','sending')),false),
    (array_agg(r.delivery ORDER BY r.created_at DESC,r.request_id))[1]
    FROM private.team_invitation_requests r WHERE r.invitation_id=inv AND r.delivery NOT IN ('none','held');
$$;

CREATE FUNCTION private.team_invitation_list(m public.profiles) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'first_name',i.first_name,'last_name',i.last_name,'email',i.email,'role',i.role,
    'created_at',i.created_at,'expires_at',CASE WHEN isfinite(i.expires_at) THEN i.expires_at END,
    'status',CASE WHEN live.usable THEN 'Pending' ELSE 'Expired' END,
    'can_copy',live.usable,'can_resend',live.usable AND NOT d.held,'can_revoke',true,
    'send_version',d.version,'delivery_held',d.held,'last_delivery',d.last_delivery
  ) ORDER BY i.created_at DESC,i.id),'[]'::jsonb)
  FROM public.invitations i CROSS JOIN LATERAL private.team_invitation_delivery(i.id) d
    CROSS JOIN LATERAL (SELECT coalesce(isfinite(i.expires_at) AND i.expires_at>statement_timestamp(),false) AS usable) live
  WHERE i.organization_id=m.organization_id AND i.status='Pending' AND i.accepted_at IS NULL
    AND private.can_manage_team_invitation(m,i,false) AND NOT EXISTS (
      SELECT FROM public.profiles p WHERE p.organization_id=i.organization_id AND p.status<>'Deleted'
        AND lower(btrim(p.email))=lower(btrim(i.email)));
$$;

CREATE FUNCTION private.issue_team_invitation(m public.profiles,details jsonb) RETURNS public.invitations
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE i public.invitations; address text:=lower(btrim(details->>'email'));
  first_name text:=btrim(details->>'firstName'); last_name text:=btrim(details->>'lastName');
  invited_role text:=details->>'role'; upline uuid:=(details->>'uplineId')::uuid;
  team uuid:=(details->>'teamId')::uuid; licenses jsonb:=coalesce(details->'licensedStates','[]'::jsonb);
  commission text:=coalesce(nullif(btrim(details->>'commissionLevel'),''),'0%');
BEGIN
  IF address IS NULL OR length(address)>254 OR address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    OR coalesce(length(first_name),0) NOT BETWEEN 1 AND 80 OR coalesce(length(last_name),0) NOT BETWEEN 1 AND 80
    OR invited_role IS NULL OR invited_role NOT IN ('Agent','Team Leader','Admin')
    OR jsonb_typeof(licenses)<>'array' OR length(commission)>32 THEN
    RAISE EXCEPTION 'Invalid invitation details' USING ERRCODE='22023';
  END IF;
  IF jsonb_array_length(licenses)>65 OR EXISTS(SELECT FROM jsonb_array_elements(licenses) e
      WHERE jsonb_typeof(e)<>'object' OR jsonb_typeof(e->'state') IS DISTINCT FROM 'string'
       OR jsonb_typeof(e->'licenseNumber') IS DISTINCT FROM 'string' OR length(e->>'state')>80
       OR length(e->>'licenseNumber')>100 OR (e-'state'-'licenseNumber')<>'{}'::jsonb) THEN
    RAISE EXCEPTION 'Invalid invitation details' USING ERRCODE='22023';
  END IF;
  IF m.role='Team Leader' AND m.is_super_admin IS NOT TRUE THEN
    IF invited_role<>'Agent' OR (upline IS NOT NULL AND upline<>m.id) OR team IS NOT NULL THEN
      RAISE EXCEPTION 'Direct Agent invitations only' USING ERRCODE='42501';
    END IF;
    upline:=m.id;
  END IF;
  IF upline IS NOT NULL THEN
    PERFORM FROM public.profiles p WHERE p.id=upline AND p.status='Active' AND p.organization_id=m.organization_id FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Upline unavailable' USING ERRCODE='22023'; END IF;
  END IF;
  IF team IS NOT NULL THEN
    PERFORM FROM public.teams t WHERE t.id=team AND t.organization_id=m.organization_id FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Team unavailable' USING ERRCODE='22023'; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('agency-email:'||address,0));
  IF EXISTS(SELECT FROM public.invitations x WHERE x.organization_id=m.organization_id AND
        lower(btrim(x.email))=address AND x.status='Pending' AND x.expires_at>clock_timestamp())
    OR EXISTS(SELECT FROM public.profiles p WHERE p.organization_id=m.organization_id AND
        lower(btrim(p.email))=address AND p.status<>'Deleted') THEN
    RAISE EXCEPTION 'Invitation already exists' USING ERRCODE='23505';
  END IF;
  INSERT INTO public.invitations(organization_id,email,first_name,last_name,role,upline_id,team_id,licensed_states,commission_level,invited_by)
    VALUES(m.organization_id,address,first_name,last_name,invited_role,upline,team,licenses,commission,m.id)
    RETURNING * INTO STRICT i;
  RETURN i;
END $$;

CREATE FUNCTION public.manage_team_invitations(p_context jsonb,p_revision bigint,p_action text,
  p_id uuid,p_request uuid,p_details jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m public.profiles; i public.invitations; r private.team_invitation_requests;
  issuing boolean:=p_action IN ('issue-copy','issue-send'); mailing boolean:=p_action IN ('issue-send','resend');
  digest bytea; replay boolean:=false; current_send record; result jsonb; outcome text; org_name text; usable boolean;
BEGIN
  m:=private.team_invitation_manager(p_context,p_revision);
  IF p_action IS NULL OR p_action NOT IN ('list','issue-copy','issue-send','copy','revoke','resend','delivery-status')
     OR jsonb_typeof(p_details) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid invitation operation' USING ERRCODE='22023';
  END IF;
  IF p_action='list' THEN
    result:=jsonb_build_object('rows',private.team_invitation_list(m));
    INSERT INTO private.team_invitation_events(organization_id,actor_id,action,outcome) VALUES(m.organization_id,m.id,'list','read');
    RETURN result;
  END IF;
  IF issuing OR mailing THEN
    IF p_request IS NULL OR (issuing AND p_id IS NOT NULL) THEN
      RAISE EXCEPTION 'Request required' USING ERRCODE='22023';
    END IF;
    digest:=sha256(convert_to(jsonb_build_array(p_action,p_id,p_details)::text,'UTF8'));
    PERFORM pg_advisory_xact_lock(hashtextextended(m.id::text||p_request::text,0));
    SELECT * INTO r FROM private.team_invitation_requests WHERE actor_id=m.id AND request_id=p_request;
    replay:=FOUND;
    IF replay AND (r.action<>p_action OR r.fingerprint<>digest) THEN
      RAISE EXCEPTION 'Request changed' USING ERRCODE='23505';
    END IF;
  END IF;
  IF issuing AND NOT replay THEN
    i:=private.issue_team_invitation(m,p_details);
  ELSE
    SELECT * INTO i FROM public.invitations WHERE id=coalesce(r.invitation_id,p_id) FOR UPDATE;
  END IF;
  IF i.id IS NULL OR NOT coalesce(private.can_manage_team_invitation(m,i,p_action IN ('resend','delivery-status')),false) THEN
    RAISE EXCEPTION 'Invitation unavailable' USING ERRCODE='P0002';
  END IF;
  -- Locks may have waited on another invitation operation. Recheck the live clock and authority.
  PERFORM private.team_invitation_manager(p_context,p_revision);
  usable:=coalesce(i.status='Pending' AND i.accepted_at IS NULL AND isfinite(i.expires_at) AND i.expires_at>clock_timestamp(),false);
  SELECT * INTO current_send FROM private.team_invitation_delivery(i.id);
  IF p_action='delivery-status' THEN
    IF NOT usable THEN RAISE EXCEPTION 'Invitation closed' USING ERRCODE='22023'; END IF;
    result:=jsonb_build_object('id',i.id,'send_version',current_send.version,'delivery_held',current_send.held);
    outcome:='read';
  ELSIF p_action='revoke' THEN
    UPDATE public.invitations SET status='Revoked' WHERE id=i.id AND status='Pending' AND accepted_at IS NULL;
    IF FOUND THEN outcome:='revoked'; ELSE outcome:='already-closed'; END IF;
    result:=jsonb_build_object('id',i.id,'revoked',outcome='revoked');
  ELSIF mailing AND replay THEN
    outcome:='replay-'||r.delivery;
    result:=jsonb_build_object('id',i.id,'state',r.delivery);
  ELSE
    IF NOT usable OR EXISTS(SELECT FROM public.profiles p WHERE p.organization_id=i.organization_id AND
         p.status<>'Deleted' AND lower(btrim(p.email))=lower(btrim(i.email))) THEN
      RAISE EXCEPTION 'Invitation closed' USING ERRCODE='22023';
    END IF;
    IF mailing AND (current_send.held OR (p_action='resend' AND
       (p_details->>'expected')::integer IS DISTINCT FROM current_send.version)) THEN
      -- A held command stays held even if the earlier handoff finishes before its response is retried.
      INSERT INTO private.team_invitation_requests(actor_id,request_id,organization_id,invitation_id,action,fingerprint,delivery)
        VALUES(m.id,p_request,i.organization_id,i.id,p_action,digest,'held');
      INSERT INTO private.team_invitation_events(organization_id,actor_id,invitation_id,action,outcome)
        VALUES(i.organization_id,m.id,i.id,p_action,'held');
      RETURN jsonb_build_object('id',i.id,'state','held');
    END IF;
    IF (issuing OR mailing) AND NOT replay THEN
      INSERT INTO private.team_invitation_requests(actor_id,request_id,organization_id,invitation_id,action,fingerprint,delivery,lease)
        VALUES(m.id,p_request,i.organization_id,i.id,p_action,digest,CASE WHEN mailing THEN 'sending' ELSE 'none' END,
          CASE WHEN mailing THEN gen_random_uuid() END) RETURNING * INTO STRICT r;
    END IF;
    IF mailing THEN
      SELECT name INTO org_name FROM public.organizations WHERE id=i.organization_id;
      result:=jsonb_build_object('id',i.id,'state','claimed','lease',r.lease,'recipient',i.email,'first_name',i.first_name,
          'role',i.role,'organization_name',org_name,'token',i.token);
      outcome:='claimed';
    ELSE
      result:=jsonb_build_object('id',i.id,'token',i.token);
      outcome:='link-released';
    END IF;
  END IF;
  INSERT INTO private.team_invitation_events(organization_id,actor_id,invitation_id,action,outcome)
    VALUES(i.organization_id,m.id,i.id,p_action,outcome);
  RETURN result;
END $$;

CREATE FUNCTION public.finish_team_invitation_mail(p_id uuid,p_lease uuid,p_delivery text,p_provider_id text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r private.team_invitation_requests;
BEGIN
  IF p_delivery IS NULL OR p_delivery NOT IN ('accepted','unknown','declined')
    OR (p_delivery='accepted') IS DISTINCT FROM (coalesce(length(btrim(p_provider_id)),0) BETWEEN 1 AND 512) THEN RETURN false; END IF;
  UPDATE private.team_invitation_requests SET delivery=p_delivery,lease=NULL,
    provider_id=CASE WHEN p_delivery='accepted' THEN btrim(p_provider_id) END
    WHERE invitation_id=p_id AND lease=p_lease AND delivery='sending' RETURNING * INTO r;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO private.team_invitation_events(organization_id,actor_id,invitation_id,action,outcome)
    VALUES(r.organization_id,r.actor_id,p_id,r.action,p_delivery);
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION private.team_invitation_manager(jsonb,bigint),
  private.can_manage_team_invitation(public.profiles,public.invitations,boolean),private.team_invitation_delivery(uuid),
  private.team_invitation_list(public.profiles),private.issue_team_invitation(public.profiles,jsonb),
  public.manage_team_invitations(jsonb,bigint,text,uuid,uuid,jsonb),public.finish_team_invitation_mail(uuid,uuid,text,text)
  FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.manage_team_invitations(jsonb,bigint,text,uuid,uuid,jsonb),
  public.finish_team_invitation_mail(uuid,uuid,text,text) TO service_role;

-- Both shipped public pages only need display fields. Keep the name and named
-- argument so outstanding links and older clients continue to use the same lookup.
DROP FUNCTION public.get_invitation_by_token_rpc(text);
CREATE FUNCTION private.team_invitation_display(invite_token text)
RETURNS TABLE(email text,first_name text,last_name text,role text,org_name text,status text,expires_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  SELECT CASE WHEN u.live THEN i.email END, CASE WHEN u.live THEN i.first_name END,
    CASE WHEN u.live THEN i.last_name END, CASE WHEN u.live THEN i.role END, CASE WHEN u.live THEN o.name END,
    CASE WHEN i.status='Pending' AND NOT u.live THEN 'Expired' ELSE i.status END,
    CASE WHEN isfinite(i.expires_at) THEN i.expires_at END
  FROM public.invitations i LEFT JOIN public.organizations o ON o.id=i.organization_id
    CROSS JOIN LATERAL (SELECT coalesce(i.status='Pending' AND i.accepted_at IS NULL AND isfinite(i.expires_at)
      AND i.expires_at>statement_timestamp() AND i.role IN ('Agent','Team Leader','Admin'),false) AS live) u
  WHERE i.token::text=invite_token LIMIT 1;
$$;
CREATE FUNCTION public.get_invitation_by_token_rpc(invite_token text)
RETURNS TABLE(email text,first_name text,last_name text,role text,org_name text,status text,expires_at timestamptz)
LANGUAGE sql SECURITY INVOKER SET search_path='' BEGIN ATOMIC
  SELECT * FROM private.team_invitation_display(invite_token);
END;
REVOKE ALL ON FUNCTION private.team_invitation_display(text),public.get_invitation_by_token_rpc(text) FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;
GRANT EXECUTE ON FUNCTION private.team_invitation_display(text),public.get_invitation_by_token_rpc(text) TO anon,authenticated,service_role;

REVOKE ALL PRIVILEGES ON TABLE public.invitations FROM PUBLIC,anon,authenticated;
-- Remove older explicit column grants, independently of the table ACL.
DO $acl$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(attname),', ' ORDER BY attnum) INTO cols FROM pg_attribute
    WHERE attrelid='public.invitations'::regclass AND attnum>0 AND NOT attisdropped;
  EXECUTE format('REVOKE ALL PRIVILEGES (%s) ON public.invitations FROM PUBLIC, anon, authenticated',cols);
  IF EXISTS(SELECT FROM pg_attribute a CROSS JOIN (VALUES('anon'::name),('authenticated'::name)) r(n)
      WHERE a.attrelid='public.invitations'::regclass AND a.attnum>0 AND NOT a.attisdropped AND
        (has_column_privilege(r.n,a.attrelid,a.attnum,'SELECT,INSERT,UPDATE,REFERENCES')
         OR has_table_privilege(r.n,a.attrelid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN'))) THEN
    RAISE EXCEPTION 'Unexpected inherited invitation privilege';
  END IF;
END $acl$;
NOTIFY pgrst,'reload schema';
COMMIT;
