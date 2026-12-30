-- Item 09. Read guards only. Each path must be safe independently of policy order.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = pg_catalog, public;

-- Reject an unexpected upstream definition instead of replacing a newer control.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT FROM (VALUES
      ('public.messages'::regclass,'messages_select',true,'9487a015e08548797c981a4eba3e104c'),
      ('public.messages','ordinary_sms_contact_scope',false,'6fda90bc99a6211a13d2f90ab070235a'),
      ('public.messages','automation_sms_contact_scope',false,'9566961bcfe173c9c99b9f353932c8ab'),
      ('public.contact_activities','contact_activities_select_org_scoped',true,'1bad65919e218d5cf97a83e68e6d2c3d'),
      ('public.contact_activities','sms_activity_contact_scope',false,'93a0a885178551fbecc0b6fbcfeb585f'),
      ('public.notifications','notifications_select',true,'a0a3e3879417fc2eba6784548a9b07c4'),
      ('public.notifications','communications_agreement_access',false,'7a6e01d33554e2104e613134e12081d8'),
      ('public.notifications','inbound_sms_notification_scope',false,'6aa83cc45faa3128f27aa118823ce7a2'),
      ('public.contact_history_events','contact_history_events_select',true,'16e3df7111f7cf0313ff219d9615bd21')
    ) required(rel,policy,permissive,expected)
    WHERE NOT EXISTS (
      SELECT FROM pg_catalog.pg_policy p JOIN pg_catalog.pg_class c ON p.polrelid=c.oid
      WHERE p.polrelid=required.rel AND p.polname=required.policy AND c.relrowsecurity
        AND p.polcmd='r' AND p.polpermissive=required.permissive
        AND p.polroles=CASE WHEN p.polname IN ('messages_select','notifications_select')
          THEN ARRAY[0::oid] ELSE ARRAY['authenticated'::regrole::oid] END
        AND md5(pg_catalog.pg_get_expr(p.polqual,p.polrelid))=required.expected
    )
  ) OR EXISTS (
    SELECT FROM (VALUES
      ('public.get_contact_history_page(uuid,text,text,text,jsonb,integer)'::regprocedure,'5d0322ac398c3853d283658a1dd4f364'),
      ('public.contact_history_contact_visible(uuid,uuid,text)','e54de7ee647e8ab4bc91f53e3d9f3f43'),
      ('public.contact_history_event_visible(public.contact_history_events)','80abf6e82b7fc8468f33235ffbbdc759'),
      ('private.sms_preview_visible(uuid,uuid,text)','1c83010d22fdb873d066e7b3d136f932')
    ) required(fn,expected) JOIN pg_catalog.pg_proc p ON p.oid=required.fn
    WHERE p.prosecdef OR p.provolatile<>'s' OR p.proconfig IS DISTINCT FROM ARRAY['search_path=""']
      OR md5(p.prosrc)<>required.expected OR NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
  ) OR has_schema_privilege('authenticated','private','USAGE') THEN
    RAISE EXCEPTION 'Unexpected session read policies, privileges or history definitions';
  END IF;
END $preflight$;

-- PostgREST uses the composite claim. Older SQL callers can also supply a
-- scalar subject. Never parse a malformed UUID or accept conflicting subjects.
-- Called once per statement from a policy, including the restricted affinity reader.
CREATE FUNCTION private.sms_read_identity(require_agency boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE
  claims jsonb := auth.jwt();
  subject text := claims->>'sub';
  agency text := claims->'app_metadata'->>'organization_id';
  scalar_sub text := nullif(current_setting('request.jwt.claim.sub',true),'');
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
BEGIN
  IF claims->>'role' IS DISTINCT FROM 'authenticated'
     OR coalesce(subject,'') COLLATE "C" !~ uuid_pattern
     OR coalesce(scalar_sub,subject) IS DISTINCT FROM subject THEN RETURN false; END IF;
  IF auth.uid()::text IS DISTINCT FROM subject THEN RETURN false; END IF;
  IF require_agency IS FALSE THEN RETURN true; END IF;
  IF coalesce(agency,'') COLLATE "C" !~ uuid_pattern
     OR coalesce(claims->>'is_super_admin','false') NOT IN ('true','false')
     OR agency IS DISTINCT FROM (nullif(current_setting('request.jwt.claims',true),'')::jsonb
                                    ->'app_metadata'->>'organization_id') THEN RETURN false; END IF;
  RETURN agency IS NOT DISTINCT FROM public.get_user_org_id()::text;
END $$;
REVOKE ALL ON FUNCTION private.sms_read_identity(boolean) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION private.sms_read_identity(boolean) TO authenticated;

-- The two existing permissive policies also run for anon. Keep those roles
-- and the original organization/recipient conditions. The uncorrelated CASE
-- protects the UUID cast without requiring access to the private schema.
ALTER POLICY messages_select ON public.messages USING (
  organization_id = (SELECT CASE WHEN coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
    auth.jwt()->>'sub','') COLLATE "C" ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    THEN public.get_user_org_id() END)
);
ALTER POLICY notifications_select ON public.notifications USING (
  (organization_id,user_id) = (SELECT CASE WHEN valid THEN public.get_user_org_id() END,
                                      CASE WHEN valid THEN auth.uid() END
    FROM (SELECT coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
      auth.jwt()->>'sub','') COLLATE "C" ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' AS valid) s)
);

-- Automated reads still depend on the existing server-side viewer and session
-- cutover. Only guard malformed subjects and session IDs before that predicate is invoked.
ALTER POLICY automation_sms_contact_scope ON public.messages USING (
  CASE WHEN automation_message_id IS NULL THEN true
       WHEN (SELECT private.sms_read_identity(false)
                    AND coalesce(auth.jwt()->>'session_id','') COLLATE "C"
                        ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$')
         THEN private.automation_history_visible(organization_id,contact_id)
       ELSE false END
);

-- Reuse the original typed, RLS-bound parent predicate. No per-row fallback
-- to profiles when the agency claim is missing. Never infer a present ID's type.
ALTER POLICY ordinary_sms_contact_scope ON public.messages USING (
  CASE WHEN automation_message_id IS NOT NULL THEN true
       WHEN NOT (SELECT private.sms_read_identity(true)) THEN false
       WHEN contact_id IS NOT NULL THEN private.sms_preview_visible(organization_id,contact_id,contact_type)
       WHEN contact_type IS NULL OR contact_type='lead'
         THEN private.sms_preview_visible(organization_id,lead_id,'lead')
       ELSE false END
);

-- For valid sessions preserve the same-agency and legacy NULL-org activity
-- policy, including non-SMS notes. No fallback to a different tenant.
ALTER POLICY contact_activities_select_org_scoped ON public.contact_activities USING (
  (SELECT private.sms_read_identity(true))
  AND (organization_id = (SELECT CASE WHEN private.sms_read_identity(true) THEN public.get_user_org_id() END)
       OR organization_id IS NULL)
);
ALTER POLICY sms_activity_contact_scope ON public.contact_activities USING (
  CASE WHEN activity_type IS DISTINCT FROM 'sms' THEN true
       WHEN (SELECT private.sms_read_identity(true))
         THEN private.sms_preview_visible(organization_id,contact_id,contact_type)
       ELSE false END
);

-- Keep unrelated notifications available under the existing owner and agreement rules.
ALTER POLICY communications_agreement_access ON public.notifications USING (
  (SELECT CASE WHEN private.sms_read_identity(false) THEN public.has_my_communications_agreement() ELSE false END)
);
ALTER POLICY inbound_sms_notification_scope ON public.notifications USING (
  CASE WHEN type IS DISTINCT FROM 'inbound_sms' THEN true
       WHEN (SELECT private.sms_read_identity(true)) THEN
         user_id=auth.uid() AND private.sms_preview_visible(
           organization_id,
           CASE WHEN (metadata->>'contact_id') COLLATE "C"
             ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
           THEN (metadata->>'contact_id')::uuid END,
           metadata->>'contact_type')
       ELSE false END
);

-- History merges calls, email, notes and events. A stale role may still be
-- accepted by a source table. Require a refresh before reading any such page.
-- Throw on invalid identity so the converted-lead event fallback cannot run.
CREATE OR REPLACE FUNCTION public.contact_history_contact_visible(p_org uuid,p_id uuid,p_type text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE
  claims jsonb := auth.jwt();
  subject text := claims->>'sub';
  agency text := claims->'app_metadata'->>'organization_id';
  actor_role text := claims->'app_metadata'->>'role';
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
BEGIN
  IF claims->>'role' IS DISTINCT FROM 'authenticated'
     OR coalesce(subject,'') COLLATE "C" !~ uuid_pattern
     OR coalesce(agency,'') COLLATE "C" !~ uuid_pattern
     OR coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),subject) IS DISTINCT FROM subject
     OR claims IS DISTINCT FROM nullif(current_setting('request.jwt.claims',true),'')::jsonb
     OR coalesce(claims->>'is_super_admin','false') NOT IN ('true','false') THEN
    RAISE EXCEPTION 'Contact history unavailable for this scope' USING ERRCODE='42501';
  END IF;
  IF p_org::text IS DISTINCT FROM agency THEN RETURN false; END IF;
  IF auth.uid()::text IS DISTINCT FROM subject OR NOT EXISTS (
    SELECT FROM public.profiles p WHERE p.id=subject::uuid AND p.organization_id=p_org
      AND p.status='Active' AND p.role=actor_role
      AND (NOT public.is_super_admin() OR p.is_super_admin IS TRUE)
  ) THEN
    RAISE EXCEPTION 'Contact history unavailable for this scope' USING ERRCODE='42501';
  END IF;
  RETURN CASE p_type
    WHEN 'lead' THEN EXISTS (SELECT FROM public.leads WHERE id=p_id AND organization_id=p_org)
    WHEN 'client' THEN EXISTS (SELECT FROM public.clients WHERE id=p_id AND organization_id=p_org)
    WHEN 'recruit' THEN EXISTS (SELECT FROM public.recruits WHERE id=p_id AND organization_id=p_org)
    ELSE false END;
END $$;

-- Validate the session before the original event, alias and source checks.
CREATE OR REPLACE FUNCTION public.contact_history_event_visible(p_event public.contact_history_events)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE v_contact_visible boolean; v_source_visible boolean := false;
BEGIN
 v_contact_visible := public.contact_history_contact_visible(p_event.organization_id,p_event.contact_id,p_event.contact_type);
 IF auth.uid() IS NULL OR p_event.organization_id IS DISTINCT FROM public.get_org_id() THEN RETURN false; END IF;
 IF NOT v_contact_visible AND p_event.contact_type='lead' THEN
  SELECT EXISTS(SELECT 1 FROM public.clients c WHERE c.lead_id=p_event.contact_id AND c.organization_id=p_event.organization_id)
   INTO v_contact_visible;
 END IF;
 IF NOT coalesce(v_contact_visible,false) THEN RETURN false; END IF;
 -- Deleted-source history is a minimal tombstone, limited to involved users or same-org admins.
 IF p_event.action='deleted' THEN
  RETURN auth.uid()=ANY(p_event.access_ids) OR EXISTS(SELECT 1 FROM public.profiles p
   WHERE p.id=auth.uid() AND p.organization_id=p_event.organization_id AND p.role IN ('Admin','Super Admin'));
 END IF;
 CASE p_event.source_table
  WHEN 'appointments' THEN SELECT EXISTS(SELECT 1 FROM public.appointments WHERE id=p_event.source_id AND organization_id=p_event.organization_id) INTO v_source_visible;
  WHEN 'tasks' THEN SELECT EXISTS(SELECT 1 FROM public.tasks WHERE id=p_event.source_id AND organization_id=p_event.organization_id) INTO v_source_visible;
  WHEN 'contact_notes' THEN SELECT EXISTS(SELECT 1 FROM public.contact_notes WHERE id=p_event.source_id AND organization_id=p_event.organization_id) INTO v_source_visible;
  WHEN 'campaign_leads' THEN SELECT EXISTS(SELECT 1 FROM public.campaign_leads WHERE id=p_event.source_id AND organization_id=p_event.organization_id) INTO v_source_visible;
  WHEN 'leads' THEN v_source_visible := v_contact_visible;
  WHEN 'clients' THEN v_source_visible := v_contact_visible;
  WHEN 'recruits' THEN v_source_visible := v_contact_visible;
  ELSE RETURN false;
 END CASE;
 RETURN coalesce(v_source_visible,false);
END $$;

-- Resolve identity after validation. Preserve paging, source filters and cursor binding.
CREATE OR REPLACE FUNCTION public.get_contact_history_page(p_contact_id uuid,p_contact_type text,
 p_mode text,p_filter text DEFAULT 'all',p_cursor jsonb DEFAULT NULL,p_page_size integer DEFAULT 30)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
 v_agency text := auth.jwt()->'app_metadata'->>'organization_id';
 v_org uuid; v_viewer uuid;
 v_limit integer := least(greatest(coalesce(p_page_size,30),1),100);
 v_cutoff timestamptz := statement_timestamp(); v_before timestamptz := 'infinity';
 v_key text := ''; v_alias uuid; v_rows jsonb := '[]'; v_page jsonb; v_last jsonb;
 v_more boolean; v_source record; v_sql text; v_part jsonb; v_changed boolean; v_fields text;
BEGIN
 IF coalesce(v_agency,'') COLLATE "C" !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
   RAISE EXCEPTION 'Contact history unavailable for this scope' USING ERRCODE='42501';
 END IF;
 v_org := v_agency::uuid;
 IF p_mode NOT IN ('conversation','activity') OR p_filter NOT IN ('all','call','sms','email')
    OR p_mode IS NULL OR p_filter IS NULL OR
    NOT coalesce(public.contact_history_contact_visible(v_org,p_contact_id,p_contact_type),false) THEN
   RAISE EXCEPTION 'Contact history unavailable for this scope' USING ERRCODE='42501';
 END IF;
 v_viewer := auth.uid();
 IF p_contact_type='client' THEN
   SELECT lead_id INTO v_alias FROM public.clients WHERE id=p_contact_id AND organization_id=v_org;
 END IF;
 IF p_cursor IS NOT NULL THEN
   IF (p_cursor->>'version') IS DISTINCT FROM '1' OR (p_cursor->>'viewer') IS DISTINCT FROM v_viewer::text
    OR (p_cursor->>'org') IS DISTINCT FROM v_org::text OR (p_cursor->>'contact') IS DISTINCT FROM p_contact_id::text
    OR (p_cursor->>'type') IS DISTINCT FROM p_contact_type OR (p_cursor->>'mode') IS DISTINCT FROM p_mode
    OR (p_cursor->>'filter') IS DISTINCT FROM p_filter OR (p_cursor->>'alias') IS DISTINCT FROM coalesce(v_alias::text,'')
    OR p_cursor->>'cutoff' IS NULL OR p_cursor->>'time' IS NULL OR p_cursor->>'key' IS NULL THEN
    RAISE EXCEPTION 'History changed; refresh to continue' USING ERRCODE='22023';
   END IF;
   v_cutoff := (p_cursor->>'cutoff')::timestamptz;
   v_before := (p_cursor->>'time')::timestamptz; v_key := p_cursor->>'key';
   IF v_cutoff > statement_timestamp() OR v_cutoff < statement_timestamp()-interval '1 hour' THEN
    RAISE EXCEPTION 'History changed; refresh to continue' USING ERRCODE='22023';
   END IF;
 END IF;
 -- Each source is bounded BEFORE merging. One global cursor, including the source-qualified id.
 FOR v_source IN SELECT * FROM (VALUES
 ('calls','call','coalesce(s.started_at,s.created_at)',
  '(s.contact_id=$2 AND (s.contact_type=$3 OR s.contact_type IS NULL)) OR ($3=''lead'' AND s.lead_id=$2)',
  'id,direction,duration,disposition_id,disposition_name,started_at,created_at,ended_at,caller_id_used,contact_phone,status,outcome,is_missed,missed_reason,agent_id,answered_by_agent_id,routed_agent_ids,missed_for_agent_id,voicemail_id,notes,campaign_id,recording_url,recording_storage_path',true),
 ('messages','sms','coalesce(s.sent_at,s.created_at)',
  '(s.contact_id=$2 AND (s.contact_type=$3 OR s.contact_type IS NULL)) OR ($3=''lead'' AND s.contact_id IS NULL AND s.lead_id=$2)',
  'id,direction,body,sent_at,created_at,from_number,to_number,status,created_by',false),
 ('contact_emails','email','coalesce(CASE WHEN s.direction IN (''inbound'',''incoming'') THEN s.received_at ELSE s.sent_at END,s.created_at)',
  's.contact_id=$2','id,direction,subject,body_text,body_html,from_email,to_emails,cc_emails,bcc_emails,delivery_status,sent_at,received_at,created_at,owner_user_id',true),
 ('contact_activities','legacy','s.created_at','s.contact_id=$2 AND s.contact_type=$3',
  'id,created_at,activity_type,description,agent_id,metadata',false)
 ) AS spec(tab,kind,clock,relation,fields,has_updated)
 LOOP
  IF (v_source.kind='legacy' AND p_mode<>'activity') OR
     (v_source.kind<>'legacy' AND p_filter<>'all' AND p_filter<>v_source.kind) THEN CONTINUE; END IF;
  IF v_source.kind='legacy' THEN
   v_source.relation:=v_source.relation||' AND NOT (s.activity_type IN (''call'',''disposition'') AND EXISTS (SELECT 1 FROM public.calls c WHERE c.organization_id=$1 AND c.id::text=s.metadata->>''call_id'' AND c.contact_id=$2 AND (c.contact_type=$3 OR c.contact_type IS NULL)))';
  END IF;
  -- A correction to a previously available source invalidates paging, rather than skipping it.
  IF p_cursor IS NOT NULL AND v_source.has_updated THEN
   EXECUTE format('SELECT EXISTS(SELECT 1 FROM public.%I s WHERE s.organization_id=$1 AND (%s) AND s.created_at<=$4 AND s.updated_at>$4)',v_source.tab,v_source.relation)
    INTO v_changed USING v_org,p_contact_id,p_contact_type,v_cutoff;
   IF v_changed THEN RAISE EXCEPTION 'History changed; refresh to continue' USING ERRCODE='22023'; END IF;
  END IF;
  IF p_mode='activity' AND v_source.kind='sms' THEN v_source.fields:='id,direction,status,created_by'; END IF;
  IF p_mode='activity' AND v_source.kind='email' THEN v_source.fields:='id,direction,delivery_status'; END IF;
  IF p_mode='activity' AND v_source.kind='call' THEN v_source.fields:='id,direction,duration,disposition_id,disposition_name,status,outcome,is_missed,missed_reason,agent_id,answered_by_agent_id,routed_agent_ids,voicemail_id'; END IF;
  SELECT string_agg(format('s.%I',k),',') INTO v_fields FROM unnest(string_to_array(v_source.fields,',')) k;
  v_sql := format('SELECT coalesce(jsonb_agg(to_jsonb(q)),''[]''::jsonb) FROM (
   SELECT %s AS event_time, %L||s.id::text AS event_key,%L::text AS kind,
    (SELECT to_jsonb(projected) FROM (SELECT %s) projected) AS payload
   FROM public.%I s WHERE s.organization_id=$1 AND (%s)
    AND (s.created_at IS NULL OR s.created_at<=$4) AND coalesce(%s,''-infinity''::timestamptz)<=$4
    AND (coalesce(%s,''-infinity''::timestamptz),%L||s.id::text)<($5,$6)
   ORDER BY coalesce(%s,''-infinity''::timestamptz) DESC,(%L||s.id::text) COLLATE "C" DESC LIMIT $7) q',
   v_source.clock,v_source.kind||':',v_source.kind,v_fields,v_source.tab,v_source.relation,
   v_source.clock,v_source.clock,v_source.kind||':',v_source.clock,v_source.kind||':');
  -- First page uses a high key with infinity time; subsequent keys are source-qualified UUIDs.
  EXECUTE v_sql INTO v_part USING v_org,p_contact_id,p_contact_type,v_cutoff,v_before,v_key,v_limit+1;
  v_rows := v_rows || v_part;
 END LOOP;
 IF p_mode='activity' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(o)),'[]') INTO v_part FROM
   public.contact_history_operational_page(v_org,p_contact_id,p_contact_type,v_cutoff,v_before,v_key,v_limit+1) o;
  v_rows := v_rows||v_part;
 END IF;
 SELECT coalesce(jsonb_agg(x ORDER BY coalesce((x->>'event_time')::timestamptz,'-infinity') DESC,(x->>'event_key') COLLATE "C" DESC),'[]')
 INTO v_rows FROM (SELECT value x FROM jsonb_array_elements(v_rows)
 ORDER BY coalesce((value->>'event_time')::timestamptz,'-infinity') DESC,(value->>'event_key') COLLATE "C" DESC LIMIT v_limit+1) s;
 v_more := jsonb_array_length(v_rows)>v_limit;
 SELECT coalesce(jsonb_agg(value ORDER BY ord),'[]') INTO v_page
 FROM jsonb_array_elements(v_rows) WITH ORDINALITY e(value,ord) WHERE ord<=v_limit;
 v_last := v_page->(jsonb_array_length(v_page)-1);
 RETURN jsonb_build_object('items',v_page,'hasMore',v_more,'nextCursor',CASE WHEN v_more THEN
 jsonb_build_object('version',1,'viewer',v_viewer,'org',v_org,'contact',p_contact_id,'type',p_contact_type,
 'mode',p_mode,'filter',p_filter,'alias',coalesce(v_alias::text,''),'cutoff',v_cutoff,
 'time',coalesce(v_last->>'event_time','-infinity'),'key',v_last->>'event_key') ELSE NULL END) || public.contact_history_capture_info();
END $$;
