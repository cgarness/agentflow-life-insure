DO $$ BEGIN
  IF EXISTS(SELECT FROM (VALUES
    ('public.automation_channel_options(text,integer,uuid,uuid,text)','e57fe445605d80ab98d6a638b7609712'),
    ('private.automation_channel_issue(uuid,uuid,jsonb)','44a97c0978d2e8eccbf0deecb6b53b96'),
    ('public.automation_begin_message(uuid,uuid,text,text,text,text,text,text,text)','aa5d78969bfc4028387d52aac37a7929'),
    ('public.automation_message_timezone(uuid,text,text)','447e7754c302f5ac25ea45df6b531357'),
    ('private.automation_project_message(private.automation_messages)','1c3443686f60ee3876596a077d64931d')) expected(signature,digest)
    LEFT JOIN pg_catalog.pg_proc p ON p.oid=to_regprocedure(expected.signature)
    WHERE p.oid IS NULL OR md5(p.prosrc)<>expected.digest) THEN
    RAISE EXCEPTION 'Unexpected incumbent messaging SQL. Review the installed functions before proceeding.';
  END IF;
END $$;

-- Reuse the CRM phone consent path and the publisher's connected Google mailbox.
-- A configured agency can leave its rolling cap unset. Existing quotas and disabled rows keep their meaning.
ALTER TABLE private.automation_channel_policies ALTER COLUMN daily_limit DROP NOT NULL;
ALTER TABLE private.automation_messages ADD COLUMN IF NOT EXISTS email_transport text
  CHECK (email_transport IS NULL OR (channel='email' AND email_transport IN ('google','resend')));
ALTER TABLE public.contact_emails DROP CONSTRAINT contact_emails_provider_check;
ALTER TABLE public.contact_emails ADD CONSTRAINT contact_emails_provider_check CHECK (
  (provider IN ('google','microsoft') AND automation_message_id IS NULL)
  OR (automation_message_id IS NOT NULL AND (provider='resend' OR (provider='google' AND direction='outbound'))));

CREATE FUNCTION private.automation_email_choices(p_org uuid,p_actor uuid)
RETURNS TABLE (id uuid,from_email text,reply_to text,connection_id uuid,owner_id uuid,transport text,is_own boolean)
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT e.id,e.from_email,c.provider_account_email,c.id,c.user_id,'resend'::text,c.user_id=p_actor
  FROM private.automation_email_senders e
  JOIN public.user_email_connections c ON c.id=e.connection_id AND c.organization_id=e.organization_id
    AND c.status='connected' AND c.provider='google' AND c.provider_account_email=e.reply_to AND c.user_id=e.owner_id
  JOIN public.profiles p ON p.id=c.user_id AND p.organization_id=c.organization_id AND p.status='Active'
  WHERE e.organization_id=p_org AND e.enabled AND e.verified_until>now()
  UNION ALL
  SELECT c.id,c.provider_account_email,c.provider_account_email,c.id,c.user_id,'google'::text,true
  FROM public.user_email_connections c
  JOIN public.profiles p ON p.id=c.user_id AND p.organization_id=c.organization_id AND p.status='Active'
  WHERE c.organization_id=p_org AND c.user_id=p_actor AND c.provider='google' AND c.status='connected'
    AND nullif(btrim(c.provider_account_email),'') IS NOT NULL
    AND string_to_array(coalesce(c.scope,''),' ') && ARRAY['https://www.googleapis.com/auth/gmail.send','https://www.googleapis.com/auth/gmail.modify','https://mail.google.com/']
    AND string_to_array(coalesce(c.scope,''),' ') && ARRAY['https://www.googleapis.com/auth/gmail.readonly','https://www.googleapis.com/auth/gmail.modify','https://mail.google.com/']
    AND NOT EXISTS(SELECT FROM private.automation_email_senders e WHERE e.organization_id=c.organization_id AND e.id=c.id)
$$;
REVOKE ALL ON FUNCTION private.automation_email_choices(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Match Contacts > Callable Now, including its requirement that the window is open in every zone of a split state.
CREATE FUNCTION private.automation_table_state_zones(p_state text) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT CASE
    WHEN public.normalize_us_state(p_state) IN ('AL','AR','IL','IA','LA','MN','MS','MO','OK','WI') THEN ARRAY['America/Chicago']
    WHEN public.normalize_us_state(p_state) IN ('AK') THEN ARRAY['America/Anchorage']
    WHEN public.normalize_us_state(p_state) IN ('AZ') THEN ARRAY['America/Phoenix']
    WHEN public.normalize_us_state(p_state) IN ('CA','NV','WA') THEN ARRAY['America/Los_Angeles']
    WHEN public.normalize_us_state(p_state) IN ('CO','MT','NM','UT','WY') THEN ARRAY['America/Denver']
    WHEN public.normalize_us_state(p_state) IN ('CT','DE','DC','GA','ME','MD','MA','NH','NJ','NY','NC','OH','PA','RI','SC','VT','VA','WV') THEN ARRAY['America/New_York']
    WHEN public.normalize_us_state(p_state) IN ('FL','KY') THEN ARRAY['America/New_York','America/Chicago']
    WHEN public.normalize_us_state(p_state) IN ('HI') THEN ARRAY['Pacific/Honolulu']
    WHEN public.normalize_us_state(p_state) IN ('ID') THEN ARRAY['America/Boise','America/Los_Angeles']
    WHEN public.normalize_us_state(p_state) IN ('IN') THEN ARRAY['America/Indiana/Indianapolis','America/Chicago']
    WHEN public.normalize_us_state(p_state) IN ('KS','NE','ND','SD','TX') THEN ARRAY['America/Chicago','America/Denver']
    WHEN public.normalize_us_state(p_state) IN ('MI') THEN ARRAY['America/Detroit','America/Chicago']
    WHEN public.normalize_us_state(p_state) IN ('OR') THEN ARRAY['America/Los_Angeles','America/Boise']
    WHEN public.normalize_us_state(p_state) IN ('TN') THEN ARRAY['America/Chicago','America/New_York']
    ELSE ARRAY[]::text[] END
$$;
REVOKE ALL ON FUNCTION private.automation_table_state_zones(text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.automation_crm_zones(p_state text,p_phone text,p_verified_zone text)
RETURNS text[] LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE zones text[]; digits text;
BEGIN
  IF p_verified_zone IS NOT NULL AND EXISTS(SELECT FROM pg_catalog.pg_timezone_names WHERE name=p_verified_zone) THEN
    RETURN ARRAY[p_verified_zone];
  END IF;
  zones:=private.automation_table_state_zones(p_state);
  IF cardinality(zones)>0 THEN RETURN zones; END IF;
  -- With no state, a US geographic area code supports only a broad common window, not the number's local zone.
  -- A supplied unrecognized location or an unmapped/non-US number stays unknown.
  digits:=private.phone_digits_e164ish(p_phone);
  IF nullif(btrim(p_state),'') IS NULL AND digits ~ '^1[0-9]{10}$' AND EXISTS(
    SELECT FROM public.area_code_mapping m WHERE m.area_code=substr(digits,2,3)
      AND cardinality(private.automation_table_state_zones(m.state))>0
  ) THEN RETURN ARRAY['Pacific/Honolulu','America/Adak','America/Los_Angeles','America/Chicago','America/New_York']; END IF;
  RETURN ARRAY[]::text[];
END $$;
REVOKE ALL ON FUNCTION private.automation_crm_zones(text,text,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.automation_email_route(p_run uuid,p_token uuid,p_node text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT to_jsonb(s) FROM private.automation_runs r
  JOIN public.workflow_versions v ON v.organization_id=r.organization_id AND v.id=r.version_id AND v.workflow_id=r.workflow_id
  CROSS JOIN LATERAL jsonb_array_elements(v.graph->'nodes') n
  CROSS JOIN LATERAL private.automation_email_choices(r.organization_id,v.published_by) s
  WHERE r.id=p_run AND r.lease_token=p_token AND r.leased_until>clock_timestamp() AND r.current_node_id=p_node
    AND r.status IN ('queued','held','waiting') AND NOT r.workflow_paused AND r.contact_type='lead'
    AND n->>'id'=p_node AND n->>'type'='send_email' AND n#>>'{config,sender_id}'=s.id::text
$$;
REVOKE ALL ON FUNCTION public.automation_email_route(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.automation_email_route(uuid,uuid,text) TO service_role;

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
    SELECT e.id,e.from_email,e.reply_to,e.transport,e.is_own FROM private.automation_email_choices(org,auth.uid()) e
    WHERE p_template_id IS NULL AND (p_sender_id IS NULL OR e.id=p_sender_id) AND p_type IS DISTINCT FROM 'sms'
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
    SELECT FROM private.automation_email_choices(p_org,p_actor) sender WHERE sender.id::text=cfg->>'sender_id'
  ) THEN RETURN 'Choose a connected, authorized email sender.'; END IF;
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

CREATE OR REPLACE FUNCTION public.automation_message_timezone(p_run uuid,p_channel text,p_recipient text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE wanted text; zones text[]; org uuid;
BEGIN
  IF p_channel='sms' THEN
    BEGIN wanted:=private.affinity_phone(p_recipient); EXCEPTION WHEN invalid_parameter_value THEN RETURN NULL; END;
  ELSIF p_channel='email' THEN wanted:=lower(btrim(p_recipient)); ELSE RETURN NULL; END IF;
  SELECT r.organization_id,private.automation_crm_zones(l.state,l.phone,f.timezone_name) INTO org,zones
  FROM private.automation_runs r JOIN public.leads l ON l.organization_id=r.organization_id AND l.id=r.contact_id
  LEFT JOIN private.automation_recipient_facts f ON f.organization_id=r.organization_id AND f.contact_id=r.contact_id
    AND f.contact_type='lead' AND f.channel=p_channel AND f.destination=wanted AND f.valid_until>clock_timestamp()
  WHERE r.id=p_run AND r.contact_type='lead' AND wanted=CASE WHEN p_channel='sms' THEN private.affinity_phone(l.phone) ELSE lower(btrim(l.email)) END;
  IF org IS NULL THEN RETURN NULL; END IF;
  -- The message formatter includes the timezone abbreviation, even when using the agency's appointment time.
  IF cardinality(zones)=1 THEN RETURN zones[1]; END IF;
  RETURN private.automation_agency_time_zone(org);
END $$;

CREATE OR REPLACE FUNCTION private.automation_project_message(m private.automation_messages) RETURNS boolean
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE sms public.sms_dispatches; mailbox_status text := CASE m.state WHEN 'accepted' THEN 'sent' ELSE m.state END;
BEGIN
  IF m.channel='email' THEN
    INSERT INTO public.contact_emails(organization_id,contact_id,owner_user_id,connection_id,provider,direction,
      external_message_id,internet_message_id,from_email,to_emails,subject,body_text,sent_at,delivery_status,automation_message_id)
    VALUES(m.organization_id,m.contact_id,m.owner_id,m.connection_id,coalesce(m.email_transport,'resend'), 'outbound',CASE WHEN m.email_transport='google' THEN substr(m.provider_id,length('gmail:'||m.connection_id::text||':')+1) ELSE m.provider_id END,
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
