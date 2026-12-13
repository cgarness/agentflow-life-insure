-- Apply only after deploying the guarded worker and dispatcher. No backfill.
BEGIN;
SET LOCAL lock_timeout = '3s';

CREATE TABLE private.twilio_provisioning_gate (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL,
  destination text,
  CHECK (NOT enabled OR (destination IS NOT NULL AND length(destination)>0))
);
-- Separate, approved activation must pin the full origin after verifying
-- the worker, dispatcher, PostgREST schema cache and private config URL.
INSERT INTO private.twilio_provisioning_gate(enabled) VALUES (false);

-- Preserve the evidence even if an organization later disappears. Expiry
-- applies to the dispatch proof ONLY. An attempted creation never expires.
CREATE TABLE private.twilio_provisioning_operations (
  organization_id uuid PRIMARY KEY,
  proof_digest bytea,
  expires_at timestamptz,
  consumed_at timestamptz,
  attempt_id uuid UNIQUE,
  attempted_at timestamptz,
  provider_sid text CHECK (provider_sid ~ '^AC[0-9a-fA-F]{32}$'),
  recorded_at timestamptz,
  completed_at timestamptz,
  failure_code text CHECK (failure_code IN (
    'provider_uncertain', 'invalid_response', 'receipt_failed', 'activation_failed'
  )),
  CHECK ((proof_digest IS NULL) = (expires_at IS NULL)),
  CHECK (proof_digest IS NULL OR (octet_length(proof_digest)=32 AND consumed_at IS NULL AND attempt_id IS NULL)),
  CHECK ((attempt_id IS NULL) = (attempted_at IS NULL)),
  CHECK (attempt_id IS NOT NULL OR (provider_sid IS NULL AND failure_code IS NULL)),
  CHECK ((provider_sid IS NULL) = (recorded_at IS NULL)),
  CHECK (completed_at IS NULL OR (provider_sid IS NOT NULL AND failure_code IS NULL))
);
CREATE UNIQUE INDEX twilio_provisioning_provider_unique
  ON private.twilio_provisioning_operations (lower(provider_sid)) WHERE provider_sid IS NOT NULL;
ALTER TABLE private.twilio_provisioning_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.twilio_provisioning_operations ENABLE ROW LEVEL SECURITY;
CREATE POLICY twilio_provisioning_gate_no_direct_access ON private.twilio_provisioning_gate
  AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);
CREATE POLICY twilio_provisioning_ops_no_direct_access ON private.twilio_provisioning_operations
  AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false);
REVOKE ALL ON private.twilio_provisioning_gate, private.twilio_provisioning_operations
  FROM PUBLIC, anon, authenticated, service_role, supabase_auth_admin;

-- pg_net dispatches only after COMMIT. Its queue must never receive the
-- project service credential. Do not examine or transform the old config key.
CREATE OR REPLACE FUNCTION public.handle_new_organization_provisioning()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  base text;
  proof text;
BEGIN
  IF TG_RELID <> 'public.organizations'::regclass OR TG_WHEN <> 'AFTER'
    OR TG_OP <> 'INSERT' OR TG_LEVEL <> 'ROW' THEN RETURN NEW; END IF;
  IF NEW.twilio_subaccount_sid IS NOT NULL OR NEW.twilio_subaccount_auth_token_vault_key IS NOT NULL
    OR NEW.twilio_provisioned_at IS NOT NULL OR NEW.twilio_subaccount_status IS DISTINCT FROM 'pending'
    OR NEW.status IS DISTINCT FROM 'active' THEN RETURN NEW; END IF;
  SELECT g.destination INTO base FROM private.twilio_provisioning_gate g
    JOIN private.twilio_provisioning_config c ON c.id=1 AND c.supabase_url=g.destination
    WHERE g.singleton AND g.enabled;
  IF NOT FOUND THEN
    RAISE WARNING 'Twilio dispatch paused or destination unavailable';
    RETURN NEW;
  END IF;
  proof := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  INSERT INTO private.twilio_provisioning_operations(organization_id,proof_digest,expires_at)
    VALUES (NEW.id,sha256(convert_to(proof,'UTF8')),clock_timestamp()+interval '2 minutes');
  PERFORM net.http_post(
    url := base || '/functions/v1/dispatch-twilio-provisioning',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || proof),
    body := jsonb_build_object('organization_id',NEW.id),
    timeout_milliseconds := 30000
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never abort an agency transaction or include potentially sensitive error text.
  RAISE WARNING 'Twilio dispatch unavailable for organization %', NEW.id;
  RETURN NEW;
END $$;

-- The wizard inserts the first-agency receipt AFTER the organization's
-- immediate trigger. Check the receipt after commit, never in that trigger.
CREATE FUNCTION public.consume_twilio_dispatch(p_org_id uuid, p_digest text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF p_org_id IS NULL OR p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
  UPDATE private.twilio_provisioning_operations op
    SET proof_digest=NULL, expires_at=NULL, consumed_at=clock_timestamp()
    WHERE op.organization_id=p_org_id AND op.attempt_id IS NULL AND op.consumed_at IS NULL
      AND op.expires_at>clock_timestamp() AND op.proof_digest=decode(p_digest,'hex')
      AND EXISTS (SELECT FROM private.twilio_provisioning_gate WHERE singleton AND enabled)
      AND EXISTS (SELECT FROM private.first_agency_requests r
        WHERE r.organization_id=op.organization_id AND r.invitation_id IS NOT NULL);
  RETURN FOUND;
END $$;

-- Each call is a separate PostgREST transaction. A lost claim response is
-- itself a hold. No lease, retry, or reconciliation operation can re-arm it.
CREATE FUNCTION public.claim_twilio_provisioning(p_org_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  org public.organizations%ROWTYPE;
  attempt uuid := gen_random_uuid();
  secret_name text := 'twilio_subaccount_token_' || p_org_id::text;
BEGIN
  PERFORM 1 FROM private.twilio_provisioning_gate WHERE singleton AND enabled FOR SHARE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status','paused'); END IF;
  SELECT * INTO org FROM public.organizations WHERE id=p_org_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status','missing'); END IF;
  IF org.twilio_subaccount_sid IS NOT NULL THEN
    RETURN jsonb_build_object('status','already_provisioned','subaccount_sid',org.twilio_subaccount_sid);
  END IF;
  IF org.status IS DISTINCT FROM 'active' OR org.twilio_subaccount_status IS DISTINCT FROM 'pending'
     OR org.twilio_subaccount_auth_token_vault_key IS NOT NULL OR org.twilio_provisioned_at IS NOT NULL
     OR EXISTS (SELECT FROM vault.secrets WHERE name=secret_name)
     OR EXISTS (SELECT FROM public.organizations WHERE twilio_subaccount_auth_token_vault_key=secret_name)
     OR EXISTS (SELECT FROM public.provisioning_errors WHERE organization_id=p_org_id)
     OR NOT EXISTS (SELECT FROM private.first_agency_requests r JOIN public.profiles p ON p.id=r.actor_id
        WHERE r.organization_id=p_org_id AND r.invitation_id IS NOT NULL
          AND p.is_super_admin IS TRUE AND p.status='Active')
  THEN RETURN jsonb_build_object('status','needs_review'); END IF;

  -- The manual path can recover a pre-migration agency that has a genuine
  -- first-agency receipt but no earlier submission evidence.
  INSERT INTO private.twilio_provisioning_operations AS op (organization_id,attempt_id,attempted_at)
    VALUES (p_org_id,attempt,clock_timestamp())
    ON CONFLICT (organization_id) DO UPDATE SET
      proof_digest=NULL, expires_at=NULL, attempt_id=excluded.attempt_id, attempted_at=excluded.attempted_at
    WHERE op.attempt_id IS NULL;
  IF NOT FOUND THEN RETURN jsonb_build_object('status','needs_review'); END IF;
  RETURN jsonb_build_object('status','claimed','attempt_id',attempt,'name',org.name);
END $$;

CREATE FUNCTION public.record_twilio_provisioning_sid(p_org_id uuid, p_attempt_id uuid, p_sid text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF p_sid IS NULL OR p_sid !~ '^AC[0-9a-fA-F]{32}$' THEN RETURN false; END IF;
  UPDATE private.twilio_provisioning_operations SET provider_sid=p_sid, recorded_at=clock_timestamp()
    WHERE organization_id=p_org_id AND attempt_id=p_attempt_id AND provider_sid IS NULL
      AND failure_code IS NULL AND completed_at IS NULL;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.finish_twilio_provisioning(p_org_id uuid, p_attempt_id uuid, p_sid text, p_token text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  secret_name text := 'twilio_subaccount_token_' || p_org_id::text;
BEGIN
  IF p_token IS NULL OR btrim(p_token)='' OR p_token<>btrim(p_token) THEN RETURN false; END IF;
  PERFORM 1 FROM public.organizations
    WHERE id=p_org_id AND status='active' AND twilio_subaccount_status='pending'
      AND twilio_subaccount_sid IS NULL AND twilio_subaccount_auth_token_vault_key IS NULL
      AND twilio_provisioned_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM private.twilio_provisioning_operations
    WHERE organization_id=p_org_id AND attempt_id=p_attempt_id AND provider_sid=p_sid
      AND failure_code IS NULL AND completed_at IS NULL FOR UPDATE;
  IF NOT FOUND OR EXISTS (SELECT FROM vault.secrets WHERE name=secret_name)
     OR EXISTS (SELECT FROM public.organizations WHERE lower(twilio_subaccount_sid)=lower(p_sid)
        OR twilio_subaccount_auth_token_vault_key=secret_name)
  THEN RETURN false; END IF;

  -- Create only. The historical setter upserts and could replace an orphan.
  PERFORM vault.create_secret(p_token,secret_name,'Twilio subaccount auth token for organization ' || p_org_id::text);
  IF public.get_twilio_subaccount_token(p_org_id) IS DISTINCT FROM p_token THEN
    RAISE EXCEPTION 'vault_verification_failed';
  END IF;
  UPDATE public.organizations SET twilio_subaccount_sid=p_sid,
    twilio_subaccount_auth_token_vault_key=secret_name, twilio_subaccount_status='active',
    twilio_provisioned_at=clock_timestamp()
    WHERE id=p_org_id AND twilio_subaccount_sid IS NULL AND twilio_subaccount_status='pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'organization_link_failed'; END IF;
  UPDATE private.twilio_provisioning_operations SET completed_at=clock_timestamp()
    WHERE organization_id=p_org_id AND attempt_id=p_attempt_id AND provider_sid=p_sid;
  IF NOT FOUND THEN RAISE EXCEPTION 'operation_completion_failed'; END IF;
  RETURN true;
EXCEPTION WHEN OTHERS THEN
  -- Roll back both writes without returning Vault or database diagnostics.
  RETURN false;
END $$;

CREATE FUNCTION public.hold_twilio_provisioning(p_org_id uuid, p_attempt_id uuid, p_failure text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF p_failure IS NULL OR p_failure NOT IN
     ('provider_uncertain','invalid_response','receipt_failed','activation_failed') THEN RETURN false; END IF;
  PERFORM 1 FROM public.organizations WHERE id=p_org_id FOR UPDATE;
  UPDATE private.twilio_provisioning_operations SET failure_code=p_failure
    WHERE organization_id=p_org_id AND attempt_id=p_attempt_id AND completed_at IS NULL AND failure_code IS NULL;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.organizations SET twilio_subaccount_status='pending_manual'
    WHERE id=p_org_id AND status='active' AND twilio_subaccount_status='pending'
      AND twilio_subaccount_sid IS NULL AND twilio_subaccount_auth_token_vault_key IS NULL
      AND twilio_provisioned_at IS NULL;
  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.consume_twilio_dispatch(uuid,text),
  public.claim_twilio_provisioning(uuid), public.record_twilio_provisioning_sid(uuid,uuid,text),
  public.finish_twilio_provisioning(uuid,uuid,text,text), public.hold_twilio_provisioning(uuid,uuid,text)
  FROM PUBLIC, anon, authenticated, supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.consume_twilio_dispatch(uuid,text),
  public.claim_twilio_provisioning(uuid), public.record_twilio_provisioning_sid(uuid,uuid,text),
  public.finish_twilio_provisioning(uuid,uuid,text,text), public.hold_twilio_provisioning(uuid,uuid,text)
  TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
