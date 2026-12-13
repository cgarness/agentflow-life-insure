-- Separately approved containment only. Never restore the old creation loop.
-- Existing claims may finish. Reconcile in-flight SIDs before further action.
BEGIN;
SET LOCAL lock_timeout = '3s';
DO $$
BEGIN
  UPDATE private.twilio_provisioning_gate SET enabled=false WHERE singleton;
  IF NOT FOUND THEN RAISE EXCEPTION 'Twilio provisioning gate missing'; END IF;
END $$;
COMMIT;
