-- Item 09. Layer a call check over the existing agency and agreement policies.
-- Leave the call, dialer and Storage write policies unchanged. Install atomically.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = pg_catalog,public,pg_temp;

DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (VALUES
      ('storage','objects','call_recordings_select_own_org','SELECT','PERMISSIVE','92e1838e31825b2e4fd606cc50653096'),
      ('storage','objects','communications_agreement_access','ALL','RESTRICTIVE','7a6e01d33554e2104e613134e12081d8'),
      ('public','calls','Calls Hierarchical Select','SELECT','PERMISSIVE','11a30ab26c1dc348d1125863fd71a6fd')
    ) approved(s,t,n,op,mode,h)
    WHERE NOT EXISTS (
      SELECT FROM pg_policies p JOIN pg_tables tab USING(schemaname,tablename)
      WHERE p.schemaname=approved.s AND p.tablename=approved.t AND p.policyname=approved.n
        AND p.cmd=approved.op AND p.permissive=approved.mode AND p.roles=ARRAY['authenticated']::name[]
        AND tab.rowsecurity AND md5(p.qual)=approved.h
    )
  ) OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='calls'
         AND cmd IN ('ALL','SELECT') AND permissive='PERMISSIVE')<>1 THEN
    RAISE EXCEPTION 'Review call and recording policies before installation';
  END IF;
END $preflight$;

-- Browser uploads precede the final path update. Bind the object to the UUID
-- of an existing call. Provider recordings must also match the stored source.
-- All reads run as the actual caller under profiles and calls RLS.
CREATE POLICY recording_visible_call ON storage.objects
AS RESTRICTIVE FOR SELECT TO authenticated
USING (
  bucket_id IS DISTINCT FROM 'call-recordings'
  OR CASE WHEN (SELECT private.sms_read_identity(true)) THEN
    split_part(name,'/',1)=(SELECT public.get_org_id())::text
    AND EXISTS (
      SELECT FROM public.profiles actor
      JOIN public.calls c ON c.organization_id=actor.organization_id
      WHERE actor.id=(SELECT auth.uid()) AND actor.status='Active'
        AND actor.organization_id=(SELECT public.get_org_id())
        AND (
          c.agent_id=actor.id
          OR (actor.role='Admin' AND (SELECT public.get_user_role()) IN ('Admin','Super Admin'))
          OR (actor.is_super_admin AND public.super_admin_own_org(c.organization_id))
          OR (actor.role='Team Leader' AND (SELECT public.get_user_role())='Team Leader'
              AND c.agent_id IS NOT NULL AND public.is_ancestor_of(actor.id,c.agent_id))
        )
        AND (
          (storage.objects.name COLLATE "C" ~ '^[0-9a-f-]{36}/[0-9]{8}/[0-9a-f-]{36}[.]webm$'
            AND split_part(storage.objects.name,'/',3)=c.id::text||'.webm'
            AND (c.recording_storage_path=storage.objects.name OR
              (nullif(c.recording_storage_path,'') IS NULL AND
                (nullif(c.recording_url,'') IS NULL AND c.agent_id=actor.id
                 OR c.recording_url IN ('storage:'||storage.objects.name,'storage:call-recordings/'||storage.objects.name)))))
          OR
          (storage.objects.name COLLATE "C" ~ '^[0-9a-f-]{36}/[0-9]{8}/CA[0-9A-Fa-f]{32}(-RE[0-9A-Fa-f]{32})?[.]mp3$'
            AND split_part(storage.objects.name,'/',3) IN
                (c.twilio_call_sid||'.mp3',c.twilio_call_sid||'-'||c.recording_source_sid||'.mp3')
            AND (c.recording_storage_path=storage.objects.name OR
              (nullif(c.recording_storage_path,'') IS NULL AND
               c.recording_url IN ('storage:'||storage.objects.name,'storage:call-recordings/'||storage.objects.name))))
        )
    )
  ELSE false END
);
