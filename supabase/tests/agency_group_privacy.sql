-- V1 09. Use only the disposable SMS histories. Each access check runs under the actual
-- authenticated role. Both agencies are active members of one leaderboard group.
BEGIN;
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Isolated synthetic group fixture required';
  END IF;
END $$;
SET LOCAL statement_timeout='45s';
SET LOCAL lock_timeout='3s';

CREATE FUNCTION pg_temp.gid(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('09ef0000-12ab-4abc-8def-'||lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.group_expect(ok boolean,label text,actor int) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS NOT TRUE THEN RAISE EXCEPTION 'Group privacy: % (actor %)',label,actor; END IF;
END $$;
CREATE FUNCTION pg_temp.group_login(actor int) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.group_expect(current_user='authenticated' AND row_security_active('public.calls')
    AND row_security_active('public.wins') AND row_security_active('public.agent_scorecards'),
    'authenticated role with RLS active',actor);
  PERFORM set_config('request.jwt.claim.sub',pg_temp.gid(actor)::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object(
    'sub',pg_temp.gid(actor),'role','authenticated','session_id',pg_temp.gid(500+actor),
    'app_metadata',jsonb_build_object('organization_id',pg_temp.gid(actor/10),
      'role',CASE actor%10 WHEN 1 THEN 'Admin' WHEN 2 THEN 'Team Leader' ELSE 'Agent' END))::text,true);
END $$;

INSERT INTO public.organizations(id,name)
  SELECT pg_temp.gid(o),'Group fixture '||o FROM generate_series(1,2) o;
INSERT INTO public.company_settings(organization_id,company_name,timezone)
  SELECT pg_temp.gid(o),'Group fixture '||o,'America/Los_Angeles' FROM generate_series(1,2) o
  WHERE NOT EXISTS (SELECT FROM public.company_settings WHERE organization_id=pg_temp.gid(o));
UPDATE public.company_settings SET timezone='America/Los_Angeles' WHERE organization_id IN (pg_temp.gid(1),pg_temp.gid(2))
  AND timezone IS DISTINCT FROM 'America/Los_Angeles';
INSERT INTO public.teams(id,organization_id,name)
  SELECT pg_temp.gid(60+o),pg_temp.gid(o),'Team '||o FROM generate_series(1,2) o;

-- In each agency the seller reports to a team leader. A second agent has no
-- access to that team's calls or coaching, even when the organization is home.
INSERT INTO auth.users(id,email)
  SELECT pg_temp.gid(n),'group-'||n||'@example.invalid' FROM unnest(ARRAY[11,12,13,14,21,22,23,24]) n;
INSERT INTO public.profiles(id,organization_id,role,status,email,team_id,is_super_admin)
  SELECT pg_temp.gid(n),pg_temp.gid(n/10),
    CASE n%10 WHEN 1 THEN 'Admin' WHEN 2 THEN 'Team Leader' ELSE 'Agent' END,
    'Active','group-'||n||'@example.invalid',CASE WHEN n%10 IN (2,3) THEN pg_temp.gid(60+n/10) END,false
  FROM unnest(ARRAY[11,12,13,14,21,22,23,24]) n
  ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role=excluded.role,
    status='Active',team_id=excluded.team_id,is_super_admin=false;
UPDATE public.profiles SET upline_id=pg_temp.gid(12) WHERE id=pg_temp.gid(13);
UPDATE public.profiles SET upline_id=pg_temp.gid(22) WHERE id=pg_temp.gid(23);
-- Both historical hierarchy triggers derive their own paths.
UPDATE public.profiles SET upline_id=upline_id WHERE id IN (pg_temp.gid(13),pg_temp.gid(23));
INSERT INTO private.communications_agreement_acceptances(actor_id,organization_id,version,terms_text)
  SELECT pg_temp.gid(n),pg_temp.gid(n/10),version,terms_text
  FROM private.current_communications_agreement() CROSS JOIN unnest(ARRAY[11,12,13,14,21,22,23,24]) n;
INSERT INTO auth.sessions(id,user_id,created_at)
  SELECT pg_temp.gid(500+n),pg_temp.gid(n),now() FROM unnest(ARRAY[11,12,13,14,21,22,23,24]) n;
INSERT INTO public.agency_groups(id,name,master_organization_id,created_by)
  VALUES (pg_temp.gid(51),'Synthetic group',pg_temp.gid(1),pg_temp.gid(11));
INSERT INTO public.agency_group_members(agency_group_id,organization_id,role,status)
  VALUES (pg_temp.gid(51),pg_temp.gid(1),'leader','active'),(pg_temp.gid(51),pg_temp.gid(2),'member','active');

INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,phone)
  SELECT pg_temp.gid(100+o),pg_temp.gid(o),pg_temp.gid(10*o+3),pg_temp.gid(10*o+3),'202555010'||o
  FROM generate_series(1,2) o;
INSERT INTO public.calls(id,organization_id,agent_id,direction,contact_id,contact_type,contact_phone,
    created_at,started_at,duration,status,dialer_admission_required,duration_source,duration_conflict,recording_storage_path)
  SELECT pg_temp.gid(200+o),pg_temp.gid(o),pg_temp.gid(10*o+3),'outbound',pg_temp.gid(100+o),'lead','202555010'||o,
    now()-interval '1 microsecond',now()-interval '1 microsecond',60,'completed',false,'provider',false,
    pg_temp.gid(o)::text||'/synthetic.mp3' FROM generate_series(1,2) o;
INSERT INTO public.agent_scorecards(id,organization_id,agent_id,week_start,week_end,coaching_notes)
  SELECT pg_temp.gid(300+o),pg_temp.gid(o),pg_temp.gid(10*o+3),current_date,current_date+6,'Coaching '||o
  FROM generate_series(1,2) o;

-- The historical writer dates each event at the opening of the agency day.
-- This satisfies the feed's strict created_at < now() without changing a trigger.
SET LOCAL ROLE authenticated;
DO $$ DECLARE o int;
BEGIN
  FOR o IN 1..2 LOOP
    PERFORM pg_temp.group_login(10*o+3);
    PERFORM public.create_client_with_sale(pg_temp.gid(400+o),pg_temp.gid(o),jsonb_build_object(
      'first_name','SyntheticSale','last_name','Record'||o,'assigned_agent_id',pg_temp.gid(10*o+3),
      'policy_type','Term','carrier','Test Carrier','premium',50*o,'sale_mode','historical',
      'sold_date',(now() AT TIME ZONE 'America/Los_Angeles')::date,
      'payment_frequency','monthly','custom_fields','{}'::jsonb),true);
  END LOOP;
END $$;
RESET ROLE;

CREATE FUNCTION pg_temp.group_access(actor int,joined boolean,corrected boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  home int:=actor/10; peer int:=3-home;
  home_org uuid:=pg_temp.gid(home); peer_org uuid:=pg_temp.gid(peer);
  group_id uuid:=pg_temp.gid(51);
  own_win public.wins;
  feed jsonb; board jsonb; agents jsonb;
  home_ap int:=CASE WHEN corrected AND home=2 THEN 1440 ELSE 600*home END;
  peer_ap int:=CASE WHEN corrected AND peer=2 THEN 1440 ELSE 600*peer END;
BEGIN
  PERFORM pg_temp.group_login(actor);
  PERFORM pg_temp.group_expect(NOT EXISTS (SELECT FROM public.calls WHERE organization_id=peer_org),
    'no peer calls or recording paths',actor);
  PERFORM pg_temp.group_expect(NOT EXISTS (SELECT FROM public.wins WHERE organization_id=peer_org),
    'no peer sales',actor);
  PERFORM pg_temp.group_expect(NOT EXISTS (SELECT FROM public.agent_scorecards WHERE organization_id=peer_org),
    'no peer coaching records',actor);
  PERFORM pg_temp.group_expect((SELECT CASE WHEN actor%10=4 THEN count(*)=0 ELSE
    count(*)=1 AND bool_and(recording_storage_path=home_org::text||'/synthetic.mp3') END
    FROM public.calls WHERE id=pg_temp.gid(200+home)),'home recording path follows hierarchy',actor);
  PERFORM pg_temp.group_expect((SELECT CASE WHEN actor%10=4 THEN count(*)=0 ELSE
    count(*)=1 AND bool_and(coaching_notes='Coaching '||home) END
    FROM public.agent_scorecards WHERE id=pg_temp.gid(300+home)),'home coaching follows team',actor);

  SELECT * INTO STRICT own_win FROM public.wins WHERE organization_id=home_org;
  feed:=public.get_leaderboard_recent_wins();
  PERFORM pg_temp.group_expect(jsonb_array_length(feed)=1 AND (feed->0->>'id')::uuid=own_win.id
    AND (feed->0->>'contact_id')::uuid=own_win.contact_id AND feed->0->>'contact_name'='SyntheticSale Record'||home
    AND (feed->0->>'premium_amount')::numeric=50*home AND (feed->0->>'premiumSold')::numeric=home_ap
    AND (feed->0->>'premium_known')::boolean,'home sale and annualized premium',actor);
  board:=public.get_leaderboard_snapshot('month');
  PERFORM pg_temp.group_expect(jsonb_array_length(board->'rows')=4 AND NOT EXISTS (
    SELECT FROM jsonb_array_elements(board->'rows') r WHERE (r->>'organization_id')::uuid IS DISTINCT FROM home_org),
    'home standings',actor);

  IF NOT joined AND home=2 THEN
    BEGIN
      PERFORM public.get_leaderboard_recent_wins(group_id);
      RAISE EXCEPTION 'Departed member received group feed';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
      PERFORM public.get_leaderboard_snapshot('month',group_id);
      RAISE EXCEPTION 'Departed member received group standings';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    RETURN;
  END IF;

  BEGIN
    PERFORM public.get_leaderboard_recent_wins(pg_temp.gid(52));
    RAISE EXCEPTION 'Caller received a feed for an unknown group';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM pg_temp.group_expect(public.get_leaderboard_recent_wins(group_id)=feed,
    'supplying the active group preserves only the home feed',actor);
  board:=public.get_leaderboard_snapshot('month',group_id);
  agents:=board->'rows';
  PERFORM pg_temp.group_expect((board->>'organization_id')::uuid=home_org AND (board->>'group_id')::uuid=group_id
    AND board-ARRAY['rows','period','roster','excluded','time_zone','start_at','end_at','organization_id',
      'group_id','policy_date_basis','sold_date_from','sold_date_through','undated_policies']='{}'::jsonb
    AND (board->'excluded')-ARRAY['calls_made','appointments_set','policies_sold']='{}'::jsonb,
    'only scope, calendar and metric fields',actor);
  PERFORM pg_temp.group_expect(jsonb_array_length(agents)=CASE WHEN joined THEN 8 ELSE 4 END
    AND NOT EXISTS (SELECT FROM jsonb_array_elements(agents) r WHERE r-ARRAY[
      'organization_id','organization_name','agent_id','first_name','last_name','agent_status','calls_made',
      'appointments_set','policies_sold','annualized_premium','unknown_premiums','talk_time_seconds','recent_wins_7d',
      'estimated_duration_calls','unknown_duration_calls','conflicting_duration_calls']<>'{}'::jsonb),
    'only roster and metric fields',actor);
  PERFORM pg_temp.group_expect((SELECT count(*)=jsonb_array_length(agents) AND bool_and(
    organization_id=home_org OR (joined AND organization_id=peer_org))
    FROM public.get_agency_group_leaderboard(group_id,'month')),'legacy group standings',actor);
  PERFORM pg_temp.group_expect((SELECT count(*)=1 FROM jsonb_array_elements(agents) r
    WHERE (r->>'organization_id')::uuid=home_org AND (r->>'agent_id')::uuid=pg_temp.gid(10*home+3)
    AND (r->>'calls_made')::int=1 AND (r->>'talk_time_seconds')::int=60
    AND (r->>'policies_sold')::int=1 AND (r->>'annualized_premium')::numeric=home_ap),'home seller aggregate',actor);
  IF joined THEN
    PERFORM pg_temp.group_expect((SELECT count(*)=1 FROM jsonb_array_elements(agents) r
      WHERE (r->>'organization_id')::uuid=peer_org AND (r->>'agent_id')::uuid=pg_temp.gid(10*peer+3)
        AND (r->>'calls_made')::int=1 AND (r->>'talk_time_seconds')::int=60
        AND (r->>'policies_sold')::int=1 AND (r->>'annualized_premium')::numeric=peer_ap),
      'peer seller aggregate',actor);
  ELSE
    PERFORM pg_temp.group_expect(agents=public.get_leaderboard_snapshot('month')->'rows',
      'remaining member loses departed standings',actor);
  END IF;
END $$;

SET LOCAL ROLE authenticated;
DO $$ DECLARE n int; policy uuid;
BEGIN
  FOREACH n IN ARRAY ARRAY[11,12,13,14,21,22,23,24] LOOP
    PERFORM pg_temp.group_access(n,true,false);
  END LOOP;
  -- The core SMS histories omit the sale corrections package. Also exercise
  -- the actual Admin correction and the immutable original amount when installed.
  IF to_regprocedure('public.correct_policy_sale_premium(uuid,uuid,integer,numeric,jsonb,numeric,text,text,text)') IS NOT NULL THEN
    PERFORM pg_temp.group_login(21);
    SELECT policy_id INTO STRICT policy FROM public.wins WHERE organization_id=pg_temp.gid(2);
    PERFORM public.correct_policy_sale_premium(pg_temp.gid(451),policy,0,100,'100'::jsonb,120,
      'entry_error','Synthetic correction','keep_current');
    FOREACH n IN ARRAY ARRAY[11,12,13,14,21,22,23,24] LOOP
      PERFORM pg_temp.group_access(n,true,true);
    END LOOP;
  END IF;
END $$;
RESET ROLE;

-- Keep the same callers and sessions. The former member keeps home access only.
UPDATE public.agency_group_members SET status='left'
  WHERE agency_group_id=pg_temp.gid(51) AND organization_id=pg_temp.gid(2);
SET LOCAL ROLE authenticated;
DO $$ DECLARE n int;
BEGIN
  FOREACH n IN ARRAY ARRAY[11,12,13,14,21,22,23,24] LOOP
    PERFORM pg_temp.group_access(n,false,
      to_regprocedure('public.correct_policy_sale_premium(uuid,uuid,integer,numeric,jsonb,numeric,text,text,text)') IS NOT NULL);
  END LOOP;
END $$;
RESET ROLE;
ROLLBACK;
