import { authorizeContactCall, numberError, previewContactNumbers, type ContactNumberType } from "@/lib/number-affinity";
import { checkDNC } from "@/utils/dncCheck";
import { toE164Plus } from "@/utils/phoneUtils";
import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Device } from "@twilio/voice-sdk";
import {
  initTwilioDevice,
  destroyTwilioDevice,
  twilioMakeCall,
  twilioHangUp,
  twilioHangUpAll,
  twilioAnswerCall,
  getTwilioDevice,
  getCallSid,
  getCallDirection,
  getCallStatus,
  clearIncomingCallHandlers,
  subscribeToIncomingCalls,
  type TwilioCall,
} from "@/lib/twilio-voice";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { ContactCallerRoutingContext, type ContactCallerRouting } from "@/contexts/ContactCallerRoutingContext";
import { toast } from "sonner";
import { isVoiceSdkInboundDirection } from "@/lib/voiceSdkNotificationBranch";
import { normalizePhoneNumber } from "@/utils/phoneUtils";
import {
  OUTBOUND_CALL_DIRECTIONS,
  buildOrgDidLast10Set,
  isCallsRowInboundDirection,
  isInboundNameSameAsPhoneNumber,
  last10Digits,
  resolveInboundCallerRawNumber,
  stripIfOrgOwnedPhoneLabel,
} from "@/lib/webrtcInboundCaller";
import {
  canBrowserFinalizeCallRow,
  canBrowserFinalizeOrphanRow,
  classifyInboundOwnership,
  classifyOrphanRecovery,
  classifyRealtimeInboundRow,
  extractAfCallRowId,
  normalizeInboundContactType,
  pickInboundDisplayPhone,
  shouldStartBrowserRecording,
  shouldSyncIdsToRow,
} from "@/lib/inboundCallOwnership";
import {
  loadIncomingCallAlertsPrefs,
  enableIncomingCallAlertsFromUserGesture,
  showIncomingDesktopNotification,
  closeIncomingDesktopNotification,
  isIncomingAudioPrimed,
  getDesktopNotificationPermission,
} from "@/lib/incomingCallAlerts";
import { getPhonePresence, installPhonePresenceWindowHooks } from "@/lib/phonePresenceClient";
import { applyRingtoneOutputs } from "@/lib/ringtoneOutputs";
import { DeviceLifecycle, LifecycleDeferredError } from "@/lib/deviceLifecycle";
import {
  startRecording as startBrowserCallRecording,
  stopRecordingAsync as stopBrowserCallRecordingAsync,
  uploadCallRecording,
} from "@/lib/browser-recording";
import { isCallRecordingEnabledDb } from "@/lib/call-recording-policy";
import { sanitizeContactName } from "@/lib/contact-name";
import { getStateByAreaCode } from "@/lib/caller-id-selection";
import {
  CALLER_ID_STICKY_MIN_DURATION_SEC,
  selectOutboundCallerId,
  filterAutomaticCallerIdPool,
  isManualCallerIdAllowed,
  findAllowedCallerId,
  type CallerIdPhoneRow,
} from "@/lib/caller-id-selection";

/** Mic capture for WebRTC: AEC/NS/AGC + 48 kHz mono where the browser supports it. */
const VOICE_MIC_CAPTURE: MediaStreamConstraints = {
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    sampleRate: 48000,
    channelCount: 1,
  },
};

const toE164 = toE164Plus;

function extractIncomingCallerDisplay(
  call: any,
  rawNotification?: unknown,
  excludeOrgLast10?: Set<string>,
): { number: string; name: string } {
  const opts = call?.options ?? {};
  const resolved = resolveInboundCallerRawNumber(call, rawNotification, excludeOrgLast10);
  const fallbackRaw = opts.remoteCallerNumber ?? call?.remoteCallerNumber ?? "";
  const fallback = typeof fallbackRaw === "string" ? fallbackRaw.trim() : "";
  const isExcluded = (s: string) => {
    const d = s.replace(/\D/g, "");
    const l10 = d.length >= 10 ? d.slice(-10) : "";
    return l10.length === 10 && Boolean(excludeOrgLast10?.has(l10));
  };
  let num = resolved || fallback;
  if (num && isExcluded(num)) num = "";
  num = stripIfOrgOwnedPhoneLabel(String(num || "").trim(), excludeOrgLast10);

  const nameCandidates = [opts.remoteCallerName, call?.remoteCallerName, opts.callerName];
  let name = "";
  for (const c of nameCandidates) {
    if (typeof c !== "string") continue;
    const t = c.trim();
    if (!t || /^outbound call$/i.test(t)) continue;
    const stripped = stripIfOrgOwnedPhoneLabel(t, excludeOrgLast10);
    if (stripped) {
      name = stripped;
      break;
    }
  }

  return { number: String(num || "").trim(), name: String(name || "").trim() };
}

type VoiceClientStatus = "idle" | "connecting" | "ready" | "error";
export type CallState = "idle" | "dialing" | "incoming" | "active" | "ended";

/** CRM-backed identity for inbound calls (from `calls` row / webhook + Realtime). */
export type IdentifiedContact = { name: string; number: string; type?: string };

interface OrphanCall {
  id: string;
  twilio_call_sid: string | null;
  contact_id: string | null;
  caller_id_used: string | null;
  started_at: string | null;
  status: string;
  /** C8: inbound orphans are surfaced READ-ONLY — the browser never finalizes them. */
  direction: string | null;
}

/** Options for makeCall — pass contact/campaign metadata for single-point call record creation. */
export interface MakeCallOptions {
  oneCallNumberId?: string;
  /** Contact-local FROM shown before this action; a changed server binding must refuse. */
  expectedCallerNumber?: string;
  /** Original page action must still own its user/org/campaign/contact after every preflight await. */
  isAttemptCurrent?: () => boolean;
  contactId?: string | null;
  campaignId?: string | null;
  campaignLeadId?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  contactType?: string | null;
  /**
   * When false, skips the outbound ring-timeout watchdog for this call (manual / floating dialer).
   * Omitted or true: power-dialer behavior — hang up if the line rings past the configured limit.
   */
  applyOutboundRingTimeout?: boolean;
}

/** Optional campaign-level override for `getSmartCallerId` (falls back to org Phone Settings). */
export type SmartCallerIdOptions = {
  localPresenceEnabled?: boolean;
  contactType?: ContactNumberType;
};

export interface TwilioContextValue {
  status: VoiceClientStatus;
  errorMessage: string | null;
  currentCall: any | null;
  callState: CallState;
  callDuration: number;
  isMuted: boolean;
  isOnHold: boolean;
  defaultCallerNumber: string;
  isReady: boolean;
  ringTimeout: number;
  /**
   * DialerPage pushes the merged outbound ring seconds (campaign → phone_settings → default).
   * Pass `null` when leaving the dialer so org `phone_settings` baseline applies elsewhere.
   */
  applyDialSessionRingTimeout: (seconds: number | null) => void;
  orphanCall: OrphanCall | null;
  connectionDropped: boolean;
  incomingCallerNumber: string;
  incomingCallerName: string;
  /** CRM match from `leads` by inbound phone (incoming ring only). */
  crmContactName: string;
  /** Lead/client name + number from `calls` row (webhook contact match + Realtime). */
  identifiedContact: IdentifiedContact | null;
  inboundClaimedCallRowId: string | null;
  lastCallDirection: "inbound" | "outbound";
  makeCall: (destinationNumber: string, callerNumber?: string, opts?: MakeCallOptions) => Promise<string | undefined>;
  hangUp: () => void;
  answerIncomingCall: () => Promise<void>;
  rejectIncomingCall: () => void;
  hangUpOrphan: () => Promise<void>;
  dismissOrphanCall: () => void;
  toggleMute: () => void;
  toggleHold: () => void;
  availableNumbers: any[];
  selectedCallerNumber: string;
  setSelectedCallerNumber: (number: string) => void;
  getSmartCallerId: (
    contactPhone: string,
    contactId?: string | null,
    opts?: SmartCallerIdOptions,
  ) => Promise<string>;
  /** Push the active campaign's `number_group_id` (or null) to scope outbound caller-ID pool. */
  setCallerIdCampaignGroupId: (groupId: string | null) => void;
  initializeClient: () => Promise<void>;
  destroyClient: () => void;
  /** Inbound: desktop notification + ringtone prefs (requires one-time Enable click). */
  incomingCallAlerts: {
    optIn: boolean;
    audioPrimed: boolean;
    desktopPermission: NotificationPermission | "unsupported";
    ringtoneEnabled: boolean;
    desktopEnabled: boolean;
  };
  enableIncomingCallAlerts: () => Promise<void>;
}

const TwilioVoiceReactContext = createContext<TwilioContextValue | null>(null);

export const useTwilio = (): TwilioContextValue => {
  const ctx = useContext(TwilioVoiceReactContext);
  if (!ctx) throw new Error("useTwilio must be used within TwilioProvider");
  return ctx;
};

export const TwilioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<VoiceClientStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentCall, setCurrentCall] = useState<any>(null);
  const [callState, setCallState] = useState<CallState>("idle");
  const [callDuration, setCallDuration] = useState(0);
  const callStateRef = useRef<CallState>(callState);
  const callDurationRef = useRef(0);
  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);
  useEffect(() => {
    callDurationRef.current = callDuration;
  }, [callDuration]);
  const [isMuted, setIsMuted] = useState(false);
  const [isOnHold, setIsOnHold] = useState(false);
  const [defaultCallerNumber, setDefaultCallerNumber] = useState("");
  const [availableNumbers, setAvailableNumbers] = useState<any[]>([]);
  const [phoneBaselineRing, setPhoneBaselineRing] = useState(25);
  /** Merged seconds from DialerPage (campaign + org); null = use org baseline only. */
  const [dialSessionRingOverride, setDialSessionRingOverride] = useState<number | null>(null);
  /** True while DialerPage owns merged ring policy (suppress duplicate timeout toast here). */
  const dialerRingSessionActiveRef = useRef(false);
  const latestRingTimeoutRef = useRef(25);
  const ringTimeout = useMemo(() => {
    if (dialSessionRingOverride != null && dialSessionRingOverride > 0) return dialSessionRingOverride;
    if (phoneBaselineRing > 0) return phoneBaselineRing;
    return 25;
  }, [dialSessionRingOverride, phoneBaselineRing]);
  latestRingTimeoutRef.current = ringTimeout;

  const applyDialSessionRingTimeout = useCallback((seconds: number | null) => {
    if (seconds == null || (typeof seconds === "number" && (Number.isNaN(seconds) || seconds <= 0))) {
      dialerRingSessionActiveRef.current = false;
      setDialSessionRingOverride(null);
      return;
    }
    dialerRingSessionActiveRef.current = true;
    setDialSessionRingOverride(seconds);
  }, []);
  /** Org default from `phone_settings.api_secret` JSON (`local_presence_enabled`). */
  const [localPresenceSetting, setLocalPresenceSetting] = useState<{ org: string; enabled: boolean } | null>(null);
  const [selectedCallerNumber, setSelectedCallerNumber] = useState<string>(() => {
    return typeof window !== "undefined" ? localStorage.getItem("voice_manual_caller_id") || "" : "";
  });

  const [orphanCall, setOrphanCall] = useState<OrphanCall | null>(null);
  const [connectionDropped, setConnectionDropped] = useState(false);
  const [incomingCallerNumber, setIncomingCallerNumber] = useState("");
  const [incomingCallerName, setIncomingCallerName] = useState("");
  const [crmContactName, setCrmContactName] = useState("");
  const [identifiedContact, setIdentifiedContact] = useState<IdentifiedContact | null>(null);
  /** Set on R13 ownership OBSERVATION (`calls.agent_id` = my uid) — the browser never claims. */
  const [inboundClaimedCallRowId, setInboundClaimedCallRowId] = useState<string | null>(null);
  const incomingCallerNumberRef = useRef("");
  const incomingCallerNameRef = useRef("");
  /** Inbound SDK session id — matches `calls.provider_session_id` written by the claim CAS. */
  const inboundSdkSessionIdRef = useRef("");
  /**
   * R13: server-issued exact row id for the current inbound ring, read from TwiML
   * `<Parameter name="af_call_row_id">` via Voice SDK `call.customParameters`. Keys EVERY inbound
   * identity read (no fallback key of any kind); cleared with the existing display-clear path.
   */
  const inboundCallRowIdRef = useRef<string | null>(null);
  useEffect(() => {
    incomingCallerNumberRef.current = incomingCallerNumber;
  }, [incomingCallerNumber]);
  useEffect(() => {
    incomingCallerNameRef.current = incomingCallerName;
  }, [incomingCallerName]);

  /** `call_logs.direction` and finalize context for inbound vs outbound. */
  const lastCallLogDirectionRef = useRef<"inbound" | "outbound">("outbound");
  const [lastCallDirection, setLastCallDirection] = useState<"inbound" | "outbound">("outbound");
  /** Drives outbound ring-timeout effect deps once per placed call (avoids resetting timer on dialing→active). */
  const [outboundRingSessionId, setOutboundRingSessionId] = useState<string | null>(null);

  // Execution lock: prevents concurrent makeCall invocations (rapid-fire loop fix)
  const isDialingRef = useRef(false);
  /** Prevents duplicate `call_logs` rows when finalize runs more than once for the same `calls.id`. */
  const callLogSentRef = useRef<string | null>(null);

  // Synchronize lock with callState to ensure it is released when a call ends or is idle.
  useEffect(() => {
    if (callState === "idle" || callState === "ended") {
      isDialingRef.current = false;
    }
    if (callState === "idle") {
      callLogSentRef.current = null;
    }
  }, [callState]);

  // Persist manual override to localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      if (selectedCallerNumber) {
        localStorage.setItem("voice_manual_caller_id", selectedCallerNumber);
      } else {
        localStorage.removeItem("voice_manual_caller_id");
      }
    }
  }, [selectedCallerNumber]);

  /** Inbound ring: never show org-owned DIDs as the “customer” caller ID. */
  const inboundCallerExcludeRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    inboundCallerExcludeRef.current = buildOrgDidLast10Set(
      availableNumbers,
      defaultCallerNumber,
      selectedCallerNumber,
    );
  }, [availableNumbers, defaultCallerNumber, selectedCallerNumber]);

  const inboundCallerExcludeOrg = useMemo(
    () => buildOrgDidLast10Set(availableNumbers, defaultCallerNumber, selectedCallerNumber),
    [availableNumbers, defaultCallerNumber, selectedCallerNumber],
  );

  const deviceRef = useRef<Device | null>(null);
  /** True only after `registered` (Twilio Device) for the current client — avoids placing calls when React status is stale or socket is half-open. */
  const twilioVoiceReadyRef = useRef(false);
  /**
   * Inbound Calling v2 §6.1 (corrective pass, defect 2) — the ONE Device lifecycle coordinator. Every
   * initialization entry point (eager mount, network-online, dialer panel open, dialer session start,
   * unregistered/error recovery) goes through `requestInit`, which defers while a call is ringing,
   * dialing or active, is single-flight, and binds every Device callback to its generation so a
   * Device that finishes late after logout / identity change is retired and never reported ready.
   */
  const lifecycleRef = useRef<DeviceLifecycle<Device> | null>(null);
  const destroyClientRef = useRef<() => void>(() => {});
  const twilioCallWirerRef = useRef<(call: TwilioCall, notification?: unknown) => void>(() => {});
  const profileRef = useRef<unknown>(null);
  const organizationIdRef = useRef<string | null>(null);
  const authUserIdRef = useRef<string | null>(null);
  const initializeClientRef = useRef<() => Promise<void>>(async () => {});
  /** P17 measurement: Device `incoming` timestamp for the current inbound ring. */
  const incomingRingStartedAtRef = useRef<number | null>(null);
  /** Set on `registered` (Twilio Device) so we can skip redundant inits (e.g. FloatingDialer open while DialerPage already connected). */
  const twilioVoiceOrgIdRef = useRef<string | null>(null);
  const callRef = useRef<any>(null);
  /** Last inbound notification envelope for the current inbound ring — re-run ANI extract when org-DID exclude set loads. */
  const lastInboundNotificationRef = useRef<unknown>(undefined);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  /** Outbound ring-timeout watchdog interval — cleared on timeout, PSTN open, or call end. */
  const outboundRingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  /** Epoch ms for the current outbound ring window (set with `outboundRingSessionId`). */
  const outboundRingStartedAtRef = useRef<number>(0);
  /** Ring watchdog calls this — never put `hangUp` in the watchdog effect deps (would reset the timer). */
  const hangUpRef = useRef<() => void>(() => {});
  const endResetRef = useRef<NodeJS.Timeout | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const stopMediaStream = (stream: MediaStream | null | undefined) => {
    if (!stream) return;
    try { stream.getTracks().forEach((t) => t.stop()); } catch { /* already stopped */ }
  };
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const activeCallIdRef = useRef<string | null>(null);
  const activeCallControlIdRef = useRef<string | null>(null);
  /** One DB sync of call SIDs per outbound call (webhooks + recording depend on `calls.twilio_call_sid`). */
  const callIdsDbSyncedRef = useRef(false);
  /** Prevents duplicate browser-side recording starts per call. */
  const recordingStartedRef = useRef(false);
  const pendingAbortCallIdRef = useRef<string | null>(null);
  /** Outbound: set only in Voice.js `accept` (remote answered). Never infer from DB/webhook or `call.status()`. */
  const outboundRemoteAnsweredRef = useRef(false);
  const activeLeadIdRef = useRef<string | null>(null);
  /** LRU for outbound DIDs (E.164 → last used epoch ms). */
  const didLastUsedAtRef = useRef<Map<string, number>>(new Map());

  // Prevents double processing of call-end state across hangUp(), Device `error`, and per-call events handlers.
  // Reset at the start of each new call (makeCall); set when the first handler processes the end.
  const endStateProcessedRef = useRef(false);

  // bridgeAutoAnsweredRef removed — one-legged calling has no inbound bridge leg.

  // Ensure a hidden <audio> element exists for remote audio playback
  const getRemoteAudioElement = useCallback(() => {
    if (remoteAudioRef.current) return remoteAudioRef.current;
    let el = document.getElementById("twilio-remote-audio") as HTMLAudioElement | null;
    if (!el) {
      el = document.createElement("audio");
      el.id = "twilio-remote-audio";
      el.autoplay = true;
      el.setAttribute("playsinline", "true");
      document.body.appendChild(el);
    }
    remoteAudioRef.current = el;
    return el;
  }, []);

  // Attach remote media stream from a call object to the hidden audio element
  const attachRemoteAudio = useCallback((call: any) => {
    try {
      const stream =
        (typeof call?.getRemoteStream === "function" ? call.getRemoteStream() : null) ||
        call?.remoteStream ||
        call?.options?.remoteStream;
      if (stream) {
        const audioEl = getRemoteAudioElement();
        audioEl.srcObject = stream;
        audioEl.play().catch(() => { /* autoplay may be blocked */ });
      }
    } catch (err) {
      console.warn("Failed to attach remote audio:", err);
    }
  }, [getRemoteAudioElement]);

  const { realProfile, user } = useAuth();
  /**
   * TELEPHONY BELONGS TO THE REAL AUTHENTICATED OPERATOR — never the "View As" profile.
   *
   * This provider previously read `useAuth().profile`, which `AuthContext` swaps for the VIEWED
   * agent's profile while a Super Admin impersonates. Every effect below keyed on `profile?.id`
   * therefore re-ran as the viewed agent the moment "View As" began — worst of all the mid-call
   * orphan recovery, which queries the newest active `calls` row for that id and can silently
   * UPDATE the viewed agent's live outbound row to `failed` or `completed` from the operator's
   * browser. Hiding `FloatingDialer` cannot prevent that: this provider mounts ABOVE `AppLayout`
   * and its effects run whether or not any dialer UI exists.
   *
   * `realProfile` never changes when "View As" starts or switches targets, so nothing here
   * re-initialises, re-queries, or re-registers on activation — which also means an operator's
   * legitimate live call is untouched by entering "View As". While `realProfile` is null (still
   * loading, or signed out) every effect keeps its existing fail-closed early return.
   *
   * The local name stays `profile` so the ~40 consumers below cannot drift back one by one; this
   * alias is the single point where the identity is chosen.
   */
  const profile = realProfile;
  const organizationId = (profile as { organization_id?: string | null })?.organization_id;
  const authUserId = user?.id ?? profile?.id ?? null;
  const orgLocalPresenceEnabled = localPresenceSetting && localPresenceSetting.org === organizationId
    ? localPresenceSetting.enabled : true;

  // Fetch available numbers for the organization
  useEffect(() => {
    if (!profile || !organizationId) return;
    let cancelled = false;
    
    supabase
      .from("phone_numbers")
      .select(
        "*",
      )
      .eq("organization_id", organizationId)
      .in("status", ["active", "Active"])
      .then(({ data }) => {
        if (!cancelled && data) {
          setAvailableNumbers(data);
          // Default caller number must be an automatic-eligible Agency number (Pass 2):
          // never default to a Personal number or an over-cap number.
          const autoPool = filterAutomaticCallerIdPool(data as CallerIdPhoneRow[]);
          const defaultNum =
            autoPool.find((n) => n.is_default)?.phone_number || autoPool[0]?.phone_number || "";
          setDefaultCallerNumber(defaultNum);
        }
      });
    return () => { cancelled = true; };
  }, [organizationId, profile?.id]);

  // Automatic outbound caller-ID pool (Pass 2): ONLY shared Agency numbers
  // (assignment_type = 'agency', active). Personal numbers are NEVER in the automatic pool.
  // Scoped to the active campaign's Number Group when set. Outbound eligibility is governed by
  // assignment_type, NOT is_direct_line (which is inbound caller-display only).
  // If a campaign group has no eligible Agency number, the pool is left EMPTY and the call is
  // blocked at makeCall — we never silently fall back to the full org pool.
  const [callerIdCampaignGroupId, setCallerIdCampaignGroupId] = useState<string | null>(null);
  type PoolRow = CallerIdPhoneRow & { id: string };
  const [loadedPool, setLoadedPool] = useState<{ org: string; group: string | null; rows: PoolRow[] } | null>(null);
  const callerIdPool = useMemo(() => loadedPool?.org === organizationId && loadedPool?.group === callerIdCampaignGroupId
    ? loadedPool.rows : [], [loadedPool, organizationId, callerIdCampaignGroupId]);

  useEffect(() => {
    if (!organizationId) {
      setLoadedPool(null);
      return;
    }
    let cancelled = false;
    const setCallerIdPool = (rows: PoolRow[]) => {
      if (!cancelled) setLoadedPool({ org: organizationId, group: callerIdCampaignGroupId, rows });
    };

    const poolSelect =
      "*";

    const fetchOrgPool = async (): Promise<any[]> => {
      const { data, error } = await supabase
        .from("phone_numbers")
        .select(poolSelect)
        .eq("organization_id", organizationId)
        .in("status", ["active", "Active"])
        .eq("assignment_type", "agency");
      if (error) {
        console.warn("[caller-id] org Agency pool fetch failed:", error.message);
        return [];
      }
      return data || [];
    };

    void (async () => {
      if (!callerIdCampaignGroupId) {
        const rows = await fetchOrgPool();
        setCallerIdPool(rows);
        return;
      }

      // Campaign number group: automatic pool = eligible Agency numbers FROM THIS GROUP ONLY.
      // No org-wide fallback — an empty/ineligible group (or a member-fetch error) blocks the call.
      const { data: members, error: membersErr } = await supabase
        .from("number_group_members")
        .select("phone_number_id")
        .eq("number_group_id", callerIdCampaignGroupId);
      if (membersErr) {
        console.warn(
          "[caller-id] number_group_members fetch failed — blocking automatic pool (no org fallback):",
          membersErr.message,
        );
        setCallerIdPool([]);
        return;
      }
      const ids = (members || []).map((m: { phone_number_id: string }) => m.phone_number_id);
      if (ids.length === 0) {
        console.warn(
          "[caller-id] Campaign number group is empty — blocking automatic pool (no org fallback).",
        );
        setCallerIdPool([]);
        return;
      }
      const { data, error } = await supabase
        .from("phone_numbers")
        .select(poolSelect)
        .in("id", ids)
        .eq("organization_id", organizationId)
        .in("status", ["active", "Active"])
        .eq("assignment_type", "agency");
      if (error) {
        console.warn(
          "[caller-id] group Agency pool fetch failed — blocking automatic pool (no org fallback):",
          error.message,
        );
        setCallerIdPool([]);
        return;
      }
      if (!data || data.length === 0) {
        console.warn(
          "[caller-id] Campaign number group has no eligible Agency numbers — blocking automatic pool (no org fallback).",
        );
        setCallerIdPool([]);
        return;
      }
      setCallerIdPool(data);
    })();

    return () => {
      cancelled = true;
    };
  }, [organizationId, callerIdCampaignGroupId]);

  // Fetch global phone settings (ring timeout, etc.)
  useEffect(() => {
    if (!organizationId) return;
    let cancelled = false;
    supabase
      .from("phone_settings")
      .select("ring_timeout, api_secret")
      .eq("organization_id", organizationId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        const rt = data?.ring_timeout;
        setPhoneBaselineRing(typeof rt === "number" && !Number.isNaN(rt) && rt > 0 ? rt : 25);
        if (error) { setLocalPresenceSetting(null); return; }
        try {
          const flags = data?.api_secret ? JSON.parse(String(data.api_secret)) : {};
          setLocalPresenceSetting({ org: organizationId, enabled: flags.local_presence_enabled !== false });
        } catch {
          setLocalPresenceSetting({ org: organizationId, enabled: true });
        }
      });
    return () => { cancelled = true; };
  }, [organizationId, profile?.id]);

  const contactCallerRouting = useMemo<ContactCallerRouting>(() => ({
    getContactCallerRole(numberId, number, campaign) {
      if (!organizationId || !authUserId) return null;
      if (campaign && campaign.groupId !== callerIdCampaignGroupId) return null;
      const row = availableNumbers.find(n => n.organization_id === organizationId && n.id === numberId && n.phone_number === number);
      if (!row || !isManualCallerIdAllowed(row, authUserId)) return null;
      if (campaign?.groupId && row.assignment_type === "agency" &&
        !callerIdPool.some(member => member.id === numberId && member.phone_number === number)) return null;
      return row.assignment_type === "personal" || row.assignment_type === "agency" ? row.assignment_type : null;
    },
    async resolveContactLocalCaller(phone, eligibleNumbers, campaign) {
      if (!phone || !authUserId || !organizationId || (campaign && campaign.groupId !== callerIdCampaignGroupId)) return "";
      const localPresenceEnabled = campaign?.localPresenceEnabled ??
        (localPresenceSetting?.org === organizationId ? localPresenceSetting.enabled : undefined);
      if (localPresenceEnabled === undefined) return "";
      const ready = new Set(eligibleNumbers);
      const poolNumbers = new Map(filterAutomaticCallerIdPool(callerIdPool).map(row => [row.id, row.phone_number]));
      // availableNumbers includes the operator's latest usage increment. The campaign pool
      // and the contact's channel readiness can each impose a tighter limit than that list.
      const phones = filterAutomaticCallerIdPool(availableNumbers.filter(row =>
        row.organization_id === organizationId && row.assignment_type === "agency" &&
        ready.has(row.phone_number) && poolNumbers.get(row.id) === row.phone_number));
      return selectOutboundCallerId({
        destinationPhone: phone, contactId: null, phones, localPresenceEnabled,
        defaultFallback: "", didLastUsedAt: didLastUsedAtRef.current, now: Date.now(),
        stickyMinDurationSec: CALLER_ID_STICKY_MIN_DURATION_SEC,
      }, { queryStickyCaller: async () => null, getStateByAreaCode });
    },
  }), [organizationId, authUserId, availableNumbers, callerIdCampaignGroupId, callerIdPool, localPresenceSetting]);

  // R5: the divergent name-only resolver effect (resolve_inbound_caller_display_name) is removed
  // from the runtime path. Inbound identity now flows from the canonical webhook-written row via
  // get_inbound_call_identity(af_call_row_id) → identifiedContact; the deprecated RPC survives
  // server-side as a unique-only compat wrapper for stale bundles until the later cleanup drop.

  /**
   * WebRTC inbound often reports the agency DID as "remote" on the first notifications.
   * When `phone_numbers` / manual caller ID finish loading, the org-DID exclude set fills in —
   * re-run ANI extraction so we clear the DID and let `calls.caller_id_used` + CRM take over.
   */
  useEffect(() => {
    if (callState !== "incoming") return;
    if (inboundCallerExcludeOrg.size === 0) return;
    const raw = incomingCallerNumber.trim();
    if (!raw) return;
    const l10 = last10Digits(raw);
    if (!l10 || !inboundCallerExcludeOrg.has(l10)) return;
    const c = callRef.current;
    if (!c) {
      setIncomingCallerNumber("");
      setIncomingCallerName("");
      return;
    }
    const { number, name } = extractIncomingCallerDisplay(
      c,
      lastInboundNotificationRef.current,
      inboundCallerExcludeOrg,
    );
    setIncomingCallerNumber(number || "");
    setIncomingCallerName(name);
  }, [callState, incomingCallerNumber, inboundCallerExcludeOrg]);

  /**
   * R13: the browser NEVER claims inbound ownership — the Twilio-signed answer callback does,
   * server-side. This is the exact-row identity read (R4): keyed by the server-issued
   * af_call_row_id, returning NULL unless the caller is the owner or a routed agent on a live
   * recent ring. Used for ring display, and post-answer as the bounded ownership observation.
   */
  const fetchInboundIdentityRow = useCallback(
    async (rowId: string): Promise<Record<string, unknown> | null> => {
      const { data, error } = await supabase.rpc("get_inbound_call_identity", {
        p_call_row_id: rowId,
      });
      if (error) {
        console.warn("[TwilioContext] get_inbound_call_identity:", error.message);
        return null;
      }
      if (!data || typeof data !== "object" || Array.isArray(data)) return null;
      const j = data as Record<string, unknown>;
      return {
        id: j.calls_row_id,
        direction: "inbound",
        organization_id: organizationId,
        caller_id_used: j.caller_id_used,
        contact_phone: j.contact_phone,
        contact_name: j.contact_name,
        contact_id: j.contact_id,
        contact_type: j.contact_type,
        status: j.status,
        agent_id: j.agent_id,
      };
    },
    [organizationId],
  );

  const clearIncomingDisplay = useCallback(() => {
    setIncomingCallerNumber("");
    setIncomingCallerName("");
    setCrmContactName("");
    setIdentifiedContact(null);
    setInboundClaimedCallRowId(null);
    inboundSdkSessionIdRef.current = "";
    inboundCallRowIdRef.current = null;
    lastInboundNotificationRef.current = undefined;
    setLastCallDirection("outbound");
  }, []);

  const reconcileIdentifiedContactFromCallsRow = useCallback(
    async (row: Record<string, unknown> | null | undefined) => {
      if (!row || !organizationId) return;
      if (!isCallsRowInboundDirection(row.direction)) return;
      if (String(row.organization_id ?? "") !== String(organizationId)) return;

      // C5: reconcile awaits CRM fetches, and the ring can re-key mid-flight — every write point
      // re-validates that this row is STILL the current ring before touching display state.
      const forRowId = String(row.id ?? "");
      const stillCurrent = () =>
        Boolean(forRowId) && inboundCallRowIdRef.current === forRowId;
      if (!stillCurrent()) return;

      const typeStr = normalizeInboundContactType(row.contact_type);

      const nameFromRow = typeof row.contact_name === "string" ? row.contact_name.trim() : "";
      // T9: contact_phone (customer ANI) over caller_id_used (our DID) — never inverted.
      const num = pickInboundDisplayPhone(row) || incomingCallerNumberRef.current;

      const pstn = pickInboundDisplayPhone(row);
      const pstnL10 = pstn ? last10Digits(pstn) : null;
      if (pstnL10 && inboundCallerExcludeRef.current.has(pstnL10)) {
        return;
      }

      const cleanName =
        nameFromRow && num && !isInboundNameSameAsPhoneNumber(nameFromRow, num)
          ? nameFromRow
          : "";

      if (cleanName && num && stillCurrent()) {
        setIdentifiedContact({ name: cleanName, number: num, type: typeStr });
      }

      if (row.contact_id) {
        const cid = String(row.contact_id);
        if (cleanName) return;

        // True three-type resolution — recruits are never collapsed into lead/client.
        const resolvedType = normalizeInboundContactType(row.contact_type) ?? "lead";
        if (resolvedType === "client") {
          const { data, error } = await supabase
            .from("clients")
            .select("first_name, last_name, phone")
            .eq("id", cid)
            .eq("organization_id", organizationId)
            .maybeSingle();
          if (error) {
            console.warn("[TwilioContext] identifiedContact client fetch:", error.message);
            return;
          }
          if (data && stillCurrent()) {
            const n = `${data.first_name || ""} ${data.last_name || ""}`.trim() || "Client";
            setIdentifiedContact({
              name: n,
              number: String(data.phone || num || "").trim(),
              type: resolvedType,
            });
          }
        } else if (resolvedType === "recruit") {
          const { data, error } = await supabase
            .from("recruits")
            .select("first_name, last_name, phone")
            .eq("id", cid)
            .eq("organization_id", organizationId)
            .maybeSingle();
          if (error) {
            console.warn("[TwilioContext] identifiedContact recruit fetch:", error.message);
            return;
          }
          if (data && stillCurrent()) {
            const n = `${data.first_name || ""} ${data.last_name || ""}`.trim() || "Recruit";
            setIdentifiedContact({
              name: n,
              number: String(data.phone || num || "").trim(),
              type: resolvedType,
            });
          }
        } else {
          const { data, error } = await supabase
            .from("leads")
            .select("first_name, last_name, phone")
            .eq("id", cid)
            .eq("organization_id", organizationId)
            .maybeSingle();
          if (error) {
            console.warn("[TwilioContext] identifiedContact lead fetch:", error.message);
            return;
          }
          if (data && stillCurrent()) {
            const n = `${data.first_name || ""} ${data.last_name || ""}`.trim() || "Lead";
            setIdentifiedContact({
              name: n,
              number: String(data.phone || num || "").trim(),
              type: resolvedType,
            });
          }
        }
        return;
      }

      // No contact_id yet: still expose PSTN from webhook row so UI is not stuck on "Unknown Caller"
      if (pstn && stillCurrent()) {
        setIdentifiedContact((prev) => {
          if (
            prev?.name &&
            !isInboundNameSameAsPhoneNumber(prev.name, prev.number || pstn)
          ) {
            return prev.number === pstn ? prev : { ...prev, number: pstn };
          }
          if (cleanName) {
            return { name: cleanName, number: pstn, type: typeStr };
          }
          return { name: "", number: pstn, type: typeStr };
        });
      }
    },
    [organizationId],
  );

  /** Prefer PSTN ANI from `calls` (webhook `payload.from`) when the SDK shows your DID as "remote". */
  const applyInboundAniFromCallsRow = useCallback(
    (row: Record<string, unknown> | null | undefined) => {
      if (!row || !organizationId) return;
      if (!isCallsRowInboundDirection(row.direction)) return;
      if (String(row.organization_id ?? "") !== String(organizationId)) return;
      // C5: exact-row only — callers await between fetch and paint, and the ring can re-key.
      const aniRowId = String(row.id ?? "");
      if (!aniRowId || inboundCallRowIdRef.current !== aniRowId) return;

      // T9: contact_phone is the inbound customer ANI; caller_id_used is our DID (fallback only).
      const fromRow = pickInboundDisplayPhone(row);
      if (!fromRow) return;

      const l10 = last10Digits(fromRow);
      if (!l10) return;

      const exclude = inboundCallerExcludeRef.current;
      if (exclude.has(l10)) return;

      const cur = incomingCallerNumberRef.current.trim();
      const curDigits = cur.replace(/\D/g, "");
      const curL10 = curDigits.length >= 10 ? curDigits.slice(-10) : "";
      const curIsAgency = curL10.length === 10 && exclude.has(curL10);

      if (curIsAgency || !cur || curL10 !== l10) {
        setIncomingCallerNumber(normalizePhoneNumber(fromRow) || fromRow);
      }
    },
    [organizationId],
  );

  /**
   * R13 ownership observation — the ONLY place inbound ownership flips in the browser, and it
   * flips on `calls.agent_id` alone (zero browser writes). "mine" ⇒ set the active refs so
   * finalize/history work; "lost" while I am live on the leg ⇒ "answered by another agent" UI +
   * local teardown (activeCallIdRef was never set for the row, so every finalize path no-ops).
   */
  const applyInboundOwnershipObservation = useCallback(
    (row: Record<string, unknown>) => {
      const rowId = inboundCallRowIdRef.current;
      if (!rowId) return;
      const observedId = String(row.id ?? "");
      if (observedId !== rowId) return;
      const ownership = classifyInboundOwnership(row.agent_id, authUserId);
      if (ownership === "mine") {
        // C5 (multi-tab): a second registered leg of the same identity sees agent_id = me via
        // Realtime while its own leg is still ringing. Arming activeCallIdRef there would let that
        // leg's Twilio 'cancel' finalize the LIVE call from a browser that never answered. Only a
        // leg this browser actually accepted (callState active) may arm the ownership refs; the
        // post-answer watch re-observes within 500ms of activation, so no confirmation is lost.
        const answeredHere = callStateRef.current === "active";
        if (!answeredHere) return;
        if (activeCallIdRef.current !== rowId) {
          activeCallIdRef.current = rowId;
          // The claim CAS owns provider_session_id and twilio_call_sid stays the parent SID —
          // there is nothing for the browser to sync (§1.3).
          callIdsDbSyncedRef.current = true;
          lastCallLogDirectionRef.current = "inbound";
          setLastCallDirection("inbound");
          setInboundClaimedCallRowId(rowId);
        }
        return;
      }
      if (
        ownership === "lost" &&
        callStateRef.current === "active" &&
        lastCallLogDirectionRef.current === "inbound" &&
        activeCallIdRef.current == null
      ) {
        console.warn(
          "[TwilioContext] inbound call answered by another agent — tearing down locally (no writes)",
          { rowId },
        );
        toast.info("This call was answered by another agent.");
        hangUpRef.current();
      }
    },
    [authUserId],
  );

  /**
   * Ring identity: ONE exact-row fetch + a short bounded retry of
   * get_inbound_call_identity(af_call_row_id) — the webhook links/auto-creates the contact just
   * after emitting TwiML, so the first read can race it. Replaces the legacy 350 ms
   * peek_inbound_call_identity poll storm; Realtime (below) stays the late-enrichment channel.
   */
  useEffect(() => {
    if (callState !== "incoming" || !organizationId) return;

    let cancelled = false;
    let ticks = 0;
    const maxTicks = 12;

    const tick = async () => {
      if (cancelled) return;
      const rowId = inboundCallRowIdRef.current;
      if (!rowId || ticks >= maxTicks) return;
      ticks += 1;
      const row = await fetchInboundIdentityRow(rowId);
      if (cancelled || !row) return;
      // C5: the ring can re-key while the fetch is in flight — re-classify against the CURRENT
      // ref before any paint; a lost row is observation-only (never a repaint).
      const action = classifyRealtimeInboundRow({
        rowId: row.id,
        rowDirection: row.direction,
        rowAgentId: row.agent_id,
        currentInboundRowId: inboundCallRowIdRef.current,
        myUserId: authUserId,
      });
      if (action === "ignore") return;
      applyInboundOwnershipObservation(row);
      if (action === "observe") return;
      applyInboundAniFromCallsRow(row);
      void reconcileIdentifiedContactFromCallsRow(row);
    };

    void tick();
    const id =
      typeof window !== "undefined" ? window.setInterval(() => void tick(), 500) : 0;
    return () => {
      cancelled = true;
      if (id) window.clearInterval(id);
    };
  }, [
    callState,
    organizationId,
    authUserId,
    fetchInboundIdentityRow,
    applyInboundOwnershipObservation,
    applyInboundAniFromCallsRow,
    reconcileIdentifiedContactFromCallsRow,
  ]);

  const [incomingAlertsTick, setIncomingAlertsTick] = useState(0);
  const prevCallStateForAlertsRef = useRef<CallState>("idle");

  const incomingCallAlerts = useMemo(() => {
    void incomingAlertsTick;
    const prefs = loadIncomingCallAlertsPrefs();
    return {
      optIn: prefs.optIn,
      audioPrimed: isIncomingAudioPrimed(),
      desktopPermission: getDesktopNotificationPermission(),
      ringtoneEnabled: prefs.ringtone,
      desktopEnabled: prefs.desktop,
    };
  }, [incomingAlertsTick]);

  const enableIncomingCallAlerts = useCallback(async () => {
    const { audioPrimed, notificationPermission } = await enableIncomingCallAlertsFromUserGesture();
    setIncomingAlertsTick((t) => t + 1);
    if (callStateRef.current === "incoming") {
      const body = incomingCallerNameRef.current
        ? `${incomingCallerNameRef.current}${
            incomingCallerNumberRef.current ? ` · ${incomingCallerNumberRef.current}` : ""
          }`
        : incomingCallerNumberRef.current || "Open AgentFlow to answer";
      if (typeof document !== "undefined" && document.hidden) {
        showIncomingDesktopNotification("Incoming call — AgentFlow", body);
      }
    }
    if (notificationPermission === "granted") {
      toast.success("Desktop alerts are on for inbound calls.");
    } else if (notificationPermission === "denied") {
      toast.message(
        "Allow notifications in your browser settings if you want desktop pop-ups. Incoming calls still ring in this tab."
      );
    } else if (!audioPrimed) {
      toast.error("Could not unlock audio for this browser. Try again or check browser permissions.");
    } else {
      toast.success("Inbound alerts enabled.");
    }
  }, []);

  useEffect(() => {
    if (!organizationId || !authUserId) return;

    const channel = supabase
      .channel(`calls-identified-${authUserId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "calls",
          filter: `organization_id=eq.${organizationId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          if (!row) return;

          // C5 (rev 6): this subscription sees EVERY call in the organization, so processing is
          // EXACT-ROW scoped to the current ring's server-issued af_call_row_id. An unrelated
          // inbound row — even one assigned to this same user — must never flip ownership or
          // repaint this ring's ANI/name/contact. No session/control/newest-ringing fallback keys.
          const action = classifyRealtimeInboundRow({
            rowId: row.id,
            rowDirection: row.direction,
            rowAgentId: row.agent_id,
            currentInboundRowId: inboundCallRowIdRef.current,
            myUserId: authUserId,
          });
          if (action === "ignore") return;

          // Ownership observation (mine ⇒ flip refs; lost race ⇒ local teardown, zero writes).
          applyInboundOwnershipObservation(row);
          if (action === "observe") return; // lost race: never repaint display from that row

          applyInboundAniFromCallsRow(row);

          const eventType = String((payload as { eventType?: string }).eventType || "");
          const hasCrmMarker =
            Boolean(row.contact_id) ||
            (typeof row.contact_name === "string" && row.contact_name.trim() !== "");
          const hasAni = pickInboundDisplayPhone(row) !== "";
          if (
            (eventType === "UPDATE" || eventType === "INSERT") &&
            (hasCrmMarker || hasAni)
          ) {
            void reconcileIdentifiedContactFromCallsRow(row);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [
    organizationId,
    authUserId,
    reconcileIdentifiedContactFromCallsRow,
    applyInboundAniFromCallsRow,
    applyInboundOwnershipObservation,
  ]);

  /**
   * R13 post-answer ownership watch: the signed Twilio answer callback claims server-side while
   * the browser only READS the exact row (bounded poll; Realtime above is the fast path). If
   * ownership never appears within the bound, the call keeps working — telemetry only; the browser
   * never writes to "repair" it. Lost race ⇒ handled by applyInboundOwnershipObservation.
   */
  useEffect(() => {
    const inboundActive =
      callState === "active" && lastCallLogDirectionRef.current === "inbound";
    if (!inboundActive || !organizationId) return;

    let cancelled = false;
    let ticks = 0;
    let warned = false;
    const maxTicks = 40;

    const tick = async () => {
      if (cancelled) return;
      const rowId = inboundCallRowIdRef.current;
      if (!rowId) return;
      if (activeCallIdRef.current === rowId) return; // ownership confirmed
      if (ticks >= maxTicks) {
        if (!warned) {
          warned = true;
          console.warn(
            "[TwilioContext] inbound ownership not observed within bound — call continues; no browser write",
            { rowId },
          );
        }
        return;
      }
      ticks += 1;
      const row = await fetchInboundIdentityRow(rowId);
      if (cancelled || !row) return;
      // C5: same re-classification as the ring poll — a mid-flight re-key is ignored and a lost
      // row is observation-only (the observation handles the teardown; no repaint).
      const action = classifyRealtimeInboundRow({
        rowId: row.id,
        rowDirection: row.direction,
        rowAgentId: row.agent_id,
        currentInboundRowId: inboundCallRowIdRef.current,
        myUserId: authUserId,
      });
      if (action === "ignore") return;
      applyInboundOwnershipObservation(row);
      if (action === "observe") return;
      applyInboundAniFromCallsRow(row);
      void reconcileIdentifiedContactFromCallsRow(row);
    };

    void tick();
    const interval =
      typeof window !== "undefined" ? window.setInterval(() => void tick(), 500) : 0;
    return () => {
      cancelled = true;
      if (interval) window.clearInterval(interval);
    };
  }, [
    callState,
    organizationId,
    authUserId,
    fetchInboundIdentityRow,
    applyInboundOwnershipObservation,
    applyInboundAniFromCallsRow,
    reconcileIdentifiedContactFromCallsRow,
  ]);

  useEffect(() => {
    const prev = prevCallStateForAlertsRef.current;
    prevCallStateForAlertsRef.current = callState;

    if (callState !== "incoming") {
      if (prev === "incoming") {
        closeIncomingDesktopNotification();
      }
      return;
    }

    if (prev !== "incoming") {
      const body = incomingCallerName
        ? `${incomingCallerName}${incomingCallerNumber ? ` · ${incomingCallerNumber}` : ""}`
        : incomingCallerNumber || "Open AgentFlow to answer";
      if (typeof document !== "undefined" && document.hidden) {
        showIncomingDesktopNotification("Incoming call — AgentFlow", body);
      }
    }
  }, [callState, incomingCallerNumber, incomingCallerName]);

  // ─── Mid-Call Refresh Recovery ───
  // If the agent reloads mid-call, check for orphaned active calls and surface a hang-up UI
  useEffect(() => {
    if (!profile?.id || !organizationId) return;

    const checkOrphanedCalls = async () => {
      try {
        // C8: `direction` is selected so inbound rows can be excluded from EVERY write path below.
        const { data, error } = await supabase
          .from('calls')
          .select('id, twilio_call_sid, contact_id, caller_id_used, started_at, status, direction')
          .eq('agent_id', profile.id)
          .in('status', ['ringing', 'connected'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (error) {
          console.warn('[TwilioContext] Orphan call check failed:', error.message);
          return;
        }

        if (!data) return;

        // C8: this query is agent-wide and newest-row — it is NOT tied to this browser's call leg.
        // An inbound row found here may belong to a call that is live in another tab, so the
        // browser performs ZERO writes for it: no stale cleanup, no silent finalize. Inbound
        // lifecycle is provider/webhook authoritative; the row is surfaced read-only instead.
        const recovery = classifyOrphanRecovery(data, Date.now());

        if (recovery === 'surface_inbound_readonly') {
          console.log(
            `[TwilioContext] Inbound orphan ${data.id} (status=${data.status}) surfaced READ-ONLY — no browser write (C8).`,
          );
          setOrphanCall(data as OrphanCall);
          return;
        }

        if (recovery === 'stale_cleanup') {
          console.warn(`[TwilioContext] Stale ringing outbound call ${data.id}. Auto-cleaning to failed.`);
          await supabase
            .from('calls')
            .update({ status: 'failed', updated_at: new Date().toISOString() })
            .eq('id', data.id)
            .eq('agent_id', profile.id);
          return;
        }

        // Silent recovery (OUTBOUND only): after refresh, WebRTC cannot restore audio — same as
        // tapping Hang Up. Best-effort SDK teardown + finalize the DB row so ghost "connected"
        // rows do not loop forever.
        try {
          twilioHangUpAll();
        } catch {
          /* no-op */
        }

        const endedAt = new Date().toISOString();
        // calls.duration is written canonically by the twilio-voice-status callback.
        // Browser timers are UI-only and must not write it (P0B).
        const { error: clientErr } = await supabase
          .from('calls')
          .update({
            status: 'completed',
            ended_at: endedAt,
          })
          .eq('id', data.id)
          .eq('agent_id', profile.id);

        if (!clientErr) {
          console.log(`[TwilioContext] Orphan row ${data.id} finalized via client update (silent refresh recovery).`);
          return;
        }

        console.warn(`[TwilioContext] Orphaned active call detected: ${data.id} (status=${data.status}). Surfacing recovery UI.`);
        setOrphanCall(data as OrphanCall);
      } catch (err) {
        console.warn('[TwilioContext] Exception in orphan call check:', err);
      }
    };

    checkOrphanedCalls();
  }, [profile?.id, organizationId]);

  const hangUpOrphan = useCallback(async () => {
    if (!orphanCall) return;

    // C8: an inbound orphan is READ-ONLY here. It was found by an agent-wide newest-row query, so
    // it may be a call that is live in another tab; only Twilio's own webhooks may terminalize it.
    // Local SDK teardown is still safe (it affects this browser only) — the DB write is not.
    if (!canBrowserFinalizeOrphanRow(orphanCall.direction)) {
      console.log(
        `[TwilioContext] Inbound orphan ${orphanCall.id} dismissed without a DB write (C8) — provider-authoritative lifecycle.`,
      );
      try {
        twilioHangUpAll();
      } catch {
        /* no-op */
      }
      toast.message("This inbound call is managed by the phone system; it was cleared from this tab only.");
      setOrphanCall(null);
      return;
    }

    try {
      try {
        twilioHangUpAll();
      } catch {
        /* no-op */
      }
      const endedAt = new Date().toISOString();
      // calls.duration is written canonically by the twilio-voice-status callback.
      // Browser timers are UI-only and must not write it (P0B).
      const { error } = await supabase
        .from("calls")
        .update({
          status: "completed",
          ended_at: endedAt,
        })
        .eq("id", orphanCall.id)
        .eq("agent_id", profile.id);

      if (error) {
        console.warn("[TwilioContext] Orphan hangup DB update failed:", error.message);
        toast.warning("Call may have already ended.");
      } else {
        console.log(`[TwilioContext] Orphaned call ${orphanCall.id} terminated successfully.`);
        toast.success("Orphaned call terminated.");
      }
    } catch (err) {
      console.error("[TwilioContext] Error hanging up orphan call:", err);
      toast.error("Failed to terminate orphaned call.");
    } finally {
      setOrphanCall(null);
    }
  }, [orphanCall, profile?.id]);

  const dismissOrphanCall = useCallback(() => {
    setOrphanCall(null);
  }, []);

  const insertCallLog = useCallback(async (duration: number, leadId: string | null) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user?.id) return;

      const direction = lastCallLogDirectionRef.current;
      const { error } = await (supabase as any).from('call_logs').insert({
        user_id: session.user.id,
        lead_id: leadId,
        duration: duration,
        status: duration > 0 ? 'completed' : 'no-answer',
        direction,
      });
      
      if (error) {
        console.warn("[Automated Log] Failed to save call log:", error.message);
      }
    } catch (err) {
      console.warn("[Automated Log] Exception saving call log:", err);
    }
  }, []);

  const finalizeCallRecord = useCallback(async (duration: number) => {
    if (!activeCallIdRef.current) return;

    // C14: capture the direction BEFORE the call refs are cleared — it decides whether this browser
    // may write a terminal state at all.
    const direction = lastCallLogDirectionRef.current;
    const callId = activeCallIdRef.current;
    const leadId = activeLeadIdRef.current;

    // Clear refs immediately so we don't double-finalize
    activeCallIdRef.current = null;
    activeLeadIdRef.current = null;

    // `call_logs` is separate, browser-derived telemetry (invariants #8/#12) and is unchanged for
    // both directions.
    if (callLogSentRef.current !== callId) {
      callLogSentRef.current = callId;
      insertCallLog(duration, leadId).catch(console.warn);
    }

    // C14: an INBOUND call is terminalized exclusively by the Twilio-authoritative webhook/RPC paths
    // (twilio-voice-status' monotonic ladder + finalize_inbound_call_terminal). The browser writes
    // NOTHING to the calls row here — status, outcome, is_missed, ended_at, duration and provider
    // metadata are all server-owned. A premature browser 'completed' would be frozen in by the R7
    // ladder and permanently preempt the real outcome (and could mask a missed call).
    if (!canBrowserFinalizeCallRow(direction)) {
      console.log(
        `[TwilioContext] Inbound call ${callId} torn down locally — no calls-row write (C14); the Twilio webhook owns its terminal state.`,
      );
      return;
    }

    console.log(`[TwilioContext] Finalizing call record ${callId} with duration ${duration}s`);

    try {
      // calls.duration is written canonically by the twilio-voice-status callback.
      // Browser timers are UI-only and must not write it (P0B). `duration` is still used
      // for the call_logs row and diagnostics above.
      const { error } = await supabase
        .from('calls')
        .update({
          status: 'completed',
          ended_at: new Date().toISOString(),
        })
        .eq('id', callId);

      if (error) {
        console.error("[TwilioContext] Error finalizing call record:", error);
      }
    } catch (err) {
      console.error("[TwilioContext] Exception during call finalization:", err);
    }
  }, []);

  const stopAndUploadBrowserRecording = useCallback(
    (callId: string | null, orgId: string | null | undefined, source: "hangup" | "finalizeEnded") => {
      if (!callId) return;
      const safeOrg = String(orgId || "").trim();

      void (async () => {
        const recordingBlob = await stopBrowserCallRecordingAsync();
        if (!recordingBlob) {
          return;
        }
        if (!safeOrg) {
          console.warn(`[TwilioContext] ${source}: Missing orgId for recording upload; skipping.`);
          return;
        }
        await uploadCallRecording(callId, safeOrg, recordingBlob);
      })();
    },
    [],
  );

  const hangUp = useCallback(async () => {
    const callId = activeCallIdRef.current;
    const controlId = activeCallControlIdRef.current;
    const orgForUpload = (profile as { organization_id?: string | null })?.organization_id || organizationId;

    console.log("[TwilioContext] Initiating hangup.", { callId, controlId });

    // Stop browser recording and upload before setting endStateProcessedRef,
    // which would cause finalizeEnded() to skip the recording path.
    stopAndUploadBrowserRecording(callId, orgForUpload, "hangup");

    endStateProcessedRef.current = true;
    outboundRingStartedAtRef.current = 0;
    setOutboundRingSessionId(null);
    callStateRef.current = "ended";

    setIdentifiedContact(null);

    // 1. Instant UI update — triggers wrap-up phase in DialerPage
    setCallState("ended");
    
    // Check if we are in the middle of a dial initiation (Race Condition handling)
    if (callStateRef.current === "dialing" && !controlId && callId) {
      console.log("[TwilioContext] Hangup requested during dialing; latching pending abort for:", callId);
      pendingAbortCallIdRef.current = callId;
    }

    // Clear audio immediately
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }

    if (callRef.current) {
      try {
        twilioHangUp(callRef.current as TwilioCall);
      } catch (err) {
        console.warn("[TwilioContext] Local hangup error:", err);
      }
      callRef.current = null;
    }
    try {
      twilioHangUpAll();
    } catch {
      /* no-op */
    }

    // Immediate cleanup of local states — no delay so wrap-up UI can take over
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    // Reset call-specific refs synchronously (callState stays "ended" for wrap-up)
    activeCallIdRef.current = null;
    activeCallControlIdRef.current = null;
    isDialingRef.current = false;

    // Deferred cosmetic reset — gives the "ended" state time to trigger wrap-up effects
    if (endResetRef.current) { clearTimeout(endResetRef.current); endResetRef.current = null; }
    endResetRef.current = setTimeout(() => {
      endResetRef.current = null;
      setCurrentCall(null);
      setCallState("idle");
      setIsMuted(false);
      setIsOnHold(false);
      clearIncomingDisplay();
    }, 200);
  }, [clearIncomingDisplay, organizationId, profile, stopAndUploadBrowserRecording]);
  hangUpRef.current = hangUp;

  const answerIncomingCall = useCallback(async () => {
    if (callStateRef.current !== "incoming") return;
    const call = callRef.current as TwilioCall | null;
    if (!call || !isVoiceSdkInboundDirection(getCallDirection(call))) return;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(VOICE_MIC_CAPTURE);
    } catch (err) {
      console.error("[TwilioContext] Mic denied for answer:", err);
      toast.error("Microphone access is required to answer.");
      return;
    }

    if (mediaStreamRef.current && mediaStreamRef.current !== stream) {
      try {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch {
        /* ignore */
      }
    }
    mediaStreamRef.current = stream;

    // R13: no claim here — the media accept below is UI/audio only. Ownership is written
    // server-side by the Twilio-signed answer callback and OBSERVED by the post-answer watch
    // (calls.agent_id = my uid is the only confirmation; a lost race tears down with no writes).
    endStateProcessedRef.current = false;
    recordingStartedRef.current = false;
    activeLeadIdRef.current = null;
    isDialingRef.current = true;

    try {
      await twilioAnswerCall(call, { rtcConstraints: VOICE_MIC_CAPTURE });
      try {
        call.mute(false);
      } catch {
        /* ignore */
      }
      attachRemoteAudio(call);
      try {
        remoteAudioRef.current?.play?.().catch(() => {});
      } catch {
        /* ignore */
      }
    } catch (err: unknown) {
      console.error("[TwilioContext] answer() failed:", err);
      toast.error(err instanceof Error ? err.message : "Could not answer the call.");
      isDialingRef.current = false;
    }
  }, [attachRemoteAudio]);

  const rejectIncomingCall = useCallback(() => {
    if (callStateRef.current !== "incoming") return;
    hangUp();
  }, [hangUp]);

  // Ring timeout: outbound stays `active` right after Voice.js `accept` while PSTN still rings.
  // Effect deps are `outboundRingSessionId` only so dialing→active does not reset the timer.
  // Skip hangup when `getCallStatus() === "open"` (callee answered) — use TwiML `<Dial answerOnBridge="true">`.
  useEffect(() => {
    if (!outboundRingSessionId) return;

    const rawLimit = latestRingTimeoutRef.current;
    const limitSec = Math.max(1, Math.min(600, Number.isFinite(rawLimit) ? rawLimit : 25));
    const startedAt = outboundRingStartedAtRef.current || Date.now();
    let fired = false;

    console.log(`[RingTimeout] Watchdog started for ${limitSec}s (session ${outboundRingSessionId})`);

    const iv = window.setInterval(() => {
      if (fired) return;

      const twilioCall = callRef.current as TwilioCall | null;
      if (twilioCall && isVoiceSdkInboundDirection(getCallDirection(twilioCall))) {
        return;
      }

      const stillOutboundRingPhase =
        lastCallLogDirectionRef.current === "outbound" &&
        (callStateRef.current === "dialing" || callStateRef.current === "active");
      if (!stillOutboundRingPhase) {
        window.clearInterval(iv);
        if (outboundRingTimerRef.current === iv) outboundRingTimerRef.current = null;
        return;
      }

      if (twilioCall && !isVoiceSdkInboundDirection(getCallDirection(twilioCall))) {
        try {
          if (getCallStatus(twilioCall) === "open") {
            window.clearInterval(iv);
            if (outboundRingTimerRef.current === iv) outboundRingTimerRef.current = null;
            return;
          }
        } catch {
          /* ignore */
        }
      }

      const elapsedSec = (Date.now() - startedAt) / 1000;
      if (elapsedSec < limitSec) return;

      if (fired) return;
      fired = true;
      window.clearInterval(iv);
      if (outboundRingTimerRef.current === iv) outboundRingTimerRef.current = null;

      const limitAtFire = limitSec;
      const ringPolicyAtFire = latestRingTimeoutRef.current;

      void (async () => {
        const snapCall = callRef.current as TwilioCall | null;
        const stillOut =
          lastCallLogDirectionRef.current === "outbound" &&
          (callStateRef.current === "dialing" || callStateRef.current === "active");
        if (!stillOut) return;
        if (
          snapCall &&
          !isVoiceSdkInboundDirection(getCallDirection(snapCall)) &&
          getCallStatus(snapCall) === "open"
        ) {
          console.log("[RingTimeout] Skip hangup — Voice.js call status is open (callee answered).", {
            callId: activeCallIdRef.current,
            limitSec: limitAtFire,
            ringTimeoutRef: ringPolicyAtFire,
          });
          return;
        }

        console.log(`[RingTimeout] ${limitAtFire}s elapsed — forcing teardown.`, {
          callId: activeCallIdRef.current,
          controlId: activeCallControlIdRef.current,
          limitSec: limitAtFire,
          ringTimeoutRef: ringPolicyAtFire,
        });

        try {
          twilioHangUpAll();
        } catch {
          /* ignore */
        }
        const snap = callRef.current as TwilioCall | null;
        if (snap) {
          try {
            snap.disconnect();
          } catch (e) {
            console.warn("[RingTimeout] Call.disconnect() error:", e);
          }
        }

        if (!dialerRingSessionActiveRef.current) {
          toast.info(`Call timed out after ${limitAtFire}s without answer.`);
        }
        hangUpRef.current();
      })();
    }, 400);

    outboundRingTimerRef.current = iv;

    return () => {
      window.clearInterval(iv);
      if (outboundRingTimerRef.current === iv) {
        outboundRingTimerRef.current = null;
      }
    };
  }, [outboundRingSessionId]);

  const toggleMute = useCallback(() => {
    const call = callRef.current as TwilioCall | null;
    if (!call) return;
    try {
      const next = !call.isMuted();
      call.mute(next);
      setIsMuted(next);
    } catch (err) {
      console.warn("[TwilioContext] toggleMute failed:", err);
    }
  }, []);

  const toggleHold = useCallback(() => {
    setIsOnHold((h) => !h);
  }, []);

  const queryStickyOutboundCaller = useCallback(async (cid: string) => {
    try {
      const { data, error } = await supabase
        .from("calls")
        .select("caller_id_used, duration")
        .eq("contact_id", cid)
        .in("direction", [...OUTBOUND_CALL_DIRECTIONS])
        .not("caller_id_used", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error || !data?.caller_id_used) return null;
      return {
        caller_id_used: data.caller_id_used,
        duration_sec: typeof data.duration === "number" ? data.duration : 0,
      };
    } catch (e) {
      console.warn("[TwilioContext] queryStickyOutboundCaller:", e);
      return null;
    }
  }, []);

  const numberModesRef = useRef<{ org: string; expires: number; guarded: boolean } | null>(null);
  const getSmartCallerId = useCallback(
    async (
      contactPhone: string,
      contactId?: string | null,
      opts?: SmartCallerIdOptions,
    ): Promise<string> => {
      // Preview/selection is pure; usage is stamped only after device.connect().
      let modes = numberModesRef.current;
      if (!modes || modes.org !== organizationId || modes.expires < Date.now()) {
        const result = await supabase.rpc("contact_number_modes");
        if (result.error || !result.data || typeof result.data !== "object" || Array.isArray(result.data) || !("voice" in result.data)) throw numberError(result.error);
        modes = { org: organizationId ?? "", expires: Date.now() + 15000, guarded: result.data.voice === "enforced" || result.data.voice === "guard_only" };
        numberModesRef.current = modes;
      }

      if (modes.guarded && contactId && opts?.contactType) {
        const view = await previewContactNumbers(contactId, opts.contactType);
        const explicitPersonal = availableNumbers.find(n => n.phone_number === selectedCallerNumber && n.assignment_type === "personal" && n.assigned_to === authUserId);
        if (!explicitPersonal && (view.voice.state !== "unassigned" || view.history === "needs_review" || view.sms.state === "established")) {
          if (view.voice.readiness !== "ready" || view.voice.state === "needs_review" || view.history === "needs_review") throw new Error("This contact’s calling number needs review.");
          return view.voice.number ?? "";
        }
      }

      // Manual override is honored ONLY if the user is still allowed to use that number
      // (Agency, or their own Personal). A stale/ineligible voice_manual_caller_id is cleared
      // and we fall through to automatic Agency selection. (Pass 2)
      if (selectedCallerNumber) {
        const manualRow = findAllowedCallerId(
          availableNumbers as CallerIdPhoneRow[],
          selectedCallerNumber,
          authUserId,
        );
        if (manualRow) {
          return selectedCallerNumber;
        }
        console.warn("[caller-id] Clearing ineligible manual caller ID:", selectedCallerNumber);
        setSelectedCallerNumber("");
        try {
          localStorage.removeItem("voice_manual_caller_id");
        } catch {
          /* ignore */
        }
      }

      const localPresenceEnabled =
        opts?.localPresenceEnabled !== undefined
          ? opts.localPresenceEnabled
          : orgLocalPresenceEnabled;

      // When a campaign number group is active, never leak the org default past the group
      // restriction — the only safe fallback is a group-eligible Agency number (in callerIdPool).
      const groupActive = callerIdCampaignGroupId != null;

      const chosen = await selectOutboundCallerId(
        {
          destinationPhone: contactPhone,
          contactId: contactId ?? null,
          phones: callerIdPool,
          localPresenceEnabled,
          defaultFallback: groupActive ? "" : defaultCallerNumber,
          didLastUsedAt: didLastUsedAtRef.current,
          now: Date.now(),
          stickyMinDurationSec: CALLER_ID_STICKY_MIN_DURATION_SEC,
        },
        {
          queryStickyCaller: modes.guarded ? async () => null : queryStickyOutboundCaller,
          getStateByAreaCode,
        },
      );

      return chosen;
    },
    [
      organizationId,
      selectedCallerNumber,
      availableNumbers,
      authUserId,
      callerIdCampaignGroupId,
      callerIdPool,
      defaultCallerNumber,
      orgLocalPresenceEnabled,
      queryStickyOutboundCaller,
    ],
  );

  const wireTwilioCall = useCallback(
    (call: TwilioCall, notification?: unknown) => {
      // C5: a call arriving inside the previous call's 200ms deferred cosmetic reset must not be
      // wiped by that stale timeout (it would idle the state, null callRef, and clear the new
      // ring's af_call_row_id). Cancel it and finish the superseded call's display reset NOW.
      if (endResetRef.current) {
        clearTimeout(endResetRef.current);
        endResetRef.current = null;
        setIsMuted(false);
        setIsOnHold(false);
        clearIncomingDisplay();
      }
      callRef.current = call;
      setCurrentCall(call);
      try {
        const sid = getCallSid(call) ?? "";
        Object.defineProperty(call, "id", { value: sid, configurable: true, enumerable: false });
        Object.defineProperty(call, "callControlId", { value: sid, configurable: true, enumerable: false });
      } catch {
        /* ignore */
      }

      const syncIdsToRow = () => {
        // §1.3: never SID-re-home inbound rows — twilio_call_sid stays the parent PSTN SID and
        // provider_session_id is written exactly once by the claim CAS.
        if (!shouldSyncIdsToRow(isVoiceSdkInboundDirection(getCallDirection(call)))) return;
        const rowId = activeCallIdRef.current;
        const sid = getCallSid(call) ?? "";
        if (!rowId || !sid || callIdsDbSyncedRef.current) return;
        callIdsDbSyncedRef.current = true;
        activeCallControlIdRef.current = sid;
        void supabase
          .from("calls")
          .update({
            twilio_call_sid: sid,
            provider_session_id: sid,
            updated_at: new Date().toISOString(),
          } as Record<string, unknown>)
          .eq("id", rowId)
          .then(({ error: syncErr }) => {
            if (syncErr) {
              callIdsDbSyncedRef.current = false;
              console.warn("[TwilioContext] Failed to sync CallSid to calls row:", syncErr.message);
            }
          });
      };

      const finalizeEnded = () => {
        if (endStateProcessedRef.current) return;
        endStateProcessedRef.current = true;
        outboundRingStartedAtRef.current = 0;
        setOutboundRingSessionId(null);
        if (outboundRingTimerRef.current != null) {
          window.clearInterval(outboundRingTimerRef.current);
          outboundRingTimerRef.current = null;
        }
        setCallState("ended");
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const recordingCallId = activeCallIdRef.current;
        const orgForUpload = (profile as { organization_id?: string | null })?.organization_id || organizationId;
        stopAndUploadBrowserRecording(recordingCallId, orgForUpload, "finalizeEnded");
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((track) => track.stop());
          mediaStreamRef.current = null;
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = null;
        }
        void finalizeCallRecord(callDurationRef.current);
        if (endResetRef.current) {
          clearTimeout(endResetRef.current);
          endResetRef.current = null;
        }
        endResetRef.current = setTimeout(() => {
          endResetRef.current = null;
          setCurrentCall(null);
          setCallState("idle");
          setIsMuted(false);
          setIsOnHold(false);
          callRef.current = null;
          clearIncomingDisplay();
        }, 200);
      };

      // P17 (§8.2): the agent-perceived ring = Device `incoming` → cancel/answer/reject, reported to the
      // presence row (`ring:<ms>:<outcome>`) and the diagnostics card; never used to change routing.
      const noteRingMeasurement = (outcome: "cancel" | "answered" | "rejected") => {
        const started = incomingRingStartedAtRef.current;
        incomingRingStartedAtRef.current = null;
        if (started === null || !isVoiceSdkInboundDirection(getCallDirection(call))) return;
        getPhonePresence().noteRing(Date.now() - started, outcome);
      };

      call.on("ringing", () => {
        if (!isVoiceSdkInboundDirection(getCallDirection(call))) {
          callStateRef.current = "dialing";
          setCallState("dialing");
        }
      });

      call.on("accept", () => {
        // Do not clear outboundRingTimerRef here — Voice.js "accept" is browser media up, not PSTN answer;
        // the ring watchdog clears itself when getCallStatus() === "open" or on timeout.
        if (!isVoiceSdkInboundDirection(getCallDirection(call))) {
          outboundRemoteAnsweredRef.current = true;
        } else {
          noteRingMeasurement("answered");
        }
        try {
          call.mute?.(false);
        } catch {
          /* ignore */
        }
        callStateRef.current = "active";
        setCallState("active");
        if (!timerRef.current) {
          timerRef.current = setInterval(() => setCallDuration((d) => d + 1), 1000);
        }
        attachRemoteAudio(call);
        syncIdsToRow();
        if (
          !recordingStartedRef.current &&
          shouldStartBrowserRecording(isVoiceSdkInboundDirection(getCallDirection(call)))
        ) {
          recordingStartedRef.current = true;
          const rowId = activeCallIdRef.current ?? "";
          const orgForRec =
            (profile as { organization_id?: string | null })?.organization_id || organizationId || "";
          const micSnap = mediaStreamRef.current;
          const callSnap = call;
          setTimeout(() => {
            void (async () => {
              if (!rowId || !orgForRec) return;
              const { data: ps, error: recPolicyErr } = await supabase
                .from("phone_settings")
                .select("recording_enabled")
                .eq("organization_id", orgForRec)
                .maybeSingle();
              if (recPolicyErr) {
                console.warn("[TwilioContext] recording_enabled lookup failed:", recPolicyErr.message);
              }
              if (!isCallRecordingEnabledDb(ps?.recording_enabled as boolean | null | undefined)) {
                return;
              }
              let remoteStream: MediaStream | null = null;
              try {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const mh = (callSnap as any)?._mediaHandler;
                remoteStream = mh?._remoteStream || mh?.pcStream || null;

                if (!remoteStream || remoteStream.getAudioTracks().length === 0) {
                  const pc = mh?.version?.pc as RTCPeerConnection | null | undefined;
                  if (pc && typeof pc.getReceivers === "function") {
                    const audioTracks = pc
                      .getReceivers()
                      .filter((r) => r.track?.kind === "audio" && r.track?.readyState === "live")
                      .map((r) => r.track);
                    if (audioTracks.length > 0) {
                      remoteStream = new MediaStream(audioTracks);
                    }
                  }
                }

                console.log(
                  "[TwilioContext] Remote stream for recording:",
                  remoteStream ? `${remoteStream.getAudioTracks().length} audio tracks` : "none",
                );
              } catch {
                /* ignore — SDK may restrict access */
              }
              await startBrowserCallRecording(rowId, orgForRec, {
                agentMicStream: micSnap,
                remoteStream,
              });
            })();
          }, 1000);
        }
      });

      call.on("disconnect", () => {
        finalizeEnded();
      });

      call.on("cancel", () => {
        noteRingMeasurement("cancel");
        finalizeEnded();
      });

      call.on("reject", () => {
        noteRingMeasurement("rejected");
        finalizeEnded();
      });

      call.on("error", (err: { message?: string }) => {
        console.warn("[TwilioContext] Call error:", err);
        finalizeEnded();
      });

      if (isVoiceSdkInboundDirection(getCallDirection(call))) {
        lastCallLogDirectionRef.current = "inbound";
        setLastCallDirection("inbound");
        const sid = getCallSid(call) ?? "";
        inboundSdkSessionIdRef.current = sid;
        // R13: the server-issued exact row id rides TwiML <Parameter name="af_call_row_id"> into
        // Voice SDK call.customParameters. It keys every identity read; no fallback key exists.
        inboundCallRowIdRef.current = extractAfCallRowId(
          (call as { customParameters?: Map<string, string> }).customParameters,
        );
        lastInboundNotificationRef.current = notification;
        const fromParam = String(call.parameters?.From ?? "").trim();
        const { number, name } = extractIncomingCallerDisplay(
          { options: { remoteCallerNumber: fromParam }, remoteCallerNumber: fromParam },
          notification,
          inboundCallerExcludeRef.current,
        );
        setIncomingCallerNumber(number || fromParam);
        setIncomingCallerName(name);
        endStateProcessedRef.current = false;
        incomingRingStartedAtRef.current = Date.now();   // P17: agent-perceived ring starts now
        setCallState("incoming");
      } else {
        outboundRemoteAnsweredRef.current = false;
        callStateRef.current = "dialing";
        setCallState("dialing");
      }
    },
    [
      attachRemoteAudio,
      clearIncomingDisplay,
      finalizeCallRecord,
      organizationId,
      profile?.organization_id,
      stopAndUploadBrowserRecording,
    ],
  );

  const getLifecycle = useCallback((): DeviceLifecycle<Device> => {
    if (lifecycleRef.current) return lifecycleRef.current;
    const isCallLiveNow = () =>
      callStateRef.current === "incoming" || callStateRef.current === "dialing" ||
      callStateRef.current === "active" || isDialingRef.current;
    const lifecycle = new DeviceLifecycle<Device>(
      {
        init: async (handlers, isLive) => {
          // The microphone stream stays LOCAL until this generation is confirmed live: a permission
          // result that arrives after a sign-out / identity change (or after a newer generation already
          // acquired its own stream) is stopped and never becomes the provider's stream.
          let acquired: MediaStream | null = null;
          try {
            acquired = await navigator.mediaDevices.getUserMedia(VOICE_MIC_CAPTURE);
          } catch {
            /* mic optional at registration */
          }
          // The mic prompt can stay open for seconds: a sign-out / identity change meanwhile makes this
          // generation stale, and the wrapper would otherwise stamp the NEW generation on this work.
          if (!isLive()) {
            stopMediaStream(acquired);
            throw new Error("device init abandoned: generation torn down during the microphone prompt");
          }
          if (isCallLiveNow()) {
            // A call began while the prompt was open (a still-registered Device keeps ringing; the agent
            // may have answered or dialed and now OWNS mediaStreamRef). Release only this attempt's unused
            // stream, touch nothing of the call — not its stream, Device or listeners — and defer the
            // recovery until the call ends.
            stopMediaStream(acquired);
            throw new LifecycleDeferredError("call_started_during_microphone_prompt");
          }
          if (acquired) {
            // A repeated recovery replaces the previous REGISTRATION stream (stopped, never leaked). A
            // stream owned by a call is never touched here: the call-state recheck above guarantees no
            // call is ringing, dialing or active at this point, and the call's own end handler releases
            // its stream.
            const previous = mediaStreamRef.current;
            if (previous && previous !== acquired) stopMediaStream(previous);
            mediaStreamRef.current = acquired;
          }
          clearIncomingCallHandlers();
          subscribeToIncomingCalls((incomingCall) => {
            endStateProcessedRef.current = false;
            recordingStartedRef.current = false;
            twilioCallWirerRef.current(incomingCall);
          });
          return await initTwilioDevice({
            onRegistered: (device) => handlers.onRegistered(device),
            onUnregistered: (device) => handlers.onUnregistered(device),
            onError: (err, device) => handlers.onError(err, device),
            onDeviceChange: (device, lost) => handlers.onDeviceChange(device, lost),
          });
        },
        destroy: () => destroyTwilioDevice(),
        retire: (device) => {
          try { device.destroy(); } catch { /* already retired by the wrapper */ }
        },
        // A ringing, dialing or active call is never interrupted by a (re-)registration.
        isCallLive: isCallLiveNow,
        now: () => Date.now(),
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
        log: (message, meta) => console.log(`[TwilioContext] ${message}`, meta ?? {}),
      },
      {
        onReady: (device) => {
          twilioVoiceOrgIdRef.current = organizationIdRef.current;
          twilioVoiceReadyRef.current = true;
          deviceRef.current = device;
          setStatus("ready");
          setErrorMessage(null);
          console.log("[TwilioContext] Twilio Device registered");
          // Inbound Calling v2: a NEW presence generation per `registered` (§6.2) and the D9 ring
          // outputs (speakers AND headset) applied to THIS Device — the instance the SDK just
          // registered, available during the event (corrective pass, defect 1).
          void getPhonePresence().onRegistered();
          void applyRingtoneOutputs(device);
        },
        onNotReady: (reason) => {
          twilioVoiceReadyRef.current = false;
          if (reason === "unregistered") {
            // Readiness truth (§6.1): an unregistered Device is NOT reachable for inbound calls.
            setStatus((prev) => (prev === "ready" ? "connecting" : prev));
            void getPhonePresence().onUnregistered("unregistered");
          }
          if (reason === "teardown") {
            deviceRef.current = null;
            setStatus((prev) => (prev === "ready" ? "connecting" : prev));
          }
        },
        onError: (err) => {
          console.error("[TwilioContext] Device error:", err);
          setStatus("error");
          setErrorMessage(err.message || "Twilio connection error");
          void getPhonePresence().onError((err.message || "device_error").slice(0, 64));
        },
        // Headset plugged in / removed: the SDK drops lost outputs itself; re-apply the fixed
        // behaviour (ring on every available output) without requiring a settings page to be open.
        onDeviceChange: (device) => { void applyRingtoneOutputs(device); },
        onDeferred: (reason) => console.log("[TwilioContext] Device init deferred until the call ends", { reason }),
      },
    );
    lifecycleRef.current = lifecycle;
    return lifecycle;
  }, []);

  const initializeClient = useCallback(async () => {
    if (!profile) {
      console.log("[TwilioContext] Waiting for profile...");
      return;
    }

    if (!organizationId) {
      console.warn("[TwilioContext] Cannot initialize: User has no organization_id");
      setStatus("error");
      setErrorMessage("Your account is not associated with an organization. Please contact support.");
      return;
    }

    const lifecycle = getLifecycle();
    if (lifecycle.isReady() && twilioVoiceReadyRef.current && twilioVoiceOrgIdRef.current === organizationId) {
      console.log("[TwilioContext] Device already registered; skipping re-initialization.");
      setStatus("ready");
      setErrorMessage(null);
      return;
    }
    const identity = `${authUserId ?? profile.id}:${organizationId}`;
    const outcome = await lifecycle.requestInit(identity, "initializeClient");
    if (outcome === "started" || outcome === "in_flight") {
      // `started` with a previously ready Device means an identity change tore it down: the UI must
      // say "connecting" until the NEW Device registers (a same-identity ready request never gets here).
      setStatus("connecting");
      setErrorMessage(null);
    } else if (outcome === "deferred_live_call") {
      console.log("[TwilioContext] initializeClient deferred — a call is in progress");
    }
  }, [organizationId, profile, authUserId, getLifecycle]);

  // Start WebRTC registration in the background as soon as we have org context (floating dialer no longer pays full cold-start cost).
  useEffect(() => {
    if (!profile || !organizationId) return;
    void initializeClient();
  }, [profile?.id, organizationId, initializeClient]);

  useEffect(() => { twilioCallWirerRef.current = wireTwilioCall; }, [wireTwilioCall]);
  useEffect(() => { profileRef.current = profile; organizationIdRef.current = organizationId ?? null; authUserIdRef.current = authUserId; }, [profile, organizationId, authUserId]);
  useEffect(() => { initializeClientRef.current = initializeClient; }, [initializeClient]);

  // A deferred (same-identity) recovery resumes the moment the call state returns to idle (§6.1).
  useEffect(() => {
    if (callState === "idle") getLifecycle().onCallEnded();
  }, [callState, getLifecycle]);

  // Identity loss (sign-out / user change) is the ONE UI-independent teardown trigger (§6.1).
  const prevAuthUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevAuthUserIdRef.current;
    prevAuthUserIdRef.current = authUserId;
    if (prev && prev !== authUserId) {
      console.log("[TwilioContext] identity changed — provider-owned Device teardown");
      getPhonePresence().reset();
      destroyClientRef.current();
    }
  }, [authUserId]);

  // Presence keepalive on pagehide/beforeunload; refresh on visible/online (§6.2).
  useEffect(() => installPhonePresenceWindowHooks(getPhonePresence()), []);

  /**
   * Inbound Calling v2 §6.1 — PROVIDER-OWNED teardown. Reached only from identity loss (sign-out /
   * user change, effect above); no UI surface calls it any more, so closing the floating dialer or
   * ending a dialing session never unregisters the Device (D1). The coordinator's teardown bumps the
   * lifecycle generation, so an initialization still in flight (token fetch, register) fails closed
   * and a Device that finishes late is retired instead of registered for nobody.
   */
  const destroyClient = useCallback(() => {
    closeIncomingDesktopNotification();
    twilioVoiceOrgIdRef.current = null;
    twilioVoiceReadyRef.current = false;
    twilioHangUpAll();
    void getPhonePresence().onUnregistered("destroy");
    void getLifecycle().teardown("logout");
    deviceRef.current = null;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (endResetRef.current) {
      clearTimeout(endResetRef.current);
      endResetRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    callRef.current = null;
    endStateProcessedRef.current = false;
    setStatus("idle");
    setErrorMessage(null);
    setCurrentCall(null);
    setCallState("idle");
    setCallDuration(0);
    setIsMuted(false);
    setIsOnHold(false);
    clearIncomingDisplay();
  }, [clearIncomingDisplay, getLifecycle]);
  useEffect(() => { destroyClientRef.current = destroyClient; }, [destroyClient]);

  useEffect(() => {
    const onLeave = () => {
      twilioHangUpAll();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("beforeunload", onLeave);
      return () => window.removeEventListener("beforeunload", onLeave);
    }
  }, []);

  // Call duration timer — start when active, stop otherwise
  useEffect(() => {
    if (callState === "dialing") {
      setCallDuration(0);
      timerRef.current = setInterval(() => {
        setCallDuration((d) => d + 1);
      }, 1000);
    } else if (callState === "ended" && timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, [callState]);

  // Standard UUID string shape (any version) — Postgres accepts v1–v5; a v4-only
  // regex was dropping valid lead IDs so `contact_id` stayed null and history/recordings never linked.
  const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const isValidUUID = (val?: string | null): val is string => !!val && UUID_REGEX.test(val);

  const makeCall = useCallback(async (destinationNumber: string, callerNumber?: string, opts?: MakeCallOptions): Promise<string | undefined> => {
    if (isDialingRef.current) {
      console.warn("[TwilioContext] makeCall blocked — already dialing (execution lock).");
      toast.error("A call is already starting. Please wait.");
      return undefined;
    }

    if (
      callStateRef.current === "incoming" ||
      callStateRef.current === "active" ||
      callStateRef.current === "dialing"
    ) {
      toast.error("Finish or decline the current call before placing another.");
      return undefined;
    }

    // Authoritative gate: SIP registration complete (avoids races where UI shows Ready too early).
    if (!twilioVoiceReadyRef.current) {
      const msg =
        status === "connecting"
          ? "Phone is still connecting. Wait until the dialer shows Ready."
          : "Phone is not connected yet. Wait a few seconds or tap retry in the dialer header.";
      console.warn("[TwilioContext] makeCall blocked — SIP not registered. Status:", status);
      toast.error(msg);
      return undefined;
    }

    if (!getTwilioDevice()) {
      console.warn("[TwilioContext] makeCall blocked — no Twilio Device instance.");
      toast.error("Phone connection is not available. Open the dialer to reconnect.");
      return undefined;
    }

    if (status !== "ready") {
      const msg =
        status === "connecting"
          ? "Phone is still connecting, please wait."
          : "Dialer is not connected. Check your credentials in Settings.";
      console.warn("Voice client not ready, cannot make call. Status:", status);
      toast.error(msg);
      return undefined;
    }

    const assertAttemptCurrent = () => {
      if (opts?.isAttemptCurrent?.() === false) throw new Error("The selected lead changed. Call was not started.");
    };
    // Reserve before auth/microphone/DNC awaits, not after them.
    isDialingRef.current = true;
    let attemptedCallId: string | null = null;
    let connectInvoked = false;
    try {
    assertAttemptCurrent();
    endStateProcessedRef.current = false;

    const { data: { session: existing }, error: getErr } = await supabase.auth.getSession();
    const nowSec = Math.floor(Date.now() / 1000);
    const exp = existing?.expires_at;
    const stale =
      getErr ||
      !existing?.access_token ||
      (typeof exp === "number" && exp - nowSec < 120);

    let session = existing;
    if (stale) {
      const { data: { session: refreshed }, error: refreshErr } = await supabase.auth.refreshSession();
      if (!refreshed?.access_token || refreshErr) {
        console.warn("[TwilioContext] Call blocked: No active auth session.", refreshErr || getErr);
        toast.error("Authentication error: Session invalid or expired. Please log in to make calls.");
        return undefined;
      }
      session = refreshed;
    }

    if (!session?.access_token) {
      console.warn("[TwilioContext] Call blocked: No active session after refresh check.");
      toast.error("Authentication error: Session invalid or expired. Please log in to make calls.");
      return undefined;
    }

    assertAttemptCurrent();
    const orgIdClaim = session.user.app_metadata?.organization_id;
    if (!orgIdClaim) {
      toast.error("Security Block: No Valid Organization Token.");
      return undefined;
    }

    if (!profile?.id) {
      toast.error("Your profile is still loading. Try again in a moment.");
      return undefined;
    }

    try {
      mediaStreamRef.current = await navigator.mediaDevices.getUserMedia(VOICE_MIC_CAPTURE);
    } catch (err) {
      console.error("Microphone unavailable:", err);
      const name = err && typeof err === "object" && "name" in err ? String(err.name) : "";
      const message = name === "NotFoundError" || name === "DevicesNotFoundError"
        ? "No microphone was found. Connect your headset and retry the phone connection."
        : name === "NotReadableError" || name === "TrackStartError"
          ? "The microphone is busy or unavailable. Close other audio apps and retry the phone connection."
          : "Microphone access is required. Allow it in your browser, then retry the phone connection.";
      setStatus("error");
      setErrorMessage(message);
      toast.error(message);
      return undefined;
    }

    assertAttemptCurrent();
    lastCallLogDirectionRef.current = "outbound";
    setLastCallDirection("outbound");

    try {
      setInboundClaimedCallRowId(null);
      activeLeadIdRef.current = isValidUUID(opts?.contactId) ? opts!.contactId! : null;
      outboundRemoteAnsweredRef.current = false;
      setIsMuted(false);
      setIsOnHold(false);
      setConnectionDropped(false);

      // ── FINAL CALLER-ID VALIDATION (Pass 2) ──
      // Last guard before a call row is inserted and Twilio dials. Defends against stale
      // localStorage, stale UI state, and future UI bugs. On failure: no call row, no Twilio
      // call — the throw is caught below, which resets state and releases isDialingRef cleanly.
      const groupActive = callerIdCampaignGroupId != null;
      let callerIdUsed = callerNumber || (groupActive ? "" : defaultCallerNumber);
      const attemptId = crypto.randomUUID();
      const callContactType = opts?.contactType || (opts?.campaignId ? "lead" : null);
      const explicitPersonal = selectedCallerNumber === callerIdUsed ? availableNumbers.find(n => n.phone_number === callerIdUsed && n.assignment_type === "personal" && n.assigned_to === authUserId) : undefined;
      const bound = await authorizeContactCall({ attemptId, contactId: isValidUUID(opts?.contactId) ? opts!.contactId! : null,
        type: callContactType, phone: toE164(destinationNumber), candidate: callerIdUsed,
        campaignId: opts?.campaignId, memberId: opts?.campaignLeadId, overrideId: opts?.oneCallNumberId ?? explicitPersonal?.id });
      assertAttemptCurrent();
      if (bound.enabled && bound.number) callerIdUsed = bound.number;
      if (opts?.expectedCallerNumber !== undefined &&
        (!normalizePhoneNumber(opts.expectedCallerNumber) || normalizePhoneNumber(callerIdUsed) !== normalizePhoneNumber(opts.expectedCallerNumber))) {
        throw new Error("The FROM number changed. Review it before calling.");
      }
      const callerIdBlockMsg =
        "No eligible outbound caller ID is available for this campaign. Check Phone Number settings.";
      if (!callerIdUsed) {
        throw new Error(callerIdBlockMsg);
      }
      // Must be an org number this user is allowed to use: Agency, or their own Personal.
      const allowedRow = findAllowedCallerId(
        availableNumbers as CallerIdPhoneRow[],
        callerIdUsed,
        authUserId,
      );
      if (!allowedRow) {
        console.warn(
          "[caller-id] Blocked outbound — caller ID not allowed for this user:",
          callerIdUsed,
        );
        throw new Error(callerIdBlockMsg);
      }
      // With an active campaign group, an Agency number must belong to the group-eligible pool;
      // the user's own Personal number is still allowed for a manual individual call.
      if (groupActive) {
        const isOwnPersonal = (allowedRow.assignment_type ?? "agency") === "personal";
        const inGroupPool = callerIdPool.some(
          (p: { phone_number?: string }) => p.phone_number === callerIdUsed,
        );
        if (!isOwnPersonal && !inGroupPool) {
          console.warn(
            "[caller-id] Blocked outbound — Agency caller ID not in the campaign group pool:",
            callerIdUsed,
          );
          throw new Error(callerIdBlockMsg);
        }
      }

      const destination = toE164(destinationNumber);
      const dnc = await checkDNC(destination, organizationId, opts?.campaignLeadId);
      assertAttemptCurrent();
      if (dnc.blocked) throw new Error("This number is on the agency DNC list. Call was not started.");
      // An identity change during verification invalidates this outbound attempt.
      if (authUserIdRef.current !== session.user.id || organizationIdRef.current !== organizationId) {
        throw new Error("Your session changed. Call was not started.");
      }
      callStateRef.current = "dialing";
      setCallState("dialing");
      // A deliberate attempt owns one client UUID; an ambiguous insert response resolves this same row.
      attemptedCallId = attemptId;
      // ── SINGLE CALL RECORD CREATION ──
      let { data: callRecord, error: callError } = await (supabase as any)
        .from('calls')
        .insert({
          id: attemptId, attempt_id: attemptId,
          contact_id: isValidUUID(opts?.contactId) ? opts!.contactId : null,
          organization_id: organizationId,
          agent_id: profile.id,
          campaign_id: opts?.campaignId || null,
          campaign_lead_id: opts?.campaignLeadId || null,
          // `calls.contact_name` is a permanent SNAPSHOT, so placeholder debris written here
          // can never be corrected by fixing the contact later. sanitizeContactName is a pure,
          // synchronous string filter (no DB lookup, nothing added to the hot dial path) that
          // drops only the exact lowercase `undefined`/`null` tokens a template literal emits;
          // a real name — including the surname "Null" — passes through untouched. The identity
          // itself is fixed upstream at the contact-model boundary; this is the last guard.
          contact_name: sanitizeContactName(opts?.contactName) || null,
          contact_phone: destination,
          contact_type: callContactType,
          status: 'ringing',
          direction: 'outbound',
          caller_id_used: callerIdUsed,
          started_at: new Date().toISOString(),
        })
        .select('id')
        .maybeSingle();

      if (callError || !callRecord) {
        const recovered = await supabase.from("calls").select("id").eq("id", attemptId)
          .eq("organization_id", organizationId).eq("agent_id", profile.id).maybeSingle();
        if (!recovered.error && recovered.data) { callRecord = recovered.data; callError = null; }
      }
      if (authUserIdRef.current !== session.user.id || organizationIdRef.current !== organizationId) throw new Error("Your session changed. Call was not started.");
      assertAttemptCurrent();
      if (callError) throw new Error(`Failed to create call record: ${callError.message}`);
      if (!callRecord) throw new Error("Failed to create call record: no data returned");

      activeCallIdRef.current = callRecord.id;
      activeCallControlIdRef.current = null;
      callIdsDbSyncedRef.current = false;
      recordingStartedRef.current = false;

      const applyOutboundRingTimeout = opts?.applyOutboundRingTimeout !== false;
      if (applyOutboundRingTimeout) {
        outboundRingStartedAtRef.current = Date.now();
        setOutboundRingSessionId(callRecord.id);
      } else {
        outboundRingStartedAtRef.current = 0;
        setOutboundRingSessionId(null);
      }

      if (!getTwilioDevice()) {
        throw new Error("Twilio Device is not ready. Wait for Ready status and try again.");
      }

      console.log("[TwilioContext] Initiating outbound Twilio Voice call:", {
        to: toE164(destinationNumber),
        from: toE164(callerIdUsed),
        callId: callRecord.id,
      });

      assertAttemptCurrent();
      connectInvoked = true;
      const call = await twilioMakeCall({
        to: toE164(destinationNumber),
        callerId: toE164(callerIdUsed),
        callRowId: callRecord.id,
        orgId: organizationId as string,
      });

      didLastUsedAtRef.current.set(callerIdUsed, Date.now());
      wireTwilioCall(call);

      void supabase
        .rpc("increment_phone_number_daily_usage", { p_phone_e164: callerIdUsed })
        .then(({ error: incErr }) => {
          if (incErr) {
            console.warn("[TwilioContext] increment_phone_number_daily_usage:", incErr.message);
          }
        });

      setAvailableNumbers((prev) =>
        prev.map((n) =>
          n.phone_number === callerIdUsed
            ? { ...n, daily_call_count: (n.daily_call_count ?? 0) + 1 }
            : n,
        ),
      );

      return callRecord.id;
    } catch (err: any) {
      let failureMessage = connectInvoked
        ? "Dialing could not be confirmed. Check call history before retrying."
        : (err.message || "Failed to start call");
      if (attemptedCallId) {
        try {
          const { error } = await (supabase as any).rpc("record_dialer_dispatch_failure", {
            p_call_id: attemptedCallId, p_reason: connectInvoked ? "unconfirmed" : "not_sent",
          });
          if (error) failureMessage += " Call status could not be saved.";
        } catch { failureMessage += " Call status could not be saved."; }
        if (activeCallIdRef.current === attemptedCallId) activeCallIdRef.current = null;
      }
      console.error("Failed to start call:", err);
      toast.error(failureMessage);
      outboundRemoteAnsweredRef.current = false;
      outboundRingStartedAtRef.current = 0;
      setOutboundRingSessionId(null);
      callStateRef.current = "idle";
      setCallState("idle");
      isDialingRef.current = false;
      return undefined;
    }
    // isDialingRef stays true until the call ends (released in useEffect on idle/ended).
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Call was not started.");
      return undefined;
    } finally {
      if (!["dialing", "active"].includes(callStateRef.current)) {
        isDialingRef.current = false;
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
    }
  }, [status, selectedCallerNumber, defaultCallerNumber, callerIdCampaignGroupId, availableNumbers, callerIdPool, authUserId, attachRemoteAudio, organizationId, profile?.id, wireTwilioCall]);


  // Network resilience: Auto-reconnect if internet blips
  useEffect(() => {
    const handleOnline = () => {
      console.log("[TwilioContext] Network restored. Re-initializing client...");
      setConnectionDropped(false);
      if (status === "error" || !deviceRef.current || !twilioVoiceReadyRef.current) {
         // Add a tiny delay to ensure socket is actually ready (readiness truth: React status alone is not proof).
         // The queued callback must not act on a STALE closure: a sign-out or identity change during the
         // delay invalidates it (identity snapshot re-checked at fire time; the latest initializeClient runs).
         const snapshot = { user: authUserIdRef.current, org: organizationIdRef.current };
         setTimeout(() => {
           if (!snapshot.user || authUserIdRef.current !== snapshot.user || organizationIdRef.current !== snapshot.org) {
             console.log("[TwilioContext] queued online re-initialization dropped — identity changed meanwhile");
             return;
           }
           void initializeClientRef.current();
         }, 1000);
      }
    };
    
    const handleOffline = () => {
       console.warn("[TwilioContext] Network connectivity lost.");
       setStatus("error");
       setErrorMessage("Internet connection lost. Call may have dropped. Waiting to reconnect...");
       // Instead of calling hangUp() which bypasses wrap-up, transition to "ended" state.
       // This forces the DialerPage wrap-up phase so the agent can log the drop.
       if (callState === "active" || callState === "dialing" || callState === "incoming") {
         setConnectionDropped(true);
         setCallState("ended");
         setIdentifiedContact(null);
         inboundSdkSessionIdRef.current = "";
         inboundCallRowIdRef.current = null;
         // Clean up local WebRTC state without triggering full hangUp flow
         if (callRef.current) {
           try {
             twilioHangUp(callRef.current as TwilioCall);
           } catch {
             /* connection already lost */
           }
           callRef.current = null;
         }
         if (timerRef.current) {
           clearInterval(timerRef.current);
           timerRef.current = null;
         }
       }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
      return () => {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
      };
    }
  }, [status, callState, initializeClient]);

  const isReady = status === "ready";

  return (
    <TwilioVoiceReactContext.Provider
      value={{
        status,
        errorMessage,
        currentCall,
        callState,
        callDuration,
        isMuted,
        isOnHold,
        defaultCallerNumber,
        isReady,
        ringTimeout,
        applyDialSessionRingTimeout,
        orphanCall,
        connectionDropped,
        incomingCallerNumber,
        incomingCallerName,
        crmContactName,
        identifiedContact,
        inboundClaimedCallRowId: callState === "active" && lastCallDirection === "inbound"
          && inboundClaimedCallRowId === extractAfCallRowId(currentCall?.customParameters)
          ? inboundClaimedCallRowId : null,
        lastCallDirection,
        availableNumbers,
        selectedCallerNumber,
        setSelectedCallerNumber,
        getSmartCallerId,
        setCallerIdCampaignGroupId,
        makeCall,
        hangUp,
        answerIncomingCall,
        rejectIncomingCall,
        hangUpOrphan,
        dismissOrphanCall,
        toggleMute,
        toggleHold,
        initializeClient,
        destroyClient,
        incomingCallAlerts,
        enableIncomingCallAlerts,
      }}
    >
      <ContactCallerRoutingContext.Provider value={contactCallerRouting}>{children}</ContactCallerRoutingContext.Provider>
    </TwilioVoiceReactContext.Provider>
  );
};
