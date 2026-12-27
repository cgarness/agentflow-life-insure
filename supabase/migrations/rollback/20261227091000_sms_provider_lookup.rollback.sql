-- Item 09. Under the same DDL exclusion, require the original installation
-- record and a successful supabase/tests/sms_provider_lookup.sql check
-- immediately before this standalone autocommit statement. Stop on drift.
-- Set lock_timeout to 2s and bound statement_timeout in the calling session.
-- Check to_regclass('public.messages_org_provider_lookup') IS NULL afterward.
-- An interrupted build or drop requires independent review, never a retry.
DROP INDEX CONCURRENTLY public.messages_org_provider_lookup;
