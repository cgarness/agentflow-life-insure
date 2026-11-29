-- Restore the previous worker and legacy executor before rolling back. Keep
-- issued unsubscribe links functional and retain every recipient suppression.
BEGIN;
CREATE OR REPLACE FUNCTION public.automation_message_check(p_run uuid,p_token uuid,p_node text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r private.automation_runs; origin private.automation_events; answer text; slot_start timestamptz;
  stopped text; destination text; recorded text;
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
  SELECT * INTO origin FROM private.automation_events e WHERE e.organization_id=r.organization_id AND e.id=r.event_id;
  IF origin.event_type IS DISTINCT FROM 'appointment_booked' THEN RETURN NULL; END IF;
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
    IF destination IS NOT NULL AND private.sms_recipient_guard(r.organization_id,destination) THEN
      RETURN 'skip:Not retried: the lead can no longer receive this message';
    END IF;
    RETURN 'retry:';
  END IF;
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
 mail_transport text; zones text[]; destination text; from_addr text; reply text; inbox uuid; owner_id uuid; node jsonb;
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
    IF facts.email_permission IS NOT TRUE OR EXISTS (SELECT FROM private.automation_email_suppressions WHERE organization_id=r.organization_id AND address=p_recipient)
      THEN RAISE EXCEPTION 'Email permission is missing or suppressed.'; END IF;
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
CREATE OR REPLACE FUNCTION public.automation_record_provider_receipt(p_message uuid,p_org uuid,p_provider text,p_state text,
  p_at timestamptz,p_status text,p_error_code text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM public.automation_record_receipt(p_message,'sms',p_provider,p_state,p_at,NULL,p_org);
  IF p_state='failed' THEN
    UPDATE private.automation_given_steps g SET failure_status=coalesce(g.failure_status,left(p_status,20)),
        failure_code=coalesce(g.failure_code,nullif(left(regexp_replace(coalesce(p_error_code,''),'[^0-9]','','g'),40),'')),
        failure_at=coalesce(g.failure_at,p_at)
      FROM private.automation_messages m
      WHERE m.id=p_message AND m.organization_id=p_org AND m.state='failed'
        AND g.organization_id=m.organization_id AND g.run_id=m.run_id AND g.node_id=m.node_id
        AND g.failure_at IS NULL;
  END IF;
END $$;

DROP FUNCTION public.legacy_workflow_communication_check(uuid,uuid,text,text,text);
DROP FUNCTION private.automation_communication_issue(uuid,uuid,text,text);
COMMIT;
