import { useLayoutEffect, useReducer, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { resolveConversationScope } from "@/lib/conversationScope";
import { AGENT_ROLE, isOrganizationWideViewer, type EffectiveViewer } from "@/lib/effectiveViewer";
import { usersSupabaseApi } from "@/lib/supabase-users";
import { messagesSupabaseApi, type ScopedContact } from "@/lib/supabase-messages";

const RECHECK_MS = 2000;
type Selection = { key: string; contact: ScopedContact };
type Access = { identity: string; key: string | null; listKey: string | null; masked: boolean };

// A different contact may have moved while the agent was typing. Keep the
// mounted composer only after re-proving this exact person and destinations.
async function stillAuthorized(viewer: EffectiveViewer, contact: ScopedContact) {
  const ids = isOrganizationWideViewer(viewer) ? null : viewer.role === AGENT_ROLE
    ? [viewer.viewerId] : await usersSupabaseApi.getAgentScopeIds(viewer);
  const scope = resolveConversationScope(viewer, ids);
  const hit = await messagesSupabaseApi.resolveScopedContact(contact.contact_id, scope);
  return !!hit && hit.contact_id === contact.contact_id && hit.contact_type === contact.contact_type
    && hit.contact_phone === contact.contact_phone && hit.contact_email === contact.contact_email
    && hit.contact_name === contact.contact_name;
}

// A transferred row can disappear from the old owner's subscription. Read one
// opaque change marker while this page is visible, never the inbox on a timer.
// The marker is invalidation only. The actual contact and history reads use RLS.
export function useConversationAccess(actor: string | undefined, viewer: EffectiveViewer | null, selected: Selection | null) {
  const identity = actor && viewer && (actor !== viewer.viewerId) === viewer.isImpersonating
    ? JSON.stringify([actor, viewer.viewerId, viewer.organizationId, viewer.role]) : null;
  const [access, setAccess] = useState<Access | null>(null);
  const [attempt, retry] = useReducer((n: number) => n + 1, 0);
  const generation = useRef(0);
  const selection = useRef(selected);
  useLayoutEffect(() => { selection.current = selected; }, [selected]);

  useLayoutEffect(() => {
    setAccess(null);
    if (!identity || !actor || !viewer) return;
    const bound = identity;
    const effective = viewer;
    const args = { p_actor: actor, p_viewer: viewer.viewerId, p_org: viewer.organizationId, p_role: viewer.role };
    let pending: AbortController | null = null;
    let timer: number | undefined;
    let lastRevision: string | null = null;
    let refreshing = false;
    let nextRefresh = 0;

    function expire() {
      pending?.abort();
      pending = null;
      lastRevision = null;
      setAccess({ identity: bound, key: null, listKey: null, masked: false });
    }

    function mask() {
      setAccess(previous => previous && { ...previous, masked: true });
    }

    async function check() {
      if (pending) expire(); // A stalled request cannot keep stale rows on screen.
      const request = new AbortController();
      pending = request;
      try {
        const { data, error } = await supabase.rpc("conversation_access_revision", args)
          .abortSignal(request.signal);
        if (request.signal.aborted) return;
        if (error || !data || !/^[a-f0-9]{32}$/.test(data)) {
          expire();
          if (!error && data === "refresh" && !refreshing && Date.now() >= nextRefresh) {
            // Do not reuse old claims or run concurrent refresh loops.
            refreshing = true;
            nextRefresh = Date.now() + 10000;
            try { await supabase.auth.refreshSession(); } finally { refreshing = false; }
          }
          return;
        }
        if (lastRevision !== data) {
          const prior = lastRevision && selection.current;
          let retain: string | null = null;
          if (prior) {
            mask();
            if (await stillAuthorized(effective, prior.contact) && selection.current === prior) retain = prior.key;
            if (request.signal.aborted) return;
          }
          lastRevision = data;
          const listKey = bound + "/" + ++generation.current;
          setAccess({ identity: bound, key: retain ?? listKey, listKey, masked: false });
        } else {
          setAccess(previous => previous?.masked ? { ...previous, masked: false } : previous);
        }
        pending = null;
      } catch {
        if (!request.signal.aborted) expire();
      }
    }

    function resume() {
      clearInterval(timer);
      pending?.abort();
      pending = null;
      if (document.hidden) {
        // Preserve an unsent draft when merely switching tabs. Keep the entire
        // view masked on return until the revision is confirmed again.
        mask();
        return;
      }
      void check();
      timer = window.setInterval(check, RECHECK_MS);
    }

    window.addEventListener("offline", expire);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    resume();
    return () => {
      pending?.abort();
      clearInterval(timer);
      window.removeEventListener("offline", expire);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [identity, actor, viewer, attempt]);

  const current = identity && access?.identity === identity ? access : null;
  return {
    key: current?.key ?? null,
    listKey: current?.listKey ?? null,
    masked: current?.masked === true,
    error: current && !current.key ? "Couldn’t verify conversation access. Rechecking automatically." : null,
    retry,
  };
}
