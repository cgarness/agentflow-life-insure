-- SEC-02c. Deploy only during a signup pause. Old writers must never
-- pre-accept or reopen an invitation. Keep direct Auth signup disabled.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $guard$
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_trigger
    WHERE tgrelid = 'auth.users'::regclass AND tgname = 'on_auth_user_created'
      AND tgfoid = 'public.handle_new_user()'::regprocedure AND tgenabled IN ('A','O')
      AND tgtype = 5 -- AFTER INSERT FOR EACH ROW
  ) THEN
    RAISE EXCEPTION 'Expected the enabled profile creation trigger';
  END IF;
END
$guard$;

-- One slot per invitation. No password, raw token or email. An abandoned
-- reservation expires in two minutes and is replaced in place on next use.
-- Committed records remain until their invitation is deleted.
CREATE TABLE private.invitation_signup_attempts (
  invitation_id uuid PRIMARY KEY REFERENCES public.invitations(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL,
  attempt_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  fingerprint bytea NOT NULL,
  valid_until timestamptz NOT NULL,
  committed_at timestamptz,
  resolved_at timestamptz,
  CHECK (attempt_id <> user_id AND (resolved_at IS NULL OR committed_at IS NOT NULL))
);
ALTER TABLE private.invitation_signup_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.invitation_signup_attempts FROM PUBLIC, anon, authenticated, service_role, supabase_auth_admin;

-- Hash the whole row with a fixed representation for timestamps. A rotation
-- or authority change invalidates the outstanding attempt even if still Pending.
CREATE FUNCTION private.invitation_signup_fingerprint(i public.invitations)
RETURNS bytea LANGUAGE sql STABLE STRICT
SET search_path = pg_catalog, pg_temp SET timezone = 'UTC' SET datestyle = 'ISO, MDY'
AS $$
  SELECT sha256(convert_to(to_jsonb(i)::text, 'UTF8'))
$$;

-- All operations acquire locks in invitation -> attempt order. Check the
-- actual wall clock after waiting for the row, never a transaction timestamp.
CREATE FUNCTION public.begin_invitation_signup(p_token uuid, p_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  i public.invitations;
  a private.invitation_signup_attempts;
BEGIN
  SELECT * INTO i FROM public.invitations WHERE token = p_token FOR UPDATE;
  IF NOT FOUND OR i.status <> 'Pending' OR i.accepted_at IS NOT NULL
     OR NOT isfinite(i.expires_at) OR i.expires_at <= clock_timestamp() OR btrim(i.email) = ''
     OR lower(btrim(i.email)) IS DISTINCT FROM lower(btrim(p_email))
     OR i.role NOT IN ('Agent','Team Leader','Admin') THEN
    -- A role label or invited_by value cannot prove platform authority.
    RETURN NULL;
  END IF;

  SELECT * INTO a FROM private.invitation_signup_attempts
    WHERE invitation_id = i.id FOR UPDATE;
  IF FOUND THEN
    IF a.committed_at IS NOT NULL THEN RETURN NULL; END IF;
    IF a.valid_until > clock_timestamp() AND a.fingerprint = private.invitation_signup_fingerprint(i) THEN
      RETURN jsonb_build_object('busy', true);
    END IF;
    DELETE FROM private.invitation_signup_attempts WHERE invitation_id = i.id;
  END IF;

  INSERT INTO private.invitation_signup_attempts
    (invitation_id, organization_id, fingerprint, valid_until)
  VALUES (i.id, i.organization_id, private.invitation_signup_fingerprint(i),
          least(i.expires_at, clock_timestamp() + interval '2 minutes'))
  RETURNING * INTO a;
  RETURN jsonb_build_object('attempt_id',a.attempt_id,'user_id',a.user_id);
END
$$;

-- No INSERT or service-role PATCH can forge an acceptance.
-- The new writer records the exact acceptance timestamp in the private
-- receipt first, inside this very transaction. Revocation is unaffected.
CREATE FUNCTION private.enforce_invitation_acceptance()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- An ordinary delete must not cascade through a committed receipt
    -- before its first resolution. Preserve full organization teardown.
    IF EXISTS (SELECT FROM private.invitation_signup_attempts a
               WHERE a.invitation_id = OLD.id AND a.committed_at IS NOT NULL AND a.resolved_at IS NULL)
       AND EXISTS (SELECT FROM public.organizations o WHERE o.id = OLD.organization_id) THEN
      RAISE EXCEPTION 'Signup resolution pending' USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'Accepted' OR NEW.accepted_at IS NOT NULL THEN
      RAISE EXCEPTION 'Invitation acceptance requires signup' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.status <> 'Accepted' AND NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
     AND NEW.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Unexpected acceptance timestamp' USING ERRCODE = '23514';
  END IF;
  IF OLD.status = 'Accepted' AND
     (NEW.status, NEW.accepted_at) IS DISTINCT FROM (OLD.status, OLD.accepted_at) THEN
    RAISE EXCEPTION 'Invitation already accepted' USING ERRCODE = '23514';
  END IF;
  IF NEW.status = 'Accepted' AND OLD.status <> 'Accepted' AND NOT EXISTS (
    SELECT FROM private.invitation_signup_attempts a
     WHERE a.invitation_id = OLD.id AND a.organization_id = OLD.organization_id
       AND a.committed_at = NEW.accepted_at AND a.resolved_at IS NULL
       AND a.fingerprint = private.invitation_signup_fingerprint(OLD)
  ) THEN
    RAISE EXCEPTION 'Invitation acceptance requires signup' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER enforce_invitation_acceptance
  BEFORE INSERT OR DELETE OR UPDATE OF status, accepted_at ON public.invitations
  FOR EACH ROW EXECUTE FUNCTION private.enforce_invitation_acceptance();

-- BEFORE takes and verifies the claim without consuming it. The existing
-- AFTER profile trigger sees only freshly derived authority. AFTER this
-- profile exists, finalize in the same transaction. A failed statement,
-- skipped insert (including ON CONFLICT DO NOTHING) or aborted transaction
-- cannot commit an acceptance on its own.
CREATE FUNCTION private.apply_invitation_signup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  key_id uuid;
  i public.invitations;
  a private.invitation_signup_attempts;
  claimed_at timestamptz;
BEGIN
  SELECT invitation_id INTO key_id FROM private.invitation_signup_attempts WHERE user_id = NEW.id;
  -- Preserve direct postgres maintenance and SQL fixture creation. An API
  -- role, pooled SET ROLE caller or GoTrue session cannot claim this exception.
  IF key_id IS NULL AND session_user = 'postgres'
     AND current_setting('role') IN ('none','postgres') THEN
    RETURN NEW;
  END IF;
  IF key_id IS NULL OR NOT has_function_privilege(
      'service_role','public.begin_invitation_signup(uuid,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Signup authorization required' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO i FROM public.invitations WHERE id = key_id FOR UPDATE;
  SELECT * INTO a FROM private.invitation_signup_attempts
    WHERE invitation_id = key_id AND user_id = NEW.id FOR UPDATE;
  IF NOT FOUND OR i.id IS NULL OR a.committed_at IS NOT NULL
     OR i.status <> 'Pending' OR i.accepted_at IS NOT NULL
     OR i.organization_id IS DISTINCT FROM a.organization_id
     OR private.invitation_signup_fingerprint(i) IS DISTINCT FROM a.fingerprint
     OR lower(btrim(NEW.email)) IS DISTINCT FROM lower(btrim(i.email))
     OR NEW.email_confirmed_at IS NOT NULL OR NEW.phone_confirmed_at IS NOT NULL
     OR i.role NOT IN ('Agent','Team Leader','Admin') THEN
    RAISE EXCEPTION 'Invalid signup authorization' USING ERRCODE = '23514';
  END IF;
  IF i.upline_id IS NOT NULL THEN
    PERFORM FROM public.profiles p WHERE p.id = i.upline_id
      AND p.organization_id = i.organization_id AND p.status = 'Active' FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invalid signup upline' USING ERRCODE = '23514';
    END IF;
  END IF;
  claimed_at := clock_timestamp();
  IF NOT isfinite(i.expires_at) OR a.valid_until <= claimed_at OR i.expires_at <= claimed_at THEN
    RAISE EXCEPTION 'Signup authorization expired' USING ERRCODE = '23514';
  END IF;

  IF TG_WHEN = 'BEFORE' THEN
    NEW.raw_user_meta_data := jsonb_build_object(
      'first_name', coalesce(nullif(btrim(NEW.raw_user_meta_data->>'first_name'), ''),i.first_name,'User'),
      'last_name', coalesce(nullif(btrim(NEW.raw_user_meta_data->>'last_name'), ''),i.last_name,''),
      'signup_source','invite', 'needs_app_wizard',true,
      'organization_id',i.organization_id, 'role',i.role, 'upline_id',i.upline_id,
      'licensed_states',i.licensed_states, 'commission_level',coalesce(nullif(i.commission_level,''),'0%')
    );
    RETURN NEW;
  END IF;

  IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = NEW.id
      AND p.organization_id = i.organization_id AND p.role = i.role AND p.status = 'Active'
      AND p.upline_id IS NOT DISTINCT FROM i.upline_id
      AND p.licensed_states IS NOT DISTINCT FROM i.licensed_states
      AND p.commission_level = coalesce(nullif(i.commission_level,''),'0%')
      AND p.is_super_admin IS NOT TRUE AND p.platform_role IS NULL) THEN
    RAISE EXCEPTION 'Signup profile mismatch' USING ERRCODE = '23514';
  END IF;
  UPDATE private.invitation_signup_attempts SET committed_at = claimed_at
    WHERE invitation_id = i.id AND attempt_id = a.attempt_id AND committed_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Signup receipt unavailable'; END IF;
  UPDATE public.invitations SET status = 'Accepted', accepted_at = claimed_at
    WHERE id = i.id AND status = 'Pending' AND expires_at > claimed_at;
  IF NOT FOUND THEN RAISE EXCEPTION 'Signup claim unavailable'; END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER af_signup_guard BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.apply_invitation_signup();
CREATE TRIGGER zz_af_signup_commit AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.apply_invitation_signup();

-- A lost response can mean the insert is still in flight. The invitation
-- lock waits out a winner, or fences late arrival by deleting just this
-- attempt. A second resolution cannot issue a second confirmation.
CREATE FUNCTION public.resolve_invitation_signup(p_attempt_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  key_id uuid;
  i public.invitations;
  a private.invitation_signup_attempts;
BEGIN
  SELECT invitation_id INTO key_id FROM private.invitation_signup_attempts WHERE attempt_id = p_attempt_id;
  IF NOT FOUND THEN RETURN 'unknown'; END IF;
  SELECT * INTO i FROM public.invitations WHERE id = key_id FOR UPDATE;
  SELECT * INTO a FROM private.invitation_signup_attempts
    WHERE invitation_id = key_id AND attempt_id = p_attempt_id FOR UPDATE;
  IF NOT FOUND OR i.id IS NULL OR a.resolved_at IS NOT NULL THEN RETURN 'unknown'; END IF;
  IF a.committed_at IS NULL THEN
    IF EXISTS (SELECT FROM auth.users u WHERE u.id = a.user_id) THEN RETURN 'unknown'; END IF;
    DELETE FROM private.invitation_signup_attempts WHERE attempt_id = a.attempt_id;
    IF i.status <> 'Pending' OR i.expires_at <= clock_timestamp()
       OR a.fingerprint IS DISTINCT FROM private.invitation_signup_fingerprint(i) THEN
      RETURN 'invalid';
    END IF;
    RETURN 'not_created';
  END IF;
  IF i.status <> 'Accepted' OR i.accepted_at IS DISTINCT FROM a.committed_at
     OR i.organization_id IS DISTINCT FROM a.organization_id
     OR NOT EXISTS (
       SELECT FROM auth.users u JOIN public.profiles p ON p.id = u.id
       WHERE u.id = a.user_id AND lower(btrim(u.email)) = lower(btrim(i.email))
         AND u.email_confirmed_at IS NULL AND p.organization_id = a.organization_id
         AND p.status = 'Active' AND p.role = i.role
     ) THEN
    RETURN 'unknown';
  END IF;
  UPDATE private.invitation_signup_attempts SET resolved_at = clock_timestamp()
   WHERE attempt_id = p_attempt_id AND resolved_at IS NULL;
  IF NOT FOUND THEN RETURN 'unknown'; END IF;
  RETURN 'created';
END
$$;

REVOKE ALL ON FUNCTION private.invitation_signup_fingerprint(public.invitations),
  private.apply_invitation_signup(), private.enforce_invitation_acceptance(),
  public.begin_invitation_signup(uuid,text), public.resolve_invitation_signup(uuid)
  FROM PUBLIC, anon, authenticated, service_role, supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.begin_invitation_signup(uuid,text), public.resolve_invitation_signup(uuid)
  TO service_role;
COMMIT;
