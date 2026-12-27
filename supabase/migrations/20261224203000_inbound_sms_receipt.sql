-- Item 09, Phase 2D. Install before the signed webhook writer. No backfill.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- A receipt outlives edits, transfer, dismissal and retention of public rows.
-- A NULL message_id quarantines an unverified pre-existing SID for review.
-- Do not reference a deletable history row with a cascading foreign key.
CREATE TABLE private.inbound_sms_receipts (
  organization_id uuid NOT NULL,
  provider_sid text NOT NULL CHECK (provider_sid ~ '^SM[0-9a-fA-F]{32}$'),
  message_id uuid,
  endpoint_fingerprint bytea NOT NULL CHECK (octet_length(endpoint_fingerprint) = 32),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (organization_id, provider_sid)
);
ALTER TABLE private.inbound_sms_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.inbound_sms_receipts FROM PUBLIC, anon, authenticated, service_role;

-- Only the service may call this, after signature, account, durable STOP and
-- observation. Neither a public provider ID nor the observer's boolean is proof
-- of a committed history write. The observer legitimately skips some lines.
CREATE FUNCTION public.store_inbound_sms(
  p_org uuid, p_from text, p_to text, p_sid text, p_account text, p_body text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_from text := private.affinity_phone(p_from);
  v_to text := private.affinity_phone(p_to);
  v_fingerprint bytea;
  v_message uuid := gen_random_uuid();
  v_existing private.inbound_sms_receipts;
  v_match jsonb;
  v_type text;
  v_contact uuid;
  v_owner uuid;
  v_missing_alert boolean;
BEGIN
  IF p_org IS NULL OR p_sid IS NULL OR p_sid !~ '^SM[0-9a-fA-F]{32}$'
    OR p_account IS NULL OR p_account !~ '^AC[0-9a-fA-F]{32}$' THEN
    RAISE EXCEPTION 'inbound_sms_provenance' USING ERRCODE = '22023';
  END IF;
  v_fingerprint := sha256(convert_to(p_account || '|' || v_from || '|' || v_to, 'UTF8'));

  -- The unique key blocks a simultaneous request until commit or rollback.
  -- After rollback the waiting insert can win. After commit this separate
  -- statement sees the winner under READ COMMITTED. Never reselect recipients.
  INSERT INTO private.inbound_sms_receipts(organization_id, provider_sid, message_id, endpoint_fingerprint)
  VALUES (p_org, p_sid, v_message, v_fingerprint)
  ON CONFLICT (organization_id, provider_sid) DO NOTHING;
  IF NOT FOUND THEN
    SELECT * INTO STRICT v_existing FROM private.inbound_sms_receipts
      WHERE organization_id = p_org AND provider_sid = p_sid;
    IF v_existing.message_id IS NULL OR v_existing.endpoint_fingerprint <> v_fingerprint THEN
      RETURN 'review';
    END IF;
    RETURN 'replay';
  END IF;

  -- The line may have moved between Edge lookup and this transaction.
  PERFORM 1 FROM public.phone_numbers
    WHERE organization_id = p_org AND private.phone_digits_e164ish(phone_number) = substr(v_to, 2)
    LIMIT 1 FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'inbound_sms_line_changed'; END IF;

  IF EXISTS (
    SELECT FROM private.contact_number_inbound_sms o
    WHERE o.organization_id = p_org AND o.provider_sid = p_sid
      AND (o.account_sid, o.phone_e164, o.number_snapshot) IS DISTINCT FROM (p_account, v_from, v_to)
  ) OR EXISTS (
    SELECT FROM public.messages m WHERE m.organization_id = p_org AND m.provider_message_id = p_sid
  ) THEN
    -- No adoption, deletion or reassignment of user-writable history. Even
    -- if the public row is edited later the decision still requires review.
    UPDATE private.inbound_sms_receipts SET message_id = NULL
      WHERE organization_id = p_org AND provider_sid = p_sid;
    RETURN 'review';
  END IF;

  v_match := public.resolve_inbound_contact(p_org, p_from);
  IF v_match->>'resolution' = 'unique' AND v_match->>'match_count' = '1' THEN
    v_contact := (v_match->>'contact_id')::uuid;
    v_type := v_match->>'contact_type';
    -- Lock only the exact typed row. A same-suffix number is insufficient.
    CASE v_type
      WHEN 'lead' THEN
        PERFORM 1 FROM public.leads WHERE organization_id = p_org AND id = v_contact
          AND private.phone_digits_e164ish(phone) = substr(v_from, 2) FOR SHARE;
      WHEN 'client' THEN
        PERFORM 1 FROM public.clients WHERE organization_id = p_org AND id = v_contact
          AND private.phone_digits_e164ish(phone) = substr(v_from, 2) FOR SHARE;
      WHEN 'recruit' THEN
        PERFORM 1 FROM public.recruits WHERE organization_id = p_org AND id = v_contact
          AND private.phone_digits_e164ish(phone) = substr(v_from, 2) FOR SHARE;
      ELSE RAISE EXCEPTION 'inbound_sms_unknown_contact_type';
    END CASE;
    IF NOT FOUND THEN
      v_contact := NULL;
      v_type := NULL;
    END IF;
  END IF;

  INSERT INTO public.messages(id, organization_id, direction, body, from_number, to_number,
    status, provider_message_id, created_by, sent_at, contact_id, contact_type, lead_id)
  VALUES (v_message, p_org, 'inbound', coalesce(nullif(p_body, ''), '(empty)'), p_from, p_to,
    'received', p_sid, NULL, clock_timestamp(), v_contact, v_type,
    CASE WHEN v_type = 'lead' THEN v_contact END);
  IF NOT FOUND THEN RAISE EXCEPTION 'inbound_sms_history_failed'; END IF;
  IF v_contact IS NULL THEN RETURN 'stored'; END IF;

  -- Verify again after history triggers and any wait on the contact lock.
  -- If identity changed, roll back rather than disclose an ambiguous link.
  v_match := public.resolve_inbound_contact(p_org, p_from);
  IF (v_match->>'resolution', v_match->>'match_count', v_match->>'contact_type', v_match->>'contact_id')
    IS DISTINCT FROM ('unique'::text, '1'::text, v_type, v_contact::text) THEN
    RAISE EXCEPTION 'inbound_sms_contact_changed';
  END IF;
  CASE v_type
    WHEN 'lead' THEN
      SELECT user_id INTO STRICT v_owner FROM public.leads WHERE organization_id = p_org AND id = v_contact
        AND private.phone_digits_e164ish(phone) = substr(v_from, 2);
    WHEN 'client' THEN
      SELECT assigned_agent_id INTO STRICT v_owner FROM public.clients WHERE organization_id = p_org AND id = v_contact
        AND private.phone_digits_e164ish(phone) = substr(v_from, 2);
    WHEN 'recruit' THEN
      SELECT assigned_agent_id INTO STRICT v_owner FROM public.recruits WHERE organization_id = p_org AND id = v_contact
        AND private.phone_digits_e164ish(phone) = substr(v_from, 2);
  END CASE;

  INSERT INTO public.contact_activities(organization_id, contact_id, contact_type, activity_type, description)
  VALUES (p_org, v_contact, v_type, 'sms', 'Received SMS');
  IF NOT FOUND THEN RAISE EXCEPTION 'inbound_sms_activity_failed'; END IF;

  -- Lock eligibility through commit. A missing or inactive owner never
  -- expands the audience. Preserve an existing alert's read or dismissed state.
  WITH recipients AS MATERIALIZED (
    SELECT id FROM public.profiles
    WHERE organization_id = p_org AND status = 'Active'
      AND (id = v_owner OR (v_owner IS NULL AND role = 'Admin'))
    ORDER BY id FOR SHARE
  ), written AS (
    INSERT INTO public.notifications(user_id, organization_id, type, title, body, action_url,
      action_label, metadata, read, event_key)
    SELECT id, p_org, 'inbound_sms', 'New Text Message', 'Open the conversation to read the message.',
      '/' || v_type || 's/' || v_contact, 'View Contact',
      jsonb_build_object('contact_id', v_contact, 'contact_type', v_type), false, 'inbound_sms:' || p_sid
    FROM recipients ON CONFLICT (user_id, event_key) DO NOTHING
    RETURNING user_id
  )
  SELECT EXISTS (
    SELECT FROM recipients r
    WHERE NOT EXISTS (SELECT FROM written w WHERE w.user_id = r.id)
      AND NOT EXISTS (
        SELECT FROM public.notifications n WHERE n.user_id = r.id
          AND n.event_key = 'inbound_sms:' || p_sid AND n.organization_id = p_org AND n.type = 'inbound_sms'
      )
  ) INTO v_missing_alert;
  IF v_missing_alert THEN RAISE EXCEPTION 'inbound_sms_alert_failed'; END IF;
  RETURN 'stored';
END $$;

REVOKE ALL ON FUNCTION public.store_inbound_sms(uuid,text,text,text,text,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.store_inbound_sms(uuid,text,text,text,text,text) TO service_role;
