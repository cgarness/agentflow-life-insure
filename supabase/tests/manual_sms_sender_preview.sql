-- Isolated histories only. No provider or hosted credentials.
BEGIN;
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Synthetic SMS runner required';
  END IF;
END $$;
SET LOCAL statement_timeout='45s';
SET LOCAL lock_timeout='3s';

CREATE FUNCTION pg_temp.expect_preview(ok boolean,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'SMS sender preview failed: %',label; END IF; END $$;
CREATE FUNCTION pg_temp.pid(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('09cc0000-12ab-4abc-8def-'||lpad(n::text,12,'0'))::uuid
$$;

DO $$
DECLARE r text; f regprocedure;
BEGIN
  PERFORM pg_temp.expect_preview((SELECT p.prosecdef AND p.proowner='agentflow_affinity_scope'::regrole
    AND p.proconfig=ARRAY['search_path=""','row_security=on']
    FROM pg_proc p WHERE p.oid='private.manual_sms_number_visible(uuid,uuid,text,uuid)'::regprocedure)
    AND NOT has_schema_privilege('agentflow_affinity_scope','private','CREATE'),'restricted owner');
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    FOREACH f IN ARRAY ARRAY[
      'public.preview_contact_numbers(uuid,text,uuid)'::regprocedure,
      'public.change_contact_number(uuid,text,text,uuid,bigint,text)'::regprocedure,
      'public.contact_number_options(uuid,text)'::regprocedure
    ] LOOP
      PERFORM pg_temp.expect_preview(has_function_privilege(r,f,'EXECUTE')=(r='authenticated'),'browser ACL');
    END LOOP;
    PERFORM pg_temp.expect_preview(
      has_function_privilege(r,'public.sms_describe_contact_sender(uuid,uuid,uuid,text,uuid)','EXECUTE')=(r='service_role')
      AND NOT has_function_privilege(r,'private.manual_sms_number_visible(uuid,uuid,text,uuid)','EXECUTE')
      AND NOT has_function_privilege(r,'private.manual_sms_number_view(uuid,uuid,text,text,uuid)','EXECUTE'),
      'service and helper ACLs');
  END LOOP;
END $$;

INSERT INTO public.organizations(id,name) VALUES(pg_temp.pid(1),'Preview A'),(pg_temp.pid(2),'Preview B');
INSERT INTO auth.users(id,email) SELECT pg_temp.pid(n),'preview-'||n||'@example.invalid'
  FROM unnest(ARRAY[11,12,13,14,15,21,23]) n;
INSERT INTO public.profiles(id,organization_id,email,role,status,is_super_admin)
SELECT pg_temp.pid(n),pg_temp.pid(n/10),'preview-'||n||'@example.invalid',
  CASE WHEN n IN (11,21) THEN 'Admin' WHEN n=12 THEN 'Team Leader' ELSE 'Agent' END,
  CASE WHEN n=15 THEN 'Inactive' ELSE 'Active' END,false
FROM unnest(ARRAY[11,12,13,14,15,21,23]) n
ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role=excluded.role,
  status=excluded.status,is_super_admin=false;
UPDATE public.profiles SET upline_id=pg_temp.pid(12) WHERE id=pg_temp.pid(13);
-- The older history derives its hierarchy from the stored upline.
UPDATE public.profiles SET upline_id=upline_id WHERE id=pg_temp.pid(13);
INSERT INTO private.communications_agreement_acceptances(actor_id,organization_id,version,terms_text)
  SELECT pg_temp.pid(n),pg_temp.pid(n/10),version,terms_text
  FROM private.current_communications_agreement() CROSS JOIN unnest(ARRAY[11,12,13,14,15,21,23]) n;
INSERT INTO public.role_permissions(organization_id,role,permissions)
  SELECT pg_temp.pid(1),r,'{"contacts":{"contacts.leads.view_all":true,"contacts.leads.edit":true}}'::jsonb
  FROM unnest(ARRAY['Agent','Team Leader']) r
  ON CONFLICT(organization_id,role) DO UPDATE SET permissions=excluded.permissions;

-- Reuse a number across types, owners and agencies. A client also shares a lead UUID.
INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,phone)
  SELECT pg_temp.pid(n),pg_temp.pid(n/100),pg_temp.pid(u),pg_temp.pid(u),'5035550101'
  FROM (VALUES(101,13),(104,14),(201,23)) t(n,u);
INSERT INTO public.clients(id,organization_id,assigned_agent_id,phone)
  SELECT pg_temp.pid(n),pg_temp.pid(1),pg_temp.pid(13),'5035550101' FROM unnest(ARRAY[101,102]) n;
INSERT INTO public.recruits(id,organization_id,assigned_agent_id,phone)
  VALUES(pg_temp.pid(103),pg_temp.pid(1),pg_temp.pid(13),'5035550101');
INSERT INTO public.phone_numbers(id,organization_id,phone_number,twilio_sid,status,assignment_type,
                                 inbounds_only,daily_call_count,daily_call_limit)
  SELECT pg_temp.pid(300+n),pg_temp.pid(1),'+1503555019'||n,'PN'||repeat('e',31)||n,
    'active','agency',false,CASE WHEN n=3 THEN 100 ELSE 0 END,100 FROM generate_series(1,3) n;
INSERT INTO private.contact_number_settings(organization_id,voice_mode,sms_mode)
VALUES(pg_temp.pid(1),'enforced','off');
INSERT INTO private.contact_number_affinities(organization_id,phone_e164,generation,history_state,
  voice_number_id,voice_number,voice_state,voice_version,sms_number_id,sms_number,sms_state,sms_version)
VALUES(pg_temp.pid(1),'+15035550101',7,'reconciled',pg_temp.pid(303),'+15035550193','established',2,
       pg_temp.pid(301),'+15035550191','established',5);
SELECT public.observe_receipted_inbound_sms(pg_temp.pid(1),'+15035550101','+15035550192',
  'SM'||repeat('a',32),'AC'||repeat('c',32),'synthetic reply');
INSERT INTO public.messages(id,organization_id,direction,body,status,from_number,to_number,
                            provider_message_id,contact_id,contact_type,lead_id)
VALUES(pg_temp.pid(401),pg_temp.pid(1),'inbound','synthetic reply','received','+15035550101','+15035550192',
       'SM'||repeat('a',32),pg_temp.pid(101),'lead',pg_temp.pid(101));

CREATE FUNCTION pg_temp.preview_login(n int) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.expect_preview(current_user='authenticated','authenticated caller');
  PERFORM set_config('request.jwt.claim.sub',pg_temp.pid(n)::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object(
    'sub',pg_temp.pid(n),'role','authenticated','session_id',pg_temp.pid(n+500),
    'app_metadata',jsonb_build_object('organization_id',pg_temp.pid(n/10),
      'role',CASE WHEN n IN (11,21) THEN 'Admin' WHEN n=12 THEN 'Team Leader' ELSE 'Agent' END))::text,true);
END $$;
CREATE FUNCTION pg_temp.expect_no_reply(label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE result jsonb;
BEGIN
  result:=public.preview_contact_numbers(pg_temp.pid(101),'lead');
  PERFORM pg_temp.expect_preview(result->'sms_access'='true' AND result->'reply'='null',label);
END $$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE actor int; result jsonb; opt jsonb; target record;
BEGIN
  FOREACH actor IN ARRAY ARRAY[13,12,11] LOOP
    PERFORM pg_temp.preview_login(actor);
    result:=public.preview_contact_numbers(pg_temp.pid(101),'lead');
    PERFORM pg_temp.expect_preview(result->'sms_access'='true'
      AND result->'sms'->>'id'=pg_temp.pid(301)::text AND result->'sms'->>'version'='5'
      AND result->'reply'->>'id'=pg_temp.pid(302)::text AND result->'reply'->>'number'='+15035550192',
      'owner, downline and admin typed reply');
    opt:=public.contact_number_options(pg_temp.pid(101),'lead');
    PERFORM pg_temp.expect_preview(jsonb_array_length(opt)=3 AND opt->0->>'readiness'='agency_approval_required'
      AND opt->0->>'voice_readiness'='ready' AND opt->2->>'voice_readiness'='daily_limit','authorized options');
  END LOOP;
  FOR target IN SELECT * FROM (VALUES(101,'client'),(102,'client'),(103,'recruit'),(104,'lead')) t(id,kind) LOOP
    result:=public.preview_contact_numbers(pg_temp.pid(target.id),target.kind);
    PERFORM pg_temp.expect_preview(result->'sms_access'='true' AND result->'reply'='null',
      'admin cannot transfer a reply between contacts or types');
  END LOOP;
  PERFORM pg_temp.preview_login(14);
  PERFORM pg_temp.expect_preview(EXISTS(SELECT FROM public.leads WHERE id=pg_temp.pid(101))
    AND NOT public.manual_sms_contact_access(pg_temp.pid(1),pg_temp.pid(101),'lead'),'visible pool peer');
  result:=public.preview_contact_numbers(pg_temp.pid(101),'lead');
  PERFORM pg_temp.expect_preview(result->'sms_access'='false' AND result->'reply'='null'
    AND result->'sms'='{"id":null,"number":null,"state":"unassigned","version":0,"readiness":"unavailable","provisional":true}'
    AND result->>'voice_mode'='enforced' AND result->>'sms_mode'='off' AND result->>'history'='reconciled'
    AND result->>'generation'='7' AND result->'voice'->>'number'='+15035550193'
    AND result->'voice'->>'readiness'='ready' AND result->'voice'->>'version'='2',
    'denied SMS, established voice remains ready at cap');
  opt:=public.contact_number_options(pg_temp.pid(101),'lead');
  PERFORM pg_temp.expect_preview(jsonb_array_length(opt)=3 AND opt->0->>'voice_readiness'='ready'
    AND opt->2->>'voice_readiness'='daily_limit'
    AND NOT EXISTS(SELECT FROM jsonb_array_elements(opt) v WHERE v->>'readiness' IS DISTINCT FROM 'unavailable'),
    'peer options retain voice only');
  BEGIN
    PERFORM public.change_contact_number(pg_temp.pid(101),'lead','sms',NULL,7,'Denied peer');
    RAISE EXCEPTION 'Unauthorized SMS reset';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM pg_temp.preview_login(13);
  PERFORM set_config('request.jwt.claims',jsonb_set(auth.jwt(),'{sub}',to_jsonb(pg_temp.pid(14)))::text,true);
  PERFORM pg_temp.expect_preview(public.preview_contact_numbers(pg_temp.pid(101),'lead')->'sms_access'='false',
                                'stale legacy subject differs from claims');
  PERFORM pg_temp.preview_login(13);
  PERFORM set_config('request.jwt.claims',jsonb_set(auth.jwt(),'{role}','"anon"')::text,true);
  PERFORM pg_temp.expect_preview(public.preview_contact_numbers(pg_temp.pid(101),'lead')->'sms_access'='false',
                                'unverified role cannot authorize SMS');
  PERFORM pg_temp.preview_login(13);
  BEGIN
    PERFORM public.change_contact_number(pg_temp.pid(101),'lead','voice',pg_temp.pid(302),7,'Shared ownership');
    RAISE EXCEPTION 'Shared contact edit guard missing';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  FOREACH actor IN ARRAY ARRAY[15,21,23] LOOP
    PERFORM pg_temp.preview_login(actor);
    BEGIN
      PERFORM public.preview_contact_numbers(pg_temp.pid(101),'lead');
      RAISE EXCEPTION 'Inactive or foreign preview accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
      PERFORM public.contact_number_options(pg_temp.pid(101),'lead');
      RAISE EXCEPTION 'Inactive or foreign options accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
END $$;
RESET ROLE;

-- The service path rechecks actor access without ever reflecting an endpoint hint.
SET LOCAL ROLE service_role;
SET LOCAL request.jwt.claim.sub='';
SET LOCAL request.jwt.claims='{"role":"service_role"}';
DO $$
DECLARE result jsonb; saved text:=current_setting('request.jwt.claims');
BEGIN
  result:=public.sms_describe_contact_sender(pg_temp.pid(1),pg_temp.pid(13),pg_temp.pid(101),'lead');
  PERFORM pg_temp.expect_preview(result->'sms_access'='true' AND result->'reply'='null'
    AND result->'sms'->>'id'=pg_temp.pid(301)::text,'authorized service description');
  result:=public.sms_describe_contact_sender(pg_temp.pid(1),pg_temp.pid(13),pg_temp.pid(101),'lead',pg_temp.pid(302));
  PERFORM pg_temp.expect_preview(result->'reply'='null' AND result->'sms'->>'state'='one_text'
    AND result->'sms'->>'id'=pg_temp.pid(302)::text,'service override');
  BEGIN
    PERFORM public.sms_describe_contact_sender(pg_temp.pid(1),pg_temp.pid(14),pg_temp.pid(101),'lead',pg_temp.pid(302));
    RAISE EXCEPTION 'Service disclosed a peer sender';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claim.sub',pg_temp.pid(11)::text,true);
  BEGIN
    PERFORM public.sms_describe_contact_sender(pg_temp.pid(1),pg_temp.pid(13),pg_temp.pid(101),'lead');
    RAISE EXCEPTION 'Service accepted a mismatched effective actor';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM pg_temp.expect_preview(current_setting('request.jwt.claims')=saved,'restore service session');
END $$;
RESET ROLE;

-- An RLS-hidden duplicate SID must suppress the hint too.
INSERT INTO public.messages(id,organization_id,direction,body,status,from_number,to_number,
                            provider_message_id,contact_id,contact_type,lead_id)
VALUES(pg_temp.pid(402),pg_temp.pid(1),'inbound','synthetic duplicate','received','+15035550101','+15035550192',
       'SM'||repeat('a',32),pg_temp.pid(104),'lead',pg_temp.pid(104));
SET LOCAL ROLE authenticated;
SELECT pg_temp.preview_login(13);
SELECT pg_temp.expect_preview(NOT EXISTS(SELECT FROM public.messages WHERE id=pg_temp.pid(402)),'duplicate hidden');
SELECT pg_temp.expect_no_reply('duplicate provider ID');
RESET ROLE;
DELETE FROM public.messages WHERE id=pg_temp.pid(402);
UPDATE public.messages SET direction='outbound' WHERE id=pg_temp.pid(401);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_no_reply('wrong direction');
RESET ROLE;
UPDATE public.messages SET direction='inbound',from_number='+15035550107' WHERE id=pg_temp.pid(401);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_no_reply('wrong origin');
RESET ROLE;
UPDATE public.messages SET from_number='+15035550101',to_number='+15035550199' WHERE id=pg_temp.pid(401);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_no_reply('wrong recipient');
RESET ROLE;
UPDATE public.messages SET to_number='+15035550192',contact_id=NULL WHERE id=pg_temp.pid(401);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_no_reply('legacy lead alone is insufficient');
RESET ROLE;
UPDATE public.messages SET contact_id=pg_temp.pid(102),contact_type='client',lead_id=NULL WHERE id=pg_temp.pid(401);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_no_reply('other typed parent');
SELECT pg_temp.expect_preview(public.preview_contact_numbers(pg_temp.pid(102),'client')->'reply'->>'id'=pg_temp.pid(302)::text,
                              'visible client reply');
RESET ROLE;
UPDATE public.messages SET contact_id=pg_temp.pid(103),contact_type='recruit' WHERE id=pg_temp.pid(401);
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_preview(public.preview_contact_numbers(pg_temp.pid(103),'recruit')->'reply'->>'id'=pg_temp.pid(302)::text,
                              'visible recruit reply');
RESET ROLE;
UPDATE public.messages SET contact_id=pg_temp.pid(101),contact_type='lead',lead_id=pg_temp.pid(101) WHERE id=pg_temp.pid(401);
SELECT public.observe_receipted_inbound_sms(pg_temp.pid(1),'+15035550101','+15035550192',
  'SM'||repeat('b',32),'AC'||repeat('c',32),'new unlinked observation');
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_no_reply('no fallback to an older reply');

-- Keep edit validation and versioning. A change must use the same projection.
SELECT pg_temp.preview_login(11);
DO $$
DECLARE result jsonb;
BEGIN
  result:=public.change_contact_number(pg_temp.pid(104),'lead','voice',pg_temp.pid(302),7,'Authorized edit');
  PERFORM pg_temp.expect_preview(result->>'generation'='8' AND result->'voice'->>'version'='3'
    AND result->'voice'->>'number'='+15035550192' AND result->'sms'->>'version'='5'
    AND result->'sms_access'='true' AND result->'reply'='null','scoped change result');
  BEGIN
    PERFORM public.change_contact_number(pg_temp.pid(104),'lead','sms',NULL,7,'Stale edit');
    RAISE EXCEPTION 'Stale assignment was accepted';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'affinity_stale' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
UPDATE public.leads SET user_id=pg_temp.pid(14),assigned_agent_id=pg_temp.pid(14) WHERE id=pg_temp.pid(101);
SET LOCAL ROLE authenticated;
SELECT pg_temp.preview_login(13);
SELECT pg_temp.expect_preview(public.preview_contact_numbers(pg_temp.pid(101),'lead')->'sms_access'='false',
                              'lost ownership immediately removes SMS');
RESET ROLE;
UPDATE public.clients SET lead_id=pg_temp.pid(101) WHERE id=pg_temp.pid(102);
SET LOCAL ROLE authenticated;
SELECT pg_temp.preview_login(11);
DO $$ BEGIN
  PERFORM public.preview_contact_numbers(pg_temp.pid(101),'lead');
  RAISE EXCEPTION 'Converted lead preview accepted';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
ROLLBACK;
