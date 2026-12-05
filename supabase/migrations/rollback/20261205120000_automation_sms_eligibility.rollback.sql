BEGIN;
-- Retain purpose pins and optional mappings as audit history. Closed controls
-- keep agencies without a website mapping away from older website-only workers.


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

-- Keep dispatch authorization snapshots and independent receipt/refusal history.
-- Reinstall the reviewed forward file after verifying the retained table definitions;
-- that file recreates the disabled API/selector and accepts these retained tables.
CREATE OR REPLACE FUNCTION private.automation_sms_start_check() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE step_version text;
BEGIN
  SELECT step->>'version' INTO step_version FROM private.automation_runs r
    JOIN public.workflow_versions v ON v.organization_id=r.organization_id AND v.id=r.version_id AND v.workflow_id=r.workflow_id
    CROSS JOIN LATERAL jsonb_array_elements(v.graph->'nodes') step
    WHERE r.organization_id=NEW.organization_id AND NEW.request_key='automation:'||r.id::text||':'||(step->>'id')
      AND step->>'type'='send_sms';
  IF NOT FOUND OR step_version='3' OR NEW.automation_sms_basis IS NOT NULL THEN
    RAISE EXCEPTION 'automation_sms_issue:The published SMS permission rules require a compatible worker.';
  END IF;
  PERFORM private.affinity_lock(NEW.organization_id,NEW.phone_e164);
  IF private.automation_sms_refused(NEW.organization_id,NEW.phone_e164,NEW.purpose,
    (SELECT campaign_sid FROM public.a2p_registrations WHERE organization_id=NEW.organization_id)) THEN
    RAISE EXCEPTION 'automation_sms_issue:skip:The recipient declined % text messages.',NEW.purpose;
  END IF;
  RETURN NEW;
END $$;
DROP FUNCTION public.sms_pending_website_suppressions();
DROP FUNCTION public.automation_prepare_sms_dispatch(uuid,uuid,uuid,text,text,text,text,text,text,uuid[],text,boolean);
DROP FUNCTION public.automation_sms_authorization(uuid,uuid,uuid,text,text,text,text);
DROP FUNCTION private.affinity_prepare_original(uuid,text,text,text,text,text,text,uuid[],uuid,uuid,text,uuid);
ALTER FUNCTION private.automation_website_sms_prepare(uuid,text,text,text,text,text,text,uuid[],uuid,uuid,text,uuid)
  RENAME TO affinity_prepare_original;
DROP TABLE private.automation_sms_preparations;
DO $restore$
DECLARE src text; restored text;
BEGIN
  SELECT pg_get_functiondef('public.automation_begin_message(uuid,uuid,text,text,text,text,text,text,text)'::regprocedure) INTO src;
  restored:=replace(src,E'  IF p_channel=\'sms\' THEN PERFORM private.affinity_lock(r.organization_id,p_recipient); END IF;\n','');
  IF restored=src THEN RAISE EXCEPTION 'Unexpected automation_begin_message definition.'; END IF;
  EXECUTE restored;
  SELECT pg_get_functiondef('public.automation_message_check(uuid,uuid,text)'::regprocedure) INTO src;
  restored:=replace(src,$new$    IF communication_issue IS NOT NULL THEN RETURN communication_issue; END IF;
    IF destination IS NOT NULL AND private.sms_recipient_guard(r.organization_id,destination) THEN
      RETURN private.automation_communication_issue(r.organization_id,publisher,'sms',destination);
    END IF;$new$,$old$    IF communication_issue IS NOT NULL OR (destination IS NOT NULL AND private.sms_recipient_guard(r.organization_id,destination)) THEN
      RETURN 'skip:Not retried: the lead can no longer receive this message';
    END IF;$old$);
  IF restored=src THEN RAISE EXCEPTION 'Unexpected automation_message_check definition.'; END IF;
  EXECUTE restored;
END $restore$;

-- Refuse drift before replacing any authoring function.
DO $check$
BEGIN
  IF EXISTS (SELECT FROM (VALUES
    ('private.automation_block_fields(text,jsonb)'::regprocedure,'4204622ec7fbdba87baa16480c4897c8'),
    ('private.automation_sms_resolution(uuid,jsonb)'::regprocedure,'efc32398102f1f36ebb41d746ed3fb55'),
    ('private.automation_channel_issue(uuid,uuid,jsonb)'::regprocedure,'a0b122ab0644f5854955707783ef6436'),
    ('public.automation_sms_requirements(uuid)'::regprocedure,'8962abdd61a356f2830825e937098f0e')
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
  WHEN p_version='2'::jsonb THEN CASE p_type
    WHEN 'send_sms' THEN ARRAY['body','template_id'] END END
$$;

CREATE OR REPLACE FUNCTION private.automation_sms_resolution(p_org uuid,p_node jsonb)
RETURNS TABLE(purpose text,basis text,template_id uuid,template_hash text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE cfg jsonb:=p_node->'config'; chosen text:=nullif(cfg->>'template_id','');
  authored boolean:=coalesce(p_node->'version','1'::jsonb)='1'::jsonb AND cfg->>'purpose'='marketing'; saved record;
BEGIN
  IF chosen ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT t.id,t.sms_purpose,md5(t.content) AS content_hash INTO saved FROM public.message_templates t
      WHERE t.organization_id=p_org AND t.id=chosen::uuid AND t.type='sms' AND t.scope='agency'
        AND t.sms_purpose IS NOT NULL AND private.automation_saved_message_text(t.content)=cfg->>'body';
    IF FOUND THEN
      RETURN QUERY SELECT CASE WHEN authored THEN 'marketing' ELSE saved.sms_purpose END,
        CASE WHEN authored AND saved.sms_purpose<>'marketing' THEN 'author' ELSE 'saved_message' END,saved.id,saved.content_hash;
      RETURN;
    END IF;
  END IF;
  RETURN QUERY SELECT 'marketing'::text,CASE WHEN authored THEN 'author' ELSE 'custom' END,NULL::uuid,NULL::text;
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

CREATE OR REPLACE FUNCTION public.automation_sms_requirements(p_workflow_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE w public.workflows;
BEGIN
  SELECT * INTO w FROM public.workflows WHERE id=p_workflow_id AND organization_id=public.get_org_id()
    AND private.automation_workflow_access(organization_id,id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Automation unavailable' USING ERRCODE='42501'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('node_id',step.value->>'id','purpose',resolved.purpose,'basis',resolved.basis)),'[]'::jsonb)
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(w.automation_graph->'nodes')='array' THEN w.automation_graph->'nodes' ELSE '[]'::jsonb END) step
    CROSS JOIN LATERAL private.automation_sms_resolution(w.organization_id,step.value) resolved
    WHERE step.value->>'type'='send_sms' AND jsonb_typeof(step.value->'config')='object');
END $$;

COMMIT;
