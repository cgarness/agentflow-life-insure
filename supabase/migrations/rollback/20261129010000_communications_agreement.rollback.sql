-- Roll back dependent channel migrations first. Preserve the immutable acceptance history.
BEGIN;
DO $restore$
DECLARE
  previous_override text;
  installed_hook text;
  target record;
BEGIN
  SELECT previous_database_override INTO STRICT previous_override FROM private.communications_agreement_hook_installation;
  SELECT substr(setting, length('pgrst.db_pre_request=') + 1) INTO installed_hook
  FROM pg_db_role_setting s CROSS JOIN LATERAL unnest(s.setconfig) setting
  WHERE s.setrole = 'authenticator'::regrole AND s.setdatabase = (SELECT oid FROM pg_database WHERE datname = current_database())
    AND starts_with(setting, 'pgrst.db_pre_request=');
  IF installed_hook IS DISTINCT FROM 'public.require_communications_agreement' THEN
    RAISE EXCEPTION 'The PostgREST hook was changed after installation. Reconcile its unwinding before rollback.';
  END IF;
  IF previous_override IS NULL THEN
    EXECUTE format('ALTER ROLE authenticator IN DATABASE %I RESET pgrst.db_pre_request', current_database());
  ELSE
    EXECUTE format('ALTER ROLE authenticator IN DATABASE %I SET pgrst.db_pre_request = %L', current_database(), previous_override);
  END IF;
  FOR target IN SELECT schemaname, tablename FROM pg_policies
      WHERE policyname = 'communications_agreement_access' AND schemaname IN ('public', 'storage', 'realtime') LOOP
    EXECUTE format('DROP POLICY communications_agreement_access ON %I.%I', target.schemaname, target.tablename);
  END LOOP;
END
$restore$;
DROP FUNCTION public.require_communications_agreement();
DROP TABLE private.communications_agreement_hook_installation;
DROP FUNCTION public.accept_communications_agreement(text, uuid, uuid);
DROP FUNCTION public.get_my_communications_agreement();
DROP FUNCTION public.has_my_communications_agreement();
DROP FUNCTION private.communications_agreement_requires_refresh(uuid);
DROP FUNCTION private.has_communications_agreement(uuid, uuid);
DROP FUNCTION private.current_communications_agreement();
NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';
COMMIT;
