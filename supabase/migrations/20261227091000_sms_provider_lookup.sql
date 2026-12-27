-- Item 09. Run alone in autocommit with serialized DDL, a 2s lock timeout
-- and a bounded statement timeout. Check the name is free first. Stop on
-- any error, including an invalid index left by an interrupted build.
-- Verify with supabase/tests/sms_provider_lookup.sql before proceeding.
-- Existing duplicate IDs must still reach the receipt and preview checks.
CREATE INDEX CONCURRENTLY messages_org_provider_lookup
  ON public.messages (organization_id, provider_message_id)
  WHERE provider_message_id IS NOT NULL;
