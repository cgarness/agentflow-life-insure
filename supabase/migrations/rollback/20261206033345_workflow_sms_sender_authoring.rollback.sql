BEGIN;
SET LOCAL lock_timeout = '5s';

DO $guard$
BEGIN
  IF EXISTS (SELECT FROM (VALUES
    ('private.automation_block_fields(text,jsonb)'::regprocedure,'f169fad2fb4d20d8618e083d2ae2ac3d'),
    ('private.automation_sms_resolution(uuid,jsonb)'::regprocedure,'202bdacb4b679a222440ef616bb96b14'),
    ('private.automation_channel_issue(uuid,uuid,jsonb)'::regprocedure,'38829dfb134273648ce9b0df38995c72')) expected(oid,hash)
    LEFT JOIN pg_catalog.pg_proc f ON f.oid=expected.oid WHERE md5(f.prosrc) IS DISTINCT FROM expected.hash) THEN
    RAISE EXCEPTION 'Unexpected workflow authoring definitions. Review the installed versions.';
  END IF;
END $guard$;

-- A downgrade must not strand a saved draft, published graph or queued run.
-- Once v4 has been published, keep its history and use a forward repair.
LOCK TABLE public.workflows,public.workflow_versions IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
  IF EXISTS (SELECT FROM public.workflows WHERE automation_graph @? '$.nodes[*] ? (@.type == "send_sms" && @.version == 4)')
     OR EXISTS (SELECT FROM public.workflow_versions WHERE graph @? '$.nodes[*] ? (@.type == "send_sms" && @.version == 4)') THEN
    RAISE EXCEPTION 'A saved or published workflow uses the SMS sender selector. Review affected workflows before rollback.';
  END IF;
END $guard$;

DROP FUNCTION public.automation_sms_sender_options(integer,uuid);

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

COMMIT;
