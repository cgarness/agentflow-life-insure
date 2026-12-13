-- Containment pause. Committed emails may still settle; public display, signup,
-- existing sessions and the independently gated first-Admin operation keep working.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.manage_team_invitations(jsonb,bigint,text,uuid,uuid,jsonb) FROM service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
