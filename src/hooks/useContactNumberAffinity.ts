import { useId, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { previewContactNumbers, type ContactNumberAffinity, type ContactNumberType, type SenderChoice } from "@/lib/number-affinity";
import { pendingSmsStore, smsScopeKey } from "@/lib/sms-send/pendingSmsStore";
import { toE164Plus } from "@/utils/phoneUtils";

const sessionGeneration = () => pendingSmsStore.generation;
const lifetime = 30_000;
function voiceOnly(data: ContactNumberAffinity): ContactNumberAffinity {
  return { ...data, sms_access: false, reply: null,
    sms: { id: null, number: null, readiness: "unavailable", provisional: true, state: "unassigned" } };
}

export function useContactNumberAffinity(contactId?: string, type?: ContactNumberType, campaign?: string, phone?: string, visitKey?: string) {
  const { user, profile, isImpersonating } = useAuth();
  const client = useQueryClient();
  const generation = useSyncExternalStore(pendingSmsStore.subscribe, sessionGeneration, sessionGeneration);
  const scope = user?.id && profile?.id === user.id && profile.organization_id && !isImpersonating && contactId && type
    ? smsScopeKey({ organizationId: profile.organization_id, actorId: user.id, viewerId: profile.id, contactId, contactType: type })
    : null;
  // Even an immediate visit back to A after B must acquire its own permission.
  const mount = useId();
  const target = JSON.stringify([scope, campaign, phone === undefined ? null : toE164Plus(phone), visitKey, generation]);
  const visit = useRef({ target, sequence: 0 });
  if (target !== visit.current.target) visit.current = { target, sequence: visit.current.sequence + 1 };
  const sequence = visit.current.sequence;
  const key = useMemo(() => ["contact-numbers", target, mount, sequence], [target, mount, sequence]);
  const epoch = useRef(0);
  const [, refreshAccess] = useReducer(value => value + 1, 0);
  const active = useRef<typeof key | null>(null);
  const [once, choose] = useState<{ key: typeof key; sender: SenderChoice; version: number } | null>(null);
  useLayoutEffect(() => {
    active.current = key;
    const unsubscribe = scope && pendingSmsStore.subscribeScope(scope, event => {
      if (event !== "access_lost" || key !== active.current) return;
      epoch.current++;
      choose(null);
      void client.cancelQueries({ queryKey: key, exact: true });
      if (client.getQueryState(key)?.status === "success")
        client.setQueryData<ContactNumberAffinity>(key, old => old && voiceOnly(old));
      refreshAccess();
    });
    return () => { if (unsubscribe) unsubscribe(); active.current = null; };
  }, [client, key, scope]);
  const query = useQuery({
    queryKey: key, enabled: !!scope, staleTime: lifetime, gcTime: 0, refetchInterval: 15_000, retry: false,
    queryFn: async ({ signal }) => {
      const start = epoch.current;
      const preview = await previewContactNumbers(contactId!, type!, campaign);
      if (signal.aborted || start !== epoch.current || generation !== sessionGeneration() || key !== active.current)
        throw new Error("Contact changed.");
      return preview.sms_access === true ? preview : voiceOnly(preview);
    },
  });
  const smsAccess = !!scope && query.isSuccess && !query.isStale && query.data.sms_access === true;
  const data = !scope || query.isError ? undefined : query.data && !smsAccess ? voiceOnly(query.data) : query.data;
  const denied = !!scope && !query.isPending && !smsAccess;
  useLayoutEffect(() => {
    if (scope && denied) pendingSmsStore.invalidateScope(scope);
  }, [scope, denied]);
  const captured = epoch.current;
  const isSmsCurrent = () => smsAccess && active.current === key && epoch.current === captured &&
    generation === sessionGeneration() && Date.now() - query.dataUpdatedAt < lifetime &&
    client.getQueryState(key)?.status === "success" && client.getQueryData(key) === query.data;
  const override = smsAccess && once?.key === key && once.version === data?.generation ? once.sender : null;
  const sender = smsAccess ? override ?? data?.sms : undefined;
  const guarded = data?.sms_mode === "enforced" || data?.sms_mode === "guard_only";
  return { ...query, data, contactId, type, readOnly: !!isImpersonating, override, sender, smsAccess, isSmsCurrent,
    visit: JSON.stringify(key), canText: smsAccess && (!guarded || (!!sender?.id && sender.readiness === "ready" &&
      (!!override || (data?.history !== "needs_review" && data?.sms.state !== "needs_review")))),
    chooseOneText: (choice: SenderChoice | null) => {
      if (isSmsCurrent() && data) choose(choice ? { key, sender: choice, version: data.generation } : null);
    },
    acceptPreview: async (next: ContactNumberAffinity) => {
      if (!isSmsCurrent() || !data || next.generation < data.generation) return;
      await client.cancelQueries({ queryKey: key, exact: true });
      if (isSmsCurrent()) client.setQueryData(key, next.sms_access === true ? next : voiceOnly(next));
    },
    revokeSms: () => { if (scope && active.current === key && generation === sessionGeneration()) pendingSmsStore.invalidateScope(scope); },
    refresh: () => client.refetchQueries({ queryKey: ["contact-numbers"] }),
  };
}
