-- Roll back the frontend first. This reader has no stored data or side effects.
DROP FUNCTION public.get_answered_call_contact(uuid, uuid, uuid);
NOTIFY pgrst, 'reload schema';
