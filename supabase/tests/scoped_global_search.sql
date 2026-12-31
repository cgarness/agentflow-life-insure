-- Local item 09. Requires the synthetic SMS rehearsal database, no provider traffic.
BEGIN;
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'This test requires the isolated synthetic SMS runner';
  END IF;
END $$;
SET LOCAL statement_timeout = '30s';

CREATE FUNCTION pg_temp.sid(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT ('09000100-12ab-4abc-8def-' || lpad(n::text,12,'0'))::uuid
$$;

CREATE FUNCTION pg_temp.expect_search(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Global search: %', label; END IF;
END $$;

SELECT pg_temp.expect_search((
  SELECT NOT p.prosecdef AND p.provolatile='s' AND p.proconfig=ARRAY['search_path=""']
    AND has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
    AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')
    AND NOT has_schema_privilege('authenticated','private','USAGE')
  FROM pg_catalog.pg_proc p WHERE p.oid='public.global_search(text)'::regprocedure
),'only authenticated callers, with their own row policies');

CREATE FUNCTION pg_temp.search_as(n integer, claim text, org integer DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.expect_search(current_user='authenticated','must run as authenticated');
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object(
    'sub',pg_temp.sid(n),'role','authenticated',
    'app_metadata',jsonb_build_object('organization_id',pg_temp.sid(coalesce(org,n/10)),'role',claim)
  )::text,true);
END $$;

-- Check the complete result, including unexpected rows of any type.
CREATE FUNCTION pg_temp.hits(term text, expected integer[], label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual uuid[];
BEGIN
  PERFORM pg_temp.expect_search(current_user='authenticated','must search as authenticated');
  actual := ARRAY(SELECT s.id FROM public.global_search(term) s ORDER BY s.id);
  IF actual IS DISTINCT FROM ARRAY(SELECT pg_temp.sid(n) FROM unnest(expected) n ORDER BY n) THEN
    RAISE EXCEPTION 'Global search: % expected %, got %',label,expected,actual;
  END IF;
END $$;

INSERT INTO public.organizations(id,name)
VALUES (pg_temp.sid(1),'Search A'), (pg_temp.sid(2),'Search B');
INSERT INTO auth.users(id,email)
SELECT pg_temp.sid(n),'search-'||n||'@example.invalid' FROM unnest(ARRAY[11,12,13,14,21,23]) n;
INSERT INTO public.profiles(id,organization_id,role,status,email)
SELECT pg_temp.sid(n),pg_temp.sid(n/10),
  CASE n%10 WHEN 1 THEN 'Admin' WHEN 2 THEN 'Team Leader' ELSE 'Agent' END,
  'Active','search-'||n||'@example.invalid' FROM unnest(ARRAY[11,12,13,14,21,23]) n
ON CONFLICT (id) DO UPDATE SET organization_id=excluded.organization_id,
  role=excluded.role,status='Active',is_super_admin=false;
UPDATE public.profiles SET upline_id=pg_temp.sid(12) WHERE id=pg_temp.sid(13);
-- Historical M1 fixtures need one additional save for the stored upline.
UPDATE public.profiles SET upline_id=upline_id WHERE id=pg_temp.sid(13);

-- Calls and campaigns retain their communications agreement requirement.
INSERT INTO private.communications_agreement_acceptances(actor_id,organization_id,version,terms_text)
SELECT pg_temp.sid(n),pg_temp.sid(n/10),version,terms_text
FROM private.current_communications_agreement() CROSS JOIN unnest(ARRAY[11,12,13,14,21,23]) n;

-- Two same-agency agents on separate teams and one in another agency.
-- Both agencies share the first agent's phone number.
INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,first_name,last_name,phone,email)
SELECT pg_temp.sid(k),pg_temp.sid(n/10),pg_temp.sid(n),pg_temp.sid(n),'ScopeCheck','Lead'||k,phone,
  'record'||k||'@example.invalid' FROM (VALUES
    (101,13,'2025550101'),(102,14,'2025550102'),(103,23,'2025550101')
  ) f(k,n,phone);
INSERT INTO public.clients(id,organization_id,assigned_agent_id,first_name,last_name,phone)
SELECT pg_temp.sid(k),pg_temp.sid(n/10),pg_temp.sid(n),'ScopeCheck','Client'||k,phone
FROM (VALUES (111,13,'2025550111'),(112,14,'2025550112'),(113,23,'2025550113')) f(k,n,phone);
INSERT INTO public.recruits(id,organization_id,assigned_agent_id,first_name,last_name,phone)
SELECT pg_temp.sid(k),pg_temp.sid(n/10),pg_temp.sid(n),'ScopeCheck','Recruit'||k,phone
FROM (VALUES (121,13,'2025550121'),(122,14,'2025550122'),(123,23,'2025550123')) f(k,n,phone);
INSERT INTO public.campaigns(id,organization_id,user_id,created_by,type,name)
SELECT pg_temp.sid(k),pg_temp.sid(n/10),pg_temp.sid(n),pg_temp.sid(n),'Personal','ScopeCheck Campaign'||k
FROM (VALUES (131,13),(132,14),(133,23)) f(k,n);
INSERT INTO public.calls(id,organization_id,agent_id,contact_id,contact_type,lead_id,contact_name,contact_phone)
SELECT pg_temp.sid(k),pg_temp.sid(n/10),pg_temp.sid(n),pg_temp.sid(c),kind,pg_temp.sid(l),name,'2025550'||k
FROM (VALUES
  (141,13,101,NULL,NULL,'ScopeCheck Call141'), -- real dialer compatibility
  (142,14,102,'lead',NULL,'ScopeCheck Call142'),
  (143,23,103,'lead',NULL,'ScopeCheck Call143'),
  (144,13,102,'lead',NULL,'ScopeCheck Call144'), -- own call, peer contact
  (145,13,NULL,NULL,NULL,'ScopeCheck Standalone'),
  (151,13,111,'client',NULL,'LinkCheck Client'),
  (152,13,122,'recruit',101,'LinkCheck Recruit'), -- historical lead cannot authorize a peer recruit
  (153,13,NULL,'lead',101,'LinkCheck Legacy'),
  (154,13,103,'lead',NULL,'LinkCheck Foreign'),
  (155,13,999,'client',NULL,'LinkCheck Missing')
) f(k,n,c,kind,l,name);

SET LOCAL ROLE authenticated;
-- A missing agency must return no rows even on the first call in a session.
-- Use populated tables and a matching term so an empty fixture cannot pass.
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);
SELECT pg_temp.hits('ScopeCheck','{}','empty claims');
DO $incomplete$
DECLARE
  claims jsonb;
  actor integer;
BEGIN
  FOREACH actor IN ARRAY ARRAY[13,23] LOOP
    PERFORM pg_temp.search_as(actor,'Agent');
    claims := auth.jwt();
    PERFORM set_config('request.jwt.claims',(claims - 'app_metadata')::text,true);
    PERFORM pg_temp.hits('ScopeCheck','{}','no app metadata');
    PERFORM set_config('request.jwt.claims',(claims #- '{app_metadata,organization_id}')::text,true);
    PERFORM pg_temp.hits('ScopeCheck','{}','missing agency');
    PERFORM set_config('request.jwt.claims',
      jsonb_set(claims,'{app_metadata,organization_id}','null')::text,true);
    PERFORM pg_temp.hits('ScopeCheck','{}','null agency');
    PERFORM set_config('request.jwt.claims',
      jsonb_set(claims,'{app_metadata,organization_id}','""')::text,true);
    PERFORM pg_temp.hits('ScopeCheck','{}','blank agency');
    PERFORM set_config('request.jwt.claims',
      jsonb_set(claims,'{app_metadata,organization_id}','"invalid"')::text,true);
    PERFORM pg_temp.hits('ScopeCheck','{}','malformed agency');
    PERFORM set_config('request.jwt.claims',claims::text,true);
    PERFORM pg_temp.hits('ScopeCheck',
      CASE actor WHEN 13 THEN ARRAY[101,111,121,131,141,145] ELSE ARRAY[103,113,123,133,143] END,
      'valid session after incomplete claims');
  END LOOP;
END $incomplete$;
SELECT pg_temp.search_as(13,'Agent');
SELECT pg_temp.hits('  scopeCHECK  ','{101,111,121,131,141,145}','own results only');
SELECT pg_temp.hits('LinkCheck','{151,153}','typed, legacy, unresolved and foreign links');
SELECT pg_temp.hits('2025550101','{101}','phone match in home agency only');
SELECT pg_temp.hits('2025550102','{}','peer phone hidden');
SELECT pg_temp.hits('record102@','{}','peer email hidden');
SELECT pg_temp.hits('2025550144','{}','own call cannot reveal a peer contact');
SELECT pg_temp.hits('s','{}','short term');
SELECT pg_temp.hits(NULL,'{}','null term');
SELECT pg_temp.expect_search((
  SELECT array_agg(result_type)=ARRAY['lead','client','recruit','campaign','conversation','conversation']
    AND array_agg(relevance)=ARRAY[100,90,80,70,60,60]
  FROM public.global_search('ScopeCheck')
),'result types and ranking preserved');
SELECT pg_temp.expect_search((
  SELECT title='ScopeCheck Lead101' AND subtitle='2025550101' AND match_field='email'
  FROM public.global_search('record101@')
),'own record label, subtitle and match type');
SELECT pg_temp.search_as(12,'Team Leader');
SELECT pg_temp.hits('ScopeCheck','{101,111,121,131,132,141,145}','direct report and visible campaigns');
SELECT pg_temp.search_as(11,'Admin');
SELECT pg_temp.hits('ScopeCheck','{101,102,111,112,121,122,131,132,141,142,144,145}','agency Admin');
SELECT pg_temp.hits('LinkCheck','{151,152,153}','Admin cannot resolve a foreign or missing link');
SELECT pg_temp.search_as(21,'Admin');
SELECT pg_temp.hits('ScopeCheck','{103,113,123,133,143}','other agency');
SELECT pg_temp.search_as(13,'Agent',2);
SELECT pg_temp.hits('ScopeCheck','{}','mismatched agency');
SELECT pg_temp.search_as(13,'Agent');
SELECT set_config('request.jwt.claims',(auth.jwt() || '{"is_super_admin":true}'::jsonb)::text,true);
SELECT pg_temp.hits('ScopeCheck','{}','revoked platform claim');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);

-- A broader lead grant permits a searchable contact without granting SMS access.
SAVEPOINT lead_pool;
INSERT INTO public.role_permissions(organization_id,role,permissions)
VALUES (pg_temp.sid(1),'Agent','{"contacts":{"contacts.leads.view_all":true}}')
ON CONFLICT (organization_id,role) DO UPDATE SET permissions=excluded.permissions;
SET LOCAL ROLE authenticated;
SELECT pg_temp.search_as(13,'Agent');
SELECT pg_temp.hits('ScopeCheck','{101,102,111,121,131,141,144,145}','lead pool plus readable calls only');
SELECT pg_temp.expect_search(NOT public.manual_sms_contact_access(pg_temp.sid(1),pg_temp.sid(102),'lead'),
  'lead discovery does not grant conversation access');
ROLLBACK TO SAVEPOINT lead_pool;

UPDATE public.leads SET user_id=pg_temp.sid(14),assigned_agent_id=pg_temp.sid(14) WHERE id=pg_temp.sid(101);
SET LOCAL ROLE authenticated;
SELECT pg_temp.search_as(13,'Agent');
SELECT pg_temp.hits('ScopeCheck','{111,121,131,145}','old owner loses lead and related call');
SELECT pg_temp.hits('LinkCheck','{151}','old owner loses legacy call too');
SELECT pg_temp.search_as(14,'Agent');
SELECT pg_temp.hits('ScopeCheck','{101,102,112,122,132,142}','new owner gains lead, call policy still applies');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);

UPDATE public.profiles SET role='Agent' WHERE id IN (pg_temp.sid(11),pg_temp.sid(12));
UPDATE public.profiles SET status='Inactive' WHERE id=pg_temp.sid(14);
SET LOCAL ROLE authenticated;
SELECT pg_temp.search_as(11,'Admin');
SELECT pg_temp.hits('ScopeCheck','{}','demoted Admin with stale token');
SELECT pg_temp.search_as(12,'Team Leader');
SELECT pg_temp.hits('ScopeCheck','{}','demoted Team Leader with stale token');
SELECT pg_temp.search_as(14,'Agent');
SELECT pg_temp.hits('ScopeCheck','{}','inactive owner');
RESET ROLE;

SELECT pg_temp.expect_search((
  SELECT p.proisstrict AND NOT p.prosecdef AND p.provolatile='s' AND p.proconfig=ARRAY['search_path=""']
    AND has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
    AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')
  FROM pg_catalog.pg_proc p WHERE p.oid='private.search_visible_records(text)'::regprocedure
),'protected query skips null input and retains caller permissions');

ROLLBACK;
