-- Disposable test schema only. Real object requests are tested separately.
BEGIN;
SET LOCAL statement_timeout='30s';
DO $$ BEGIN
  IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on'
    OR EXISTS (SELECT FROM public.organizations WHERE slug IS NULL OR
       slug NOT IN ('uv-synthetic-pilot-20261019','uv-isolation-pilot-20261019')
       OR twilio_subaccount_sid IS NOT NULL OR twilio_subaccount_auth_token_vault_key IS NOT NULL)
    OR EXISTS (SELECT FROM auth.users) OR EXISTS (SELECT FROM public.calls)
    OR EXISTS (SELECT FROM storage.objects) THEN RAISE EXCEPTION 'Require empty synthetic database'; END IF;
END $$;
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

INSERT INTO public.calls(id,organization_id,agent_id,direction,contact_phone,
    created_at,started_at,duration,status,dialer_admission_required,duration_source,duration_conflict,
    twilio_call_sid,recording_source_sid,recording_storage_path)
  SELECT pg_temp.gid(n),pg_temp.gid(n/100),pg_temp.gid(10*(n/100)+3),'outbound','2025550101',
    now(),now(),60,'completed',false,'provider',false,
    'CA'||lpad(n::text,32,'0'),'RE'||lpad(n::text,32,'0'),
    pg_temp.gid(n/100)::text||'/20261230/'||CASE WHEN n%2=1 THEN pg_temp.gid(n)::text||'.webm'
      ELSE 'CA'||lpad(n::text,32,'0')||'-RE'||lpad(n::text,32,'0')||'.mp3' END
  FROM unnest(ARRAY[101,102,201,202]) n;

-- Includes an unlinked object, an unrelated path and the caller's upload
-- before the recording metadata has been written.
INSERT INTO storage.objects(id,bucket_id,name)
  SELECT gen_random_uuid(),'call-recordings',recording_storage_path FROM public.calls
  UNION ALL SELECT gen_random_uuid(),'call-recordings',pg_temp.gid(1)::text||'/20261230/'||pg_temp.gid(999)::text||'.webm'
  UNION ALL SELECT gen_random_uuid(),'call-recordings',pg_temp.gid(1)::text||'/20261229/'||pg_temp.gid(101)::text||'.webm';
GRANT USAGE ON SCHEMA storage TO authenticated;
GRANT SELECT ON storage.objects TO authenticated;
CREATE FUNCTION pg_temp.files_for(n int,expected int) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_temp.group_login(n);
  PERFORM pg_temp.group_expect(row_security_active('storage.objects') AND
    (SELECT count(*)=expected AND coalesce(bool_and(split_part(name,'/',1)=pg_temp.gid(n/10)::text),true)
      FROM storage.objects WHERE bucket_id='call-recordings'),'authorized recordings',n);
END $$;
SET LOCAL ROLE authenticated;
SELECT pg_temp.files_for(n, CASE WHEN n%10=4 THEN 0 ELSE 2 END)
 FROM unnest(ARRAY[11,12,13,14,21,22,23,24]) n;
SELECT pg_temp.group_login(11);
RESET ROLE;
UPDATE public.profiles SET role='Agent' WHERE id=pg_temp.gid(12);
UPDATE public.calls SET recording_url='storage:'||recording_storage_path,recording_storage_path=NULL
  WHERE id=pg_temp.gid(102);

SET LOCAL ROLE authenticated;
SELECT pg_temp.files_for(12,0),pg_temp.files_for(13,2);
SELECT pg_temp.group_login(21);
RESET ROLE;
UPDATE public.calls SET recording_storage_path=NULL WHERE id=pg_temp.gid(201);
SET LOCAL ROLE authenticated;
-- The upload is already at its UUID path, but the call update has not landed.
-- Only the original agent can see the newly uploaded object in that window.
SELECT pg_temp.files_for(21,1),pg_temp.files_for(22,1),pg_temp.files_for(23,2),pg_temp.files_for(24,0);
SELECT pg_temp.group_login(21);
RESET ROLE;
DELETE FROM private.communications_agreement_acceptances WHERE actor_id=pg_temp.gid(23);
SET LOCAL ROLE authenticated;
SELECT pg_temp.files_for(23,0);
RESET ROLE;
ROLLBACK;
