BEGIN;
SET LOCAL lock_timeout = '5s';

DO $guard$
BEGIN
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=
      'public.automation_sms_authorization(uuid,uuid,uuid,text,text,text,text)'::regprocedure) IS DISTINCT FROM '286105d3a849c6dc3fb16b18508d0273' THEN
    RAISE EXCEPTION 'Unexpected workflow SMS authorization. Review its installed definition.';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=
      'private.automation_sms_refused(uuid,text,text,text)'::regprocedure) IS DISTINCT FROM '5ab1060710c742ce785def7a9724fe17' THEN
    RAISE EXCEPTION 'The current workflow SMS refusal and revocation checks are required.';
  END IF;
END $guard$;

-- Rollback may restore the old implicit website fallback. Stop if it would
-- discard a reviewed campaign exception or allow a previously excluded workflow route.
LOCK TABLE public.sms_agency_policies,public.a2p_registrations,private.automation_sms_campaign_sources,private.automation_sms_route_policies
  IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
  IF EXISTS (
    SELECT FROM private.automation_sms_campaign_sources s
      LEFT JOIN public.sms_agency_policies p ON p.organization_id=s.organization_id AND p.enforced
      LEFT JOIN public.a2p_registrations r ON r.organization_id=s.organization_id
      WHERE p.organization_id IS NULL OR s.campaign_sid IS DISTINCT FROM nullif(btrim(r.campaign_sid),'')
        OR s.source IS DISTINCT FROM CASE WHEN nullif(btrim(r.campaign_sid),'') IS NOT NULL
          AND p.uv_profile_id IS NOT NULL AND p.uv_project IS NOT NULL THEN 'website' ELSE 'configured_only' END
  ) OR EXISTS (
    SELECT FROM public.sms_agency_policies p JOIN public.a2p_registrations r USING(organization_id)
      WHERE p.enforced AND p.uv_profile_id IS NOT NULL AND nullif(btrim(r.campaign_sid),'') IS NOT NULL
        AND NOT EXISTS (SELECT FROM private.automation_sms_campaign_sources s
          WHERE s.organization_id=p.organization_id AND s.campaign_sid=r.campaign_sid AND s.source='website')
  ) THEN
    RAISE EXCEPTION 'Review and reconcile the workflow SMS campaign exceptions before rollback.';
  END IF;
  -- The previous worker could fall back to website permission for an older step
  -- or unmatched purpose on a sender that has an explicit, narrower rule.
  IF EXISTS (
    SELECT FROM private.automation_sms_campaign_sources s
      JOIN public.sms_agency_policies p ON p.organization_id=s.organization_id AND p.send_enabled
      JOIN private.automation_sms_route_policies ap ON ap.organization_id=s.organization_id AND ap.campaign_sid=s.campaign_sid
      WHERE s.source='website'
  ) THEN
    RAISE EXCEPTION 'Pause agency texting and review explicit sender rules before restoring the older website fallback.';
  END IF;
END $guard$;

CREATE OR REPLACE FUNCTION public.automation_sms_authorization(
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
DROP TRIGGER automation_legacy_sms_source_check ON public.sms_dispatches;
DROP FUNCTION private.automation_legacy_sms_source_check();
DROP FUNCTION public.automation_legacy_sms_website_route(uuid,text,text);
DROP TABLE private.automation_sms_campaign_sources;
DROP FUNCTION private.automation_sms_campaign_source_lock();

COMMIT;
