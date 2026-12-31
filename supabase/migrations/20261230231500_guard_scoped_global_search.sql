-- Item 09. Check the session before starting the query that reads protected rows.
-- Apply in one transaction on top of the original scoped search.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = pg_catalog, public, pg_temp;

DO $preflight$
BEGIN
  IF md5(pg_get_functiondef('public.global_search(text)'::regprocedure))
       IS DISTINCT FROM 'f53ee8cc658833bf37a1159d28f96142'
     OR NOT EXISTS (
       SELECT FROM pg_proc
       WHERE oid='private.sms_read_identity(boolean)'::regprocedure
         AND md5(prosrc)='8f9ba5b1d0737fe2df649f3a39fbc568'
         AND NOT prosecdef AND provolatile='s' AND proconfig=ARRAY['search_path=""']
         AND has_function_privilege('authenticated',oid,'EXECUTE')
     )
     OR has_schema_privilege('authenticated','private','USAGE')
     OR NOT has_function_privilege('authenticated','public.global_search(text)','EXECUTE')
     OR has_function_privilege('anon','public.global_search(text)','EXECUTE')
     OR has_function_privilege('service_role','public.global_search(text)','EXECUTE') THEN
    RAISE EXCEPTION 'Review scoped search, identity check and grants before installation';
  END IF;
END $preflight$;

-- Keep the original scoped query intact, including the current profile and role checks.
-- STRICT makes a null input return no rows without planning this function's body.
CREATE FUNCTION private.search_visible_records(search_query text)
RETURNS TABLE(result_type text, id uuid, title text, subtitle text, match_field text, relevance integer)
LANGUAGE sql STABLE STRICT SECURITY INVOKER SET search_path = ''
BEGIN ATOMIC
  with q as materialized (
    select '%' || trim(search_query) || '%' as pattern, p.organization_id as org_id
    from public.profiles p
    where current_user = 'authenticated'
      and length(trim(search_query)) between 2 and 100
      and p.id = (select case when private.sms_read_identity(true) then auth.uid() end)
      and p.organization_id::text = (select auth.jwt()->'app_metadata'->>'organization_id')
      and p.status = 'Active' and p.role = (select public.get_user_role())
      and (not (select public.is_super_admin()) or p.is_super_admin is true)
  ),
  lead_hits (result_type, id, title, subtitle, match_field, relevance) as (
    select
      'lead'::text,
      l.id,
      (l.first_name || ' ' || l.last_name)::text,
      coalesce(nullif(l.phone, ''), nullif(l.email, ''), 'Lead')::text,
      case
        when (l.first_name || ' ' || l.last_name) ilike (select pattern from q) then 'name'
        when l.phone ilike (select pattern from q) then 'phone'
        else 'email'
      end::text,
      100::int
    from public.leads l, q
    where q.pattern is not null
      and l.organization_id = q.org_id
      and (
        (l.first_name || ' ' || l.last_name) ilike q.pattern
        or l.phone ilike q.pattern
        or l.email ilike q.pattern
      )
    limit 5
  ),
  client_hits (result_type, id, title, subtitle, match_field, relevance) as (
    select
      'client'::text,
      c.id,
      (c.first_name || ' ' || c.last_name)::text,
      coalesce(nullif(c.phone, ''), nullif(c.email, ''), 'Client')::text,
      case
        when (c.first_name || ' ' || c.last_name) ilike (select pattern from q) then 'name'
        when c.phone ilike (select pattern from q) then 'phone'
        else 'email'
      end::text,
      90::int
    from public.clients c, q
    where q.pattern is not null
      and c.organization_id = q.org_id
      and (
        (c.first_name || ' ' || c.last_name) ilike q.pattern
        or c.phone ilike q.pattern
        or c.email ilike q.pattern
      )
    limit 5
  ),
  recruit_hits (result_type, id, title, subtitle, match_field, relevance) as (
    select
      'recruit'::text,
      r.id,
      (r.first_name || ' ' || r.last_name)::text,
      coalesce(nullif(r.phone, ''), nullif(r.email, ''), 'Recruit')::text,
      case
        when (r.first_name || ' ' || r.last_name) ilike (select pattern from q) then 'name'
        when r.phone ilike (select pattern from q) then 'phone'
        else 'email'
      end::text,
      80::int
    from public.recruits r, q
    where q.pattern is not null
      and r.organization_id = q.org_id
      and (
        (r.first_name || ' ' || r.last_name) ilike q.pattern
        or r.phone ilike q.pattern
        or r.email ilike q.pattern
      )
    limit 5
  ),
  campaign_hits (result_type, id, title, subtitle, match_field, relevance) as (
    select
      'campaign'::text,
      ca.id,
      ca.name::text,
      coalesce(ca.status, 'campaign')::text,
      case
        when ca.name ilike (select pattern from q) then 'name'
        else 'description'
      end::text,
      70::int
    from public.campaigns ca, q
    where q.pattern is not null
      and ca.organization_id = q.org_id
      and (
        ca.name ilike q.pattern
        or ca.description ilike q.pattern
      )
    limit 5
  ),
  conv_hits (result_type, id, title, subtitle, match_field, relevance) as (
    select
      'conversation'::text,
      cv.id,
      coalesce(cv.contact_name, cv.contact_phone, 'Call')::text,
      coalesce(cv.disposition_name, cv.status, '')::text,
      case
        when cv.contact_name ilike (select pattern from q) then 'contact'
        when cv.contact_phone ilike (select pattern from q) then 'phone'
        else 'disposition'
      end::text,
      60::int
    from public.calls cv, q
    where q.pattern is not null
      and cv.organization_id = q.org_id
      -- The caller may still own a call after the contact has moved.
      -- Check the current parent too. Do not infer one from a phone number.
      and case
        when cv.contact_id is null and cv.lead_id is null then true
        when cv.contact_type = 'client' then exists (
          select from public.clients c where c.id = cv.contact_id and c.organization_id = q.org_id
        )
        when cv.contact_type = 'recruit' then exists (
          select from public.recruits r where r.id = cv.contact_id and r.organization_id = q.org_id
        )
        -- Dialer lead calls can have a null type. Reject conflicting lead IDs.
        when cv.contact_type = 'lead' or cv.contact_type is null then
          (cv.lead_id is null or cv.contact_id is null or cv.lead_id = cv.contact_id)
          and exists (
            select from public.leads l
            where l.id = coalesce(cv.lead_id, cv.contact_id) and l.organization_id = q.org_id
          )
        else false
      end
      and (
        cv.contact_name ilike q.pattern
        or cv.contact_phone ilike q.pattern
        or cv.disposition_name ilike q.pattern
      )
    order by cv.created_at desc
    limit 5
  )
  select * from lead_hits
  union all select * from client_hits
  union all select * from recruit_hits
  union all select * from campaign_hits
  union all select * from conv_hits
  order by relevance desc, title asc;
END;

REVOKE ALL ON FUNCTION private.search_visible_records(text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION private.search_visible_records(text) TO authenticated;

-- Bind both calls at definition time without granting access to the private schema.
-- A filter inside the protected SELECT can run too late for profile policies.
CREATE OR REPLACE FUNCTION public.global_search(search_query text)
RETURNS TABLE(result_type text, id uuid, title text, subtitle text, match_field text, relevance integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
BEGIN ATOMIC
  SELECT * FROM private.search_visible_records(
    CASE WHEN private.sms_read_identity(true) THEN search_query END
  );
END;
