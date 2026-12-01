BEGIN;
-- Previously mailed links and the recipients' recorded preferences remain valid.
DROP FUNCTION IF EXISTS public.prepare_manual_email_unsubscribe(uuid,uuid,uuid,text,text);
NOTIFY pgrst, 'reload schema';
COMMIT;
