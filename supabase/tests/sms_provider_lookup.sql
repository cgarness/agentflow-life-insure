-- Read-only postcondition for a build and precondition for a normal rollback.
-- Reject a different definition, a partially built index or a changed purpose.
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog, pg_temp;
DO $check$
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_index i
    WHERE i.indexrelid = to_regclass('public.messages_org_provider_lookup')
      AND i.indrelid = 'public.messages'::regclass
      AND i.indisvalid AND i.indisready AND i.indislive
      AND NOT (i.indisunique OR i.indisprimary OR i.indisexclusion
               OR i.indisreplident OR i.indisclustered)
      AND pg_get_indexdef(i.indexrelid) =
        'CREATE INDEX messages_org_provider_lookup ON public.messages USING btree (organization_id, provider_message_id) WHERE (provider_message_id IS NOT NULL)'
  ) THEN
    RAISE EXCEPTION 'SMS provider lookup index missing, changed or incomplete';
  END IF;
END
$check$;
COMMIT;
