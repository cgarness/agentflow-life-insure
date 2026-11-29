BEGIN;
-- Require the connected-inbox routing migration before tightening final provider authorization.
DO $$
BEGIN
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid='public.automation_begin_message(uuid,uuid,text,text,text,text,text,text,text)'::regprocedure) IS DISTINCT FROM '5b099cbd16068515987fc7997d090f7e' THEN
    RAISE EXCEPTION 'Unexpected automation_begin_message baseline. Review the installed sender before release.';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid='public.automation_message_check(uuid,uuid,text)'::regprocedure) IS DISTINCT FROM 'db3291900e743a2bcbff87dc02dcbe83' THEN
    RAISE EXCEPTION 'Unexpected automation_message_check baseline. Review the installed sender before release.';
  END IF;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid='public.automation_unsubscribe(uuid)'::regprocedure) NOT IN ('93f47652d133b2cb54258febb5025837','4442ed5b0aaa30e3edbe978d60bc6bb5') THEN
    RAISE EXCEPTION 'Unexpected automation_unsubscribe baseline. Review the installed sender before release.';
  END IF;
END $$;

-- Agency attestation and recipient decisions have different authors. No send
-- check creates a grant or modifies the underlying recipient evidence.
CREATE FUNCTION private.automation_communication_issue(p_org uuid,p_actor uuid,p_channel text,p_destination text)
RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
DECLARE reason text;
BEGIN
  IF private.has_communications_agreement(p_actor,p_org) IS NOT TRUE THEN
    RETURN 'The workflow owner must accept the communications agreement.';
  END IF;
  reason:=private.communication_recipient_block_reason(p_org,p_channel,p_destination);
  RETURN CASE reason
    WHEN 'email_opt_out' THEN 'skip:The recipient opted out of email'
    WHEN 'sms_opt_out' THEN 'skip:The recipient opted out of text messages'
    WHEN 'dnc' THEN 'skip:The recipient is on the agency do-not-call list'
    WHEN 'missing_destination' THEN 'The contact has no usable destination.'
    ELSE CASE WHEN reason IS NOT NULL THEN 'Recipient eligibility could not be verified.' END END;
END $$;
REVOKE ALL ON FUNCTION private.automation_communication_issue(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.automation_message_check(p_run uuid,p_token uuid,p_node text)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE r private.automation_runs; origin private.automation_events; answer text; slot_start timestamptz;
  stopped text; destination text; recorded text; channel text; publisher uuid; communication_issue text;
BEGIN
  IF EXISTS (SELECT 1 FROM private.automation_intents i WHERE i.run_id=p_run AND i.node_id=p_node
      AND i.status<>'prepared') THEN
    RETURN NULL;
  END IF;
  SELECT * INTO r FROM private.automation_runs x WHERE x.id=p_run AND x.lease_token=p_token AND x.current_node_id=p_node
    AND x.leased_until>=clock_timestamp() AND x.status IN ('queued','held','waiting');
  IF NOT FOUND THEN RETURN 'This step is no longer leased to this worker'; END IF;
  answer:=private.automation_message_issue(r);
  IF answer IS NOT NULL THEN RETURN answer; END IF;
  SELECT v.published_by, CASE step->>'type' WHEN 'send_email' THEN 'email' WHEN 'send_sms' THEN 'sms' END
    INTO publisher,channel
    FROM public.workflow_versions v CROSS JOIN LATERAL jsonb_array_elements(v.graph->'nodes') step
    WHERE v.organization_id=r.organization_id AND v.id=r.version_id AND v.workflow_id=r.workflow_id AND step->>'id'=p_node;
  IF channel IS NOT NULL THEN
    SELECT CASE WHEN channel='email' THEN l.email ELSE l.phone END INTO destination
      FROM public.leads l WHERE r.contact_type='lead' AND l.id=r.contact_id AND l.organization_id=r.organization_id;
    communication_issue:=private.automation_communication_issue(r.organization_id,publisher,channel,destination);
    IF communication_issue IS NOT NULL AND (channel<>'sms' OR communication_issue NOT LIKE 'skip:%') THEN
      RETURN communication_issue;
    END IF;
  END IF;
  SELECT * INTO origin FROM private.automation_events e WHERE e.organization_id=r.organization_id AND e.id=r.event_id;
  IF origin.event_type IS DISTINCT FROM 'appointment_booked' THEN RETURN communication_issue; END IF;
  SELECT o.scheduled_start INTO slot_start FROM private.appointment_occurrences o
    WHERE o.organization_id=r.organization_id AND o.id=r.leased_for;
  stopped:=private.automation_time_stopped(r,slot_start);
  IF stopped='person' THEN RETURN 'skip:Stopped by a person for this appointment time'; END IF;
  IF stopped='rule' THEN RETURN 'skip:Stopped by a stop rule for this appointment time'; END IF;
  recorded:=private.automation_step_record(r.organization_id,r.workflow_id,nullif(origin.subject->>'appointment_id','')::uuid,
    slot_start,p_node,r.id);
  IF recorded='retry' THEN
    -- A confirmed opt-out recorded here (a suppression or a do-not-call entry for the lead's current number). A number
    -- that cannot be normalized is not one: the sending path refuses it and holds the text.
    SELECT l.phone INTO destination FROM public.leads l
      WHERE r.contact_type='lead' AND l.organization_id=r.organization_id AND l.id=r.contact_id;
    BEGIN
      destination:=private.affinity_phone(destination);
    EXCEPTION WHEN OTHERS THEN
      destination:=NULL;
    END;
    IF communication_issue IS NOT NULL OR (destination IS NOT NULL AND private.sms_recipient_guard(r.organization_id,destination)) THEN
      RETURN 'skip:Not retried: the lead can no longer receive this message';
    END IF;
    RETURN 'retry:';
  END IF;
  IF communication_issue IS NOT NULL THEN RETURN communication_issue; END IF;
  IF recorded='none' AND private.automation_late_in_segment(r,p_node) THEN
    RETURN 'skip:The reminder time had already passed';
  END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.automation_begin_message(p_run uuid,p_token uuid,p_node text,p_channel text,p_recipient text,
  p_subject text,p_body text,p_sender_id text,p_sms_from text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r private.automation_runs; v public.workflow_versions; policy private.automation_channel_policies;
 facts private.automation_recipient_facts; lead public.leads; sender record; msg private.automation_messages;
 mail_transport text; zones text[]; destination text; from_addr text; reply text; inbox uuid; owner_id uuid; node jsonb; issue text;
BEGIN
  SELECT * INTO STRICT r FROM private.automation_runs WHERE id=p_run;
  SELECT * INTO STRICT v FROM public.workflow_versions WHERE organization_id=r.organization_id AND id=r.version_id AND workflow_id=r.workflow_id;
  SELECT item INTO node FROM jsonb_array_elements(v.graph->'nodes') item WHERE item->>'id'=p_node;
  IF p_channel IS NULL OR p_channel NOT IN ('sms','email') OR node->>'type' IS DISTINCT FROM 'send_'||p_channel OR p_body IS NULL OR btrim(p_body)='' THEN
    RAISE EXCEPTION 'Published message step changed.'; END IF;
  SELECT * INTO STRICT lead FROM public.leads WHERE r.contact_type='lead' AND id=r.contact_id AND organization_id=r.organization_id FOR SHARE;
  IF EXISTS (SELECT FROM public.clients WHERE organization_id=r.organization_id AND lead_id=r.contact_id) THEN
    RAISE EXCEPTION 'Converted contact needs review.'; END IF;
  IF NOT EXISTS (SELECT FROM private.automation_events e WHERE e.organization_id=r.organization_id AND e.id=r.event_id
    AND private.automation_audience_allowed(r.organization_id,v.published_by,e.campaign_id)) THEN
    RAISE EXCEPTION 'Publisher no longer has authority over this audience.'; END IF;
  destination:=CASE WHEN p_channel='email' THEN lower(trim(lead.email)) ELSE private.affinity_phone(lead.phone) END;
  IF nullif(destination,'') IS NULL OR destination IS DISTINCT FROM p_recipient THEN RAISE EXCEPTION 'Contact destination changed.'; END IF;
  SELECT * INTO policy FROM private.automation_channel_policies
    WHERE organization_id=r.organization_id AND channel=p_channel AND enabled FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agency sending limits and local sending hours require verification.'; END IF;
  IF p_channel='email' THEN PERFORM private.lock_communication_email(r.organization_id,p_recipient); END IF;
  issue:=private.automation_communication_issue(r.organization_id,v.published_by,p_channel,p_recipient);
  IF issue IS NOT NULL THEN RAISE EXCEPTION '%',issue; END IF;
  SELECT * INTO facts FROM private.automation_recipient_facts WHERE organization_id=r.organization_id AND contact_id=r.contact_id
    AND contact_type=r.contact_type AND channel=p_channel AND private.automation_recipient_facts.destination=p_recipient AND valid_until>clock_timestamp() FOR SHARE;
  zones:=private.automation_crm_zones(lead.state,lead.phone,facts.timezone_name);
  IF cardinality(zones)=0 THEN RAISE EXCEPTION 'A contact state or known recipient timezone is needed to determine sending hours.'; END IF;
  IF EXISTS (SELECT FROM unnest(zones) z CROSS JOIN LATERAL (SELECT (statement_timestamp() AT TIME ZONE z)::time AS t) local
    WHERE (policy.local_start<policy.local_end AND (t<policy.local_start OR t>=policy.local_end))
      OR (policy.local_start>policy.local_end AND t>=policy.local_end AND t<policy.local_start)) THEN
    RAISE EXCEPTION 'Outside the recipient local sending window.'; END IF;
  IF policy.daily_limit IS NOT NULL AND (SELECT count(*) FROM (SELECT 1 FROM private.automation_messages WHERE organization_id=r.organization_id AND channel=p_channel
    AND authorized_at>clock_timestamp()-interval '24 hours' LIMIT policy.daily_limit) used)>=policy.daily_limit THEN
    RAISE EXCEPTION 'Agency sending limit reached.'; END IF;
  IF p_channel='email' THEN
    SELECT s.* INTO sender FROM private.automation_email_choices(r.organization_id,v.published_by) s
      WHERE s.id::text=p_sender_id AND p_sender_id=node->'config'->>'sender_id';
    IF NOT FOUND THEN RAISE EXCEPTION 'Selected email sender is no longer available.'; END IF;
    -- Fence a disconnect, owner or scope change while the single provider handoff is recorded.
    PERFORM 1 FROM public.user_email_connections c JOIN public.profiles p ON p.id=c.user_id AND p.organization_id=c.organization_id
      WHERE c.organization_id=r.organization_id AND c.id=sender.connection_id AND c.user_id=sender.owner_id
        AND c.status='connected' AND c.provider='google' AND c.provider_account_email=sender.reply_to AND p.status='Active'
        AND (sender.transport='resend' OR (c.user_id=v.published_by
          AND string_to_array(coalesce(c.scope,''),' ') && ARRAY['https://www.googleapis.com/auth/gmail.send','https://www.googleapis.com/auth/gmail.modify','https://mail.google.com/']
          AND string_to_array(coalesce(c.scope,''),' ') && ARRAY['https://www.googleapis.com/auth/gmail.readonly','https://www.googleapis.com/auth/gmail.modify','https://mail.google.com/']))
      FOR SHARE OF c,p;
    IF NOT FOUND THEN RAISE EXCEPTION 'Selected email sender changed.'; END IF;
    IF sender.transport='resend' THEN
      IF facts.email_permission IS NOT TRUE THEN RAISE EXCEPTION 'This email provider requires recorded recipient opt-in.'; END IF;
      IF NOT EXISTS(SELECT FROM public.user_email_connections c WHERE c.organization_id=r.organization_id AND c.id=sender.connection_id
        AND c.last_sync_at>=clock_timestamp()-policy.reply_max_age) THEN RAISE EXCEPTION 'Reply inbox sync is stale.'; END IF;
      PERFORM 1 FROM private.automation_email_senders e WHERE e.organization_id=r.organization_id AND e.id=sender.id
        AND e.connection_id=sender.connection_id AND e.owner_id=sender.owner_id AND e.reply_to=sender.reply_to
        AND e.enabled AND e.verified_until>clock_timestamp() FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Selected agency email sender changed.'; END IF;
    END IF;
    mail_transport:=sender.transport; from_addr:=sender.from_email; reply:=sender.reply_to; inbox:=sender.connection_id; owner_id:=sender.owner_id;
  ELSE
    IF nullif(p_sms_from,'') IS NULL THEN RAISE EXCEPTION 'SMS sender is unavailable.'; END IF;
    from_addr:=p_sms_from; owner_id:=v.published_by;
  END IF;
  IF coalesce((v.graph->'settings'->>'stop_on_reply')::boolean,false) AND (
     EXISTS(SELECT FROM private.automation_reply_recovery WHERE organization_id=r.organization_id) OR
     EXISTS(SELECT FROM (SELECT inbox AS id,mail_transport AS transport WHERE p_channel='email'
          UNION SELECT prior.connection_id,coalesce(prior.email_transport,'resend') FROM private.automation_messages prior
            WHERE prior.organization_id=r.organization_id AND prior.run_id=r.id AND prior.channel='email') required
       LEFT JOIN public.user_email_connections c ON c.organization_id=r.organization_id AND c.id=required.id
       LEFT JOIN public.email_sync_cursors cur ON cur.organization_id=r.organization_id AND cur.connection_id=required.id AND cur.provider='google'
       LEFT JOIN private.automation_channel_policies email_policy ON email_policy.organization_id=r.organization_id AND email_policy.channel='email'
       WHERE c.status IS DISTINCT FROM 'connected' OR c.last_error IS NOT NULL OR email_policy.reply_max_age IS NULL OR
         CASE WHEN required.transport='resend' THEN
           c.last_sync_at IS NULL OR c.last_sync_at<clock_timestamp()-email_policy.reply_max_age OR email_policy.reply_checked_at IS NULL
           OR email_policy.reply_checked_at<clock_timestamp()-email_policy.reply_max_age
         ELSE cur.cursor_value IS NULL OR cur.cursor_updated_at IS NULL OR cur.cursor_updated_at<clock_timestamp()-email_policy.reply_max_age END)) THEN
    RAISE EXCEPTION 'Required reply feed is stale.'; END IF;
  IF public.automation_authorize_handoff(p_run,p_token,p_node) IS NOT TRUE THEN RAISE EXCEPTION 'Run no longer permits a provider handoff.'; END IF;
  IF p_channel='sms' AND public.sms_start_dispatch(r.organization_id,'automation:'||r.id||':'||p_node) IS NOT TRUE THEN
    RAISE EXCEPTION 'SMS dispatch is already in progress or no longer eligible.';
  END IF;
  INSERT INTO private.automation_messages(organization_id,run_id,node_id,contact_id,contact_type,channel,recipient,sender,reply_to,connection_id,owner_id,subject,body,email_transport)
    VALUES(r.organization_id,r.id,p_node,r.contact_id,r.contact_type,p_channel,destination,from_addr,reply,inbox,owner_id,p_subject,p_body,mail_transport)
    RETURNING * INTO msg;
  RETURN jsonb_build_object('id',msg.id,'from_email',msg.sender,'reply_to',msg.reply_to,'unsubscribe_token',msg.unsubscribe_token,
    'transport',coalesce(mail_transport,'twilio'),'sender_id',p_sender_id,'owner_id',msg.owner_id,'connection_id',msg.connection_id);
END $$;

-- A token represents the destination printed in an already sent email. Reusing
-- a lead ID, changing its address or deleting a lead cannot retarget that link.
CREATE TABLE IF NOT EXISTS private.legacy_workflow_email_unsubscribes (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  address text NOT NULL,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  PRIMARY KEY(organization_id,address)
);
ALTER TABLE private.legacy_workflow_email_unsubscribes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.legacy_workflow_email_unsubscribes FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.legacy_workflow_communication_check(p_execution uuid,p_node uuid,p_channel text,p_destination text,p_route text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE scope record; current_destination text; requested text; issue text; receipt_token uuid; enrolled boolean;
BEGIN
  SELECT e.organization_id,e.contact_id,e.contact_type,w.created_by INTO scope
    FROM public.workflow_executions e
    JOIN public.workflows w ON w.organization_id=e.organization_id AND w.id=e.workflow_id
    JOIN public.workflow_nodes n ON n.organization_id=e.organization_id AND n.workflow_id=w.id AND n.id=e.current_node_id
    WHERE e.id=p_execution AND e.current_node_id=p_node AND e.status IN ('running','paused')
      AND w.status='active' AND w.automation_version_id IS NULL AND n.type='action' AND n.action_type='send_'||p_channel
      AND p_channel IN ('email','sms') FOR SHARE OF e,w,n;
  IF NOT FOUND THEN RAISE EXCEPTION 'The legacy workflow no longer permits this message.'; END IF;

  IF scope.contact_type='lead' THEN
    SELECT CASE WHEN p_channel='email' THEN email ELSE phone END INTO current_destination FROM public.leads
      WHERE organization_id=scope.organization_id AND id=scope.contact_id FOR SHARE;
  ELSIF scope.contact_type='client' THEN
    SELECT CASE WHEN p_channel='email' THEN email ELSE phone END INTO current_destination FROM public.clients
      WHERE organization_id=scope.organization_id AND id=scope.contact_id FOR SHARE;
  ELSIF scope.contact_type='recruit' THEN
    SELECT CASE WHEN p_channel='email' THEN email ELSE phone END INTO current_destination FROM public.recruits
      WHERE organization_id=scope.organization_id AND id=scope.contact_id FOR SHARE;
  END IF;
  IF p_channel='email' THEN
    current_destination:=lower(btrim(current_destination)); requested:=lower(btrim(p_destination));
  ELSE
    current_destination:=private.affinity_phone(current_destination); requested:=private.affinity_phone(p_destination);
  END IF;
  IF nullif(current_destination,'') IS NULL OR current_destination IS DISTINCT FROM requested THEN
    RAISE EXCEPTION 'Contact destination changed.';
  END IF;
  IF p_route<>'check' THEN
    IF p_channel='sms' THEN
      PERFORM pg_advisory_xact_lock(private.dnc_phone_lock_key(scope.organization_id,current_destination));
    ELSE
      PERFORM 1 FROM private.automation_channel_policies WHERE organization_id=scope.organization_id AND channel='email' FOR UPDATE;
      PERFORM private.lock_communication_email(scope.organization_id,current_destination);
    END IF;
  END IF;
  issue:=private.automation_communication_issue(scope.organization_id,scope.created_by,p_channel,current_destination);
  IF issue IS NOT NULL THEN RETURN jsonb_build_object('issue',issue); END IF;
  IF p_route='check' THEN RETURN jsonb_build_object('allowed',true); END IF;
  IF p_route='email' AND p_channel='email' THEN
    IF NOT EXISTS (SELECT FROM private.automation_recipient_facts f WHERE f.organization_id=scope.organization_id
      AND f.contact_id=scope.contact_id AND f.contact_type=scope.contact_type AND f.channel='email'
      AND f.destination=current_destination AND f.valid_until>clock_timestamp() AND f.email_permission FOR SHARE) THEN
      RAISE EXCEPTION 'This email provider requires recorded recipient opt-in.';
    END IF;
    INSERT INTO private.legacy_workflow_email_unsubscribes(organization_id,address)
      VALUES(scope.organization_id,current_destination) ON CONFLICT DO NOTHING;
    SELECT token INTO STRICT receipt_token FROM private.legacy_workflow_email_unsubscribes
      WHERE organization_id=scope.organization_id AND address=current_destination;
    RETURN jsonb_build_object('allowed',true,'unsubscribe_token',receipt_token);
  END IF;
  IF p_route IN ('legacy_sms','enrolled_sms') AND p_channel='sms' THEN
    SELECT enforced INTO enrolled FROM public.sms_agency_policies WHERE organization_id=scope.organization_id FOR SHARE;
    IF coalesce(enrolled,false) IS DISTINCT FROM (p_route='enrolled_sms') THEN RAISE EXCEPTION 'Agency texting policy changed.'; END IF;
    IF p_route='enrolled_sms' AND public.sms_start_dispatch(scope.organization_id,'workflow:'||p_execution||':'||p_node) IS NOT TRUE THEN
      RAISE EXCEPTION 'SMS dispatch is already in progress or no longer eligible.';
    END IF;
    RETURN jsonb_build_object('allowed',true);
  END IF;
  RAISE EXCEPTION 'Unexpected legacy sender route.';
END $$;
REVOKE ALL ON FUNCTION public.legacy_workflow_communication_check(uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.legacy_workflow_communication_check(uuid,uuid,text,text,text) TO service_role;

-- Called only after the existing Resend signature check. The tag we issued and
-- the signed destination must match. Recipient suppression survives user changes.
CREATE OR REPLACE FUNCTION public.legacy_workflow_email_suppression(p_token uuid,p_destination text,p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE scope private.legacy_workflow_email_unsubscribes;
BEGIN
  SELECT * INTO scope FROM private.legacy_workflow_email_unsubscribes WHERE token=p_token AND address=lower(btrim(p_destination));
  IF NOT FOUND OR p_reason IS NULL OR p_reason NOT IN ('bounce','complaint','suppression') THEN RETURN false; END IF;
  PERFORM 1 FROM private.automation_channel_policies WHERE organization_id=scope.organization_id AND channel='email' FOR UPDATE;
  INSERT INTO private.automation_email_suppressions(organization_id,address,reason)
    VALUES(scope.organization_id,scope.address,p_reason) ON CONFLICT DO NOTHING;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.legacy_workflow_email_suppression(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.legacy_workflow_email_suppression(uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.automation_unsubscribe(p_token uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE org uuid; recipient text;
BEGIN
  SELECT m.organization_id,m.recipient INTO org,recipient FROM private.automation_messages m WHERE m.channel='email' AND m.unsubscribe_token=p_token;
  IF NOT FOUND THEN
    SELECT l.organization_id,l.address INTO org,recipient FROM private.legacy_workflow_email_unsubscribes l WHERE l.token=p_token;
    IF NOT FOUND THEN RETURN; END IF;
  END IF;
  PERFORM 1 FROM private.automation_channel_policies WHERE organization_id=org AND channel='email' FOR UPDATE;
  INSERT INTO private.automation_email_suppressions(organization_id,address,reason)
    VALUES(org,recipient,'unsubscribe') ON CONFLICT DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.automation_record_provider_receipt(p_message uuid,p_org uuid,p_provider text,p_state text,
  p_at timestamptz,p_status text,p_error_code text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE recipient text;
BEGIN
  PERFORM public.automation_record_receipt(p_message,'sms',p_provider,p_state,p_at,NULL,p_org);
  IF p_state='failed' THEN
    IF p_error_code='21610' AND p_status IN ('failed','undelivered') THEN
      SELECT m.recipient INTO STRICT recipient FROM private.automation_messages m
        WHERE m.id=p_message AND m.organization_id=p_org AND m.channel='sms' AND m.provider_id=p_provider;
      PERFORM public.sms_record_suppression(p_org,recipient,'provider_block','twilio:'||p_provider);
    END IF;
    UPDATE private.automation_given_steps g SET failure_status=coalesce(g.failure_status,left(p_status,20)),
        failure_code=coalesce(g.failure_code,nullif(left(regexp_replace(coalesce(p_error_code,''),'[^0-9]','','g'),40),'')),
        failure_at=coalesce(g.failure_at,p_at)
      FROM private.automation_messages m
      WHERE m.id=p_message AND m.organization_id=p_org AND m.state='failed'
        AND g.organization_id=m.organization_id AND g.run_id=m.run_id AND g.node_id=m.node_id
        AND g.failure_at IS NULL;
  END IF;
END $$;
COMMIT;
