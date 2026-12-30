-- V1 09. Install in one transaction. Peer agencies share aggregate standings.
-- Group membership must never substitute for the normal home-agency policies.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = pg_catalog, public, pg_temp;

DO $preflight$
DECLARE
  target record;
BEGIN
  -- Check the entire permissive read set. In particular, preserve the separate
  -- hierarchical rules and refuse a partially installed or changed baseline.
  IF (SELECT count(*) FROM pg_catalog.pg_policies
      WHERE schemaname='public' AND tablename IN ('calls','wins','agent_scorecards')
        AND cmd IN ('ALL','SELECT') AND permissive='PERMISSIVE') <> 5 THEN
    RAISE EXCEPTION 'Unexpected group privacy read policies';
  END IF;
  FOR target IN SELECT * FROM (VALUES
    ('calls','Calls Agency Group Peer Read','authenticated','a36f312edeb7736e973228017e906b32'),
    ('calls','Calls Hierarchical Select','authenticated','11a30ab26c1dc348d1125863fd71a6fd'),
    ('wins','wins_select','authenticated','cfb2541b01d8826547c9f569274fd7ff'),
    ('agent_scorecards','agent_scorecards_agency_group_peer_read','authenticated','a36f312edeb7736e973228017e906b32'),
    ('agent_scorecards','agent_scorecards_select','public','4ee9a7d05e7e23e14e9746c9d438c85a')
  ) AS t(tab,policy_name,audience,expected) LOOP
    IF NOT EXISTS (
      SELECT FROM pg_catalog.pg_policies p JOIN pg_catalog.pg_tables t
        USING (schemaname,tablename)
      WHERE p.schemaname='public' AND p.tablename=target.tab AND t.rowsecurity
        AND p.policyname=target.policy_name AND p.permissive='PERMISSIVE'
        AND p.cmd='SELECT' AND p.roles=ARRAY[target.audience]::name[]
        AND md5(p.qual)=target.expected AND p.with_check IS NULL
    ) THEN RAISE EXCEPTION 'Unreviewed read policy on %', target.tab; END IF;
  END LOOP;

  -- Preserve the existing entry point, permissions and reporting contract.
  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc p
    WHERE p.oid='public.get_leaderboard_recent_wins(uuid)'::regprocedure
      AND p.proowner='postgres'::regrole AND p.prosecdef AND p.provolatile='s'
      AND p.prorettype='jsonb'::regtype AND NOT p.proretset
      AND p.proconfig=ARRAY['search_path=pg_catalog, pg_temp','statement_timeout=25s']
      AND md5(p.prosrc)='f802da06fba7a799783f90d0cca5b75b'
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND has_function_privilege('service_role', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT EXISTS (
        SELECT FROM pg_catalog.aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
        WHERE a.grantee<>p.proowner AND
          (a.grantee NOT IN ('authenticated'::regrole,'service_role'::regrole) OR a.is_grantable)
      )
  ) OR NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc p
    WHERE p.oid='private.performance_orgs(uuid)'::regprocedure
      AND md5(p.prosrc)='1b84b35b34b9d74518e15f494b880993'
      AND p.proowner='postgres'::regrole AND NOT p.prosecdef AND p.provolatile='s'
  ) THEN RAISE EXCEPTION 'Unexpected Recent Wins or group membership contract'; END IF;
END
$preflight$;

-- The independent calls and scorecard policies continue to determine which
-- rows a home viewer can read. No write policy, grant or aggregate RPC changes.
DROP POLICY "Calls Agency Group Peer Read" ON public.calls;
DROP POLICY agent_scorecards_agency_group_peer_read ON public.agent_scorecards;
ALTER POLICY wins_select ON public.wins USING (organization_id = public.get_user_org_id());

-- Older clients supply a group. Validate that membership but never use the
-- group's organization list for individual events, including the top-20 limit.
CREATE OR REPLACE FUNCTION public.get_leaderboard_recent_wins(p_group_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET statement_timeout='25s' AS $$
DECLARE orgs uuid[]; result jsonb;
BEGIN
 IF p_group_id IS NOT NULL THEN PERFORM private.performance_orgs(p_group_id); END IF;
 orgs:=private.performance_orgs(NULL);
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id),'[]') INTO result FROM (
  SELECT w.id,w.agent_id,w.agent_name,w.contact_id,w.contact_name,w.campaign_name,w.policy_type,w.premium_amount,w.premium_snapshot,
   w.created_at,w.sold_date,coalesce(w.recorded_at,w.created_at) AS entered_at,w.celebrated,12*private.performance_sale_monthly(w,c.premium) AS "premiumSold",
   private.performance_sale_monthly(w,c.premium) IS NOT NULL AS premium_known
  FROM public.wins w LEFT JOIN public.clients c ON c.id=w.contact_id AND c.organization_id=w.organization_id
  WHERE w.organization_id=ANY(orgs) AND w.created_at<now()
  ORDER BY w.created_at DESC,w.id LIMIT 20
 ) x;
 RETURN result;
END $$;
