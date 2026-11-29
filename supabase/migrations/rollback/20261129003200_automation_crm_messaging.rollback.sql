-- Run in one transaction, with delivery disabled and no provider handoff in progress. Preserve all message history.
DO $$ BEGIN
  IF EXISTS(SELECT FROM (VALUES
    ('public.automation_channel_options(text,integer,uuid,uuid,text)','0170218898539c3566bbbb0e9535d1b9'),
    ('private.automation_channel_issue(uuid,uuid,jsonb)','4252a40fa32dc91ad58e8721f2902970'),
    ('public.automation_begin_message(uuid,uuid,text,text,text,text,text,text,text)','5b099cbd16068515987fc7997d090f7e'),
    ('public.automation_message_timezone(uuid,text,text)','14e6bdef74ebd65b8243680cbe8faaee'),
    ('private.automation_project_message(private.automation_messages)','ed5764068d4a60fcc278407f547200db')) expected(signature,digest)
    LEFT JOIN pg_catalog.pg_proc p ON p.oid=to_regprocedure(expected.signature)
    WHERE p.oid IS NULL OR md5(p.prosrc)<>expected.digest) THEN
    RAISE EXCEPTION 'Unexpected day-one messaging SQL. Review the installed functions before proceeding.';
  END IF;
END $$;

DO $$ BEGIN
  IF EXISTS(SELECT FROM private.automation_release_controls WHERE dispatch_enabled) OR EXISTS(
    SELECT FROM private.automation_messages WHERE email_transport='google' AND projected_at IS NULL) THEN
    RAISE EXCEPTION 'Disable delivery and reconcile unprojected Gmail handoffs before rollback.';
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public.automation_channel_options(p_search text DEFAULT '',p_offset integer DEFAULT 0,p_sender_id uuid DEFAULT NULL,
  p_template_id uuid DEFAULT NULL,p_type text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE org uuid := public.get_org_id(); template_page jsonb; sender_page jsonb;
BEGIN
  IF (private.automation_can_author(org) AND private.automation_builder_visible(org)) IS NOT TRUE
    OR private.automation_viewer_id() IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Workflow management permission required' USING ERRCODE='42501';
  END IF;
  IF p_offset<0 OR length(p_search)>200 OR (p_type IS NOT NULL AND p_type NOT IN ('sms','email')) THEN
    RAISE EXCEPTION 'Invalid channel search.'; END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY name,id),'[]'::jsonb) INTO template_page FROM (
    SELECT id,name,type,subject,content,sms_purpose FROM public.message_templates WHERE organization_id=org
      AND p_sender_id IS NULL AND (p_template_id IS NULL OR id=p_template_id)
      AND (scope='agency' OR created_by=auth.uid()) AND type IN ('sms','email') AND (p_type IS NULL OR type=p_type)
      AND strpos(lower(name),lower(coalesce(p_search,'')))>0 AND private.automation_template_safe(subject,content)
      ORDER BY name,id OFFSET p_offset LIMIT 51) t;
  SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY from_email,id),'[]'::jsonb) INTO sender_page FROM (
    SELECT e.id,e.from_email,c.provider_account_email AS reply_to FROM private.automation_email_senders e
    JOIN public.user_email_connections c ON c.id=e.connection_id AND c.organization_id=e.organization_id
    JOIN public.profiles p ON p.id=c.user_id AND p.organization_id=c.organization_id AND p.status='Active'
    WHERE e.organization_id=org AND e.enabled AND e.verified_until>now() AND c.provider='google' AND c.status='connected'
      AND c.provider_account_email=e.reply_to AND c.user_id=e.owner_id AND p_template_id IS NULL
      AND (p_sender_id IS NULL OR e.id=p_sender_id) AND p_type IS DISTINCT FROM 'sms'
      AND (strpos(lower(e.from_email),lower(coalesce(p_search,'')))>0 OR strpos(lower(e.reply_to),lower(coalesce(p_search,'')))>0)
    ORDER BY e.from_email,e.id OFFSET p_offset LIMIT 51) s;
  RETURN jsonb_build_object('templates',template_page - 50,'senders',sender_page - 50,
    'moreTemplates',jsonb_array_length(template_page)>50,'moreSenders',jsonb_array_length(sender_page)>50);
END $$;

CREATE OR REPLACE FUNCTION private.automation_channel_issue(p_org uuid,p_actor uuid,p_node jsonb) RETURNS text
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE cfg jsonb:=p_node->'config'; channel text;
BEGIN
  IF p_node->>'type'='send_email' THEN channel:='email';
  ELSIF p_node->>'type'='send_sms' THEN channel:='sms';
  ELSE RETURN NULL; END IF;
  IF channel='sms' AND coalesce(p_node->'version','1'::jsonb)='1'::jsonb AND nullif(cfg->>'template_id','') IS NOT NULL AND NOT EXISTS (
    SELECT FROM public.message_templates WHERE organization_id=p_org AND id::text=cfg->>'template_id'
      AND type=channel AND (scope='agency' OR created_by=p_actor)
      AND private.automation_template_safe(subject,content)
      AND (sms_purpose IS DISTINCT FROM 'marketing' OR cfg->>'purpose'='marketing')
  ) THEN RETURN 'Choose an accessible template for this channel.'; END IF;
  IF channel='email' AND NOT EXISTS (
    SELECT FROM private.automation_email_senders e JOIN public.user_email_connections c
      ON c.organization_id=e.organization_id AND c.id=e.connection_id
    JOIN public.profiles p ON p.id=c.user_id AND p.organization_id=c.organization_id AND p.status='Active'
    WHERE e.id::text=cfg->>'sender_id' AND e.organization_id=p_org AND e.enabled AND e.verified_until>now()
      AND c.status='connected' AND c.provider='google' AND c.provider_account_email=e.reply_to AND c.user_id=e.owner_id
  ) THEN RETURN 'Choose a verified agency sender with a connected reply inbox.'; END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.automation_begin_message(p_run uuid,p_token uuid,p_node text,p_channel text,p_recipient text,
  p_subject text,p_body text,p_sender_id text,p_sms_from text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r private.automation_runs; v public.workflow_versions; policy private.automation_channel_policies;
 facts private.automation_recipient_facts; lead public.leads; sender record; msg private.automation_messages;
 local_time time; destination text; from_addr text; reply text; inbox uuid; owner_id uuid; node jsonb;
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
  IF NOT FOUND THEN RAISE EXCEPTION 'Current recipient eligibility or verified timezone is missing.'; END IF;
  local_time:=(clock_timestamp() AT TIME ZONE facts.timezone_name)::time;
  IF (policy.local_start<policy.local_end AND (local_time<policy.local_start OR local_time>=policy.local_end))
     OR (policy.local_start>policy.local_end AND local_time>=policy.local_end AND local_time<policy.local_start) THEN
    RAISE EXCEPTION 'Outside the recipient local sending window.'; END IF;
  IF (SELECT count(*) FROM (SELECT 1 FROM private.automation_messages WHERE organization_id=r.organization_id AND channel=p_channel
    AND authorized_at>clock_timestamp()-interval '24 hours' LIMIT policy.daily_limit) used)>=policy.daily_limit THEN
    RAISE EXCEPTION 'Agency sending limit reached.'; END IF;
  IF p_channel='email' THEN
    IF NOT facts.email_permission OR EXISTS (SELECT FROM private.automation_email_suppressions WHERE organization_id=r.organization_id AND address=p_recipient)
      THEN RAISE EXCEPTION 'Email permission is missing or suppressed.'; END IF;
    SELECT e.from_email,c.id,c.provider_account_email,c.last_sync_at,c.user_id INTO sender
    FROM private.automation_email_senders e JOIN public.user_email_connections c ON c.id=e.connection_id AND c.organization_id=e.organization_id
    JOIN public.profiles p ON p.id=c.user_id AND p.organization_id=e.organization_id AND p.status='Active'
    WHERE e.organization_id=r.organization_id AND e.id::text=p_sender_id AND e.enabled AND e.verified_until>clock_timestamp()
      AND c.status='connected' AND c.provider='google' AND c.provider_account_email=e.reply_to AND c.user_id=e.owner_id AND p_sender_id=node->'config'->>'sender_id' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Verified agency email identity is unavailable.'; END IF;
    IF sender.last_sync_at IS NULL OR sender.last_sync_at < clock_timestamp()-policy.reply_max_age THEN
      RAISE EXCEPTION 'Reply inbox sync is stale.'; END IF;
    from_addr:=sender.from_email; reply:=sender.provider_account_email; inbox:=sender.id; owner_id:=sender.user_id;
  ELSE
    IF nullif(p_sms_from,'') IS NULL THEN RAISE EXCEPTION 'SMS sender is unavailable.'; END IF;
    from_addr:=p_sms_from; owner_id:=v.published_by;
  END IF;
  IF coalesce((v.graph->'settings'->>'stop_on_reply')::boolean,false) AND (
     policy.reply_checked_at IS NULL OR policy.reply_checked_at<clock_timestamp()-policy.reply_max_age OR
     EXISTS(SELECT FROM private.automation_reply_recovery WHERE organization_id=r.organization_id) OR
     EXISTS(SELECT FROM private.automation_messages prior
       LEFT JOIN private.automation_channel_policies old_policy ON old_policy.organization_id=prior.organization_id AND old_policy.channel=prior.channel
       LEFT JOIN public.user_email_connections old_inbox ON old_inbox.organization_id=prior.organization_id AND old_inbox.id=prior.connection_id
       WHERE prior.organization_id=r.organization_id AND prior.run_id=r.id AND
         (old_policy.reply_checked_at IS NULL OR old_policy.reply_checked_at<clock_timestamp()-old_policy.reply_max_age
          OR (prior.channel='email' AND (old_inbox.status IS DISTINCT FROM 'connected' OR old_inbox.last_sync_at IS NULL
              OR old_inbox.last_sync_at<clock_timestamp()-old_policy.reply_max_age))))) THEN
    RAISE EXCEPTION 'Required reply feed is stale.'; END IF;
  IF public.automation_authorize_handoff(p_run,p_token,p_node) IS NOT TRUE THEN RAISE EXCEPTION 'Run no longer permits a provider handoff.'; END IF;
  IF p_channel='sms' AND public.sms_start_dispatch(r.organization_id,'automation:'||r.id||':'||p_node) IS NOT TRUE THEN
    RAISE EXCEPTION 'SMS dispatch is already in progress or no longer eligible.';
  END IF;
  INSERT INTO private.automation_messages(organization_id,run_id,node_id,contact_id,contact_type,channel,recipient,sender,reply_to,connection_id,owner_id,subject,body)
    VALUES(r.organization_id,r.id,p_node,r.contact_id,r.contact_type,p_channel,destination,from_addr,reply,inbox,owner_id,p_subject,p_body)
    RETURNING * INTO msg;
  RETURN jsonb_build_object('id',msg.id,'from_email',msg.sender,'reply_to',msg.reply_to,'unsubscribe_token',msg.unsubscribe_token);
END $$;

CREATE OR REPLACE FUNCTION public.automation_message_timezone(p_run uuid,p_channel text,p_recipient text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE wanted text;
BEGIN
  IF p_channel='sms' THEN
    BEGIN wanted:=private.affinity_phone(p_recipient);
    EXCEPTION WHEN OTHERS THEN RETURN NULL; END;
  ELSE wanted:=lower(btrim(p_recipient)); END IF;
  RETURN (SELECT f.timezone_name FROM private.automation_runs r JOIN private.automation_recipient_facts f
      ON f.organization_id=r.organization_id AND f.contact_id=r.contact_id AND f.contact_type=r.contact_type
    WHERE r.id=p_run AND f.channel=p_channel AND f.destination=wanted AND f.valid_until>clock_timestamp()
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names z WHERE z.name=f.timezone_name)
    LIMIT 1);
END $$;

CREATE OR REPLACE FUNCTION private.automation_project_message(m private.automation_messages) RETURNS boolean
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE sms public.sms_dispatches; mailbox_status text := CASE m.state WHEN 'accepted' THEN 'sent' ELSE m.state END;
BEGIN
  IF m.channel='email' THEN
    INSERT INTO public.contact_emails(organization_id,contact_id,owner_user_id,connection_id,provider,direction,
      external_message_id,internet_message_id,from_email,to_emails,subject,body_text,sent_at,delivery_status,automation_message_id)
    VALUES(m.organization_id,m.contact_id,m.owner_id,m.connection_id,'resend','outbound',m.provider_id,
      '<'||m.id::text||'@'||split_part(m.sender,'@',2)||'>',m.sender,jsonb_build_array(m.recipient),m.subject,m.body,m.authorized_at,mailbox_status,m.id)
    ON CONFLICT(automation_message_id) DO UPDATE SET delivery_status=excluded.delivery_status;
  ELSE
    SELECT * INTO sms FROM public.sms_dispatches WHERE organization_id=m.organization_id AND request_key='automation:'||m.run_id||':'||m.node_id;
    IF sms.message_id IS NULL AND sms.state IN ('attempting','uncertain') THEN
      -- A signed callback or the transport already established this SID. Finish history only.
      PERFORM public.sms_finish_dispatch(m.organization_id,sms.request_key,'accepted',m.provider_id,m.state,NULL);
      SELECT * INTO sms FROM public.sms_dispatches WHERE organization_id=m.organization_id AND request_key=sms.request_key;
    END IF;
    IF sms.message_id IS NULL THEN RETURN false; END IF;
    UPDATE public.messages SET automation_message_id=m.id,status=CASE WHEN m.state='accepted' THEN coalesce(sms.provider_status,'accepted') ELSE m.state END
      WHERE organization_id=m.organization_id AND id=sms.message_id AND provider_message_id=m.provider_id;
    IF NOT FOUND THEN RETURN false; END IF;
  END IF;
  UPDATE private.automation_messages SET projected_at=clock_timestamp() WHERE id=m.id;
  RETURN true;
END $$;
DROP FUNCTION public.automation_email_route(uuid,uuid,text);
DROP FUNCTION private.automation_email_choices(uuid,uuid),private.automation_crm_zones(text,text,text);
DROP FUNCTION private.automation_table_state_zones(text);
-- Keep transport metadata, projected Google history, and nullable quotas. Operators can configure limits
-- before enabling earlier workers. No receipt, suppression, published graph, or agency control is deleted.
