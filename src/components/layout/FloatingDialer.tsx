import { toast } from "sonner";
import React, { useState, useEffect, useRef, useCallback, useLayoutEffect } from "react";
import {
  Phone, X, Mic, Pause, Voicemail,
  PhoneOff, Search, Delete, Loader2,
  Minus, ChevronUp,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTwilio, MakeCallOptions } from "@/contexts/TwilioContext";
import { ViewFullContactButton } from "@/components/dialer/ViewFullContactButton";
import { useAnsweredCallContact } from "@/hooks/useAnsweredCallContact";
import { isConvertedDisposition } from "@/lib/report-utils";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganization } from "@/hooks/useOrganization";
import { useFloatingDialerDispositions } from "@/hooks/useFloatingDialerDispositions";
import { useQuickCallNumberSelection, type QuickCallNumberAttempt } from "@/hooks/useQuickCallNumberSelection";
import { lookupQuickCallContacts, searchQuickCallContacts } from "@/lib/quick-call-contact-lookup";
import { normalizePhoneNumber } from "@/utils/phoneUtils";
import type { QuickCallDetail } from "@/lib/quick-call";
import { saveCall } from "@/lib/dialer-api";
import ConvertLeadModal from "@/components/contacts/ConvertLeadModal";
import RecordPolicyModal from "@/components/contacts/RecordPolicyModal";
import { clientsSupabaseApi } from "@/lib/supabase-clients";
import { hasClientPolicyEvidence } from "@/lib/policyIdentity";
import { rowToLead } from "@/lib/supabase-contacts";
import type { Lead } from "@/lib/types";
import { primeIncomingCallAudio } from "@/lib/incomingCallAlerts";
import { OUTBOUND_CALL_DIRECTIONS } from "@/lib/webrtcInboundCaller";
import {
  CALLER_ID_STICKY_MIN_DURATION_SEC,
  filterManualCallerIdOptions,
  filterAutomaticCallerIdPool,
} from "@/lib/caller-id-selection";
import { DateInput } from "@/components/shared/DateInput";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { InboundCallIdentity } from "@/components/layout/InboundCallIdentity";
import { DialerCallPhaseLabel } from "@/components/layout/DialerCallPhaseLabel";
import {
  useInboundCallerDisplayLines,
  usefulIncomingSdkDisplayName,
} from "@/hooks/useInboundCallerDisplayLines";
import {
  applyLinkedContactNames,
  buildRecentCallDisplay,
  collectLinkedContactRefs,
  quickCallContactFromRecent,
  type QuickCallContact as ContactResult,
  type RecentCallDisplayRow,
  type RecentCallsSourceRow,
} from "@/lib/dialerRecentCalls";

type RecentCall = RecentCallDisplayRow;

function timeAgo(dateStr: string): string {
  if (!dateStr) return "unknown";
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

function digitsOnly(s: string): string {
  return s.replace(/\D/g, "");
}

/** Allow digits, dial symbols, and leading + for manual / keypad dial strings. */
function dialStringFromRaw(raw: string): string {
  return raw.replace(/[^\d*#+]/g, "");
}

/** True when the field is only phone-friendly characters (digits, spacing, +, dial symbols). */
const PHONE_ENTRY_LIKE_RE = /^[+\d\s().*#-]*$/;

type CallIntent = {
  phone: string;
  contact: ContactResult | null;
  callerNumber: string;
  selection: QuickCallNumberAttempt | null;
  isCurrent: () => boolean;
};

const FloatingDialer: React.FC = () => {
  const { user, profile, realProfile, isImpersonating } = useAuth();
  const { organizationId } = useOrganization();
  const dispositionConfig = useFloatingDialerDispositions(organizationId, user?.id ?? null);
  const { dispositions, pipelineStages: pipelineStagesForConversion } = dispositionConfig;

  // --- Drag state ---
  const [position, setPosition] = useState({ x: window.innerWidth - 340 - 16, y: 64 });
  const [isDragging, setIsDragging] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const panelRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [activeTab, setActiveTab] = useState<"dial" | "recent">("dial");

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, input, select, [role="listbox"], [role="option"], [data-radix-popper-content-wrapper]')) return;
    setIsDragging(true);
    dragOffset.current = { x: e.clientX - position.x, y: e.clientY - position.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  }, [position]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging) return;
    const el = panelRef.current;
    const panelW = el?.offsetWidth ?? (minimized ? 240 : 320);
    const panelH = el?.offsetHeight ?? (minimized ? 48 : 560);
    const margin = 16;
    const newX = Math.max(0, Math.min(window.innerWidth - panelW - margin, e.clientX - dragOffset.current.x));
    const newY = Math.max(0, Math.min(window.innerHeight - panelH - margin, e.clientY - dragOffset.current.y));
    setPosition({ x: newX, y: newY });
  }, [isDragging, minimized]);

  const handlePointerUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const {
    status: twilioStatus,
    errorMessage: twilioErrorMessage,
    callState: twilioCallState,
    callDuration: twilioCallDuration,
    isMuted: twilioIsMuted,
    isOnHold: twilioIsOnHold,
    incomingCallerNumber,
    incomingCallerName,
    crmContactName,
    identifiedContact,
    inboundClaimedCallRowId,
    lastCallDirection,
    makeCall: twilioMakeCall,
    hangUp: twilioHangUp,
    answerIncomingCall: twilioAnswerIncoming,
    rejectIncomingCall: twilioRejectIncoming,
    toggleMute: twilioToggleMute,
    toggleHold: twilioToggleHold,
    initializeClient: twilioInitialize,
    isReady: twilioIsReady,
    availableNumbers,
    selectedCallerNumber,
    setSelectedCallerNumber,
    getSmartCallerId,
    incomingCallAlerts,
    enableIncomingCallAlerts,
  } = useTwilio();

  // --- Recent calls state ---
  const [recentCalls, setRecentCalls] = useState<RecentCall[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const [recentError, setRecentError] = useState(false);

  // --- Search state ---
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<ContactResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedContact, setSelectedContact] = useState<ContactResult | null>(null);
  const { selection: quickSelection, capture: captureQuickSelection, captureAttempt: captureQuickAttempt, clear: clearQuickSelection } = useQuickCallNumberSelection({
    actorId: user?.id ?? null,
    organizationId: realProfile?.organization_id ?? organizationId,
    isImpersonating: !!isImpersonating,
    contact: selectedContact,
    open,
  });
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputVersion = useRef(0);
  const exactRequest = useRef<Promise<ContactResult[]> | null>(null);
  const startingCall = useRef<number | null>(null);
  const manualSelection = useRef(false);
  const [starting, setStarting] = useState(false);
  const [retryLookup, setRetryLookup] = useState<(() => void) | null>(null);
  const [chooseToCall, setChooseToCall] = useState(false);
  const lookupAllowed = !!organizationId && !!user?.id && profile?.id === user.id && !isImpersonating;
  const contactScope = JSON.stringify([organizationId, user?.id, profile?.id, profile?.role, profile?.is_super_admin, isImpersonating]);
  const cancelLookup = useCallback(() => {
    inputVersion.current++;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
  }, []);
  const invalidateInput = useCallback(() => {
    cancelLookup();
    exactRequest.current = null;
    startingCall.current = null;
    setStarting(false);
    setSearchResults([]);
    setShowDropdown(false);
    setSearchLoading(false);
    setChooseToCall(false);
    setRetryLookup(null);
    setPendingCall(null);
  }, [cancelLookup]);

  // --- Open animation ---
  const [isVisible, setIsVisible] = useState(false);

  // --- Keypad press state ---
  const [pressedKey, setPressedKey] = useState<string | null>(null);

  const lastUsedCallerId = useRef<string>("");

  // --- Caller ID warning modal state ---
  const [pendingCall, setPendingCall] = useState<(CallIntent & { previousNumber: string }) | null>(null);

  // --- Keypad state ---
  const [dialedNumber, setDialedNumber] = useState("");

  // --- Call state ---
  const [onCall, setOnCall] = useState(false);
  const onCallRef = useRef(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [callContact, setCallContact] = useState<ContactResult | null>(null);
  const [currentCallId, setCurrentCallId] = useState<string | null>(null);
  const [callScope, setCallScope] = useState<string | null>(null);
  const callScopeMatches = !!callScope && callScope === dispositionConfig.scopeKey;
  const dispositionSavingRef = useRef(false);
  const callVisitRef = useRef(currentCallId);
  callVisitRef.current = currentCallId;
  const convertedCallRef = useRef<{ callId: string; clientId: string } | null>(null);
  const conversionCallRef = useRef<{ callId: string; version: object; dispositionId: string } | null>(null);
  const [conversionLead, setConversionLead] = useState<Lead | null>(null);
  const [policyClient, setPolicyClient] = useState<{ id: string; callId: string; version: object; dispositionId: string; primary: boolean } | null>(null);


  // --- Post-call disposition state ---
  const [showDisposition, setShowDisposition] = useState(false);
  const [dispSelection, setDispSelection] = useState<{ id: string; version: object } | null>(null);
  const selectedDispId = callScopeMatches && dispSelection?.version === dispositionConfig.version
    ? dispSelection.id : null;
  const [callNotes, setCallNotes] = useState('');
  const [callbackDate, setCallbackDate] = useState('');
  const [callbackTime, setCallbackTime] = useState('');

  // Derived selected disposition object
  const selectedDisp = dispositions.find((d) => d.id === selectedDispId) ?? null;
  useEffect(() => { setDispSelection(null); }, [dispositionConfig.version]);

  // Invalidate both late results and already-rendered choices across identity changes (including A → B → A).
  useLayoutEffect(() => {
    invalidateInput();
    setSelectedContact(null);
    setSearchTerm("");
    setDialedNumber("");
    return cancelLookup;
  }, [contactScope, invalidateInput, cancelLookup]);

  useLayoutEffect(() => { if (!open) invalidateInput(); }, [open, invalidateInput]);

  // Listen for toggle event from TopBar
  useEffect(() => {
    const handler = () => {
      setOpen((prev) => {
        const next = !prev;
        if (next) void primeIncomingCallAudio();
        return next;
      });
    };
    window.addEventListener("toggle-floating-dialer", handler);
    return () => window.removeEventListener("toggle-floating-dialer", handler);
  }, []);

  const oneCallNumberRef = useRef<{ id: string; contact: string; phone: string } | null>(null);
  // Listen for quick-call event from campaign leads or contact view
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<QuickCallDetail>).detail;
      if (detail?.phone && lookupAllowed) {
        if (detail.expectedCallerNumber !== undefined) {
          if (!captureQuickSelection(detail)) return;
        } else clearQuickSelection();
        invalidateInput();
        manualSelection.current = false;
        oneCallNumberRef.current = detail.expectedCallerNumber === undefined && detail.oneCallNumberId ? {id:detail.oneCallNumberId,contact:detail.contactId,phone:detail.phone}:null;
        const nameParts = (detail.name || "").split(" ");
        setSelectedContact({
          id: detail.contactId || "",
          first_name: nameParts[0] || "",
          last_name: nameParts.slice(1).join(" ") || "",
          phone: detail.phone,
          type: detail.type || "lead",
        });
        if (detail.expectedCallerNumber === undefined && detail.fromNumber) {
          setSelectedCallerNumber(detail.fromNumber);
        }
        setSearchTerm(detail.name || detail.phone);
        setDialedNumber(digitsOnly(detail.phone));
        setActiveTab("dial");
        void primeIncomingCallAudio();
        setOpen(true);
      }
    };
    window.addEventListener("quick-call", handler);
    return () => window.removeEventListener("quick-call", handler);
  }, [captureQuickSelection, clearQuickSelection, invalidateInput, lookupAllowed, setSelectedCallerNumber]);

  // Call timer
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (onCall) {
      timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    }
    return () => clearInterval(timer);
  }, [onCall]);

  // Keep onCallRef in sync so the open effect can read the current value without a dependency.
  useEffect(() => { onCallRef.current = onCall; }, [onCall]);

  // Fire call state change event for TopBar live-call indicator
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('dialer-call-state-change', { detail: { onCall } }));
  }, [onCall]);

  // Reset minimized when panel is closed
  useEffect(() => {
    if (!open) setMinimized(false);
  }, [open]);

  // Open: ensure the voice client is initialized (idempotent — will not disconnect an existing live client).
  // Close: the Device is PROVIDER-OWNED (Inbound Calling v2 §6.1, D1) — closing this panel never destroys
  // it, so an agent who is signed in and Available keeps ringing for inbound calls with the panel closed.
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => setIsVisible(true), 0);
      twilioInitialize();
      return () => clearTimeout(t);
    } else {
      setIsVisible(false);
      setMinimized(false);
    }
  }, [open, twilioInitialize]);

  // Fetch recent calls when Recent tab is selected.
  // R8: the calls row is authoritative — linked rows (contact_id) resolve their CRM name BY ID from
  // the table named by contact_type; unlinked rows render snapshot-name-else-ANI. The old
  // leads-only phone probe (and its type guessing) is gone.
  const fetchRecentCalls = useCallback(async () => {
    if (!user) return;
    setRecentLoading(true);
    setRecentError(false);
    try {
      let q = supabase
        .from("calls")
        .select("id, contact_id, contact_name, contact_phone, disposition_name, started_at, created_at, contact_type, direction, agent_id")
        .order("created_at", { ascending: false })
        .limit(15);

      // Own outbound/inbound (after claim) + org inbound still ringing / unclaimed (agent_id NULL)
      if (organizationId) {
        q = q.or(
          `agent_id.eq.${user.id},and(direction.eq.inbound,agent_id.is.null,organization_id.eq.${organizationId})`
        );
      } else {
        q = q.eq("agent_id", user.id);
      }

      const { data, error } = await q;

      if (error) throw error;

      const rows = (data || []).map((c) => buildRecentCallDisplay(c as RecentCallsSourceRow));

      const refs = collectLinkedContactRefs(rows);
      const namesById = new Map<string, { first_name: string | null; last_name: string | null }>();
      const collect = (
        crmRows: { id: string; first_name: string | null; last_name: string | null }[] | null,
      ) => {
        for (const r of crmRows || []) {
          namesById.set(r.id, { first_name: r.first_name, last_name: r.last_name });
        }
      };
      try {
        const [leadRes, clientRes, recruitRes] = await Promise.all([
          refs.leadIds.length
            ? supabase.from("leads").select("id, first_name, last_name").in("id", refs.leadIds)
            : Promise.resolve({ data: null, error: null }),
          refs.clientIds.length
            ? supabase.from("clients").select("id, first_name, last_name").in("id", refs.clientIds)
            : Promise.resolve({ data: null, error: null }),
          refs.recruitIds.length
            ? supabase.from("recruits").select("id, first_name, last_name").in("id", refs.recruitIds)
            : Promise.resolve({ data: null, error: null }),
        ]);
        collect(leadRes.data);
        collect(clientRes.data);
        collect(recruitRes.data);
      } catch (e) {
        console.warn("[FloatingDialer] recent CRM name lookup", e);
      }

      setRecentCalls(applyLinkedContactNames(rows, namesById));
    } catch (err) {
      console.error("Error fetching recent calls:", err);
      setRecentError(true);
      setRecentCalls([]);
    } finally {
      setRecentLoading(false);
    }
  }, [user, organizationId]);

  useEffect(() => {
    if (activeTab === "recent") {
      fetchRecentCalls();
    }
  }, [activeTab, fetchRecentCalls]);

  // Debounced suggestions and the Call button share an in-flight exact lookup.
  // Only share pending work. A later deliberate call rechecks current visibility.
  const exactContacts = (phone: string) => {
    if (exactRequest.current) return exactRequest.current;
    if (!organizationId || !lookupAllowed) throw new Error("Contact access is unavailable.");
    const request = lookupQuickCallContacts({ phone, organizationId }).finally(() => {
      if (exactRequest.current === request) exactRequest.current = null;
    });
    exactRequest.current = request;
    return request;
  };

  const searchContacts = async (term: string, phone: string) => {
    const version = inputVersion.current;
    if (!organizationId || !lookupAllowed || term.trim().length < 2) return;
    setSearchLoading(true);
    setRetryLookup(null);
    try {
      const rows = digitsOnly(phone).length >= 10
        ? await exactContacts(phone)
        : await searchQuickCallContacts({ term: term.trim(), organizationId });
      if (inputVersion.current !== version || startingCall.current !== null) return;
      setSearchResults(rows);
      setShowDropdown(rows.length > 0 || !phone);
    } catch {
      if (inputVersion.current === version && startingCall.current === null) setRetryLookup(() => () => void searchContacts(term, phone));
    } finally {
      if (inputVersion.current === version) setSearchLoading(false);
    }
  };

  const changeInput = (term: string, phone: string) => {
    invalidateInput();
    manualSelection.current = true;
    const sameContact = selectedContact && phone &&
      normalizePhoneNumber(selectedContact.phone) === normalizePhoneNumber(phone);
    if (!sameContact) {
      setSelectedContact(null);
      clearQuickSelection();
      oneCallNumberRef.current = null;
    }
    setSearchTerm(term);
    setDialedNumber(phone);
    if (!sameContact && lookupAllowed && term.trim().length >= 2) {
      searchTimerRef.current = setTimeout(() => void searchContacts(term, phone), 300);
    }
  };

  const handleSearchChange = (value: string) => {
    changeInput(value, PHONE_ENTRY_LIKE_RE.test(value) ? dialStringFromRaw(value) : "");
  };

  const handleManualDialChange = (value: string) => {
    const phone = dialStringFromRaw(value);
    changeInput(phone, phone);
  };

  const handleSelectContact = (contact: ContactResult) => {
    invalidateInput();
    manualSelection.current = true;
    clearQuickSelection();
    oneCallNumberRef.current = null;
    setSelectedContact(contact);
    setDialedNumber(dialStringFromRaw(contact.phone));
    setSearchTerm(`${contact.first_name} ${contact.last_name}`.trim());
  };

  const clearSearch = () => changeInput("", "");
  const handleKeyPress = (key: string) => handleManualDialChange((selectedContact ? "" : dialedNumber) + key);
  const handleBackspace = () => handleManualDialChange(dialedNumber.slice(0, -1));

  // --- Call logic ---
  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  const proceedWithCall = async (intent: CallIntent) => {
    const { phone, contact, callerNumber, selection, isCurrent } = intent;
    if (!twilioIsReady || showDisposition || dispositionSavingRef.current || !isCurrent()) return;
    const override = oneCallNumberRef.current;
    const opts: MakeCallOptions = {
      contactId: contact?.id || null,
      contactName: contact ? `${contact.first_name} ${contact.last_name}`.trim() : null,
      contactPhone: phone,
      contactType: contact?.type || null,
      applyOutboundRingTimeout: false,
      oneCallNumberId: selection ? selection.oneCallNumberId
        : override && override.contact === contact?.id && normalizePhoneNumber(override.phone) === normalizePhoneNumber(phone)
          ? override.id : undefined,
      expectedCallerNumber: selection?.expectedCallerNumber,
      isAttemptCurrent: isCurrent,
    };
    const callId = await twilioMakeCall(phone, callerNumber || undefined, opts);
    if (!callId) return;
    lastUsedCallerId.current = callerNumber;
    oneCallNumberRef.current = null;
    setCallContact(contact);
    onCallRef.current = true;
    setCallScope(dispositionConfig.scopeKey);
    setCurrentCallId(callId);
    setOnCall(true);
    setCallSeconds(0);
  };

  const initiateCall = async (phone: string, contact: ContactResult | null, version: number) => {
    const selection = captureQuickAttempt(phone, contact?.id);
    const isCurrent = () => inputVersion.current === version && (!selection || selection.isAttemptCurrent());
    if (quickSelection && (!selection || !selection.isAttemptCurrent())) {
      toast.error("The FROM number changed. Review it before calling.");
      return;
    }
    let callerNumber = selection?.expectedCallerNumber || selectedCallerNumber;
    // The selector handles the signed-in user's global preference and the resolved contact's
    // sticky caller together. A contact screen's deliberate one-call override stays bound.
    const resolveManualCaller = contact && manualSelection.current && !selection && !oneCallNumberRef.current;
    if (!callerNumber || resolveManualCaller) {
      callerNumber = await getSmartCallerId(phone, contact?.id, { contactType: contact?.type });
      if (!isCurrent()) return;
    }
    if (!callerNumber) {
      const autoPool = filterAutomaticCallerIdPool(availableNumbers || []);
      callerNumber = autoPool.find((n) => n.is_default)?.phone_number || autoPool[0]?.phone_number || "";
    }

    const intent = { phone, contact, callerNumber, selection, isCurrent };
    if (contact?.id && !selectedCallerNumber && !selection) {
      try {
        const { data } = await supabase
          .from("calls")
          .select("caller_id_used")
          .eq("organization_id", organizationId)
          .eq("contact_id", contact.id)
          .in("direction", [...OUTBOUND_CALL_DIRECTIONS])
          .gte("duration", CALLER_ID_STICKY_MIN_DURATION_SEC)
          .not("caller_id_used", "is", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!isCurrent()) return;
        const previousNumber = data?.caller_id_used;
        const previous = availableNumbers.find((n) => n.phone_number === previousNumber);
        if (previousNumber && previous?.spam_status === "Flagged" && previousNumber !== callerNumber) {
          setPendingCall({ ...intent, previousNumber });
          return;
        }
      } catch (err) {
        console.warn("[FloatingDialer] flagged-caller check failed", err);
      }
    }
    await proceedWithCall(intent);
  };

  const startCall = async (phone: string, explicit: ContactResult | null = null) => {
    if (startingCall.current !== null || onCallRef.current || pendingCall || !lookupAllowed || !twilioIsReady || showDisposition) return;
    const version = inputVersion.current;
    startingCall.current = version;
    setStarting(true);
    setRetryLookup(null);
    setShowDropdown(false);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    try {
      let contact = explicit?.id ? explicit : null;
      if (!contact || manualSelection.current) {
        let matches: ContactResult[];
        try {
          matches = await exactContacts(phone);
        } catch {
          if (inputVersion.current === version) setRetryLookup(() => () => void startCall(phone, explicit));
          return;
        }
        if (inputVersion.current !== version) return;
        if (contact) {
          contact = matches.find(row => row.id === contact.id && row.type === contact.type) ?? null;
          if (!contact) {
            invalidateInput();
            setSelectedContact(null);
            setSearchTerm(phone);
            toast.error("The selected contact changed. Check the number and choose again.");
            return;
          }
        } else if (matches.length > 1) {
          setSearchResults(matches);
          setChooseToCall(true);
          setShowDropdown(true);
          return;
        } else {
          contact = matches[0] ?? null;
        }
      }
      setChooseToCall(false);
      setShowDropdown(false);
      await initiateCall(phone, contact, version);
    } catch (err) {
      if (inputVersion.current === version) toast.error(err instanceof Error ? err.message : "The call could not start.");
    } finally {
      if (startingCall.current === version) {
        startingCall.current = null;
        setStarting(false);
      }
    }
  };

  const handleCallFromKeypad = () => {
    if (digitsOnly(dialedNumber).length < 10) return;
    const sameContact = selectedContact && normalizePhoneNumber(selectedContact.phone) === normalizePhoneNumber(dialedNumber);
    void startCall(dialedNumber, sameContact ? selectedContact : null);
  };

  const confirmCallerNumber = async () => {
    if (!pendingCall || startingCall.current !== null) return;
    const version = inputVersion.current;
    startingCall.current = version;
    setStarting(true);
    setPendingCall(null);
    try {
      await proceedWithCall(pendingCall);
    } catch (err) {
      if (pendingCall.isCurrent()) toast.error(err instanceof Error ? err.message : "The call could not start.");
    } finally {
      if (startingCall.current === version) {
        startingCall.current = null;
        setStarting(false);
      }
    }
  };

  const handleHangUp = useCallback(() => {
    twilioHangUp();
    setOnCall(false);
    setMinimized(false);
    setShowDisposition(true);
    setDispSelection(null);
  }, [twilioHangUp]);

  useEffect(() => {
    if (twilioCallState === "incoming") {
      // Premature onCall(true) (e.g. SDK "active" edge) hides Answer/Decline — reset for ring UI.
      setOnCall(false);
      setOpen(true);
      setActiveTab("dial");
    }
  }, [twilioCallState]);

  useEffect(() => {
    if (twilioCallState === "active" && !onCall) {
      setOnCall(true);
      setCallSeconds(0);
    }
  }, [twilioCallState, onCall]);

  useEffect(() => {
    if (twilioCallState === "ended" && onCall) {
      handleHangUp();
    }
    // Keep the call identity and wrap-up until persistence succeeds or the user skips.
  }, [twilioCallState, onCall, handleHangUp]);

  const resetAll = () => {
    setShowDisposition(false);
    setDispSelection(null);
    setCallNotes('');
    setCallbackDate('');
    setCallbackTime('');
    setSelectedContact(null);
    setSearchTerm("");
    setSearchResults([]);
    setShowDropdown(false);
    setDialedNumber("");
    setCallSeconds(0);
    setCurrentCallId(null);
    setCallContact(null);
    setCallScope(null);
    conversionCallRef.current = null;
    convertedCallRef.current = null;
    setConversionLead(null);
    setPolicyClient(null);
    setOpen(false);
  };

  const handleSaveDisposition = async (convertedClientId?: string) => {
    if (dispositionSavingRef.current) return;
    if (!callScopeMatches || !dispositionConfig.isCurrent()) {
      toast.error("Load dispositions for this call's agency before saving."); return;
    }
    const disp = dispositions.find((d) => d.id === selectedDispId);
    const callId = currentCallId;
    if (!disp || !user || !callId) {
      toast.error("A completed call and disposition are required."); return;
    }
    const isCurrentVisit = () => dispositionConfig.isCurrent() && callVisitRef.current === callId;
    if ((disp.require_notes || disp.min_note_chars > 0) && callNotes.trim().length < Math.max(disp.min_note_chars, 1)) {
      toast.error(`Notes must be at least ${Math.max(disp.min_note_chars, 1)} characters`); return;
    }
    if (disp.callback_scheduler && (!callbackDate || !callbackTime)) {
      toast.error("Please select a callback date and time"); return;
    }
    const converting = isConvertedDisposition(disp, pipelineStagesForConversion);
    if (convertedClientId) convertedCallRef.current = { callId, clientId: convertedClientId };
    const converted = convertedCallRef.current?.callId === callId ? convertedCallRef.current.clientId : undefined;
    const clientId = converted ?? (converting && callContact?.type === "client" ? callContact.id : undefined);
    dispositionSavingRef.current = true;
    try {
      if (converting && !converted && callContact?.type === "client") {
        const client = await clientsSupabaseApi.getById(callContact.id);
        if (!isCurrentVisit()) return;
        setPolicyClient({ id: callContact.id, callId, version: dispositionConfig.version, dispositionId: disp.id,
          primary: !client.primaryPolicyId && !hasClientPolicyEvidence(client) });
        return;
      }
      if (converting && !clientId) {
        if (callContact?.type !== "lead") throw new Error("Select a lead to convert before saving this disposition.");
        const { data, error } = await supabase.from("leads").select("*")
          .eq("id", callContact.id).eq("organization_id", organizationId).maybeSingle();
        if (error || !data) throw new Error("Unable to load the complete lead for conversion. Please retry.");
        if (!isCurrentVisit()) return;
        conversionCallRef.current = { callId, version: dispositionConfig.version, dispositionId: disp.id };
        setConversionLead(rowToLead(data));
        return;
      }
      const persisted = await saveCall({
        id: callId, master_lead_id: clientId ?? callContact?.id ?? "", agent_id: user.id,
        duration_seconds: twilioCallDuration || callSeconds, disposition: disp.name, disposition_id: disp.id,
        notes: callNotes.trim(), outcome: disp.name, caller_id_used: lastUsedCallerId.current || undefined,
        contact_type: clientId ? "client" : callContact?.type, converted_client_id: clientId,
        callback_due_at: disp.callback_scheduler ? new Date(`${callbackDate}T${callbackTime}`).toISOString() : null,
      }, organizationId);
      if (!isCurrentVisit()) return;
      // Both conversion and existing-client policy entry persist their own atomic sale.
      // A disposition alone is never a policy sale.
      if (isCurrentVisit()) resetAll();
    } catch (err) {
      if (isCurrentVisit()) toast.error(err instanceof Error ? err.message : "Disposition save failed. Please retry.");
    } finally {
      dispositionSavingRef.current = false;
    }
  };

  const handleSkip = () => {
    resetAll();
  };

  const inboundLines = useInboundCallerDisplayLines({ onCall });
  const pendingConversion = conversionCallRef.current;

  const inbound = lastCallDirection === "inbound";
  const answeredContact = useAnsweredCallContact(
    inbound && twilioCallState === "active" && lookupAllowed ? inboundClaimedCallRowId : null,
    organizationId ?? null, user?.id ?? null,
  );
  const displayedContact = inbound ? answeredContact : callScopeMatches ? callContact : null;
  const activeIdentity = answeredContact ? {
    name: [answeredContact.first_name, answeredContact.last_name].filter(Boolean).join(" "),
    type: answeredContact.type,
    number: inboundLines.displayPhone,
  } : identifiedContact;
  const callDisplayName =
    displayedContact
      ? `${displayedContact.first_name} ${displayedContact.last_name}`
      : crmContactName ||
        usefulIncomingSdkDisplayName(incomingCallerName, incomingCallerNumber) ||
        incomingCallerNumber ||
        dialedNumber;

  const keypadKeys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

  const statusDotColor =
    twilioStatus === 'ready' ? '#22c55e' :
    twilioStatus === 'connecting' ? '#eab308' :
    twilioStatus === 'error' ? '#ef4444' : '#94a3b8';
  const shouldPulse = twilioStatus === 'ready' || twilioStatus === 'connecting';

  /** Outbound calls are blocked until the voice client is registered (matches TwilioContext.makeCall gates). */
  const canPlaceCall = twilioIsReady && twilioStatus !== 'error' && lookupAllowed && !starting;

  return (
    <>
      {policyClient && <RecordPolicyModal key={`${organizationId}|${policyClient.callId}|${policyClient.id}`}
        open={callScopeMatches && dispositionConfig.status === "ready" && policyClient.version === dispositionConfig.version}
        clientId={policyClient.id} primary={policyClient.primary} onClose={() => setPolicyClient(null)}
        sourceCallId={policyClient.callId}
        onSaved={() => {
          if (!callScopeMatches || !dispositionConfig.isCurrent() || policyClient.callId !== callVisitRef.current
            || policyClient.version !== dispositionConfig.version || policyClient.dispositionId !== selectedDispId) return;
          setPolicyClient(null);
          void handleSaveDisposition(policyClient.id);
        }} />}
      <ConvertLeadModal
        open={!!conversionLead && callScopeMatches && dispositionConfig.status === "ready"
          && pendingConversion?.version === dispositionConfig.version}
        lead={callScopeMatches ? conversionLead : null}
        sourceCallId={pendingConversion?.callId ?? null}
        onClose={() => {
          if (conversionCallRef.current !== pendingConversion) return;
          conversionCallRef.current = null;
          setConversionLead(null);
        }}
        onSuccess={(clientId) => {
          if (!pendingConversion || conversionCallRef.current !== pendingConversion
            || !dispositionConfig.isCurrent() || !callScopeMatches
            || pendingConversion.version !== dispositionConfig.version
            || pendingConversion.dispositionId !== selectedDispId
            || pendingConversion.callId !== callVisitRef.current) return;
          setConversionLead(null);
          conversionCallRef.current = null;
          void handleSaveDisposition(clientId);
        }} />
      {pendingCall && (
        <div className="fixed inset-0 bg-black/50 z-[1001] flex items-center justify-center">
          <div className="bg-card border border-warning/50 rounded-xl p-6 max-w-sm w-full mx-4 space-y-4">
            <div className="flex items-start gap-3">
              <span className="text-warning text-xl">⚠️</span>
              <div>
                <h3 className="font-semibold text-foreground">Caller ID Changed</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  This contact was previously called from{' '}
                  <span className="font-mono text-foreground">{pendingCall.previousNumber}</span>,
                  but that number is now <span className="text-destructive font-medium">Flagged</span>.
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  Calling from <span className="font-mono text-foreground">{pendingCall.callerNumber}</span> instead.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setPendingCall(null)}
                className="flex-1 py-2 rounded-lg bg-accent text-foreground text-sm font-medium hover:bg-accent/80"
              >
                Cancel
              </button>
              <button
                disabled={!canPlaceCall}
                title={!canPlaceCall ? "Wait until the dialer shows Ready" : undefined}
                onClick={() => void confirmCallerNumber()}
                className="flex-1 py-2 rounded-lg bg-warning text-warning-foreground text-sm font-medium hover:bg-warning/90 disabled:opacity-50 disabled:pointer-events-none"
              >
                Call Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {open && (
        <div
          ref={panelRef}
          style={{
            opacity: isVisible ? 1 : 0,
            transform: isVisible ? 'translateY(0)' : 'translateY(8px)',
            transition: isDragging ? 'none' : 'opacity 150ms ease-out, transform 150ms ease-out',
            left: `${position.x}px`,
            top: `${position.y}px`,
            ...(!minimized
              ? {
                  maxHeight: "min(600px, calc(100vh - 5rem))",
                  height: "min(max-content, min(600px, calc(100vh - 5rem)))",
                }
              : {}),
          }}
          className={minimized
            ? "fixed w-[240px] bg-card border border-border rounded-xl shadow-2xl z-[1000] flex flex-col overflow-hidden"
            : "fixed w-[320px] max-w-[calc(100vw-2rem)] bg-card border border-border rounded-xl shadow-2xl z-[1000] flex flex-col overflow-hidden"
          }
        >
          <style>{`@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>

          {/* Minimized strip — compact bar shown when panel is minimized */}
          {minimized && (
            <div
              className="flex items-center justify-between px-3 py-2 select-none"
              style={{ cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none' }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            >
              <div className="flex min-w-0 items-center gap-2">
                {onCall && <div className="h-2 w-2 shrink-0 rounded-full bg-green-500 animate-pulse" />}
                <span className="truncate text-sm font-semibold text-foreground">
                  {onCall ? (displayedContact ? `${displayedContact.first_name} ${displayedContact.last_name}`
                    : inbound ? inboundLines.displayName : dialedNumber) : 'Dialer'}
                </span>
                {onCall && <span className="text-xs text-muted-foreground font-mono">{formatTime(callSeconds)}</span>}
              </div>
              <div className="flex items-center gap-1">
                <button
                  aria-label="Expand dialer"
                  onClick={() => setMinimized(false)}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setOpen(false)}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Panel Header — drag handle only here so body controls receive clicks reliably */}
          {!minimized && (
            <div
              className="flex items-center justify-between px-3 h-10 border-b border-border shrink-0 select-none"
              style={{ cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none' }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    backgroundColor: statusDotColor,
                    display: 'inline-block',
                    flexShrink: 0,
                    animation: shouldPulse ? 'pulse 2s infinite' : 'none',
                  }}
                />
                <h2 className="font-semibold text-foreground text-sm">Dialer</h2>
                {twilioStatus === 'connecting' && <span className="text-[10px] text-muted-foreground">Connecting…</span>}
                {twilioStatus === 'idle' && open && <span className="text-[10px] text-muted-foreground">Starting phone…</span>}
                {twilioStatus === 'ready' && <span className="text-[10px] text-muted-foreground">Ready</span>}
                {twilioStatus === 'error' && (
                  <div className="flex flex-col">
                    <span className="text-[10px] text-destructive leading-tight">{twilioErrorMessage || "Connection failed"}</span>
                    <button onClick={() => twilioInitialize()} className="text-[10px] text-primary underline underline-offset-2 w-fit">retry</button>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setMinimized(true)}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!minimized && (<>
          {/* Tab Bar */}
          <div className="px-3 pt-1 pb-0.5 shrink-0">
            <div className="flex bg-accent rounded-lg p-0.5">
              <button
                onClick={() => setActiveTab("dial")}
                className={`flex-1 py-1 text-xs rounded-md text-center transition-colors ${activeTab === "dial" ? "bg-background text-foreground shadow-sm font-medium" : "text-muted-foreground hover:text-foreground"}`}
              >Dial</button>
              <button
                onClick={() => setActiveTab("recent")}
                className={`flex-1 py-1 text-xs rounded-md text-center transition-colors ${activeTab === "recent" ? "bg-background text-foreground shadow-sm font-medium" : "text-muted-foreground hover:text-foreground"}`}
              >Recent</button>
            </div>
          </div>

          {twilioIsReady &&
            !incomingCallAlerts.optIn &&
            twilioCallState !== "incoming" && (
            <div className="mx-3 mt-1.5 shrink-0 rounded-lg border border-border bg-muted/50 px-2.5 py-2">
              <Button
                type="button"
                size="sm"
                className="w-full h-8 text-xs"
                onClick={() => void enableIncomingCallAlerts()}
              >
                Enable desktop alerts
              </Button>
            </div>
          )}

          {twilioIsReady &&
            incomingCallAlerts.optIn &&
            incomingCallAlerts.desktopEnabled &&
            incomingCallAlerts.desktopPermission === "denied" &&
            twilioCallState !== "incoming" && (
              <p className="mx-3 mt-1.5 shrink-0 text-[10px] text-amber-700 dark:text-amber-500/90 leading-snug">
                Browser notifications are off. Incoming calls still ring in this tab.
              </p>
            )}

          <div className="flex-1 overflow-y-auto min-h-0 bg-background/50">
            {activeTab === "recent" && (
              <div className="p-3 space-y-3">
                {recentLoading && (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                  </div>
                )}
                {!recentLoading && (recentError || recentCalls.length === 0) && (
                  <div className="flex flex-col items-center justify-center py-8 space-y-2">
                    <Phone className="w-8 h-8 text-muted-foreground" />
                    <p role={recentError ? "alert" : undefined} className="font-medium text-foreground">{recentError ? "Couldn't load recent calls." : "No recent calls"}</p>
                  </div>
                )}
                {!recentLoading && !recentError && recentCalls.length > 0 && (
                  <div className="space-y-1">
                    {recentCalls.map((call) => (
                      <button
                        key={call.id}
                        onClick={() => {
                          // R8: quick-call carries the row's TRUE contact identity (id + type);
                          // unlinked rows dial untyped instead of inventing "lead".
                          invalidateInput();
                          manualSelection.current = false;
                          clearQuickSelection();
                          oneCallNumberRef.current = null;
                          setSelectedContact(quickCallContactFromRecent(call));
                          setDialedNumber(dialStringFromRaw(call.phone));
                          setSearchTerm(call.display_name);
                          setActiveTab("dial");
                        }}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-accent text-left"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-sm text-foreground truncate">{call.display_name}</p>
                            {(call.matched_contact_type || call.contact_type) && (
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                                (call.matched_contact_type || call.contact_type) === 'recruit' ? 'bg-orange-500/10 text-orange-500 border border-orange-500/20' :
                                (call.matched_contact_type || call.contact_type) === 'client' ? 'bg-green-500/10 text-green-500 border border-green-500/20' :
                                'bg-blue-500/10 text-blue-500 border border-blue-500/20'
                              }`}>{call.matched_contact_type || call.contact_type}</span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{call.phone} • {timeAgo(call.created_at)}</p>
                        </div>
                        {call.disposition_name && (
                          <span className="ml-2 shrink-0 px-2.5 py-0.5 rounded-full text-xs font-medium text-white" style={{ backgroundColor: call.disposition_color ?? "#6b7280" }}>{call.disposition_name}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "dial" && (
              <div className="px-3 py-1.5 space-y-2">
                {twilioCallState === "dialing" && (
                  <div className="flex flex-col items-center gap-2 py-3 rounded-lg border border-border bg-muted/30">
                    <DialerCallPhaseLabel
                      callState={twilioCallState}
                      lastCallDirection={lastCallDirection}
                      onCall={false}
                    />
                    <p className="text-sm font-semibold text-foreground text-center px-2 truncate max-w-full">
                      {selectedContact
                        ? `${selectedContact.first_name} ${selectedContact.last_name}`.trim()
                        : dialedNumber || "Connecting…"}
                    </p>
                  </div>
                )}
                {twilioCallState === "incoming" && (
                  <div className="flex flex-col items-center space-y-4 py-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Incoming call</p>
                    <InboundCallIdentity
                      identifiedContact={identifiedContact}
                      fallbackName={inboundLines.displayName}
                      fallbackNumber={inboundLines.displayPhone}
                      nameClassName="text-xl"
                    />
                    <div className="flex w-full gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          void twilioAnswerIncoming();
                        }}
                        className="flex-1 py-3 rounded-lg bg-green-600 hover:bg-green-700 text-white font-semibold text-sm"
                      >
                        Answer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          twilioRejectIncoming();
                        }}
                        className="flex-1 py-3 rounded-lg bg-destructive hover:bg-destructive/90 text-destructive-foreground font-semibold text-sm"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                )}

                {onCall && (
                  <div className="flex flex-col items-center space-y-4">
                    <DialerCallPhaseLabel
                      callState={twilioCallState}
                      lastCallDirection={lastCallDirection}
                      onCall={onCall}
                    />
                    <InboundCallIdentity
                      identifiedContact={activeIdentity}
                      fallbackName={
                        lastCallDirection === "inbound"
                          ? inboundLines.displayName
                          : callDisplayName
                      }
                      fallbackNumber={
                        lastCallDirection === "inbound"
                          ? inboundLines.displayPhone
                          : incomingCallerNumber || dialedNumber
                      }
                      nameClassName="text-lg"
                    />
                    {lookupAllowed && displayedContact && (
                      <ViewFullContactButton contact={displayedContact} onOpen={() => setMinimized(true)} />
                    )}
                    {lastUsedCallerId.current && <p className="text-xs text-muted-foreground">Calling from: {lastUsedCallerId.current}</p>}
                    <p className="text-3xl font-mono text-foreground">{formatTime(twilioCallDuration || callSeconds)}</p>
                    <div className="flex items-center gap-6">
                      <div className="flex flex-col items-center gap-1">
                        <button type="button" onClick={twilioToggleMute} className={`w-12 h-12 rounded-full flex items-center justify-center ${twilioIsMuted ? "bg-destructive/20 text-destructive" : "bg-accent text-foreground"}`}>
                          {twilioIsMuted ? <X className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                        </button>
                        <span className="text-xs text-muted-foreground">{twilioIsMuted ? "Unmute" : "Mute"}</span>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <button
                          type="button"
                          onClick={twilioToggleHold}
                          className={`w-12 h-12 rounded-full flex items-center justify-center ${
                            twilioIsOnHold ? "bg-primary/20 text-primary" : "bg-accent text-foreground"
                          }`}
                        >
                          <Pause className="w-5 h-5" />
                        </button>
                        <span className="text-xs text-muted-foreground">{twilioIsOnHold ? "Resume" : "Hold"}</span>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <button className="w-12 h-12 rounded-full bg-accent text-foreground flex items-center justify-center"><Voicemail className="w-5 h-5" /></button>
                        <span className="text-xs text-muted-foreground">VM Drop</span>
                      </div>
                    </div>
                    <button onClick={handleHangUp} className="w-full py-3 rounded-lg bg-destructive text-destructive-foreground font-semibold flex items-center justify-center gap-2">
                      <PhoneOff className="w-5 h-5" /> Hang Up
                    </button>
                  </div>
                )}

                {!onCall && showDisposition && (
                  <div className="flex flex-col items-center space-y-3">
                    <p className="font-medium text-foreground text-center">Select Outcome</p>
                    {!callScopeMatches ? (
                      <p role="alert" className="text-sm text-muted-foreground text-center">
                        Your account or agency changed. Return to this call's account and agency to finish.
                      </p>
                    ) : <>
                    {dispositionConfig.status !== "ready" && (
                      <div className="w-full space-y-2 text-center" role={dispositionConfig.status === "error" ? "alert" : "status"}>
                        <p className="text-sm text-muted-foreground">
                          {dispositionConfig.status === "error" ? "Couldn't load dispositions. Please retry."
                            : dispositionConfig.status === "empty" ? "No dispositions are configured for this agency."
                            : dispositionConfig.status === "unresolved" ? "Waiting for your agency…"
                            : "Loading dispositions…"}
                        </p>
                        {(dispositionConfig.status === "error" || dispositionConfig.status === "empty") && (
                          <Button variant="outline" size="sm" onClick={dispositionConfig.retry}>Retry</Button>
                        )}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2 w-full">
                      {dispositions.map((d) => (
                        <button
                          key={d.id}
                          onClick={() => setDispSelection({ id: d.id, version: dispositionConfig.version })}
                          className={`px-3 py-2 rounded-full text-sm font-bold text-white ${selectedDispId === d.id ? "ring-2 ring-offset-2 ring-foreground" : ""}`}
                          style={{ backgroundColor: d.color, boxShadow: selectedDispId === d.id ? `0 0 10px ${d.color}88` : "none" }}
                        >{d.name}</button>
                      ))}
                    </div>

                    {selectedDisp?.require_notes && (
                      <div className="w-full space-y-1">
                        <label className="text-xs text-muted-foreground">Call Notes</label>
                        <textarea
                          value={callNotes}
                          onChange={e => setCallNotes(e.target.value)}
                          placeholder="Add notes..."
                          className="w-full px-3 py-2 rounded-lg bg-accent text-sm resize-none"
                          rows={3}
                        />
                      </div>
                    )}

                    {selectedDisp?.callback_scheduler && (
                      <div className="w-full space-y-2">
                        <label className="text-xs text-muted-foreground">Schedule Callback</label>
                        <div className="flex gap-2">
                          <DateInput value={callbackDate} onChange={setCallbackDate} className="flex-1" />
                          <input type="time" value={callbackTime} onChange={e => setCallbackTime(e.target.value)} className="flex-1 h-9 px-3 py-2 rounded-lg bg-accent text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none" />
                        </div>
                      </div>
                    )}

                    <button
                      onClick={() => void handleSaveDisposition()}
                      disabled={dispositionConfig.status !== "ready" || !selectedDispId || (selectedDisp?.require_notes && !callNotes.trim())}
                      className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-50"
                    >Save & Close</button>
                    </>}
                    <button onClick={handleSkip} className="text-sm text-muted-foreground hover:text-foreground">Skip</button>
                  </div>
                )}

                {!onCall && !showDisposition && twilioCallState !== "incoming" && (
                  <div className="space-y-2">
                    {!twilioIsReady && twilioStatus !== 'error' && (
                      <p className="text-[11px] text-muted-foreground rounded-md border border-border bg-muted/40 px-2.5 py-1.5 leading-snug">
                        Wait for <span className="font-medium text-foreground">Ready</span> in the header before placing a call.
                      </p>
                    )}
                    <div className="p-2 bg-accent/40 rounded-lg border border-border transition-colors hover:border-primary/50">
                      <div className="flex flex-col flex-1">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-tight mb-0.5">Calling From</span>
                        <select 
                          aria-label="Calling from"
                          value={quickSelection?.expectedCallerNumber ?? selectedCallerNumber}
                          disabled={!!quickSelection}
                          onChange={(e) => {
                            if (quickSelection) return;
                            invalidateInput();
                            setSelectedCallerNumber(e.target.value);
                          }}
                          className="bg-transparent border-none text-xs font-bold focus:ring-0 p-0 h-auto cursor-pointer w-full text-foreground leading-tight"
                        >
                          {quickSelection ? <option value={quickSelection.expectedCallerNumber}>{quickSelection.expectedCallerNumber}</option> : <><option value="">AI Local Presence</option>
                          {filterManualCallerIdOptions(availableNumbers || [], user?.id).map(n => (
                            <option key={n.phone_number} value={n.phone_number}>
                              {n.friendly_name ? `${n.friendly_name} - ` : ''}{n.phone_number}
                            </option>
                          ))}</>}
                        </select>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                      <input
                        type="text"
                        placeholder="Name or phone number…"
                        value={searchTerm}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        className="w-full h-9 pl-8 pr-7 rounded-lg bg-muted text-xs focus:outline-none focus:ring-2 focus:ring-primary/50"
                      />
                      {searchTerm && <button onClick={clearSearch} className="absolute right-2.5 top-1/2 -translate-y-1/2"><X className="w-3.5 h-3.5" /></button>}
                      
                      {lookupAllowed && showDropdown && (
                        <div className="absolute top-full mt-1 w-full bg-card border rounded-lg shadow-lg z-10 py-1 max-h-60 overflow-y-auto">
                          {chooseToCall && <p className="px-3 py-1 text-xs text-muted-foreground">Choose a contact to call</p>}
                          {searchLoading && <div className="flex justify-center py-3"><Loader2 className="w-4 h-4 animate-spin" /></div>}
                          {!searchLoading && searchResults.length === 0 && <p className="text-sm text-center py-3">No contacts</p>}
                          {!searchLoading && searchResults.map((c, index) => (
                            <div key={`${c.type}-${c.id}`} className="flex items-center gap-1 px-1.5">
                              <button
                                type="button"
                                autoFocus={chooseToCall && index === 0}
                                onClick={() => chooseToCall ? void startCall(dialedNumber, c) : handleSelectContact(c)}
                                className="min-w-0 flex-1 rounded-md p-1.5 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
                                <p className="truncate text-sm font-semibold">{c.first_name} {c.last_name}</p>
                                <p className="text-xs text-muted-foreground">{c.phone}</p>
                                {c.type && <Badge variant="neutral" className="capitalize">{c.type}</Badge>}
                              </button>
                              <ViewFullContactButton contact={c} disabled={starting} onOpen={() => setOpen(false)} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {lookupAllowed && retryLookup && (
                      <div role="alert" className="rounded-md border border-border p-2 text-xs text-badge-error-text">
                        Couldn’t verify contacts for this search.
                        <Button type="button" variant="outline" size="sm" className="ml-2"
                          onClick={retryLookup}>
                          Retry
                        </Button>
                      </div>
                    )}
                    {starting && <p role="status" className="text-xs text-muted-foreground">Preparing call…</p>}
                    {lookupAllowed && selectedContact && (
                      <div className="bg-accent/50 rounded-lg px-2 py-1.5 flex items-center justify-between gap-2 min-h-0">
                        <div className="min-w-0">
                          <p className="font-semibold text-xs leading-tight truncate">{selectedContact.first_name} {selectedContact.last_name}</p>
                          <p className="text-[11px] font-medium text-primary truncate">{selectedContact.phone}</p>
                          <ViewFullContactButton contact={selectedContact} disabled={starting} onOpen={() => setOpen(false)} />
                        </div>
                        <button
                          type="button"
                          disabled={!canPlaceCall}
                          title={!twilioIsReady ? "Wait until the dialer shows Ready" : undefined}
                          onClick={() => void startCall(selectedContact.phone, selectedContact)}
                          className="shrink-0 px-2.5 py-1.5 rounded-md bg-green-500 hover:bg-green-600 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 disabled:pointer-events-none"
                        >
                          <Phone className="w-3.5 h-3.5" /> Call
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2 py-0.5">
                      <div className="flex-1 h-px bg-border" />
                      <span className="text-[10px] text-muted-foreground italic whitespace-nowrap">or dial manually</span>
                      <div className="flex-1 h-px bg-border" />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          inputMode="tel"
                          autoComplete="tel"
                          placeholder="Phone number"
                          value={dialedNumber}
                          onChange={(e) => handleManualDialChange(e.target.value)}
                          className="flex-1 h-9 min-w-0 px-2.5 rounded-lg bg-muted font-mono text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                        />
                        <button type="button" onClick={handleBackspace} className="w-9 h-9 shrink-0 rounded-lg bg-muted flex items-center justify-center hover:bg-accent"><Delete className="w-4 h-4" /></button>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {keypadKeys.map(key => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => handleKeyPress(key)}
                            className="h-8 rounded-md bg-muted text-sm font-semibold hover:bg-accent active:scale-[0.98]"
                          >
                            {key}
                          </button>
                        ))}
                      </div>
                      {digitsOnly(dialedNumber).length >= 10 && (
                        <button
                          type="button"
                          disabled={!canPlaceCall}
                          title={!twilioIsReady ? "Wait until the dialer shows Ready" : undefined}
                          onClick={() => void handleCallFromKeypad()}
                          className="w-full py-2 rounded-md bg-green-500 hover:bg-green-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:pointer-events-none"
                        >
                          <Phone className="w-3.5 h-3.5" /> Call
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          </>)}
        </div>
      )}
    </>
  );
};

export default FloatingDialer;
