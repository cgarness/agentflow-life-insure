-- A visible Conversations tab already verifies its viewer every two seconds.
-- Include activity in the same round trip. Do not publish any message rows.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- Bounded by ownership and mailbox pairs, independent of the size of history.
-- Never store a contact, message, destination or excerpt here.
CREATE TABLE private.conversation_inbox_changes (
  organization_id uuid NOT NULL,
  owner_id uuid,
  mailbox_id uuid,
  automated boolean NOT NULL,
  revision uuid NOT NULL,
  UNIQUE NULLS NOT DISTINCT (organization_id,owner_id,mailbox_id,automated)
);
REVOKE ALL ON private.conversation_inbox_changes FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.note_conversation_inbox_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  old_org uuid; old_id uuid; old_kind text; old_mailbox uuid; old_auto boolean;
  new_org uuid; new_id uuid; new_kind text; new_mailbox uuid; new_auto boolean;
BEGIN
  -- Use the effective link, never the original sender or a phone match.
  -- TG_OP guards avoid touching fields absent on the other trigger table.
  IF TG_OP <> 'INSERT' THEN
    old_org := OLD.organization_id;
    old_id := OLD.contact_id;
    old_auto := OLD.automation_message_id IS NOT NULL;
    IF old_auto THEN
      -- Automation history uses the current lead and its own signed-in
      -- viewer, even if the originating mailbox belongs to another agent.
      old_kind := 'lead';
    ELSIF TG_TABLE_NAME='messages' THEN
      old_kind := OLD.contact_type;
      IF old_id IS NULL AND (old_kind IS NULL OR old_kind='lead') THEN
        old_id := OLD.lead_id;
        old_kind := 'lead';
      END IF;
    ELSE
      old_mailbox := OLD.owner_user_id;
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    new_org := NEW.organization_id;
    new_id := NEW.contact_id;
    new_auto := NEW.automation_message_id IS NOT NULL;
    IF new_auto THEN
      -- Automation history uses the current lead and its own signed-in
      -- viewer, even if the originating mailbox belongs to another agent.
      new_kind := 'lead';
    ELSIF TG_TABLE_NAME='messages' THEN
      new_kind := NEW.contact_type;
      IF new_id IS NULL AND (new_kind IS NULL OR new_kind='lead') THEN
        new_id := NEW.lead_id;
        new_kind := 'lead';
      END IF;
    ELSE
      new_mailbox := NEW.owner_user_id;
    END IF;
  END IF;

  -- Resolve both ends of a relink. An email has no type, so require a
  -- single parent in this agency. Ignore ambiguous and unlinked history.
  -- Take a shared row lock on a matched parent until commit. A transfer
  -- must see this event or finish before we read its new owner. Acquire
  -- both sides of a relink in the same order across concurrent writers.
  WITH links AS MATERIALIZED (
    SELECT DISTINCT * FROM (VALUES (old_org,old_id,old_kind,old_mailbox,old_auto),
      (new_org,new_id,new_kind,new_mailbox,new_auto)) AS v(org,id,kind,mailbox,automated)
    WHERE org IS NOT NULL AND id IS NOT NULL ORDER BY org,id,kind,mailbox,automated
  ), affected AS (
    SELECT l.org,p.owner_id,l.mailbox,l.automated
    FROM links l
    CROSS JOIN LATERAL (
      SELECT owner_id,count(*) OVER () AS matches FROM (
        SELECT user_id FROM (SELECT user_id FROM public.leads
         WHERE organization_id=l.org AND id=l.id AND (l.kind='lead' OR l.mailbox IS NOT NULL)
         FOR SHARE) AS locked_lead
        UNION ALL SELECT assigned_agent_id FROM (SELECT assigned_agent_id FROM public.clients
         WHERE organization_id=l.org AND id=l.id AND (l.kind='client' OR l.mailbox IS NOT NULL)
         FOR SHARE) AS locked_client
        UNION ALL SELECT assigned_agent_id FROM (SELECT assigned_agent_id FROM public.recruits
         WHERE organization_id=l.org AND id=l.id AND (l.kind='recruit' OR l.mailbox IS NOT NULL)
         FOR SHARE) AS locked_recruit
      ) AS parents(owner_id)
    ) p WHERE p.matches=1
  )
  INSERT INTO private.conversation_inbox_changes(organization_id,owner_id,mailbox_id,automated,revision)
    SELECT org,owner_id,mailbox,automated,gen_random_uuid()
    FROM (SELECT DISTINCT org,owner_id,mailbox,automated FROM affected) a
    ORDER BY org,owner_id,mailbox,automated
  ON CONFLICT (organization_id,owner_id,mailbox_id,automated)
    DO UPDATE SET revision=excluded.revision;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION private.note_conversation_inbox_change() FROM PUBLIC,anon,authenticated,service_role;

CREATE TRIGGER conversation_inbox_changed AFTER INSERT OR UPDATE OR DELETE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION private.note_conversation_inbox_change();
CREATE TRIGGER conversation_inbox_changed AFTER INSERT OR UPDATE OR DELETE ON public.contact_emails
  FOR EACH ROW EXECUTE FUNCTION private.note_conversation_inbox_change();

CREATE FUNCTION private.conversation_inbox_revision(p_actor uuid,p_viewer uuid,p_org uuid,p_role text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  validated text;
  audience uuid[];
  activity text;
  include_automated boolean := false;
BEGIN
  -- Reuse the existing checks on the real actor, session, current profile,
  -- effective viewer and role. Never authorize a read using a marker.
  validated := private.conversation_access_revision(p_actor,p_viewer,p_org,p_role);
  IF validated IS NULL OR validated='refresh' THEN RETURN validated; END IF;
  IF p_role='Agent' THEN
    audience := ARRAY[p_viewer];
  ELSIF p_role='Team Leader' THEN
    SELECT array_agg(agent_id) INTO audience FROM private.resolve_downline_ids(p_viewer,p_org);
  ELSIF p_role NOT IN ('Admin','Super Admin') THEN
    RETURN NULL;
  END IF;

  -- Legacy sessions can still read ordinary correspondence. Use the same
  -- independent eligibility check as the automated history policies.
  BEGIN
    include_automated := private.automation_viewer_id()=p_viewer;
  EXCEPTION WHEN no_data_found OR insufficient_privilege THEN
    include_automated := false;
  END;
  SELECT string_agg(c.revision::text,',' ORDER BY c.owner_id,c.mailbox_id,c.automated)
    INTO activity FROM private.conversation_inbox_changes c
    WHERE c.organization_id=p_org AND (NOT c.automated OR include_automated) AND (
      p_role IN ('Admin','Super Admin') OR
      (c.owner_id=ANY(audience) AND (c.mailbox_id IS NULL OR c.mailbox_id=ANY(audience)))
    );
  RETURN validated||':'||md5(coalesce(activity,''));
END $$;
REVOKE ALL ON FUNCTION private.conversation_inbox_revision(uuid,uuid,uuid,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION private.conversation_inbox_revision(uuid,uuid,uuid,text) TO authenticated;

CREATE FUNCTION public.conversation_inbox_revision(p_actor uuid,p_viewer uuid,p_org uuid,p_role text)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
BEGIN ATOMIC
  SELECT private.conversation_inbox_revision(p_actor,p_viewer,p_org,p_role);
END;
REVOKE ALL ON FUNCTION public.conversation_inbox_revision(uuid,uuid,uuid,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.conversation_inbox_revision(uuid,uuid,uuid,text) TO authenticated;
