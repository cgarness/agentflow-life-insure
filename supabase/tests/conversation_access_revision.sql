-- Isolated synthetic runner only. Compare the markers through the public RPC
-- as authenticated callers. Never read marker contents to derive expectations.
BEGIN;
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'This test requires the isolated synthetic SMS runner';
  END IF;
END $$;
SET LOCAL statement_timeout = '30s';

CREATE FUNCTION pg_temp.rid(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT ('09000200-12ab-4abc-8def-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.expect_revision(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Conversation revision: %',label; END IF;
END $$;
SELECT pg_temp.expect_revision((
  SELECT NOT p.prosecdef AND p.provolatile='s' AND p.proconfig=ARRAY['search_path=""']
    AND p.prorettype='text'::regtype AND NOT p.proretset AND p.prosqlbody IS NOT NULL
    AND has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
    AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')
  FROM pg_catalog.pg_proc p
  WHERE p.oid='public.conversation_access_revision(uuid,uuid,uuid,text)'::regprocedure
),'public wrapper uses caller rights and only authenticated users');
SELECT pg_temp.expect_revision(
  NOT has_schema_privilege('authenticated','private','USAGE')
  AND NOT has_function_privilege('authenticated','private.note_conversation_access_change()','EXECUTE')
  AND NOT EXISTS (
    SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) AS roles(name)
    WHERE has_table_privilege(roles.name,'private.conversation_access_changes','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  ),'marker table and trigger are private');

CREATE FUNCTION pg_temp.rrole(n integer) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT CASE n%10 WHEN 1 THEN 'Admin' WHEN 2 THEN 'Team Leader' ELSE 'Agent' END
$$;
INSERT INTO public.organizations(id,name)
VALUES (pg_temp.rid(1),'Revision A'),(pg_temp.rid(2),'Revision B');
INSERT INTO auth.users(id,email)
SELECT pg_temp.rid(n),'revision-'||n||'@example.invalid' FROM unnest(ARRAY[11,12,13,14,15,21,23]) n;
INSERT INTO public.profiles(id,organization_id,role,status,email)
SELECT pg_temp.rid(n),pg_temp.rid(n/10),pg_temp.rrole(n),'Active','revision-'||n||'@example.invalid'
FROM unnest(ARRAY[11,12,13,14,15,21,23]) n
ON CONFLICT (id) DO UPDATE SET organization_id=excluded.organization_id,
  role=excluded.role,status='Active',is_super_admin=false;
UPDATE public.profiles SET upline_id=pg_temp.rid(12) WHERE id=pg_temp.rid(13);
UPDATE public.profiles SET upline_id=upline_id WHERE id=pg_temp.rid(13);
-- No automation visibility cutover required to recheck ordinary CRM access.
INSERT INTO auth.sessions(id,user_id,created_at)
SELECT pg_temp.rid(500+n),pg_temp.rid(n),clock_timestamp() FROM unnest(ARRAY[11,12,13,14,15,21,23]) n;
INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,phone)
VALUES (pg_temp.rid(101),pg_temp.rid(1),pg_temp.rid(13),pg_temp.rid(13),'2025550101');
INSERT INTO public.clients(id,organization_id,assigned_agent_id)
VALUES (pg_temp.rid(102),pg_temp.rid(1),pg_temp.rid(13));
INSERT INTO public.recruits(id,organization_id,assigned_agent_id)
VALUES (pg_temp.rid(103),pg_temp.rid(1),pg_temp.rid(13));

CREATE FUNCTION pg_temp.revision_as(n integer, claim text DEFAULT NULL, sid integer DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.expect_revision(current_user='authenticated','must use authenticated role');
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object(
    'sub',pg_temp.rid(n),'role','authenticated','session_id',pg_temp.rid(coalesce(sid,n+500)),
    'app_metadata',jsonb_build_object('organization_id',pg_temp.rid(n/10),'role',coalesce(claim,pg_temp.rrole(n)))
  )::text,true);
END $$;

CREATE FUNCTION pg_temp.revision(n integer, viewer integer DEFAULT NULL, org integer DEFAULT NULL, role_name text DEFAULT NULL)
RETURNS text LANGUAGE sql AS $$
  SELECT public.conversation_access_revision(pg_temp.rid(n),pg_temp.rid(coalesce(viewer,n)),
    pg_temp.rid(coalesce(org,n/10)),coalesce(role_name,pg_temp.rrole(n)))
$$;

-- Save the pre-change marker once per viewer. Every scenario checks both the
-- viewers who must reload and everyone who should keep their current screen.
CREATE FUNCTION pg_temp.check_changes(changed integer[], label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE n integer; token text; setting text;
BEGIN
  FOREACH n IN ARRAY ARRAY[11,12,13,14,15,21,23] LOOP
    PERFORM pg_temp.revision_as(n);
    token := pg_temp.revision(n);
    PERFORM pg_temp.expect_revision(token ~ '^[0-9a-f]{32}$',label||' valid token for '||n);
    setting := 'agentflow.initial_revision_'||n;
    IF changed IS NULL THEN
      PERFORM set_config(setting,token,true);
    ELSE
      PERFORM pg_temp.expect_revision((token <> current_setting(setting)) = (n=ANY(changed)),label||' viewer '||n);
    END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claims','{}',true);
END $$;

SET LOCAL ROLE authenticated;
SELECT pg_temp.revision_as(13);
SELECT pg_temp.expect_revision(pg_temp.revision(14) IS NULL,'wrong actor');
SELECT pg_temp.expect_revision(pg_temp.revision(13,14) IS NULL,'unconfirmed View As');
SELECT pg_temp.expect_revision(pg_temp.revision(13,13,2) IS NULL,'wrong organization');
SELECT pg_temp.expect_revision(pg_temp.revision(13,13,1,'Admin') IS NULL,'wrong viewer role');
SELECT pg_temp.revision_as(13,'Agent',514);
SELECT pg_temp.expect_revision(pg_temp.revision(13) IS NULL,'session belongs to peer');
SELECT pg_temp.check_changes(NULL,'baseline');
RESET ROLE;
UPDATE public.leads SET first_name='Ordinary edit' WHERE id=pg_temp.rid(101);
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_changes('{}','non-ownership edit');
RESET ROLE;

-- Rewind each scenario to the original markers. Multiple writes in one
-- transaction may share a revision, including bulk transfers.
SAVEPOINT baseline;
UPDATE public.leads SET user_id=pg_temp.rid(14),assigned_agent_id=pg_temp.rid(14) WHERE id=pg_temp.rid(101);
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_changes('{12,13,14}','transfer lead');
ROLLBACK TO SAVEPOINT baseline;
UPDATE public.clients SET assigned_agent_id=pg_temp.rid(14) WHERE id=pg_temp.rid(102);
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_changes('{12,13,14}','transfer client');
ROLLBACK TO SAVEPOINT baseline;
UPDATE public.recruits SET assigned_agent_id=pg_temp.rid(14) WHERE id=pg_temp.rid(103);
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_changes('{12,13,14}','transfer recruit');
ROLLBACK TO SAVEPOINT baseline;
DELETE FROM public.leads WHERE id=pg_temp.rid(101);
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_changes('{11,12,13}','remove lead');
ROLLBACK TO SAVEPOINT baseline;
DELETE FROM public.clients WHERE id=pg_temp.rid(102);
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_changes('{11,12,13}','remove client');
ROLLBACK TO SAVEPOINT baseline;
DELETE FROM public.recruits WHERE id=pg_temp.rid(103);
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_changes('{11,12,13}','remove recruit');
ROLLBACK TO SAVEPOINT baseline;
UPDATE public.profiles SET upline_id=NULL WHERE id=pg_temp.rid(13);
SET LOCAL ROLE authenticated;
SELECT pg_temp.check_changes('{12}','remove direct report without changing any contacts');
ROLLBACK TO SAVEPOINT baseline;

UPDATE public.profiles SET role='Agent' WHERE id=pg_temp.rid(12);
UPDATE public.profiles SET status='Inactive' WHERE id=pg_temp.rid(14);
SET LOCAL ROLE authenticated;
SELECT pg_temp.revision_as(12);
SELECT pg_temp.expect_revision(pg_temp.revision(12)='refresh','demoted leader must refresh');
SELECT pg_temp.revision_as(12,'Agent');
SELECT pg_temp.expect_revision(pg_temp.revision(12) IS NULL,'old viewer role rejected after refresh');
SELECT pg_temp.expect_revision(pg_temp.revision(12,12,1,'Agent') ~ '^[0-9a-f]{32}$','new role accepted');
SELECT pg_temp.revision_as(14);
SELECT pg_temp.expect_revision(pg_temp.revision(14) IS NULL,'inactive viewer');
ROLLBACK;
