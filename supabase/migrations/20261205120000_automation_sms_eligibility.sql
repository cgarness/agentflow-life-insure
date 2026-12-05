BEGIN;

-- Refuse drift before replacing any authoring function.
DO $check$
BEGIN
  IF EXISTS (SELECT FROM (VALUES
    ('private.automation_block_fields(text,jsonb)'::regprocedure,'2305979ac3c833d29151a7a817adfd53'),
    ('private.automation_sms_resolution(uuid,jsonb)'::regprocedure,'978b08054e585d856387bf7a7e8fe85a'),
    ('private.automation_channel_issue(uuid,uuid,jsonb)'::regprocedure,'4252a40fa32dc91ad58e8721f2902970'),
    ('public.automation_sms_requirements(uuid)'::regprocedure,'d3323109342369331fb15ee85e0dd332')
  ) expected(oid,hash) LEFT JOIN pg_catalog.pg_proc f ON f.oid=expected.oid
    WHERE md5(f.prosrc) IS DISTINCT FROM expected.hash) THEN
    RAISE EXCEPTION 'Unexpected automation authoring functions. Review the installed definitions.';
  END IF;
END $check$;

CREATE OR REPLACE FUNCTION private.automation_block_fields(p_type text,p_version jsonb)
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT CASE WHEN p_version='1'::jsonb THEN CASE p_type
    WHEN 'lead_created' THEN ARRAY['lead_source']
    WHEN 'campaign_membership_created' THEN ARRAY['campaign_id','any_campaign','lead_source']
    WHEN 'disposition_recorded' THEN ARRAY['disposition_ids']
    WHEN 'appointment_booked' THEN ARRAY[]::text[]
    WHEN 'appointment_outcome_recorded' THEN ARRAY['outcomes']
    WHEN 'inbound_call_missed' THEN ARRAY[]::text[]
    WHEN 'sale_recorded' THEN ARRAY[]::text[]
    WHEN 'policy_issuance_confirmed' THEN ARRAY[]::text[]
    WHEN 'wait' THEN ARRAY['duration','unit']
    WHEN 'wait_until_before_appointment' THEN ARRAY['amount','unit','late']
    WHEN 'contact_has_email' THEN ARRAY[]::text[]
    WHEN 'send_sms' THEN ARRAY['body','purpose','template_id']
    WHEN 'send_email' THEN ARRAY['body','subject','sender_id','template_id']
    WHEN 'create_task' THEN ARRAY['title','task_type','notes','due_amount','due_unit'] END
  WHEN p_version='3'::jsonb AND p_type='send_sms' THEN ARRAY['body','purpose','template_id']
  WHEN p_version='2'::jsonb THEN CASE p_type
    WHEN 'send_sms' THEN ARRAY['body','template_id'] END END
$$;

-- An independent agency can enable SMS without a website integration. Existing
-- bindings remain immutable under preserve_sms_enforcement.
ALTER TABLE public.sms_agency_policies
  ALTER COLUMN uv_profile_id DROP NOT NULL, ALTER COLUMN uv_project DROP NOT NULL;
ALTER TABLE public.sms_agency_policies DROP CONSTRAINT IF EXISTS sms_uv_mapping_pair,
  ADD CONSTRAINT sms_uv_mapping_pair CHECK ((uv_profile_id IS NULL) = (uv_project IS NULL));

-- Only an agency using the website integration has a remote suppression to relay.
CREATE FUNCTION public.sms_pending_website_suppressions() RETURNS SETOF public.sms_suppressions
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT s.* FROM public.sms_suppressions s JOIN public.sms_agency_policies p USING (organization_id)
    WHERE p.enforced AND p.uv_profile_id IS NOT NULL AND s.synced_at IS NULL AND s.retry_at<=now()
    ORDER BY s.retry_at,s.organization_id,s.phone_e164 LIMIT 5
$$;
REVOKE ALL ON FUNCTION public.sms_pending_website_suppressions() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sms_pending_website_suppressions() TO service_role;

ALTER TABLE private.automation_sms_purposes DROP CONSTRAINT automation_sms_purposes_purpose_check,
  ADD CONSTRAINT automation_sms_purposes_purpose_check CHECK (purpose IN ('informational','marketing','campaign'));
ALTER TABLE private.automation_sms_purposes DROP CONSTRAINT automation_sms_purposes_basis_check,
  ADD CONSTRAINT automation_sms_purposes_basis_check CHECK (basis IN ('saved_message','custom','author','campaign'));

-- A new step pins the campaign rule. Its actual sender is only known at execution.
CREATE OR REPLACE FUNCTION private.automation_sms_resolution(p_org uuid,p_node jsonb)
RETURNS TABLE(purpose text,basis text,template_id uuid,template_hash text)
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT choice, CASE WHEN choice='campaign' THEN 'campaign' WHEN choice IS NOT NULL THEN 'author' END, NULL::uuid, NULL::text
  FROM (SELECT CASE WHEN p_node->'version'='3'::jsonb AND NOT (p_node->'config' ? 'purpose') THEN 'campaign'
    WHEN p_node->'version' IN ('1'::jsonb,'3'::jsonb) AND p_node#>>'{config,purpose}' IN ('informational','marketing')
    THEN p_node#>>'{config,purpose}' END AS choice) resolved
$$;

CREATE OR REPLACE FUNCTION private.automation_channel_issue(p_org uuid,p_actor uuid,p_node jsonb) RETURNS text
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE cfg jsonb:=p_node->'config'; channel text;
BEGIN
  IF p_node->>'type'='send_email' THEN channel:='email';
  ELSIF p_node->>'type'='send_sms' THEN channel:='sms';
  ELSE RETURN NULL; END IF;
  -- V2 drafts can still be opened and saved. Selecting a purpose upgrades the
  -- draft node to v3 before the normal publish transaction creates a version.
  IF channel='sms' AND NOT EXISTS (SELECT FROM private.automation_sms_resolution(p_org,p_node)
      WHERE purpose IS NOT NULL) THEN RETURN 'Choose the SMS purpose'; END IF;
  IF channel='sms' AND coalesce(p_node->'version','1'::jsonb)='1'::jsonb AND nullif(cfg->>'template_id','') IS NOT NULL AND NOT EXISTS (
    SELECT FROM public.message_templates WHERE organization_id=p_org AND id::text=cfg->>'template_id'
      AND type=channel AND (scope='agency' OR created_by=p_actor)
      AND private.automation_template_safe(subject,content)
  ) THEN RETURN 'Choose an accessible template for this channel.'; END IF;
  IF channel='email' AND NOT EXISTS (
    SELECT FROM private.automation_email_choices(p_org,p_actor) sender WHERE sender.id::text=cfg->>'sender_id'
  ) THEN RETURN 'Choose a connected, authorized email sender.'; END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.automation_sms_requirements(p_workflow_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE w public.workflows;
BEGIN
  SELECT * INTO w FROM public.workflows WHERE id=p_workflow_id AND organization_id=public.get_org_id()
    AND private.automation_workflow_access(organization_id,id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Automation unavailable' USING ERRCODE='42501'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('node_id',step.value->>'id','purpose',resolved.purpose,'basis',resolved.basis,
      'revision',w.automation_revision,'previous_purpose',pinned.purpose)),'[]'::jsonb)
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(w.automation_graph->'nodes')='array' THEN w.automation_graph->'nodes' ELSE '[]'::jsonb END) step
    CROSS JOIN LATERAL private.automation_sms_resolution(w.organization_id,step.value) resolved
    LEFT JOIN private.automation_sms_purposes pinned ON pinned.organization_id=w.organization_id
      AND pinned.version_id=w.automation_version_id AND pinned.node_id=step.value->>'id'
    WHERE step.value->>'type'='send_sms' AND jsonb_typeof(step.value->'config')='object');
END $$;

-- Verified campaign terms and an independent recipient record have different authors
-- from the publisher's agreement. No policies are enabled by this migration.
CREATE TABLE IF NOT EXISTS private.automation_sms_route_policies (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  sender_id uuid NOT NULL REFERENCES public.phone_numbers(id) ON DELETE CASCADE,
  campaign_sid text NOT NULL CHECK (btrim(campaign_sid) <> ''),
  purpose text NOT NULL,
  basis text NOT NULL,
  verification_reference text NOT NULL CHECK (btrim(verification_reference) <> ''),
  valid_until timestamptz NOT NULL,
  refusals_current_until timestamptz NOT NULL,
  -- Set only after the registered campaign itself is verified for informational use only.
  informational_only boolean NOT NULL DEFAULT false CHECK (NOT informational_only OR purpose='informational'),
  PRIMARY KEY (organization_id, sender_id, campaign_sid, purpose),
  CHECK ((purpose='informational' AND basis='agency_attested') OR
         (purpose='marketing' AND basis='agency_written'))
);
-- Serialize changes to a sender's verified terms with final authorization, which
-- already holds a shared lock on the same registration.
CREATE OR REPLACE FUNCTION private.automation_sms_route_lock() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  PERFORM 1 FROM public.a2p_registrations r WHERE r.organization_id=coalesce(NEW.organization_id,OLD.organization_id)
    FOR UPDATE;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.automation_sms_route_lock() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS automation_sms_route_lock ON private.automation_sms_route_policies;
CREATE TRIGGER automation_sms_route_lock BEFORE INSERT OR UPDATE OR DELETE ON private.automation_sms_route_policies
  FOR EACH ROW EXECUTE FUNCTION private.automation_sms_route_lock();
CREATE TABLE IF NOT EXISTS private.automation_sms_permission_records (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  purpose text NOT NULL CHECK (purpose IN ('informational','marketing')),
  decision text NOT NULL CHECK (decision IN ('refused','written_permission')),
  campaign_sid text,
  reference text NOT NULL CHECK (btrim(reference)<>''),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  valid_until timestamptz,
  revoked_at timestamptz,
  PRIMARY KEY (organization_id,id),
  CHECK (decision<>'written_permission' OR (campaign_sid IS NOT NULL AND btrim(campaign_sid)<>'' AND valid_until IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS automation_sms_permission_destination
  ON private.automation_sms_permission_records(organization_id,phone_e164,purpose);
ALTER TABLE private.automation_sms_permission_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.automation_sms_route_policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.automation_sms_permission_records,private.automation_sms_route_policies
  FROM PUBLIC,anon,authenticated,service_role;
-- Only a trusted evidence ingestion service or a reviewed operator can write this input.
GRANT SELECT,INSERT ON private.automation_sms_permission_records,private.automation_sms_route_policies TO service_role;
GRANT UPDATE(revoked_at) ON private.automation_sms_permission_records TO service_role;
GRANT UPDATE(verification_reference,valid_until,refusals_current_until) ON private.automation_sms_route_policies TO service_role;
CREATE OR REPLACE FUNCTION private.automation_sms_evidence_lock() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND (TG_OP='DELETE' OR OLD.decision='refused' OR OLD.revoked_at IS NOT NULL
      OR NEW.revoked_at IS NULL OR (to_jsonb(OLD)-'revoked_at') IS DISTINCT FROM (to_jsonb(NEW)-'revoked_at')) THEN
    RAISE EXCEPTION 'SMS permission records retain their original scope and history.';
  END IF;
  PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(NEW.organization_id,NEW.phone_e164));
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.automation_sms_evidence_lock() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS automation_sms_evidence_lock ON private.automation_sms_permission_records;
CREATE TRIGGER automation_sms_evidence_lock BEFORE INSERT OR UPDATE OR DELETE ON private.automation_sms_permission_records
  FOR EACH ROW EXECUTE FUNCTION private.automation_sms_evidence_lock();

-- A later verified written grant for this number, campaign and purpose can
-- supersede an earlier refusal. Neither the agreement nor an import is a grant.
CREATE OR REPLACE FUNCTION private.automation_sms_refused(p_org uuid,p_phone text,p_purpose text,p_campaign text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT EXISTS (SELECT FROM private.automation_sms_permission_records f
    WHERE f.organization_id=p_org AND f.phone_e164=p_phone AND f.purpose=p_purpose AND f.decision='refused'
      AND NOT EXISTS (SELECT FROM private.automation_sms_permission_records grant_record
        WHERE grant_record.organization_id=f.organization_id AND grant_record.phone_e164=f.phone_e164
          AND grant_record.purpose=f.purpose AND grant_record.campaign_sid=p_campaign
          AND grant_record.decision='written_permission' AND grant_record.recorded_at>f.recorded_at
          AND grant_record.recorded_at<=clock_timestamp() AND grant_record.revoked_at IS NULL
          AND grant_record.valid_until>clock_timestamp()))
$$;
REVOKE ALL ON FUNCTION private.automation_sms_refused(uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;

ALTER TABLE public.sms_dispatches ADD COLUMN IF NOT EXISTS automation_sms_basis text
  CHECK (automation_sms_basis IN ('website','agency_attested','agency_written')),
  ADD COLUMN IF NOT EXISTS automation_sms_authorization jsonb;
ALTER TABLE public.sms_dispatches DROP CONSTRAINT IF EXISTS automation_sms_authorization_scope,
  ADD CONSTRAINT automation_sms_authorization_scope CHECK (
    (automation_sms_basis IS NULL AND automation_sms_authorization IS NULL)
    OR (automation_sms_basis IS NOT NULL AND automation_sms_authorization IS NOT NULL
      AND automation_sms_basis IS NOT DISTINCT FROM automation_sms_authorization->>'basis'
      AND request_key LIKE 'automation:%' AND purpose IN ('informational','marketing') AND confirmation_id IS NULL));

-- Scope, authorization and registered sender are recomputed at each call. The
-- returned JSON doubles as an immutable description of the permission used.
CREATE FUNCTION public.automation_sms_authorization(
  p_org uuid,p_run uuid,p_token uuid,p_node text,p_from text,p_recipient text,p_purpose text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  r private.automation_runs; pub uuid; policy private.automation_sms_route_policies;
  reg public.a2p_registrations; chosen uuid; sender public.phone_numbers;
  proof uuid; issue text; mode text; pinned text; required_purpose text; basis text:='website'; evidence_reference text;
  agreement_version text; sms_policy public.sms_agency_policies; lead public.leads; limits private.automation_channel_policies; zones text[];
BEGIN
  SELECT x.* INTO r FROM private.automation_runs x JOIN public.workflows w
    ON w.organization_id=x.organization_id AND w.id=x.workflow_id AND w.status='active'
    JOIN private.automation_release_controls ctl ON ctl.organization_id=x.organization_id AND ctl.dispatch_enabled
    WHERE x.organization_id=p_org AND x.id=p_run AND x.lease_token=p_token AND x.current_node_id=p_node
      AND x.leased_until>=clock_timestamp() AND x.status IN ('queued','waiting','held');
  IF NOT FOUND THEN RETURN jsonb_build_object('issue','The workflow is paused or this step is no longer leased.'); END IF;
  SELECT v.published_by,s.purpose INTO pub,pinned FROM public.workflow_versions v
    JOIN private.automation_sms_purposes s ON s.organization_id=v.organization_id AND s.version_id=v.id AND s.node_id=p_node
    CROSS JOIN LATERAL jsonb_array_elements(v.graph->'nodes') step
    JOIN private.automation_events e ON e.organization_id=p_org AND e.id=r.event_id
    WHERE v.id=r.version_id AND v.workflow_id=r.workflow_id AND v.organization_id=p_org
      AND step->>'id'=p_node AND step->>'version'='3' AND step->>'type'='send_sms' AND s.purpose=coalesce(step#>>'{config,purpose}','campaign') AND private.automation_audience_allowed(p_org,v.published_by,e.campaign_id);
  IF NOT FOUND THEN RETURN jsonb_build_object('issue','The published SMS purpose or audience could not be verified.'); END IF;
  SELECT l.* INTO lead FROM public.leads l WHERE l.organization_id=p_org AND l.id=r.contact_id
     AND r.contact_type='lead' AND private.affinity_phone(l.phone)=p_recipient;
  IF NOT FOUND OR EXISTS(SELECT FROM public.clients c WHERE c.organization_id=p_org AND c.lead_id=r.contact_id) THEN
    RETURN jsonb_build_object('issue','The current lead or text destination has changed.');
  END IF;
  PERFORM private.affinity_lock(p_org,p_recipient);
  SELECT sp.* INTO sms_policy FROM public.sms_agency_policies sp WHERE sp.organization_id=p_org AND sp.send_enabled AND sp.enforced FOR SHARE;
  IF NOT FOUND THEN RETURN jsonb_build_object('issue','Agency automated texting is paused or unavailable.'); END IF;
  issue:=private.automation_communication_issue(p_org,pub,'sms',p_recipient);
  IF issue IS NOT NULL THEN RETURN jsonb_build_object('issue',issue); END IF;
  -- Preflight reads are provisional. The begin transaction locks its lead and
  -- channel limits before taking the destination lock, then repeats this check.
  SELECT * INTO limits FROM private.automation_channel_policies s WHERE s.organization_id=p_org AND s.channel='sms'
    AND s.enabled;
  IF NOT FOUND THEN RETURN jsonb_build_object('issue','Agency sending limits and local sending hours require verification.'); END IF;
  zones:=private.automation_crm_zones(lead.state,lead.phone,(SELECT f.timezone_name FROM private.automation_recipient_facts f
    WHERE f.organization_id=p_org AND f.contact_id=r.contact_id AND f.contact_type=r.contact_type AND f.channel='sms'
      AND f.destination=p_recipient AND f.valid_until>clock_timestamp()));
  IF coalesce(cardinality(zones),0)=0 THEN
    RETURN jsonb_build_object('issue','A contact state or known recipient timezone is needed to determine sending hours.');
  END IF;
  IF EXISTS(SELECT FROM unnest(zones) z CROSS JOIN LATERAL (SELECT (clock_timestamp() AT TIME ZONE z)::time AS t) local
      WHERE (limits.local_start<limits.local_end AND (t<limits.local_start OR t>=limits.local_end))
         OR (limits.local_start>limits.local_end AND t>=limits.local_end AND t<limits.local_start)) THEN
    RETURN jsonb_build_object('issue','Outside the recipient local sending window.');
  END IF;
  IF limits.daily_limit IS NOT NULL AND (SELECT count(*) FROM (SELECT 1 FROM private.automation_messages m
      WHERE m.organization_id=p_org AND m.channel='sms' AND m.authorized_at>clock_timestamp()-interval '24 hours'
      LIMIT limits.daily_limit) used)>=limits.daily_limit THEN
    RETURN jsonb_build_object('issue','Agency sending limit reached.');
  END IF;
  mode:=private.affinity_mode(p_org,'sms');
  IF mode IN ('guard_only','enforced') THEN
    SELECT coalesce(a.sms_number_id,a.voice_number_id) INTO chosen FROM private.contact_number_affinities a
      WHERE a.organization_id=p_org AND a.phone_e164=p_recipient;
    IF chosen IS NULL AND mode='enforced' THEN chosen:=private.affinity_default(p_org,'sms',NULL); END IF;
    SELECT * INTO sender FROM public.phone_numbers WHERE organization_id=p_org AND id=chosen FOR SHARE;
  ELSE
    SELECT * INTO sender FROM public.phone_numbers WHERE organization_id=p_org AND phone_number=p_from FOR SHARE;
  END IF;
  PERFORM 1 FROM public.a2p_accounts a WHERE a.organization_id=p_org FOR SHARE;
  PERFORM 1 FROM public.a2p_numbers n WHERE n.organization_id=p_org AND n.phone_number_id=sender.id FOR SHARE;
  SELECT * INTO reg FROM public.a2p_registrations WHERE organization_id=p_org FOR SHARE;
  IF sender.id IS NULL OR nullif(reg.campaign_sid,'') IS NULL OR nullif(reg.account_sid,'') IS NULL
      OR nullif(reg.messaging_service_sid,'') IS NULL OR
      private.affinity_number(p_org,sender.id,'sms')->>'readiness' IS DISTINCT FROM 'ready' THEN
    RETURN jsonb_build_object('issue','The selected SMS sender or its registered campaign is unavailable.');
  END IF;
  -- Only the registered sender's verified setup can narrow a general text to an
  -- informational campaign. Mixed campaigns require the stronger permission.
  -- Include expired rules in classification so expiry cannot relax a requirement.
  required_purpose:=pinned;
  IF pinned='campaign' THEN
    SELECT CASE WHEN count(*)>0 AND bool_and(ap.informational_only AND ap.purpose='informational') THEN 'informational' ELSE 'marketing' END
      INTO required_purpose FROM private.automation_sms_route_policies ap WHERE ap.organization_id=p_org
      AND ap.sender_id=sender.id AND ap.campaign_sid=reg.campaign_sid;
  END IF;
  IF p_purpose IS DISTINCT FROM pinned AND p_purpose IS DISTINCT FROM required_purpose THEN
    RETURN jsonb_build_object('issue','The registered campaign permission changed before handoff.');
  END IF;
  IF private.automation_sms_refused(p_org,p_recipient,required_purpose,reg.campaign_sid) THEN
    RETURN jsonb_build_object('issue','skip:The recipient declined '||required_purpose||' text messages.');
  END IF;
  SELECT * INTO policy FROM private.automation_sms_route_policies ap WHERE ap.organization_id=p_org
      AND ap.sender_id=sender.id AND ap.campaign_sid=reg.campaign_sid AND ap.purpose=required_purpose FOR SHARE;
  IF FOUND THEN
    IF policy.valid_until<=clock_timestamp() THEN
      RETURN jsonb_build_object('issue','The provider authorization for agency-held permission has expired.');
    END IF;
    IF policy.refusals_current_until<=clock_timestamp() THEN
      RETURN jsonb_build_object('issue','Current agency recipient refusals could not be verified.');
    END IF;
    basis:=policy.basis;
    evidence_reference:=policy.verification_reference;
    IF basis='agency_written' THEN
      SELECT f.id INTO proof FROM private.automation_sms_permission_records f WHERE f.organization_id=p_org
        AND f.phone_e164=p_recipient AND f.purpose=required_purpose AND f.campaign_sid=reg.campaign_sid
        AND f.decision='written_permission' AND f.revoked_at IS NULL AND f.valid_until>clock_timestamp()
        ORDER BY f.recorded_at DESC,f.id LIMIT 1 FOR SHARE;
      IF proof IS NULL THEN RETURN jsonb_build_object('issue','Current written marketing SMS permission is missing for this number.'); END IF;
    END IF;
  ELSIF sms_policy.uv_profile_id IS NULL THEN
    RETURN jsonb_build_object('issue','The agency has not configured a permission source for this registered SMS campaign.');
  END IF;
  SELECT t.version INTO agreement_version FROM private.current_communications_agreement() t;
  RETURN jsonb_build_object('basis',basis,'from_number',sender.phone_number,'sender_id',sender.id,
    'account_sid',reg.account_sid,'service_sid',reg.messaging_service_sid,'campaign_sid',reg.campaign_sid,
    'organization_id',p_org,'run_id',r.id,'version_id',r.version_id,'node_id',p_node,'contact_id',r.contact_id,
    'recipient',p_recipient,'purpose',required_purpose,'publisher',pub,'agreement_version',agreement_version,
    'uv_project',sms_policy.uv_project,'uv_profile_id',sms_policy.uv_profile_id,
    'route_reference',evidence_reference,'proof_id',proof);
END $$;
REVOKE ALL ON FUNCTION public.automation_sms_authorization(uuid,uuid,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.automation_sms_authorization(uuid,uuid,uuid,text,text,text,text) TO service_role;

-- This permit exists only inside a single transaction while the authorized RPC
-- asks the existing affinity selector to reserve its definitive sender. No GUC
-- or client-supplied flag can exempt a dispatch from the website proof checks.
CREATE TABLE private.automation_sms_preparations (
  organization_id uuid NOT NULL, request_key text NOT NULL, payload_hash text NOT NULL,
  contact_id uuid NOT NULL, phone_e164 text NOT NULL, from_number text NOT NULL,
  purpose text NOT NULL, PRIMARY KEY (organization_id,request_key)
);
ALTER TABLE private.automation_sms_preparations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.automation_sms_preparations FROM PUBLIC,anon,authenticated,service_role;

ALTER FUNCTION private.affinity_prepare_original(uuid,text,text,text,text,text,text,uuid[],uuid,uuid,text,uuid)
  RENAME TO automation_website_sms_prepare;
CREATE FUNCTION private.affinity_prepare_original(p_org uuid,p_key text,p_phone text,p_from text,p_body text,p_purpose text,
  p_hash text,p_evidence uuid[],p_actor uuid DEFAULT NULL,p_contact uuid DEFAULT NULL,p_type text DEFAULT NULL,p_confirmation uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE d public.sms_dispatches;
BEGIN
  IF NOT EXISTS(SELECT FROM private.automation_sms_preparations permit WHERE permit.organization_id=p_org
      AND permit.request_key=p_key AND permit.payload_hash=p_hash AND permit.contact_id=p_contact
      AND permit.phone_e164=p_phone AND permit.from_number=p_from AND permit.purpose=p_purpose
      AND p_type='lead' AND p_actor IS NULL AND p_confirmation IS NULL AND cardinality(p_evidence)=0) THEN
    RETURN private.automation_website_sms_prepare(p_org,p_key,p_phone,p_from,p_body,p_purpose,p_hash,p_evidence,
      p_actor,p_contact,p_type,p_confirmation);
  END IF;
  -- Only website enrollment and UV evidence are replaced by the verified alternate basis.
  IF private.sms_recipient_guard(p_org,p_phone) THEN RAISE EXCEPTION 'sms_suppressed'; END IF;
  INSERT INTO public.sms_dispatches(organization_id,request_key,payload_hash,phone_e164,from_number,body,purpose,evidence_ids,
                                    contact_id,contact_type)
    VALUES(p_org,p_key,p_hash,p_phone,p_from,p_body,p_purpose,p_evidence,p_contact,p_type) RETURNING * INTO d;
  RETURN to_jsonb(d);
END $$;
REVOKE ALL ON FUNCTION private.affinity_prepare_original(uuid,text,text,text,text,text,text,uuid[],uuid,uuid,text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.automation_prepare_sms_dispatch(
  p_org uuid,p_run uuid,p_token uuid,p_node text,p_recipient text,p_purpose text,p_from text,
  p_body text,p_hash text,p_evidence uuid[],p_basis text,p_bound boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d public.sms_dispatches; r private.automation_runs; authz jsonb; result jsonb; issue text;
  request text:='automation:'||p_run||':'||p_node;
BEGIN
  SELECT * INTO r FROM private.automation_runs WHERE organization_id=p_org AND id=p_run;
  IF NOT FOUND OR r.contact_type IS DISTINCT FROM 'lead' OR p_hash IS NULL OR nullif(btrim(p_body),'') IS NULL
      OR length(p_body)>1600 OR p_recipient IS NULL OR p_recipient !~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$' THEN
    RAISE EXCEPTION 'automation_sms_issue:The SMS request or recipient is unavailable.';
  END IF;
  PERFORM private.affinity_lock(p_org,p_recipient);
  SELECT * INTO d FROM public.sms_dispatches WHERE organization_id=p_org AND request_key=request FOR UPDATE;
  IF FOUND THEN
    IF d.payload_hash IS DISTINCT FROM p_hash OR d.contact_id IS DISTINCT FROM r.contact_id
        OR d.phone_e164 IS DISTINCT FROM p_recipient OR d.body IS DISTINCT FROM p_body
        OR d.from_number IS DISTINCT FROM p_from OR d.purpose IS DISTINCT FROM p_purpose
        OR d.automation_sms_basis IS NULL OR d.automation_sms_basis IS DISTINCT FROM p_basis THEN
      RAISE EXCEPTION 'automation_sms_issue:The original SMS attempt no longer matches this request.';
    END IF;
    -- Return the existing attempt for reconciliation. A prepared row still has
    -- to pass the worker’s fresh bridge checks and the serialized start trigger.
    RETURN to_jsonb(d);
  END IF;
  authz:=public.automation_sms_authorization(p_org,p_run,p_token,p_node,p_from,p_recipient,p_purpose);
  issue:=authz->>'issue';
  IF issue IS NOT NULL THEN RAISE EXCEPTION 'automation_sms_issue:%',issue; END IF;
  IF authz->>'purpose' IS DISTINCT FROM p_purpose OR authz->>'basis' IS DISTINCT FROM p_basis OR authz->>'from_number' IS DISTINCT FROM p_from
      OR p_bound IS DISTINCT FROM (private.affinity_mode(p_org,'sms') IN ('enforced','guard_only')) THEN
    RAISE EXCEPTION 'automation_sms_issue:The sender or its permission rules changed.';
  END IF;
  IF p_basis='website' THEN
    IF coalesce(cardinality(p_evidence),0)=0 THEN RAISE EXCEPTION 'automation_sms_issue:Current website SMS permission is missing.'; END IF;
    PERFORM 1 FROM public.sms_enrollments e WHERE e.organization_id=p_org AND e.phone_e164=p_recipient
      AND CASE p_purpose WHEN 'marketing' THEN e.marketing_confirmed ELSE e.informational_confirmed END FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'automation_sms_issue:The required website SMS confirmation is missing.'; END IF;
  ELSE
    IF cardinality(p_evidence) IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'automation_sms_issue:The SMS permission sources do not match.'; END IF;
    INSERT INTO private.automation_sms_preparations VALUES (p_org,request,p_hash,r.contact_id,p_recipient,p_from,p_purpose);
  END IF;
  result:=private.affinity_prepare(p_org,request,p_recipient,p_from,p_body,p_purpose,p_hash,p_evidence,
    NULL,r.contact_id,'lead',NULL,p_bound,NULL,NULL);
  DELETE FROM private.automation_sms_preparations WHERE organization_id=p_org AND request_key=request;
  IF result ? 'blocked' THEN RETURN result; END IF;
  IF result->>'from_number' IS DISTINCT FROM p_from OR result->>'state' IS DISTINCT FROM 'prepared' THEN
    RAISE EXCEPTION 'automation_sms_issue:The SMS sender or reservation changed.';
  END IF;
  UPDATE public.sms_dispatches SET automation_sms_basis=p_basis,automation_sms_authorization=authz
    WHERE organization_id=p_org AND request_key=request RETURNING * INTO STRICT d;
  RETURN to_jsonb(d);
END $$;
REVOKE ALL ON FUNCTION public.automation_prepare_sms_dispatch(uuid,uuid,uuid,text,text,text,text,text,text,uuid[],text,boolean)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.automation_prepare_sms_dispatch(uuid,uuid,uuid,text,text,text,text,text,text,uuid[],text,boolean)
  TO service_role;

-- The handoff transaction has just validated the run lease, hours, quota and release
-- controls, and acquired the recipient lock. A rejection here rolls back the
-- intent transition and prevents the outgoing provider request.
CREATE OR REPLACE FUNCTION private.automation_sms_start_check() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE run_id uuid; token uuid; step_version text; authz jsonb; issue text;
  node text:=substr(NEW.request_key,length('automation:')+36+2);
BEGIN
  SELECT x.id,x.lease_token,step->>'version' INTO run_id,token,step_version FROM private.automation_runs x
    JOIN public.workflow_versions v ON v.organization_id=x.organization_id AND v.id=x.version_id AND v.workflow_id=x.workflow_id
    CROSS JOIN LATERAL jsonb_array_elements(v.graph->'nodes') step
    WHERE x.organization_id=NEW.organization_id AND x.id=split_part(NEW.request_key,':',2)::uuid
      AND step->>'id'=node AND step->>'type'='send_sms';
  IF NOT FOUND THEN RAISE EXCEPTION 'automation_sms_issue:The published SMS step could not be verified.'; END IF;
  PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(NEW.organization_id,NEW.phone_e164));
  IF step_version IS DISTINCT FROM '3' THEN
    IF private.automation_sms_refused(NEW.organization_id,NEW.phone_e164,NEW.purpose,
      (SELECT campaign_sid FROM public.a2p_registrations WHERE organization_id=NEW.organization_id)) THEN
      RAISE EXCEPTION 'automation_sms_issue:skip:The recipient declined % text messages.',NEW.purpose;
    END IF;
    RETURN NEW;
  END IF;
  authz:=public.automation_sms_authorization(NEW.organization_id,run_id,token,node,NEW.from_number,NEW.phone_e164,NEW.purpose);
  issue:=authz->>'issue';
  IF issue IS NOT NULL THEN RAISE EXCEPTION 'automation_sms_issue:%',issue; END IF;
  IF authz IS DISTINCT FROM NEW.automation_sms_authorization OR authz->>'from_number' IS DISTINCT FROM NEW.from_number
     OR authz->>'basis' IS DISTINCT FROM NEW.automation_sms_basis OR NOT EXISTS(
       SELECT FROM private.automation_intents i WHERE i.organization_id=NEW.organization_id AND i.run_id=split_part(NEW.request_key,':',2)::uuid
         AND i.node_id=node AND i.status='handed_off') THEN
    RAISE EXCEPTION 'automation_sms_issue:The sender, permission or workflow handoff changed.';
  END IF;
  IF NEW.automation_sms_basis='website' THEN
    PERFORM 1 FROM public.sms_enrollments e WHERE e.organization_id=NEW.organization_id AND e.phone_e164=NEW.phone_e164
      AND CASE NEW.purpose WHEN 'marketing' THEN e.marketing_confirmed ELSE e.informational_confirmed END FOR SHARE;
    IF NOT FOUND OR coalesce(cardinality(NEW.evidence_ids),0)=0 THEN
      RAISE EXCEPTION 'automation_sms_issue:The required website SMS confirmation is missing.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.automation_sms_start_check() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS automation_sms_start_check ON public.sms_dispatches;
CREATE TRIGGER automation_sms_start_check BEFORE UPDATE OF state ON public.sms_dispatches FOR EACH ROW
  WHEN (NEW.request_key LIKE 'automation:%' AND OLD.state='prepared' AND NEW.state='attempting')
  EXECUTE FUNCTION private.automation_sms_start_check();

-- Serialize the human-readable decision with STOP/DNC in the existing final
-- handoff. Return the actual cause even if this is the one reminder retry.
DO $adjust$
DECLARE src text; patched text;
BEGIN
  SELECT pg_get_functiondef('public.automation_begin_message(uuid,uuid,text,text,text,text,text,text,text)'::regprocedure) INTO src;
  patched:=replace(src,
    '  issue:=private.automation_communication_issue(r.organization_id,v.published_by,p_channel,p_recipient);',
    E'  IF p_channel=\'sms\' THEN PERFORM private.affinity_lock(r.organization_id,p_recipient); END IF;\n  issue:=private.automation_communication_issue(r.organization_id,v.published_by,p_channel,p_recipient);');
  IF src=patched THEN RAISE EXCEPTION 'Unexpected automation_begin_message definition.'; END IF;
  EXECUTE patched;
  SELECT pg_get_functiondef('public.automation_message_check(uuid,uuid,text)'::regprocedure) INTO src;
  patched:=replace(src,$old$    IF communication_issue IS NOT NULL OR (destination IS NOT NULL AND private.sms_recipient_guard(r.organization_id,destination)) THEN
      RETURN 'skip:Not retried: the lead can no longer receive this message';
    END IF;$old$,$new$    IF communication_issue IS NOT NULL THEN RETURN communication_issue; END IF;
    IF destination IS NOT NULL AND private.sms_recipient_guard(r.organization_id,destination) THEN
      RETURN private.automation_communication_issue(r.organization_id,publisher,'sms',destination);
    END IF;$new$);
  IF src=patched THEN RAISE EXCEPTION 'Unexpected automation_message_check definition.'; END IF;
  EXECUTE patched;
END $adjust$;

CREATE OR REPLACE FUNCTION public.automation_activity(p_session_revision bigint,p_viewer_id uuid,p_workflow uuid default null,p_contact uuid default null,p_type text default null,
  p_before_at timestamptz default null,p_before_run uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  viewer uuid:=private.automation_viewer_id();
  visible_org uuid;
  may_stop boolean;
  agency_wide boolean;
  activity jsonb;
begin
  if viewer is distinct from p_viewer_id or not exists (
    select 1 from private.automation_sessions s where s.session_id=private.automation_session_id()
      and s.actor_id=auth.uid() and s.revision=p_session_revision
  ) then raise exception 'Automation activity viewer changed' using errcode='42501'; end if;
  if (p_before_at is null) <> (p_before_run is null) then
    raise exception 'Incomplete activity cursor' using errcode='22023'; end if;
  select p.organization_id,(p.role='Admin' or p.is_super_admin is true) into visible_org,agency_wide
    from public.profiles p join private.automation_release_controls c
    on c.organization_id=p.organization_id and c.builder_visible where p.id=viewer and p.status='Active';
  may_stop:=viewer=auth.uid() and private.automation_can_author(visible_org);
  select coalesce(jsonb_agg(to_jsonb(item) order by item.updated_at desc,item.run_id desc),'[]'::jsonb) into activity from (
    select r.id run_id,r.version_id,r.workflow_id,v.name workflow_name,r.contact_id,r.contact_type,
      coalesce(person.name,case when r.contact_id is null then nullif(origin.subject->>'caller_phone','') end) contact_name,
      r.current_node_id node_id,
      case when r.workflow_paused and r.status in ('waiting','held','queued') then 'paused' else r.status end status,
      case when r.workflow_paused and r.status in ('waiting','held','queued') then 'Workflow paused' else r.reason end reason,
      r.updated_at,
      v.revision version_revision,block.node_type,
      case block.node_type when 'send_sms' then 'Send SMS' when 'send_email' then 'Send email'
        when 'wait' then 'Wait' when 'contact_has_email' then 'Contact has email'
        when 'create_task' then 'Create task for assigned agent'
        when 'wait_until_before_appointment' then 'Wait until before appointment' else 'Automation step' end node_label,
      -- The name the step had in the version this run executed.
      block.node_name,
      case when r.status in ('waiting','held') then r.due_at end due_at,
      private.automation_message_status(r.organization_id,r.id,r.current_node_id) message_status,last_step.reason step_reason,
      (select jsonb_agg(jsonb_build_object(
           'node_id', s.node_id, 'name', coalesce(nullif(btrim(n#>>'{meta,name}'),''),'Send SMS'), 'reason', s.reason
         ) order by s.updated_at, s.node_id)
       from private.automation_steps s
       join lateral jsonb_array_elements(v.graph->'nodes') n on n->>'id'=s.node_id and n->>'type'='send_sms'
       where s.organization_id=r.organization_id and s.run_id=r.id and s.status='skipped' and s.reason is not null
      ) skipped_texts,
      may_stop and r.status in ('queued','waiting','held','unknown') can_stop
    from private.automation_runs r
    join public.workflows w on w.organization_id=r.organization_id and w.id=r.workflow_id
    join private.automation_events origin on origin.organization_id=r.organization_id and origin.id=r.event_id
    join public.workflow_versions v on v.organization_id=r.organization_id and v.workflow_id=r.workflow_id and v.id=r.version_id
    left join lateral (
      select nullif(trim(concat_ws(' ',found.first_name,found.last_name)),'') as name from (
        select l.first_name,l.last_name from public.leads l where r.contact_type='lead' and l.organization_id=r.organization_id and l.id=r.contact_id
        union all select c.first_name,c.last_name from public.clients c where r.contact_type='client' and c.organization_id=r.organization_id and c.id=r.contact_id
        union all select x.first_name,x.last_name from public.recruits x where r.contact_type='recruit' and x.organization_id=r.organization_id and x.id=r.contact_id
      ) found limit 1) person on true
    left join lateral (select n->>'type' node_type,nullif(btrim(n#>>'{meta,name}'),'') node_name
      from jsonb_array_elements(v.graph->'nodes') n where n->>'id'=r.current_node_id limit 1) block on true
    left join lateral (select s.reason from private.automation_steps s where s.organization_id=r.organization_id and s.run_id=r.id
      order by s.updated_at desc limit 1) last_step on true
    where r.organization_id=visible_org and (p_contact is null or r.contact_id=p_contact)
      and (p_workflow is null or r.workflow_id=p_workflow) and (p_type is null or r.contact_type=p_type)
      and (p_before_at is null or (r.updated_at,r.id)<(p_before_at,p_before_run))
      -- A run for an unmatched caller has no contact to scope by, so only agency-wide viewers see it.
      and case when r.contact_id is null then agency_wide
        else private.automation_visible_contact(viewer,r.organization_id,r.contact_type,r.contact_id) end
    order by r.updated_at desc,r.id desc limit 100
  ) item;
  return activity;
end $$;

COMMIT;
