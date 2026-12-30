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

SELECT pg_temp.sms_expect((
  SELECT NOT p.prosecdef AND p.provolatile='s'
    AND has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
    AND NOT has_schema_privilege('authenticated','private','USAGE')
  FROM pg_catalog.pg_proc p
  WHERE p.oid='private.sms_preview_visible(uuid,uuid,text)'::regprocedure
),'predicate stays private and runs with caller permissions');

SELECT pg_temp.sms_expect((
  SELECT NOT p.prosecdef AND p.provolatile='s' AND p.proconfig=ARRAY['search_path=""']
    AND p.prorettype='boolean'::regtype AND NOT p.proretset
    AND p.proargnames=ARRAY['p_org','p_id','p_type']
    AND p.prosqlbody IS NOT NULL AND EXISTS (
      SELECT FROM pg_catalog.pg_depend d
      WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.refclassid='pg_proc'::regclass
        AND d.refobjid='private.sms_preview_visible(uuid,uuid,text)'::regprocedure
    )
    AND has_function_privilege('authenticated',p.oid,'EXECUTE')
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
    AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')
    AND NOT EXISTS (
      SELECT FROM pg_catalog.aclexplode(p.proacl) a
      WHERE a.grantee<>p.proowner AND (a.grantee<>'authenticated'::regrole OR a.is_grantable)
    )
  FROM pg_catalog.pg_proc p
  WHERE p.oid='public.manual_sms_contact_access(uuid,uuid,text)'::regprocedure
),'manual check binds the private predicate once and executes only for authenticated callers');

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

-- An independent expectation for every typed parent. A NULL decision fails
-- the test, including for a parent that the authenticated actor cannot see.
CREATE FUNCTION pg_temp.sms_manual(expected integer[], label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE target record; actual boolean;
BEGIN
  FOR target IN SELECT * FROM (VALUES
    (101,1,'lead'), (102,1,'lead'), (103,1,'lead'), (104,1,'lead'),
    (111,1,'client'), (112,1,'recruit'), (201,2,'lead')
  ) f(id,org,kind) LOOP
    actual := public.manual_sms_contact_access(pg_temp.sms_id(target.org),pg_temp.sms_id(target.id),target.kind);
    IF actual IS DISTINCT FROM (target.id=ANY(expected)) THEN
      RAISE EXCEPTION 'Manual SMS: % contact % got %',label,target.id,actual;
    END IF;
  END LOOP;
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

-- Check the same contacts before any message, activity or notification exists.
SAVEPOINT first_manual_sms;
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(13,'Agent');
SELECT set_config('request.jwt.claim.sub','',true); -- only the JWT claims, as sent by PostgREST
SELECT pg_temp.sms_manual('{101,112}','first lead and recruit send');
SELECT pg_temp.sms_login(14,'Agent');
SELECT pg_temp.sms_manual('{102,111}','first client send, hidden lead denied');
SELECT pg_temp.sms_login(12,'Team Leader');
SELECT pg_temp.sms_manual('{101,104,112}','first send to self or downline');
SELECT pg_temp.sms_login(11,'Admin');
SELECT pg_temp.sms_manual('{101,102,103,104,111,112}','first send in home agency only');
SELECT pg_temp.sms_expect(NOT EXISTS (
  SELECT FROM (VALUES (1,101,'client'),(1,101,NULL),(1,101,'unknown'),(1,201,'lead'),
    (1,999,'lead'),(1,NULL,'lead'),(NULL,101,'lead')) f(org,id,kind)
  WHERE public.manual_sms_contact_access(pg_temp.sms_id(org),pg_temp.sms_id(id),kind) IS DISTINCT FROM false
),'Admin denied bad types, missing or foreign parents and null inputs');
ROLLBACK TO SAVEPOINT first_manual_sms;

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

-- Existing previews stay stored. Exercise both directions, converted contacts,
-- a foreign parent, a wrong type, and unrelated activity on a searchable lead.
INSERT INTO public.contact_activities(id,organization_id,contact_id,contact_type,activity_type,description)
SELECT pg_temp.sms_id(k),pg_temp.sms_id(o),pg_temp.sms_id(c),kind,'sms',description
FROM (VALUES
 (801,1,101,'lead','Received SMS: synthetic inbound'), (802,1,101,'lead','Sent SMS: synthetic outbound'),
 (803,1,102,'lead','Peer'), (804,1,103,'lead','Unassigned'), (805,1,111,'client','Converted'),
 (806,1,112,'recruit','Recruit'), (807,1,201,'lead','Foreign'), (808,1,101,'client','Wrong type'),
 (809,2,201,'lead','Agency B'), (810,1,104,'lead','Leader'), (811,NULL,101,'lead','Missing organization')
) f(k,o,c,kind,description);
INSERT INTO public.contact_activities(id,organization_id,contact_id,contact_type,activity_type,description)
VALUES (pg_temp.sms_id(820),pg_temp.sms_id(1),pg_temp.sms_id(101),'lead','note','Control');

-- Include deliberately misaddressed historical alerts. These rows exercise read
-- authorization independently of actual recipient selection in sms-preview-scope.ts.
INSERT INTO public.notifications(id,organization_id,user_id,type,title,body,metadata,event_key)
SELECT pg_temp.sms_id(k),pg_temp.sms_id(o),pg_temp.sms_id(u),'inbound_sms','Test','Synthetic preview',
       jsonb_build_object('contact_id',pg_temp.sms_id(c),'contact_type',kind),'sms-fixture:'||k
FROM (VALUES
 (701,1,13,101,'lead'), (702,1,14,101,'lead'), (703,1,12,101,'lead'),
 (704,1,12,103,'lead'), (705,1,11,103,'lead'), (706,1,14,111,'client'),
 (707,1,13,112,'recruit'), (708,2,23,201,'lead'), (709,1,11,201,'lead'),
 (710,1,13,101,'client'), (711,1,13,101,NULL), (712,1,13,999,'lead'),
 (713,1,12,102,'lead'), (714,1,14,103,'lead'), (715,1,13,101,'other')
) f(k,o,u,c,kind);
INSERT INTO public.notifications(id,organization_id,user_id,type,title,body,metadata)
SELECT pg_temp.sms_id(k),pg_temp.sms_id(1),pg_temp.sms_id(13),'inbound_sms','Test','Old preview',payload::jsonb
FROM (VALUES (716,'{}'), (717,'{"contact_type":"lead","contact_id":"bad-id"}'),
 (718,'{"contact_type":"lead","contact_id":{}}'), (719,'[]'),
 (720,'{"contact_type":"lead","contact_id":"09000000-12ab-4abc-8def-000000000101junk"}')
) f(k,payload);
INSERT INTO public.notifications(id,organization_id,user_id,type,title,body)
VALUES (pg_temp.sms_id(721),pg_temp.sms_id(1),pg_temp.sms_id(13),'system','Control','Unrelated');

-- The same user/event key may be delivered twice. Do not replace the first payload.
INSERT INTO public.notifications(organization_id,user_id,type,title,body,event_key)
VALUES (pg_temp.sms_id(1),pg_temp.sms_id(13),'inbound_sms','Retry','Retry','sms-fixture:701')
ON CONFLICT (user_id,event_key) DO NOTHING;
SELECT pg_temp.sms_expect((SELECT count(*)=1 AND bool_and(body='Synthetic preview')
  FROM public.notifications WHERE event_key='sms-fixture:701'),'duplicate delivery');

CREATE FUNCTION pg_temp.sms_previews(activities integer[], alerts integer[], label text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE seen integer[];
BEGIN
  SELECT coalesce(array_agg(n ORDER BY n),'{}') INTO seen
    FROM generate_series(801,811) n JOIN public.contact_activities a ON a.id=pg_temp.sms_id(n);
  IF seen IS DISTINCT FROM activities THEN
    RAISE EXCEPTION 'SMS activity: % expected %, got %',label,activities,seen;
  END IF;
  SELECT coalesce(array_agg(n ORDER BY n),'{}') INTO seen
    FROM generate_series(701,720) n JOIN public.notifications a ON a.id=pg_temp.sms_id(n);
  IF seen IS DISTINCT FROM alerts THEN
    RAISE EXCEPTION 'SMS alerts: % expected %, got %',label,alerts,seen;
  END IF;
END $$;

-- Check both read paths through the actual security-invoker history reader.
-- A user with broad search permission can open the lead and see its non-SMS note.
CREATE FUNCTION pg_temp.sms_history(allowed boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE activity jsonb; conversation jsonb;
BEGIN
  activity := public.get_contact_history_page(pg_temp.sms_id(101),'lead','activity')->'items';
  conversation := public.get_contact_history_page(pg_temp.sms_id(101),'lead','conversation','sms')->'items';
  PERFORM pg_temp.sms_expect(EXISTS(SELECT FROM jsonb_array_elements(activity) e
    WHERE e->'payload'->>'id'=pg_temp.sms_id(820)::text),'non-SMS history remains available');
  PERFORM pg_temp.sms_expect((SELECT count(*)=CASE WHEN allowed THEN 2 ELSE 0 END
    FROM jsonb_array_elements(activity) e WHERE e->'payload'->>'description' LIKE '%SMS: synthetic%'),
    'legacy previews in activity history');
  PERFORM pg_temp.sms_expect((EXISTS(SELECT FROM jsonb_array_elements(conversation) e
    WHERE e->'payload'->>'body'='Synthetic scope check'))=allowed,'message content in conversation history');
  IF NOT allowed THEN
    PERFORM pg_temp.sms_expect(conversation='[]' AND NOT EXISTS (
      SELECT FROM jsonb_array_elements(activity) e WHERE e->>'kind'='sms'
    ),'no SMS events in accessible contact history');
  END IF;
END $$;

-- Use the same resolver as the signed handler. A second agency sharing a number
-- does not create a collision. A second same-agency parent does.
SELECT pg_temp.sms_expect(public.resolve_inbound_contact(pg_temp.sms_id(1),'+12025550101')->>'contact_id'
  =pg_temp.sms_id(101)::text,'unique within agency');
SAVEPOINT duplicate_phone;
UPDATE public.clients SET phone='2025550101' WHERE id=pg_temp.sms_id(111);
SELECT pg_temp.sms_expect(public.resolve_inbound_contact(pg_temp.sms_id(1),'+12025550101')->>'resolution'
  ='ambiguous','ambiguous across contact types');
ROLLBACK TO SAVEPOINT duplicate_phone;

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
SELECT pg_temp.sms_manual('{102,111}','peer owns converted client');
SELECT pg_temp.sms_expect(NOT EXISTS (SELECT FROM public.notifications WHERE id=pg_temp.sms_id(701)),
                          'peer cannot read owner notification');
SELECT pg_temp.sms_previews('{803,805}','{706}','peer own rows only');
SELECT pg_temp.sms_login(12,'Team Leader');
SELECT pg_temp.sms_expect(public.is_ancestor_of(auth.uid(),pg_temp.sms_id(13))
   AND NOT public.is_ancestor_of(auth.uid(),pg_temp.sms_id(14)), 'agency A hierarchy fixture');
SELECT pg_temp.sms_expect(NOT EXISTS(SELECT FROM public.leads WHERE id=pg_temp.sms_id(102)),'leader lacks unrelated lead');
SELECT pg_temp.sms_rows(ARRAY[301,302,303,306,308,317],'leader sees self and downline only');
SELECT pg_temp.sms_manual('{101,104,112}','leader with history');
SELECT pg_temp.sms_previews('{801,802,806,810}','{703}','leader sees self and downline only');
SELECT pg_temp.sms_login(13,'Agent',613);
SELECT pg_temp.sms_rows(ARRAY[301,302,303,306,317],'older session retains ordinary but not automated history');
SELECT pg_temp.sms_login(13,'Agent');
SELECT public.automation_session_context();
SELECT pg_temp.sms_rows(ARRAY[301,302,303,306,317,318],'owner has ordinary and authorized automated history');
SELECT pg_temp.sms_manual('{101,112}','old lead grants no access to converted client');
SELECT pg_temp.sms_expect(EXISTS (SELECT FROM public.notifications WHERE id=pg_temp.sms_id(701)),
                          'owner sees notification');
SELECT pg_temp.sms_expect(EXISTS (SELECT FROM public.notifications WHERE id=pg_temp.sms_id(721)),
                          'unrelated notification available');
SELECT pg_temp.sms_previews('{801,802,806}','{701,707}','owner sees notification');
SELECT pg_temp.sms_history(true);
WITH touched AS (
  UPDATE public.notifications SET read=true WHERE id=pg_temp.sms_id(701) RETURNING id
)
SELECT pg_temp.sms_expect((SELECT count(*)=1 FROM touched),'owner can mark an authorized alert read');
SELECT pg_temp.sms_expect(EXISTS (SELECT FROM public.messages WHERE id=pg_temp.sms_id(302)
                          AND organization_id=pg_temp.sms_id(1) AND direction='outbound' AND status='sent'),
                          'owner can read back a saved send receipt');
SELECT pg_temp.sms_login(11,'Admin');
SELECT pg_temp.sms_rows(ARRAY[301,302,303,304,305,306,307,308,317],'agency Admin requires a resolvable same-agency contact');
SELECT pg_temp.sms_manual('{101,102,103,104,111,112}','Admin with history');
SELECT pg_temp.sms_previews('{801,802,803,804,805,806,810}','{705}','agency Admin requires a resolvable same-agency contact');
SELECT pg_temp.sms_history(true);
SELECT pg_temp.sms_login(21,'Admin');
SELECT pg_temp.sms_rows(ARRAY[309],'other agency Admin');
SELECT pg_temp.sms_manual('{201}','group member Admin');
SELECT pg_temp.sms_previews('{809}','{}','other agency Admin');
SELECT pg_temp.sms_login(22,'Team Leader');
SELECT pg_temp.sms_expect(public.is_ancestor_of(auth.uid(),pg_temp.sms_id(23)), 'agency B hierarchy fixture');
SELECT pg_temp.sms_rows(ARRAY[309],'other agency leader');
SELECT pg_temp.sms_manual('{201}','group member leader');
SELECT pg_temp.sms_previews('{809}','{}','other agency leader');
SELECT pg_temp.sms_login(23,'Agent');
SELECT pg_temp.sms_rows(ARRAY[309],'other agency owner');
SELECT pg_temp.sms_manual('{201}','same phone in another agency');
SELECT pg_temp.sms_previews('{809}','{708}','other agency owner');
SELECT pg_temp.sms_login(24,'Agent');
SELECT pg_temp.sms_rows('{}','other agency peer');
SELECT pg_temp.sms_manual('{}','group member peer');
SELECT pg_temp.sms_previews('{}','{}','other agency peer');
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
SELECT pg_temp.sms_previews('{}','{}','conflicting organization claim');
SELECT pg_temp.sms_manual('{}','conflicting organization');
SELECT pg_temp.sms_login(14,'Admin');
SELECT pg_temp.sms_rows(ARRAY[304,305],'stale Admin claim cannot grant peer access');
SELECT pg_temp.sms_previews('{803,805}','{706}','stale Admin claim cannot grant peer access');
SELECT pg_temp.sms_manual('{102,111}','stale Admin claim');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);

-- Exercise both app wrappers and the alternate operational entry point. Only
-- an explicit scope refusal qualifies. A cast failure or stack error fails CI.
CREATE FUNCTION pg_temp.sms_history_denied(n integer, kind text DEFAULT 'lead')
RETURNS void LANGUAGE plpgsql AS $$
DECLARE target uuid := pg_temp.sms_id(n); org uuid := pg_temp.sms_id(n/100);
BEGIN
  BEGIN
    PERFORM public.get_contact_activity_page(target,kind);
    RAISE EXCEPTION 'unexpected activity access for %',n;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.get_contact_conversation_page(target,kind,'sms');
    RAISE EXCEPTION 'unexpected conversation access for %',n;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.contact_history_operational_page(org,target,kind,now(),'infinity','',30);
    RAISE EXCEPTION 'unexpected operational history access for %',n;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM pg_temp.sms_expect(NOT EXISTS (
      SELECT FROM public.contact_history_events WHERE contact_id=target AND organization_id=org
    ),'direct event read must also deny');
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SAVEPOINT session_read_checks;
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(13,'Agent');
SELECT pg_temp.sms_expect(EXISTS (
  SELECT FROM public.contact_history_events WHERE contact_id=pg_temp.sms_id(101)
),'owner can read the operational event before identity changes');
DO $$
DECLARE
  original jsonb := auth.jwt();
  changed jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub','',true);
  FOREACH changed IN ARRAY ARRAY[
    original - 'app_metadata', original #- '{app_metadata,organization_id}',
    jsonb_set(original,'{app_metadata,organization_id}','null'),
    jsonb_set(original,'{app_metadata,organization_id}','""'),
    jsonb_set(original,'{app_metadata,organization_id}','"invalid"'),
    jsonb_set(original,'{app_metadata,organization_id}',to_jsonb(pg_temp.sms_id(2))),
    original - 'sub', original || '{"sub":"malformed"}'::jsonb,
    original - 'role', original || '{"role":"service_role"}'::jsonb, '{}'::jsonb
  ] LOOP
    PERFORM set_config('request.jwt.claims',changed::text,true);
    PERFORM pg_temp.sms_expect(NOT EXISTS (
      SELECT FROM public.messages WHERE automation_message_id IS NULL
    ),'no ordinary SMS with incomplete identity');
    PERFORM pg_temp.sms_expect(NOT EXISTS (
      SELECT FROM public.contact_activities WHERE id=pg_temp.sms_id(820)
    ),'no control note with incomplete identity');
    PERFORM pg_temp.sms_previews('{}','{}','invalid read session');
    PERFORM pg_temp.sms_manual('{}','invalid read session');
    PERFORM pg_temp.sms_history_denied(101);
    PERFORM pg_temp.sms_history_denied(201);
  END LOOP;
  PERFORM set_config('request.jwt.claims',original::text,true);
  PERFORM set_config('request.jwt.claim.sub',pg_temp.sms_id(14)::text,true);
  PERFORM pg_temp.sms_rows('{}','conflicting scalar identity');
  PERFORM pg_temp.sms_previews('{}','{}','conflicting scalar identity');
  PERFORM pg_temp.sms_history_denied(101);
END $$;
SELECT pg_temp.sms_login(13,'Agent');
SELECT pg_temp.sms_expect(EXISTS (
  SELECT FROM jsonb_array_elements(public.get_contact_activity_page(pg_temp.sms_id(101),'lead')->'items') e
  WHERE e->'payload'->>'id'=pg_temp.sms_id(820)::text
),'restored Agent opens their own activity');
SELECT pg_temp.sms_expect(EXISTS (
  SELECT FROM jsonb_array_elements(public.get_contact_conversation_page(pg_temp.sms_id(101),'lead','sms')->'items') e
  WHERE e->'payload'->>'id'=pg_temp.sms_id(301)::text
),'restored Agent opens their own conversation');
-- Automation validates its own session ID. Bad automation context never
-- takes the ordinary owner's SMS away or returns an automated message.
SELECT set_config('request.jwt.claims',jsonb_set(auth.jwt(),'{session_id}','"invalid"')::text,true);
SELECT pg_temp.sms_rows(ARRAY[301,302,303,306,317],'invalid automation session');
SELECT pg_temp.sms_login(14,'Agent');
SELECT set_config('request.jwt.claims',(auth.jwt() || '{"is_super_admin":true}'::jsonb)::text,true);
SELECT pg_temp.sms_history_denied(101);
ROLLBACK TO SAVEPOINT session_read_checks;

-- Retain the original claims across a real profile change in both agencies.
SAVEPOINT open_admin_session;
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(11,'Admin');
SELECT pg_temp.sms_history(true);
RESET ROLE;
-- The installer sets the role. Reuse the original synthetic session ID and claims.
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);
UPDATE public.profiles SET role='Agent' WHERE id=pg_temp.sms_id(11);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(11,'Admin');
SELECT pg_temp.sms_history_denied(101);
SELECT pg_temp.sms_history_denied(111,'client');
SELECT pg_temp.sms_history_denied(112,'recruit');
SELECT pg_temp.sms_login(11,'Agent');
SELECT pg_temp.sms_history_denied(101);
SELECT pg_temp.sms_login(21,'Admin');
SELECT pg_temp.sms_expect(public.contact_history_contact_visible(pg_temp.sms_id(2),pg_temp.sms_id(201),'lead'),
  'agency B Admin can open agency B lead');
RESET ROLE;
-- The installer sets the role. Reuse the original synthetic session ID and claims.
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);
UPDATE public.profiles SET role='Agent' WHERE id=pg_temp.sms_id(21);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(21,'Admin');
SELECT pg_temp.sms_history_denied(201);
SELECT pg_temp.sms_login(21,'Agent');
SELECT pg_temp.sms_history_denied(201);
ROLLBACK TO SAVEPOINT open_admin_session;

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
SELECT pg_temp.sms_manual('{102,111}','pooled peer and unassigned lead denied');
SELECT pg_temp.sms_previews('{803,805}','{706}','search access does not authorize peer or unassigned SMS');
SELECT pg_temp.sms_history(false);
SELECT pg_temp.sms_login(12,'Team Leader');
SELECT pg_temp.sms_rows(ARRAY[301,302,303,306,308,317],'leader pool access does not add unrelated conversations');
SELECT pg_temp.sms_manual('{101,104,112}','pool cannot extend hierarchy');
SELECT pg_temp.sms_previews('{801,802,806,810}','{703}','leader pool access does not add unrelated conversations');
SELECT pg_temp.sms_history(true);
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

-- A stale platform claim alone cannot grant organization-wide access.
SAVEPOINT stale_platform_claim;
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(14,'Super Admin');
SELECT set_config('request.jwt.claims',
  (current_setting('request.jwt.claims')::jsonb || '{"is_super_admin":true}'::jsonb)::text,true);
SELECT pg_temp.sms_previews('{803,805}','{706}','no elevated access from claim alone');
SELECT pg_temp.sms_manual('{102,111}','stale platform claim');
ROLLBACK TO SAVEPOINT stale_platform_claim;

SAVEPOINT missing_tenant;
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(13,'Agent');
SELECT set_config('request.jwt.claims',
  (current_setting('request.jwt.claims')::jsonb #- '{app_metadata,organization_id}')::text,true);
SELECT pg_temp.sms_expect(NOT EXISTS(SELECT FROM public.notifications WHERE type='inbound_sms'),
  'missing tenant claim must close SMS alerts without breaking notification reads');
SELECT pg_temp.sms_manual('{}','missing organization');
SELECT pg_temp.sms_expect(EXISTS(SELECT FROM public.notifications WHERE id=pg_temp.sms_id(721)),
  'missing tenant claim leaves unrelated notifications under their own policy');
ROLLBACK TO SAVEPOINT missing_tenant;

-- PostgREST sets request.jwt.claims. A missing or inconsistent subject must
-- never fall back to another session's identity, even for an owned parent.
SAVEPOINT invalid_manual_session;
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(13,'Agent');
DO $$
DECLARE claims jsonb := auth.jwt(); invalid jsonb;
BEGIN
  FOREACH invalid IN ARRAY ARRAY[
    claims - 'sub', claims || '{"sub":"malformed"}'::jsonb,
    claims || jsonb_build_object('sub',pg_temp.sms_id(14)),
    claims - 'role', claims || '{"role":"service_role"}'::jsonb,
    jsonb_set(claims,'{app_metadata,organization_id}','""'),
    jsonb_set(claims,'{app_metadata,organization_id}','"invalid"')
  ] LOOP
    PERFORM set_config('request.jwt.claims',invalid::text,true);
    PERFORM pg_temp.sms_manual('{}','invalid or conflicting session');
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims',(claims || '{"sub":"malformed"}'::jsonb)::text,true);
  PERFORM pg_temp.sms_manual('{}','malformed subject before auth.uid cast');
END $$;
ROLLBACK TO SAVEPOINT invalid_manual_session;

SAVEPOINT agreement_missing;
DELETE FROM private.communications_agreement_acceptances WHERE actor_id=pg_temp.sms_id(13);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(13,'Agent');
SELECT pg_temp.sms_expect(NOT EXISTS (SELECT FROM public.notifications WHERE id IN
  (pg_temp.sms_id(701),pg_temp.sms_id(721))),'agreement gate still required');
ROLLBACK TO SAVEPOINT agreement_missing;
SELECT pg_temp.sms_expect(EXISTS(SELECT FROM private.communications_agreement_acceptances
  WHERE actor_id=pg_temp.sms_id(13)),'restore agreement for transfer tests');

SAVEPOINT deleted_downline;
UPDATE public.profiles SET status='Deleted' WHERE id=pg_temp.sms_id(13);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(12,'Team Leader');
SELECT pg_temp.sms_expect(EXISTS (SELECT FROM public.leads WHERE id=pg_temp.sms_id(101)),
                          'search still returns a lead owned by a deleted member');
SELECT pg_temp.sms_manual('{104}','deleted downline cannot authorize a leader');
ROLLBACK TO SAVEPOINT deleted_downline;

SAVEPOINT leader_downgrade;
UPDATE public.profiles SET role='Agent' WHERE id=pg_temp.sms_id(12);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(12,'Team Leader');
SELECT pg_temp.sms_history_denied(101);
SELECT pg_temp.sms_rows(ARRAY[308],'demoted leader retains only own conversation despite stale claim');
SELECT pg_temp.sms_manual('{104}','demoted leader');
SELECT pg_temp.sms_previews('{810}','{}','demoted leader retains only own conversation despite stale claim');
ROLLBACK TO SAVEPOINT leader_downgrade;

UPDATE public.leads SET user_id=pg_temp.sms_id(14),assigned_agent_id=pg_temp.sms_id(14) WHERE id=pg_temp.sms_id(101);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(13,'Agent');
SELECT pg_temp.sms_rows(ARRAY[306],'previous owner loses transferred texts including automated history');
SELECT pg_temp.sms_manual('{112}','previous owner loses lead');
SELECT pg_temp.sms_previews('{806}','{707}','previous owner loses transferred texts including automated history');
SELECT pg_temp.sms_history(false);
WITH touched AS (
  UPDATE public.notifications SET dismissed_at=now() WHERE id=pg_temp.sms_id(701) RETURNING id
)
SELECT pg_temp.sms_expect(NOT EXISTS (SELECT FROM touched),'old owner cannot dismiss a revoked alert');
SELECT pg_temp.sms_login(12,'Team Leader');
SELECT pg_temp.sms_rows(ARRAY[306,308],'previous hierarchy loses transferred texts');
SELECT pg_temp.sms_manual('{104,112}','previous leader loses lead');
SELECT pg_temp.sms_previews('{806,810}','{}','previous hierarchy loses transferred texts');
SELECT pg_temp.sms_history(false);
SELECT pg_temp.sms_login(14,'Agent');
SELECT pg_temp.sms_rows(ARRAY[301,302,303,304,305,317],'new owner gains lead texts and keeps the converted client');
SELECT pg_temp.sms_manual('{101,102,111}','new owner gains lead');
SELECT pg_temp.sms_previews('{801,802,803,805}','{702,706}','new owner gains lead texts and keeps the converted client');
SELECT pg_temp.sms_history(true);
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);

UPDATE public.profiles SET role='Agent' WHERE id=pg_temp.sms_id(11);
UPDATE public.profiles SET status='Inactive' WHERE id=pg_temp.sms_id(14);
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(11,'Admin');
SELECT pg_temp.sms_rows('{}','demotion takes effect before token refresh');
SELECT pg_temp.sms_manual('{}','demoted Admin');
SELECT pg_temp.sms_previews('{}','{}','demotion takes effect before token refresh');
SELECT pg_temp.sms_login(14,'Agent');
SELECT pg_temp.sms_rows('{}','inactive account');
SELECT pg_temp.sms_manual('{}','inactive owner');
SELECT pg_temp.sms_previews('{}','{}','inactive account');
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);
SELECT pg_temp.sms_rows('{}','cleared identity');
SELECT pg_temp.sms_manual('{}','cleared identity');
SELECT pg_temp.sms_previews('{}','{}','cleared identity on authenticated connection');
-- A signed-out browser uses anon.
SET LOCAL ROLE anon;
SELECT pg_temp.sms_previews('{}','{}','signed out');
SET LOCAL ROLE authenticated;
SELECT pg_temp.sms_login(23,'Agent');
SELECT pg_temp.sms_rows(ARRAY[309],'new identity after sign-out');
SELECT pg_temp.sms_manual('{201}','new login');
SELECT pg_temp.sms_previews('{809}','{708}','new identity after sign-out');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);

SELECT pg_temp.sms_expect((SELECT count(*)=2 FROM public.contact_activities
  WHERE id IN (pg_temp.sms_id(801),pg_temp.sms_id(802)) AND description LIKE '%SMS: synthetic%'),
  'stored previews preserved after transfer');
SELECT pg_temp.sms_expect((SELECT count(*)=20 FROM public.notifications
  WHERE id IN (SELECT pg_temp.sms_id(n) FROM generate_series(701,720) n)),
  'existing notifications preserved');
SELECT 'PASS ordinary SMS contact scope' AS result;
ROLLBACK;
