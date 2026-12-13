-- SEC-02c contingency pause. Run only after draining signup traffic.
-- Keep profile enforcement, the legacy-writer guard and resolution of
-- committed attempts. A downgrade to the compensating writer is unsafe.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- Wait for existing inserts to finish. Bound admission shutdown by lock_timeout.
LOCK TABLE auth.users IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE private.invitation_signup_attempts IN SHARE ROW EXCLUSIVE MODE;
REVOKE EXECUTE ON FUNCTION public.begin_invitation_signup(uuid,text)
  FROM PUBLIC, anon, authenticated, service_role, supabase_auth_admin;
DELETE FROM private.invitation_signup_attempts WHERE committed_at IS NULL;

DO $verify$
BEGIN
  IF has_function_privilege('service_role','public.begin_invitation_signup(uuid,text)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.resolve_invitation_signup(uuid)','EXECUTE')
     OR EXISTS (SELECT FROM private.invitation_signup_attempts WHERE committed_at IS NULL) THEN
    RAISE EXCEPTION 'Could not confirm signup pause';
  END IF;
END
$verify$;
COMMIT;
