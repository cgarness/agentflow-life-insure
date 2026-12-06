BEGIN;
SET LOCAL lock_timeout = '5s';

-- Use the same candidate pool for the picker, publication and new local matches.
-- The strict readiness helper includes agency activation, selected numbers,
-- A2P number membership, campaign status and provider synchronization.
CREATE FUNCTION private.workflow_sms_sender_pool(p_org uuid)
RETURNS SETOF public.phone_numbers LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT n.* FROM public.phone_numbers n
  JOIN public.sms_agency_policies policy ON policy.organization_id=n.organization_id
  JOIN public.a2p_registrations registration ON registration.organization_id=n.organization_id
  WHERE n.organization_id=p_org AND n.assignment_type='agency' AND lower(n.status)='active'
    AND NOT n.inbounds_only AND n.id=ANY(policy.selected_phone_ids)
    AND n.phone_number ~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$'
    AND nullif(btrim(registration.campaign_sid),'') IS NOT NULL
    AND registration.campaign_sid=btrim(registration.campaign_sid)
    AND nullif(registration.account_sid,'') IS NOT NULL AND nullif(registration.messaging_service_sid,'') IS NOT NULL
    AND private.affinity_number(p_org,n.id,'sms')->>'readiness'='ready'
$$;
REVOKE ALL ON FUNCTION private.workflow_sms_sender_pool(uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Off and shadow organizations can keep an established workflow conversation
-- without changing their rollout or creating permanent manual/voice assignments.
-- Version 3 receipts have a verified sender ID and predate the mode field.
-- A specific sender applies only to its step and cannot establish a conversation.
CREATE INDEX workflow_sms_conversation_sender ON public.sms_dispatches(organization_id,phone_e164,created_at,request_key)
  WHERE automation_sms_authorization ? 'sender_id'
    AND coalesce(automation_sms_authorization->>'sender_mode','automatic') IN ('automatic','local_presence')
    AND state IN ('prepared','attempting','uncertain','accepted');

CREATE FUNCTION private.workflow_sms_sender_choice(p_org uuid,p_phone text,p_request text,p_config jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE
  selection text:=p_config->>'sender_mode';
  configured text:=p_config->>'sender_number_id';
  rollout text:=private.affinity_mode(p_org,'sms');
  assignment private.contact_number_affinities;
  chosen uuid;
  reserved uuid;
  destination_area text:=substr(p_phone,3,3);
BEGIN
  IF selection IS NULL OR selection NOT IN ('automatic','local_presence','specific')
    OR (selection='specific' AND (configured IS NULL OR configured !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
    OR (selection<>'specific' AND p_config ? 'sender_number_id') THEN
    RETURN jsonb_build_object('issue','The published SMS sender choice is invalid.');
  END IF;
  SELECT * INTO assignment FROM private.contact_number_affinities WHERE organization_id=p_org AND phone_e164=p_phone;
  IF assignment.history_state='needs_review' OR assignment.sms_state='needs_review' THEN
    RETURN jsonb_build_object('issue','This contact’s texting number needs review.');
  END IF;
  chosen:=coalesce(assignment.sms_number_id,assignment.voice_number_id);
  -- A guard-only organization is recovering from enforcement. Preserve the
  -- existing hold on new contact assignments, including during final admission.
  IF chosen IS NULL AND rollout='guard_only' THEN
    RETURN jsonb_build_object('issue','New contact texting assignments are temporarily paused.');
  END IF;
  IF selection='specific' THEN
    chosen:=configured::uuid;
  ELSIF chosen IS NULL AND rollout IN ('off','shadow') THEN
    SELECT (d.automation_sms_authorization->>'sender_id')::uuid INTO chosen
      FROM public.sms_dispatches d
      WHERE d.organization_id=p_org AND d.phone_e164=p_phone AND d.automation_sms_authorization ? 'sender_id'
        AND coalesce(d.automation_sms_authorization->>'sender_mode','automatic') IN ('automatic','local_presence')
        AND d.state IN ('prepared','attempting','uncertain','accepted')
      ORDER BY d.created_at,d.request_key LIMIT 1;
  END IF;

  -- A reservation stays on its original sender, even if the candidate ranking
  -- changes between attempts. A conflicting permanent assignment is a hold.
  SELECT (d.automation_sms_authorization->>'sender_id')::uuid INTO reserved FROM public.sms_dispatches d
    WHERE d.organization_id=p_org AND d.request_key=p_request AND d.phone_e164=p_phone;
  IF reserved IS NOT NULL AND chosen IS NOT NULL AND reserved<>chosen THEN
    RETURN jsonb_build_object('issue','The reserved text sender changed before handoff.');
  END IF;
  chosen:=coalesce(reserved,chosen);
  IF chosen IS NULL THEN
    SELECT n.id INTO chosen FROM private.workflow_sms_sender_pool(p_org) n
      LEFT JOIN public.area_code_mapping lead_area ON lead_area.area_code=destination_area
      LEFT JOIN public.area_code_mapping sender_area ON sender_area.area_code=substr(n.phone_number,3,3)
      ORDER BY CASE
        WHEN selection='local_presence' AND substr(n.phone_number,3,3)=destination_area THEN 0
        WHEN selection='local_presence' AND sender_area.state=lead_area.state THEN 1
        WHEN n.is_default IS TRUE THEN 2 ELSE 3 END,
        CASE WHEN selection='local_presence' THEN n.phone_number END,n.id
      LIMIT 1;
  END IF;
  -- Recheck this single ID independently of its ranking. Never substitute for
  -- a missing specific, saved or reserved number.
  IF chosen IS NULL OR NOT EXISTS(SELECT FROM private.workflow_sms_sender_pool(p_org) n WHERE n.id=chosen) THEN
    RETURN jsonb_build_object('issue','The selected SMS sender or its registered campaign is unavailable.');
  END IF;
  RETURN jsonb_build_object('sender_id',chosen,'sender_mode',selection);
END $$;
REVOKE ALL ON FUNCTION private.workflow_sms_sender_choice(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;

-- Only automation_prepare_sms_dispatch can supply a freshly authorized,
-- published v4 selection. It already owns the destination lock, validates the
-- lease/recipient/evidence and reconciles any previous request before this call.
CREATE FUNCTION private.workflow_sms_prepare_sender(p_org uuid,p_request text,p_phone text,p_body text,p_hash text,
  p_evidence uuid[],p_contact uuid,p_authz jsonb,p_bound boolean)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  selection text:=p_authz->>'sender_mode';
  number_id uuid:=(p_authz->>'sender_id')::uuid;
  number text:=p_authz->>'from_number';
  request_purpose text:=p_authz->>'purpose';
  rollout text:=private.affinity_mode(p_org,'sms');
  assignment private.contact_number_affinities;
  actor uuid;
  claims text;
  result jsonb;
  dispatch public.sms_dispatches;
BEGIN
  IF selection IS NULL OR selection NOT IN ('automatic','local_presence','specific') OR number_id IS NULL THEN
    RAISE EXCEPTION 'automation_sms_issue:The published SMS sender choice is invalid.';
  END IF;
  IF p_bound THEN
    actor:=(private.affinity_automation_scope(p_org,p_request,p_phone,p_contact,'lead',NULL)->>'actor')::uuid;
    claims:=private.affinity_actor_claims(p_org,actor);
    PERFORM private.affinity_assert_contact(p_org,p_contact,'lead',p_phone);
    PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
    PERFORM private.affinity_ensure(p_org,p_phone);
    IF NOT private.affinity_recover(p_org,p_phone,20) THEN RETURN jsonb_build_object('blocked','affinity_evidence_pending'); END IF;
    SELECT * INTO STRICT assignment FROM private.contact_number_affinities WHERE organization_id=p_org AND phone_e164=p_phone FOR UPDATE;
    IF assignment.history_state='needs_review' OR assignment.sms_state='needs_review' THEN
      RAISE EXCEPTION 'automation_sms_issue:This contact’s texting number needs review.';
    END IF;
    IF rollout='guard_only' AND coalesce(assignment.sms_number_id,assignment.voice_number_id) IS NULL THEN
      RAISE EXCEPTION 'automation_sms_issue:New contact texting assignments are temporarily paused.';
    END IF;
    IF selection<>'specific' AND coalesce(assignment.sms_number_id,assignment.voice_number_id,number_id)<>number_id THEN
      RAISE EXCEPTION 'automation_sms_issue:The reserved text sender changed before handoff.';
    END IF;
  END IF;

  -- The existing website/agency preparation performs the local suppression
  -- and evidence checks. Only the parent RPC can open its transient agency permit.
  result:=private.affinity_prepare_original(p_org,p_request,p_phone,number,p_body,request_purpose,p_hash,p_evidence,NULL,p_contact,'lead',NULL);
  IF result->>'request_key' IS DISTINCT FROM p_request OR result->>'from_number' IS DISTINCT FROM number
      OR result->>'phone_e164' IS DISTINCT FROM p_phone OR result->>'payload_hash' IS DISTINCT FROM p_hash THEN
    RAISE EXCEPTION 'automation_sms_issue:The original SMS attempt no longer matches this request.';
  END IF;
  IF p_bound AND selection<>'specific' AND rollout='enforced' AND assignment.sms_number_id IS NULL THEN
    UPDATE private.contact_number_affinities SET sms_number_id=number_id,sms_number=number,sms_state='reserved',
      sms_version=sms_version+1,sms_source=CASE WHEN selection='local_presence' THEN 'first_contact' ELSE 'outbound_sms' END,
      sms_event=p_request,updated_at=clock_timestamp()
      WHERE organization_id=p_org AND phone_e164=p_phone RETURNING * INTO STRICT assignment;
    PERFORM private.affinity_event(p_org,p_phone,'sms','reserved',NULL,number_id,number,p_request);
  END IF;
  IF p_bound AND selection='specific' THEN PERFORM private.affinity_event(p_org,p_phone,'sms','one_text',NULL,number_id,number,p_request); END IF;
  IF rollout='shadow' THEN
    INSERT INTO private.contact_number_observations(organization_id,evidence_key,phone_e164,channel,details)
      VALUES(p_org,'sms:'||p_request,p_phone,'sms',jsonb_build_object('from',number)) ON CONFLICT DO NOTHING;
  END IF;
  UPDATE public.sms_dispatches SET affinity_actor_id=actor,affinity_contact_id=p_contact,affinity_contact_type='lead',
    affinity_number_id=number_id,affinity_generation=assignment.generation,affinity_version=assignment.sms_version,
    affinity_override=(selection='specific'),affinity_role=CASE WHEN selection='specific' THEN 'one_text' ELSE 'customer' END,
    affinity_account_sid=p_authz->>'account_sid',affinity_service_sid=p_authz->>'service_sid'
    WHERE organization_id=p_org AND request_key=p_request AND state='prepared' RETURNING * INTO STRICT dispatch;
  RETURN to_jsonb(dispatch);
END $$;
REVOKE ALL ON FUNCTION private.workflow_sms_prepare_sender(uuid,text,text,text,text,uuid[],uuid,jsonb,boolean) FROM PUBLIC,anon,authenticated,service_role;

-- Apply narrow changes to the existing service-only entry points and the final
-- admission trigger. Check the complete installed body before and after each edit.
DO $install$
DECLARE signature regprocedure; definition text;
BEGIN
  signature:='public.automation_sms_authorization(uuid,uuid,uuid,text,text,text,text)'::regprocedure;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM '286105d3a849c6dc3fb16b18508d0273' THEN
    RAISE EXCEPTION 'Unexpected definition of %. Review before changing workflow sender routing.',signature;
  END IF;
  definition:=pg_get_functiondef(signature);
  definition:=replace(definition,$before$  r private.automation_runs; pub uuid; policy private.automation_sms_route_policies;$before$,$after$  published_step jsonb; selection jsonb;
  r private.automation_runs; pub uuid; policy private.automation_sms_route_policies;$after$);
  definition:=replace(definition,$before$  SELECT v.published_by,s.purpose INTO pub,pinned FROM public.workflow_versions v$before$,$after$  SELECT v.published_by,s.purpose,step INTO pub,pinned,published_step FROM public.workflow_versions v$after$);
  definition:=replace(definition,$before$step->>'version'='3' AND step->>'type'='send_sms'$before$,$after$step->>'version' IN ('3','4') AND step->>'type'='send_sms'$after$);
  definition:=replace(definition,$before$  mode:=private.affinity_mode(p_org,'sms');
  IF mode IN ('guard_only','enforced') THEN$before$,$after$  mode:=private.affinity_mode(p_org,'sms');
  IF published_step->>'version'='4' THEN
    selection:=private.workflow_sms_sender_choice(p_org,p_recipient,'automation:'||p_run||':'||p_node,published_step->'config');
    IF selection ? 'issue' THEN RETURN selection; END IF;
    SELECT * INTO sender FROM public.phone_numbers WHERE organization_id=p_org AND id=(selection->>'sender_id')::uuid FOR SHARE;
  ELSIF mode IN ('guard_only','enforced') THEN$after$);
  definition:=replace(definition,$before$  RETURN jsonb_build_object('basis',basis,'from_number',sender.phone_number,'sender_id',sender.id,$before$,$after$  RETURN coalesce(selection,'{}'::jsonb) || jsonb_build_object('basis',basis,'from_number',sender.phone_number,'sender_id',sender.id,$after$);
  EXECUTE definition;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM '6b9b343e24ecc8f4d0e7ab01c2d8a708' THEN
    RAISE EXCEPTION 'Incomplete workflow sender migration for %.',signature;
  END IF;

  signature:='public.automation_prepare_sms_dispatch(uuid,uuid,uuid,text,text,text,text,text,text,uuid[],text,boolean)'::regprocedure;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM '8eeddfdcd87b504e60413cb90f59b5ee' THEN
    RAISE EXCEPTION 'Unexpected definition of %. Review before changing workflow sender routing.',signature;
  END IF;
  definition:=pg_get_functiondef(signature);
  definition:=replace(definition,$before$  result:=private.affinity_prepare(p_org,request,p_recipient,p_from,p_body,p_purpose,p_hash,p_evidence,
    NULL,r.contact_id,'lead',NULL,p_bound,NULL,NULL);$before$,$after$  IF authz ? 'sender_mode' THEN
    result:=private.workflow_sms_prepare_sender(p_org,request,p_recipient,p_body,p_hash,p_evidence,r.contact_id,authz,p_bound);
  ELSE
    result:=private.affinity_prepare(p_org,request,p_recipient,p_from,p_body,p_purpose,p_hash,p_evidence,
      NULL,r.contact_id,'lead',NULL,p_bound,NULL,NULL);
  END IF;$after$);
  EXECUTE definition;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM 'de3e7fb1963703e7320ed939811b0536' THEN
    RAISE EXCEPTION 'Incomplete workflow sender migration for %.',signature;
  END IF;

  signature:='private.automation_sms_start_check()'::regprocedure;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM 'f72e5ab99ba4d2f508520b7f1e91e73f' THEN
    RAISE EXCEPTION 'Unexpected definition of %. Review before changing workflow sender routing.',signature;
  END IF;
  definition:=pg_get_functiondef(signature);
  definition:=replace(definition,$before$  IF step_version IS DISTINCT FROM '3' THEN$before$,$after$  IF step_version NOT IN ('3','4') OR step_version IS NULL THEN$after$);
  EXECUTE definition;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM '0f38aa26cecb72edf005a27059af466d' THEN
    RAISE EXCEPTION 'Incomplete workflow sender migration for %.',signature;
  END IF;

END $install$;
COMMIT;
