-- Task 09. Apply atomically with the matching sender after a separate release review.
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_proc WHERE pronamespace IN ('public'::regnamespace,'private'::regnamespace)
   AND proname IN ('manual_sms_resolve','manual_sms_prepare','manual_sms_begin','manual_sms_cancel','manual_sms_finish','manual_sms_operation','manual_sms_allowed'))
 OR EXISTS (SELECT FROM public.sms_dispatches WHERE purpose='manual' GROUP BY organization_id,lower(request_key) HAVING count(*)>1)
 OR EXISTS (SELECT FROM public.sms_dispatches WHERE purpose='manual' AND state IN ('prepared','attempting','uncertain'))
 THEN RAISE EXCEPTION 'Manual SMS cutover needs review'; END IF;
END $$;
-- Preserve historical managed keys, including mixed-case request UUIDs.
CREATE UNIQUE INDEX manual_sms_canonical_key ON public.sms_dispatches(organization_id,lower(request_key))
 WHERE purpose='manual';
CREATE TABLE private.manual_sms_requests (
 organization_id uuid NOT NULL, actor_id uuid NOT NULL, request_uuid uuid NOT NULL,
 digest_version smallint NOT NULL DEFAULT 1 CHECK (digest_version=1), intent bytea NOT NULL,
 contact_id uuid NOT NULL, contact_type text NOT NULL CHECK (contact_type IN ('lead','client','recruit')),
 route text NOT NULL CHECK (route IN ('managed','direct')), sender text NOT NULL,
 number_id uuid NOT NULL, phone_sid text, account_sid text NOT NULL, service_sid text, sticky boolean NOT NULL,
 verifier bytea NOT NULL, dispatch_key text,
 -- Transaction-scoped capabilities consumed only by the dispatch trigger.
 permit_xid xid8, permit text,
 direct_state text CHECK (direct_state IN ('attempting','accepted','failed','uncertain')),
 provider_sid text, provider_status text, message_id uuid, error_code text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(organization_id,actor_id,request_uuid),
 UNIQUE(organization_id,dispatch_key),
 CHECK ((route='managed')=(dispatch_key IS NOT NULL) AND (route='direct')=(direct_state IS NOT NULL)),
 CHECK (dispatch_key IS NULL OR dispatch_key='manual:'||actor_id::text||':'||request_uuid::text)
);
ALTER TABLE private.manual_sms_requests OWNER TO postgres;
ALTER TABLE private.manual_sms_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.manual_sms_requests FROM PUBLIC,anon,authenticated,service_role;
REVOKE EXECUTE ON FUNCTION public.authorize_manual_sms_destination(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE TRUNCATE ON public.sms_dispatches FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.manual_sms_dispatch_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE op text;
BEGIN
 IF TG_OP <> 'INSERT' AND (OLD.purpose='manual' OR lower(OLD.request_key) LIKE 'manual:%') THEN
   IF TG_OP='DELETE' OR (NEW.organization_id,NEW.request_key,NEW.purpose,NEW.actor_id,NEW.contact_id,NEW.contact_type,
     NEW.body,NEW.phone_e164,NEW.from_number,NEW.payload_hash) IS DISTINCT FROM
     (OLD.organization_id,OLD.request_key,OLD.purpose,OLD.actor_id,OLD.contact_id,OLD.contact_type,
     OLD.body,OLD.phone_e164,OLD.from_number,OLD.payload_hash)
   THEN RAISE EXCEPTION 'immutable manual dispatch'; END IF;
 ELSIF TG_OP='DELETE' THEN RETURN OLD;
 ELSIF NEW.purpose<>'manual' AND lower(NEW.request_key) NOT LIKE 'manual:%' THEN RETURN NEW;
 ELSIF TG_OP='UPDATE' THEN RAISE EXCEPTION 'invalid manual conversion';
 END IF;
 IF TG_OP='INSERT' AND NEW.state='prepared' AND NEW.purpose='manual' THEN op:='prepare';
 ELSIF OLD.state='prepared' AND NEW.state='prepared' THEN op:='bind';
 ELSIF OLD.state='prepared' AND NEW.state='attempting' THEN op:='begin';
 ELSIF OLD.state='prepared' AND NEW.state='failed' THEN op:='cancel';
 ELSIF OLD.state='attempting' AND NEW.state IN ('accepted','failed','uncertain') THEN op:='finish';
 END IF;
 UPDATE private.manual_sms_requests
 SET permit=CASE WHEN op='prepare' AND sticky THEN 'bind' END,updated_at=clock_timestamp()
 WHERE organization_id=NEW.organization_id AND dispatch_key=NEW.request_key AND actor_id=NEW.actor_id
 AND contact_id=NEW.contact_id AND contact_type=NEW.contact_type AND sender=NEW.from_number
 AND permit_xid=pg_current_xact_id() AND permit=op;
 IF NOT FOUND THEN RAISE EXCEPTION 'manual dispatch requires a checked transition' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
ALTER FUNCTION private.manual_sms_dispatch_guard() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.manual_sms_dispatch_guard() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER manual_sms_dispatch_permission BEFORE INSERT OR UPDATE OR DELETE ON public.sms_dispatches
 FOR EACH ROW EXECUTE FUNCTION private.manual_sms_dispatch_guard();
-- The actual caller checks public.manual_sms_contact_access first. This second
-- check runs under the same inherited authenticated policies, not postgres RLS.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_roles r
    WHERE rolname='agentflow_affinity_scope' AND NOT rolcanlogin AND NOT rolsuper
      AND NOT rolbypassrls AND rolinherit AND pg_has_role(r.oid,'authenticated','USAGE')
      AND has_schema_privilege(r.oid,'private','USAGE')
      AND NOT has_schema_privilege(r.oid,'private','CREATE')
      AND NOT EXISTS (SELECT FROM pg_catalog.pg_auth_members m WHERE m.member=r.oid
                      AND m.roleid <> 'authenticated'::regrole)
  ) OR EXISTS (
    SELECT FROM pg_catalog.pg_class c
    WHERE c.oid IN ('public.profiles'::regclass,'public.leads'::regclass,
                    'public.clients'::regclass,'public.recruits'::regclass)
      AND (NOT c.relrowsecurity OR pg_has_role('agentflow_affinity_scope',c.relowner,'USAGE')
           OR NOT has_table_privilege('agentflow_affinity_scope',c.oid,'SELECT'))
  ) OR NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc WHERE oid='private.sms_preview_visible(uuid,uuid,text)'::regprocedure
      AND NOT prosecdef AND md5(prosrc)='1c83010d22fdb873d066e7b3d136f932'
  ) THEN RAISE EXCEPTION 'Unexpected manual SMS visibility role or predicate'; END IF;
END $$;

-- Non-superuser installers cannot set custom JWT parameters in CREATE FUNCTION.
-- Restore the caller's settings before returning. An error propagates and rolls
-- back all local settings with the failed statement or enclosing subtransaction.
CREATE FUNCTION private.manual_sms_rls(o uuid, c uuid, t text, claims jsonb)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
SET row_security=on AS $$
DECLARE
  prior_claims text:=current_setting('request.jwt.claims',true);
  prior_sub text:=current_setting('request.jwt.claim.sub',true);
  prior_role text:=current_setting('request.jwt.claim.role',true);
  allowed boolean;
BEGIN
  PERFORM set_config('request.jwt.claims',claims::text,true),
          set_config('request.jwt.claim.sub',claims->>'sub',true),
          set_config('request.jwt.claim.role','authenticated',true);
  allowed:=auth.uid()::text=claims->>'sub' AND auth.jwt()->>'role'='authenticated'
    AND private.sms_preview_visible(o,c,t);
  PERFORM set_config('request.jwt.claims',coalesce(prior_claims,''),true),
          set_config('request.jwt.claim.sub',coalesce(prior_sub,''),true),
          set_config('request.jwt.claim.role',coalesce(prior_role,''),true);
  RETURN allowed;
END $$;
GRANT CREATE ON SCHEMA private TO agentflow_affinity_scope;
ALTER FUNCTION private.manual_sms_rls(uuid,uuid,text,jsonb) OWNER TO agentflow_affinity_scope;
REVOKE CREATE ON SCHEMA private FROM agentflow_affinity_scope;
REVOKE ALL ON FUNCTION private.manual_sms_rls(uuid,uuid,text,jsonb)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.manual_sms_rls(uuid,uuid,text,jsonb) TO postgres;

-- Match absent rows as well as existing rows. Readers take shared transaction
-- locks. Writers publish new keys only after taking their matching exclusive
-- lock. Existing rows used in a decision are additionally locked FOR SHARE.
-- No lock on a whole table or unrelated tenant. Registration of a purchased
-- phone is cross-agency by design (phone_number_setup_managed).
CREATE FUNCTION private.manual_sms_publish_key()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE k bigint; old_key bigint; new_key bigint;
BEGIN
  IF TG_TABLE_NAME='clients' THEN
    IF TG_OP='UPDATE' THEN
      IF (NEW.organization_id,NEW.lead_id) IS NOT DISTINCT FROM
         (OLD.organization_id,OLD.lead_id) THEN RETURN NEW; END IF;
      old_key:=hashtextextended(OLD.organization_id::text||':'||OLD.lead_id::text,62001);
    END IF;
    new_key:=hashtextextended(NEW.organization_id::text||':'||NEW.lead_id::text,62001);
  ELSIF TG_TABLE_NAME='phone_number_setup_jobs' THEN
    IF NEW.kind='sms' THEN new_key:=hashtextextended(NEW.phone_number,62002); END IF;
  ELSIF TG_TABLE_NAME='phone_numbers' THEN
    new_key:=hashtextextended(NEW.organization_id::text||':'||private.phone_digits_e164ish(NEW.phone_number),62003);
  ELSIF TG_TABLE_NAME='sms_suppressions' THEN
    new_key:=private.dnc_phone_lock_key(NEW.organization_id,NEW.phone_e164);
  ELSE
    new_key:=hashtextextended(NEW.organization_id::text,62004);
  END IF;
  FOR k IN SELECT DISTINCT x FROM unnest(ARRAY[old_key,new_key]) x WHERE x IS NOT NULL ORDER BY x LOOP
    PERFORM pg_advisory_xact_lock(k);
  END LOOP;
  RETURN NEW;
END $$;
ALTER FUNCTION private.manual_sms_publish_key() OWNER TO postgres;
REVOKE ALL ON FUNCTION private.manual_sms_publish_key() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER manual_sms_lead_link AFTER INSERT OR UPDATE OF organization_id,lead_id
  ON public.clients FOR EACH ROW EXECUTE FUNCTION private.manual_sms_publish_key();
CREATE TRIGGER manual_sms_purchase_key AFTER INSERT OR UPDATE OF kind,phone_number
  ON private.phone_number_setup_jobs FOR EACH ROW EXECUTE FUNCTION private.manual_sms_publish_key();
CREATE TRIGGER manual_sms_number_key AFTER INSERT OR UPDATE OF organization_id,phone_number
  ON public.phone_numbers FOR EACH ROW EXECUTE FUNCTION private.manual_sms_publish_key();
CREATE TRIGGER manual_sms_suppression_key AFTER INSERT
  ON public.sms_suppressions FOR EACH ROW EXECUTE FUNCTION private.manual_sms_publish_key();
CREATE TRIGGER manual_sms_settings_key AFTER INSERT OR UPDATE OF organization_id
  ON private.contact_number_settings FOR EACH ROW EXECUTE FUNCTION private.manual_sms_publish_key();
CREATE TRIGGER manual_sms_enforcement_key AFTER INSERT OR UPDATE OF organization_id
  ON private.contact_number_enforcement FOR EACH ROW EXECUTE FUNCTION private.manual_sms_publish_key();
CREATE TRIGGER manual_sms_policy_key AFTER INSERT OR UPDATE OF organization_id
  ON public.sms_agency_policies FOR EACH ROW EXECUTE FUNCTION private.manual_sms_publish_key();
CREATE TRIGGER manual_sms_account_key AFTER INSERT OR UPDATE OF organization_id
  ON public.a2p_accounts FOR EACH ROW EXECUTE FUNCTION private.manual_sms_publish_key();
CREATE TRIGGER manual_sms_role_key AFTER INSERT OR UPDATE OF organization_id,role
  ON public.role_permissions FOR EACH ROW EXECUTE FUNCTION private.manual_sms_publish_key();

CREATE FUNCTION private.manual_sms_allowed(p jsonb, sending boolean)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
SET lock_timeout='2s' AS $$
DECLARE
  org_id uuid:=(p->>'org')::uuid; actor uuid:=(p->>'actor')::uuid;
  contact uuid:=(p->>'contact')::uuid; kind text:=p->>'type';
  dest text:=p->>'to'; sender text:=p->>'from'; owner_id uuid; current_phone text;
  claims jsonb:=p->'claims'; session_claims jsonb;
  managed boolean:=p->>'route'='managed'; sticky boolean:=(p->>'sticky')::boolean;
  first_use boolean:=coalesce((p->>'first')::boolean,false);
  sms_mode text; selected public.phone_numbers; acct public.a2p_accounts;
  agency public.organizations; policy public.sms_agency_policies; reg public.a2p_registrations;
  mapping public.a2p_numbers; receipt jsonb;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' OR sending IS NULL
    OR org_id IS NULL OR actor IS NULL OR contact IS NULL OR dest IS NULL
    OR dest !~ '^\+[1-9][0-9]{6,14}$'
    OR claims->>'role' IS DISTINCT FROM 'authenticated'
    OR claims->>'sub' IS DISTINCT FROM actor::text
    OR claims#>>'{app_metadata,organization_id}' IS DISTINCT FROM org_id::text
    OR jsonb_typeof(claims->'exp') IS DISTINCT FROM 'number'
    OR (claims ? 'is_super_admin' AND jsonb_typeof(claims->'is_super_admin') <> 'boolean')
  THEN RETURN false; END IF;
  session_claims:=jsonb_build_object('sub',actor,'role','authenticated','exp',claims->'exp',
    'app_metadata',jsonb_build_object('organization_id',org_id,'role',claims#>>'{app_metadata,role}'),
    'is_super_admin',coalesce(claims->'is_super_admin','false'::jsonb));

  -- The caller holds the normalized operation key. Lock the actual parent
  -- first, then exclude concurrent conversion links, and then lock principals.
  CASE kind
    WHEN 'lead' THEN
      SELECT l.user_id,l.phone INTO owner_id,current_phone FROM public.leads l
        WHERE l.organization_id=org_id AND l.id=contact FOR SHARE;
      IF NOT FOUND THEN RETURN false; END IF;
      PERFORM pg_advisory_xact_lock_shared(hashtextextended(org_id::text||':'||contact::text,62001));
    WHEN 'client' THEN
      SELECT c.assigned_agent_id,c.phone INTO owner_id,current_phone FROM public.clients c
        WHERE c.organization_id=org_id AND c.id=contact FOR SHARE;
      IF NOT FOUND THEN RETURN false; END IF;
    WHEN 'recruit' THEN
      SELECT r.assigned_agent_id,r.phone INTO owner_id,current_phone FROM public.recruits r
        WHERE r.organization_id=org_id AND r.id=contact FOR SHARE;
      IF NOT FOUND THEN RETURN false; END IF;
    ELSE RETURN false;
  END CASE;
  PERFORM 1 FROM public.profiles a WHERE a.id IN (actor,owner_id) AND a.organization_id=org_id ORDER BY a.id FOR SHARE;
  PERFORM pg_advisory_xact_lock_shared(hashtextextended(org_id::text,62004));
  PERFORM 1 FROM public.role_permissions r WHERE r.organization_id=org_id ORDER BY r.id FOR SHARE;
  IF sending THEN
    IF p->>'route' IS NULL OR p->>'route' NOT IN ('direct','managed') OR sticky IS NULL
       OR sender IS NULL OR sender !~ '^\+[1-9][0-9]{6,14}$'
       OR sender ~ '^\+1(800|833|844|855|866|877|888)[0-9]{7}$'
       OR coalesce(p->>'account','') !~ '^AC[0-9a-fA-F]{32}$' THEN RETURN false; END IF;
    PERFORM 1 FROM private.communications_agreement_acceptances a
      WHERE a.organization_id=org_id AND a.actor_id=actor ORDER BY a.version FOR SHARE;
    IF NOT FOUND THEN RETURN false; END IF;
    -- Same endpoint mutex as DNC, STOP, staff opt-outs and first-use writers.
    PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(org_id,dest));
    PERFORM pg_advisory_xact_lock_shared(hashtextextended(sender,62002));
    PERFORM pg_advisory_xact_lock_shared(hashtextextended(org_id::text||':'||private.phone_digits_e164ish(sender),62003));
    SELECT o.* INTO agency FROM public.organizations o WHERE o.id=org_id FOR SHARE;
    IF NOT FOUND THEN RETURN false; END IF;
    PERFORM 1 FROM private.contact_number_settings s WHERE s.organization_id=org_id FOR SHARE;
    PERFORM 1 FROM private.contact_number_enforcement e WHERE e.organization_id=org_id FOR SHARE;
    SELECT s.* INTO policy FROM public.sms_agency_policies s WHERE s.organization_id=org_id FOR SHARE;
    SELECT a.* INTO acct FROM public.a2p_accounts a WHERE a.organization_id=org_id FOR SHARE;
    PERFORM 1 FROM private.phone_number_setup_jobs j JOIN private.phone_number_purchase_operations b ON b.id=j.purchase_id
      WHERE j.kind='sms' AND j.phone_number=sender ORDER BY j.purchase_id FOR SHARE OF j,b;
    BEGIN
      SELECT n.* INTO STRICT selected FROM public.phone_numbers n WHERE n.organization_id=org_id
        AND private.phone_digits_e164ish(n.phone_number)=private.phone_digits_e164ish(sender) FOR SHARE;
    EXCEPTION WHEN no_data_found OR too_many_rows THEN RETURN false; END;
    IF acct.sms_enforced IS TRUE THEN
      SELECT r.* INTO reg FROM public.a2p_registrations r WHERE r.organization_id=org_id FOR SHARE;
      IF NOT FOUND THEN RETURN false; END IF;
      SELECT m.* INTO mapping FROM public.a2p_numbers m
        WHERE m.organization_id=org_id AND m.phone_number_id=selected.id AND m.phone_sid=selected.twilio_sid FOR SHARE;
      IF NOT FOUND THEN RETURN false; END IF;
    ELSE
      PERFORM 1 FROM public.phone_settings s WHERE s.organization_id=org_id AND btrim(s.account_sid)=p->>'account'
        AND nullif(btrim(s.auth_token),'') IS NOT NULL FOR SHARE;
      IF NOT FOUND THEN RETURN false; END IF;
    END IF;
  END IF;

  -- Volatile statements obtain fresh snapshots after any waits. RLS is
  -- evaluated once the parent, authority and endpoint dependencies are stable.
  IF extract(epoch FROM clock_timestamp()) >= (claims->>'exp')::numeric
    OR (kind='lead' AND EXISTS (SELECT FROM public.clients c WHERE c.organization_id=org_id AND c.lead_id=contact))
    OR private.manual_sms_rls(org_id,contact,kind,session_claims) IS NOT TRUE
    OR regexp_replace(current_phone,'[[:space:]().-]','','g') !~ '^\+?[1-9][0-9]{6,14}$'
    OR '+'||private.phone_digits_e164ish(regexp_replace(current_phone,'[[:space:]().-]','','g')) IS DISTINCT FROM dest
  THEN RETURN false; END IF;
  IF NOT sending THEN RETURN true; END IF;
  IF public.authorize_manual_sms_destination(org_id,actor,dest) IS NOT TRUE THEN RETURN false; END IF;
  sms_mode:=private.affinity_mode(org_id,'sms');
  receipt:=public.phone_number_setup_managed(org_id,sender);
  IF sticky IS DISTINCT FROM (sms_mode IN ('enforced','guard_only'))
    OR (p->>'mode' IS NOT NULL AND p->>'mode' IS DISTINCT FROM sms_mode)
    OR managed IS DISTINCT FROM coalesce(policy.enforced,false)
    OR (managed AND (policy.send_enabled IS NOT TRUE OR (selected.id=ANY(policy.selected_phone_ids)) IS NOT TRUE))
    OR (NOT managed AND (sticky OR first_use OR receipt->>'managed' IS DISTINCT FROM 'false'))
    OR (first_use AND (sms_mode<>'enforced' OR private.affinity_mode(org_id,'voice')='guard_only'
         OR selected.id::text IS DISTINCT FROM p->>'expected' OR p->>'override' IS NOT NULL))
    OR (p->>'expected' IS NOT NULL AND selected.id::text IS DISTINCT FROM p->>'expected')
    OR (p ? 'phone_sid' AND selected.twilio_sid IS DISTINCT FROM p->>'phone_sid')
    OR (p->>'number_id' IS NOT NULL AND selected.id::text IS DISTINCT FROM p->>'number_id')
    OR (p->>'override' IS NOT NULL AND (NOT sticky OR selected.id::text IS DISTINCT FROM p->>'override'))
    OR selected.status NOT IN ('active','Active') OR selected.status IS NULL OR selected.inbounds_only IS NOT FALSE
    OR selected.phone_number IS DISTINCT FROM sender
    OR (selected.assignment_type='agency' OR
       (selected.assignment_type='personal' AND selected.assigned_to=actor AND NOT first_use
        AND (NOT managed OR (sticky AND p->>'override' IS NOT NULL)))) IS NOT TRUE
  THEN RETURN false; END IF;
  IF acct.sms_enforced IS NOT TRUE THEN
    RETURN NOT managed AND p->>'service' IS NULL;
  END IF;
  RETURN (
    acct.enabled AND acct.account_sid=p->>'account'
    AND (acct.account_scope='master' OR (acct.account_scope='subaccount' AND
        agency.twilio_subaccount_sid=acct.account_sid AND agency.twilio_subaccount_status='active'))
    AND reg.account_sid=acct.account_sid AND reg.messaging_service_sid=p->>'service'
    AND reg.messaging_service_sid ~ '^MG[0-9a-fA-F]{32}$'
    AND reg.brand_status='APPROVED' AND reg.identity_status IN ('VERIFIED','VETTED_VERIFIED')
    AND NOT reg.is_test AND reg.campaign_status='VERIFIED' AND reg.sync_error IS NULL
    AND reg.last_synced_at>=clock_timestamp()-interval '24 hours'
    AND mapping.status='registered' AND mapping.messaging_service_sid=reg.messaging_service_sid
    AND (receipt->>'managed'='false' OR (
        receipt->>'owned'='true' AND receipt->>'agency_active'='true'
        AND receipt->>'account_sid'=acct.account_sid AND receipt->>'phone_sid'=selected.twilio_sid
        AND receipt->>'phone_number_id'=selected.id::text AND acct.resources_reconciled_at IS NOT NULL
        AND reg.brand_sid IS NOT NULL AND reg.campaign_sid IS NOT NULL
        AND mapping.pool_member AND mapping.event_at IS NOT NULL
        AND mapping.checked_at>=clock_timestamp()-interval '24 hours'))
  ) IS TRUE;
END $$;
ALTER FUNCTION private.manual_sms_allowed(jsonb,boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.manual_sms_allowed(jsonb,boolean) FROM PUBLIC,anon,authenticated,service_role;
-- The public wrappers never accept a caller-selected SQL operation, role or predicate.
CREATE FUNCTION private.manual_sms_operation(op text,p jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='2s' AS $$
DECLARE
 org uuid:=(p->>'org')::uuid; actor uuid:=(p->>'actor')::uuid; req uuid:=(p->>'request')::uuid;
 parent uuid:=(p->>'contact')::uuid; kind text:=p->>'type'; dest text:=p->>'to'; sender text:=p->>'from';
 expected uuid:=(p->>'expected')::uuid; over_id uuid:=(p->>'override')::uuid;
 first_use boolean:=(p->>'first')::boolean; gen bigint:=(p->>'generation')::bigint;
 bound boolean:=(p->>'sticky')::boolean; route_name text:=p->>'route';
 key_name text:='manual:'||actor::text||':'||req::text;
 r private.manual_sms_requests; d public.sms_dispatches;
 hash_value bytea; proof uuid; managed boolean; ok boolean; output jsonb;
 verdict text:=p->>'state'; sid text:=p->>'sid'; status_text text:=p->>'status'; err text:=p->>'error';
 number_id uuid; phone_sid text; msg uuid; activity uuid; review constant jsonb:='{"result":"review"}'; denied constant jsonb:='{"result":"denied"}';
BEGIN
 IF current_setting('role') IS DISTINCT FROM 'service_role' OR current_setting('transaction_isolation')<>'read committed'
 OR op IS NULL OR op NOT IN ('resolve','prepare','begin','cancel','finish')
 OR org IS NULL OR actor IS NULL OR req IS NULL OR req='00000000-0000-0000-0000-000000000000'
 THEN RAISE EXCEPTION 'manual scope required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(org::text||':'||key_name,932));
 SELECT * INTO r FROM private.manual_sms_requests
 WHERE organization_id=org AND actor_id=actor AND request_uuid=req FOR UPDATE;
 SELECT * INTO d FROM public.sms_dispatches WHERE organization_id=org AND purpose='manual' AND lower(request_key)=key_name;
 -- A legacy row cannot prove the requested preference or absence of a preference.
 -- It consumes the key even if the actor now has access and enforcement was turned off.
 IF r.request_uuid IS NULL AND d.request_key IS NOT NULL THEN RETURN review; END IF;
 IF op='resolve' AND r.request_uuid IS NULL THEN RETURN '{"result":"new"}'; END IF;
 IF parent IS NULL OR kind IS NULL OR kind NOT IN ('lead','client','recruit') OR first_use IS NULL
 OR dest IS NULL OR dest !~ '^\+[1-9][0-9]{6,14}$' OR jsonb_typeof(p->'body') IS DISTINCT FROM 'string'
 OR length(btrim(p->>'body'))=0 OR length(p->>'body')>1600
 OR (first_use AND (expected IS NULL OR gen IS NULL OR gen<0 OR over_id IS NOT NULL))
 OR (NOT first_use AND gen IS NOT NULL)
 OR (p->>'preferred' IS NOT NULL AND p->>'preferred' !~ '^\+[1-9][0-9]{6,14}$')
 THEN RETURN review; END IF;
 -- An ordered, versioned JSON array preserves exact body bytes and null vs explicit preference.
 hash_value:=sha256(convert_to(jsonb_build_array(1,kind,parent,dest,p->>'body',p->>'preferred',expected,over_id,first_use,gen)::text,'UTF8'));
 IF r.request_uuid IS NOT NULL THEN
   IF r.intent IS DISTINCT FROM hash_value OR r.dispatch_key IS DISTINCT FROM d.request_key OR
      (r.route='managed' AND (d.actor_id,d.contact_id,d.contact_type,d.phone_e164,d.body,d.from_number,d.purpose)
       IS DISTINCT FROM (actor,parent,kind,dest,p->>'body',r.sender,'manual'::text)) THEN RETURN review; END IF;
   IF op='resolve' THEN
     IF (r.route='managed' AND p->>'explicit_identity'='false') OR private.manual_sms_allowed(p,false) IS NOT TRUE THEN RETURN review; END IF;
     IF r.route='managed' THEN
       RETURN jsonb_build_object('result',d.state,'message_id',d.message_id,'provider_sid',d.provider_sid,
         'provider_status',d.provider_status,'error_code',d.error_code);
     END IF;
     RETURN jsonb_build_object('result',r.direct_state,'message_id',r.message_id,'provider_sid',r.provider_sid,
        'provider_status',r.provider_status,'error_code',r.error_code);
   END IF;
   IF r.verifier IS DISTINCT FROM sha256(convert_to(p->>'proof','UTF8')) OR
    (r.route,r.sender,r.sticky,r.account_sid,r.service_sid) IS DISTINCT FROM (route_name,sender,bound,p->>'account',p->>'service')
    OR op='prepare' THEN RETURN review; END IF;
   IF r.route='managed' AND d.state IS DISTINCT FROM (CASE WHEN op='finish' THEN 'attempting' ELSE 'prepared' END)
     OR r.route='direct' AND (op<>'finish' OR r.direct_state<>'attempting') THEN RETURN review; END IF;
 ELSE
   IF (op='prepare' AND route_name='managed') IS NOT TRUE AND (op='begin' AND route_name='direct') IS NOT TRUE
     THEN RETURN review; END IF;
 END IF;
 managed:=route_name='managed';
 IF op IN ('prepare','begin') THEN
   IF bound IS NULL OR sender IS NULL OR sender !~ '^\+[1-9][0-9]{6,14}$'
    OR coalesce(p->>'account','') !~ '^AC[0-9A-Fa-f]{32}$'
    OR (p->>'service' IS NOT NULL AND p->>'service' !~ '^MG[0-9A-Fa-f]{32}$')
    OR (managed AND p->>'service' IS NULL) OR (NOT managed AND (first_use OR bound))
    OR (first_use AND (NOT bound OR p->>'preferred' IS DISTINCT FROM sender))
    OR (over_id IS NOT NULL AND (NOT bound OR expected IS DISTINCT FROM over_id))
    OR private.manual_sms_allowed(p,true) IS NOT TRUE THEN RETURN denied; END IF;
   -- Pin the exact approved row even for an unbound sender. The decision
   -- already holds the selected row and the matching insertion guard.
   SELECT n.id,n.twilio_sid INTO STRICT number_id,phone_sid FROM public.phone_numbers n
    WHERE n.organization_id=org AND n.phone_number=sender;
   IF r.request_uuid IS NOT NULL AND (r.number_id,r.phone_sid) IS DISTINCT FROM (number_id,phone_sid)
     THEN RETURN denied; END IF;
   IF r.request_uuid IS NULL THEN
     proof:=gen_random_uuid();
     INSERT INTO private.manual_sms_requests(organization_id,actor_id,request_uuid,intent,contact_id,contact_type,
       route,sender,number_id,phone_sid,account_sid,service_sid,sticky,verifier,dispatch_key,direct_state,permit_xid,permit)
     VALUES(org,actor,req,hash_value,parent,kind,route_name,sender,number_id,phone_sid,p->>'account',p->>'service',bound,
       sha256(convert_to(proof::text,'UTF8')),CASE WHEN managed THEN key_name END,CASE WHEN NOT managed THEN 'attempting' END,
       pg_current_xact_id(),CASE WHEN managed THEN 'prepare' END);
     IF NOT managed THEN RETURN jsonb_build_object('result','granted','proof',proof); END IF;
     IF first_use THEN
       output:=public.sms_prepare_first_contact_dispatch(org,key_name,dest,sender,p->>'body','manual',encode(hash_value,'hex'),
         '{}'::uuid[],actor,parent,kind,NULL,expected,gen);
     ELSIF bound THEN
       output:=public.sms_prepare_bound_dispatch(org,key_name,dest,sender,p->>'body','manual',encode(hash_value,'hex'),
         '{}'::uuid[],actor,parent,kind,NULL,expected,over_id);
     ELSE
       output:=public.sms_prepare_dispatch(org,key_name,dest,sender,p->>'body','manual',encode(hash_value,'hex'),
         '{}'::uuid[],actor,parent,kind,NULL);
     END IF;
     IF output->>'state' IS DISTINCT FROM 'prepared' OR output->>'request_key' IS DISTINCT FROM key_name OR
       NOT EXISTS(SELECT FROM private.manual_sms_requests WHERE organization_id=org AND dispatch_key=key_name AND permit IS NULL)
       THEN RAISE EXCEPTION 'manual reservation not created'; END IF;
     RETURN jsonb_build_object('result','prepared','proof',proof);
   END IF;
 END IF;
 IF managed THEN
   UPDATE private.manual_sms_requests SET permit=op,permit_xid=pg_current_xact_id()
    WHERE organization_id=org AND actor_id=actor AND request_uuid=req;
 END IF;
 IF op='cancel' THEN
   IF public.sms_cancel_prepared_dispatch(org,key_name) IS NOT TRUE THEN RAISE EXCEPTION 'cancellation lost'; END IF;
   RETURN '{"result":"cancelled"}';
 ELSIF op='begin' THEN
   IF bound AND public.sms_authorize_bound_dispatch(org,key_name,expected,sender,r.account_sid,r.service_sid) IS NOT TRUE
     THEN RAISE EXCEPTION 'sender changed'; END IF;
   ok:=CASE WHEN first_use THEN public.sms_start_first_contact_dispatch(org,key_name) ELSE public.sms_start_dispatch(org,key_name) END;
   IF ok IS NOT TRUE OR NOT EXISTS (SELECT FROM public.sms_dispatches WHERE organization_id=org AND request_key=key_name AND state='attempting')
     THEN RAISE EXCEPTION 'manual grant failed'; END IF;
   RETURN '{"result":"granted"}';
 END IF;
 IF op<>'finish' OR verdict IS NULL OR verdict NOT IN ('accepted','uncertain','failed')
 OR (sid IS NOT NULL AND sid !~ '^SM[0-9A-Fa-f]{32}$')
 OR (verdict='accepted' AND (sid IS NULL OR coalesce(btrim(status_text),'')='' OR err IS NOT NULL))
 OR (verdict='failed' AND (sid IS NOT NULL OR coalesce(err,'') !~ '^[1-9][0-9]{0,9}$'))
 THEN RAISE EXCEPTION 'invalid manual outcome'; END IF;
 IF err='21610' THEN PERFORM public.sms_record_suppression(org,dest,'provider_block','dispatch:'||key_name); END IF;
 IF verdict='failed' AND first_use THEN err:='first_contact_4xx:'||err; END IF;
 IF managed THEN
   BEGIN
     output:=public.sms_finish_dispatch(org,key_name,verdict,sid,status_text,err);
     IF output->>'state' IS NULL THEN RAISE EXCEPTION 'missing outcome'; END IF;
   EXCEPTION WHEN OTHERS THEN
     IF verdict<>'accepted' THEN RAISE; END IF;
     UPDATE public.sms_dispatches SET state='uncertain',provider_sid=sid,provider_status=status_text,
       error_code='receipt_persistence',updated_at=clock_timestamp()
       WHERE organization_id=org AND request_key=key_name AND state='attempting';
     IF NOT FOUND THEN RAISE; END IF;
   END;
 ELSE
   IF verdict='accepted' THEN
     BEGIN
       INSERT INTO public.messages(organization_id,direction,body,from_number,to_number,status,provider_message_id,
         created_by,sent_at,contact_id,contact_type,lead_id)
       VALUES(org,'outbound',p->>'body',sender,dest,status_text,sid,actor,clock_timestamp(),parent,kind,
         CASE WHEN kind='lead' THEN parent END) RETURNING id INTO STRICT msg;
       INSERT INTO public.contact_activities(organization_id,activity_type,description,contact_id,contact_type,agent_id)
       VALUES(org,'sms','Sent SMS',parent,kind,actor) RETURNING id INTO STRICT activity;
     EXCEPTION WHEN OTHERS THEN msg:=NULL; err:='receipt_persistence';
     END;
   END IF;
   UPDATE private.manual_sms_requests SET direct_state=verdict,provider_sid=sid,provider_status=status_text,
    error_code=err,message_id=msg,updated_at=clock_timestamp()
    WHERE organization_id=org AND actor_id=actor AND request_uuid=req AND direct_state='attempting';
   IF NOT FOUND THEN RAISE EXCEPTION 'manual outcome lost'; END IF;
 END IF;
 -- Persist even after revocation. Resolve separately with fresh caller rights.
 RETURN '{"result":"recorded"}';
END $$;
ALTER FUNCTION private.manual_sms_operation(text,jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.manual_sms_operation(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.manual_sms_operation(text,jsonb) TO service_role;
DO $$
DECLARE op text; name text;
BEGIN
 FOREACH op IN ARRAY ARRAY['resolve','prepare','begin','cancel','finish'] LOOP
   name:='manual_sms_'||op;
   EXECUTE format('CREATE FUNCTION public.%I(p jsonb) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=''''
    RETURN CASE WHEN current_user=''service_role'' THEN private.manual_sms_operation(%L,p) END',name,op);
   EXECUTE format('ALTER FUNCTION public.%I(jsonb) OWNER TO postgres',name);
   EXECUTE format('REVOKE ALL ON FUNCTION public.%I(jsonb) FROM PUBLIC,anon,authenticated',name);
   EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(jsonb) TO service_role',name);
 END LOOP;
END $$;
