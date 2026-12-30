-- V1 item 09. Shared phone affinity is still the source of call identity.
-- A visible contact and a matching phone alone cannot authorize an SMS hint.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

DO $$
BEGIN
  IF EXISTS (
    SELECT FROM (VALUES
      ('public.preview_contact_numbers(uuid,text,uuid)'::regprocedure, '2053bf49f44c287382a36e6dbe1e13bc', 'authenticated'),
      ('public.change_contact_number(uuid,text,text,uuid,bigint,text)'::regprocedure, 'be50f66377b0995ead650efa56d0e648', 'authenticated'),
      ('public.contact_number_options(uuid,text)'::regprocedure, '9229f2f125891c5bceed07c600d985aa', 'authenticated'),
      ('public.sms_describe_contact_sender(uuid,uuid,uuid,text,uuid)'::regprocedure, 'a8278748427910381397752071076331', 'service_role')
    ) expected(fn,source_hash,caller)
    JOIN pg_catalog.pg_proc p ON p.oid=expected.fn
    WHERE p.proowner <> 'postgres'::regrole OR NOT p.prosecdef OR md5(p.prosrc) <> expected.source_hash
      OR NOT has_function_privilege(expected.caller,p.oid,'EXECUTE')
      OR EXISTS (
        SELECT FROM pg_catalog.aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
        WHERE a.grantee <> p.proowner AND (a.grantee <> expected.caller::regrole OR a.is_grantable)
      )
  ) OR NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc p
    WHERE p.oid='private.affinity_view(uuid,text,uuid,uuid)'::regprocedure
      AND md5(p.prosrc)='92c9048c2c1250377ec0d2b3349aafe6'
  ) THEN RAISE EXCEPTION 'Unexpected number preview source or grants'; END IF;

  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_roles r
    WHERE rolname='agentflow_affinity_scope' AND NOT rolcanlogin AND NOT rolsuper
      AND NOT rolbypassrls AND rolinherit AND pg_has_role(r.oid,'authenticated','USAGE')
      AND has_schema_privilege(r.oid,'private','USAGE')
      AND NOT has_schema_privilege(r.oid,'private','CREATE')
      AND NOT EXISTS (SELECT FROM pg_catalog.pg_auth_members m WHERE m.member=r.oid
                      AND m.roleid <> 'authenticated'::regrole)
  ) OR EXISTS (
    SELECT FROM pg_catalog.pg_class c
    WHERE c.oid IN ('public.profiles'::regclass,'public.leads'::regclass,'public.clients'::regclass,
                    'public.recruits'::regclass,'public.messages'::regclass)
      AND (NOT c.relrowsecurity OR pg_has_role('agentflow_affinity_scope',c.relowner,'USAGE')
           OR NOT has_table_privilege('agentflow_affinity_scope',c.oid,'SELECT'))
  ) OR NOT EXISTS (
    SELECT FROM pg_catalog.pg_policy WHERE polrelid='public.messages'::regclass
      AND polname='ordinary_sms_contact_scope' AND polcmd='r' AND NOT polpermissive
      AND 'authenticated'::regrole::oid=ANY(polroles)
  ) OR NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc WHERE oid='private.sms_preview_visible(uuid,uuid,text)'::regprocedure
      AND NOT prosecdef AND md5(prosrc)='1c83010d22fdb873d066e7b3d136f932'
  ) THEN RAISE EXCEPTION 'Unexpected SMS visibility role, policies or predicate'; END IF;
END $$;

-- Use the original browser session through the existing restricted owner.
-- The definer that reads private affinity must never decide message visibility.
CREATE FUNCTION private.manual_sms_number_visible(
  p_org uuid,p_contact uuid,p_type text,p_message uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
BEGIN
  IF auth.jwt()->>'role' IS DISTINCT FROM 'authenticated' OR auth.uid() IS NULL
    OR auth.uid()::text IS DISTINCT FROM auth.jwt()->>'sub'
    OR private.sms_preview_visible(p_org,p_contact,p_type) IS NOT TRUE THEN
    RETURN false;
  END IF;
  RETURN p_message IS NULL OR EXISTS (
    SELECT FROM public.messages m WHERE m.id=p_message AND m.organization_id=p_org
      AND m.contact_id=p_contact AND m.contact_type=p_type
      AND m.direction='inbound' AND m.automation_message_id IS NULL
  );
END $$;
-- The limited role needs CREATE only for this ownership transfer.
GRANT CREATE ON SCHEMA private TO agentflow_affinity_scope;
ALTER FUNCTION private.manual_sms_number_visible(uuid,uuid,text,uuid) OWNER TO agentflow_affinity_scope;
REVOKE CREATE ON SCHEMA private FROM agentflow_affinity_scope;
REVOKE ALL ON FUNCTION private.manual_sms_number_visible(uuid,uuid,text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.manual_sms_number_visible(uuid,uuid,text,uuid) TO postgres;

-- Browser reads and change results share this projection. Discard the raw
-- endpoint hint, even for an admin who can see every contact at that phone.
CREATE FUNCTION private.manual_sms_number_view(
  p_org uuid,p_contact uuid,p_type text,p_phone text,p_group uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE
  result jsonb:=private.affinity_view(p_org,p_phone,auth.uid(),p_group)-'reply';
  hint private.contact_number_inbound_sms;
  evidence uuid;
  reply jsonb;
BEGIN
  IF private.manual_sms_number_visible(p_org,p_contact,p_type) IS NOT TRUE THEN
    RETURN result || jsonb_build_object('sms_access',false,'reply',NULL,'sms',
      jsonb_build_object('id',NULL,'number',NULL,'readiness','unavailable',
                         'provisional',true,'state','unassigned','version',0));
  END IF;

  -- Check only the latest alternative. Never substitute an older sender if
  -- today's observation is unlinked, ambiguous or for a different contact.
  SELECT * INTO hint FROM private.contact_number_inbound_sms i
  WHERE i.organization_id=p_org AND i.phone_e164=p_phone AND i.ordinary
    AND i.number_id IS DISTINCT FROM (result->'sms'->>'id')::uuid
  ORDER BY i.observed_at DESC,i.provider_sid LIMIT 1;

  IF FOUND THEN
    -- The signed observation predates the history insert. Check uniqueness
    -- across the agency, including rows the viewer cannot read, then require
    -- visibility of the exact typed message under the caller's RLS.
    SELECT m.id INTO evidence FROM public.messages m
    JOIN public.phone_numbers n ON n.organization_id=m.organization_id
      AND n.id=hint.number_id AND n.phone_number=hint.number_snapshot
      AND n.assignment_type='agency' AND lower(n.status)='active' AND NOT n.inbounds_only
    WHERE m.organization_id=p_org AND m.provider_message_id=hint.provider_sid
      AND m.direction='inbound' AND m.automation_message_id IS NULL
      AND m.status='received' AND m.created_by IS NULL
      AND m.contact_id=p_contact AND m.contact_type=p_type
      AND private.phone_digits_e164ish(m.from_number)=substr(p_phone,2)
      AND private.phone_digits_e164ish(m.to_number)=substr(hint.number_snapshot,2)
      AND NOT EXISTS (SELECT FROM public.messages other
        WHERE other.organization_id=p_org AND other.provider_message_id=hint.provider_sid AND other.id<>m.id);
    IF evidence IS NOT NULL AND private.manual_sms_number_visible(p_org,p_contact,p_type,evidence) THEN
      reply:=private.affinity_number(p_org,hint.number_id,'sms',auth.uid());
    END IF;
  END IF;
  RETURN result || jsonb_build_object('sms_access',true,'reply',reply);
END $$;
REVOKE ALL ON FUNCTION private.manual_sms_number_view(uuid,uuid,text,text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;

-- CREATE OR REPLACE preserves each reviewed owner and caller ACL.
CREATE OR REPLACE FUNCTION public.preview_contact_numbers(p_contact uuid,p_type text,p_campaign uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE org uuid; scope jsonb; grp uuid;
BEGIN
  SELECT organization_id INTO org FROM public.profiles WHERE id=auth.uid() AND status='Active';
  scope:=private.affinity_assert_contact(org,p_contact,p_type);
  IF p_campaign IS NOT NULL THEN
    SELECT number_group_id INTO grp FROM public.campaigns WHERE id=p_campaign AND organization_id=org;
    IF NOT FOUND THEN RAISE EXCEPTION 'affinity_campaign' USING ERRCODE='42501'; END IF;
  END IF;
  RETURN private.manual_sms_number_view(org,p_contact,p_type,scope->>'phone',grp);
END $$;

CREATE OR REPLACE FUNCTION public.contact_number_options(p_contact uuid,p_type text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE org uuid; allowed boolean;
BEGIN
  SELECT organization_id INTO org FROM public.profiles WHERE id=auth.uid() AND status='Active';
  PERFORM private.affinity_assert_contact(org,p_contact,p_type);
  allowed:=private.manual_sms_number_visible(org,p_contact,p_type);
  RETURN (SELECT coalesce(jsonb_agg(
    CASE WHEN allowed THEN private.affinity_number(org,n.id,'sms',auth.uid(),true)
      ELSE jsonb_build_object('id',n.id,'number',n.phone_number,'readiness','unavailable','provisional',true)
    END || jsonb_build_object('voice_readiness',private.affinity_number(org,n.id,'voice',auth.uid(),true)->>'readiness')
    ORDER BY n.phone_number),'[]')
    FROM public.phone_numbers n WHERE n.organization_id=org AND lower(n.status)='active' AND NOT n.inbounds_only
      AND (n.assignment_type='agency' OR (n.assignment_type='personal' AND n.assigned_to=auth.uid())));
END $$;

-- Keep the checked edit operation intact, including its shared-contact and
-- generation guards. Also require SMS visibility before a text assignment.
CREATE OR REPLACE FUNCTION public.change_contact_number(p_contact uuid,p_type text,p_channel text,p_number uuid,p_generation bigint,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE org uuid; scope jsonb; a private.contact_number_affinities; number text;
 reason text:=regexp_replace(p_reason,'^[[:space:]]+|[[:space:]]+$','','g');
BEGIN
 SELECT organization_id INTO org FROM public.profiles WHERE id=auth.uid() AND status='Active';scope:=private.affinity_assert_contact(org,p_contact,p_type);
 IF p_channel IS NULL OR p_channel NOT IN ('voice','sms','both') OR reason IS NULL OR length(reason) NOT BETWEEN 3 AND 200
 THEN RAISE EXCEPTION 'affinity_change_invalid';END IF;
 IF public.has_contacts_permission(CASE p_type WHEN 'lead' THEN 'contacts.leads.edit' WHEN 'client' THEN 'contacts.clients.edit' WHEN 'recruit' THEN 'contacts.recruits.edit' END) IS NOT TRUE
 THEN RAISE EXCEPTION 'affinity_edit_permission' USING ERRCODE='42501';END IF;
 IF p_channel IN ('sms','both') AND private.manual_sms_number_visible(org,p_contact,p_type) IS NOT TRUE
 THEN RAISE EXCEPTION 'affinity_edit_permission' USING ERRCODE='42501';END IF;
 PERFORM private.affinity_ensure(org,scope->>'phone');SELECT * INTO a FROM private.contact_number_affinities WHERE organization_id=org AND phone_e164=scope->>'phone' FOR UPDATE;
 IF private.affinity_all_editable(org,a.phone_e164,auth.uid()) IS NOT TRUE THEN RAISE EXCEPTION 'affinity_admin_resolution' USING ERRCODE='42501';END IF;
 IF a.generation IS DISTINCT FROM p_generation THEN RAISE EXCEPTION 'affinity_stale';END IF;
 IF private.affinity_unresolved(org,a.phone_e164) THEN RAISE EXCEPTION 'affinity_send_unresolved';END IF;
 IF p_number IS NOT NULL THEN
  IF p_channel IN ('voice','both') AND private.affinity_number(org,p_number,'voice',auth.uid(),false)->>'readiness'<>'ready' THEN RAISE EXCEPTION 'affinity_sender_unready';END IF;
  IF p_channel IN ('sms','both') AND private.affinity_number(org,p_number,'sms',auth.uid(),false)->>'readiness'<>'ready' THEN RAISE EXCEPTION 'affinity_sender_unready';END IF;
  SELECT phone_number INTO number FROM public.phone_numbers WHERE id=p_number AND organization_id=org;
 END IF;
 UPDATE private.contact_number_affinities SET generation=generation+1,history_state='reconciled',
 voice_number_id=CASE WHEN p_channel IN ('voice','both') THEN p_number ELSE voice_number_id END,
 voice_number=CASE WHEN p_channel IN ('voice','both') THEN number ELSE voice_number END,
 voice_state=CASE WHEN p_channel IN ('voice','both') THEN CASE WHEN p_number IS NULL THEN 'needs_review' ELSE 'established' END ELSE voice_state END,
 voice_version=voice_version+CASE WHEN p_channel IN ('voice','both') THEN 1 ELSE 0 END,
 voice_source=CASE WHEN p_channel IN ('voice','both') THEN 'deliberate' ELSE voice_source END,
 sms_number_id=CASE WHEN p_channel IN ('sms','both') THEN p_number ELSE sms_number_id END,
 sms_number=CASE WHEN p_channel IN ('sms','both') THEN number ELSE sms_number END,
 sms_state=CASE WHEN p_channel IN ('sms','both') THEN CASE WHEN p_number IS NULL THEN 'needs_review' ELSE 'established' END ELSE sms_state END,
 sms_version=sms_version+CASE WHEN p_channel IN ('sms','both') THEN 1 ELSE 0 END,
 sms_source=CASE WHEN p_channel IN ('sms','both') THEN 'deliberate' ELSE sms_source END,updated_at=clock_timestamp()
 WHERE organization_id=org AND phone_e164=a.phone_e164;
 PERFORM private.affinity_event(org,a.phone_e164,p_channel,CASE WHEN p_number IS NULL THEN 'reset_review' ELSE 'reassigned' END,auth.uid(),p_number,number,NULL,jsonb_build_object('reason',reason));
 RETURN private.manual_sms_number_view(org,p_contact,p_type,a.phone_e164);
END $$;

-- The Edge caller checks the real session before and after preview. Service
-- actor claims can recheck the parent but cannot prove the original session's
-- message visibility. Never return an inbound reply suggestion on this path.
CREATE OR REPLACE FUNCTION public.sms_describe_contact_sender(
  p_org uuid,p_actor uuid,p_contact uuid,p_type text,p_override uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE claims text; scope jsonb; result jsonb;
BEGIN
  claims:=private.affinity_actor_claims(p_org,p_actor);
  scope:=private.affinity_assert_contact(p_org,p_contact,p_type);
  IF auth.uid() IS DISTINCT FROM p_actor OR private.manual_sms_number_visible(p_org,p_contact,p_type) IS NOT TRUE
    THEN RAISE EXCEPTION 'affinity_scope' USING ERRCODE='42501'; END IF;
  result:=private.affinity_view(p_org,scope->>'phone',p_actor) || jsonb_build_object('sms_access',true,'reply',NULL);
  IF p_override IS NOT NULL THEN
    result:=jsonb_set(result,'{sms}',private.affinity_number(p_org,p_override,'sms',p_actor,true)
      || jsonb_build_object('state','one_text','version',0));
  END IF;
  PERFORM set_config('request.jwt.claims',coalesce(claims,''),true);
  RETURN result;
END $$;
