-- Disposable database only. Exercise callers as their request role. No live provider access.
BEGIN;
SET LOCAL app.settings.supabase_url = '';
SET LOCAL statement_timeout = '15s';
CREATE FUNCTION pg_temp.agreement_id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT ('af112900-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE FUNCTION pg_temp.expect(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Assertion failed: %', label; END IF;
END
$$;

INSERT INTO public.organizations(id,name) VALUES (pg_temp.agreement_id(1),'Synthetic agency A'), (pg_temp.agreement_id(2),'Synthetic agency B');
INSERT INTO auth.users(id,email) SELECT pg_temp.agreement_id(n), pg_temp.agreement_id(n) || '@example.invalid' FROM generate_series(11,12) n;
INSERT INTO public.profiles(id,organization_id,status,role)
SELECT pg_temp.agreement_id(n),pg_temp.agreement_id(1),'Active','Agent' FROM generate_series(11,12) n
ON CONFLICT (id) DO UPDATE SET organization_id=excluded.organization_id,status='Active',role='Agent';
INSERT INTO storage.buckets(id,name) VALUES ('agreement-test','agreement-test');
INSERT INTO storage.objects(id,name,bucket_id) VALUES (pg_temp.agreement_id(20),'fixture','agreement-test');
-- Synthetic permissive policies let us prove that the new restrictions ALSO apply.
GRANT USAGE ON SCHEMA storage TO authenticated;
GRANT SELECT ON storage.objects,public.campaigns TO authenticated;
CREATE POLICY agreement_test_object ON storage.objects FOR SELECT TO authenticated USING (bucket_id='agreement-test');
INSERT INTO public.campaigns(id,name,organization_id) VALUES (pg_temp.agreement_id(21),'Synthetic dialer campaign',pg_temp.agreement_id(1));
CREATE POLICY agreement_test_campaign ON public.campaigns FOR SELECT TO authenticated USING (id=pg_temp.agreement_id(21));

SELECT pg_temp.expect(NOT has_table_privilege('authenticated','private.communications_agreement_acceptances','INSERT,UPDATE,DELETE')
  AND NOT has_table_privilege('service_role','private.communications_agreement_acceptances','INSERT,UPDATE,DELETE')
  AND NOT has_function_privilege('authenticated','private.has_communications_agreement(uuid,uuid)','EXECUTE')
  AND NOT has_function_privilege('anon','public.accept_communications_agreement(text,uuid,uuid)','EXECUTE')
  AND NOT has_function_privilege('service_role','public.accept_communications_agreement(text,uuid,uuid)','EXECUTE'), 'no credential can supply acceptance on behalf of another caller');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub',pg_temp.agreement_id(11),
  'app_metadata',jsonb_build_object('organization_id',pg_temp.agreement_id(2)))::text, true);
SELECT set_config('request.path','/rpc/get_my_communications_agreement',true);
SELECT public.require_communications_agreement();
DO $pending$
DECLARE status jsonb := public.get_my_communications_agreement();
BEGIN
  PERFORM pg_temp.expect(status->>'actor_id'=pg_temp.agreement_id(11)::text
    AND status->>'organization_id'=pg_temp.agreement_id(1)::text
    AND (status->>'refresh_required')::boolean IS TRUE AND (status->>'inactive')::boolean IS FALSE AND (status->>'accepted')::boolean IS FALSE AND status->>'accepted_at' IS NULL
    AND status->>'version'='2026-11-28.1' AND length(status->>'terms_text') > 200, 'pending real actor and home organization');
  BEGIN
    PERFORM public.accept_communications_agreement(status->>'version',pg_temp.agreement_id(12),pg_temp.agreement_id(1));
    RAISE EXCEPTION 'accepted another user';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.accept_communications_agreement(status->>'version',pg_temp.agreement_id(11),pg_temp.agreement_id(2));
    RAISE EXCEPTION 'accepted another organization';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.accept_communications_agreement('old',pg_temp.agreement_id(11),pg_temp.agreement_id(1));
    RAISE EXCEPTION 'accepted an outdated version';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  PERFORM set_config('request.path','/leads',true);
  BEGIN
    PERFORM public.require_communications_agreement();
    RAISE EXCEPTION 'pending user accessed protected API';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM pg_temp.expect(NOT EXISTS(SELECT FROM storage.objects WHERE id=pg_temp.agreement_id(20)), 'protected storage hidden');
  PERFORM pg_temp.expect(NOT EXISTS(SELECT FROM public.campaigns WHERE id=pg_temp.agreement_id(21)), 'published CRM rows hidden');
END
$pending$;

SELECT set_config('request.path','/rpc/accept_communications_agreement',true);
SELECT public.require_communications_agreement();
DO $accepted$
DECLARE first jsonb; repeated jsonb;
BEGIN
  first := public.accept_communications_agreement('2026-11-28.1',pg_temp.agreement_id(11),pg_temp.agreement_id(1));
  repeated := public.accept_communications_agreement('2026-11-28.1',pg_temp.agreement_id(11),pg_temp.agreement_id(1));
  PERFORM pg_temp.expect((first->>'accepted')::boolean AND first->>'accepted_at' IS NOT NULL AND first = repeated, 'retry retains accepted timestamp');
  PERFORM set_config('request.path','/leads',true);
  BEGIN
    PERFORM public.require_communications_agreement();
    RAISE EXCEPTION 'stale org claim passed after accepting for new agency';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM pg_temp.expect(NOT EXISTS(SELECT FROM storage.objects WHERE id=pg_temp.agreement_id(20)), 'stale claim cannot read Storage');
  PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.agreement_id(11),
    'app_metadata',jsonb_build_object('organization_id',pg_temp.agreement_id(1)))::text,true);
  PERFORM pg_temp.expect((public.get_my_communications_agreement()->>'refresh_required')::boolean IS FALSE, 'refreshed tenant claim');
  PERFORM public.require_communications_agreement();
  PERFORM pg_temp.expect(EXISTS(SELECT FROM storage.objects WHERE id=pg_temp.agreement_id(20)), 'eligible storage access restored');
  PERFORM pg_temp.expect(EXISTS(SELECT FROM public.campaigns WHERE id=pg_temp.agreement_id(21)), 'eligible Realtime access restored');
END
$accepted$;

-- A malformed subject used to fail inside auth.uid() before the agreement
-- guard could refuse. Use the real predicate and pre-request hook. Require
-- the normal refusal code and verify recovery with the same accepted actor.
DO $subject$
DECLARE
  valid jsonb := auth.jwt();
  bad record;
BEGIN
  PERFORM pg_temp.expect(public.has_my_communications_agreement() IS TRUE, 'accepted caller');
  FOR bad IN SELECT * FROM (VALUES
    (valid - 'sub', ''),
    (valid || '{"sub":null}'::jsonb, ''),
    (valid || '{"sub":""}'::jsonb, ''),
    (valid || '{"sub":"invalid"}'::jsonb, ''),
    (valid || '{"sub":"invalid"}'::jsonb, pg_temp.agreement_id(11)::text),
    (valid || '{"sub":null}'::jsonb, pg_temp.agreement_id(11)::text),
    (valid, 'invalid'),
    (valid - 'sub', 'invalid'),
    (valid, pg_temp.agreement_id(12)::text),
    (jsonb_set(valid,'{sub}',to_jsonb(pg_temp.agreement_id(12))), pg_temp.agreement_id(11)::text)
  ) AS cases(claims,scalar_sub) LOOP
    PERFORM set_config('request.jwt.claims',bad.claims::text,true);
    PERFORM set_config('request.jwt.claim.sub',bad.scalar_sub,true);
    PERFORM pg_temp.expect(public.has_my_communications_agreement() IS FALSE, 'invalid subject refused');
    PERFORM pg_temp.expect(NOT EXISTS(SELECT FROM storage.objects WHERE id=pg_temp.agreement_id(20)),
      'invalid subject refused by Storage');
    PERFORM pg_temp.expect(NOT EXISTS(SELECT FROM public.campaigns WHERE id=pg_temp.agreement_id(21)),
      'invalid subject refused on a published campaign');
    BEGIN
      PERFORM public.require_communications_agreement();
      RAISE EXCEPTION 'invalid subject reached protected route';
    EXCEPTION WHEN insufficient_privilege THEN
      PERFORM pg_temp.expect(SQLERRM='Communications agreement required', 'expected agreement refusal');
    END;
  END LOOP;
  PERFORM set_config('request.jwt.claims',(valid - 'sub')::text,true);
  PERFORM set_config('request.jwt.claim.sub',pg_temp.agreement_id(11)::text,true);
  PERFORM pg_temp.expect(public.has_my_communications_agreement() IS TRUE, 'valid legacy identity');
  PERFORM set_config('request.jwt.claims',valid::text,true);
  PERFORM pg_temp.expect(public.has_my_communications_agreement() IS TRUE, 'matching subjects');
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM public.require_communications_agreement();
  PERFORM pg_temp.expect(EXISTS(SELECT FROM storage.objects WHERE id=pg_temp.agreement_id(20)),
    'accepted identity restores Storage');
  PERFORM pg_temp.expect(EXISTS(SELECT FROM public.campaigns WHERE id=pg_temp.agreement_id(21)),
    'accepted identity restores published campaign');
END
$subject$;

SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.agreement_id(12))::text,true);
SELECT pg_temp.expect(NOT public.has_my_communications_agreement(), 'same agency teammate must agree independently');
SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.agreement_id(99))::text,true);
SELECT pg_temp.expect(public.get_my_communications_agreement()->>'organization_id' IS NULL AND NOT public.has_my_communications_agreement(), 'missing profile is readable but cannot unlock access');
RESET ROLE;
SELECT set_config('request.jwt.claims','{}',true);

SELECT pg_temp.expect((SELECT count(*)=1 AND bool_and(terms_text LIKE '%written consent%' AND accepted_at <= clock_timestamp())
  FROM private.communications_agreement_acceptances WHERE actor_id=pg_temp.agreement_id(11)), 'one immutable server-timestamped record');
UPDATE public.profiles SET status='Inactive' WHERE id=pg_temp.agreement_id(11);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.agreement_id(11))::text,true);
SELECT pg_temp.expect(NOT public.has_my_communications_agreement() AND (public.get_my_communications_agreement()->>'accepted')::boolean IS FALSE
  AND (public.get_my_communications_agreement()->>'inactive')::boolean IS TRUE,'existing JWT denied on deactivation');
RESET ROLE;
SELECT set_config('request.jwt.claims','{}',true);
UPDATE public.profiles SET status='Active',organization_id=pg_temp.agreement_id(2) WHERE id=pg_temp.agreement_id(11);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.agreement_id(11))::text,true);
DO $transfer$
BEGIN
  PERFORM pg_temp.expect(NOT public.has_my_communications_agreement(), 'new home organization needs own acceptance');
  BEGIN
    PERFORM public.accept_communications_agreement('2026-11-28.1',pg_temp.agreement_id(11),pg_temp.agreement_id(1));
    RAISE EXCEPTION 'stale tab accepted after transfer';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$transfer$;
SET LOCAL ROLE anon;
SELECT public.require_communications_agreement();
SET LOCAL ROLE service_role;
SELECT public.require_communications_agreement();
ROLLBACK;
