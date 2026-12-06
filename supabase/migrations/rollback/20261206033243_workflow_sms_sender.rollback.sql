BEGIN;
SET LOCAL lock_timeout = '5s';

-- Stop new publication/enrollment before rollback. Existing receipts and
-- historical definitions are preserved. Restore an earlier published workflow
-- version and drain or stop any run that still needs the v4 sender resolver.
DO $guard$
BEGIN
  IF EXISTS (
    SELECT FROM public.workflow_versions v WHERE EXISTS (
      SELECT FROM jsonb_array_elements(v.graph->'nodes') AS n WHERE n->>'type'='send_sms' AND n->>'version'='4'
    ) AND (EXISTS (SELECT FROM public.workflows w WHERE w.organization_id=v.organization_id AND w.automation_version_id=v.id)
      OR EXISTS (SELECT FROM private.automation_runs r WHERE r.organization_id=v.organization_id AND r.version_id=v.id
        AND r.status IN ('queued','waiting','held','unknown')))
  ) OR EXISTS (SELECT FROM public.sms_dispatches WHERE automation_sms_authorization ? 'sender_mode'
         AND state IN ('prepared','attempting','uncertain')) THEN
    RAISE EXCEPTION 'Restore published workflows and resolve outstanding v4 workflow SMS before rolling back.';
  END IF;
END $guard$;

-- Apply narrow changes to the existing service-only entry points and the final
-- admission trigger. Check the complete installed body before and after each edit.
DO $install$
DECLARE signature regprocedure; definition text;
BEGIN
  signature:='public.automation_sms_authorization(uuid,uuid,uuid,text,text,text,text)'::regprocedure;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM '6b9b343e24ecc8f4d0e7ab01c2d8a708' THEN
    RAISE EXCEPTION 'Unexpected definition of %. Review before changing workflow sender routing.',signature;
  END IF;
  definition:=pg_get_functiondef(signature);
  definition:=replace(definition,$before$  RETURN coalesce(selection,'{}'::jsonb) || jsonb_build_object('basis',basis,'from_number',sender.phone_number,'sender_id',sender.id,$before$,$after$  RETURN jsonb_build_object('basis',basis,'from_number',sender.phone_number,'sender_id',sender.id,$after$);
  definition:=replace(definition,$before$  mode:=private.affinity_mode(p_org,'sms');
  IF published_step->>'version'='4' THEN
    selection:=private.workflow_sms_sender_choice(p_org,p_recipient,'automation:'||p_run||':'||p_node,published_step->'config');
    IF selection ? 'issue' THEN RETURN selection; END IF;
    SELECT * INTO sender FROM public.phone_numbers WHERE organization_id=p_org AND id=(selection->>'sender_id')::uuid FOR SHARE;
  ELSIF mode IN ('guard_only','enforced') THEN$before$,$after$  mode:=private.affinity_mode(p_org,'sms');
  IF mode IN ('guard_only','enforced') THEN$after$);
  definition:=replace(definition,$before$step->>'version' IN ('3','4') AND step->>'type'='send_sms'$before$,$after$step->>'version'='3' AND step->>'type'='send_sms'$after$);
  definition:=replace(definition,$before$  SELECT v.published_by,s.purpose,step INTO pub,pinned,published_step FROM public.workflow_versions v$before$,$after$  SELECT v.published_by,s.purpose INTO pub,pinned FROM public.workflow_versions v$after$);
  definition:=replace(definition,$before$  published_step jsonb; selection jsonb;
  r private.automation_runs; pub uuid; policy private.automation_sms_route_policies;$before$,$after$  r private.automation_runs; pub uuid; policy private.automation_sms_route_policies;$after$);
  EXECUTE definition;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM '286105d3a849c6dc3fb16b18508d0273' THEN
    RAISE EXCEPTION 'Incomplete workflow sender migration for %.',signature;
  END IF;

  signature:='public.automation_prepare_sms_dispatch(uuid,uuid,uuid,text,text,text,text,text,text,uuid[],text,boolean)'::regprocedure;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM 'de3e7fb1963703e7320ed939811b0536' THEN
    RAISE EXCEPTION 'Unexpected definition of %. Review before changing workflow sender routing.',signature;
  END IF;
  definition:=pg_get_functiondef(signature);
  definition:=replace(definition,$before$  IF authz ? 'sender_mode' THEN
    result:=private.workflow_sms_prepare_sender(p_org,request,p_recipient,p_body,p_hash,p_evidence,r.contact_id,authz,p_bound);
  ELSE
    result:=private.affinity_prepare(p_org,request,p_recipient,p_from,p_body,p_purpose,p_hash,p_evidence,
      NULL,r.contact_id,'lead',NULL,p_bound,NULL,NULL);
  END IF;$before$,$after$  result:=private.affinity_prepare(p_org,request,p_recipient,p_from,p_body,p_purpose,p_hash,p_evidence,
    NULL,r.contact_id,'lead',NULL,p_bound,NULL,NULL);$after$);
  EXECUTE definition;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM '8eeddfdcd87b504e60413cb90f59b5ee' THEN
    RAISE EXCEPTION 'Incomplete workflow sender migration for %.',signature;
  END IF;

  signature:='private.automation_sms_start_check()'::regprocedure;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM '0f38aa26cecb72edf005a27059af466d' THEN
    RAISE EXCEPTION 'Unexpected definition of %. Review before changing workflow sender routing.',signature;
  END IF;
  definition:=pg_get_functiondef(signature);
  definition:=replace(definition,$before$  IF step_version NOT IN ('3','4') OR step_version IS NULL THEN$before$,$after$  IF step_version IS DISTINCT FROM '3' THEN$after$);
  EXECUTE definition;
  IF (SELECT md5(prosrc) FROM pg_catalog.pg_proc WHERE oid=signature) IS DISTINCT FROM 'f72e5ab99ba4d2f508520b7f1e91e73f' THEN
    RAISE EXCEPTION 'Incomplete workflow sender migration for %.',signature;
  END IF;

END $install$;

DROP FUNCTION private.workflow_sms_prepare_sender(uuid,text,text,text,text,uuid[],uuid,jsonb,boolean);
DROP FUNCTION private.workflow_sms_sender_choice(uuid,text,text,jsonb);
DROP FUNCTION private.workflow_sms_sender_pool(uuid);
DROP INDEX public.workflow_sms_conversation_sender;
COMMIT;
