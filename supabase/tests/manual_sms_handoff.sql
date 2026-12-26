-- Run only on the isolated SMS histories after the handoff migration.
-- No provider transport. Fixtures, triggers and attempted sends roll back.
BEGIN;
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Synthetic SMS runner required';
  END IF;
END $$;
SET LOCAL statement_timeout='45s';
SET LOCAL lock_timeout='3s';

CREATE FUNCTION pg_temp.require_sms(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'Manual SMS check failed: %',label; END IF; END $$;

DO $$
DECLARE role_name text; fn text; oid_fn oid;
BEGIN
  PERFORM pg_temp.require_sms((SELECT relrowsecurity AND relowner='postgres'::regrole
    FROM pg_class WHERE oid='private.manual_sms_requests'::regclass),'request RLS and owner');
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    PERFORM pg_temp.require_sms(NOT has_table_privilege(role_name,'private.manual_sms_requests',
      'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AND
      NOT has_any_column_privilege(role_name,'private.manual_sms_requests','SELECT,INSERT,UPDATE,REFERENCES'),
      'no request table or column grants');
    PERFORM pg_temp.require_sms(NOT has_table_privilege(role_name,'public.sms_dispatches','TRUNCATE')
      AND NOT has_function_privilege(role_name,'public.authorize_manual_sms_destination(uuid,uuid,text)','EXECUTE')
      AND NOT has_function_privilege(role_name,'private.manual_sms_rls(uuid,uuid,text,jsonb)','EXECUTE')
      AND NOT has_function_privilege(role_name,'private.manual_sms_allowed(jsonb,boolean)','EXECUTE'),
      'no legacy direct authority or decision helper grants');
    IF role_name<>'service_role' THEN
      PERFORM pg_temp.require_sms(NOT has_schema_privilege(role_name,'private','USAGE')
        AND NOT has_function_privilege(role_name,'private.manual_sms_operation(text,jsonb)','EXECUTE'),
        'browser roles do not inherit private access');
    END IF;
    FOREACH fn IN ARRAY ARRAY['manual_sms_resolve','manual_sms_prepare','manual_sms_begin',
                              'manual_sms_cancel','manual_sms_finish'] LOOP
      SELECT oid INTO STRICT oid_fn FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=fn;
      PERFORM pg_temp.require_sms((SELECT proowner='postgres'::regrole AND NOT prosecdef AND proconfig=ARRAY['search_path=""']
        AND prorettype='jsonb'::regtype AND NOT proretset AND proargtypes='3802'::oidvector
        FROM pg_proc WHERE oid=oid_fn) AND has_function_privilege(role_name,oid_fn,'EXECUTE')=(role_name='service_role'),
        'one service-only invoker signature');
    END LOOP;
  END LOOP;
END $$;

CREATE FUNCTION pg_temp.mid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('09bb0000-12ab-4abc-8def-'||lpad(n::text,12,'0'))::uuid
$$;
INSERT INTO public.organizations(id,name) VALUES(pg_temp.mid(1),'Test A'),(pg_temp.mid(2),'Test B');
INSERT INTO auth.users(id,email) SELECT pg_temp.mid(n),'manual-'||n||'@example.invalid'
  FROM unnest(ARRAY[11,12,13,14,15,16,17,21,22,23,24]) n;
INSERT INTO public.profiles(id,organization_id,email,role,status,is_super_admin)
SELECT pg_temp.mid(n),pg_temp.mid(n/10),'manual-'||n||'@example.invalid',
  CASE WHEN n IN (11,21) THEN 'Admin' WHEN n IN (12,15,22) THEN 'Team Leader' ELSE 'Agent' END,
  CASE WHEN n=17 THEN 'Inactive' ELSE 'Active' END,n=16
FROM unnest(ARRAY[11,12,13,14,15,16,17,21,22,23,24]) n
ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role=excluded.role,
  status=excluded.status,is_super_admin=excluded.is_super_admin;
UPDATE public.profiles SET upline_id=pg_temp.mid(12) WHERE id=pg_temp.mid(13);
UPDATE public.profiles SET upline_id=pg_temp.mid(22) WHERE id=pg_temp.mid(23);
-- The older hierarchy implementation reads the stored upline.
UPDATE public.profiles SET upline_id=upline_id WHERE id IN (pg_temp.mid(13),pg_temp.mid(23));
INSERT INTO private.communications_agreement_acceptances(actor_id,organization_id,version,terms_text)
  SELECT pg_temp.mid(n),pg_temp.mid(n/10),version,terms_text
  FROM private.current_communications_agreement() CROSS JOIN unnest(ARRAY[11,12,13,14,15,16,17,21,22,23,24]) n;
INSERT INTO public.role_permissions(organization_id,role,permissions)
  SELECT pg_temp.mid(1),r,'{"contacts":{"contacts.leads.view_all":true}}'::jsonb
  FROM unnest(ARRAY['Agent','Team Leader']) r
  ON CONFLICT(organization_id,role) DO UPDATE SET permissions=excluded.permissions;
-- Intentionally share the destination within and across organizations.
INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,phone)
  SELECT pg_temp.mid(n),pg_temp.mid(n/100),pg_temp.mid(u),pg_temp.mid(u),'2025550181'
  FROM (VALUES(101,13),(104,14),(201,23)) t(n,u);
INSERT INTO public.clients(id,organization_id,assigned_agent_id,phone)
  SELECT pg_temp.mid(100*n+2),pg_temp.mid(n),pg_temp.mid(10*n+3),'2025550181' FROM generate_series(1,2) n;
INSERT INTO public.recruits(id,organization_id,assigned_agent_id,phone)
  SELECT pg_temp.mid(100*n+3),pg_temp.mid(n),pg_temp.mid(10*n+3),'2025550181' FROM generate_series(1,2) n;
INSERT INTO public.phone_settings(organization_id,account_sid,auth_token)
  SELECT pg_temp.mid(n),'AC'||repeat(n::text,32),gen_random_uuid()::text FROM generate_series(1,2) n
  ON CONFLICT(organization_id) DO UPDATE SET account_sid=excluded.account_sid,auth_token=excluded.auth_token;
-- Keep the earlier workflow fixtures' globally unique 202 senders intact.
INSERT INTO public.phone_numbers(id,organization_id,phone_number,twilio_sid,assignment_type,inbounds_only)
  SELECT pg_temp.mid(300+n),pg_temp.mid(n),'+1206555019'||n,'PN'||repeat(n::text,32),'agency',false
  FROM generate_series(1,2) n;

CREATE FUNCTION pg_temp.intent(a int, o int, k int, r int) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('org',pg_temp.mid(o),'actor',pg_temp.mid(a),'request',pg_temp.mid(r),
  'contact',pg_temp.mid(o*100+k),'type',(ARRAY['lead','client','recruit','lead'])[k],
  'from','+1206555019'||o,'to','+12025550181','account','AC'||repeat(o::text,32),
  'sticky',false,'first',false,'route','direct','body','synthetic',
  'claims',jsonb_build_object('role','authenticated','sub',pg_temp.mid(a),
    'exp',extract(epoch FROM clock_timestamp())::bigint+600,'is_super_admin',a=16,
    'app_metadata',jsonb_build_object('organization_id',pg_temp.mid(a/10),
      'role',CASE WHEN a IN (11,21) THEN 'Admin' WHEN a IN (12,15,22) THEN 'Team Leader' ELSE 'Agent' END)))
$$;
DO $$
DECLARE a int; o int; k int; p jsonb; allowed boolean; expected boolean;
BEGIN
  FOREACH a IN ARRAY ARRAY[11,12,13,14,15,16,17,21,22,23,24] LOOP
    FOR o IN 1..2 LOOP
      FOR k IN 1..3 LOOP
        p:=pg_temp.intent(a,o,k,400);
        expected:=a/10=o AND a IN (11,12,13,16,21,22,23);
        SET LOCAL ROLE authenticated;
        PERFORM set_config('request.jwt.claims',(p->'claims')::text,true),set_config('request.jwt.claim.sub','',true),
                set_config('request.jwt.claim.role','authenticated',true);
        allowed:=public.manual_sms_contact_access(pg_temp.mid(o),pg_temp.mid(o*100+k),p->>'type');
        RESET ROLE;
        PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true),
                set_config('request.jwt.claim.sub',pg_temp.mid(24)::text,true),
                set_config('request.jwt.claim.role','service_role',true);
        PERFORM pg_temp.require_sms(allowed=expected AND private.manual_sms_allowed(p,false)=allowed
          AND private.manual_sms_allowed(p,true)=allowed,'caller, disclosure and final RLS agree');
        PERFORM pg_temp.require_sms(current_setting('request.jwt.claims')='{"role":"service_role"}'
          AND current_setting('request.jwt.claim.sub')=pg_temp.mid(24)::text
          AND current_setting('request.jwt.claim.role')='service_role',
          'nested caller settings restored');
      END LOOP;
    END LOOP;
  END LOOP;
  -- auth.uid() rejects a malformed subject after the helper sets local claims.
  BEGIN
    PERFORM private.manual_sms_rls(pg_temp.mid(1),pg_temp.mid(101),'lead',
      '{"sub":"invalid-uuid","role":"authenticated"}'::jsonb);
    RAISE EXCEPTION 'Expected invalid subject to fail';
  EXCEPTION WHEN invalid_text_representation THEN NULL;
  END;
  PERFORM pg_temp.require_sms(current_setting('request.jwt.claims')='{"role":"service_role"}'
    AND current_setting('request.jwt.claim.sub')=pg_temp.mid(24)::text
    AND current_setting('request.jwt.claim.role')='service_role','caller settings restored after error');
  PERFORM set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','',true);
  p:=pg_temp.intent(14,1,1,400);
  PERFORM pg_temp.require_sms(NOT private.manual_sms_allowed(jsonb_set(p,'{claims,app_metadata,role}','"Admin"'),true)
    AND NOT private.manual_sms_allowed(jsonb_set(p,'{claims,is_super_admin}','true'),true),'stale privilege claims');
  p:=pg_temp.intent(13,1,1,400);
  PERFORM pg_temp.require_sms(NOT private.manual_sms_allowed(jsonb_set(p,'{claims,exp}','1'),true)
    AND NOT private.manual_sms_allowed(jsonb_set(p,'{claims,role}','"service_role"'),true)
    AND NOT private.manual_sms_allowed(p||jsonb_build_object('actor',pg_temp.mid(14)),true)
    AND NOT private.manual_sms_allowed(p||'{"to":"+442025550181"}',true),'identity and full destination binding');
  PERFORM set_config('request.jwt.claims','{}',true);
END $$;

-- Review cases may not return a capability or a receipt.
CREATE FUNCTION pg_temp.review_only(reply jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT reply='{"result":"review"}'::jsonb
$$;
SET LOCAL ROLE service_role;
DO $$
DECLARE p jsonb:=pg_temp.intent(13,1,1,410); grant_row jsonb; finish_row jsonb; replay jsonb; change jsonb;
BEGIN
  BEGIN
    PERFORM public.authorize_manual_sms_destination(pg_temp.mid(1),pg_temp.mid(13),p->>'to');
    RAISE EXCEPTION 'standalone direct RPC still callable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.manual_sms_begin(p-'request');
    RAISE EXCEPTION 'missing request key accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM pg_temp.require_sms(public.manual_sms_begin(p-'contact')->>'result'<>'granted'
    AND public.manual_sms_begin(pg_temp.intent(14,1,1,410))->>'result'='denied'
    AND public.manual_sms_begin(pg_temp.intent(13,2,1,410))->>'result'='denied','mandatory contact and current actor');
  PERFORM pg_temp.require_sms(public.manual_sms_resolve(p)->>'result'='new','unspent request');
  PERFORM pg_temp.require_sms(public.manual_sms_begin(p||jsonb_build_object('expected',pg_temp.mid(302)))->>'result'='denied'
    AND public.manual_sms_begin(p||jsonb_build_object('number_id',pg_temp.mid(302)))->>'result'='denied'
    AND public.manual_sms_begin(p||'{"phone_sid":"changed"}')->>'result'='denied','sender identity changed');
  grant_row:=public.manual_sms_begin(p);
  PERFORM pg_temp.require_sms(grant_row->>'result'='granted' AND grant_row->>'proof' IS NOT NULL,'direct grant');
  PERFORM pg_temp.require_sms(pg_temp.review_only(public.manual_sms_begin(p))
    AND pg_temp.review_only(public.manual_sms_prepare(p||'{"route":"managed"}'))
    AND pg_temp.review_only(public.manual_sms_cancel(p||grant_row))
    AND public.manual_sms_resolve(p)->>'result'='attempting','interrupted direct send cannot restart');
  finish_row:=p||jsonb_build_object('state','accepted','status','queued','sid','SM'||repeat('a',32));
  PERFORM pg_temp.require_sms(pg_temp.review_only(public.manual_sms_finish(finish_row))
    AND pg_temp.review_only(public.manual_sms_finish(finish_row||jsonb_build_object('proof',gen_random_uuid()))),
    'no finish without matching operation proof');
  finish_row:=finish_row||grant_row;
  PERFORM pg_temp.require_sms(public.manual_sms_finish(finish_row)->>'result'='recorded','direct accepted');
  PERFORM pg_temp.require_sms(pg_temp.review_only(public.manual_sms_finish(finish_row))
    AND pg_temp.review_only(public.manual_sms_finish(finish_row||'{"state":"uncertain"}')),'direct receipt immutable');
  replay:=public.manual_sms_resolve(p||jsonb_build_object('request',upper(p->>'request')));
  PERFORM pg_temp.require_sms(replay->>'result'='accepted' AND replay->>'message_id' IS NOT NULL
    AND replay->>'provider_sid'=finish_row->>'sid' AND NOT replay ? 'proof','canonical authorized replay');
  FOREACH change IN ARRAY ARRAY[
    '{"body":"synthetic "}'::jsonb,'{"preferred":"+12065550191"}','{"to":"+12025550182"}',
    '{"type":"recruit"}',jsonb_build_object('contact',pg_temp.mid(104)),jsonb_build_object('expected',pg_temp.mid(301))
  ] LOOP
    PERFORM pg_temp.require_sms(pg_temp.review_only(public.manual_sms_resolve(p||change))
      AND pg_temp.review_only(public.manual_sms_begin(p||change)),'changed intent protected');
  END LOOP;
  PERFORM pg_temp.require_sms(public.manual_sms_resolve(pg_temp.intent(11,1,1,410))='{"result":"new"}'
    AND public.manual_sms_resolve(pg_temp.intent(23,2,1,410))='{"result":"new"}','actor and agency boundaries');
END $$;
RESET ROLE;
SELECT pg_temp.require_sms(
  (SELECT count(*)=1 FROM private.manual_sms_requests WHERE organization_id=pg_temp.mid(1))
  AND (SELECT count(*)=1 FROM public.messages WHERE organization_id=pg_temp.mid(1))
  AND (SELECT count(*)=1 FROM public.contact_activities WHERE organization_id=pg_temp.mid(1) AND activity_type='sms')
  AND NOT EXISTS(SELECT FROM public.sms_dispatches WHERE organization_id=pg_temp.mid(1))
  AND NOT EXISTS(SELECT FROM private.contact_number_affinities WHERE organization_id=pg_temp.mid(1)),
  'one direct receipt and activity, no managed reconciliation or assignment');

SAVEPOINT lost_access;
UPDATE public.leads SET user_id=pg_temp.mid(14),assigned_agent_id=pg_temp.mid(14) WHERE id=pg_temp.mid(101);
SET LOCAL ROLE service_role;
SELECT pg_temp.require_sms(pg_temp.review_only(public.manual_sms_resolve(pg_temp.intent(13,1,1,410))),
  'no receipt on transfer');
ROLLBACK TO SAVEPOINT lost_access;
SAVEPOINT converted;
INSERT INTO public.clients(id,organization_id,assigned_agent_id,lead_id)
  VALUES(pg_temp.mid(118),pg_temp.mid(1),pg_temp.mid(14),pg_temp.mid(101));
UPDATE public.clients SET lead_id=lead_id WHERE id=pg_temp.mid(118);
SET LOCAL ROLE service_role;
SELECT pg_temp.require_sms(pg_temp.review_only(public.manual_sms_resolve(pg_temp.intent(13,1,1,410)))
  AND public.manual_sms_begin(pg_temp.intent(13,1,1,411))->>'result'='denied','converted lead');
ROLLBACK TO SAVEPOINT converted;

SAVEPOINT missing_history;
CREATE FUNCTION pg_temp.reject_sms_activity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'synthetic activity outage'; END $$;
CREATE TRIGGER manual_sms_test_activity BEFORE INSERT ON public.contact_activities
  FOR EACH ROW WHEN(NEW.activity_type='sms') EXECUTE FUNCTION pg_temp.reject_sms_activity();
SET LOCAL ROLE service_role;
DO $$
DECLARE p jsonb:=pg_temp.intent(13,1,1,412); reply jsonb;
BEGIN
  p:=p||public.manual_sms_begin(p);
  PERFORM pg_temp.require_sms(public.manual_sms_finish(p||jsonb_build_object(
    'state','accepted','status','queued','sid','SM'||repeat('b',32)))->>'result'='recorded','durable acceptance');
  reply:=public.manual_sms_resolve(p);
  PERFORM pg_temp.require_sms(reply->>'result'='accepted' AND reply->>'message_id' IS NULL
    AND reply->>'error_code'='receipt_persistence' AND pg_temp.review_only(public.manual_sms_begin(p)),
    'failed history preserved for review');
END $$;
RESET ROLE;
SELECT pg_temp.require_sms(NOT EXISTS(SELECT FROM public.messages WHERE provider_message_id='SM'||repeat('b',32)),
  'activity failure rolls back direct history');
ROLLBACK TO SAVEPOINT missing_history;

SAVEPOINT direct_scope;
DO $$
DECLARE p jsonb:=pg_temp.intent(13,1,1,420);
BEGIN
  UPDATE public.phone_numbers SET assignment_type='personal',assigned_to=pg_temp.mid(13) WHERE id=pg_temp.mid(301);
  PERFORM pg_temp.require_sms(private.manual_sms_allowed(p,true),'owned personal number');
  UPDATE public.phone_numbers SET assigned_to=pg_temp.mid(14) WHERE id=pg_temp.mid(301);
  PERFORM pg_temp.require_sms(NOT private.manual_sms_allowed(p,true),'other personal number');
  UPDATE public.phone_numbers SET assigned_to=NULL,assignment_type='agency',status='released' WHERE id=pg_temp.mid(301);
  PERFORM pg_temp.require_sms(NOT private.manual_sms_allowed(p,true),'removed number');
  UPDATE public.phone_numbers SET status='active' WHERE id=pg_temp.mid(301);
  INSERT INTO public.phone_numbers(organization_id,phone_number,assignment_type,inbounds_only)
    VALUES(pg_temp.mid(1),'2065550191','agency',false);
  PERFORM pg_temp.require_sms(NOT private.manual_sms_allowed(p,true),'ambiguous number');
  DELETE FROM public.phone_numbers WHERE organization_id=pg_temp.mid(1) AND phone_number='2065550191';
  UPDATE public.leads SET phone='+442025550181' WHERE id=pg_temp.mid(101);
  PERFORM pg_temp.require_sms(NOT private.manual_sms_allowed(p,true)
    AND private.manual_sms_allowed(p||'{"to":"+442025550181"}',true),'direct international numbers');
  UPDATE public.leads SET phone='2025550181' WHERE id=pg_temp.mid(101);
  DELETE FROM private.communications_agreement_acceptances WHERE actor_id=pg_temp.mid(13);
  PERFORM pg_temp.require_sms(NOT private.manual_sms_allowed(p,true),'agreement lost');
END $$;
ROLLBACK TO SAVEPOINT direct_scope;
SAVEPOINT provider_block;
SET LOCAL ROLE service_role;
DO $$
DECLARE p jsonb:=pg_temp.intent(13,1,1,422);
BEGIN
  p:=p||public.manual_sms_begin(p);
  PERFORM pg_temp.require_sms(public.manual_sms_finish(p||'{"state":"failed","error":"21610"}')->>'result'='recorded'
    AND public.manual_sms_begin(pg_temp.intent(13,1,1,423))->>'result'='denied','provider block reaches direct route');
END $$;
ROLLBACK TO SAVEPOINT provider_block;

-- Rehearse both agencies enforcing policy. The previously used direct key
-- still resolves through the same operation without creating a dispatch.
INSERT INTO public.a2p_accounts(organization_id,account_sid,account_scope,primary_profile_sid,
  enabled,sms_enforced,fee_version,fees,fees_valid_until)
SELECT pg_temp.mid(n),'AC'||repeat(n::text,32),'master','BU'||repeat(n::text,32),
  true,true,'synthetic','[{}]',now()+interval '1 day' FROM generate_series(1,2) n;
INSERT INTO public.a2p_registrations(organization_id,created_by,account_sid,messaging_service_sid,
  brand_status,identity_status,campaign_status,last_synced_at)
SELECT pg_temp.mid(n),pg_temp.mid(10*n+1),'AC'||repeat(n::text,32),'MG'||repeat(n::text,32),
  'APPROVED','VERIFIED','VERIFIED',now() FROM generate_series(1,2) n;
INSERT INTO public.a2p_numbers(organization_id,phone_number_id,phone_sid,messaging_service_sid,status,pool_member)
SELECT pg_temp.mid(n),pg_temp.mid(n+300),'PN'||repeat(n::text,32),'MG'||repeat(n::text,32),
  'registered',true FROM generate_series(1,2) n;
INSERT INTO public.sms_agency_policies(organization_id,enforced,send_enabled,uv_profile_id,uv_project,
  sender_name,selected_phone_ids,active_from)
SELECT pg_temp.mid(n),true,true,pg_temp.mid(n+500),'jzdzeevjpootbeuniygx','Synthetic',
  ARRAY[pg_temp.mid(n+300)],now() FROM generate_series(1,2) n;

CREATE FUNCTION pg_temp.managed(o int, r int) RETURNS jsonb LANGUAGE sql AS $$
 SELECT pg_temp.intent(o*10+3,o,1,r)||jsonb_build_object('route','managed','service','MG'||repeat(o::text,32))
$$;
SET LOCAL ROLE service_role;
DO $$
DECLARE o int; p jsonb; q jsonb; proof jsonb; dispatch_key text; org uuid; reply jsonb;
BEGIN
  PERFORM pg_temp.require_sms(public.manual_sms_resolve(pg_temp.managed(1,410))->>'result'='accepted'
    AND pg_temp.review_only(public.manual_sms_prepare(pg_temp.managed(1,410)))
    AND public.manual_sms_begin(pg_temp.intent(13,1,1,499))->>'result'='denied','direct to managed cutover');
  FOR o IN 1..2 LOOP
    p:=pg_temp.managed(o,430);
    org:=pg_temp.mid(o);
    dispatch_key:='manual:'||(p->>'actor')||':'||(p->>'request');
    BEGIN
      PERFORM public.sms_prepare_dispatch(org,dispatch_key,p->>'to',p->>'from',p->>'body','manual',
        repeat('1',64),'{}'::uuid[],(p->>'actor')::uuid,(p->>'contact')::uuid,'lead',NULL);
      RAISE EXCEPTION 'Legacy manual prepare created a dispatch';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    proof:=public.manual_sms_prepare(p);
    PERFORM pg_temp.require_sms(proof->>'result'='prepared' AND proof->>'proof' IS NOT NULL,'managed prepare');
    PERFORM pg_temp.require_sms(pg_temp.review_only(public.manual_sms_prepare(p))
      AND pg_temp.review_only(public.manual_sms_begin(p))
      AND pg_temp.review_only(public.manual_sms_cancel(p||jsonb_build_object('proof',gen_random_uuid())))
      AND pg_temp.review_only(public.manual_sms_finish(p||proof||'{"state":"uncertain"}')),
      'no adoption, cancellation or early finish');
    BEGIN
      PERFORM public.sms_start_dispatch(org,dispatch_key);
      RAISE EXCEPTION 'Legacy manual start succeeded';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
      PERFORM public.sms_cancel_prepared_dispatch(org,dispatch_key);
      RAISE EXCEPTION 'Legacy cancellation succeeded';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
      PERFORM set_config('agentflow.manual_sms_operation','begin',true);
      UPDATE public.sms_dispatches SET state='attempting' WHERE organization_id=org AND request_key=dispatch_key;
      RAISE EXCEPTION 'Manual state changed without permission';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    q:=p||proof;
    PERFORM pg_temp.require_sms(public.manual_sms_begin(q)->>'result'='granted','managed begin');
    PERFORM pg_temp.require_sms(pg_temp.review_only(public.manual_sms_begin(q))
      AND pg_temp.review_only(public.manual_sms_cancel(q)),'managed start cannot repeat or cancel');
    BEGIN
      PERFORM public.sms_finish_dispatch(org,dispatch_key,'failed',NULL,NULL,'rejected');
      RAISE EXCEPTION 'Legacy finish succeeded';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    q:=q||jsonb_build_object('state','accepted','status','queued','sid','SM'||repeat(o::text,32));
    PERFORM pg_temp.require_sms(public.manual_sms_finish(q)->>'result'='recorded','managed receipt saved');
    reply:=public.manual_sms_resolve(p);
    PERFORM pg_temp.require_sms(reply->>'result'='accepted' AND reply->>'message_id' IS NOT NULL
      AND reply->>'provider_sid'=q->>'sid' AND NOT reply ? 'proof'
      AND pg_temp.review_only(public.manual_sms_finish(q||'{"state":"uncertain"}'))
      AND pg_temp.review_only(public.manual_sms_begin(p||'{"route":"direct"}')),
      'managed receipt binding and no route fallback');
    p:=pg_temp.managed(o,431);
    q:=p||public.manual_sms_prepare(p);
    PERFORM pg_temp.require_sms(public.manual_sms_cancel(q)->>'result'='cancelled'
      AND pg_temp.review_only(public.manual_sms_cancel(q))
      AND pg_temp.review_only(public.manual_sms_begin(q)),'only creator cancels once');
  END LOOP;
END $$;
RESET ROLE;
SELECT pg_temp.require_sms(NOT EXISTS(SELECT FROM private.manual_sms_requests
  WHERE organization_id IN (pg_temp.mid(1),pg_temp.mid(2)) AND permit IS NOT NULL),'no unused operation permission');

-- A final decision may differ from the successful prepare. No state transition
-- or new capability is returned after authority is lost.
SAVEPOINT changed;
DO $$
DECLARE p jsonb:=pg_temp.managed(1,432);
BEGIN
  SET LOCAL ROLE service_role;
  p:=p||public.manual_sms_prepare(p);
  RESET ROLE;
  UPDATE public.leads SET user_id=pg_temp.mid(14),assigned_agent_id=pg_temp.mid(14) WHERE id=pg_temp.mid(101);
  SET LOCAL ROLE service_role;
  PERFORM pg_temp.require_sms(public.manual_sms_begin(p)->>'result'='denied'
    AND pg_temp.review_only(public.manual_sms_resolve(p)),'transfer before authorization');
  PERFORM pg_temp.require_sms(public.manual_sms_cancel(p)->>'result'='cancelled','cancel denied attempt');
  RESET ROLE;
END $$;
ROLLBACK TO SAVEPOINT changed;

SAVEPOINT changed_policy;
DO $$
DECLARE p jsonb:=pg_temp.managed(1,433);
BEGIN
  SET LOCAL ROLE service_role;
  p:=p||public.manual_sms_prepare(p);
  RESET ROLE;
  UPDATE public.sms_agency_policies SET send_enabled=false WHERE organization_id=pg_temp.mid(1);
  SET LOCAL ROLE service_role;
  PERFORM pg_temp.require_sms(public.manual_sms_begin(p)->>'result'='denied','policy disabled after prepare');
  RESET ROLE;
  UPDATE public.sms_agency_policies SET send_enabled=true WHERE organization_id=pg_temp.mid(1);
  UPDATE public.a2p_numbers SET status='pending_registration' WHERE organization_id=pg_temp.mid(1);
  SET LOCAL ROLE service_role;
  PERFORM pg_temp.require_sms(public.manual_sms_begin(p)->>'result'='denied','registration withdrawn after prepare');
  RESET ROLE;
  UPDATE public.a2p_numbers SET status='registered' WHERE organization_id=pg_temp.mid(1);
  INSERT INTO public.dnc_list(organization_id,phone_number,reason,added_by)
    VALUES(pg_temp.mid(1),p->>'to','Synthetic',pg_temp.mid(13));
  SET LOCAL ROLE service_role;
  PERFORM pg_temp.require_sms(public.manual_sms_begin(p)->>'result'='denied','DNC after prepare');
  RESET ROLE;
END $$;
ROLLBACK TO SAVEPOINT changed_policy;

-- Ordinary automated reservations retain their original state transitions.
SAVEPOINT nonmanual;
INSERT INTO public.sms_dispatches(organization_id,request_key,payload_hash,phone_e164,from_number,body,purpose,evidence_ids)
  VALUES(pg_temp.mid(1),'synthetic-informational',repeat('b',64),'+12025550188','+12065550191',
         'synthetic','informational',ARRAY[pg_temp.mid(601)]);
SET LOCAL ROLE service_role;
SELECT pg_temp.require_sms(public.sms_start_dispatch(pg_temp.mid(1),'synthetic-informational'),
  'independent nonmanual path');
SELECT pg_temp.require_sms(public.sms_finish_dispatch(pg_temp.mid(1),'synthetic-informational',
  'failed',NULL,NULL,'test')->>'state'='failed','independent nonmanual outcome');
ROLLBACK TO SAVEPOINT nonmanual;

INSERT INTO private.contact_number_settings(organization_id,sms_mode) VALUES(pg_temp.mid(1),'enforced')
  ON CONFLICT(organization_id) DO UPDATE SET sms_mode='enforced';
UPDATE public.leads SET phone='+12025550187' WHERE id=pg_temp.mid(101);
SET LOCAL ROLE service_role;
DO $$
DECLARE p jsonb:=pg_temp.managed(1,440)||jsonb_build_object('to','+12025550187','sticky',true,
    'expected',pg_temp.mid(301),'preferred','+12065550191','first',true,'generation',0);
  q jsonb; reply jsonb;
BEGIN
  BEGIN
    PERFORM public.manual_sms_prepare(p||'{"generation":3}');
    RAISE EXCEPTION 'stale generation permitted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'affinity_first_contact_changed' THEN RAISE; END IF;
  END;
  q:=p||public.manual_sms_prepare(p);
  PERFORM pg_temp.require_sms(q->>'result'='prepared' AND q->>'proof' IS NOT NULL
    AND pg_temp.review_only(public.manual_sms_resolve(p||'{"generation":1}'))
    AND pg_temp.review_only(public.manual_sms_prepare(p)),'first-use creator and generation');
  BEGIN
    PERFORM public.sms_start_first_contact_dispatch(pg_temp.mid(1),'manual:'||(p->>'actor')||':'||(p->>'request'));
    RAISE EXCEPTION 'legacy first use start succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM pg_temp.require_sms(public.manual_sms_begin(q)->>'result'='granted','first-use start');
  PERFORM pg_temp.require_sms(public.manual_sms_finish(q||'{"state":"failed","error":"21610"}')->>'result'='recorded',
    'confirmed first-use rejection');
  reply:=public.manual_sms_resolve(p);
  PERFORM pg_temp.require_sms(reply->>'result'='failed' AND reply->>'provider_sid' IS NULL
    AND reply->>'error_code'='first_contact_4xx:21610' AND pg_temp.review_only(public.manual_sms_begin(q)),
    'first-use rejection proof retained without reopening submission');
END $$;
RESET ROLE;
SELECT pg_temp.require_sms(EXISTS(SELECT FROM public.sms_suppressions WHERE organization_id=pg_temp.mid(1)
    AND phone_e164='+12025550187' AND reason='provider_block')
  AND EXISTS(SELECT FROM private.contact_number_affinities WHERE organization_id=pg_temp.mid(1)
    AND phone_e164='+12025550187' AND sms_state='unassigned'),'first-use suppression and reservation release');

UPDATE public.leads SET phone='+12025550186' WHERE id=pg_temp.mid(101);
SET LOCAL ROLE service_role;
DO $$
DECLARE p jsonb:=pg_temp.managed(1,441)||jsonb_build_object('to','+12025550186','sticky',true,
    'expected',pg_temp.mid(301),'preferred','+12065550191','override',pg_temp.mid(301));
  q jsonb;
BEGIN
  q:=p||public.manual_sms_prepare(p);
  PERFORM pg_temp.require_sms(public.manual_sms_begin(q)->>'result'='granted','one-time override start');
  PERFORM pg_temp.require_sms(public.manual_sms_finish(q||'{"state":"uncertain","error":"transport_unknown"}')->>'result'='recorded',
    'uncertain outcome saved');
  PERFORM pg_temp.require_sms(public.manual_sms_resolve(p)->>'result'='uncertain'
    AND pg_temp.review_only(public.manual_sms_prepare(p))
    AND pg_temp.review_only(public.manual_sms_begin(q))
    AND pg_temp.review_only(public.manual_sms_resolve(p-'override')),'no automatic retry or override changes');
END $$;
RESET ROLE;
SELECT pg_temp.require_sms(NOT EXISTS(SELECT FROM private.contact_number_affinities
  WHERE organization_id=pg_temp.mid(1) AND phone_e164='+12025550186' AND sms_number_id IS NOT NULL),
  'one-time override leaves no assignment');
ROLLBACK;
