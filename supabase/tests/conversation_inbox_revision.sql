-- Isolated synthetic runner only. Compare the markers through the public RPC
-- as authenticated callers. Never read marker contents to derive expectations.
BEGIN;
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'This test requires the isolated synthetic SMS runner';
  END IF;
END $$;
SET LOCAL statement_timeout = '30s';

-- The sender rehearsal leaves synthetic receipts in one history. Compare
-- every field of every receipt, including those outside the test agencies.
CREATE TEMP TABLE inbox_dispatch_baseline ON COMMIT DROP AS
SELECT jsonb_agg(to_jsonb(d) ORDER BY d.organization_id,d.request_key) AS receipts
FROM public.sms_dispatches d;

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
  WHERE p.oid='public.conversation_inbox_revision(uuid,uuid,uuid,text)'::regprocedure
),'public wrapper uses caller rights and only authenticated users');
SELECT pg_temp.expect_revision(
  NOT has_schema_privilege('authenticated','private','USAGE')
  AND NOT has_function_privilege('authenticated','private.note_conversation_inbox_change()','EXECUTE')
  AND NOT EXISTS (
    SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) AS roles(name)
    WHERE has_table_privilege(roles.name,'private.conversation_inbox_changes','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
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
  SELECT public.conversation_inbox_revision(pg_temp.rid(n),pg_temp.rid(coalesce(viewer,n)),
    pg_temp.rid(coalesce(org,n/10)),coalesce(role_name,pg_temp.rrole(n)))
$$;

-- Compare consecutive activity markers and require independent, unmodified
-- access revisions. Only verified viewers may obtain the pair.
CREATE FUNCTION pg_temp.inbox_check(changed integer[], label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE n integer; token text; setting text;
BEGIN
  FOREACH n IN ARRAY ARRAY[11,12,13,14,15,21,23] LOOP
    PERFORM pg_temp.revision_as(n);
    token := pg_temp.revision(n);
    PERFORM pg_temp.expect_revision(token ~ '^[0-9a-f]{32}:[0-9a-f]{32}$',label||' valid pair for '||n);
    PERFORM pg_temp.expect_revision(split_part(token,':',1) =
      public.conversation_access_revision(pg_temp.rid(n),pg_temp.rid(n),pg_temp.rid(n/10),pg_temp.rrole(n)),
      label||' access parity for '||n);
    setting := 'agentflow.inbox_'||n;
    IF changed IS NOT NULL THEN
      PERFORM pg_temp.expect_revision((split_part(token,':',2) <> current_setting(setting)) = (n=ANY(changed)),
        label||' activity for '||n);
    END IF;
    PERFORM set_config(setting,split_part(token,':',2),true);
  END LOOP;
  PERFORM set_config('request.jwt.claims','{}',true);
END $$;

SET LOCAL ROLE authenticated;
SELECT pg_temp.revision_as(13);
SELECT pg_temp.expect_revision(pg_temp.revision(14) IS NULL,'wrong actor');
SELECT pg_temp.expect_revision(pg_temp.revision(13,14) IS NULL,'unconfirmed View As');
SELECT pg_temp.expect_revision(pg_temp.revision(13,13,2) IS NULL,'incorrect agency');
SELECT pg_temp.expect_revision(pg_temp.revision(13,13,1,'Admin') IS NULL,'incorrect role');
SELECT pg_temp.revision_as(13,'Agent',514);
SELECT pg_temp.expect_revision(pg_temp.revision(13) IS NULL,'session mismatch');
SELECT pg_temp.inbox_check(NULL,'baseline');
RESET ROLE;

INSERT INTO public.messages(id,organization_id,lead_id,direction,body,from_number,to_number)
VALUES(pg_temp.rid(300),pg_temp.rid(1),pg_temp.rid(101),'inbound','Synthetic legacy','+12025550122','+12025550179');
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,12,13}','legacy lead');
SELECT pg_temp.inbox_check('{}','stable without updates');
RESET ROLE;
UPDATE public.messages SET status='delivered' WHERE id=pg_temp.rid(300);
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,12,13}','status update');
RESET ROLE;

UPDATE public.clients SET assigned_agent_id=pg_temp.rid(14) WHERE id=pg_temp.rid(102);
UPDATE public.messages SET contact_id=pg_temp.rid(102),contact_type='client' WHERE id=pg_temp.rid(300);
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,12,13,14}','notify both sides of a relink');
RESET ROLE;
UPDATE public.messages SET body='Updated client history' WHERE id=pg_temp.rid(300);
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,14}','current client takes priority over legacy lead');
RESET ROLE;
DELETE FROM public.messages WHERE id=pg_temp.rid(300);
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,14}','removed SMS');
RESET ROLE;

INSERT INTO public.messages(id,organization_id,contact_id,contact_type,direction,body,from_number,to_number)
VALUES(pg_temp.rid(301),pg_temp.rid(1),pg_temp.rid(103),'recruit','inbound','Synthetic recruit','+12025550122','+12025550179');
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,12,13}','linked recruit');
RESET ROLE;
UPDATE public.recruits SET assigned_agent_id=pg_temp.rid(14) WHERE id=pg_temp.rid(103);
UPDATE public.messages SET body='Updated after transfer' WHERE id=pg_temp.rid(301);
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,14}','new owner after reassignment');
RESET ROLE;

INSERT INTO public.contact_emails(id,organization_id,contact_id,owner_user_id,provider,direction,external_message_id,from_email,received_at)
VALUES(pg_temp.rid(400),pg_temp.rid(1),pg_temp.rid(101),pg_temp.rid(13),'google','inbound','example-1','test@example.invalid',now());
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,12,13}','new email');
RESET ROLE;
UPDATE public.contact_emails SET subject='Edited' WHERE id=pg_temp.rid(400);
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,12,13}','email edit');
RESET ROLE;
DELETE FROM public.contact_emails WHERE id=pg_temp.rid(400);
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,12,13}','removed email');
RESET ROLE;
INSERT INTO public.contact_emails(id,organization_id,contact_id,owner_user_id,provider,direction,external_message_id,from_email,received_at)
VALUES(pg_temp.rid(401),pg_temp.rid(1),pg_temp.rid(101),pg_temp.rid(15),'microsoft','inbound','example-2','test@example.invalid',now());
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11}','mailbox and contact must both be in scope');
RESET ROLE;
INSERT INTO public.messages(id,organization_id,contact_id,contact_type,direction,body,from_number,to_number)
VALUES(pg_temp.rid(302),pg_temp.rid(2),pg_temp.rid(101),'lead','inbound','Unresolved','+12025550122','+12025550179');
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{}','contact in another agency');
RESET ROLE;
-- Automation history follows the current lead, independent of mailbox.
-- A session without a verified automation viewer gets no such signal.
INSERT INTO private.automation_messages(id,organization_id,run_id,node_id,contact_id,contact_type,channel,recipient,sender,owner_id,body)
VALUES(pg_temp.rid(410),pg_temp.rid(1),pg_temp.rid(411),'email',pg_temp.rid(101),'lead','email',
       'recipient@example.invalid','test@example.invalid',pg_temp.rid(15),'Synthetic');
INSERT INTO public.contact_emails(id,organization_id,contact_id,owner_user_id,provider,direction,external_message_id,from_email,sent_at,automation_message_id)
VALUES(pg_temp.rid(412),pg_temp.rid(1),pg_temp.rid(101),pg_temp.rid(15),'resend','outbound','example-3','test@example.invalid',now(),pg_temp.rid(410));
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{}','automation session not established');
RESET ROLE;
UPDATE private.automation_session_cutover SET visibility_cutover_at=installed_at WHERE visibility_cutover_at IS NULL;
UPDATE auth.sessions SET created_at=(SELECT visibility_cutover_at FROM private.automation_session_cutover)+interval '1 second'
  WHERE id IN (SELECT pg_temp.rid(500+n) FROM unnest(ARRAY[11,12,13,14,15,21,23]) n);
SET LOCAL ROLE authenticated;
DO $$ DECLARE n integer; BEGIN
  FOREACH n IN ARRAY ARRAY[11,12,13,14,15,21,23] LOOP
    PERFORM pg_temp.revision_as(n);
    PERFORM public.automation_session_context();
  END LOOP;
END $$;
SELECT pg_temp.inbox_check('{11,12,13}','automation session established');
RESET ROLE;
UPDATE public.contact_emails SET delivery_status='delivered' WHERE id=pg_temp.rid(412);
SET LOCAL ROLE authenticated;
SELECT pg_temp.inbox_check('{11,12,13}','automation follows the lead across mailboxes');
RESET ROLE;
UPDATE public.profiles SET role='Agent' WHERE id=pg_temp.rid(12);
DELETE FROM auth.sessions WHERE id=pg_temp.rid(513);
SET LOCAL ROLE authenticated;
SELECT pg_temp.revision_as(12);
SELECT pg_temp.expect_revision(pg_temp.revision(12)='refresh','stale claims');
SELECT pg_temp.revision_as(13);
SELECT pg_temp.expect_revision(pg_temp.revision(13) IS NULL,'signed out');
RESET ROLE;
SELECT pg_temp.expect_revision(
  (SELECT jsonb_agg(to_jsonb(d) ORDER BY d.organization_id,d.request_key)
   FROM public.sms_dispatches d)
  IS NOT DISTINCT FROM (SELECT receipts FROM pg_temp.inbox_dispatch_baseline),
  'no sends or changes to prior dispatches');
ROLLBACK;
