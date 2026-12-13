BEGIN;

-- Verified platform owner. A database constraint also covers administrative profile updates.
ALTER TABLE public.profiles ADD CONSTRAINT profiles_sole_super_admin CHECK (
  id = 'ecf2bb91-0350-4542-85ec-14d914311e99'::uuid OR
  (is_super_admin IS NOT TRUE AND lower(btrim(role)) IS DISTINCT FROM 'super admin')
);

-- No cascading references: reconciliation survives ordinary invitation or agency cleanup.
-- A checked, missing request becomes a tombstone so a delayed original cannot commit later.
CREATE TABLE private.first_agency_requests (
  request_id uuid PRIMARY KEY,
  actor_id uuid NOT NULL,
  payload_hash bytea,
  organization_id uuid UNIQUE,
  invitation_id uuid UNIQUE,
  invitation_hash bytea,
  delivery text NOT NULL DEFAULT 'unsent' CHECK (delivery IN ('unsent','sending','accepted','declined','unknown')),
  attempt integer NOT NULL DEFAULT 0 CHECK (attempt BETWEEN 0 AND 3),
  lease uuid,
  started_at timestamptz,
  CHECK ((organization_id IS NULL) = (payload_hash IS NULL) AND
         (organization_id IS NULL) = (invitation_id IS NULL) AND
         (organization_id IS NULL) = (invitation_hash IS NULL)),
  CHECK ((delivery = 'sending') = (lease IS NOT NULL))
);
ALTER TABLE private.first_agency_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY first_agency_receipts_no_direct_access ON private.first_agency_requests
  AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);
REVOKE ALL ON private.first_agency_requests FROM PUBLIC, anon, authenticated, service_role, supabase_auth_admin;

CREATE FUNCTION private.require_first_agency_operator(p_actor uuid, p_session uuid, p_revision bigint, p_home uuid, p_exp bigint)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  -- Session deletion, View As, profile downgrade, account ban and agreement changes
  -- cannot pass the checks and then commit ahead of this operation.
  PERFORM 1 FROM auth.sessions s JOIN auth.users u ON u.id=s.user_id
    JOIN public.profiles p ON p.id=u.id JOIN public.organizations o ON o.id=p.organization_id
    JOIN private.automation_sessions a ON a.session_id=s.id AND a.actor_id=p.id
    JOIN private.automation_session_cutover c ON c.singleton AND s.created_at>c.visibility_cutover_at
    JOIN private.communications_agreement_acceptances g ON g.actor_id=p.id AND g.organization_id=o.id
    JOIN private.current_communications_agreement() t ON t.version=g.version
    WHERE p.id=p_actor AND s.id=p_session AND p.is_super_admin IS TRUE AND p.status='Active'
      AND o.id=p_home AND o.status='active' AND a.revision=p_revision AND a.target_id IS NULL
      AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
      AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
      AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
    FOR SHARE OF s,u,p,o,a,c,g;
  IF NOT FOUND OR p_exp IS NULL OR to_timestamp(p_exp)<=clock_timestamp() OR NOT EXISTS (
    SELECT FROM auth.sessions s WHERE s.id=p_session AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
  ) THEN RAISE EXCEPTION 'Access unavailable' USING ERRCODE='42501'; END IF;
END $$;

CREATE FUNCTION private.first_agency_context(p_revision bigint) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE claims jsonb := auth.jwt(); home uuid := nullif(claims->'app_metadata'->>'organization_id','')::uuid;
BEGIN
  IF claims->'is_super_admin' IS DISTINCT FROM 'true'::jsonb OR
     (claims->>'org_id' IS NOT NULL AND (claims->>'org_id')::uuid IS DISTINCT FROM home) THEN
    RAISE EXCEPTION 'Access unavailable' USING ERRCODE='42501';
  END IF;
  PERFORM private.require_first_agency_operator(auth.uid(),(claims->>'session_id')::uuid,p_revision,home,(claims->>'exp')::bigint);
END $$;

CREATE FUNCTION private.first_agency_summary(r private.first_agency_requests, p_new boolean) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE WHEN r.organization_id IS NULL THEN jsonb_build_object('state','closed')
    ELSE jsonb_build_object('state','committed','created',p_new,'organization_id',r.organization_id,
      'invitation_id',r.invitation_id,'delivery',r.delivery,'attempt',r.attempt,
      'invitation_status',coalesce((SELECT CASE
        WHEN i.status='Accepted' THEN 'accepted'
        WHEN i.status='Pending' AND i.expires_at>statement_timestamp() THEN 'pending'
        ELSE 'unavailable' END FROM public.invitations i WHERE i.id=r.invitation_id
          AND i.organization_id=r.organization_id),'unavailable')) END
$$;

-- Serialize writes sharing the first recipient with existing invitation writers.
CREATE FUNCTION private.guard_first_agency_invitation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF TG_OP='INSERT' OR NEW.role IS DISTINCT FROM OLD.role OR
     (NEW.status='Pending' AND OLD.status IS DISTINCT FROM 'Pending') THEN
    IF NEW.role NOT IN ('Agent','Team Leader','Admin') THEN
      RAISE EXCEPTION 'Unsupported invitation role' USING ERRCODE='23514';
    END IF;
  END IF;
  IF TG_OP='UPDATE' AND EXISTS (SELECT FROM private.first_agency_requests WHERE invitation_id=OLD.id) THEN
    IF (to_jsonb(NEW)-'status'-'accepted_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'accepted_at') OR
       (NEW.status='Pending' AND OLD.status<>'Pending') THEN
      RAISE EXCEPTION 'First Admin invitation details are fixed' USING ERRCODE='23514';
    END IF;
  END IF;
  IF NEW.status='Pending' AND (TG_OP='INSERT' OR
      (NEW.email,NEW.status,NEW.expires_at) IS DISTINCT FROM (OLD.email,OLD.status,OLD.expires_at)) THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('agency-email:'||lower(btrim(NEW.email)),0));
    IF EXISTS (SELECT FROM private.first_agency_requests r JOIN public.invitations i ON i.id=r.invitation_id
      WHERE i.status='Pending' AND i.expires_at>clock_timestamp() AND lower(btrim(i.email))=lower(btrim(NEW.email))
      AND i.id<>NEW.id) OR (TG_OP='INSERT' AND EXISTS
      (SELECT FROM private.first_agency_requests WHERE invitation_id=NEW.id)) THEN
      RAISE EXCEPTION 'Invitation unavailable' USING ERRCODE='23505';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_first_agency_invitation BEFORE INSERT OR UPDATE ON public.invitations
FOR EACH ROW EXECUTE FUNCTION private.guard_first_agency_invitation();

CREATE FUNCTION private.provision_first_agency_admin(p_request_id uuid,p_revision bigint,p_name text,
  p_slug text,p_first_name text,p_last_name text,p_email text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  agency text := btrim(p_name); v_slug text := coalesce(nullif(lower(btrim(p_slug)),''),
    btrim(regexp_replace(lower(btrim(p_name)),'[^a-z0-9]+','-','g'),'-'));
  first_name text := btrim(p_first_name); last_name text := btrim(coalesce(p_last_name,''));
  v_email text := lower(btrim(p_email)); actor uuid := auth.uid(); fingerprint bytea;
  org uuid; inv public.invitations; r private.first_agency_requests;
BEGIN
  PERFORM private.first_agency_context(p_revision);
  IF p_request_id IS NULL OR agency IS NULL OR length(agency) NOT BETWEEN 1 AND 120 OR
     v_slug IS NULL OR length(v_slug) NOT BETWEEN 1 AND 80 OR v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR
     v_slug IN ('admin','api','auth','www','super-admin','login','signup','control-center','accept-invite') OR
     first_name IS NULL OR length(first_name) NOT BETWEEN 1 AND 80 OR length(last_name)>80 OR
     concat(agency,first_name,last_name) ~ '[[:cntrl:]]' OR v_email IS NULL OR length(v_email)>254 OR
     v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' OR v_email ~ '[[:cntrl:]]' THEN
    RAISE EXCEPTION 'Check agency and Admin details' USING ERRCODE='22023';
  END IF;
  fingerprint := sha256(convert_to(jsonb_build_array(agency,v_slug,first_name,last_name,v_email)::text,'UTF8'));
  PERFORM pg_advisory_xact_lock(hashtextextended('agency-request:'||p_request_id::text,0));
  PERFORM private.first_agency_context(p_revision);
  SELECT * INTO r FROM private.first_agency_requests WHERE request_id=p_request_id;
  IF FOUND THEN
    IF r.actor_id<>actor OR fingerprint IS DISTINCT FROM r.payload_hash THEN
      RAISE EXCEPTION 'Request unavailable' USING ERRCODE='22023';
    END IF;
    RETURN private.first_agency_summary(r,false);
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('agency-slug:'||v_slug,0));
  PERFORM pg_advisory_xact_lock(hashtextextended('agency-email:'||v_email,0));
  IF EXISTS (SELECT FROM public.organizations o WHERE lower(o.slug)=v_slug) OR
     EXISTS (SELECT FROM auth.users u WHERE u.deleted_at IS NULL
       AND (lower(btrim(u.email))=v_email OR lower(btrim(u.email_change))=v_email)) OR
     EXISTS (SELECT FROM auth.identities a JOIN auth.users u ON u.id=a.user_id
       WHERE u.deleted_at IS NULL AND lower(btrim(a.identity_data->>'email'))=v_email) OR
     EXISTS (SELECT FROM public.profiles p WHERE lower(btrim(p.email))=v_email) OR
     EXISTS (SELECT FROM public.invitations i WHERE lower(btrim(i.email))=v_email
       AND i.status='Pending' AND i.expires_at>clock_timestamp()) THEN
    RAISE EXCEPTION 'Agency or invitation unavailable' USING ERRCODE='23505';
  END IF;
  org := public.provision_organization(agency,v_slug,NULL);
  -- Some original seed triggers report a warning and return. A wizard save must be atomic.
  IF (SELECT count(*) FROM public.dispositions WHERE organization_id=org)<>6 OR
     (SELECT count(*) FROM public.pipeline_stages WHERE organization_id=org)<>11 OR
     (SELECT count(*) FROM public.appointment_types WHERE organization_id=org)<>6 OR
     (SELECT count(*) FROM public.lead_sources WHERE organization_id=org)<>8 OR
     NOT EXISTS (SELECT FROM private.standard_lead_field_provisioning
                 WHERE organization_id=org AND status='complete') OR EXISTS (
       SELECT FROM private.standard_lead_field_catalog() c WHERE private.standard_lead_field_state(org,c.name)<>'agency'
     ) THEN
    RAISE EXCEPTION 'Agency defaults unavailable' USING ERRCODE='P0001';
  END IF;
  INSERT INTO public.company_settings(organization_id,company_name,timezone,time_format,company_phone,website_url)
    VALUES (org,agency,'America/Chicago','12','','');
  IF NOT FOUND THEN RAISE EXCEPTION 'Agency branding unavailable' USING ERRCODE='P0001'; END IF;
  INSERT INTO public.invitations(organization_id,first_name,last_name,email,role,invited_by,
    status,team_id,upline_id,licensed_states,commission_level)
    VALUES (org,first_name,last_name,v_email,'Admin',actor,'Pending',NULL,NULL,'[]','0%') RETURNING * INTO STRICT inv;
  IF NOT isfinite(inv.expires_at) OR inv.expires_at<=clock_timestamp() THEN
    RAISE EXCEPTION 'Invitation unavailable' USING ERRCODE='P0001';
  END IF;
  INSERT INTO private.first_agency_requests(request_id,actor_id,payload_hash,organization_id,invitation_id,invitation_hash)
    VALUES(p_request_id,actor,fingerprint,org,inv.id,private.invitation_signup_fingerprint(inv)) RETURNING * INTO STRICT r;
  PERFORM private.first_agency_context(p_revision);
  RETURN private.first_agency_summary(r,true);
END $$;

CREATE FUNCTION private.resolve_first_agency_admin(p_request_id uuid,p_revision bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r private.first_agency_requests;
BEGIN
  PERFORM private.first_agency_context(p_revision);
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('agency-request:'||p_request_id::text,0));
  PERFORM private.first_agency_context(p_revision);
  INSERT INTO private.first_agency_requests(request_id,actor_id) VALUES (p_request_id,auth.uid()) ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT r FROM private.first_agency_requests WHERE request_id=p_request_id AND actor_id=auth.uid();
  RETURN private.first_agency_summary(r,false);
END $$;

-- Bind the two public invoker wrappers to vetted private entrypoints at definition time.
-- Only these sanitized operations need EXECUTE. No private schema or table grant is added.
CREATE FUNCTION public.provision_first_agency_admin(p_request_id uuid,p_revision bigint,p_name text,
  p_slug text,p_first_name text,p_last_name text,p_email text) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' RETURN private.provision_first_agency_admin(
  p_request_id,p_revision,p_name,p_slug,p_first_name,p_last_name,p_email);

CREATE FUNCTION public.resolve_first_agency_admin(p_request_id uuid,p_revision bigint) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' RETURN private.resolve_first_agency_admin(p_request_id,p_revision);

-- Only the authenticated Edge sender can take the private lease. Session and tenant
-- context originate in the bearer token verified with Auth by that sender.
CREATE FUNCTION public.claim_first_agency_mail(p_invitation uuid,p_actor uuid,p_session uuid,p_revision bigint,
  p_home uuid,p_exp bigint,p_request uuid,p_expected_attempt integer,p_retry boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r private.first_agency_requests; i public.invitations;
BEGIN
  SELECT * INTO r FROM private.first_agency_requests WHERE invitation_id=p_invitation FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('mode','ordinary'); END IF;
  PERFORM private.require_first_agency_operator(p_actor,p_session,p_revision,p_home,p_exp);
  IF r.actor_id IS DISTINCT FROM p_actor OR r.request_id IS DISTINCT FROM p_request OR
     NOT has_function_privilege('authenticated','public.provision_first_agency_admin(uuid,bigint,text,text,text,text,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Access unavailable' USING ERRCODE='42501';
  END IF;
  SELECT * INTO i FROM public.invitations WHERE id=p_invitation FOR SHARE;
  IF NOT FOUND OR i.status<>'Pending' OR i.accepted_at IS NOT NULL OR i.expires_at<=clock_timestamp() OR
     private.invitation_signup_fingerprint(i) IS DISTINCT FROM r.invitation_hash THEN
    RAISE EXCEPTION 'Invitation unavailable' USING ERRCODE='22023';
  END IF;
  IF p_expected_attempt IS DISTINCT FROM r.attempt OR r.attempt>=3 OR
     NOT ((r.delivery='unsent' AND p_retry IS FALSE) OR
          (r.delivery='declined' AND p_retry IS TRUE AND r.started_at<=clock_timestamp()-interval '1 minute')) THEN
    RETURN jsonb_build_object('mode','held','delivery',r.delivery);
  END IF;
  PERFORM private.require_first_agency_operator(p_actor,p_session,p_revision,p_home,p_exp);
  UPDATE private.first_agency_requests SET delivery='sending',attempt=attempt+1,lease=gen_random_uuid(),
    started_at=clock_timestamp() WHERE request_id=r.request_id RETURNING * INTO r;
  RETURN jsonb_build_object('mode','claimed','lease',r.lease);
END $$;

CREATE FUNCTION public.finish_first_agency_mail(p_invitation uuid,p_lease uuid,p_delivery text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF p_delivery IS NULL OR p_delivery NOT IN ('accepted','declined','unknown') THEN RETURN false; END IF;
  UPDATE private.first_agency_requests SET delivery=p_delivery,lease=NULL
    WHERE invitation_id=p_invitation AND lease=p_lease AND delivery='sending';
  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION private.require_first_agency_operator(uuid,uuid,bigint,uuid,bigint),
  private.first_agency_context(bigint),private.first_agency_summary(private.first_agency_requests,boolean),
  private.guard_first_agency_invitation(),private.provision_first_agency_admin(uuid,bigint,text,text,text,text,text),
  private.resolve_first_agency_admin(uuid,bigint),public.provision_first_agency_admin(uuid,bigint,text,text,text,text,text),
  public.resolve_first_agency_admin(uuid,bigint),public.claim_first_agency_mail(uuid,uuid,uuid,bigint,uuid,bigint,uuid,integer,boolean),
  public.finish_first_agency_mail(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.provision_first_agency_admin(uuid,bigint,text,text,text,text,text),
  public.resolve_first_agency_admin(uuid,bigint),private.provision_first_agency_admin(uuid,bigint,text,text,text,text,text),
  private.resolve_first_agency_admin(uuid,bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_first_agency_mail(uuid,uuid,uuid,bigint,uuid,bigint,uuid,integer,boolean),
  public.finish_first_agency_mail(uuid,uuid,text) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
