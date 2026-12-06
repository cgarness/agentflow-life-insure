BEGIN;
SET LOCAL lock_timeout = '5s';

DO $guard$
BEGIN
  IF EXISTS (SELECT FROM (VALUES
    ('private.automation_block_fields(text,jsonb)'::regprocedure,'4204622ec7fbdba87baa16480c4897c8'),
    ('private.automation_sms_resolution(uuid,jsonb)'::regprocedure,'172cc2bd172ca0cde99e8450485816a5'),
    ('private.automation_channel_issue(uuid,uuid,jsonb)'::regprocedure,'a0b122ab0644f5854955707783ef6436')) expected(oid,hash)
    LEFT JOIN pg_catalog.pg_proc f ON f.oid=expected.oid WHERE md5(f.prosrc) IS DISTINCT FROM expected.hash) THEN
    RAISE EXCEPTION 'Unexpected workflow authoring definitions. Review the installed versions.';
  END IF;
END $guard$;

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
  WHEN p_version='4'::jsonb AND p_type='send_sms' THEN ARRAY['body','purpose','template_id','sender_mode','sender_number_id']
  WHEN p_version='3'::jsonb AND p_type='send_sms' THEN ARRAY['body','purpose','template_id']
  WHEN p_version='2'::jsonb THEN CASE p_type
    WHEN 'send_sms' THEN ARRAY['body','template_id'] END END
$$;

CREATE OR REPLACE FUNCTION private.automation_sms_resolution(p_org uuid,p_node jsonb)
RETURNS TABLE(purpose text,basis text,template_id uuid,template_hash text)
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT choice, CASE WHEN choice='campaign' THEN 'campaign' WHEN choice IS NOT NULL THEN 'author' END, NULL::uuid, NULL::text
  FROM (SELECT CASE WHEN p_node->'version' IN ('3'::jsonb,'4'::jsonb) AND NOT (p_node->'config' ? 'purpose') THEN 'campaign'
    WHEN p_node->'version' IN ('1'::jsonb,'3'::jsonb,'4'::jsonb) AND p_node#>>'{config,purpose}' IN ('informational','marketing')
    THEN p_node#>>'{config,purpose}' END AS choice) resolved
$$;

CREATE OR REPLACE FUNCTION private.automation_channel_issue(p_org uuid,p_actor uuid,p_node jsonb) RETURNS text
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE cfg jsonb:=p_node->'config'; channel text;
BEGIN
  IF p_node->>'type'='send_email' THEN channel:='email';
  ELSIF p_node->>'type'='send_sms' THEN channel:='sms';
  ELSE RETURN NULL; END IF;
  -- Drafts may be incomplete. Review and publication use this same validation.
  IF channel='sms' AND p_node->'version'='4'::jsonb THEN
    IF coalesce(cfg->>'sender_mode','') NOT IN ('automatic','local_presence','specific') THEN
      RETURN 'From number needs a selection.';
    ELSIF cfg->>'sender_mode'='specific' THEN
      IF jsonb_typeof(cfg->'sender_number_id') IS DISTINCT FROM 'string'
          OR cfg->>'sender_number_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RETURN 'From number must be a text-ready agency number.';
      END IF;
      IF NOT EXISTS (SELECT FROM private.workflow_sms_sender_pool(p_org) n
          WHERE n.id=(cfg->>'sender_number_id')::uuid) THEN
        RETURN 'From number is unavailable. Choose a text-ready agency number.';
      END IF;
    ELSIF cfg ? 'sender_number_id' THEN
      RETURN 'From number can include a number ID only for a specific sending number.';
    END IF;
  END IF;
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

-- The author and agency are derived from the authenticated, non-impersonating session.
-- Return only display fields. Resolve an eligible saved selection even when it is on another page.
CREATE FUNCTION public.automation_sms_sender_options(p_offset integer DEFAULT 0,p_selected_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE org uuid:=public.get_org_id(); result jsonb;
BEGIN
  IF (private.automation_can_author(org) AND private.automation_builder_visible(org)) IS NOT TRUE THEN
    RAISE EXCEPTION 'Automation management unavailable' USING ERRCODE='42501';
  END IF;
  IF p_offset IS NULL OR p_offset<0 THEN
    RAISE EXCEPTION 'Invalid sending number offset' USING ERRCODE='22023';
  END IF;
  WITH choices AS MATERIALIZED (
    SELECT n.id,n.phone_number,n.friendly_name FROM private.workflow_sms_sender_pool(org) n
  ), page AS (
    SELECT c.* FROM choices c ORDER BY c.friendly_name NULLS LAST,c.phone_number,c.id OFFSET p_offset LIMIT 51
  ), page_items AS (
    SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.friendly_name NULLS LAST,p.phone_number,p.id),'[]'::jsonb) AS items FROM page p
  )
  SELECT jsonb_build_object('items',items - 50,'more',jsonb_array_length(items)>50,
    'selected',(SELECT to_jsonb(c) FROM choices c WHERE c.id=p_selected_id))
    INTO result FROM page_items;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.automation_sms_sender_options(integer,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.automation_sms_sender_options(integer,uuid) TO authenticated;

COMMIT;
