-- Pause new saves and mail claims. Preserve reconciliation, accepted users and SEC-02c.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.provision_first_agency_admin(uuid,bigint,text,text,text,text,text),
  private.provision_first_agency_admin(uuid,bigint,text,text,text,text,text) FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
