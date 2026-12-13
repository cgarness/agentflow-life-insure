-- Disposable loopback-only fixture used by scripts/tests/twilio-provisioning/run.mjs.
-- The migration under test and the real SEC-02 first-agency transaction run unchanged.
-- Model only the session, unrelated seed counts and signup dependencies they require.
DO $$
BEGIN
  IF inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
      OR inet_server_port() <> 55437 OR current_database() <> 'postgres'
      OR EXISTS (SELECT FROM public.organizations)
      OR to_regclass('public.profiles') IS NOT NULL THEN
    RAISE EXCEPTION 'Fresh synthetic loopback database required';
  END IF;
END $$;

CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY, email text, email_change text, email_confirmed_at timestamptz,
  deleted_at timestamptz, banned_until timestamptz
);
CREATE TABLE auth.sessions (
  id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users, created_at timestamptz DEFAULT now(),
  not_after timestamptz
);
CREATE TABLE auth.identities (user_id uuid REFERENCES auth.users, identity_data jsonb);
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES public.organizations,
  role text DEFAULT 'Admin', status text DEFAULT 'Active', is_super_admin boolean NOT NULL DEFAULT false,
  twilio_client_identity text, updated_at timestamptz DEFAULT now(), email text
);
CREATE TABLE private.automation_sessions (
  session_id uuid PRIMARY KEY, actor_id uuid NOT NULL, revision bigint NOT NULL, target_id uuid
);
CREATE TABLE private.automation_session_cutover (singleton boolean PRIMARY KEY, visibility_cutover_at timestamptz);
CREATE TABLE private.communications_agreement_acceptances (actor_id uuid, organization_id uuid, version text);
CREATE FUNCTION private.current_communications_agreement() RETURNS TABLE(version text)
  LANGUAGE sql STABLE AS $$ SELECT 'synthetic'::text $$;

-- This standalone synthetic profile uses the sole UUID permitted by the SEC-02 constraint.
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT 'ecf2bb91-0350-4542-85ec-14d914311e99'::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'sub',auth.uid(), 'is_super_admin',true, 'session_id','10000000-0000-4000-8000-000000000002',
    'exp',extract(epoch FROM now() + interval '1 hour')::bigint,
    'app_metadata',jsonb_build_object('organization_id','10000000-0000-4000-8000-000000000001'))
$$;
CREATE TABLE public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.organizations,
  email text NOT NULL, role text NOT NULL DEFAULT 'Agent', team_id uuid, upline_id uuid,
  token uuid NOT NULL DEFAULT gen_random_uuid(), status text NOT NULL DEFAULT 'Pending',
  invited_by uuid, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
  first_name text, last_name text, licensed_states jsonb NOT NULL DEFAULT '[]', commission_level text DEFAULT '0%',
  accepted_at timestamptz
);
CREATE FUNCTION private.invitation_signup_fingerprint(i public.invitations)
RETURNS bytea LANGUAGE sql STABLE STRICT
SET search_path = pg_catalog, pg_temp SET timezone = 'UTC' SET datestyle = 'ISO, MDY'
AS $$ SELECT sha256(convert_to(to_jsonb(i)::text, 'UTF8')) $$;

CREATE TABLE public.company_settings (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations,
  company_name text, timezone text, time_format text, company_phone text, website_url text
);
CREATE TABLE public.dispositions (organization_id uuid);
CREATE TABLE public.pipeline_stages (organization_id uuid);
CREATE TABLE public.appointment_types (organization_id uuid);
CREATE TABLE public.lead_sources (organization_id uuid);
CREATE TABLE private.standard_lead_field_provisioning (organization_id uuid PRIMARY KEY, status text);
CREATE FUNCTION private.standard_lead_field_catalog() RETURNS TABLE(name text)
  LANGUAGE sql STABLE AS $$ SELECT 'synthetic field'::text $$;
CREATE FUNCTION private.standard_lead_field_state(agency uuid, field_name text) RETURNS text
  LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN field_name='synthetic field' AND EXISTS (
      SELECT FROM private.standard_lead_field_provisioning WHERE organization_id=agency AND status='complete'
    ) THEN 'agency' ELSE 'missing' END
  $$;
CREATE FUNCTION public.provision_organization(p_name text, p_slug text, p_owner_user_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $$
DECLARE org uuid;
BEGIN
  IF p_owner_user_id IS NOT NULL THEN RAISE EXCEPTION 'Only SEC-02 creation is supported'; END IF;
  -- Real organization insertion and pg_net trigger, with unrelated defaults reduced to counts.
  INSERT INTO public.organizations(name,slug) VALUES (btrim(p_name),p_slug) RETURNING id INTO org;
  INSERT INTO public.dispositions SELECT org FROM generate_series(1,6);
  INSERT INTO public.pipeline_stages SELECT org FROM generate_series(1,11);
  INSERT INTO public.appointment_types SELECT org FROM generate_series(1,6);
  INSERT INTO public.lead_sources SELECT org FROM generate_series(1,8);
  INSERT INTO private.standard_lead_field_provisioning VALUES (org,'complete');
  RETURN org;
END $$;
REVOKE ALL ON FUNCTION public.provision_organization(text,text,uuid) FROM PUBLIC;

-- APPLY SEC-02 HERE

INSERT INTO public.organizations(id,name,slug,twilio_subaccount_sid,twilio_subaccount_status,
  twilio_subaccount_auth_token_vault_key,twilio_provisioned_at)
VALUES ('10000000-0000-4000-8000-000000000001','Synthetic Home','synthetic-home',
  'AC'||repeat('1',32),'active','twilio_subaccount_token_10000000-0000-4000-8000-000000000001',now());
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES (auth.uid(),'operator@example.invalid', now());
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000002',auth.uid());
INSERT INTO public.profiles(id,organization_id,role,is_super_admin,email)
VALUES (auth.uid(),'10000000-0000-4000-8000-000000000001','Admin',true,'operator@example.invalid');
INSERT INTO private.automation_sessions(session_id,actor_id,revision)
VALUES ('10000000-0000-4000-8000-000000000002',auth.uid(),1);
INSERT INTO private.automation_session_cutover VALUES (true,now()-interval '1 day');
INSERT INTO private.communications_agreement_acceptances
VALUES (auth.uid(),'10000000-0000-4000-8000-000000000001','synthetic');
