-- Item 09. A reassignment does not write a message. A former owner also cannot
-- depend on receiving a Realtime event for a row they can no longer read.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- Only a change marker, never contact IDs, phone numbers or messages. A NULL
-- owner is the agency-wide removal marker for administrators.
CREATE TABLE private.conversation_access_changes (
  organization_id uuid NOT NULL,
  owner_id uuid,
  revision xid8 NOT NULL,
  UNIQUE NULLS NOT DISTINCT (organization_id,owner_id)
);
REVOKE ALL ON private.conversation_access_changes FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.note_conversation_access_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  old_owner uuid;
  new_owner uuid;
  new_org uuid;
BEGIN
  IF TG_TABLE_NAME='leads' THEN
    old_owner := OLD.user_id;
    IF TG_OP='UPDATE' THEN new_owner := NEW.user_id; END IF;
  ELSE
    old_owner := OLD.assigned_agent_id;
    IF TG_OP='UPDATE' THEN new_owner := NEW.assigned_agent_id; END IF;
  END IF;
  IF TG_OP='UPDATE' THEN new_org := NEW.organization_id; END IF;

  -- Lock affected markers in a consistent order. One change per owner per
  -- transaction suffices even when moving an entire book of business.
  INSERT INTO private.conversation_access_changes AS c(organization_id,owner_id,revision)
  SELECT DISTINCT org,owner_id,pg_current_xact_id()
  FROM (VALUES (OLD.organization_id,old_owner), (new_org,new_owner),
               (OLD.organization_id,NULL::uuid), (new_org,NULL::uuid)) AS affected(org,owner_id)
  WHERE org IS NOT NULL AND (owner_id IS NOT NULL OR OLD.organization_id IS DISTINCT FROM new_org)
  ORDER BY 1,2
  ON CONFLICT (organization_id,owner_id) DO UPDATE SET revision=excluded.revision
  WHERE c.revision IS DISTINCT FROM excluded.revision;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION private.note_conversation_access_change() FROM PUBLIC,anon,authenticated,service_role;

-- Ignore ordinary edits, including dispositions and phone activity. Ownership
-- columns match the typed conversation scope, not the user who imported a lead.
CREATE TRIGGER conversation_owner_changed AFTER UPDATE ON public.leads FOR EACH ROW
  WHEN ((OLD.organization_id,OLD.user_id) IS DISTINCT FROM (NEW.organization_id,NEW.user_id))
  EXECUTE FUNCTION private.note_conversation_access_change();
CREATE TRIGGER conversation_owner_changed AFTER UPDATE ON public.clients FOR EACH ROW
  WHEN ((OLD.organization_id,OLD.assigned_agent_id) IS DISTINCT FROM (NEW.organization_id,NEW.assigned_agent_id))
  EXECUTE FUNCTION private.note_conversation_access_change();
CREATE TRIGGER conversation_owner_changed AFTER UPDATE ON public.recruits FOR EACH ROW
  WHEN ((OLD.organization_id,OLD.assigned_agent_id) IS DISTINCT FROM (NEW.organization_id,NEW.assigned_agent_id))
  EXECUTE FUNCTION private.note_conversation_access_change();
CREATE TRIGGER conversation_removed AFTER DELETE ON public.leads FOR EACH ROW
  EXECUTE FUNCTION private.note_conversation_access_change();
CREATE TRIGGER conversation_removed AFTER DELETE ON public.clients FOR EACH ROW
  EXECUTE FUNCTION private.note_conversation_access_change();
CREATE TRIGGER conversation_removed AFTER DELETE ON public.recruits FOR EACH ROW
  EXECUTE FUNCTION private.note_conversation_access_change();

-- Parameters assert the browser's current identity. Never trust them to grant
-- access. A token only invalidates the UI. All reloads still use ordinary RLS.
CREATE FUNCTION private.conversation_access_revision(p_actor uuid,p_viewer uuid,p_org uuid,p_role text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor_role text;
  actor_super boolean;
  viewer_role text;
  target uuid;
  marker text;
BEGIN
  IF private.sms_read_identity(true) IS NOT TRUE OR auth.uid() IS DISTINCT FROM p_actor
    OR p_org IS DISTINCT FROM public.get_user_org_id() THEN RETURN NULL; END IF;

  SELECT role,is_super_admin INTO actor_role,actor_super FROM public.profiles
    WHERE id=p_actor AND organization_id=p_org AND status='Active';
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF actor_role IS DISTINCT FROM public.get_user_role()
    OR (auth.jwt()->>'user_role' IS NOT NULL AND actor_role IS DISTINCT FROM auth.jwt()->>'user_role')
    OR (public.is_super_admin() AND actor_super IS NOT TRUE) THEN RETURN 'refresh'; END IF;

  -- Older sessions retain ordinary messages. The separate automation cutover
  -- must not become a prerequisite for viewing non-automated history.
  SELECT a.target_id INTO target FROM auth.sessions s
    LEFT JOIN private.automation_sessions a ON a.session_id=s.id AND a.actor_id=s.user_id
    WHERE s.id=nullif(auth.jwt()->>'session_id','')::uuid AND s.user_id=p_actor
      AND (s.not_after IS NULL OR s.not_after>now());
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF coalesce(target,p_actor) IS DISTINCT FROM p_viewer THEN RETURN NULL; END IF;
  IF target IS NOT NULL THEN
    IF actor_super IS NOT TRUE OR public.is_super_admin() IS NOT TRUE THEN RETURN NULL; END IF;
    SELECT role INTO viewer_role FROM public.profiles
      WHERE id=target AND organization_id=p_org AND status='Active';
  ELSE
    viewer_role := actor_role;
  END IF;
  IF viewer_role IS NULL OR viewer_role IS DISTINCT FROM p_role THEN RETURN NULL; END IF;

  IF viewer_role='Team Leader' THEN
    -- Include membership itself so moving a reporting line invalidates the
    -- list even when none of the contacts changed.
    SELECT string_agg(d.agent_id::text || '/' || coalesce(c.revision::text,''),',' ORDER BY d.agent_id)
      INTO marker FROM private.resolve_downline_ids(p_viewer,p_org) d
      LEFT JOIN private.conversation_access_changes c
        ON c.organization_id=p_org AND c.owner_id=d.agent_id;
  ELSIF viewer_role='Admin' OR (viewer_role='Super Admin' AND target IS NULL AND actor_super IS TRUE) THEN
    SELECT revision::text INTO marker FROM private.conversation_access_changes
      WHERE organization_id=p_org AND owner_id IS NULL;
  ELSIF viewer_role='Agent' THEN
    SELECT revision::text INTO marker FROM private.conversation_access_changes
      WHERE organization_id=p_org AND owner_id=p_viewer;
  ELSE
    RETURN NULL;
  END IF;
  RETURN md5(p_org::text || '/' || p_viewer::text || '/' || viewer_role || '/' || coalesce(marker,''));
END $$;
REVOKE ALL ON FUNCTION private.conversation_access_revision(uuid,uuid,uuid,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION private.conversation_access_revision(uuid,uuid,uuid,text) TO authenticated;

CREATE FUNCTION public.conversation_access_revision(p_actor uuid,p_viewer uuid,p_org uuid,p_role text)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
BEGIN ATOMIC
  SELECT private.conversation_access_revision(p_actor,p_viewer,p_org,p_role);
END;
REVOKE ALL ON FUNCTION public.conversation_access_revision(uuid,uuid,uuid,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.conversation_access_revision(uuid,uuid,uuid,text) TO authenticated;
