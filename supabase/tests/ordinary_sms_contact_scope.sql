-- Local synthetic suite only. Run in the isolated SMS database. No provider calls.
-- Every persona gets distinct authenticated claims. All fixture changes roll back.
BEGIN;
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'This test requires the isolated synthetic SMS runner';
  END IF;
END $$;
SET LOCAL statement_timeout = '30s';

CREATE FUNCTION pg_temp.sms_id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('09000000-12ab-4abc-8def-' || lpad(n::text, 12, '0'))::uuid
$$;

CREATE FUNCTION pg_temp.sms_expect(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Ordinary SMS scope: %', label; END IF;
END $$;

-- A and B each have a manager, one direct report and an unrelated peer.
INSERT INTO public.organizations(id, name)
VALUES (pg_temp.sms_id(1),'SMS access A'), (pg_temp.sms_id(2),'SMS access B');
INSERT INTO auth.users(id, email)
SELECT pg_temp.sms_id(n), 'sms-access-' || n || '@example.invalid'
FROM unnest(ARRAY[11,12,13,14,21,22,23,24]) n;
INSERT INTO public.profiles(id, organization_id, role, status, email)
SELECT pg_temp.sms_id(n), pg_temp.sms_id(n/10),
       CASE n%10 WHEN 1 THEN 'Admin' WHEN 2 THEN 'Team Leader' ELSE 'Agent' END,
       'Active', 'sms-access-' || n || '@example.invalid'
FROM unnest(ARRAY[11,12,13,14,21,22,23,24]) n
ON CONFLICT (id) DO UPDATE SET organization_id=excluded.organization_id,
  role=excluded.role, status='Active', is_super_admin=false;
UPDATE public.profiles SET upline_id=pg_temp.sms_id(12) WHERE id=pg_temp.sms_id(13);
UPDATE public.profiles SET upline_id=pg_temp.sms_id(22) WHERE id=pg_temp.sms_id(23);

-- The historical SMS test database stops at hierarchy M1. Its trigger reads the
-- stored upline. Save the same fixture values again to derive paths there too.
-- On M2 databases this is a no-op. Never set hierarchy_path directly.
UPDATE public.profiles SET upline_id=upline_id WHERE id IN (pg_temp.sms_id(13),pg_temp.sms_id(23));

-- Include the existing agreement prerequisite for notification and Realtime reads.
INSERT INTO private.communications_agreement_acceptances(actor_id,organization_id,version,terms_text)
SELECT pg_temp.sms_id(n),pg_temp.sms_id(n/10),version,terms_text
FROM private.current_communications_agreement() CROSS JOIN unnest(ARRAY[11,12,13,14,21,22,23,24]) n;

-- Group reporting access must never confer access to a member agency's texts.
INSERT INTO public.agency_groups(id,name,master_organization_id,created_by)
VALUES (pg_temp.sms_id(51),'SMS synthetic group',pg_temp.sms_id(1),pg_temp.sms_id(11));
INSERT INTO public.agency_group_members(agency_group_id,organization_id,role,status)
VALUES (pg_temp.sms_id(51),pg_temp.sms_id(1),'leader','active'),
       (pg_temp.sms_id(51),pg_temp.sms_id(2),'member','active');

-- A current session and a pre-cutover login exercise independent automation restrictions.
UPDATE private.automation_session_cutover SET visibility_cutover_at=installed_at WHERE visibility_cutover_at IS NULL;
INSERT INTO auth.sessions(id,user_id,created_at)
SELECT pg_temp.sms_id(500+n),pg_temp.sms_id(n),visibility_cutover_at+interval '1 second'
FROM private.automation_session_cutover CROSS JOIN unnest(ARRAY[11,12,13,14,21,22,23,24]) n;
INSERT INTO auth.sessions(id,user_id,created_at)
SELECT pg_temp.sms_id(613),pg_temp.sms_id(13),visibility_cutover_at-interval '1 second'
FROM private.automation_session_cutover;

-- No security definer or table access in test helpers. All reads run as the actual SQL role.
CREATE FUNCTION pg_temp.sms_login(n integer, claim text, sid integer DEFAULT NULL, org integer DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.sms_expect(current_user='authenticated','tests must run as authenticated');
  PERFORM set_config('request.jwt.claim.sub',pg_temp.sms_id(n)::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object(
    'sub',pg_temp.sms_id(n),'role','authenticated','session_id',pg_temp.sms_id(coalesce(sid,500+n)),
    'app_metadata',jsonb_build_object('organization_id',pg_temp.sms_id(coalesce(org,n/10)),'role',claim))::text,true);
END $$;

CREATE FUNCTION pg_temp.sms_rows(expected integer[], label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual integer[];
BEGIN
  SELECT coalesce(array_agg(n ORDER BY n), ARRAY[]::integer[]) INTO actual
  FROM generate_series(301,330) n JOIN public.messages m ON m.id=pg_temp.sms_id(n);
  IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Ordinary SMS scope: % expected %, got %',label,expected,actual;
  END IF;
END $$;

-- The two agencies intentionally share a phone number. Only the current contact link is authority.
INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,imported_by_user_id,phone)
SELECT pg_temp.sms_id(k),pg_temp.sms_id(o),pg_temp.sms_id(u),pg_temp.sms_id(u),pg_temp.sms_id(i),phone
FROM (VALUES (101,1,13,13,'2025550101'),(102,1,14,14,'2025550102'),(103,1,NULL,14,'2025550103'),
             (104,1,12,12,'2025550104'),(201,2,23,23,'2025550101')) f(k,o,u,i,phone);
INSERT INTO public.clients(id,organization_id,assigned_agent_id)
VALUES (pg_temp.sms_id(111),pg_temp.sms_id(1),pg_temp.sms_id(14));
INSERT INTO public.recruits(id,organization_id,assigned_agent_id)
VALUES (pg_temp.sms_id(112),pg_temp.sms_id(1),pg_temp.sms_id(13));

INSERT INTO public.messages(id,organization_id,contact_id,contact_type,lead_id,direction,body,from_number,to_number)
SELECT pg_temp.sms_id(k),pg_temp.sms_id(o),pg_temp.sms_id(c),kind,pg_temp.sms_id(l),dir,
       'Synthetic scope check','+12025550101','+12025550102'
FROM (VALUES
 (301,1,101,'lead',101,'inbound'), (302,1,101,'lead',101,'outbound'),
 (303,1,NULL,NULL,101,'inbound'), (304,1,102,'lead',102,'inbound'),
 (305,1,111,'client',101,'outbound'), -- old lead owner must lose this converted thread
 (306,1,112,'recruit',NULL,'inbound'), (307,1,103,'lead',103,'inbound'),
 (308,1,104,'lead',104,'inbound'), (309,2,201,'lead',201,'inbound'),
 (310,1,201,'lead',101,'inbound'), -- foreign current contact, local historical lead
 (311,1,NULL,NULL,NULL,'inbound'), (312,1,999,'lead',101,'inbound'),
 (313,1,101,'client',101,'inbound'), (314,1,101,NULL,NULL,'inbound'),
 (315,1,NULL,'client',101,'inbound'), (316,1,101,'unknown',101,'inbound'),
 (317,1,NULL,'lead',101,'outbound')
) f(k,o,c,kind,l,dir);

INSERT INTO public.notifications(id,organization_id,user_id,type,title,body)
VALUES (pg_temp.sms_id(701),pg_temp.sms_id(1),pg_temp.sms_id(13),'inbound_sms','Test','Synthetic preview');

INSERT INTO private.automation_messages(id,organization_id,run_id,node_id,contact_id,contact_type,channel,recipient,sender,owner_id,body)
VALUES (pg_temp.sms_id(401),pg_temp.sms_id(1),pg_temp.sms_id(402),'sms',pg_temp.sms_id(101),
        'lead','sms','+12025550101','+12025550102',pg_temp.sms_id(13),'Synthetic');
INSERT INTO public.messages(id,organization_id,contact_id,contact_type,direction,body,from_number,to_number,automation_message_id)
VALUES (pg_temp.sms_id(318),pg_temp.sms_id(1),pg_temp.sms_id(101),'lead','outbound','Synthetic',
        '+12025550102','+12025550101',pg_temp.sms_id(401));

SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(14,'Agent');
SELECT pg_temp.sms_expect(NOT EXISTS(SELECT FROM public.leads WHERE id=pg_temp.sms_id(101)),'peer lacks parent lead');
SELECT pg_temp.sms_rows(ARRAY[304,305],'peer cannot read unrelated inbound, outbound or legacy texts');
SELECT pg_temp.sms_expect(NOT EXISTS (SELECT FROM public.notifications WHERE id=pg_temp.sms_id(701)),
                          'peer cannot read owner notification');
SELECT pg_temp.sms_login(12,'Team Leader');
SELECT pg_temp.sms_expect(public.is_ancestor_of(auth.uid(),pg_temp.sms_id(13))
   AND NOT public.is_ancestor_of(auth.uid(),pg_temp.sms_id(14)), 'agency A hierarchy fixture');
SELECT pg_temp.sms_expect(NOT EXISTS(SELECT FROM public.leads WHERE id=pg_temp.sms_id(102)),'leader lacks unrelated lead');
SELECT pg_temp.sms_rows(ARRAY[301,302,303,306,308,317],'leader sees self and downline only');
SELECT pg_temp.sms_login(13,'Agent',613);
SELECT pg_temp.sms_rows(ARRAY[301,302,303,306,317],'older session retains ordinary but not automated history');
SELECT pg_temp.sms_login(13,'Agent');
SELECT public.automation_session_context();
SELECT pg_temp.sms_rows(ARRAY[301,302,303,306,317,318],'owner has ordinary and authorized automated history');
SELECT pg_temp.sms_expect(EXISTS (SELECT FROM public.notifications WHERE id=pg_temp.sms_id(701)),
                          'owner sees notification');
SELECT pg_temp.sms_expect(EXISTS (SELECT FROM public.messages WHERE id=pg_temp.sms_id(302)
                          AND organization_id=pg_temp.sms_id(1) AND direction='outbound' AND status='sent'),
                          'owner can read back a saved send receipt');
SELECT pg_temp.sms_login(11,'Admin');
SELECT pg_temp.sms_rows(ARRAY[301,302,303,304,305,306,307,308,317],'agency Admin requires a resolvable same-agency contact');
SELECT pg_temp.sms_login(21,'Admin');
SELECT pg_temp.sms_rows(ARRAY[309],'other agency Admin');
SELECT pg_temp.sms_login(22,'Team Leader');
SELECT pg_temp.sms_expect(public.is_ancestor_of(auth.uid(),pg_temp.sms_id(23)), 'agency B hierarchy fixture');
SELECT pg_temp.sms_rows(ARRAY[309],'other agency leader');
SELECT pg_temp.sms_login(23,'Agent');
SELECT pg_temp.sms_rows(ARRAY[309],'other agency owner');
SELECT pg_temp.sms_login(24,'Agent');
SELECT pg_temp.sms_rows('{}','other agency peer');
-- A SELECT change must leave cross-agency writes forbidden. No transmission takes place.
DO $$
BEGIN
  INSERT INTO public.messages(organization_id,contact_id,contact_type,direction,body,from_number,to_number)
  VALUES (pg_temp.sms_id(1),pg_temp.sms_id(101),'lead','outbound','Synthetic','+12025550101','+12025550102');
  RAISE EXCEPTION 'unexpected cross-agency write';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
SELECT pg_temp.sms_login(13,'Agent',NULL,2);
-- Automation evaluates its own server-side session and the actor's stored agency.
-- A conflicting organization claim must not reveal ANY ordinary rows or any B data.
SELECT pg_temp.sms_expect(NOT EXISTS (
  SELECT FROM public.messages WHERE automation_message_id IS NULL OR organization_id<>pg_temp.sms_id(1)
), 'conflicting organization claim');
SELECT pg_temp.sms_login(14,'Admin');
SELECT pg_temp.sms_rows(ARRAY[304,305],'stale Admin claim cannot grant peer access');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);

-- A searchable lead pool is deliberately wider than Conversations.
INSERT INTO public.role_permissions(organization_id,role,permissions)
SELECT pg_temp.sms_id(1),r,'{"contacts":{"contacts.leads.view_all":true,"contacts.leads.view_unassigned":true}}'::jsonb
FROM unnest(ARRAY['Agent','Team Leader']) r
ON CONFLICT (organization_id,role) DO UPDATE SET permissions=excluded.permissions;
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(14,'Agent');
SELECT pg_temp.sms_expect((SELECT count(*)=2 FROM public.leads WHERE id IN (pg_temp.sms_id(101),pg_temp.sms_id(103))),
                          'broader search permission is actually active');
SELECT pg_temp.sms_expect(public.contact_history_contact_visible(pg_temp.sms_id(1),pg_temp.sms_id(101),'lead'),
                          'contact visibility alone would incorrectly include this conversation');
SELECT pg_temp.sms_rows(ARRAY[304,305],'search access does not authorize peer or unassigned SMS');
SELECT pg_temp.sms_login(12,'Team Leader');
SELECT pg_temp.sms_rows(ARRAY[301,302,303,306,308,317],'leader pool access does not add unrelated conversations');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);

-- Even a matching historical lead ID cannot supply a missing current contact type.
INSERT INTO public.messages(id,organization_id,contact_id,lead_id,direction,body,from_number,to_number)
VALUES (pg_temp.sms_id(319),pg_temp.sms_id(1),pg_temp.sms_id(101),pg_temp.sms_id(101),'outbound',
        'Synthetic','+12025550101','+12025550102');
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(13,'Agent');
SELECT pg_temp.sms_expect(NOT EXISTS (SELECT FROM public.messages WHERE id=pg_temp.sms_id(319)),
                          'matching old ID does not infer missing current type');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);

SAVEPOINT leader_downgrade;
UPDATE public.profiles SET role='Agent' WHERE id=pg_temp.sms_id(12);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(12,'Team Leader');
SELECT pg_temp.sms_rows(ARRAY[308],'demoted leader retains only own conversation despite stale claim');
ROLLBACK TO SAVEPOINT leader_downgrade;

UPDATE public.leads SET user_id=pg_temp.sms_id(14),assigned_agent_id=pg_temp.sms_id(14) WHERE id=pg_temp.sms_id(101);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(13,'Agent');
SELECT pg_temp.sms_rows(ARRAY[306],'previous owner loses transferred texts including automated history');
SELECT pg_temp.sms_login(12,'Team Leader');
SELECT pg_temp.sms_rows(ARRAY[306,308],'previous hierarchy loses transferred texts');
SELECT pg_temp.sms_login(14,'Agent');
SELECT pg_temp.sms_rows(ARRAY[301,302,303,304,305,317],'new owner gains lead texts and keeps the converted client');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);

UPDATE public.profiles SET role='Agent' WHERE id=pg_temp.sms_id(11);
UPDATE public.profiles SET status='Inactive' WHERE id=pg_temp.sms_id(14);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(11,'Admin');
SELECT pg_temp.sms_rows('{}','demotion takes effect before token refresh');
SELECT pg_temp.sms_login(14,'Agent');
SELECT pg_temp.sms_rows('{}','inactive account');
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);
SELECT pg_temp.sms_rows('{}','cleared identity');
SELECT pg_temp.sms_login(23,'Agent');
SELECT pg_temp.sms_rows(ARRAY[309],'new identity after sign-out');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);

SELECT 'PASS ordinary SMS contact scope' AS result;
ROLLBACK;
