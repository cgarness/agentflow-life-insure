import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { ContactCallerRoutingContext, type ContactCallerCampaign, type ContactCallerRouting } from "@/contexts/ContactCallerRoutingContext";
import { z } from "zod";
import { useAuth } from "@/contexts/AuthContext";
import { toE164Plus } from "@/utils/phoneUtils";
import { changeContactNumber, contactNumberOptions, type ContactNumberAffinity, type ContactNumberOption, type SenderChoice } from "@/lib/number-affinity";
import { contactAssignment, contactFromReadiness, contactNumberRevision, hasUnassignedContactNumbers, initialContactFrom, LOCAL_PRESENCE_OPTION, stickyFromEnabled } from "@/lib/contact-from-number";
import type { QuickCallDetail } from "@/lib/quick-call";
import type { useContactNumberAffinity } from "./useContactNumberAffinity";

type CallSelection = Pick<QuickCallDetail, "fromNumber" | "oneCallNumberId" | "expectedCallerNumber" | "isSelectionCurrent">;
type Model = ReturnType<typeof useContactNumberAffinity>;
type Props = { model: Model; phone?: string; canAssign: boolean; legacyNumber: string;
  campaign?: ContactCallerCampaign | null; visitKey?: string };
type Choice = { visit: string; generation: number; sender: ContactNumberOption; revision: string };
const noOptions: ContactNumberOption[] = [];
const confirmationSchema = z.object({ number: z.string().uuid(), assign: z.boolean() });

function useLocalContactCaller(scope: string, phone: string | undefined, options: ContactNumberOption[],
  enabled: boolean, routing: ContactCallerRouting | null, campaign?: ContactCallerCampaign) {
  // Options are polled. Hold the same candidate array across equivalent inventories so an
  // in-flight quick call survives a background refresh. Include IDs to catch replaced numbers.
  const inventory = useMemo(() => {
    const ready = options.flatMap(row => row.id && row.number && row.voice_readiness === "ready"
      ? [{ id: row.id, number: row.number }] : []);
    ready.sort((a, b) => a.id.localeCompare(b.id));
    return { key: JSON.stringify(ready), numbers: ready.map(row => row.number) };
  }, [options]);
  const pool = useRef(inventory);
  if (pool.current.key !== inventory.key) pool.current = inventory;
  const candidates = pool.current.numbers;
  const [result, setResult] = useState<{ scope: string; routing: typeof routing; candidates: string[]; number: string } | null>(null);
  useEffect(() => {
    if (!enabled || !routing || !phone || !candidates.length) return;
    let current = true;
    const finish = (number: string) => { if (current) setResult({ scope, routing, candidates, number }); };
    const resolution = campaign ? routing.resolveContactLocalCaller(phone, candidates, campaign)
      : routing.resolveContactLocalCaller(phone, candidates);
    resolution.then(finish, () => finish(""));
    return () => { current = false; };
  }, [scope, routing, candidates, enabled, phone, campaign]);
  const resolved = enabled && result?.scope === scope && result.routing === routing && result.candidates === candidates;
  const local = resolved ? options.find(row => row.number === result.number && row.voice_readiness === "ready") : null;
  return { local, checking: enabled && !!routing && candidates.length > 0 && !resolved };
}

export function useContactFromNumber({ model, phone, canAssign, legacyNumber, campaign, visitKey }: Props) {
  const { user, profile, isImpersonating } = useAuth();
  const groupId = campaign?.groupId;
  const localPresenceEnabled = campaign?.localPresenceEnabled;
  const activeCampaign = useMemo(() => groupId !== undefined && localPresenceEnabled !== undefined
    ? { groupId, localPresenceEnabled } : undefined, [groupId, localPresenceEnabled]);
  const campaignChecking = campaign === null;
  const routing = useContext(ContactCallerRoutingContext);
  const smsAccess = model.smsAccess === true && model.data?.sms_access === true && !model.isError && !model.isPending && !isImpersonating && !model.readOnly;
  const scope = JSON.stringify([model.visit, smsAccess, profile?.organization_id, user?.id, profile?.id,
    model.contactId, model.type, toE164Plus(phone ?? ""), !!isImpersonating, visitKey, activeCampaign, campaignChecking]);
  const visitRef = useRef({ scope, sequence: 0 });
  if (visitRef.current.scope !== scope) visitRef.current = { scope, sequence: visitRef.current.sequence + 1 };
  const visit = `${scope}:${visitRef.current.sequence}`;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [loaded, setLoaded] = useState<{ visit: string; rows: ContactNumberOption[]; error?: string } | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [requested, setRequested] = useState<Choice | null>(null);
  const [saved, setSaved] = useState<{ visit: string; data: ContactNumberAffinity } | null>(null);
  const [failure, setFailure] = useState<{ visit: string; message: string } | null>(null);
  const [busyVisit, setBusyVisit] = useState<string | null>(null);
  const submitting = useRef<string | null>(null);
  const [retry, setRetry] = useState(0);
  const preview = smsAccess && saved?.visit === visit && saved.data.generation > (model.data?.generation ?? -1) ? saved.data : model.data;
  const unassigned = hasUnassignedContactNumbers(preview);
  const enabled = unassigned || stickyFromEnabled(preview);
  const readOnly = !!isImpersonating || model.readOnly;
  const rows = loaded?.visit === visit ? loaded.rows : noOptions;
  // contact_number_options is contact-scoped. Only expose manual choices that the
  // current campaign and operator can use. Saved per-channel senders remain visible.
  const options = useMemo(() => activeCampaign ? rows.filter(row => row.id && row.number &&
    routing?.getContactCallerRole(row.id, row.number, activeCampaign)) : rows,
    [rows, routing, activeCampaign]);
  const latestSender = (candidate: ContactNumberOption) => {
    const fresh = options.find(row => row.id === candidate.id && row.number === candidate.number);
    return { ...candidate, readiness: fresh?.readiness ?? "unavailable",
      voice_readiness: fresh?.voice_readiness ?? "unavailable" };
  };
  const initial = initialContactFrom(preview, options);
  const revision = contactNumberRevision(preview);
  const temporary = choice?.visit === visit && choice.revision === revision;
  const automatic = unassigned && !temporary;
  const split = activeCampaign && contactAssignment(preview).split && preview?.history !== "needs_review";
  const savedSplit = !!split && !temporary;
  // SMS recovery requires a saved sender. It does not disable an independently
  // verified first voice call from a campaign-eligible agency line.
  const voiceOnlyDefault = !!activeCampaign && preview?.voice_mode === "enforced" &&
    preview.sms_mode === "guard_only" && preview.history !== "needs_review" &&
    preview.voice.state === "unassigned" && preview.sms.state === "unassigned" &&
    !!preview.voice.id && !!preview.voice.number && preview.voice.readiness === "ready";
  const voiceOnlyAutomatic = voiceOnlyDefault && !temporary;
  const smsSender = savedSplit ? preview!.sms : null;
  const sender = temporary ? latestSender(choice.sender) : initial;
  const { local, checking } = useLocalContactCaller(visit + revision, phone, options,
    (automatic || voiceOnlyAutomatic) && !campaignChecking && !readOnly && !model.isPending && !model.isError, routing, activeCampaign);
  const callSender = savedSplit ? preview!.voice : automatic || voiceOnlyAutomatic ? local : sender;
  // A single guarded channel must not make its peer inherit the same sender or a
  // history-review block. Ordinary dialer voice and SMS each retain their own path.
  const ordinary = !!activeCampaign && !!preview && !unassigned && !temporary;
  const ordinaryCall = ordinary && (preview.voice_mode === "off" || preview.voice_mode === "shadow");
  const ordinaryText = smsAccess && ordinary && (preview.sms_mode === "off" || preview.sms_mode === "shadow");
  const manualFirstUse = unassigned && temporary;
  const role = manualFirstUse && sender?.id && sender.number
    ? routing?.getContactCallerRole(sender.id, sender.number, activeCampaign) : null;
  const pending = requested?.visit === visit && requested.revision === revision
    ? { ...requested, sender: latestSender(requested.sender) } : null;
  const pendingAgency = !!pending?.sender.id && !!pending.sender.number &&
    routing?.getContactCallerRole(pending.sender.id, pending.sender.number, activeCampaign) === "agency";
  const canAssignPending = smsAccess && canAssign && !readOnly && pendingAgency;
  const assignableId = canAssignPending ? pending.sender.id : null;
  const busy = busyVisit === visit;
  const identity = JSON.stringify([visit, revision, callSender?.id, callSender?.number, !!temporary, role]);
  const current = useRef({ visit, identity, revision, assignableId, pending: !!pending, blocked: false });
  const actionBlocked = campaignChecking || readOnly || !!model.isPending || !!model.isError || !preview || busy;
  const disabled = actionBlocked || (enabled && (loaded?.visit !== visit || !!loaded.error));
  const readiness = contactFromReadiness(preview, sender, !!temporary);
  if (savedSplit) {
    readiness.call = preview!.voice.id && preview!.voice.number ? preview!.voice.readiness : "unavailable";
    readiness.sms = smsSender?.id && smsSender.number ? smsSender.readiness : "unavailable";
  } else if (automatic || voiceOnlyAutomatic) {
    readiness.call = local?.voice_readiness ?? (checking ? "checking" : "unavailable");
    readiness.sms = !voiceOnlyAutomatic && preview?.sms.id && preview.sms.number ? preview.sms.readiness : "unavailable";
  } else if (manualFirstUse && !role) {
    readiness.call = "unavailable";
    readiness.sms = "unavailable";
  } else if (manualFirstUse && role === "personal" && preview?.sms_mode !== "enforced") {
    readiness.sms = "unavailable";
  }
  if (activeCampaign && !sender && !temporary && preview?.history === "needs_review") {
    readiness.call = "needs_review";
    readiness.sms = "needs_review";
  }
  if (ordinaryCall) readiness.call = "ready";
  if (ordinaryText) readiness.sms = model.canText ? "ready" : "unavailable";
  const nextText = smsAccess && activeCampaign ? model.override : null;
  if (nextText) {
    const fresh = [...rows, preview?.reply].find(row => row?.id === nextText.id && row?.number === nextText.number);
    readiness.sms = fresh?.id && fresh.number ? fresh.readiness : "unavailable";
  }
  if (!smsAccess) readiness.sms = "unavailable";
  current.current = { visit, identity, revision, assignableId, pending: !!pending,
    blocked: (ordinaryCall ? actionBlocked : disabled) || (enabled && readiness.call !== "ready") };

  useEffect(() => {
    if (!enabled || campaignChecking || readOnly || !model.contactId || !model.type) return;
    let cancelled = false;
    contactNumberOptions(model.contactId, model.type).then(rows => {
      if (!cancelled) setLoaded({ visit, rows });
    }).catch(() => {
      if (!cancelled) setLoaded({ visit, rows: [], error: "Available numbers could not be loaded." });
    });
    return () => { cancelled = true; };
  }, [visit, enabled, campaignChecking, readOnly, model.contactId, model.type, preview?.generation, model.dataUpdatedAt, retry]);

  const select = (id: string) => {
    if (disabled || busy || !preview) return;
    if ((unassigned && id === LOCAL_PRESENCE_OPTION) || ((split || voiceOnlyDefault) && id === "")) {
      setChoice(null);
      setRequested(null);
      setFailure(null);
      return;
    }
    const next = options.find(row => row.id === id);
    if (!next?.id || (!automatic && next.id === sender?.id)) return;
    setFailure(null);
    if (unassigned) {
      setChoice({ visit, revision, generation: preview.generation, sender: next });
      return;
    }
    if (next.id === initial?.id) { setChoice(null); setRequested(null); return; }
    setRequested({ visit, generation: preview.generation, sender: next, revision });
  };
  const cancel = () => { if (!busy) { setRequested(null); setFailure(null); } };
  const confirm = async (assign: boolean) => {
    if (!pending || submitting.current === visit || disabled || !model.contactId || !model.type) return;
    const input = confirmationSchema.safeParse({ number: pending.sender.id, assign });
    if (!input.success) { setFailure({ visit, message: "Choose an available number." }); return; }
    const owner = visit;
    const stillHere = () => mounted.current && current.current.visit === owner;
    if (current.current.revision !== pending.revision) return;
    if (assign && (!smsAccess || !model.isSmsCurrent())) return;
    if (assign && current.current.assignableId !== pending.sender.id) {
      setFailure({ visit, message: canAssign ? "This number can only be used for this visit." : "You do not have permission to change this assignment." });
      return;
    }
    if (assign && (pending.sender.readiness !== "ready" || pending.sender.voice_readiness !== "ready")) {
      setFailure({ visit, message: "This number must be ready for calls and texts before it can be assigned." }); return;
    }
    submitting.current = owner; setBusyVisit(owner); setFailure(null);
    try {
      if (assign) {
        const updated = await changeContactNumber(model.contactId, model.type, "both", input.data.number,
          pending.generation, "Agent confirmed reassignment from the contact FROM selector.");
        if (!stillHere()) return;
        if (updated.sms_access !== true) { model.revokeSms(); return; }
        if (updated.voice.id !== input.data.number || updated.sms.id !== input.data.number ||
            updated.voice.state !== "established" || updated.sms.state !== "established") {
          throw new Error("The assignment could not be verified. Refresh the contact before continuing.");
        }
        // The reassignment RPC returns an organization-wide preview. A campaign
        // must re-read its own group readiness before it can use the saved line.
        if (activeCampaign) {
          const refreshed = await model.refetch();
          if (!stillHere()) return;
          if (refreshed.isError || refreshed.data?.sms_access !== true || refreshed.data?.voice.id !== input.data.number ||
              refreshed.data?.sms.id !== input.data.number || refreshed.data.generation < updated.generation) {
            throw new Error("Refresh the contact to verify the saved number.");
          }
        } else {
          setSaved({ visit: owner, data: updated });
          await model.acceptPreview(updated);
        }
        if (stillHere()) {
          setChoice(null); setRequested(null); void model.refresh();
        }
      } else {
        setChoice({ visit: owner, revision: pending.revision, generation: pending.generation, sender: pending.sender });
        setRequested(null);
      }
    } catch (error) {
      if (stillHere()) setFailure({ visit: owner, message: error instanceof Error ? error.message : "Number change failed." });
    } finally {
      if (submitting.current === owner) submitting.current = null;
      if (stillHere()) setBusyVisit(null);
    }
  };
  const ready = !disabled && !pending;
  const canCall = !pending && (ordinaryCall ? !actionBlocked : !disabled && (!enabled || readiness.call === "ready"));
  const canText = smsAccess && !pending && (ordinaryText && !nextText ? !actionBlocked && model.canText :
    !disabled && (enabled || nextText ? readiness.sms === "ready" : model.canText));
  const overrides = useRef({ visit, identity, options, ready });
  overrides.current = { visit, identity, options, ready };
  const captureCampaignOneCall = (selected: SenderChoice) => {
    if (!activeCampaign || !selected.id || !selected.number) return null;
    const { id, number } = selected;
    const isSelectionCurrent = () => {
      const current = overrides.current;
      return mounted.current && current.ready && current.visit === visit && current.identity === identity &&
        current.options.some(row => row.id === id && row.number === number && row.voice_readiness === "ready");
    };
    return isSelectionCurrent() ? { fromNumber: number, expectedCallerNumber: number,
      oneCallNumberId: id, isSelectionCurrent } : null;
  };
  const captureCallSelection = (): CallSelection | null => {
    if (!canCall) return null;
    const owner = identity;
    if (ordinaryCall) return { isSelectionCurrent: () => mounted.current && current.current.identity === owner &&
      !current.current.blocked && !current.current.pending };
    if (!enabled) return legacyNumber ? { fromNumber: legacyNumber } : {};
    if (!callSender?.id || !callSender.number) return null;
    return { fromNumber: callSender.number, expectedCallerNumber: callSender.number,
      ...(temporary && (!unassigned || role === "personal") ? { oneCallNumberId: callSender.id } : {}),
      isSelectionCurrent: () => mounted.current && current.current.identity === owner &&
        !current.current.blocked && !current.current.pending };
  };
  const firstUse = manualFirstUse && role === "agency" && preview?.sms_mode === "enforced" && sender?.id
    ? { senderId: sender.id, generation: preview.generation } : null;
  const oneTextOverride = temporary && (!manualFirstUse || (preview?.sms_mode === "enforced" && role === "personal"));
  return { enabled, preview, smsAccess, sender, unassigned, automatic, automaticLabel: activeCampaign?.localPresenceEnabled === false ? "Campaign rotation" : "AI Local Presence",
    campaignFallback: campaign !== undefined && (campaignChecking || !enabled || model.isError || model.isPending),
    fallbackLabel: model.isError ? "Numbers unavailable" : disabled ? "Checking numbers…" : "Existing caller selection",
    ordinaryCall, ordinaryText, voiceOnlyAutomatic, voiceOnlyDefault,
    nextText, clearReplyOnce: () => { if (model.override) model.chooseOneText(null); },
    hasSplitAssignment: !!split, temporary: !!temporary, options, initial, pending, busy, disabled,
    canAssign: canAssignPending, canCall, canText, readiness, select, cancel, confirm, captureCallSelection, captureCampaignOneCall,
    error: failure?.visit === visit ? failure.message : campaign !== undefined && model.isError
      ? "Contact numbers could not be verified." : loaded?.visit === visit ? loaded.error : undefined,
    retry: () => { setRetry(value => value + 1); void model.refetch(); },
    smsSelection: !smsAccess ? { senderPreference: null, expectedSenderId: null, overrideSenderId: null } : nextText ? { senderPreference: nextText.number, expectedSenderId: nextText.id, overrideSenderId: nextText.id } :
      enabled && !ordinaryText ? { senderPreference: (smsSender ?? sender)?.number ?? null, expectedSenderId: (smsSender ?? sender)?.id ?? null,
      overrideSenderId: oneTextOverride ? sender?.id ?? null : null, ...(firstUse ? { firstUse } : {}) } : {
      senderPreference: model.sender?.number ?? (legacyNumber ? toE164Plus(legacyNumber) : null),
      expectedSenderId: model.sender?.id ?? null, overrideSenderId: model.override?.id ?? null },
  };
}
