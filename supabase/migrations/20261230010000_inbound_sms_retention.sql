-- Item 09. Install atomically after the receipt writer and stale-write guards.
-- Capture never needs the writer gate. Only the owner may enable an agency.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE private.inbound_sms_writer_gates (
  organization_id uuid PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  generation uuid NOT NULL DEFAULT gen_random_uuid()
);

CREATE TABLE private.inbound_sms_retention (
  organization_id uuid NOT NULL,
  provider_sid text NOT NULL CHECK (provider_sid ~ '^SM[0-9A-Fa-f]{32}$'),
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  envelope text CHECK (octet_length(envelope) <= 262144),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','review','committed')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  next_attempt_at timestamptz DEFAULT clock_timestamp(),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 8),
  lease uuid,
  lease_until timestamptz,
  lease_generation uuid,
  PRIMARY KEY (organization_id,provider_sid),
  CHECK ((state = 'committed') = (envelope IS NULL)),
  CHECK ((state = 'pending') = (next_attempt_at IS NOT NULL)),
  CHECK ((lease IS NULL) = (lease_until IS NULL) AND (lease IS NULL) = (lease_generation IS NULL)),
  CHECK (lease IS NULL OR state = 'pending')
);
CREATE INDEX inbound_sms_retention_due ON private.inbound_sms_retention
  (organization_id,created_at,provider_sid) WHERE state = 'pending';

ALTER TABLE private.inbound_sms_writer_gates ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.inbound_sms_retention ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.inbound_sms_retention, private.inbound_sms_writer_gates
  FROM PUBLIC, anon, authenticated, service_role;

-- Rotate on every gate operation. A lease from before a pause cannot finish
-- even after the gate reopens. Deleting a gate also closes the agency.
CREATE FUNCTION private.rotate_inbound_sms_gate()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  NEW.generation := gen_random_uuid();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.rotate_inbound_sms_gate() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER rotate_inbound_sms_gate BEFORE INSERT OR UPDATE ON private.inbound_sms_writer_gates
  FOR EACH ROW EXECUTE FUNCTION private.rotate_inbound_sms_gate();

-- Signature verification, STOP and encryption are independent prerequisites
-- at ingress. SQL validates the wire format only. No decryption key is stored.
CREATE FUNCTION public.capture_inbound_sms(
  p_org uuid, p_sid text, p_fingerprint text, p_envelope text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item private.inbound_sms_retention;
  ciphertext text;
  payload bytea;
BEGIN
  IF p_org IS NULL OR p_sid IS NULL OR p_sid !~ '^SM[0-9A-Fa-f]{32}$'
    OR p_fingerprint IS NULL OR p_fingerprint !~ '^[0-9a-f]{64}$'
    OR p_envelope IS NULL OR octet_length(p_envelope) > 262144 THEN
    RAISE EXCEPTION 'invalid_inbound_capture' USING ERRCODE='22023';
  END IF;
  IF p_envelope !~ '^v1[.][A-Za-z0-9+/]{16}[.][A-Za-z0-9+/]+={0,2}$' THEN
    RAISE EXCEPTION 'invalid_inbound_envelope' USING ERRCODE='22023';
  END IF;
  ciphertext := substr(p_envelope,21);
  BEGIN
    payload := decode(ciphertext,'base64');
  EXCEPTION WHEN invalid_parameter_value THEN
    RAISE EXCEPTION 'invalid_inbound_envelope' USING ERRCODE='22023';
  END;
  IF octet_length(payload) < 16
    OR replace(encode(payload,'base64'),chr(10),'') <> ciphertext THEN
    RAISE EXCEPTION 'invalid_inbound_envelope' USING ERRCODE='22023';
  END IF;

  INSERT INTO private.inbound_sms_retention(organization_id,provider_sid,fingerprint,envelope)
    VALUES(p_org,p_sid,p_fingerprint,p_envelope)
    ON CONFLICT (organization_id,provider_sid) DO NOTHING;
  IF FOUND THEN RETURN 'pending'; END IF;

  SELECT * INTO STRICT item FROM private.inbound_sms_retention
    WHERE organization_id=p_org AND provider_sid=p_sid FOR UPDATE;
  IF item.fingerprint = p_fingerprint THEN RETURN item.state; END IF;
  -- A mismatched retry cannot replace the original, including its IV, or
  -- release a held item. A previous commit stays committed for the original.
  IF item.state = 'pending' THEN
    UPDATE private.inbound_sms_retention SET state='review', next_attempt_at=NULL,
      lease=NULL, lease_until=NULL, lease_generation=NULL
      WHERE organization_id=p_org AND provider_sid=p_sid;
  END IF;
  RETURN 'review';
END $$;

CREATE FUNCTION public.claim_inbound_sms(p_org uuid,p_sid text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  gate uuid;
  item private.inbound_sms_retention;
  at_time timestamptz;
  ticket uuid;
BEGIN
  IF p_org IS NULL OR (p_sid IS NOT NULL AND p_sid !~ '^SM[0-9A-Fa-f]{32}$') THEN
    RAISE EXCEPTION 'invalid_inbound_claim' USING ERRCODE='22023';
  END IF;
  SELECT generation INTO gate FROM private.inbound_sms_writer_gates
    WHERE organization_id=p_org AND enabled FOR SHARE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  at_time := clock_timestamp();
  -- Expired or exhausted work is retained for review. Never delete an
  -- unconfirmed payload, even when the pause outlasts the retry horizon.
  -- A PL/pgSQL FOR cursor can prefetch and lock other workers' jobs.
  LOOP
    SELECT * INTO item FROM private.inbound_sms_retention
    WHERE organization_id=p_org AND state='pending'
      AND (p_sid IS NULL OR provider_sid=p_sid)
      AND (next_attempt_at<=at_time OR (lease IS NOT NULL AND lease_generation<>gate)
        OR (created_at<=at_time-interval '24 hours' AND lease_until<=at_time))
      ORDER BY created_at,provider_sid LIMIT 1 FOR UPDATE SKIP LOCKED;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF item.attempts >= 8 OR item.created_at<=at_time-interval '24 hours' THEN
      UPDATE private.inbound_sms_retention SET state='review', next_attempt_at=NULL,
        lease=NULL, lease_until=NULL, lease_generation=NULL
        WHERE organization_id=p_org AND provider_sid=item.provider_sid;
      CONTINUE;
    END IF;
    ticket := gen_random_uuid();
    -- 90 seconds to finish. Orphaned leases retry with 30 s to 30 min
    -- additional backoff. A final expired lease moves straight to review.
    UPDATE private.inbound_sms_retention
      SET attempts=attempts+1, lease=ticket, lease_generation=gate,
        lease_until=at_time+interval '90 seconds',
        next_attempt_at=at_time+interval '90 seconds' +
          make_interval(secs => CASE WHEN attempts=7 THEN 0 ELSE least(1800,30*(1<<attempts)) END)
      WHERE organization_id=p_org AND provider_sid=item.provider_sid;
    RETURN jsonb_build_object('org',p_org,'sid',item.provider_sid,
      'fingerprint',item.fingerprint,'envelope',item.envelope,'lease',ticket);
  END LOOP;
END $$;

CREATE FUNCTION public.finish_inbound_sms(
  p_org uuid,p_sid text,p_lease uuid,p_fingerprint text,p_from text,p_to text,p_account text,p_body text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  gate uuid;
  item private.inbound_sms_retention;
  outcome text;
BEGIN
  -- Lock gate before queue row, then call the existing writer. The gate
  -- cannot close before the entire transaction commits or rolls back.
  SELECT generation INTO gate FROM private.inbound_sms_writer_gates
    WHERE organization_id=p_org AND enabled FOR SHARE;
  IF NOT FOUND THEN RETURN 'held'; END IF;
  SELECT * INTO item FROM private.inbound_sms_retention
    WHERE organization_id=p_org AND provider_sid=p_sid FOR UPDATE;
  IF NOT FOUND OR item.state<>'pending' OR item.lease IS NULL
    OR item.lease IS DISTINCT FROM p_lease OR item.lease_generation IS DISTINCT FROM gate
    OR item.lease_until<=clock_timestamp() OR item.fingerprint IS DISTINCT FROM p_fingerprint THEN
    RETURN 'held';
  END IF;
  -- The Edge worker revalidates the signed original and STOP before this
  -- call. Either boolean from the observer is valid, including a personal line.
  IF public.observe_receipted_inbound_sms(p_org,p_from,p_to,p_sid,p_account,p_body) IS NULL THEN
    RAISE EXCEPTION 'inbound_observation_missing';
  END IF;
  outcome := public.store_inbound_sms(p_org,p_from,p_to,p_sid,p_account,p_body);
  IF outcome IS NULL OR outcome NOT IN ('stored','replay','review') THEN
    RAISE EXCEPTION 'inbound_receipt_missing';
  END IF;
  UPDATE private.inbound_sms_retention SET
      state=CASE WHEN outcome='review' THEN 'review' ELSE 'committed' END,
      envelope=CASE WHEN outcome='review' THEN envelope ELSE NULL END,
      next_attempt_at=NULL, lease=NULL, lease_until=NULL, lease_generation=NULL
    WHERE organization_id=p_org AND provider_sid=p_sid AND lease=p_lease
      AND lease_until>clock_timestamp();
  IF NOT FOUND THEN RAISE EXCEPTION 'inbound_lease_expired'; END IF;
  RETURN outcome;
END $$;

CREATE FUNCTION public.hold_inbound_sms(p_org uuid,p_sid text,p_lease uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE gate uuid;
BEGIN
  SELECT generation INTO gate FROM private.inbound_sms_writer_gates
    WHERE organization_id=p_org AND enabled FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM private.inbound_sms_retention
    WHERE organization_id=p_org AND provider_sid=p_sid FOR UPDATE;
  UPDATE private.inbound_sms_retention SET state='review',next_attempt_at=NULL,
    lease=NULL,lease_until=NULL,lease_generation=NULL
    WHERE organization_id=p_org AND provider_sid=p_sid AND state='pending'
      AND lease=p_lease AND lease_generation=gate AND lease_until>clock_timestamp();
  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION
  public.capture_inbound_sms(uuid,text,text,text),
  public.claim_inbound_sms(uuid,text),
  public.finish_inbound_sms(uuid,text,uuid,text,text,text,text,text),
  public.hold_inbound_sms(uuid,text,uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION
  public.capture_inbound_sms(uuid,text,text,text),
  public.claim_inbound_sms(uuid,text),
  public.finish_inbound_sms(uuid,text,uuid,text,text,text,text,text),
  public.hold_inbound_sms(uuid,text,uuid)
  TO service_role;
