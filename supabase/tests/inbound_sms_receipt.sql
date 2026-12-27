-- Only run inside the synthetic native SMS histories. No real contacts or external sends.
BEGIN;
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Synthetic SMS runner required';
  END IF;
END $$;
SET LOCAL statement_timeout='45s';
SET LOCAL lock_timeout='3s';

CREATE FUNCTION pg_temp.check_inbound(ok boolean,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'Inbound SMS receipt failed: %',label; END IF; END $$;
CREATE FUNCTION pg_temp.rid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT ('09dd0000-12ab-4abc-8def-'||lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.sid(n int) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT 'SM'||lpad(n::text,32,'d')
$$;
CREATE FUNCTION pg_temp.account(o int) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT 'AC'||lpad(o::text,32,'d')
$$;

DO $$
DECLARE r text; f oid:='public.store_inbound_sms(uuid,text,text,text,text,text)'::regprocedure;
BEGIN
  PERFORM pg_temp.check_inbound((SELECT relrowsecurity AND relowner='postgres'::regrole
    FROM pg_class WHERE oid='private.inbound_sms_receipts'::regclass),'private receipt RLS and owner');
  PERFORM pg_temp.check_inbound((SELECT array_agg(attname::text ORDER BY attname)=
    ARRAY['created_at','endpoint_fingerprint','message_id','organization_id','provider_sid']
    FROM pg_attribute WHERE attrelid='private.inbound_sms_receipts'::regclass AND attnum>0 AND NOT attisdropped),
    'receipt stores no body, number, account, label or user');
  PERFORM pg_temp.check_inbound((SELECT count(*)=1 AND bool_and(oid=f AND prorettype='text'::regtype
    AND NOT proretset AND proowner='postgres'::regrole AND 'search_path=""'=ANY(proconfig))
    FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='store_inbound_sms'),
    'one pinned service signature');
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    PERFORM pg_temp.check_inbound(has_function_privilege(r,f,'EXECUTE')=(r='service_role'),
      'execute restricted to service');
    PERFORM pg_temp.check_inbound(NOT has_table_privilege(r,'private.inbound_sms_receipts',
      'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AND
      NOT has_any_column_privilege(r,'private.inbound_sms_receipts','SELECT,INSERT,UPDATE,REFERENCES'),
      'no direct table or column access');
  END LOOP;
END $$;

INSERT INTO public.organizations(id,name) VALUES(pg_temp.rid(1),'Receipt A'),(pg_temp.rid(2),'Receipt B');
INSERT INTO auth.users(id,email)
  SELECT pg_temp.rid(n),'receipt-'||n||'@example.invalid' FROM unnest(ARRAY[11,12,13,14,15,16,17,18,21,23]) n;
INSERT INTO public.profiles(id,organization_id,email,role,status,is_super_admin)
  SELECT pg_temp.rid(n),pg_temp.rid(n/10),'receipt-'||n||'@example.invalid',
    CASE WHEN n IN (11,12,15,21) THEN 'Admin' WHEN n=17 THEN 'Team Leader' ELSE 'Agent' END,
    CASE WHEN n IN (15,16) THEN 'Inactive' ELSE 'Active' END,false
  FROM unnest(ARRAY[11,12,13,14,15,16,17,21,23]) n
  ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role=excluded.role,
    status=excluded.status,is_super_admin=false;
-- A real auth identity can be missing a profile. That is different from having no owner.
DELETE FROM public.profiles WHERE id=pg_temp.rid(18);
INSERT INTO public.phone_numbers(id,organization_id,phone_number,twilio_sid,status,assignment_type,assigned_to)
  SELECT pg_temp.rid(300+n),pg_temp.rid(o),'+1504555019'||n,'PN'||lpad(n::text,32,'d'),'active',
    CASE WHEN n=3 THEN 'personal' ELSE 'agency' END,CASE WHEN n=3 THEN pg_temp.rid(13) END
  FROM (VALUES (1,1),(2,2),(3,1)) lines(n,o);
INSERT INTO private.contact_number_settings(organization_id,voice_mode,sms_mode)
  SELECT pg_temp.rid(o),'off','off' FROM generate_series(1,2) o;

-- Typed IDs can coincide. A formatted lead phone belongs to a different owner in each tenant.
INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,phone)
  SELECT pg_temp.rid(n),pg_temp.rid(n/100),pg_temp.rid(u),pg_temp.rid(u),phone FROM (VALUES
    (101,13,'(504) 555-0101'), (201,23,'5045550101'), (104,13,'5045550104'),
    (105,13,'5045550105'), (115,14,'504-555-0105'), (106,13,'+44 504 555 0106'),
    (109,18,'5045550109'), (110,NULL,'5045550110'), (111,13,'5045550111')
  ) l(n,u,phone);
INSERT INTO public.clients(id,organization_id,assigned_agent_id,phone)
  SELECT pg_temp.rid(n),pg_temp.rid(1),pg_temp.rid(u),phone FROM (VALUES
    (101,14,'+1 504 555 0102'), (104,14,'5045550104'), (107,23,'5045550107')
  ) c(n,u,phone);
INSERT INTO public.recruits(id,organization_id,assigned_agent_id,phone)
  VALUES (pg_temp.rid(101),pg_temp.rid(1),pg_temp.rid(13),'504.555.0103'),
         (pg_temp.rid(108),pg_temp.rid(1),pg_temp.rid(16),'5045550108');
-- Make the originally assigned actor stale before the first callback.
UPDATE public.leads SET user_id=pg_temp.rid(14),assigned_agent_id=pg_temp.rid(14) WHERE id=pg_temp.rid(111);

-- Both roles must be denied at the RPC boundary even for valid-looking input.
CREATE FUNCTION pg_temp.no_receipt_access() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    PERFORM public.store_inbound_sms(pg_temp.rid(1),'+15045550101','+15045550191',
      pg_temp.sid(101),pg_temp.account(1),'synthetic');
    RAISE EXCEPTION 'Browser executed service writer';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM 1 FROM private.inbound_sms_receipts LIMIT 1;
    RAISE EXCEPTION 'Direct receipt read allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
SELECT pg_temp.no_receipt_access();
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT pg_temp.no_receipt_access();
RESET ROLE;

-- Expected recipient arrays are exact. A non-null invalid owner never invokes the Admin fallback.
CREATE FUNCTION pg_temp.receipt_cases()
RETURNS TABLE(org int,seq int,contact int,kind text,recipients int[],src text,dst text,content text)
LANGUAGE sql AS $$
  SELECT o,n,c,t,a,'+15045550'||n,'+1504555019'||CASE WHEN n=113 THEN 3 ELSE o END,
         CASE WHEN n=113 THEN '' ELSE 'Synthetic private reply '||n END
  FROM (VALUES
    (1,101,101,'lead',ARRAY[13]), (2,101,201,'lead',ARRAY[23]), -- same phone and SID, separate tenant
    (1,102,101,'client',ARRAY[14]), (1,103,101,'recruit',ARRAY[13]),
    (1,104,NULL,NULL,'{}'::int[]), -- two types, same UUID
    (1,105,NULL,NULL,'{}'::int[]), -- two leads
    (1,106,NULL,NULL,'{}'::int[]), -- same last ten, different country
    (1,107,107,'client','{}'::int[]), -- foreign owner
    (1,108,108,'recruit','{}'::int[]), -- inactive owner
    (1,109,109,'lead','{}'::int[]), -- missing profile
    (1,110,110,'lead',ARRAY[11,12]), -- active agency Admins only
    (1,111,111,'lead',ARRAY[14]), -- owner changed before first write
    (1,112,NULL,NULL,'{}'::int[]), -- no match
    (1,113,NULL,NULL,'{}'::int[]) -- personal line, empty body, no observation
  ) cases(o,n,c,t,a)
$$;

SET LOCAL ROLE service_role;
SET LOCAL request.jwt.claims='{"role":"service_role"}';
DO $$
DECLARE r record; actual text; seen boolean;
BEGIN
  FOR r IN SELECT * FROM (VALUES (NULL,pg_temp.account(1)),('',pg_temp.account(1)),
    ('invalid',pg_temp.account(1)),(pg_temp.sid(801),NULL),(pg_temp.sid(802),''),(pg_temp.sid(803),'invalid')
    ) bad(provider,account) LOOP
    BEGIN
      PERFORM public.observe_receipted_inbound_sms(pg_temp.rid(1),'+15045550101','+15045550191',
        r.provider,r.account,'synthetic');
      RAISE EXCEPTION 'Observer accepted invalid provenance';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM<>'affinity_inbound_provenance' THEN RAISE; END IF;
    END;
    BEGIN
      PERFORM public.store_inbound_sms(pg_temp.rid(1),'+15045550101','+15045550191',
        r.provider,r.account,'synthetic');
      RAISE EXCEPTION 'Writer accepted invalid provenance';
    EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  END LOOP;
  FOR r IN SELECT * FROM pg_temp.receipt_cases() LOOP
    seen:=public.observe_receipted_inbound_sms(pg_temp.rid(r.org),r.src,r.dst,pg_temp.sid(r.seq),
      pg_temp.account(r.org),r.content);
    PERFORM pg_temp.check_inbound(seen=false,'off-mode observation does not imply duplicate');
    actual:=public.store_inbound_sms(pg_temp.rid(r.org),r.src,r.dst,pg_temp.sid(r.seq),pg_temp.account(r.org),r.content);
    PERFORM pg_temp.check_inbound(actual='stored','first write '||r.seq);
  END LOOP;
END $$;
RESET ROLE;

CREATE FUNCTION pg_temp.verify_receipts() RETURNS void LANGUAGE plpgsql AS $$
DECLARE r record; tenants uuid[]:=ARRAY[pg_temp.rid(1),pg_temp.rid(2)]; owners uuid[];
BEGIN
  PERFORM pg_temp.check_inbound((SELECT count(*)=14 FROM private.inbound_sms_receipts
    WHERE organization_id=ANY(tenants) AND message_id IS NOT NULL),'exact receipt count');
  PERFORM pg_temp.check_inbound((SELECT count(*)=14 FROM public.messages
    WHERE organization_id=ANY(tenants)),'no additional messages');
  PERFORM pg_temp.check_inbound((SELECT count(*)=9 FROM public.contact_activities
    WHERE organization_id=ANY(tenants) AND activity_type='sms'),'activity only for linked history');
  PERFORM pg_temp.check_inbound((SELECT count(*)=7 FROM public.notifications
    WHERE organization_id=ANY(tenants) AND type='inbound_sms'),'no additional alerts');
  FOR r IN SELECT * FROM pg_temp.receipt_cases() LOOP
    PERFORM pg_temp.check_inbound((SELECT count(*)=1 FROM private.inbound_sms_receipts b
      JOIN public.messages m ON m.organization_id=b.organization_id AND m.id=b.message_id
      WHERE b.organization_id=pg_temp.rid(r.org) AND b.provider_sid=pg_temp.sid(r.seq)
        AND m.provider_message_id=b.provider_sid AND m.from_number=r.src AND m.to_number=r.dst
        AND m.contact_type IS NOT DISTINCT FROM r.kind AND m.contact_id IS NOT DISTINCT FROM pg_temp.rid(r.contact)
        AND m.lead_id IS NOT DISTINCT FROM CASE WHEN r.kind='lead' THEN pg_temp.rid(r.contact) END
        AND m.created_by IS NULL AND m.status='received' AND m.direction='inbound' AND m.sent_at IS NOT NULL
        AND m.body=coalesce(nullif(r.content,''),'(empty)') AND octet_length(b.endpoint_fingerprint)=32),
      'receipt, typed history and original body '||r.seq);
    IF r.contact IS NOT NULL THEN
      PERFORM pg_temp.check_inbound((SELECT count(*)=1 FROM public.contact_activities
        WHERE organization_id=pg_temp.rid(r.org) AND contact_id=pg_temp.rid(r.contact)
          AND contact_type=r.kind AND activity_type='sms' AND description='Received SMS'
          AND agent_id IS NULL AND coalesce(metadata,'{}'::jsonb)='{}'::jsonb),'generic activity '||r.seq);
    END IF;
    owners:=ARRAY(SELECT pg_temp.rid(n) FROM unnest(r.recipients) n ORDER BY n);
    PERFORM pg_temp.check_inbound(owners=ARRAY(SELECT user_id FROM public.notifications
      WHERE organization_id=pg_temp.rid(r.org) AND event_key='inbound_sms:'||pg_temp.sid(r.seq) AND type='inbound_sms'
        AND title='New Text Message' AND body='Open the conversation to read the message.'
        AND action_url='/'||r.kind||'s/'||pg_temp.rid(r.contact) AND action_label='View Contact'
        AND metadata=jsonb_build_object('contact_id',pg_temp.rid(r.contact),'contact_type',r.kind)
      ORDER BY user_id),'exact recipients and generic alert '||r.seq);
  END LOOP;
END $$;
SELECT pg_temp.verify_receipts();
SELECT pg_temp.check_inbound((SELECT count(*)=13 FROM private.contact_number_inbound_sms
  WHERE organization_id IN (pg_temp.rid(1),pg_temp.rid(2))),'real observer, excluding personal line');
SELECT pg_temp.check_inbound(NOT EXISTS (SELECT FROM public.notifications WHERE organization_id=pg_temp.rid(1)
  AND type='inbound_sms' AND (read OR dismissed_at IS NOT NULL)),'new alerts are unread');

-- Replay after ownership, recipient eligibility and read/dismissal change. No new audience or relink.
UPDATE public.notifications SET read=true,dismissed_at=now()
  WHERE organization_id=pg_temp.rid(1) AND event_key='inbound_sms:'||pg_temp.sid(101);
UPDATE public.leads SET user_id=pg_temp.rid(14),assigned_agent_id=pg_temp.rid(14)
  WHERE id IN (pg_temp.rid(101),pg_temp.rid(110));
UPDATE public.profiles SET status='Active' WHERE id=pg_temp.rid(16);
INSERT INTO public.leads(id,organization_id,phone,user_id,assigned_agent_id)
  VALUES(pg_temp.rid(112),pg_temp.rid(1),'5045550112',pg_temp.rid(14),pg_temp.rid(14));
SET LOCAL ROLE service_role;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM pg_temp.receipt_cases() LOOP
    PERFORM pg_temp.check_inbound(public.store_inbound_sms(pg_temp.rid(r.org),r.src,r.dst,
      pg_temp.sid(r.seq),pg_temp.account(r.org),'Different text on replay')='replay','same request '||r.seq);
  END LOOP;
  PERFORM pg_temp.check_inbound(public.store_inbound_sms(pg_temp.rid(1),'(504) 555-0101','504-555-0191',
    pg_temp.sid(101),pg_temp.account(1),'synthetic')='replay','equivalent normalized endpoints');
  FOR r IN SELECT * FROM (VALUES
    ('+15045550102','+15045550191',1), ('+15045550101','+15045550193',1), ('+15045550101','+15045550191',2)
  ) changed(src,dst,o) LOOP
    PERFORM pg_temp.check_inbound(public.store_inbound_sms(pg_temp.rid(1),r.src,r.dst,
      pg_temp.sid(101),pg_temp.account(r.o),'synthetic')='review','changed endpoint or account');
  END LOOP;
  BEGIN
    PERFORM public.store_inbound_sms(pg_temp.rid(1),'+15045550101','+15045550192',
      pg_temp.sid(807),pg_temp.account(1),'synthetic');
    RAISE EXCEPTION 'Wrong tenant line accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'inbound_sms_line_changed' THEN RAISE; END IF;
  END;
END $$;
RESET ROLE;
SELECT pg_temp.verify_receipts();
SELECT pg_temp.check_inbound((SELECT read AND dismissed_at=now() FROM public.notifications
  WHERE user_id=pg_temp.rid(13) AND event_key='inbound_sms:'||pg_temp.sid(101)),'replay preserves dismissal');

-- The observation itself is not a receipt. A disagreeing signed observation is quarantined.
-- A pre-existing public SID cannot be adopted, even if a later edit removes it.
INSERT INTO public.messages(id,organization_id,provider_message_id,direction,from_number,to_number,body,status,created_by)
  VALUES(pg_temp.rid(810),pg_temp.rid(1),pg_temp.sid(810),'inbound','+15045550101','+15045550191',
    'Historical entry','received',pg_temp.rid(14));
SET LOCAL ROLE service_role;
SELECT public.observe_receipted_inbound_sms(pg_temp.rid(1),'+15045550102','+15045550191',
  pg_temp.sid(811),pg_temp.account(1),'observed');
SELECT pg_temp.check_inbound(public.store_inbound_sms(pg_temp.rid(1),'+15045550101','+15045550191',
  pg_temp.sid(811),pg_temp.account(1),'incoming')='review','unverified observation mismatch');
SELECT pg_temp.check_inbound(public.store_inbound_sms(pg_temp.rid(1),'+15045550101','+15045550191',
  pg_temp.sid(810),pg_temp.account(1),'incoming')='review','unverified legacy collision');
RESET ROLE;
SELECT pg_temp.check_inbound((SELECT body='Historical entry' AND provider_message_id=pg_temp.sid(810)
  AND created_by=pg_temp.rid(14) AND contact_id IS NULL FROM public.messages WHERE id=pg_temp.rid(810)),
  'legacy row untouched');
UPDATE public.messages SET provider_message_id=NULL WHERE id=pg_temp.rid(810);
SET LOCAL ROLE service_role;
SELECT pg_temp.check_inbound(public.store_inbound_sms(pg_temp.rid(1),'+15045550101','+15045550191',
  pg_temp.sid(810),pg_temp.account(1),'incoming')='review','quarantine survives public edit');
RESET ROLE;
SELECT pg_temp.check_inbound((SELECT count(*)=2 AND bool_and(provider_sid IN (pg_temp.sid(810),pg_temp.sid(811)))
  FROM private.inbound_sms_receipts WHERE organization_id=pg_temp.rid(1) AND message_id IS NULL),
  'only collisions quarantined');
SELECT pg_temp.check_inbound(NOT EXISTS(SELECT FROM public.messages WHERE organization_id=pg_temp.rid(1)
  AND provider_message_id IN (pg_temp.sid(810),pg_temp.sid(811),pg_temp.sid(807))),'no history on review or error');
DELETE FROM public.messages WHERE id=pg_temp.rid(810);
SELECT pg_temp.verify_receipts();

-- Retention may remove public history. A signed retry must never recreate it or choose a new owner.
DELETE FROM public.messages WHERE organization_id=pg_temp.rid(1) AND provider_message_id=pg_temp.sid(101);
SET LOCAL ROLE service_role;
SELECT pg_temp.check_inbound(public.store_inbound_sms(pg_temp.rid(1),'+15045550101','+15045550191',
  pg_temp.sid(101),pg_temp.account(1),'synthetic')='replay','receipt survives public history removal');
RESET ROLE;
SELECT pg_temp.check_inbound(NOT EXISTS(SELECT FROM public.messages
  WHERE organization_id=pg_temp.rid(1) AND provider_message_id=pg_temp.sid(101))
  AND (SELECT count(*)=1 FROM public.contact_activities WHERE organization_id=pg_temp.rid(1)
    AND contact_id=pg_temp.rid(101) AND contact_type='lead' AND activity_type='sms')
  AND (SELECT count(*)=1 AND bool_and(user_id=pg_temp.rid(13) AND read AND dismissed_at IS NOT NULL)
    FROM public.notifications WHERE organization_id=pg_temp.rid(1) AND event_key='inbound_sms:'||pg_temp.sid(101)),
  'no resurrection, activity or new audience after removal');

-- An older dismissed alert can predate the first receipt. Keep its identity and read state.
INSERT INTO public.notifications(id,user_id,organization_id,type,title,body,action_url,action_label,
  metadata,read,dismissed_at,event_key)
  SELECT pg_temp.rid(812),user_id,organization_id,type,title,body,action_url,action_label,
    metadata,true,now()-interval '1 day','inbound_sms:'||pg_temp.sid(812)
  FROM public.notifications WHERE organization_id=pg_temp.rid(1) AND event_key='inbound_sms:'||pg_temp.sid(102);
SET LOCAL ROLE service_role;
SELECT pg_temp.check_inbound(public.store_inbound_sms(pg_temp.rid(1),'+15045550102','+15045550191',
  pg_temp.sid(812),pg_temp.account(1),'synthetic')='stored','pre-existing alert permits first history write');
RESET ROLE;
SELECT pg_temp.check_inbound((SELECT count(*)=1 AND bool_and(id=pg_temp.rid(812) AND user_id=pg_temp.rid(14)
  AND read AND dismissed_at=now()-interval '1 day') FROM public.notifications WHERE organization_id=pg_temp.rid(1)
  AND event_key='inbound_sms:'||pg_temp.sid(812))
  AND (SELECT count(*)=1 FROM public.messages WHERE organization_id=pg_temp.rid(1)
    AND provider_message_id=pg_temp.sid(812) AND contact_type='client' AND contact_id=pg_temp.rid(101)),
  'first write preserves existing read and dismissal');
ROLLBACK;
