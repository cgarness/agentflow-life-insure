import { ContactFromNumberControl } from "@/components/contacts/ContactFromNumberControl";
import { ContactNumberControl } from "@/components/contacts/ContactNumberControl";
import { useContactFromNumber } from "@/hooks/useContactFromNumber";
import { useContactNumberAffinity } from "@/hooks/useContactNumberAffinity";
import { filterManualCallerIdOptions } from "@/lib/caller-id-selection";
import { type ContactNumberOption, readinessLabels } from "@/lib/number-affinity";
import { DialerSmsComposer } from "@/components/dialer/DialerSmsComposer";
import { bookingTimes } from "@/lib/appointmentPersistence";
import { useDispositionPersistence } from "@/hooks/useDispositionPersistence";
import { applyPersistedDisposition, verifyOutboundAdmission, type DispositionInput } from "@/lib/dialer-disposition";
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import { formatDistanceToNow } from "date-fns";
import {
  Phone,
  PhoneOff,
  Calendar as CalendarIcon,
  Eye,
  Pencil,
  Activity,
  MessageSquare,
  Mail,
  FileText,
  Loader2,
  Send,
  ChevronDown,
  BarChart3,
  TrendingUp,
  Clock,
  ChevronLeft,
  ChevronRight,
  Users,
  ArrowRight,
  Check,
  X,
  Pause,
  Play,
  AlertTriangle,
  SlidersHorizontal,
  ListFilter,
  SortAsc,
} from "lucide-react";
import { cn, getStatusColorStyle } from "@/lib/utils";
import { isVoiceSdkInboundDirection } from "@/lib/voiceSdkNotificationBranch";
import { getCallStatus, type TwilioCall } from "@/lib/twilio-voice";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganization } from "@/hooks/useOrganization";
import { checkDNC } from "@/utils/dncCheck";
import { useContactCommunicationChannels } from "@/hooks/useContactCommunicationChannels";
import { callBlockReason, resolveManualDialDecision, runGatedCall, type DialIntent } from "@/pages/dialerCallGate";
import { logActivity } from "@/lib/activityLogger";
import { formatPhoneNumber } from "@/utils/phoneUtils";
import { dispositionsSupabaseApi } from "@/lib/supabase-dispositions";
import {
  getCampaignLeads,
  getLeadHistory,
  saveNote,
  saveAppointment,
  getContactCallStats,
} from "@/lib/dialer-api";
import { useTwilio, MakeCallOptions } from "@/contexts/TwilioContext";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { checkCallingHours } from "@/utils/dialerUtils";
import AppointmentModal from "@/components/calendar/AppointmentModal";
import FullScreenContactView from "@/components/contacts/FullScreenContactView";
import ConvertLeadModal from "@/components/contacts/ConvertLeadModal";
import { useCalendar } from "@/contexts/CalendarContext";
import { leadsSupabaseApi } from "@/lib/supabase-contacts";
import { Lead, PipelineStage, DialerDailyStats } from "@/lib/types";
import { upsertDialerStats, getTodayStats, deleteTodayStats, getTrustedTodayDialerStats, resolveUserTimeZone, userLocalDayBounds } from "@/lib/supabase-dialer-stats";
import { Skeleton } from "@/components/ui/skeleton";
import { pipelineSupabaseApi, customFieldsSupabaseApi } from "@/lib/supabase-settings";
import { getContactLocalTime, getContactTimezone } from "@/utils/contactLocalTime";

import DraggableScriptPopup from "@/components/dialer/DraggableScriptPopup";
import {
  sortQueue,
  applyDispositionToQueue,
  queueOrderChanged,
  getLeadTier,
  formatTimeUntil,
  type CampaignLead,
} from "@/lib/queue-manager";
import { normalizeState } from "@/utils/stateUtils";
import { DateInput } from "@/components/shared/DateInput";
import { supabase } from "@/integrations/supabase/client";
import {
  CONTACT_FIELD_LAYOUT_KEY,
  leadLayoutIdsToDialerDescriptors,
  resolveFieldOrder,
} from "@/lib/contactFieldLayout";
import {
  QUEUE_PREVIEW_FIELD_LABELS,
  normalizeQueuePreviewFields,
  type QueuePreviewField,
} from "@/lib/dialer-queue-preview";
import { AnimatePresence } from "framer-motion";
import { useBranding } from "@/contexts/BrandingContext";
import CampaignSelection from "@/components/dialer/CampaignSelection";
import CampaignSettingsModal from "@/components/dialer/CampaignSettingsModal";
import { campaignSettingsSchema, settingsAccessSchema, CAMPAIGN_SETTINGS_COPY } from "@/components/dialer/campaignSettingsSchema";
import { type PickerProfile } from "@/components/dialer/CampaignUserPicker";
import {
  canEditCampaignSettings,
  normalizeSettingsEditPolicy,
  type SettingsEditPolicy,
} from "@/lib/campaign-settings-permissions";
import LeadCard, { CallStatus } from "@/components/dialer/LeadCard";
import TeamOpenLeadDetails from "@/components/dialer/TeamOpenLeadDetails";
import { resolveTeamOpenLeadFields } from "@/lib/dialerLeadFields";
import { computeTeamOpenCallStatus, isInboundActivity } from "@/lib/teamOpenReveal";
import { useTeamOpenDialSession } from "@/hooks/useTeamOpenDialSession";
import {
  canEditTeamOpenLead,
  teamOpenConvertBlock,
  withTeamOpenMasterLead,
} from "@/lib/teamOpenLeadAccess";
import { useTeamOpenMasterLead } from "@/hooks/useTeamOpenMasterLead";
import { useTeamCampaignLeadVisibility } from "@/hooks/useTeamCampaignLeadVisibility";
import { useTeamOpenLeadEdit, type TeamOpenSaved } from "@/hooks/useTeamOpenLeadEdit";
import QueuePanel from "@/components/dialer/QueuePanel";
import QueueExhaustedNotice from "@/components/dialer/QueueExhaustedNotice";
import ClaimRing from "@/components/dialer/ClaimRing";
import { useLeadLock, QueueFilters } from "@/hooks/useLeadLock";
import { useHardClaim } from "@/hooks/useHardClaim";
import { useDialerSession } from "@/hooks/useDialerSession";
import { usePermissions } from "@/hooks/usePermissions";
import { useCampaignSelectionLive } from "@/hooks/useCampaignSelectionLive";
import {
  useDialerCampaignPresence,
  useCampaignAssigneeProfiles,
} from "@/hooks/useDialerCampaignPresence";
import { collectAssigneeIds } from "@/components/dialer/campaignSelectionModel";
import { releaseAllAgentLocks, releaseAllAgentLocksBeacon } from "@/lib/dialer-queue";
import { setDialerSessionMode } from "@/lib/supabase-dialer-sessions";
import { useDialerNavigation, useDialerContactUrl } from "@/hooks/useDialerNavigation";
import { navigationBlockReason } from "@/lib/dialer-navigation";
import { useDialerStateMachine } from "@/hooks/useDialerStateMachine";
import { HistorySkeleton, LeadInfoSkeleton } from "@/components/dialer/DialerSkeletons";
import { DialerHeaderStats } from "@/components/dialer/DialerHeaderStats";
import { ConversationHistory } from "@/components/dialer/ConversationHistory";
import { DialerActions } from "@/components/dialer/DialerActions";
import { MessageTemplatesPickerModal } from "@/components/messaging/MessageTemplatesPickerModal";
import type { MessageTemplateMergeInput } from "@/lib/messageTemplateMerge";
import { emailSupabaseApi, type UserEmailConnection } from "@/lib/supabase-email";
import { isConvertedDisposition, buildDNCDispositionSet, buildContactedDispositionLookup } from "@/lib/report-utils";

/* ─── Types ─── */

interface Disposition {
  id: string;
  name: string;
  color: string;
  requireNotes: boolean;
  minNoteChars: number;
  callbackScheduler: boolean;
  appointmentScheduler: boolean;
  automationTrigger: boolean;
  automationName?: string;
  campaignAction: 'none' | 'remove_from_queue' | 'remove_from_campaign';
  dncAutoAdd: boolean;
  countsAsContacted: boolean;
  pipeline_stage_id?: string | null;
}

interface HistoryItem {
  id: string;
  type: string;
  description: string;
  disposition?: string | null;
  disposition_color?: string | null;
  created_at: string;
  recording_url?: string | null;
  duration?: number | null;
}

/* ─── Dialer Session ─── */

/* ─── Helpers ─── */

function fmtDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function fmtSessionDuration(seconds: number): string {
  if (seconds <= 0) return "00:00:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function historyIcon(type: string) {
  switch (type) {
    case "call":
      return <Phone className="w-3.5 h-3.5 text-muted-foreground" />;
    case "note":
      return <Pencil className="w-3.5 h-3.5 text-muted-foreground" />;
    case "status":
      return <Activity className="w-3.5 h-3.5 text-muted-foreground" />;
    case "sms":
      return <MessageSquare className="w-3.5 h-3.5 text-muted-foreground" />;
    case "email":
      return <Mail className="w-3.5 h-3.5 text-muted-foreground" />;
    default:
      return <Activity className="w-3.5 h-3.5 text-muted-foreground" />;
  }
}

/** 
 * Maps the snake_case lead object from campaign_leads 
 * to the camelCase Lead interface expected by ContactModal 
 */
function mapDialerLeadToContactLead(row: any): Lead {
  if (!row) return {} as Lead;
  // Use lead_id (the reference to the master leads table) as the id 
  // so that ContactModal's onUpdate correctly updates the master record.
  const idValue = row.lead_id || row.id;
  return {
    id: idValue,
    firstName: row.first_name || "",
    lastName: row.last_name || "",
    phone: row.phone || "",
    email: row.email || "",
    state: row.state || "",
    status: row.status || "New",
    leadSource: row.source || "",
    leadScore: row.lead_score ?? 5,
    age: row.age ?? undefined,
    dateOfBirth: row.date_of_birth ?? undefined,
    bestTimeToCall: row.best_time_to_call ?? undefined,
    spouseInfo: row.spouse_info ?? undefined,
    notes: row.notes ?? undefined,
    assignedAgentId: row.claimed_by || row.assigned_agent_id || "",
    lastContactedAt: row.last_contacted_at ?? undefined,
    customFields: row.custom_fields ?? undefined,
    userId: row.user_id || "",
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

const normalizeStatusDisplay = (status: string) => {
  if (!status) return "";
  return status.replace(/AP+PINTMENT/i, "Appointment");
};

const fallbackStatusColors: Record<string, string> = {
  "New": "#3B82F6",
  "New Lead": "#3B82F6",
  "Queued": "#6366F1",
  "Contacted": "#A855F7",
  "Interested": "#EAB308",
  "Follow Up": "#14B8A6",
  "Hot": "#F97316",
  "Not Interested": "#EF4444",
  "Closed Won": "#22C55E",
  "Closed Lost": "#EF4444",
  "Prospect": "#6B7280",
  "Interview": "#EAB308",
  "Licensed": "#3B82F6",
  "Active": "#22C55E",
  "Appointment Set": "#9333EA",
  "APPPINTMENT SET": "#9333EA",
};

const DEFAULT_OUTBOUND_RING_SEC = 25;

/**
 * Stable empty defaults for the dispositions / scripts / lead-stage `useQuery` destructures.
 * A fresh inline `= []` mints a NEW array identity on every render while the query result is
 * `undefined`; the effects that mirror those results into local state have `[queryData]` deps,
 * so a fresh identity re-fires them every render, which churns `dispositions` → the
 * `reconcileTrustedStats` useCallback identity → its mount effect → repeated `getTodayStats`
 * reads and a "Maximum update depth exceeded" render loop. Reusing one frozen module-level
 * constant per query keeps the pre-resolution identity stable so the mirror effects fire only
 * when real data arrives. (See src/pages/__tests__/dialerRenderStability.test.tsx.)
 */
const EMPTY_DISPOSITIONS: Disposition[] = Object.freeze([]) as unknown as Disposition[];
const EMPTY_SCRIPTS: unknown[] = Object.freeze([]) as unknown as unknown[];
const EMPTY_LEAD_STAGES: PipelineStage[] = Object.freeze([]) as unknown as PipelineStage[];

/**
 * Auto-dial pause after each new lead (ms). Dial delay is a SYSTEM STANDARD,
 * not a campaign-level setting — there is intentionally no `campaigns.dial_delay_seconds`
 * column and no UI field. A module constant keeps the value stable so it never
 * churns the `useDialerStateMachine` auto-dial timer effect.
 */
const SYSTEM_AUTO_DIAL_DELAY_MS = 2000;

/** Campaign `ring_timeout_seconds` first, then org `phone_settings.ring_timeout`, then 25s. */
function resolveOutboundRingSeconds(
  campaignRingSeconds: number | null | undefined,
  phoneRingSeconds: number | null | undefined,
): number {
  if (typeof campaignRingSeconds === "number" && !Number.isNaN(campaignRingSeconds) && campaignRingSeconds > 0) {
    return campaignRingSeconds;
  }
  if (typeof phoneRingSeconds === "number" && !Number.isNaN(phoneRingSeconds) && phoneRingSeconds > 0) {
    return phoneRingSeconds;
  }
  return DEFAULT_OUTBOUND_RING_SEC;
}

/* ─── Component ─── */

/**
 * Notify the Team/Open queue metrics panel (QueuePanelLocked) to refetch
 * get_queue_metrics immediately after a queue-state change (claim, Save Only,
 * Save & Next, Skip, advance, lock release, End Session, heartbeat lock lost),
 * so live counts never go stale between 15s polls.
 */
function emitQueueMetricsRefresh(): void {
  try {
    window.dispatchEvent(new CustomEvent("queue-metrics-refresh"));
  } catch {
    /* SSR / no-window — safe to ignore */
  }
}

/* ─── Campaign card stats cache (localStorage) ───
 * Persist the per-campaign state counts so a hard refresh paints the correct
 * numbers on the FIRST render (React Query `initialData`) instead of fetching
 * then filling in. Aggregate counts only — no PII. Namespaced by org + the
 * exact visible-campaign id set so stale/cross-tenant data is never shown. */
type CampaignStateStats = Record<string, { state: string; count: number }[]>;

const CAMPAIGN_STATS_CACHE_PREFIX = "af:dialer:campaignStats:v1:";

function readCampaignStatsCache(
  orgId: string,
  idsKey: string,
): { stats: CampaignStateStats; updatedAt: number } | null {
  try {
    const raw = localStorage.getItem(CAMPAIGN_STATS_CACHE_PREFIX + orgId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      idsKey: string;
      updatedAt: number;
      stats: CampaignStateStats;
    };
    if (parsed.idsKey !== idsKey || !parsed.stats) return null;
    return { stats: parsed.stats, updatedAt: parsed.updatedAt };
  } catch {
    return null;
  }
}

function writeCampaignStatsCache(
  orgId: string,
  idsKey: string,
  stats: CampaignStateStats,
): void {
  try {
    localStorage.setItem(
      CAMPAIGN_STATS_CACHE_PREFIX + orgId,
      JSON.stringify({ idsKey, updatedAt: Date.now(), stats }),
    );
  } catch {
    /* quota / disabled storage — cache is best-effort */
  }
}

// ── Header stat cache (per org/agent/campaign/local-day) ────────────────────
// Lets the header paint last-known TRUSTED totals instantly on return to a
// campaign, then revalidate in the background — no blank skeleton wait. The
// local-day component invalidates yesterday's cache automatically (daily reset).
// v2: Policies Sold by agent-local Sold Date. v1 entries held entry-day totals and are never read.
const HEADER_STATS_CACHE_PREFIX = "af:dialer:headerStats:v2:";

interface CachedHeaderStats {
  updatedAt?: number;
  calls_made: number;
  contacted_calls: number;
  total_talk_seconds: number;
  policies_sold: number;
  closed_session_duration_seconds: number;
}

function headerStatsCacheKey(
  orgId: string,
  agentId: string,
  campaignId: string,
  localDay: string,
): string {
  return `${HEADER_STATS_CACHE_PREFIX}${orgId}:${agentId}:${campaignId}:${localDay}`;
}

function readHeaderStatsCache(
  orgId: string,
  agentId: string,
  campaignId: string,
  localDay: string,
): CachedHeaderStats | null {
  try {
    const raw = localStorage.getItem(headerStatsCacheKey(orgId, agentId, campaignId, localDay));
    if (!raw) return null;
    const value = JSON.parse(raw) as CachedHeaderStats;
    if (!value.updatedAt || [value.calls_made,value.contacted_calls,value.total_talk_seconds,value.policies_sold,value.closed_session_duration_seconds].some(n => !Number.isFinite(n) || n < 0)) return null;
    return value;
  } catch {
    return null;
  }
}

function writeHeaderStatsCache(
  orgId: string,
  agentId: string,
  campaignId: string,
  localDay: string,
  stats: CachedHeaderStats,
): void {
  try {
    localStorage.setItem(
      headerStatsCacheKey(orgId, agentId, campaignId, localDay),
      JSON.stringify({ ...stats, updatedAt: Date.now() }),
    );
  } catch {
    /* quota / disabled storage — cache is best-effort */
  }
}

const TERMINAL_STATUSES = ['DNC', 'Completed', 'Removed', 'removed', 'Failed', 'Closed Won'];

export default function DialerPage() {
  /* --- state --- */
  const { user, profile, isImpersonating } = useAuth();
  const { organizationId } = useOrganization();

  const [searchParams, setSearchParams] = useSearchParams();
  const [fetchingFromUrl, setFetchingFromUrl] = useState(false);
  const navigationGuardRef = useRef<() => string | null>(() => null);
  const {
    campaigns, setCampaigns, campaignsLoading, campaignsVerified, campaignsViewAll, refetchCampaigns,
    selectedCampaignId, setSelectedCampaignId, selectedCampaign,
    sessionStats, setSessionStats,
    activeSessionId, activeSessionCampaignId, sessionStartedAt, sessionElapsedDisplay, setBaseSessionSeconds,
    startServerSession, endServerSession, bestEffortEndServerSession,
  } = useDialerSession(() => !navigationGuardRef.current());

  const hasSelectedCampaign = !!selectedCampaign;
  const selectedCampaignType = selectedCampaign?.type;
  const reloadLockLeadRef = useRef<() => void>(() => {});

  const visibleCampaignIds = useMemo(
    () => campaigns.map((c: { id: string }) => c.id),
    [campaigns],
  );
  const visibleCampaignIdsKey = useMemo(
    () => visibleCampaignIds.slice().sort().join(","),
    [visibleCampaignIds],
  );
  const navigationScope = `${organizationId}:${user?.id}:${selectedCampaignId}`;
  const navigation = useDialerNavigation<any>(navigationScope);
  const { leadQueue, setLeadQueue, currentLead, currentLeadIndex, setCurrentLeadIndex,
    commitQueue, begin: beginTransition, capture: captureVisit, isBusy, getSelection, isAdvancing } = navigation;
  const contactChannels = useContactCommunicationChannels(
    isImpersonating ? undefined : user?.id, organizationId ?? undefined, "lead", currentLead?.lead_id,
    currentLead?.phone, currentLead?.email,
  );
  const scopeRef = useRef(navigationScope); scopeRef.current = navigationScope;
  const queueLoadRef = useRef(0);
  const lockLoadRef = useRef<{ scope: object; promise: Promise<boolean | null> } | null>(null);
  const [callPreflightOwner, setCallPreflightOwner] = useState<object | null>(null);
  const callPreflight = callPreflightOwner === navigation.scopeIdentity;
  const [settingsLoadedScope, setSettingsLoadedScope] = useState("");
  const modeWriteRef = useRef(Promise.resolve());
  const [leadCallStats, setLeadCallStats] = useState<Record<string, { calls_today: number; total_calls: number; last_disposition: string | null }>>({});
  const persistCurrentDisposition = useDispositionPersistence();
  const dispositionVisitRef = useRef({ key: "", generation: 0 });
  const dispositionVisitKey = `${navigationScope}:${currentLead?.id ?? ""}`;
  if (dispositionVisitRef.current.key !== dispositionVisitKey) {
    dispositionVisitRef.current = { key: dispositionVisitKey, generation: dispositionVisitRef.current.generation + 1 };
  }
  const dispositionSaveRef = useRef(false);
  const dispositionSaveOwnerRef = useRef<symbol | null>(null);
  const [, setDispositionSaving] = useState(false);
  const convertedVisitRef = useRef<{ generation: number; clientId: string } | null>(null);

  // Team/Open: campaign_leads.id whose lock is SERVER-CONFIRMED for this agent —
  // set only from the atomic get_next_queue_lead claim result. The contact card
  // reveal is gated strictly on this (never optimistic client state), so a lost
  // claim race can't flash another agent's lead (Issue 5, Dialer QA polish).
  const [confirmedLockLeadId, setConfirmedLockLeadId] = useState<string | null>(null);
  const confirmedLockLeadIdRef = useRef(confirmedLockLeadId);
  confirmedLockLeadIdRef.current = confirmedLockLeadId;

  // Fetch precise queue exact stats when the leadQueue changes. Limit to the queue we actually see to optimize.
  useEffect(() => {
    if (leadQueue.length === 0) return;
    let cancelled = false;
    const fetchStats = async () => {
      // Just fetch for the first 50 to avoid massive payload if queue is huge, or all if small
      const idsToFetch = leadQueue.slice(0, 75).map(l => String(l.lead_id || l.id)).filter(Boolean);
      const results = await getContactCallStats(idsToFetch);
      if (!cancelled) setLeadCallStats(results);
    };
    void fetchStats();
    return () => { cancelled = true; };
  }, [leadQueue]);

  const [loadingLeads, setLoadingLeads] = useState(false);

  const isQueueExhausted = useMemo(() => {
    return !loadingLeads && !currentLead && !!selectedCampaignId;
  }, [loadingLeads, currentLead, selectedCampaignId]);

  const nextAvailableTime = useMemo(() => {
    if (!isQueueExhausted) return null;
    const now = new Date();
    let earliest: Date | null = null;
    leadQueue.forEach((lead) => {
      const ts = lead.retry_eligible_at || lead.callback_due_at;
      if (ts) {
        const d = new Date(ts);
        if (d > now) {
          if (!earliest || d < earliest) earliest = d;
        }
      }
    });
    return earliest;
  }, [isQueueExhausted, leadQueue]);
  const [dispositions, setDispositions] = useState<Disposition[]>([]);
  const [leadStages, setLeadStages] = useState<PipelineStage[]>([]);
  const [leftTab, setLeftTab] = useState<"dispositions" | "queue" | "scripts">("dispositions");

  // Call status from context
  const {
    status: twilioStatus,
    errorMessage: twilioErrorMessage,
    callState: twilioCallState,
    callDuration: twilioCallDuration,
    currentCall: twilioCurrentCall,
    availableNumbers,
    makeCall: twilioMakeCall,
    hangUp: twilioHangUp,
    lastCallDirection,
    hangUpOrphan,
    dismissOrphanCall,
    orphanCall,
    initializeClient: twilioInitialize,
    getSmartCallerId,
    setCallerIdCampaignGroupId,
    applyDialSessionRingTimeout: twilioApplyDialSessionRingTimeout,
  } = useTwilio();
  const twilioHangUpRef = useRef(twilioHangUp);
  twilioHangUpRef.current = twilioHangUp;

  const [selectedDisp, setSelectedDisp] = useState<Disposition | null>(null);
  const [currentCallId, setCurrentCallId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteError, setNoteError] = useState(false);
  const [showWrapUp, setShowWrapUp] = useState(false);
  const pendingDispositionDraftRef = useRef(false);
  const [showCallbackModal, setShowCallbackModal] = useState(false);
  const [showAppointmentModal, setShowAppointmentModal] = useState(false);
  const [showFullViewDrawer, setShowFullViewDrawer] = useState(false);
  const [callbackDate, setCallbackDate] = useState<Date | undefined>(undefined);
  const [callbackTime, setCallbackTime] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLeadId, setHistoryLeadId] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const leadTransitionRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  // Appointment/Callback state for inline scheduling
  const [aptTitle, setAptTitle] = useState("");
  const [aptType, setAptType] = useState<string>("Sales Call");
  const [aptDate, setAptDate] = useState("");
  const [aptStartTime, setAptStartTime] = useState("10:00 AM");
  const [aptEndTime, setAptEndTime] = useState("10:30 AM");
  const [aptNotes, setAptNotes] = useState("");
  const [dialerStats, setDialerStats] = useState<DialerDailyStats | null>(null);

  const contactParam = searchParams.get("contact");
  useDialerContactUrl({
    scope: navigationScope, contact: contactParam, lead: currentLead, queue: leadQueue,
    loading: loadingLeads || fetchingFromUrl || showFullViewDrawer,
    blocked: () => !!navigationGuardRef.current(), select: setCurrentLeadIndex,
    canSelect: lead => !lead.dnc_suppressed && !TERMINAL_STATUSES.includes(lead.status || "") && getLeadTier(lead, new Date()) !== 4,
    write: (contact) => {
      const params = new URLSearchParams(searchParams);
      if (contact) params.set("contact", contact); else params.delete("contact");
      setSearchParams(params, { replace: true });
    },
  });
  // Campaign id whose TRUSTED header stats have resolved at least once. Drives
  // the header skeleton so the cards never flash the initial zeros while the
  // trusted reconcile (calls/wins/dialer_sessions) is still in flight, and
  // re-skeleton on a campaign switch instead of showing the prior campaign's
  // numbers (Issue 1, Dialer QA polish).
  const standaloneBookingRequestRef = useRef(crypto.randomUUID());
  const standaloneBookingPendingRef = useRef(false);
  const trustedGenerationRef = useRef(0);
  const [trustedStatus, setTrustedStatus] = useState<{ scope: string; kind: "ok" | "stale" | "unavailable"; updatedAt: number | null }>({ scope: "", kind: "unavailable", updatedAt: null });
  const [loadedStatsCampaignId, setLoadedStatsCampaignId] = useState<string | null>(null);
  const [showEndSessionConfirm, setShowEndSessionConfirm] = useState(false);
  const [smsTab, setSmsTab] = useState<"sms" | "email">("sms");
  const [messageText, setMessageText] = useState("");
  const [subjectText, setSubjectText] = useState("");
  const emailPending = useRef(false);
  const composerVisit = useRef(0);
  const [sendingEmail, setSendingEmail] = useState(false);
  useEffect(() => {
    setSubjectText("");
    setMessageText("");
  }, [dispositionVisitKey]);
  const [emailConnections, setEmailConnections] = useState<UserEmailConnection[]>([]);
  const [selectedEmailConnectionId, setSelectedEmailConnectionId] = useState("");
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [assignedAgentName, setAssignedAgentName] = useState<string | null>(null);
  const [contactLocalTimeDisplay, setContactLocalTimeDisplay] = useState<string>("");
  const callTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const historyEndRef = useRef<HTMLDivElement>(null);
  /** In-session cache: instant history when revisiting a lead; invalidated on explicit refresh. */
  const historySessionCacheRef = useRef<Map<string, HistoryItem[]>>(new Map());
  /** For merging late `recording_url` updates without flashing skeleton on other leads. */
  const currentLeadIdForHistoryRef = useRef<string | null>(null);
  const recordingHistoryRetryTimersRef = useRef<number[]>([]);
  /** Campaign row id for the last outbound dial — pairs with `scheduleRecordingHistoryRefresh(masterLeadId)`. */
  const lastDialCampaignLeadIdRef = useRef<string | null>(null);
  const lastScrolledLeadIdRef = useRef<string | null>(null);
  const hasDialedOnce = useRef(false);
  const callWasAnswered = useRef(false);
  /** Mirrors state for ring-timeout callback (avoids stale React closures). */
  const currentCallIdRef = useRef<string | null>(null);
  currentCallIdRef.current = currentCallId;
  const twilioCallStateRef = useRef<string>("idle");
  twilioCallStateRef.current = twilioCallState;
  const twilioCurrentCallRef = useRef<TwilioCall | null>(null);
  const lastCallDirectionRef = useRef<"inbound" | "outbound">("outbound");
  const isAutoDispositioningRef = useRef(false);
  const lastProcessedCallIdRef = useRef<string | null>(null);
  const hasProcessedEndedState = useRef(false);
  /** True while handling an inbound WebRTC session — skips campaign auto-dispose / wrap-up on end. */
  const wasInboundSessionRef = useRef(false);
  /**
   * Guard #5: the campaign_lead whose advancement is mid-flight (or just-ended,
   * not yet persisted). A lead must NOT be re-dialed until advance_campaign_lead
   * has persisted its call_attempts / retry_eligible_at — this prevents the rapid
   * duplicate "failed, duration 0" calls (the redial loop). Set before the RPC,
   * cleared in finally.
   */
  const pendingAdvanceRef = useRef<string | null>(null);
  /** The most recent persisted advance_campaign_lead row — lets the Personal
   *  queue re-sort use authoritative DB values instead of stale React state. */
  const lastAdvancedLeadRef = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const savedDraftRef = useRef<string | null>(null);
  const draftFingerprint = JSON.stringify([currentCallId, selectedDisp?.id, noteText, callbackDate?.toISOString(), callbackTime, aptTitle, aptDate, aptStartTime, aptEndTime, aptNotes]);
  // Hidden values left in a closed scheduler are not a draft for the current call.
  const hasOutcomeDraft = savedDraftRef.current !== draftFingerprint
    && !!(selectedDisp || noteText.trim() || showCallbackModal || showAppointmentModal);
  const outcomeDraft = { hasDraft: hasOutcomeDraft, dispositionId: selectedDisp?.id ?? null,
    fields: JSON.stringify([noteText, callbackDate?.toISOString(), callbackTime, aptTitle, aptDate, aptStartTime, aptEndTime, aptNotes]) };
  const outcomeDraftRef = useRef(outcomeDraft);
  outcomeDraftRef.current = outcomeDraft;
  pendingDispositionDraftRef.current = !!(currentCallId || selectedDisp || noteText.trim() || showWrapUp || showCallbackModal || showAppointmentModal)
    && savedDraftRef.current !== draftFingerprint;
  navigationGuardRef.current = () => navigationBlockReason({
    busy: isBusy(), callState: twilioCallStateRef.current,
    saving: dispositionSaveRef.current || !!pendingAdvanceRef.current || standaloneBookingPendingRef.current,
    draft: pendingDispositionDraftRef.current,
  });
  const canNavigate = useCallback(() => {
    const reason = navigationGuardRef.current();
    if (reason) { toast.error(reason); return false; }
    return true;
  }, []);
  const trustedScope = `${organizationId}:${user?.id}:${selectedCampaignId}:${userLocalDayBounds(resolveUserTimeZone()).startIso}`;
  const trustedScopeRef = useRef(trustedScope); trustedScopeRef.current = trustedScope;
  const standaloneBookingScope = `${organizationId}:${user?.id}:${dispositionVisitRef.current.generation}:${showCallbackModal}`;
  const standaloneBookingScopeRef = useRef(standaloneBookingScope); standaloneBookingScopeRef.current = standaloneBookingScope;
  useEffect(() => {
    standaloneBookingRequestRef.current = crypto.randomUUID();
    standaloneBookingPendingRef.current = false;
  }, [standaloneBookingScope]);

  const { isLoading: permissionsLoading, hasContactsPermission } = usePermissions();

  // Fetch agent roster for resolving IDs to names in LeadCard
  const { data: agentRoster } = useQuery({
    queryKey: ["agent-roster", organizationId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, first_name, last_name")
        .eq("status", "Active");
      if (error) throw error;
      return (data || []).map((p) => ({
        id: p.id,
        firstName: p.first_name || "",
        lastName: p.last_name || "",
      }));
    },
    enabled: !!organizationId,
    staleTime: 1000 * 60 * 5,
  });

  const [dialerLeadLayoutReady, setDialerLeadLayoutReady] = useState(false);
  const [dialerUserLeadOrder, setDialerUserLeadOrder] = useState<string[] | undefined>(undefined);
  const [dialerOrgLeadOrder, setDialerOrgLeadOrder] = useState<string[] | undefined>(undefined);

  useEffect(() => {
    if (!user?.id || !organizationId) {
      setDialerLeadLayoutReady(false);
      setDialerUserLeadOrder(undefined);
      setDialerOrgLeadOrder(undefined);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const [prefsRes, orgRes] = await Promise.all([
          supabase.from("user_preferences").select("settings").eq("user_id", user.id).maybeSingle(),
          supabase
            .from("contact_management_settings")
            .select("field_order_lead")
            .eq("organization_id", organizationId)
            .maybeSingle(),
        ]);
        if (cancelled) return;

        let userOrder: string[] | undefined;
        const rawLayout = (prefsRes.data?.settings as Record<string, unknown> | undefined)?.[CONTACT_FIELD_LAYOUT_KEY];
        if (rawLayout && typeof rawLayout === "object" && !Array.isArray(rawLayout)) {
          const arr = (rawLayout as Record<string, unknown>).lead;
          if (Array.isArray(arr) && arr.length > 0 && arr.every((x) => typeof x === "string")) {
            userOrder = arr as string[];
          }
        }

        let orgOrder: string[] | undefined;
        const orgRaw = orgRes.data?.field_order_lead;
        if (Array.isArray(orgRaw) && orgRaw.length > 0 && orgRaw.every((x) => typeof x === "string")) {
          orgOrder = orgRaw as string[];
        }

        setDialerUserLeadOrder(userOrder);
        setDialerOrgLeadOrder(orgOrder);
        setDialerLeadLayoutReady(true);
      } catch (e) {
        console.warn("[DialerPage] Lead field layout prefetch failed:", e);
        if (!cancelled) {
          setDialerUserLeadOrder(undefined);
          setDialerOrgLeadOrder(undefined);
          setDialerLeadLayoutReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, organizationId]);

  const dialerLeadFieldDescriptors = useMemo(() => {
    if (!dialerLeadLayoutReady || !user?.id || !organizationId) return undefined;
    const resolved = resolveFieldOrder("lead", dialerUserLeadOrder, dialerOrgLeadOrder);
    const d = leadLayoutIdsToDialerDescriptors(resolved);
    return d.length > 0 ? d : undefined;
  }, [dialerLeadLayoutReady, dialerUserLeadOrder, dialerOrgLeadOrder, user?.id, organizationId]);

  useEffect(() => {
    currentLeadIdForHistoryRef.current = currentLead
      ? String(currentLead.lead_id || currentLead.id)
      : null;
  }, [currentLead]);
  const { formatDate, formatDateTime, branding } = useBranding();

  const messageTemplateMergeInput = useMemo((): MessageTemplateMergeInput => {
    const leadUnknown = currentLead as Record<string, unknown> | undefined;
    return {
      contact: leadUnknown ?? null,
      agentFirstName: profile?.first_name,
      agentLastName: profile?.last_name,
      agentPhone: profile?.phone,
      agentEmail: profile?.email,
      agencyName: branding.companyName,
    };
  }, [currentLead, profile, branding.companyName]);

  useEffect(() => {
    let cancelled = false;
    if (!user?.id) {
      setEmailConnections([]);
      setSelectedEmailConnectionId("");
      return;
    }
    (async () => {
      try {
        const rows = await emailSupabaseApi.getMyConnections();
        if (cancelled) return;
        const connected = rows.filter((c) => c.status === "connected" && c.provider === "google");
        setEmailConnections(connected);
        setSelectedEmailConnectionId(connected[0]?.id ?? "");
      } catch {
        if (!cancelled) {
          setEmailConnections([]);
          setSelectedEmailConnectionId("");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Calendar state is synchronised by a silent READ after the Dialer's own appointment write
  // (dialer-api.saveAppointment). CalendarContext.addAppointment is a real INSERT, never a state helper.
  const { fetchAppointments } = useCalendar();
  const [availableScripts, setAvailableScripts] = useState<any[]>([]);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);
  const [isEditingContact, setIsEditingContact] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [shouldAdvanceAfterModal, setShouldAdvanceAfterModal] = useState(false);

  // ── Sold/Convert disposition gating ──
  // A converting disposition (pipeline stage flagged convert_to_client) must
  // complete ConvertLeadModal before the call/disposition/notes save or advance.
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [pendingConversionAction, setPendingConversionAction] = useState<"save_only" | "save_and_next" | null>(null);
  // Set synchronously in the success handler so the modal's onClose() (fired right
  // after onSuccess) is not mistaken for a cancel.
  const conversionSucceededRef = useRef(false);

  // ── Campaign-aware dialer hooks ──
  const { getNextLead, releaseLock, startHeartbeat, stopHeartbeat } = useLeadLock();
  const { startClaimTimer, cancelClaimTimer, adoptPersistedClaim, claimedLeadIds } = useHardClaim();
  const [claimRingActive, setClaimRingActive] = useState(false);

  // ── Auto-Dial state ──
  // ── Auto-Dial settings and telemetry (replaces AutoDialer class) ──
  const [autoDialEnabled, setAutoDialEnabled] = useState(false);
  const ringTimeoutRef = useRef<number>(DEFAULT_OUTBOUND_RING_SEC); // synced with TwilioContext + campaign / phone_settings
  /** Outbound only: when Twilio entered `dialing` (used to honor full ring timeout on early SDK disconnect). */
  const outboundDialStartedAtRef = useRef<number | null>(null);
  const deferredNoAnswerDisposeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const timeoutShouldAdvanceRef = useRef(false);
  timeoutShouldAdvanceRef.current = settingsLoadedScope === navigationScope && autoDialEnabled && !isPaused;
  const sessionIdRef = useRef<string>(crypto.randomUUID());
  // DNC warning
  const [showDncWarning, setShowDncWarning] = useState(false);
  const [dncLead, setDncLead] = useState<any>(null);
  const [dncReason, setDncReason] = useState("");
  // Session end modal
  const [showSessionEnd, setShowSessionEnd] = useState(false);
  const [autoDialSessionStats, setAutoDialSessionStats] = useState<any>(null);

  // ── Calling Settings Modal state ──
  const [callingSettingsOpen, setCallingSettingsOpen] = useState(false);
  const [callingSettingsLoading, setCallingSettingsLoading] = useState(false);
  const [isUnlimited, setIsUnlimited] = useState(false);
  // number | "" so a blank input stays blank (never coerced to 0) — see campaignSettingsSchema.
  const [maxAttemptsValue, setMaxAttemptsValue] = useState<number | "">(3);
  const [callingHoursStart, setCallingHoursStart] = useState("09:00");
  const [callingHoursEnd, setCallingHoursEnd] = useState("21:00");
  const [retryIntervalHours, setRetryIntervalHours] = useState(24);
  // Canonical retry interval in minutes (campaigns.retry_interval_minutes, Build 1).
  // null until loaded; falls back to retryIntervalHours*60 then 1440 via getRetryIntervalMinutes().
  const [retryIntervalMinutes, setRetryIntervalMinutes] = useState<number | null>(null);
  const [settingsAutoDialEnabled, setSettingsAutoDialEnabled] = useState(true);
  const [localPresenceEnabled, setLocalPresenceEnabled] = useState(true);
  // Licensed-state access (Build 2b): restrict the dialer queue to the agent's
  // licensed states (enforced server-side in the lead-serving RPCs).
  const [requireLicensedStateAccess, setRequireLicensedStateAccess] = useState(false);
  const [callingSettingsSaving, setCallingSettingsSaving] = useState(false);
  // Inline validation error for the Calling Settings modal (Zod), surfaced alongside a toast.
  const [callingSettingsError, setCallingSettingsError] = useState<string | null>(null);
  const [settingsCampaignId, setSettingsCampaignId] = useState<string | null>(null);
  // ── Settings Access (edit-permission model) ──
  const [settingsEditPolicy, setSettingsEditPolicy] = useState<SettingsEditPolicy>("creator_and_admins");
  const [settingsGrantUserIds, setSettingsGrantUserIds] = useState<string[]>([]);
  // Grantees loaded when the modal opened — diffed on save to insert/delete grants.
  const originalGrantUserIdsRef = useRef<string[]>([]);
  const [ringTimeoutValue, setRingTimeoutValue] = useState(DEFAULT_OUTBOUND_RING_SEC);

  // ── Queue sort / filter / preview ──
  type QueueSortKey = 'smart' | 'default' | 'age_oldest' | 'attempts_fewest' | 'timezone' | 'score_high' | 'name_az';
  interface QueueFilterState {
    status: string;
    state: string;
    leadSource: string;
    minAttempts: number;
    maxAttempts: number;
    minScore: number;
    maxScore: number;
  }

  const QUEUE_SORT_KEY = 'agentflow_queue_sort';
  const QUEUE_FILTER_KEY = 'agentflow_queue_filter';
  const QUEUE_PREVIEW_KEY = 'agentflow_queue_preview';

  const [queueSort, setQueueSort] = useState<QueueSortKey>(() => {
    return (localStorage.getItem(QUEUE_SORT_KEY) as QueueSortKey) || 'smart';
  });
  const [queueFilter, setQueueFilter] = useState<QueueFilterState>(() => {
    try {
      const saved = localStorage.getItem(QUEUE_FILTER_KEY);
      return saved ? JSON.parse(saved) : { status: '', state: '', leadSource: '', minAttempts: 0, maxAttempts: 99, minScore: 0, maxScore: 10 };
    } catch { return { status: '', state: '', leadSource: '', minAttempts: 0, maxAttempts: 99, minScore: 0, maxScore: 10 }; }
  });
  // Persisted preferences are normalized on read: a stored field that no longer
  // exists (e.g. the removed raw 'score' option) or malformed JSON falls back to
  // a valid default per slot instead of breaking the card.
  const [queuePreviewFields, setQueuePreviewFields] = useState<[QueuePreviewField, QueuePreviewField]>(() => {
    try {
      const saved = localStorage.getItem(QUEUE_PREVIEW_KEY);
      return normalizeQueuePreviewFields(saved ? JSON.parse(saved) : null);
    } catch { return normalizeQueuePreviewFields(null); }
  });
  const [showQueueFilters, setShowQueueFilters] = useState(false);
  const [showQueueFieldPicker, setShowQueueFieldPicker] = useState(false);

  // ── Campaign type helpers ──
  const campaignType = (selectedCampaign?.type || "Personal") as string;
  /** True for Team and Open Pool campaigns — uses atomic lock queue. */
  const lockMode = useMemo(() => {
    const t = campaignType.toUpperCase();
    return t === "TEAM" || t.includes("OPEN");
  }, [campaignType]);

  const isTeamCampaign = campaignType.toUpperCase() === "TEAM";
  const teamLeadDisplay = useTeamCampaignLeadVisibility({
    enabled: isTeamCampaign && !isImpersonating && selectedCampaign?.id === selectedCampaignId,
    organizationId: organizationId ?? null,
    viewerId: user?.id ?? null,
    campaignId: selectedCampaignId,
    lead: currentLead ?? null,
    confirmedLockLeadId,
    loading: loadingLeads,
    advancing: isAdvancing,
  });
  const beginTeamLeadDisplayLoad = teamLeadDisplay.beginLoad;

  // Team/Open outbound dial session (display state only — see src/lib/teamOpenReveal.ts). Tracks the
  // campaign lead THIS agent dialled and whether that outbound call was answered, so action gates
  // and Open Pool reveal stay closed for a lock-loss swap, inbound activity, or at the `ended`
  // of an unanswered call. Queue, lock and claim behaviour are untouched.
  // Attempt-scoped: answer evidence is the attempt's own Voice.js Call `accept` (rev 5 §8.2).
  const teamOpenDialSession = useTeamOpenDialSession({
    enabled: lockMode,
    callState: twilioCallState,
    lastCallDirection,
    currentCall: twilioCurrentCall as TwilioCall | null,
    currentCallId,
    dialledCampaignLeadIdRef: lastDialCampaignLeadIdRef,
    confirmedLockLeadId,
  });

  /**
   * Outbound attempt state still gates Team/Open actions and Open Pool staged display.
   * Team's read-only details presentation is separate; Personal always shows 'connected'.
   */
  const callStatus = useMemo<CallStatus>(() => {
    if (!lockMode) return "connected"; // Personal: full reveal always
    // STRICT reveal gate (Issue 5) is kept inside computeTeamOpenCallStatus: never reveal unless the
    // displayed lead's lock is server-confirmed for THIS agent. D-8 adds: only the lead this agent
    // dialled (outbound), never via inbound activity, never for an unanswered call.
    return computeTeamOpenCallStatus({
      currentCampaignLeadId: (currentLead?.id as string | undefined) ?? null,
      confirmedLockLeadId,
      callState: twilioCallState,
      inboundActive: isInboundActivity(
        twilioCallState,
        lastCallDirection,
        isVoiceSdkInboundDirection(twilioCurrentCall?.direction),
      ),
      dialSession: teamOpenDialSession,
      showWrapUp,
    });
  }, [lockMode, currentLead, twilioCallState, showWrapUp, confirmedLockLeadId, lastCallDirection, twilioCurrentCall?.direction, teamOpenDialSession]);

  // ── Team/Open lead details (implementation_plan.md §5, Option F) ──
  // Existing authorization only: the master row comes from the loader's RLS-governed embed, or one
  // re-read after this agent's hard claim lands. Personal campaigns never use any of this.
  const { data: teamOpenCustomFieldDefs, isError: teamOpenCustomFieldDefsFailed } = useQuery({
    queryKey: ["dialer-team-open-custom-fields", organizationId, user?.id],
    queryFn: () => customFieldsSupabaseApi.getAll(organizationId),
    enabled: lockMode && !!organizationId && !!user?.id,
    staleTime: 1000 * 60 * 5,
  });
  const teamOpenLeadId = lockMode ? ((currentLead?.lead_id as string | undefined) ?? null) : null;
  const teamOpenCampaignLeadId = lockMode ? ((currentLead?.id as string | undefined) ?? null) : null;
  const teamOpenMaster = useTeamOpenMasterLead({
    enabled: lockMode,
    organizationId: organizationId ?? null,
    viewerId: user?.id ?? null,
    campaignLeadId: teamOpenCampaignLeadId,
    leadId: teamOpenLeadId,
    embedded: currentLead?.master_lead as Record<string, unknown> | null | undefined,
    claimed: !!teamOpenLeadId && claimedLeadIds.has(teamOpenLeadId),
  });
  const teamOpenLayoutIds = useMemo(
    () => resolveFieldOrder("lead", dialerUserLeadOrder, dialerOrgLeadOrder),
    [dialerUserLeadOrder, dialerOrgLeadOrder],
  );
  const teamOpenFields = useMemo(
    () =>
      lockMode
        ? resolveTeamOpenLeadFields({
            layoutIds: teamOpenLayoutIds,
            sources: { snapshot: (currentLead as Record<string, unknown> | null) ?? null, master: teamOpenMaster.master },
            definitions: teamOpenCustomFieldDefs ?? null, // last good data survives a failed refetch
            agents: agentRoster,
          })
        : [],
    [lockMode, teamOpenLayoutIds, currentLead, teamOpenMaster.master, teamOpenCustomFieldDefs, agentRoster],
  );
  const canEditTeamOpen = canEditTeamOpenLead({
    callStatus,
    masterStatus: teamOpenMaster.status,
    master: teamOpenMaster.master,
    permissionsLoading,
    hasEditPermission: lockMode && hasContactsPermission("contacts.leads.edit"),
    isImpersonating: !!isImpersonating,
    userId: user?.id ?? null,
    role: (profile?.role as string | undefined) ?? null,
    isSuperAdmin: profile?.is_super_admin === true,
  });
  const masterLeadId: string | undefined = currentLead?.lead_id || undefined;
  const numberVisit = JSON.stringify([navigationScope, currentLead?.id]);
  const campaignGroupId: string | null = selectedCampaign?.number_group_id ?? null;
  const campaignRouting = campaignsVerified && selectedCampaign && selectedCampaign.id === selectedCampaignId
    ? { groupId: campaignGroupId, localPresenceEnabled: selectedCampaign.local_presence_enabled !== false }
    : null;
  const canAssignNumber = !!masterLeadId && (lockMode ? canEditTeamOpen
    : !permissionsLoading && !isImpersonating && hasContactsPermission("contacts.leads.edit"));
  const contactNumbers = useContactNumberAffinity(masterLeadId, "lead", selectedCampaignId ?? undefined, currentLead?.phone, numberVisit);
  const contactFrom = useContactFromNumber({
    model: contactNumbers, phone: currentLead?.phone, canAssign: canAssignNumber,
    legacyNumber: "", campaign: campaignRouting, visitKey: numberVisit,
  });
  const numberLabels = useMemo(() => filterManualCallerIdOptions(availableNumbers, user?.id ?? null)
    .filter(row => row.organization_id === organizationId)
    .map(row => {
      const phone = formatPhoneNumber(row.phone_number);
      const name = row.friendly_name?.trim();
      return { agencyNumberId: row.id, number: row.phone_number, label: name ? `${name} - ${phone}` : phone };
    }), [availableNumbers, organizationId, user?.id]);

  const handleTeamOpenSaved = useCallback(
    ({ context, campaignLeadId, master, snapshot }: TeamOpenSaved) => {
      // Explicit ids + the visit the save belonged to (never parsed from a composite key).
      teamOpenMaster.adopt(context, master);
      // Queue row matched by campaign_leads.id (never by index) so a late result cannot land on
      // another lead. Only snapshot columns the database confirmed are applied, plus the saved
      // master age (Age is shown by the ringing card but is not re-synced to campaign_leads).
      setLeadQueue((prev) =>
        prev.map((l) => (l.id === campaignLeadId ? { ...l, ...(snapshot ?? {}), age: master.age ?? null } : l)),
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [teamOpenMaster.adopt],
  );
  const teamOpenEdit = useTeamOpenLeadEdit({
    context: teamOpenMaster.context,
    fields: teamOpenFields,
    isEditing: lockMode && isEditingContact,
    setIsEditing: setIsEditingContact,
    onSaved: handleTeamOpenSaved,
  });
  // Leaving full reveal masks the card (and disables Save) immediately. The draft itself is ended
  // after a short grace period rather than instantly, because every answered hang-up passes through
  // a ~300ms idle gap before wrap-up opens (TwilioContext resets `ended` → `idle` at 200ms,
  // wrap-up opens at 500ms) and an in-progress edit must survive that. A lead change drops the
  // draft at once (identity-bound inside useTeamOpenLeadEdit).
  useEffect(() => {
    if (!lockMode || !isEditingContact || callStatus === "connected") return;
    const t = window.setTimeout(() => teamOpenEdit.cancel(), 1500);
    return () => window.clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockMode, isEditingContact, callStatus]);

  /* --- data loading --- */

  // ── Reconcile trusted daily stats from canonical sources (P1 Build 3) ──
  // Trusted totals derive from `calls` (made / talk time / contacted),
  // `wins` (policies sold), and `dialer_sessions` (session duration) — NOT
  // `dialer_daily_stats`. The browser never feeds trusted connected/talk/
  // session-duration values.
  const reconcileTrustedStats = useCallback(async () => {
    if (!user?.id || !organizationId) return;
    const scope = trustedScopeRef.current, generation = ++trustedGenerationRef.current;
    const isCurrent = () => generation === trustedGenerationRef.current && scope === trustedScopeRef.current;
    // Campaign-scoped (P1 Build 3B): with no campaign selected, show neutral
    // zeros rather than all-campaign totals.
    if (!selectedCampaignId) {
      setSessionStats({ calls_made: 0, contacted_calls: 0, total_talk_seconds: 0, policies_sold: 0 });
      setBaseSessionSeconds(0);
      setLoadedStatsCampaignId(null);
      setTrustedStatus({ scope, kind: "ok", updatedAt: Date.now() });
      return;
    }
    const timeZone = resolveUserTimeZone();
    const localDay = userLocalDayBounds(timeZone).startIso;

    // Instant paint: hydrate the header from the last-known TRUSTED totals for
    // THIS campaign + today so the cards show real numbers immediately instead
    // of a blank skeleton, then revalidate from the network below. (Cache is
    // per org/agent/campaign/local-day, so a new day starts fresh.)
    const cached = readHeaderStatsCache(organizationId, user.id, selectedCampaignId, localDay);
    if (cached) {
      setSessionStats({
        calls_made: cached.calls_made,
        contacted_calls: cached.contacted_calls,
        total_talk_seconds: cached.total_talk_seconds,
        policies_sold: cached.policies_sold,
      });
      setBaseSessionSeconds(cached.closed_session_duration_seconds);
      setLoadedStatsCampaignId(selectedCampaignId); // clear skeleton instantly
      setTrustedStatus({ scope, kind: "stale", updatedAt: cached.updatedAt ?? null });
    }

    try {
      const dncSet = buildDNCDispositionSet(dispositions);
      const contactedSet = buildContactedDispositionLookup(dispositions);
      const trusted = await getTrustedTodayDialerStats({
        agentId: user.id,
        organizationId,
        campaignId: selectedCampaignId,
        timeZone,
        contactedDispositions: contactedSet,
        dncDispositionNames: dncSet,
      });
      if (!isCurrent()) return;
      setTrustedStatus({ scope, kind: "ok", updatedAt: Date.now() });
      setSessionStats({
        calls_made: trusted.calls_made,
        contacted_calls: trusted.contacted_calls,
        total_talk_seconds: trusted.total_talk_seconds,
        policies_sold: trusted.policies_sold,
      });
      // Accumulated closed-session duration for this campaign/user-local day;
      // the live ticker adds the active session's elapsed on top.
      setBaseSessionSeconds(trusted.closed_session_duration_seconds);
      // Refresh the instant-paint cache with the fresh trusted totals.
      writeHeaderStatsCache(organizationId, user.id, selectedCampaignId, localDay, {
        calls_made: trusted.calls_made,
        contacted_calls: trusted.contacted_calls,
        total_talk_seconds: trusted.total_talk_seconds,
        policies_sold: trusted.policies_sold,
        closed_session_duration_seconds: trusted.closed_session_duration_seconds,
      });
    } catch (err) {
      if (!isCurrent()) return;
      setTrustedStatus(previous => ({ scope, kind: cached || (previous.scope === scope && previous.updatedAt) ? "stale" : "unavailable", updatedAt: cached?.updatedAt ?? (previous.scope === scope ? previous.updatedAt : null) }));
      console.error("[Dialer] reconcileTrustedStats:", err);
    } finally {
      // Trusted stats have resolved (or errored) for this campaign — clear the
      // header skeleton. Set even on error so the cards are never stuck on the
      // skeleton indefinitely (Phase B). Captured campaign id avoids marking a
      // newer campaign loaded if the user switched mid-flight.
      if (isCurrent()) setLoadedStatsCampaignId(selectedCampaignId);
    }
  }, [user?.id, organizationId, selectedCampaignId, dispositions, setSessionStats, setBaseSessionSeconds]);

  // Header skeleton: gate ONLY on the trusted reconcile (not the legacy
  // getTodayStats query) so the cached instant-paint can clear the skeleton
  // immediately. Skeleton shows until the trusted totals for the SELECTED
  // campaign resolve (or hydrate from cache) at least once — prevents the
  // misleading {0,0,0,0} flash and re-skeletons on a campaign switch (Issue 1).
  const headerStatsLoading =
    !!selectedCampaignId && loadedStatsCampaignId !== selectedCampaignId;

  // ── Prefetch a campaign's trusted header stats on hover/intent so the FIRST
  // time the agent enters it today the cards paint instantly from cache instead
  // of waiting on the live query (which otherwise lands after the lead/session
  // load). Best-effort, once per campaign+local-day; the on-entry reconcile is
  // still the source of truth. ──
  const prefetchedHeaderStatsRef = useRef<Set<string>>(new Set());
  const prefetchCampaignHeaderStats = useCallback(
    (campaignId: string) => {
      if (!user?.id || !organizationId || !campaignId) return;
      const timeZone = resolveUserTimeZone();
      const localDay = userLocalDayBounds(timeZone).startIso;
      const key = `${campaignId}:${localDay}`;
      if (prefetchedHeaderStatsRef.current.has(key)) return;
      // Already cached from a prior load — nothing to warm.
      if (readHeaderStatsCache(organizationId, user.id, campaignId, localDay)) {
        prefetchedHeaderStatsRef.current.add(key);
        return;
      }
      prefetchedHeaderStatsRef.current.add(key);
      void (async () => {
        try {
          const contactedSet = buildContactedDispositionLookup(dispositions);
          const dncSet = buildDNCDispositionSet(dispositions);
          const trusted = await getTrustedTodayDialerStats({
            agentId: user.id,
            organizationId,
            campaignId,
            timeZone,
            contactedDispositions: contactedSet,
            dncDispositionNames: dncSet,
          });
          writeHeaderStatsCache(organizationId, user.id, campaignId, localDay, {
            calls_made: trusted.calls_made,
            contacted_calls: trusted.contacted_calls,
            total_talk_seconds: trusted.total_talk_seconds,
            policies_sold: trusted.policies_sold,
            closed_session_duration_seconds: trusted.closed_session_duration_seconds,
          });
        } catch (err) {
          // Best-effort: drop the guard so a later hover can retry.
          prefetchedHeaderStatsRef.current.delete(key);
          console.error("[Dialer] prefetchCampaignHeaderStats:", err);
        }
      })();
    },
    [user?.id, organizationId, dispositions],
  );

  // ── Fetch today's stats on mount (legacy session_started_at fallback) then
  // reconcile trusted totals from canonical sources. The legacy getTodayStats
  // load no longer gates the header skeleton (header gates on the trusted
  // reconcile only) so it can't slow the header down. ──
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    getTodayStats(user.id)
      .then((stats) => {
        if (!cancelled) setDialerStats(stats);
      })
      .catch(() => {});
    void reconcileTrustedStats();
    return () => { cancelled = true; };
  }, [user?.id, reconcileTrustedStats]);

  // ── Reconcile trusted totals when the active campaign changes. ──
  useEffect(() => {
    if (!user?.id || !selectedCampaignId) return;
    void reconcileTrustedStats();
  }, [user?.id, selectedCampaignId, reconcileTrustedStats]);

  // ── Reconcile on session START (Phase B). The campaign-change reconcile can
  // run before start_dialer_session has inserted the dialer_sessions row, so the
  // session-duration base would read stale; refetch once the active session id
  // appears so the header reflects the live session immediately. ──
  useEffect(() => {
    if (!user?.id || !selectedCampaignId || !activeSessionId) return;
    void reconcileTrustedStats();
  }, [user?.id, selectedCampaignId, activeSessionId, reconcileTrustedStats]);

  /* --- queries --- */

  const isCampaignSelectionScreen = !selectedCampaignId;

  useCampaignSelectionLive(organizationId, isCampaignSelectionScreen, refetchCampaigns);

  const statsQueryEnabled =
    !!organizationId &&
    !!user?.id &&
    !permissionsLoading &&
    visibleCampaignIds.length > 0;

  // Synchronous cache read so the FIRST render after campaigns load already has
  // the correct counts (no fetch-then-fill flash on hard refresh).
  const statsCache = useMemo(
    () =>
      organizationId && visibleCampaignIds.length > 0
        ? readCampaignStatsCache(organizationId, visibleCampaignIdsKey)
        : null,
    [organizationId, visibleCampaignIdsKey, visibleCampaignIds.length],
  );

  const {
    data: campaignStateStats,
    isSuccess: campaignStatsSuccess,
    isError: campaignStatsError,
    refetch: refetchCampaignStats,
  } = useQuery({
    queryKey: ["campaignStateStats", organizationId, visibleCampaignIdsKey],
    enabled: statsQueryEnabled,
    refetchOnWindowFocus: isCampaignSelectionScreen,
    initialData: statsCache?.stats,
    initialDataUpdatedAt: statsCache?.updatedAt,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("campaign_leads")
        .select("campaign_id, state, lead:leads(state)")
        .eq("organization_id", organizationId!)
        .in("campaign_id", visibleCampaignIds);
      if (error) {
        console.error("[Dialer] campaignStateStats:", error);
        throw error;
      }

      const stats: CampaignStateStats = {};
      data.forEach(row => {
        const rawState = row.state || (row.lead as any)?.state;
        const normalizedState = normalizeState(rawState);
        if (!normalizedState) return;

        if (!stats[row.campaign_id]) stats[row.campaign_id] = [];
        let stateEntry = stats[row.campaign_id].find(s => s.state === normalizedState);
        if (!stateEntry) {
          stateEntry = { state: normalizedState, count: 0 };
          stats[row.campaign_id].push(stateEntry);
        }
        stateEntry.count++;
      });
      // Sort states by count descending
      Object.keys(stats).forEach(cid => {
        stats[cid].sort((a, b) => b.count - a.count);
      });
      // Ensure every visible campaign has an entry so empty campaigns are not confused with loading.
      visibleCampaignIds.forEach((cid) => {
        if (!stats[cid]) stats[cid] = [];
      });
      // Persist for the next hard refresh (instant correct counts).
      if (organizationId) {
        writeCampaignStatsCache(organizationId, visibleCampaignIdsKey, stats);
      }
      return stats;
    },
    staleTime: 30_000,
  });

  // Stats are "resolved" once we have an entry for every visible campaign —
  // true synchronously when hydrated from cache, otherwise after the fetch.
  const campaignStatsReady =
    (campaignStatsSuccess || !!statsCache) &&
    !!campaignStateStats &&
    visibleCampaignIds.length > 0 &&
    visibleCampaignIds.every((id) => id in campaignStateStats);

  const campaignStatsLoading =
    visibleCampaignIds.length > 0 && !campaignStatsReady && !campaignStatsError;

  const campaignCardsLoading =
    campaignsLoading ||
    (campaigns.length > 0 && !campaignStatsReady && !campaignStatsError);

  // Real "Last dialed" per campaign — org-scoped MAX(calls.created_at) via the
  // get_campaign_last_dialed RPC (no campaigns.last_dialed_at column). Mirrors
  // the campaignStateStats fetch pattern; campaigns with no calls get no entry
  // so the card renders "Never".
  const { data: campaignLastDialed } = useQuery({
    queryKey: ["campaignLastDialed", organizationId],
    enabled: !!organizationId && isCampaignSelectionScreen,
    refetchOnWindowFocus: isCampaignSelectionScreen,
    queryFn: async () => {
      // RPC absent from generated types — narrow cast (org filter + RLS enforced server-side).
      const { data, error } = await (supabase as any).rpc("get_campaign_last_dialed");
      if (error) {
        console.error("[Dialer] campaignLastDialed:", error);
        throw error;
      }
      const map: Record<string, string | null> = {};
      (data ?? []).forEach((row: { campaign_id: string; last_dialed_at: string | null }) => {
        map[row.campaign_id] = row.last_dialed_at;
      });
      return map;
    },
    staleTime: 30_000,
  });

  // ── Active-agent presence for the selection table — ONE batched RPC for all visible
  // campaigns (get_dialer_campaign_presence). Refresh is owned by useCampaignSelectionLive
  // (15s tick + focus + campaigns Realtime); this query never polls on its own and is never
  // persisted to localStorage. undefined (loading, error, OR a failed background refresh —
  // the hook suppresses cached data on error) renders "—", never a false zero. ──
  const { presence: campaignPresence } = useDialerCampaignPresence({
    organizationId,
    campaignIds: visibleCampaignIds,
    idsKey: visibleCampaignIdsKey,
    enabled: isCampaignSelectionScreen && !!user?.id,
  });

  // Leadership view (Variation 3): Team Leader / Admin / Super Admin — the Assigned column
  // and expanded identity details. Presentation only; the presence RPC re-verifies the role
  // server-side from profiles, and the campaign list itself stays dialer-scoped.
  const isLeadershipViewer =
    profile?.is_super_admin === true ||
    profile?.role === "Admin" ||
    profile?.role === "Team Leader" ||
    profile?.role === "Super Admin";

  // Minimal same-org identities for the Assigned column (Personal owners + Team
  // participants). Never fetched for Agent-role viewers.
  const assigneeIds = useMemo(() => collectAssigneeIds(campaigns), [campaigns]);
  const assigneeIdsKey = useMemo(() => assigneeIds.join(","), [assigneeIds]);
  const { data: campaignAssigneeProfiles } = useCampaignAssigneeProfiles({
    organizationId,
    userIds: assigneeIds,
    idsKey: assigneeIdsKey,
    enabled: isCampaignSelectionScreen && isLeadershipViewer,
  });

  // ── Settings Access (edit-permission model) ──
  // Per-campaign edit policy, fetched resiliently. settings_edit_policy lands
  // with the campaign-settings-edit-permissions migration; until it's applied
  // this query errors and the gear gating fails OPEN (the server trigger/RPC is
  // the source of truth, so nothing is ever wrongly blocked client-side).
  const {
    data: campaignSettingsPolicies,
    isSuccess: settingsPoliciesReady,
    refetch: refetchSettingsPolicies,
  } = useQuery({
    queryKey: ["campaignSettingsPolicies", organizationId, visibleCampaignIdsKey],
    enabled: !!organizationId && visibleCampaignIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("campaigns")
        .select("id, settings_edit_policy")
        .eq("organization_id", organizationId!)
        .in("id", visibleCampaignIds);
      if (error) throw error;
      const map: Record<string, string> = {};
      (data ?? []).forEach((row: { id: string; settings_edit_policy: string | null }) => {
        map[row.id] = normalizeSettingsEditPolicy(row.settings_edit_policy);
      });
      return map;
    },
    staleTime: 60_000,
    retry: false,
  });

  // Campaign ids the CURRENT user holds an edit_settings grant for (UX gating +
  // save guard). Resilient: table absent pre-migration → empty set.
  const { data: myGrantCampaignIds, refetch: refetchMyGrants } = useQuery({
    queryKey: ["myCampaignSettingsGrants", organizationId, user?.id],
    enabled: !!organizationId && !!user?.id,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("campaign_settings_permissions")
        .select("campaign_id")
        .eq("organization_id", organizationId!)
        .eq("user_id", user!.id)
        .eq("permission", "edit_settings");
      if (error) throw error;
      return (data ?? []).map((r: { campaign_id: string }) => r.campaign_id) as string[];
    },
    staleTime: 60_000,
    retry: false,
  });

  const myGrantSet = useMemo(
    () => new Set<string>(myGrantCampaignIds ?? []),
    [myGrantCampaignIds],
  );

  const isAdminOrSuper = profile?.is_super_admin === true || profile?.role === "Admin";

  // campaign_id -> may the current user edit its settings (UX only; mirrors the
  // can_edit_campaign_settings RPC). Fails open until the policy map is ready.
  const campaignEditPermissions = useMemo(() => {
    const out: Record<string, boolean> = {};
    for (const c of campaigns as Array<{ id: string; user_id?: string | null }>) {
      if (!settingsPoliciesReady || !campaignSettingsPolicies) {
        out[c.id] = true;
        continue;
      }
      out[c.id] = canEditCampaignSettings(
        {
          id: c.id,
          organization_id: organizationId,
          user_id: c.user_id ?? null,
          settings_edit_policy: campaignSettingsPolicies[c.id],
        },
        profile,
        myGrantSet,
      );
    }
    return out;
  }, [campaigns, settingsPoliciesReady, campaignSettingsPolicies, organizationId, profile, myGrantSet]);

  // Same-org teammates for the 'specific_users' picker — loaded when the modal opens.
  const { data: orgPickerProfiles = [] } = useQuery<PickerProfile[]>({
    queryKey: ["orgProfilesForPicker", organizationId],
    enabled: !!organizationId && callingSettingsOpen,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, first_name, last_name, email, role")
        .eq("organization_id", organizationId!)
        .order("first_name", { ascending: true });
      if (error) throw error;
      type ProfileRow = {
        id: string;
        first_name: string | null;
        last_name: string | null;
        email: string | null;
        role: string | null;
      };
      return ((data ?? []) as ProfileRow[]).map((p) => ({
        id: p.id,
        name: [p.first_name, p.last_name].filter(Boolean).join(" ").trim() || p.email || "Unknown",
        email: p.email,
        role: p.role,
      }));
    },
    staleTime: 5 * 60_000,
  });

  const { data: dispositionsData = EMPTY_DISPOSITIONS } = useQuery({
    queryKey: ["dispositions", organizationId],
    enabled: !!organizationId,
    queryFn: async () => {
      const ds = await dispositionsSupabaseApi.getAll(organizationId!);
      return ds.map((d) => ({
        id: d.id,
        name: d.name,
        color: d.color,
        requireNotes: d.requireNotes,
        minNoteChars: d.minNoteChars,
        callbackScheduler: d.callbackScheduler,
        appointmentScheduler: d.appointmentScheduler,
        automationTrigger: d.automationTrigger,
        automationName: d.automationName,
        campaignAction: d.campaignAction || 'none',
        dncAutoAdd: d.dncAutoAdd || false,
        countsAsContacted: d.countsAsContacted ?? false,
        pipeline_stage_id: d.pipelineStageId ?? null,
      }));
    },
    staleTime: 1000 * 60 * 10, // 10 minutes
  });

  const { data: scriptsData = EMPTY_SCRIPTS } = useQuery({
    queryKey: ["scripts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("call_scripts")
        .select("*")
        .eq("active", true);
      if (error) throw error;
      return data || [];
    },
    staleTime: 1000 * 60 * 10,
  });

  const { data: leadStagesData = EMPTY_LEAD_STAGES } = useQuery({
    queryKey: ["leadStages", organizationId],
    queryFn: () => pipelineSupabaseApi.getLeadStages(organizationId),
    enabled: !!organizationId,
    staleTime: 1000 * 60 * 60, // 1 hour
  });

  // Pipeline stages for conversion detection (convert_to_client)
  const { data: pipelineStagesForConversion = [] } = useQuery({
    queryKey: ["pipelineStagesConversion"],
    queryFn: async () => {
      const { data } = await supabase
        .from("pipeline_stages")
        .select("id, convert_to_client")
        .eq("pipeline_type", "lead");
      return (data || []) as Array<{ id: string; convert_to_client: boolean }>;
    },
    staleTime: 1000 * 60 * 60,
  });



  /* --- effects for syncing query data to state if needed --- */
  // Note: We prefer using the data from useQuery directly, but some effects or
  // handlers might expect these states. We'll update them via useEffect for compatibility.
  useEffect(() => {
    setDispositions(dispositionsData);
  }, [dispositionsData]);

  useEffect(() => {
    setAvailableScripts(scriptsData);
  }, [scriptsData]);

  useEffect(() => {
    setLeadStages(leadStagesData);
  }, [leadStagesData]);

  const [hasMoreLeads, setHasMoreLeads] = useState(true);
  const [currentOffset, setCurrentOffset] = useState(0);
  const BATCH_SIZE = 50;

  /**
   * Lock-mode lead loader (Team / Open Pool).
   * Calls getNextLead() to atomically fetch + lock one lead,
   * then fetches its full joined data and sets it as leadQueue[0].
   * Returns true if a lead was loaded, false if queue is empty.
   *
   * Accepts an optional campaignType override so callers don't depend
   * on `selectedCampaign` being available in the closure. When omitted,
   * the type is fetched directly from the campaigns table (self-sufficient).
   */
  const performLockModeLoad = useCallback(async (overrideCampaignType?: string): Promise<boolean | null> => {
    if (!selectedCampaignId) return false;
    const transition = beginTransition(false)!;
    const isCurrent = transition.isScopeCurrent;
    const confirmTeamDisplay = beginTeamLeadDisplayLoad();
    setLoadingLeads(true);
    try {
      // Resolve campaign type: use override, then closure, then fetch from DB
      let resolvedType = overrideCampaignType || selectedCampaignType;
      let campaignData: any = null;
      if (!resolvedType) {
        const { data } = await supabase
          .from("campaigns")
          .select("type, queue_filters, max_attempts")
          .eq("id", selectedCampaignId)
          .maybeSingle() as { data: any };
        campaignData = data;
        resolvedType = data?.type;
      }
      if (!resolvedType) {
        console.error("[loadLockModeLead] Could not resolve campaign type");
        setLoadingLeads(false);
        return false;
      }

      // Fetch manager-set filters from the campaign record
      if (!campaignData) {
        const { data } = await supabase
          .from("campaigns")
          .select("queue_filters, max_attempts")
          .eq("id", selectedCampaignId)
          .maybeSingle();
        campaignData = data;
      }
      const filters: QueueFilters = (campaignData?.queue_filters as QueueFilters) ?? {};

      if (!isCurrent()) return null;
      const lock = await getNextLead(selectedCampaignId, resolvedType, filters);
      if (!isCurrent()) {
        if (lock) await releaseLock(lock.id);
        return null;
      }
      if (!lock) {
        setConfirmedLockLeadId(null);
        setLeadQueue([]);
        setHasMoreLeads(false);
        emitQueueMetricsRefresh();
        return false;
      }

      // Enrich with full leads table data (campaign_leads row from RPC lacks joined fields)
      const { data: fullRow } = await supabase
        .from("campaign_leads")
        .select("*, lead:leads(*)")
        .eq("id", lock.id)
        .maybeSingle();

      if (!isCurrent()) { await releaseLock(lock.id); return null; }
      let merged: any = lock;
      if (fullRow) {
        const { lead: leadData, ...campaignLead } = fullRow as any;
        merged = {
          ...(leadData || {}),
          ...campaignLead,
          state: campaignLead.state || leadData?.state || "",
          id: campaignLead.id,
          lead_id: leadData?.id || campaignLead.lead_id,
          // The master row exactly as RLS returned it (null when hidden). Read only by the
          // Team/Open details card and the conversion gate — never by the calling path.
          master_lead: leadData ?? null,
        };
      }

      commitQueue([merged], merged.id);
      // Lock is now server-confirmed for this agent (claim RPC returned this row)
      // — the contact card may reveal. Set together with the lead so reveal and
      // data land in the same render.
      setConfirmedLockLeadId(lock.id);
      confirmTeamDisplay(lock);
      setHasMoreLeads(false); // lock mode = one lead at a time
      // Start heartbeat using campaign_leads.id (the lock key)
      startHeartbeat(lock.id, () => {
        if (!isCurrent()) return;
        if (dispositionVisitRef.current.key !== `${navigationScope}:${lock.id}`) return;
        // Mask a lost lock immediately. A draft must survive a failed save or
        // renewal; otherwise preserve the existing next-lead recovery behavior.
        setConfirmedLockLeadId(null);
        emitQueueMetricsRefresh();
        if (pendingDispositionDraftRef.current || dispositionSaveRef.current || isBusy() || ["dialing", "active", "incoming"].includes(twilioCallStateRef.current)) {
          setIsPaused(true);
          toast.error("Lead lock was lost. Your draft is retained; refresh the queue before continuing.");
        } else {
          reloadLockLeadRef.current();
        }
      });
      emitQueueMetricsRefresh();
      return true;
    } catch (err) {
      if (!isCurrent()) return null;
      console.error("[loadLockModeLead] Error:", err);
      setConfirmedLockLeadId(null);
      setIsPaused(true);
      toast.error("Failed to load next lead. Queue remains paused.");
      return null;
    } finally {
      if (isCurrent()) setLoadingLeads(false);
      transition.finish();
    }
  }, [selectedCampaignId, selectedCampaignType, getNextLead, startHeartbeat, beginTeamLeadDisplayLoad, navigationScope, beginTransition, commitQueue, releaseLock, setLeadQueue, isBusy]);

  // Serialize claims across campaign changes; stale claims are released before another claim starts.
  const loadLockModeLead = useCallback((override?: string): Promise<boolean | null> => {
    const previous = lockLoadRef.current;
    if (previous?.scope === navigation.scopeIdentity) return previous.promise;
    const scope = navigation.scopeIdentity;
    const ownsVisit = captureVisit();
    const promise = (async () => {
      if (previous) await previous.promise;
      if (!ownsVisit()) return null;
      return performLockModeLoad(override);
    })();
    const entry = { scope, promise }; lockLoadRef.current = entry;
    void promise.finally(() => { if (lockLoadRef.current === entry) lockLoadRef.current = null; });
    return promise;
  }, [navigation.scopeIdentity, captureVisit, performLockModeLoad]);

  reloadLockLeadRef.current = () => { void loadLockModeLead(); };

  const fetchLeadsBatch = useCallback(async (campaignId: string, offset: number, clear = false) => {
    const scope = navigationScope;
    const revision = captureVisit();
    setLoadingLeads(true);
    try {
      const leads = await getCampaignLeads(campaignId, organizationId, BATCH_SIZE, offset);
      if (scopeRef.current !== scope || !revision()) return;
      if (leads.length < BATCH_SIZE) {
        setHasMoreLeads(false);
      } else {
        setHasMoreLeads(true);
      }
      
      if (clear) {
        if (!revision()) return;
        commitQueue(leads, leads[0]?.id ?? null);
        setCurrentOffset(BATCH_SIZE);
      } else {
        setLeadQueue(prev => [...prev, ...leads.filter(lead => !prev.some(existing => existing.id === lead.id))]);
        setCurrentOffset(prev => prev + BATCH_SIZE);
      }
    } catch (err: any) {
      if (scopeRef.current !== scope) return;
      console.error("[Dialer] Fetch Error (batch):", err);
      toast.error("Failed to load leads: " + (err.message || "Unknown error"));
    } finally {
      if (scopeRef.current === scope) setLoadingLeads(false);
    }
  }, [organizationId, navigationScope, captureVisit, commitQueue, setLeadQueue]);

  useEffect(() => {
    if (!selectedCampaignId) {
      setLeadQueue([]);
      setCurrentLeadIndex(0);
      setCurrentOffset(0);
      setHasMoreLeads(true);
      return;
    }

    // For lock-mode campaigns, we need the campaign type to be resolved.
    // If selectedCampaign isn't available yet (e.g. campaigns haven't loaded),
    // the loadLockModeLead function will self-resolve the type from the DB.
    // However, we also need lockMode to be correctly computed, which depends
    // on selectedCampaign. If campaigns haven't loaded yet and lockMode is
    // incorrectly false, we'd run the wrong path. Guard against this:
    if (lockMode === false && !hasSelectedCampaign) {
      // campaigns not loaded yet — lockMode may be incorrectly false.
      // Wait for campaigns to load before deciding the loading path.
      return;
    }

    // EXPLICIT dial-access gate. `selectedCampaignId` comes straight from the `?campaign=`
    // query string, and `campaigns` is filtered to the DIALABLE set, so a campaign this
    // user may manage but not dial (another agent's Personal campaign) resolves to
    // `undefined` here. Previously only the race guard above happened to block this path;
    // that was a loading guard, not an access rule. `useDialerSession` clears the bad
    // param and `start_dialer_session` refuses server-side, but no lead may load either.
    if (!hasSelectedCampaign) {
      setLeadQueue([]);
      setCurrentLeadIndex(0);
      setCurrentOffset(0);
      setHasMoreLeads(false);
      setLoadingLeads(false);
      return;
    }

    const scope = navigationScope;
    const request = ++queueLoadRef.current;
    let cancelled = false;
    const isCurrent = () => !cancelled && scopeRef.current === scope && queueLoadRef.current === request;
    // Do not publish a partial queue while a late resume response can still move it.
    const loadWithResume = async () => {
      const transition = beginTransition(false)!;
      setLoadingLeads(true);
      try {
        const leads = await getCampaignLeads(selectedCampaignId, organizationId, BATCH_SIZE, 0);
        if (!isCurrent()) return;
        const sorted = sortQueue(leads as CampaignLead[], new Date());
        const eligible = (lead: CampaignLead) => getLeadTier(lead, new Date()) !== 4
          && !lead.dnc_suppressed && !TERMINAL_STATUSES.includes(lead.status || "");
        let selectedId = sorted.find(eligible)?.id ?? null;
        if (user?.id) {
          const { data: saved } = await (supabase as any).from('dialer_queue_state')
            .select('current_lead_id, updated_at').eq('user_id', user.id)
            .eq('campaign_id', selectedCampaignId).maybeSingle();
          if (!isCurrent()) return;
          if (saved && Date.now() - new Date(saved.updated_at).getTime() < 60 * 60_000) {
            const resume = sorted.find(l => (l.lead_id || l.id) === saved.current_lead_id && eligible(l));
            if (resume) selectedId = resume.id;
          }
        }
        if (!isCurrent()) return;
        commitQueue(sorted, selectedId);
        setCurrentOffset(BATCH_SIZE); setHasMoreLeads(leads.length === BATCH_SIZE);
      } catch (err) {
        if (isCurrent()) toast.error("Failed to load leads: " + (err instanceof Error ? err.message : "Unknown error"));
      } finally {
        if (isCurrent()) setLoadingLeads(false);
        transition.finish();
      }
    };

    if (lockMode) {
      // Team / Open Pool: atomic lock-based single-lead loading
      // Pass the campaign type explicitly to avoid closure staleness
      void loadLockModeLead(selectedCampaignType);
    } else {
      void loadWithResume();
    }
    return () => { cancelled = true; };
  }, [selectedCampaignId, hasSelectedCampaign, selectedCampaignType, lockMode, user?.id, organizationId, navigationScope, beginTransition, commitQueue, loadLockModeLead, setCurrentLeadIndex, setLeadQueue]);
  // Reset hasDialedOnce when campaign changes so the first call must always be manual
  useEffect(() => {
    hasDialedOnce.current = false;
    return () => { hasDialedOnce.current = false; };
  }, [navigationScope]);

  // Scope the outbound caller-ID pool to this campaign's Number Group (Phase 2g).
  useEffect(() => {
    setCallerIdCampaignGroupId(campaignGroupId);
    return () => {
      setCallerIdCampaignGroupId(null);
    };
  }, [campaignGroupId, setCallerIdCampaignGroupId]);

  // Load more leads when we get close to the end of the queue (Personal only)
  useEffect(() => {
    if (!lockMode && selectedCampaignId && hasMoreLeads && !loadingLeads && leadQueue.length > 0) {
      if (currentLeadIndex >= leadQueue.length - 10) {
        fetchLeadsBatch(selectedCampaignId, currentOffset);
      }
    }
  }, [lockMode, currentLeadIndex, leadQueue.length, selectedCampaignId, hasMoreLeads, loadingLeads, currentOffset, fetchLeadsBatch]);

  // Persist queue preferences to localStorage
  useEffect(() => { localStorage.setItem(QUEUE_SORT_KEY, queueSort); }, [queueSort]);
  useEffect(() => { localStorage.setItem(QUEUE_FILTER_KEY, JSON.stringify(queueFilter)); }, [queueFilter]);
  useEffect(() => { localStorage.setItem(QUEUE_PREVIEW_KEY, JSON.stringify(queuePreviewFields)); }, [queuePreviewFields]);

  // Sorted + filtered view of the lead queue (display only — underlying queue order unchanged)
  const displayQueue = useMemo(() => {
    let q = leadQueue.map((lead, originalIndex) => ({ lead, originalIndex }));

    // Apply filters
    if (queueFilter.status) q = q.filter(({ lead }) => lead.status === queueFilter.status);
    if (queueFilter.state) q = q.filter(({ lead }) => normalizeState(lead.state) === queueFilter.state);
    if (queueFilter.leadSource) q = q.filter(({ lead }) => (lead.source || '').toLowerCase() === queueFilter.leadSource.toLowerCase());
    q = q.filter(({ lead }) => {
      const attempts = lead.call_attempts || 0;
      const score = lead.lead_score ?? 5;
      return attempts >= queueFilter.minAttempts && attempts <= queueFilter.maxAttempts
        && score >= queueFilter.minScore && score <= queueFilter.maxScore;
    });

    // ── Campaign max_attempts enforcement: hide leads that exceeded max attempts ──
    const campaignMaxAttempts = selectedCampaign?.max_attempts;
    if (campaignMaxAttempts != null && campaignMaxAttempts > 0) {
      q = q.filter(({ lead }) => (lead.call_attempts || 0) < campaignMaxAttempts);
    }

    // Apply sort
    switch (queueSort) {
      case 'smart': {
        // ── Change 7: 4-tier smart sort ──
        const now = new Date();
        q.sort((a, b) => {
          const tierA = getLeadTier(a.lead as CampaignLead, now);
          const tierB = getLeadTier(b.lead as CampaignLead, now);
          if (tierA !== tierB) return tierA - tierB;
          // Within Tier 4: soonest due timestamp first
          if (tierA === 4) {
            const tsA = a.lead.retry_eligible_at || a.lead.callback_due_at || '';
            const tsB = b.lead.retry_eligible_at || b.lead.callback_due_at || '';
            if (tsA && tsB) return new Date(tsA as string).getTime() - new Date(tsB as string).getTime();
          }
          return a.originalIndex - b.originalIndex;
        });
        break;
      }
      case 'age_oldest':
        q.sort((a, b) => new Date(a.lead.created_at || 0).getTime() - new Date(b.lead.created_at || 0).getTime());
        break;
      case 'attempts_fewest':
        q.sort((a, b) => (a.lead.call_attempts || 0) - (b.lead.call_attempts || 0));
        break;
      case 'timezone':
        q.sort((a, b) => (a.lead.state || '').localeCompare(b.lead.state || ''));
        break;
      case 'score_high':
        q.sort((a, b) => (b.lead.lead_score ?? 5) - (a.lead.lead_score ?? 5));
        break;
      case 'name_az':
        q.sort((a, b) => (a.lead.first_name || '').localeCompare(b.lead.first_name || ''));
        break;
    }

    return q;
  }, [leadQueue, queueSort, queueFilter, selectedCampaign?.max_attempts]);

  // Unique values for filter dropdowns (derived from current queue)
  const uniqueStatuses = useMemo(() => [...new Set(leadQueue.map(l => l.status).filter(Boolean))], [leadQueue]);
  const uniqueStates = useMemo(() => {
    const states = leadQueue.map(l => normalizeState(l.state)).filter(Boolean) as string[];
    return [...new Set(states)].sort();
  }, [leadQueue]);
  const uniqueSources = useMemo(() => [...new Set(leadQueue.map(l => l.source).filter(Boolean))].sort(), [leadQueue]);

  // Helper: render a preview field value for a lead card
  function renderQueuePreviewValue(lead: any, field: string): string {
    switch (field) {
      case 'age': {
        if (!lead.created_at) return '—';
        const days = Math.floor((Date.now() - new Date(lead.created_at).getTime()) / 86400000);
        return days === 0 ? 'Today' : `${days}d old`;
      }
      case 'state': return normalizeState(lead.state) || '—';
      case 'source': return lead.source || lead.lead_source || '—';
      case 'attempts': return `${lead.call_attempts || 0} attempt${(lead.call_attempts || 0) !== 1 ? 's' : ''}`;
      case 'status': return lead.status || '—';
      case 'best_time': return lead.best_time_to_call || '—';
      default: return '—';
    }
  }

  const PREVIEW_FIELD_LABELS: Record<string, string> = QUEUE_PREVIEW_FIELD_LABELS;

  // ── 60-second queue re-sort: promotes leads whose retry/callback time has arrived ──
  useEffect(() => {
    if (!selectedCampaignId || lockMode) return;
    const interval = setInterval(() => {
      const now = new Date();
      setLeadQueue(prev => {
        // Guard 1: Never re-sort while a call is active or dialing — would disrupt the live lead
        if (twilioCallState === 'active' || twilioCallState === 'dialing' || twilioCallState === 'incoming') return prev;
        // Guard 2: Never re-sort while wrap-up modal is open — agent is mid-disposition
        if (showWrapUp) return prev;
        // Guard 3: Only sort leads AFTER the current index — current and prior leads must not move
        const head = prev.slice(0, currentLeadIndex + 1);
        const tail = prev.slice(currentLeadIndex + 1);
        const sortedTail = sortQueue(tail as CampaignLead[], now);
        const updated = [...head, ...sortedTail] as typeof prev;
        if (queueOrderChanged(prev as CampaignLead[], updated)) {
          toast("Queue updated — new leads are now eligible", { duration: 2000 });
          return updated;
        }
        return prev;
      });
    }, 60_000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCampaignId, lockMode, twilioCallState, showWrapUp, currentLeadIndex]);

  const fetchHistory = useCallback(
    async (
      leadId: string,
      opts?: { signal?: AbortSignal; campaignLeadId?: string | null }
    ) => {
    const isCurrent = captureVisit();
    const signal = opts?.signal;
    if (isBusy()) return;
    historySessionCacheRef.current.delete(leadId);
    setLoadingHistory(true);
    try {
      const data = await getLeadHistory(leadId, organizationId, {
        signal,
        campaignLeadId: opts?.campaignLeadId,
      });
      if (!signal?.aborted && isCurrent()) {
        historySessionCacheRef.current.set(leadId, data);
        setHistory(data);
      }
    } catch (err: any) {
      if (err.name !== 'AbortError' && err.message !== 'Aborted') {
        console.warn("Failed to load history:", err);
      }
    } finally {
      if (!signal?.aborted && isCurrent()) {
        setLoadingHistory(false);
      }
    }
  }, [organizationId, captureVisit, isBusy]);

  /** Refetch timeline for a lead when the voice pipeline delivers `recording_url` after wrap-up (no isAdvancing guard). */
  const refreshHistoryForLeadQuiet = useCallback(
    async (leadId: string, campaignLeadId?: string | null) => {
      try {
        const data = await getLeadHistory(leadId, organizationId, {
          campaignLeadId,
        });
        historySessionCacheRef.current.set(leadId, data);
        if (currentLeadIdForHistoryRef.current === leadId) {
          setHistory(data);
        }
      } catch (e) {
        console.warn("[DialerPage] Quiet history refresh failed:", e);
      }
    },
    [organizationId]
  );

  const scheduleRecordingHistoryRefresh = useCallback(
    (leadId: string) => {
      const campaignLeadId = lastDialCampaignLeadIdRef.current;
      recordingHistoryRetryTimersRef.current.forEach(clearTimeout);
      recordingHistoryRetryTimersRef.current = [];
      for (const ms of [3000, 12000, 35000, 60000]) {
        const tid = window.setTimeout(() => {
          void refreshHistoryForLeadQuiet(leadId, campaignLeadId);
        }, ms);
        recordingHistoryRetryTimersRef.current.push(tid);
      }
    },
    [refreshHistoryForLeadQuiet]
  );

  useEffect(
    () => () => {
      recordingHistoryRetryTimersRef.current.forEach(clearTimeout);
      recordingHistoryRetryTimersRef.current = [];
    },
    []
  );

  // ── Debounced Lead Transition: orchestrates all lead-dependent fetches ──
  // Prevents ERR_INSUFFICIENT_RESOURCES by debouncing + serializing fetches
  // when currentLeadIndex changes rapidly (e.g. skip-spam).
  useEffect(() => {
    // Clear stale data immediately on lead change
    if (!currentLead) {
      setHistory([]);
      setHistoryLeadId(null);
      setAssignedAgentName(null);
      setIsTransitioning(false);
      return;
    }

    // Show skeleton immediately
    setIsTransitioning(true);

    // Cancel any pending debounce from previous lead change
    if (leadTransitionRef.current) {
      clearTimeout(leadTransitionRef.current);
    }

    const controller = new AbortController();
    const leadId = currentLead.lead_id || currentLead.id;
    const agentId = currentLead.assigned_agent_id;

    const cached = historySessionCacheRef.current.get(leadId);
    if (cached) {
      setHistory(cached);
      setHistoryLeadId(leadId);
      setLoadingHistory(false);
    } else {
      setHistory([]);
      setHistoryLeadId(null);
      setLoadingHistory(true);
    }

    // 0ms — yield one tick so rapid lead switches still batch-cancel via clearTimeout above
    leadTransitionRef.current = setTimeout(async () => {
      const historyPromise = getLeadHistory(leadId, organizationId, {
        signal: controller.signal,
        campaignLeadId: currentLead.id,
      });
      const profilePromise = agentId
        ? supabase
            .from("profiles")
            .select("first_name, last_name")
            .eq("id", agentId)
            .maybeSingle()
        : Promise.resolve({ data: null as { first_name?: string; last_name?: string } | null });

      const [histOutcome, profOutcome] = await Promise.allSettled([historyPromise, profilePromise]);

      if (controller.signal.aborted) return;

      if (histOutcome.status === "fulfilled") {
        const data = histOutcome.value;
        historySessionCacheRef.current.set(leadId, data);
        setHistory(data);
        setHistoryLeadId(leadId);
        setLoadingHistory(false);
      } else {
        const err = histOutcome.reason;
        if (err?.name !== "AbortError" && err?.message !== "Aborted") {
          console.warn("Failed to load history:", err);
          toast.error("Failed to load history");
        }
        setLoadingHistory(false);
        setHistoryLeadId(leadId);
      }

      if (!agentId) {
        setAssignedAgentName(null);
      } else if (profOutcome.status === "fulfilled") {
        const profRes = profOutcome.value as { data: { first_name?: string; last_name?: string } | null };
        if (profRes?.data) {
          const p = profRes.data;
          setAssignedAgentName(`${p.first_name || ""} ${p.last_name || ""}`.trim());
        } else {
          setAssignedAgentName(null);
        }
      } else {
        setAssignedAgentName(null);
      }

      if (!controller.signal.aborted) {
        setIsTransitioning(false);
      }
    }, 0);

    return () => {
      controller.abort();
      if (leadTransitionRef.current) {
        clearTimeout(leadTransitionRef.current);
        leadTransitionRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLead?.id, currentLead?.lead_id, organizationId]);

  // ── Scroll history to bottom on new items or lead change ──
  const prevHistoryLenRef = useRef(0);
  useEffect(() => {
    if (history.length !== prevHistoryLenRef.current || !isTransitioning) {
      prevHistoryLenRef.current = history.length;
      // Small raf delay to let DOM paint the new items
      requestAnimationFrame(() => {
        historyEndRef.current?.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
      });
    }
  }, [history.length, currentLead?.id, isTransitioning]);

  // Effective retry interval in minutes: prefer canonical retry_interval_minutes,
  // fall back to retry_interval_hours*60, then the 1440 (24h) default. The ONE
  // retry-timing source for the client — skip suppression windows, the local
  // queue-tier reshuffle (applyDispositionToQueue), and Personal-skip retry. The
  // authoritative DB retry_eligible_at is written server-side by
  // advance_campaign_lead from campaigns.retry_interval_minutes (invariant #19).
  const getRetryIntervalMinutes = useCallback((): number => {
    if (retryIntervalMinutes != null && retryIntervalMinutes > 0) return retryIntervalMinutes;
    if (retryIntervalHours > 0) return retryIntervalHours * 60;
    return 1440;
  }, [retryIntervalMinutes, retryIntervalHours]);

  /* --- queue lifecycle --- */

  /**
   * Applies a disposition's queue behavior (retry / callback / permanent remove),
   * re-sorts the queue, and advances the dialer head to the next dialable lead.
   * Called after every disposition save in both the manual and auto-dispose paths.
   */
  const applyQueueLifecycle = useCallback((
    disposedLead: CampaignLead,
    dispositionName: string,
    callbackDueAt: string | null,
  ) => {
    const now = new Date();
    const newQueue = applyDispositionToQueue(getSelection().queue as CampaignLead[], disposedLead,
      dispositionName, getRetryIntervalMinutes(), callbackDueAt, now);
    const next = newQueue.find(lead => lead.id !== disposedLead.id
      && !TERMINAL_STATUSES.includes(lead.status || '') && !lead.dnc_suppressed
      && getLeadTier(lead, now) !== 4);
    if (!next) setAutoDialEnabled(false);
    commitQueue(newQueue, next?.id ?? null);
  }, [getRetryIntervalMinutes, getSelection, commitQueue]);

  /* --- call handlers --- */

  const [showCallerIdWarning, setShowCallerIdWarning] = useState(false);
  const [pendingCall, setPendingCall] = useState<{
    leadPhone: string;
    contactId: string;
    proposedNumber: string;
    previousNumber: string;
  } | null>(null);

  const [pendingOverrideId, setPendingOverrideId] = useState<string | null>(null);

  const _executeLeadSelect = useCallback((idx: number) => {
    if (!canNavigate()) return;
    setCurrentLeadIndex(idx);
    setShowWrapUp(false);
    setSelectedDisp(null); setNoteText(""); setCurrentCallId(null);
    savedDraftRef.current = null;
  }, [canNavigate, setCurrentLeadIndex]);

  // ── Lead Selection Handler (with isAdvancing guard) ──
  const handleLeadSelect = useCallback((idx: number) => {
    if (!canNavigate()) return;
    if (idx === currentLeadIndex) return;

    const lead = leadQueue[idx];
    if (!lead) return;
    if (lead.dnc_suppressed || TERMINAL_STATUSES.includes(lead.status || "")) {
      toast.error("This lead is no longer eligible in the campaign queue.");
      return;
    }
    if (getLeadTier(lead as CampaignLead, new Date()) === 4) {
      // Show confirmation modal for Tier 4 instead of blocking entirely
      setPendingOverrideId(lead.id);
      if (autoDialEnabled) setAutoDialEnabled(false);
      return;
    }

    _executeLeadSelect(idx);
  }, [currentLeadIndex, leadQueue, autoDialEnabled, _executeLeadSelect, canNavigate]);

  const confirmOverrideSelect = useCallback(() => {
    if (pendingOverrideId === null) return;
    const index = leadQueue.findIndex(lead => lead.id === pendingOverrideId);
    if (index >= 0) _executeLeadSelect(index);
    else toast.error("This lead is no longer in the queue.");
    setPendingOverrideId(null);
  }, [pendingOverrideId, leadQueue, _executeLeadSelect]);

  const handleAdvance = useCallback(async () => {
    if (!canNavigate() || getSelection().selectedId !== currentLead?.id) return;
    const leadId = currentLead?.id;
    const visit = dispositionVisitRef.current.generation;
    const transition = beginTransition(false)!;
    try {
      if (lockMode && leadId) await releaseLock(leadId);
      if (dispositionVisitRef.current.generation !== visit) return;
      setShowWrapUp(false); setSelectedDisp(null); setNoteText(""); setNoteError(false);
      setCurrentCallId(null); setClaimRingActive(false); cancelClaimTimer();
      setIsEditingContact(false); setEditForm({});
      if (lockMode && leadId) {
        stopHeartbeat(); setConfirmedLockLeadId(null);
        await loadLockModeLead();
        return;
      }
      const index = leadQueue.findIndex(lead => lead.id === leadId);
      const next = leadQueue.findIndex((lead, i) => i > index && !TERMINAL_STATUSES.includes(lead.status || '')
        && !lead.dnc_suppressed && getLeadTier(lead as CampaignLead, new Date()) !== 4);
      if (next >= 0) setCurrentLeadIndex(next);
      else { setAutoDialEnabled(false); toast.info("No more dialable leads ready right now."); }
    } catch (error) {
      setIsPaused(true);
      toast.error(error instanceof Error ? error.message : "Unable to release this lead. Please retry.");
    } finally {
      transition.finish();
    }
  }, [lockMode, currentLead?.id, leadQueue, stopHeartbeat, releaseLock, loadLockModeLead, cancelClaimTimer, beginTransition, canNavigate, getSelection, setCurrentLeadIndex]);

  /**
   * The ONE shared call into the canonical advancement RPC. Both the auto No-Answer
   * path and the manual Save & Next / Save Only paths route through here so the DB
   * persists call_attempts / last_called_at / retry_eligible_at / status / callback
   * fields exactly once per call, and local React state can be derived from the
   * persisted row (never advances independently of the server). Sets the re-dial
   * guard (#5) for the duration so the same lead cannot be redialed before its row
   * is persisted. Returns the advanced row, or null on failure (failure surfaces).
   */
  const runAdvanceCampaignLead = useCallback(async (args: Omit<DispositionInput, "operationId">) => {
    const ownsVisit = captureVisit();
    const visitKey = `${args.campaignLeadId}:${dispositionVisitRef.current.generation}`;
    pendingAdvanceRef.current = args.campaignLeadId;
    try {
      if (args.callId) await verifyOutboundAdmission(args.callId);
      const persisted = await persistCurrentDisposition({ ...args, visitKey });
      if (ownsVisit()) adoptPersistedClaim(persisted.claimed_lead_id);
      return persisted;
    } catch (error) {
      setIsPaused(true);
      toast.error(error instanceof Error ? error.message : "Disposition save failed. Keep this lead open and retry.");
      return null;
    } finally {
      if (pendingAdvanceRef.current === args.campaignLeadId) pendingAdvanceRef.current = null;
    }
  }, [persistCurrentDisposition, adoptPersistedClaim, captureVisit]);

  const handleSkip = useCallback(async () => {
    if (!canNavigate() || getSelection().selectedId !== currentLead?.id) return;
    const transition = beginTransition();
    if (!transition) return;
    const skippedLead = currentLead;
    const visit = dispositionVisitRef.current.generation;
    try {
    // ── Team / Open: per-agent skip suppression, then release + advance ──
    // Skip must NOT increment attempts and must NOT write a global
    // retry_eligible_at (that would hide the lead from ALL agents). Instead we
    // write a per-agent suppression row; get_next_queue_lead excludes the
    // current agent's active suppressions, so the lead stays available to other
    // eligible agents.
    if (lockMode && currentLead?.id) {
      const campaignLeadId = currentLead.id as string;

      if (organizationId && user?.id && selectedCampaignId) {
        const suppressedUntil = new Date(
          Date.now() + getRetryIntervalMinutes() * 60_000,
        ).toISOString();
        // Table absent from generated types.ts — narrow cast (same pattern as
        // dialer_queue_state). RLS requires agent_id = auth.uid() AND
        // organization_id = get_org_id(); unique target
        // (organization_id, campaign_lead_id, agent_id, reason).
        const { error: suppErr } = await (supabase as any) // eslint-disable-line @typescript-eslint/no-explicit-any
          .from('campaign_lead_agent_suppressions')
          .upsert(
            {
              organization_id: organizationId,
              campaign_id: selectedCampaignId,
              campaign_lead_id: campaignLeadId,
              agent_id: user.id,
              suppressed_until: suppressedUntil,
              reason: 'skip',
            },
            { onConflict: 'organization_id,campaign_lead_id,agent_id,reason' },
          );
        if (suppErr) throw new Error(suppErr.message);
      }

      // Await the lock release before fetching next lead so the RPC
      // doesn't re-serve the same lead we just skipped.
      await releaseLock(campaignLeadId);
      if (dispositionVisitRef.current.generation !== visit) return;
      stopHeartbeat();
    setIsEditingContact(false);
    setEditForm({});
    setSelectedDisp(null);
    setNoteText("");
    setNoteError(false);
    setCurrentCallId(null);
    setClaimRingActive(false);
    cancelClaimTimer();


      setConfirmedLockLeadId(null); // mask until the next claim re-confirms (Issue 5)
      // Load next lead atomically for Team/Open
      await loadLockModeLead();
      return;
    }

    if (!skippedLead?.id) return;
    const advanced = await runAdvanceCampaignLead({
      campaignLeadId: skippedLead.id, action: "skip", releaseLock: false,
      expectedVersion: skippedLead.disposition_version ?? 0,
    });
    if (!advanced || dispositionVisitRef.current.generation !== visit) return;
    setIsEditingContact(false);
    setEditForm({});
    setSelectedDisp(null);
    setNoteText("");
    setNoteError(false);
    setCurrentCallId(null);
    setClaimRingActive(false);
    cancelClaimTimer();

    applyQueueLifecycle({ ...skippedLead, ...advanced } as CampaignLead, "", null);
    } catch (error) {
      if (dispositionVisitRef.current.generation === visit) {
        setIsPaused(true);
        toast.error("Could not skip this lead: " + (error instanceof Error ? error.message : String(error)));
      }
    } finally {
      transition.finish();
    }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockMode, currentLead, runAdvanceCampaignLead, applyQueueLifecycle, leadQueue.length, stopHeartbeat, releaseLock, loadLockModeLead, cancelClaimTimer, currentLeadIndex, organizationId, user?.id, selectedCampaignId, getRetryIntervalMinutes]);

  /**
   * Server-authoritative campaign-session gate. Returns true only when the selected campaign has
   * (or successfully starts) an authorized dialer session. A matching cached session returns true
   * via the hook's same-campaign short circuit with no server round-trip; a mismatch/unauthorized
   * refusal returns false (the hook shows the truthful error). Every outbound path aborts on false.
   */
  const ensureCampaignSession = useCallback(async (): Promise<boolean> => {
    if (!selectedCampaignId) return true;
    return startServerSession(selectedCampaignId);
  }, [selectedCampaignId, startServerSession]);

  type DialerFromSelection = NonNullable<ReturnType<typeof contactFrom.captureCallSelection>>;
  const initiateCall = async (leadPhone: string, contactId: string, selection: DialerFromSelection, ownsVisit: () => boolean) => {
    const isAttemptCurrent = () => ownsVisit() && selection.isSelectionCurrent?.() !== false;
    if (!user?.id || !campaignRouting || !isAttemptCurrent()) return false;
    const callerNumber = selection.fromNumber || await getSmartCallerId(leadPhone, contactId, {
      localPresenceEnabled: campaignRouting.localPresenceEnabled, contactType: "lead",
    });
    if (!isAttemptCurrent() || !(await ensureCampaignSession()) || !isAttemptCurrent()) return false;
    if (!callerNumber) throw new Error("No eligible outbound caller ID is available for this campaign.");
    lastDialCampaignLeadIdRef.current = currentLead?.id ?? null;
    const opts: MakeCallOptions = {
      contactId: contactId || null, contactType: "lead", campaignId: selectedCampaignId,
      campaignLeadId: currentLead?.id || null,
      contactName: [currentLead?.first_name, currentLead?.last_name].filter(Boolean).join(" ") || null,
      contactPhone: leadPhone, isAttemptCurrent,
      expectedCallerNumber: selection.expectedCallerNumber, oneCallNumberId: selection.oneCallNumberId,
    };
    const callId = await twilioMakeCall(leadPhone, callerNumber, opts);
    if (!ownsVisit()) return false;
    if (!callId) { setIsPaused(true); return false; }
    setCurrentCallId(callId);
    return true;
  };

  const handleSelectCampaign = useCallback(
    async (campaignId: string) => {
      if (!canNavigate()) return;
      // Authorize/start the session FIRST; only switch the selected campaign when it succeeds.
      // A mismatch (an active session for another campaign) or an unauthorized campaign returns
      // false, so the selection does not change and the user stays where they were.
      const ok = await startServerSession(campaignId);
      if (!ok) return;
      setSelectedCampaignId(campaignId);
    },
    [setSelectedCampaignId, startServerSession, canNavigate],
  );

  const handleEndDialerSession = useCallback(async () => {
    if (!canNavigate()) return;
    await endServerSession();
    void reconcileTrustedStats();
    if (lockMode && selectedCampaignId) {
      releaseAllAgentLocks(selectedCampaignId);
      emitQueueMetricsRefresh();
    }
    stopHeartbeat();
    cancelClaimTimer();
    setClaimRingActive(false);
    if (user?.id && selectedCampaignId) {
      void (supabase as any) // eslint-disable-line @typescript-eslint/no-explicit-any
        .from("dialer_queue_state")
        .delete()
        .eq("user_id", user.id)
        .eq("campaign_id", selectedCampaignId);
    }
    // Inbound Calling v2 §6.1: ending a dialing session does NOT tear down the provider-owned Device —
    // the agent stays registered (and reachable for inbound calls, D1) until sign-out.
    setConfirmedLockLeadId(null); // no lock held after session end (Issue 5)
    setSelectedCampaignId(null);
    setLeadQueue([]);
    setCurrentLeadIndex(0);
  }, [
    endServerSession, canNavigate, setCurrentLeadIndex, setLeadQueue,
    reconcileTrustedStats,
    lockMode,
    selectedCampaignId,
    stopHeartbeat,
    cancelClaimTimer,
    user?.id,
    setSelectedCampaignId,
  ]);

  const fromBlock = !campaignRouting ? "Checking campaign phone settings…" : !masterLeadId || contactFrom.canCall ? null
    : contactFrom.error || (contactFrom.pending ? "Confirm the From number before calling."
      : contactFrom.disabled || contactFrom.readiness.call === "checking" ? "Checking the calling number…"
      : readinessLabels[contactFrom.readiness.call] || "Review the From number before calling.");
  const callGateInput = (intent: DialIntent, explicitOnce = false) => ({
    intent, callState: twilioCallState, dispositionSavePending: dispositionSaveRef.current,
    pendingAdvanceForCurrentLead: pendingAdvanceRef.current === currentLead?.id,
    hasCurrentCall: !!currentCallId, showWrapUp,
    hasDraft: hasOutcomeDraft,
    ready: twilioStatus === "ready", hasLead: !!currentLead && !!selectedCampaign,
    eligibilityError: currentLead?.dnc_suppressed || TERMINAL_STATUSES.includes(currentLead?.status || "")
      ? "This lead is no longer eligible in the campaign queue."
      : lockMode && confirmedLockLeadId !== currentLead?.id
      ? "Lead lock is not confirmed. Refresh the queue before calling."
      : (masterLeadId && contactChannels.call) || (explicitOnce ? null : fromBlock),
    busy: isBusy() || loadingLeads, readinessError: twilioErrorMessage,
  });
  const callBlockedReason = callBlockReason(callGateInput("manual"));
  const handleCall = async (intent: DialIntent = "manual", oneCallChoice?: ContactNumberOption) => {
    const gate = callGateInput(intent, !!oneCallChoice);
    const blocked = callBlockReason(gate);
    if (blocked) {
      if (oneCallChoice) throw new Error(blocked);
      if (intent === "manual") toast.error(blocked);
      return;
    }
    if (getSelection().selectedId !== currentLead?.id) {
      if (oneCallChoice) throw new Error("The selected lead changed. Review the new lead before calling.");
      return;
    }
    const selection = oneCallChoice ? contactFrom.captureCampaignOneCall(oneCallChoice)
      : masterLeadId ? contactFrom.captureCallSelection() : {};
    if (!selection) {
      const message = "Review the From number before calling.";
      if (oneCallChoice) throw new Error(message);
      if (intent === "manual") toast.error(message);
      return;
    }
    const transition = beginTransition();
    if (!transition) {
      if (oneCallChoice) throw new Error("Please wait for the current action to finish.");
      return;
    }
    const ownsAttempt = () => transition.isCurrent()
      && (!lockMode || confirmedLockLeadIdRef.current === currentLead?.id);
    const dialDecision = resolveManualDialDecision(gate);
    const preflightOwner = navigation.scopeIdentity;
    setCallPreflightOwner(preflightOwner);
    try {
    // The whole sequence runs through the shared `runGatedCall` helper (src/pages/dialerCallGate.ts)
    // so the ordering guarantee is the tested production path: campaign-session authorization runs
    // BEFORE DNC processing or Twilio dispatch. A false session aborts without a call count.
    // A cached session for a DIFFERENT campaign no longer slips
    // through — the gate goes to the server, which refuses a mismatch.
    let dnc: Awaited<ReturnType<typeof checkDNC>> | null = null;
    const outcome = await runGatedCall({
      isCurrent: ownsAttempt,
      ensureSession: ensureCampaignSession,
      checkDnc: async () => {
        dnc = await checkDNC(currentLead.phone, organizationId, currentLead.id);
        return dnc.blocked;
      },
      onVerificationFailed: (error) => {
        setIsPaused(true);
        toast.error(error instanceof Error ? error.message : "Unable to verify DNC status. Call was not started.");
      },
      onDncBlocked: () => {
        setIsPaused(true);
        if (intent === "auto") {
          toast.warning("Auto Dial paused: this lead is on the agency DNC list.");
          return;
        }
        window.dispatchEvent(new CustomEvent("dnc-warning", { detail: { lead: currentLead, reason: dnc?.match?.reason ?? "" } }));
      },
      incrementStats: () => {
        // Dispatch is not provider admission. Trusted counters reconcile signed facts only.
        hasDialedOnce.current = true;
        callWasAnswered.current = false;
        void reconcileTrustedStats();
      },
      dispatch: () => {
        const contactId = currentLead.lead_id || currentLead.id || "";
        return initiateCall(currentLead.phone, contactId, selection, ownsAttempt);
      },
    });

    if (oneCallChoice && outcome !== "dispatched") {
      throw new Error(outcome === "dnc-blocked" ? "The agency Do Not Call list blocked this call."
        : "The call did not start. Review the lead and its calling number.");
    }
    if (outcome === "dispatched" && dialDecision === "redial") {
      // The new Voice.js dialing transition clears any deferred No Answer timer
      // from the previous attempt. Only the newest attempt owns wrap-up/disposition.
      setShowWrapUp(false);
      setSelectedDisp(null);
      setNoteText("");
      setNoteError(false);
      setCallbackDate(undefined);
      setCallbackTime("");
      setAptTitle("");
      setAptDate("");
      setAptStartTime("");
      setAptEndTime("");
      setAptNotes("");
      lastAdvancedLeadRef.current = null;
    }
    if (outcome === "stale") toast.info("The selected lead changed. Call was cancelled.");
    } finally {
      setCallPreflightOwner(owner => owner === preflightOwner ? null : owner);
      transition.finish();
    }
  };

  const handleManualCall = () => { void handleCall("manual"); };
  const handleAutoCall = () => { void handleCall("auto"); };

  const handleHangUp = useCallback(() => {
    console.log("[Dialer] Hang up — duration:", twilioCallDuration);
    twilioHangUp();
    // Trusted contacted/talk time come from Twilio-backed `calls.duration`
    // (written by twilio-voice-status), not the browser timer. The status
    // callback may land slightly after hangup, so reconcile on a short delay;
    // the Save / Save & Next paths reconcile again as the source of truth.
    window.setTimeout(() => { void reconcileTrustedStats(); }, 4000);
  }, [twilioCallDuration, twilioHangUp, reconcileTrustedStats]);

  const handleAutoDispose = useCallback(async (disposition: Disposition, advance = true) => {
    const lead = currentLead;
    if (!lead || dispositionSaveRef.current) return;
    if (!currentCallId) { setIsPaused(true); return; }
    const ownsVisit = captureVisit();
    const ownsCall = () => ownsVisit() && currentCallIdRef.current === currentCallId;
    const savingDraft = outcomeDraftRef.current;
    const saveOwner = Symbol("disposition-save");
    dispositionSaveOwnerRef.current = saveOwner;
    dispositionSaveRef.current = true; setDispositionSaving(true);
    try {
      const advanced = await runAdvanceCampaignLead({
        campaignLeadId: lead.id,
        callId: currentCallId,
        dispositionId: disposition.id,
        notes: "",
        expectedVersion: lead.disposition_version ?? 0,
        releaseLock: lockMode && advance,
      });
      if (!advanced || !ownsCall()) {
        if (ownsCall()) {
          setShowWrapUp(true); setSelectedDisp(current => current ?? disposition); setIsPaused(true);
        }
        return;
      }
      lastAdvancedLeadRef.current = advanced;
      const latestDraft = outcomeDraftRef.current;
      const newerDraft = latestDraft.fields !== savingDraft.fields
        || (latestDraft.dispositionId !== savingDraft.dispositionId && latestDraft.dispositionId !== disposition.id);
      if (!advance || newerDraft) {
        setLeadQueue(prev => applyPersistedDisposition(prev, lead.id, advanced));
        if (lockMode) emitQueueMetricsRefresh();
      }
      if (newerDraft) {
        // A slow automatic save must not erase edits made while it was pending.
        if (lockMode && advance) { stopHeartbeat(); setConfirmedLockLeadId(null); }
        setShowWrapUp(true); setIsPaused(true);
        return;
      }
      savedDraftRef.current = null;
      setShowWrapUp(false);
      setSelectedDisp(null);
      setNoteText("");
      setNoteError(false);
      setCurrentCallId(null);
      setIsEditingContact(false);
      setEditForm({});
      if (advance && lockMode) {
        stopHeartbeat();
        setConfirmedLockLeadId(null);
        const loaded = await loadLockModeLead();
        if (loaded === false) toast("Queue empty — no more leads available");
      } else if (advance) {
        applyQueueLifecycle({ ...lead, ...advanced } as CampaignLead, disposition.name, null);
      }
      const contactId = lead.lead_id || lead.id;
      historySessionCacheRef.current.delete(contactId);
      void refreshHistoryForLeadQuiet(contactId, lead.id);
      window.setTimeout(() => { void reconcileTrustedStats(); }, 3000);
    } finally {
      if (dispositionSaveOwnerRef.current === saveOwner) {
        dispositionSaveRef.current = false; setDispositionSaving(false);
        dispositionSaveOwnerRef.current = null;
      }
    }
  }, [currentCallId, currentLead, lockMode, applyQueueLifecycle, runAdvanceCampaignLead, loadLockModeLead, stopHeartbeat, reconcileTrustedStats, refreshHistoryForLeadQuiet, captureVisit, setLeadQueue]);

  // Keep refs aligned for async timers (strict ring timeout must not use stale state).
  useEffect(() => {
    twilioCallStateRef.current = twilioCallState;
  }, [twilioCallState]);
  useEffect(() => {
    twilioCurrentCallRef.current = (twilioCurrentCall as TwilioCall | null) ?? null;
  }, [twilioCurrentCall]);
  useEffect(() => {
    lastCallDirectionRef.current = lastCallDirection;
  }, [lastCallDirection]);

  useEffect(() => {
    if (twilioCallState !== "dialing") return;
    if (deferredNoAnswerDisposeTimerRef.current) {
      clearTimeout(deferredNoAnswerDisposeTimerRef.current);
      deferredNoAnswerDisposeTimerRef.current = null;
    }
    outboundDialStartedAtRef.current = Date.now();
  }, [twilioCallState]);

  useEffect(() => {
    return () => {
      if (deferredNoAnswerDisposeTimerRef.current) {
        clearTimeout(deferredNoAnswerDisposeTimerRef.current);
        deferredNoAnswerDisposeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (twilioCallState === "incoming") wasInboundSessionRef.current = true;
    if (twilioCallState === "active" && isVoiceSdkInboundDirection(twilioCurrentCall?.direction)) {
      wasInboundSessionRef.current = true;
    }
    if (twilioCallState === "idle") wasInboundSessionRef.current = false;
  }, [twilioCallState, twilioCurrentCall?.direction]);

  // Track whether the current call was answered (reached "active" state)
  useEffect(() => {
    if (twilioCallState === "active") {
      callWasAnswered.current = true;
    }
  }, [twilioCallState]);

  // ── Strict Ring Timeout Enforcement (DialerPage belt-and-suspenders) ──
  // One interval per `currentCallId` so dialing→active does not reset the window. Skip hangup when
  // Voice.js `getCallStatus() === "open"` (callee answered with TwiML `answerOnBridge`).
  useEffect(() => {
    if (!currentCallId) return;

    const rawLimit = ringTimeoutRef.current;
    const limitSec = Math.max(1, Math.min(600, Number.isFinite(rawLimit) ? rawLimit : 25));
    const startedAt = Date.now();
    let fired = false;

    const iv = window.setInterval(() => {
      if (fired) return;
      const out = lastCallDirectionRef.current === "outbound";
      const st = twilioCallStateRef.current;
      if (!out || (st !== "dialing" && st !== "active")) {
        window.clearInterval(iv);
        return;
      }
      const call = twilioCurrentCallRef.current;
      if (call && !isVoiceSdkInboundDirection(call.direction)) {
        try {
          if (getCallStatus(call) === "open") {
            window.clearInterval(iv);
            return;
          }
        } catch {
          /* ignore */
        }
      }
      if ((Date.now() - startedAt) / 1000 < limitSec) return;
      fired = true;
      window.clearInterval(iv);

      const limitAtFire = limitSec;
      const ringPolicyAtFire = ringTimeoutRef.current;

      void (async () => {
        if (lastCallDirectionRef.current !== "outbound") return;
        const st2 = twilioCallStateRef.current;
        if (st2 !== "dialing" && st2 !== "active") return;
        const c2 = twilioCurrentCallRef.current;
        if (c2 && !isVoiceSdkInboundDirection(c2.direction) && getCallStatus(c2) === "open") {
          console.log("[RingTimeout] Strict path — skip hangup (call status open).", {
            limitSec: limitAtFire,
            ringTimeoutRef: ringPolicyAtFire,
          });
          return;
        }

        console.log(`[RingTimeout] Strict enforcement: ${limitAtFire}s reached. Hanging up.`, {
          ringTimeoutRef: ringPolicyAtFire,
        });
        toast.info(`No answer after ${limitAtFire}s — hanging up.`);
        twilioHangUpRef.current();
      })();
    }, 400);

    return () => window.clearInterval(iv);
  }, [currentCallId]);

  // Reset the ended-state guard only when a new call begins — NOT on every non-ended state.
  // Resetting on "idle" caused a double-fire: ended → idle (200ms reset) → ended (WebRTC destroy notification)
  // would re-process the same call end and advance the lead twice.
  useEffect(() => {
    if (twilioCallState === "dialing" || twilioCallState === "incoming") {
      hasProcessedEndedState.current = false;
      lastProcessedCallIdRef.current = null;
    }
  }, [twilioCallState]);

  // Trigger wrap-up when call ends (covers remote hangup).
  // Ring timeout records No Answer; only running Auto Dial moves to another lead.
  // Manual hang-up of an answered call ALWAYS shows the wrap-up panel.
  useEffect(() => {
    if (twilioCallState === "ended") {
      // Process-once guard: prevent re-firing from dependency changes while still "ended"
      if (hasProcessedEndedState.current) return;

      // Re-entrancy guard: prevent infinite loop
      if (isAutoDispositioningRef.current) return;

      if (wasInboundSessionRef.current) {
        hasProcessedEndedState.current = true;
        callWasAnswered.current = false;
        wasInboundSessionRef.current = false;
        return;
      }

      // Strict process-once-per-call-id guard (must run BEFORE flipping hasProcessedEndedState)
      const callIdToProcess = twilioCurrentCall?.id || twilioCurrentCall?.callControlId || currentCallId;
      if (callIdToProcess && lastProcessedCallIdRef.current === callIdToProcess) {
        return;
      }

      hasProcessedEndedState.current = true;

      if (callIdToProcess) {
        lastProcessedCallIdRef.current = callIdToProcess;
      }

      const wasAnswered = callWasAnswered.current;

      // ── Ring timeout / no answer path — auto-disposition silently ──
      // Twilio can emit `disconnect` before the org ring-timeout window elapses; wait the remainder
      // so auto-dial does not advance early while the PSTN leg may still be ringing.
      if (!wasAnswered) {
        const ownsVisit = captureVisit();
        const endedCallId = currentCallId;
        const ringSec = ringTimeoutRef.current;
        const startedAt = outboundDialStartedAtRef.current ?? Date.now();
        const elapsed = Date.now() - startedAt;
        const remainingMs = Math.max(0, ringSec * 1000 - elapsed);

        const runNoAnswerDispose = () => {
          if (!ownsVisit() || !endedCallId || currentCallIdRef.current !== endedCallId) return;
          deferredNoAnswerDisposeTimerRef.current = null;
          // Save Only can finish this call while its original ring window is still open.
          // Its receipt wins; a late timer must not replace it with No Answer.
          if (lastAdvancedLeadRef.current?.call_id === endedCallId) return;
          // A deliberate repeat call may still be in session/DNC/caller-ID preflight.
          // The old timer owns neither that action nor the new attempt.
          if (isBusy() || !["ended", "idle"].includes(twilioCallStateRef.current)) return;
          isAutoDispositioningRef.current = true;
          try {
            console.log("[DialerPage] Call ended without being answered — auto-dispositioning as No Answer.");
            const noAnswerDisp =
              dispositions.find((d) => d.name.toLowerCase() === "no answer") ||
              dispositions.find((d) => d.name.toLowerCase().includes("no answer"));

            if (outcomeDraftRef.current.hasDraft) {
              setShowWrapUp(true); setIsPaused(true);
              if (noAnswerDisp) setSelectedDisp(current => current ?? noAnswerDisp);
              return;
            }
            if (noAnswerDisp) {
              void handleAutoDispose(noAnswerDisp, timeoutShouldAdvanceRef.current);
            } else {
              setShowWrapUp(true); setIsPaused(true);
              toast.error("No Answer is unavailable. Select an outcome to finish this call.");
            }
          } finally {
            callWasAnswered.current = false;
            isAutoDispositioningRef.current = false;
          }
        };

        if (remainingMs > 0) {
          console.log(
            `[DialerPage] No-answer dispose deferred ${remainingMs}ms to honor ring timeout (${ringSec}s).`,
          );
          deferredNoAnswerDisposeTimerRef.current = setTimeout(runNoAnswerDispose, remainingMs);
        } else {
          runNoAnswerDispose();
        }
        return;
      }

      // ── Answered call path — show wrap-up for manual disposition ──
      setTimeout(() => setShowWrapUp(true), 500);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [twilioCallState, twilioHangUp, twilioCurrentCall, dispositions, handleAutoDispose, handleAdvance, currentCallId]);

  // live local time badge — updates every minute when lead state changes
  useEffect(() => {
    const state = currentLead?.state;
    if (!state) {
      setContactLocalTimeDisplay("");
      return;
    }
    const update = () => {
      const t = getContactLocalTime(state);
      const tz = getContactTimezone(state);
      setContactLocalTimeDisplay(t && tz ? `${t} ${tz}` : t);
    };
    update();
    const interval = setInterval(update, 60000);
    return () => clearInterval(interval);
  }, [currentLead?.state]);

  /* --- keyboard shortcuts --- */

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
    if (!showWrapUp || twilioCallState === "active") return;
    const num = parseInt(e.key, 10);
    if (num >= 1 && num <= 9 && dispositions[num - 1]) {
      handleSelectDisposition(dispositions[num - 1]);
    }
  }
  window.addEventListener("keydown", handleKey);
  return () => window.removeEventListener("keydown", handleKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [showWrapUp, twilioCallState, dispositions]);

  // (Session duration ticker moved to mount effects above)

  // ── Calling Settings: fetch on open ──
  useEffect(() => {
    const effectiveCampaignId = settingsCampaignId ?? selectedCampaignId;
    if (!callingSettingsOpen || !effectiveCampaignId) return;
    setCallingSettingsError(null);
    setCallingSettingsLoading(true);
    // 1. Fetch Campaign Settings
    const fetchCampaign = (supabase
      .from("campaigns")
      .select("max_attempts, calling_hours_start, calling_hours_end, retry_interval_hours, retry_interval_minutes, ring_timeout_seconds, auto_dial_enabled, local_presence_enabled")
      .eq("id", effectiveCampaignId)
      .maybeSingle() as unknown as Promise<any>);

    const fetchPhone = (supabase
      .from("phone_settings")
      .select("ring_timeout")
      .eq("organization_id", organizationId)
      .maybeSingle() as unknown as Promise<any>);

    Promise.all([fetchCampaign, fetchPhone])
      .then(([{ data: campaignData }, { data: phoneData }]: any) => {
        if (campaignData) {
          setIsUnlimited(campaignData.max_attempts === null);
          setMaxAttemptsValue(campaignData.max_attempts ?? 3);
          setCallingHoursStart((campaignData.calling_hours_start as string)?.slice(0, 5) ?? "09:00");
          setCallingHoursEnd((campaignData.calling_hours_end as string)?.slice(0, 5) ?? "21:00");
          // Canonical retry source is retry_interval_minutes. The preset control
          // derives its displayed option (or custom value) from this minute count.
          setRetryIntervalMinutes(
            campaignData.retry_interval_minutes ??
              (campaignData.retry_interval_hours ?? 24) * 60,
          );
          setSettingsAutoDialEnabled(campaignData.auto_dial_enabled ?? true);
          setLocalPresenceEnabled(campaignData.local_presence_enabled ?? true);
        }
        // Ring timeout: campaign value first, then org phone_settings, then default.
        const campaignRing = campaignData?.ring_timeout_seconds;
        if (typeof campaignRing === "number" && campaignRing > 0) {
          setRingTimeoutValue(campaignRing);
        } else if (phoneData?.ring_timeout) {
          setRingTimeoutValue(phoneData.ring_timeout);
        } else {
          setRingTimeoutValue(DEFAULT_OUTBOUND_RING_SEC);
        }
        setCallingSettingsLoading(false);
      })
      .catch((err) => {
        console.warn('[DialerPage] Failed to load calling settings', err);
        setCallingSettingsLoading(false);
      });

    // Settings Access + licensed-state access — best-effort (these columns land
    // with the Build 2a/2b migrations; pre-apply they resolve to the safe default
    // so the modal still opens cleanly without breaking the main settings load).
    (supabase
      .from("campaigns")
      .select("settings_edit_policy, require_licensed_state_access")
      .eq("id", effectiveCampaignId)
      .maybeSingle() as unknown as Promise<{ data: { settings_edit_policy: string | null; require_licensed_state_access: boolean | null } | null }>)
      .then(({ data }) => {
        setSettingsEditPolicy(normalizeSettingsEditPolicy(data?.settings_edit_policy));
        setRequireLicensedStateAccess(data?.require_licensed_state_access ?? false);
      })
      .catch(() => {
        setSettingsEditPolicy("creator_and_admins");
        setRequireLicensedStateAccess(false);
      });

    ((supabase as any)
      .from("campaign_settings_permissions")
      .select("user_id")
      .eq("campaign_id", effectiveCampaignId)
      .eq("permission", "edit_settings") as unknown as Promise<{ data: Array<{ user_id: string }> | null }>)
      .then(({ data }) => {
        const ids = (data ?? []).map((r) => r.user_id);
        setSettingsGrantUserIds(ids);
        originalGrantUserIdsRef.current = ids;
      })
      .catch(() => {
        setSettingsGrantUserIds([]);
        originalGrantUserIdsRef.current = [];
      });
  }, [callingSettingsOpen, settingsCampaignId, selectedCampaignId, organizationId]);

  // Toggle a teammate's grant in the picker (local state; persisted on save).
  const toggleGrantUser = useCallback((userId: string) => {
    setSettingsGrantUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  }, []);

  // True while a call/wrap-up is in progress — saved settings apply to the next call.
  const sessionActive =
    twilioCallState === "dialing" ||
    twilioCallState === "incoming" ||
    twilioCallState === "active" ||
    showWrapUp;

  // Only settings-editors may toggle licensed-state access (UX mirror of the
  // server trigger; fail-open to true until the policy map is ready, matching the
  // gear gating). The effective campaign is the one the settings modal targets.
  const effectiveSettingsCampaignId = settingsCampaignId ?? selectedCampaignId;
  const canEditSelectedSettings = effectiveSettingsCampaignId
    ? (campaignEditPermissions[effectiveSettingsCampaignId] ?? true)
    : true;
  // Licensed-state access only affects Team / Open Pool queues — Personal campaigns
  // use a direct campaign_leads query (no lock RPC), so the filter never runs there.
  const licensedStateApplicable =
    (campaigns.find((c) => c.id === effectiveSettingsCampaignId)?.type ?? "")
      .trim()
      .toUpperCase() !== "PERSONAL";

  const handleSaveCallingSettings = async () => {
    const effectiveCampaignId = settingsCampaignId ?? selectedCampaignId;
    if (!effectiveCampaignId) return;

    // Client-side permission gate (UX only — the BEFORE UPDATE trigger + the
    // update_campaign_settings RPC are the real enforcers). Fails open until the
    // policy map is ready so we never wrongly block.
    const targetCampaign = (campaigns as Array<{ id: string; user_id?: string | null }>).find(
      (c) => c.id === effectiveCampaignId,
    );
    const mayEdit = canEditCampaignSettings(
      {
        id: effectiveCampaignId,
        organization_id: organizationId,
        user_id: targetCampaign?.user_id ?? null,
        settings_edit_policy: campaignSettingsPolicies?.[effectiveCampaignId] ?? settingsEditPolicy,
      },
      profile,
      myGrantSet,
    );
    if (settingsPoliciesReady && !mayEdit) {
      setCallingSettingsError(CAMPAIGN_SETTINGS_COPY.noPermission);
      toast.error(CAMPAIGN_SETTINGS_COPY.noPermission);
      return; // keep the modal open; write nothing
    }

    // Validate BEFORE any write. A blank Max Attempts must never be coerced to 0
    // (Number("") === 0) and silently empty the dialer queue — block instead.
    const enteredMax = maxAttemptsValue === "" ? null : maxAttemptsValue;
    const parsed = campaignSettingsSchema.safeParse({
      isUnlimited,
      maxAttempts: isUnlimited ? null : enteredMax,
      ringTimeout: ringTimeoutValue,
      retryIntervalMinutes: retryIntervalMinutes ?? 1440,
      callingHoursStart,
      callingHoursEnd,
    });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Please fix the highlighted fields.";
      setCallingSettingsError(msg);
      toast.error(msg);
      return; // keep the modal open; write nothing
    }
    setCallingSettingsError(null);

    // Validate the Settings Access section (Zod) before the write.
    const accessParsed = settingsAccessSchema.safeParse({
      policy: settingsEditPolicy,
      userIds: settingsEditPolicy === "specific_users" ? settingsGrantUserIds : [],
    });
    if (!accessParsed.success) {
      const msg = accessParsed.error.issues[0]?.message ?? "Please fix the Settings Access fields.";
      setCallingSettingsError(msg);
      toast.error(msg);
      return; // keep the modal open; write nothing
    }
    const nextPolicy = accessParsed.data.policy;

    setCallingSettingsSaving(true);
    const nextMaxAttempts = parsed.data.maxAttempts; // null (Unlimited) or 1..99 — never 0
    // Canonical retry source is retry_interval_minutes; derive hours (ceil) for legacy/display.
    const nextRetryMinutes = parsed.data.retryIntervalMinutes;
    const nextRetryHours = Math.ceil(nextRetryMinutes / 60);
    // Persist via the SECURITY DEFINER RPC so granted non-owners can save while
    // the BEFORE UPDATE trigger enforces edit-permission server-side (Build 2a).
    // RPC/types land with the migration → narrow cast.
    const { error: campaignError } = await (supabase as any).rpc("update_campaign_settings", {
      p_campaign_id: effectiveCampaignId,
      p_max_attempts: nextMaxAttempts,
      p_calling_hours_start: callingHoursStart,
      p_calling_hours_end: callingHoursEnd,
      p_retry_interval_hours: nextRetryHours,
      p_retry_interval_minutes: nextRetryMinutes,
      p_ring_timeout_seconds: ringTimeoutValue,
      p_auto_dial_enabled: settingsAutoDialEnabled,
      p_local_presence_enabled: localPresenceEnabled,
      p_settings_edit_policy: nextPolicy,
      p_require_licensed_state_access: requireLicensedStateAccess,
    });

    setCallingSettingsSaving(false);

    if (campaignError) {
      const code = (campaignError as { code?: string })?.code;
      const isPermission =
        code === "42501" || /permission/i.test((campaignError as { message?: string })?.message ?? "");
      const msg = isPermission
        ? CAMPAIGN_SETTINGS_COPY.noPermission
        : "Failed to save settings — please try again";
      setCallingSettingsError(msg);
      toast.error(msg);
      console.error("Save error:", { campaignError });
    } else {
      toast.success("Calling settings saved");
      // Mirror every saved field into local campaign state so the active campaign
      // reflects the new settings without a page reload.
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === effectiveCampaignId
            ? {
                ...c,
                max_attempts: nextMaxAttempts,
                calling_hours_start: callingHoursStart,
                calling_hours_end: callingHoursEnd,
                retry_interval_hours: nextRetryHours,
                retry_interval_minutes: nextRetryMinutes,
                ring_timeout_seconds: ringTimeoutValue,
                auto_dial_enabled: settingsAutoDialEnabled,
                local_presence_enabled: localPresenceEnabled,
                settings_edit_policy: nextPolicy,
                require_licensed_state_access: requireLicensedStateAccess,
              }
            : c
        )
      );

      // Persist grant changes. Grants only apply to specific_users / team_leaders;
      // any other policy clears them. Removing a person deletes their grant. RLS
      // re-checks can_edit on every write (server is source of truth).
      const desiredGrants =
        nextPolicy === "specific_users" || nextPolicy === "team_leaders" ? settingsGrantUserIds : [];
      const prevGrants = originalGrantUserIdsRef.current;
      const toAdd = desiredGrants.filter((id) => !prevGrants.includes(id));
      const toRemove = prevGrants.filter((id) => !desiredGrants.includes(id));
      if (toAdd.length > 0 || toRemove.length > 0) {
        try {
          if (toAdd.length > 0) {
            const { error: insErr } = await (supabase as any)
              .from("campaign_settings_permissions")
              .insert(
                toAdd.map((uid) => ({
                  organization_id: organizationId,
                  campaign_id: effectiveCampaignId,
                  user_id: uid,
                  permission: "edit_settings",
                  granted_by: user?.id ?? null,
                })),
              );
            if (insErr) throw insErr;
          }
          if (toRemove.length > 0) {
            const { error: delErr } = await (supabase as any)
              .from("campaign_settings_permissions")
              .delete()
              .eq("campaign_id", effectiveCampaignId)
              .eq("permission", "edit_settings")
              .in("user_id", toRemove);
            if (delErr) throw delErr;
          }
          originalGrantUserIdsRef.current = desiredGrants;
        } catch (grantErr) {
          console.error("Grant sync error:", grantErr);
          toast.error(CAMPAIGN_SETTINGS_COPY.accessSaveFailed);
        }
      }
      // Refresh the UX gating now that policy/grants may have changed.
      void refetchSettingsPolicies();
      void refetchMyGrants();

      // Mid-call safety: skip the imperative queue reshuffle while a call/wrap-up is
      // active. The derived useMemo still enforces the cap on the next lead, so
      // enforcement is preserved — we only avoid a mid-call reshuffle.
      if (
        !sessionActive &&
        effectiveCampaignId === selectedCampaignId &&
        !isUnlimited &&
        nextMaxAttempts != null
      ) {
        const cap = nextMaxAttempts;
        let nextIndex = 0;
        setLeadQueue((prev) => {
          const current = prev[currentLeadIndex];
          const filtered = prev.filter((l) => (l.call_attempts ?? 0) < cap);
          if (filtered.length === 0) {
            nextIndex = 0;
            return filtered;
          }
          if (!current) {
            nextIndex = 0;
            return filtered;
          }
          const at = filtered.findIndex((l) => l.id === current.id);
          nextIndex = at >= 0 ? at : 0;
          return filtered;
        });
        setCurrentLeadIndex(nextIndex);
      }

      // Apply runtime state immediately for the active campaign (no reload needed).
      if (effectiveCampaignId === selectedCampaignId) {
        setAutoDialEnabled(settingsAutoDialEnabled);
        setRetryIntervalMinutes(nextRetryMinutes);
      }

      // Ring timeout: always update the ref so the NEXT dial uses the new value;
      // only push it to the active dial session when this is the active campaign
      // and no call is connected (it applies naturally on the next dial otherwise).
      const mergedAfterSave = resolveOutboundRingSeconds(ringTimeoutValue, null);
      ringTimeoutRef.current = mergedAfterSave;
      const callConnected = twilioCallState === "active";
      if (effectiveCampaignId === selectedCampaignId && !callConnected) {
        twilioApplyDialSessionRingTimeout(mergedAfterSave);
      }
      setCallingSettingsOpen(false);
      setSettingsCampaignId(null);
    }
  };

  // ── Sync Telemetry and Settings (replaces AutoDialer.startSession) ──
  useEffect(() => {
    if (!selectedCampaignId || !organizationId) return;

    let cancelled = false;
    setAutoDialEnabled(false);
    const syncSettings = async () => {
      // 1. Fetch Campaign Settings. Dial delay is a system standard
      // (SYSTEM_AUTO_DIAL_DELAY_MS) — no campaign dial_delay_seconds column.
      const { data: campaignData } = await supabase
        .from("campaigns")
        .select("max_attempts, calling_hours_start, calling_hours_end, retry_interval_hours, retry_interval_minutes, auto_dial_enabled, local_presence_enabled")
        .eq("id", selectedCampaignId)
        .maybeSingle();

      if (cancelled) return;
      if (campaignData) {
        setCallingHoursStart((campaignData.calling_hours_start as string)?.slice(0, 5) ?? "09:00");
        setCallingHoursEnd((campaignData.calling_hours_end as string)?.slice(0, 5) ?? "21:00");
        setRetryIntervalHours(campaignData.retry_interval_hours ?? 24);
        if (campaignData.retry_interval_minutes != null) {
          setRetryIntervalMinutes(campaignData.retry_interval_minutes);
        }
        setAutoDialEnabled(campaignData.auto_dial_enabled === true);
        setSettingsLoadedScope(navigationScope);
        setLocalPresenceEnabled(campaignData.local_presence_enabled ?? true);
      }

      // Licensed-state access flag (Build 2b) — separate best-effort query so a
      // pre-apply missing column can't break the main settings sync. Drives the
      // restricted empty-state copy (the queue filter itself is server-side).
      const { data: licRow, error: licErr } = await (supabase
        .from("campaigns")
        .select("require_licensed_state_access")
        .eq("id", selectedCampaignId)
        .maybeSingle() as unknown as Promise<{ data: { require_licensed_state_access: boolean | null } | null; error: unknown }>);
      if (cancelled) return;
      setRequireLicensedStateAccess(!licErr && licRow ? (licRow.require_licensed_state_access ?? false) : false);

      const { data: ringCampaignRow, error: ringCampaignErr } = await supabase
        .from("campaigns")
        .select("ring_timeout_seconds")
        .eq("id", selectedCampaignId)
        .maybeSingle();

      const campaignRing =
        !ringCampaignErr && ringCampaignRow
          ? (ringCampaignRow as { ring_timeout_seconds?: number | null }).ring_timeout_seconds
          : null;

      // 2. Fetch Global Phone Settings
      const { data: phoneData } = await supabase
        .from("phone_settings")
        .select("ring_timeout")
        .eq("organization_id", organizationId)
        .maybeSingle();

      if (cancelled) return;
      const phoneRing = phoneData?.ring_timeout;
      const effectiveRing = resolveOutboundRingSeconds(campaignRing, phoneRing);
      ringTimeoutRef.current = effectiveRing;
      twilioApplyDialSessionRingTimeout(effectiveRing);
    };

    syncSettings();
    setSessionStats({ calls_made: 0, contacted_calls: 0, total_talk_seconds: 0, policies_sold: 0 });
    twilioInitialize();

    return () => {
      cancelled = true;
    };
  }, [selectedCampaignId, organizationId, user?.id, twilioInitialize, twilioApplyDialSessionRingTimeout, navigationScope, setSessionStats]);

  useEffect(() => {
    if (!activeSessionId || activeSessionCampaignId !== selectedCampaignId || settingsLoadedScope !== navigationScope) return;
    let cancelled = false;
    modeWriteRef.current = modeWriteRef.current.catch(() => {}).then(async () => {
      if (cancelled) return;
      try { await setDialerSessionMode(activeSessionId, autoDialEnabled); }
      catch { if (!cancelled) toast.error("Session mode could not be recorded. Your Auto Dial setting is unchanged."); }
    });
    return () => { cancelled = true; };
  }, [activeSessionId, activeSessionCampaignId, selectedCampaignId, autoDialEnabled, settingsLoadedScope, navigationScope]);

  useEffect(() => {
    return () => {
      twilioApplyDialSessionRingTimeout(null);
    };
  }, [twilioApplyDialSessionRingTimeout]);

  const memoizedCheckHours = useCallback(
    (state: string) => checkCallingHours(state, callingHoursStart, callingHoursEnd),
    [callingHoursStart, callingHoursEnd]
  );

  // Defer auto-dial for a callback that surfaced early but isn't due yet
  // (Build 3, rule 5). Manual dial during the 5-min early window stays allowed.
  const shouldDeferAutoDial = useCallback((lead: any): boolean => { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!lead) return false;
    const due = lead.callback_due_at || lead.scheduled_callback_at;
    if (!due) return false;
    // Another agent's callback should never be in our queue; don't defer on it.
    if (lead.callback_agent_id && user?.id && lead.callback_agent_id !== user.id) return false;
    return new Date(due).getTime() > Date.now();
  }, [user?.id]);

  // ── Two-Lane State Machine Hook ──
  const { machineState, autoDialCountdownActive, cancelAutoDialCountdown } = useDialerStateMachine({
    isAutoDialEnabled: settingsLoadedScope === navigationScope && autoDialEnabled && !isPaused && !fromBlock,
    twilioCallState,
    twilioStatus,
    currentLead,
    hasDialedOnce,
    showWrapUp,
    isAdvancing: isAdvancing || callPreflight || pendingDispositionDraftRef.current,
    dialDelayMs: SYSTEM_AUTO_DIAL_DELAY_MS,
    checkCallingHours: memoizedCheckHours,
    shouldDeferAutoDial,
    onCall: handleAutoCall,
    onBlocked: () => { setIsPaused(true); toast.info("Auto Dial paused: this lead is outside calling hours."); },
  });



  // ── Auto-dial lead closed event (auto-dial OFF) ──
  useEffect(() => {
    const handleLeadClosed = () => {
      handleAdvance();
    };
    window.addEventListener("auto-dial-lead-closed", handleLeadClosed);
    return () => window.removeEventListener("auto-dial-lead-closed", handleLeadClosed);
  }, [handleAdvance]);

  // ── DNC warning event ──
  useEffect(() => {
    const handleDncWarning = (event: Event) => {
      const { lead, reason } = (event as CustomEvent).detail;
      setDncLead(lead);
      setDncReason(reason ?? "");
      setShowDncWarning(true);
    };
    window.addEventListener("dnc-warning", handleDncWarning);
    return () => window.removeEventListener("dnc-warning", handleDncWarning);
  }, []);

  // ── Session end event ──
  useEffect(() => {
    const handleSessionEnd = (event: Event) => {
      const { sessionId, totalLeads, leadsDialed } = (event as CustomEvent).detail;
      setAutoDialSessionStats({ sessionId, totalLeads, leadsDialed });
      setShowSessionEnd(true);
    };
    window.addEventListener("auto-dial-session-end", handleSessionEnd);
    return () => window.removeEventListener("auto-dial-session-end", handleSessionEnd);
  }, []);

  // ── Cache access token for synchronous beforeunload usage ──
  const accessTokenRef = useRef<string>("");
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      accessTokenRef.current = data?.session?.access_token || "";
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      accessTokenRef.current = session?.access_token || "";
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // ── beforeunload: release ALL agent locks + stop heartbeat + cancel claim ──
  useEffect(() => {
    const handleUnload = () => {
      const token = accessTokenRef.current;
      if (lockMode && selectedCampaignId) {
        const sbUrl = import.meta.env.VITE_SUPABASE_URL as string;
        const beaconToken = token || (import.meta.env.VITE_SUPABASE_ANON_KEY as string);
        const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
        releaseAllAgentLocksBeacon(selectedCampaignId, sbUrl, beaconToken, anon);
      }
      stopHeartbeat();
      cancelClaimTimer();
      if (token) bestEffortEndServerSession(token);
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockMode, selectedCampaignId]);

  // ── Inbound answer → start claim timer (Team/Open only) ──
  useEffect(() => {
    if (!lockMode || !currentLead) return;
    if (twilioCallState === "active") {
      if (isVoiceSdkInboundDirection(twilioCurrentCall?.direction)) {
        setClaimRingActive(false);
        return;
      }
      setClaimRingActive(true);
      startClaimTimer(
        currentLead.id as string,
        (currentLead.lead_id || currentLead.id) as string,
        selectedCampaignId || ""
      );
    } else if (twilioCallState === "idle" || twilioCallState === "ended") {
      setClaimRingActive(false);
      // Cancel timer only on idle (ended keeps the card revealed during wrap-up)
      if (twilioCallState === "idle") cancelClaimTimer();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [twilioCallState, lockMode, currentLead?.id]);

  /* --- caller ID selection --- */
  // Redundant helper removed, now using getSmartCallerId from TwilioContext

  /* --- call handlers --- */



  function handleSelectDisposition(d: Disposition) {
    if (dispositionSaveRef.current) return;
    if (selectedDisp?.id === d.id) {
      setSelectedDisp(null);
      setAptTitle("");
      setAptDate("");
      setAptStartTime("");
      setAptEndTime("");
      return;
    }
    setSelectedDisp(d);
    
    // Reset/Initialize requirements
    if (d.requireNotes) {
      // Keep existing noteText if it was typed, but ensure we show notes tab or indicator
    }
    
      
    if (d.appointmentScheduler) {
      const firstName = currentLead?.first_name || "Contact";
      setAptTitle(`Call with ${firstName}`);
      setAptType("Sales Call");
      const today = new Date().toISOString().split('T')[0];
      setAptDate(today);
      setAptStartTime("");
      setAptEndTime("");
    }

    if (d.name.toLowerCase().includes("no answer")) {
      autoSaveNoAnswer(d);
    }
  }

  async function autoSaveNoAnswer(d: Disposition) {
    await handleAutoDispose(d);
  }

  const saveCallData = async (convertedClientId?: string, releaseLock = false) => {
    if (!currentLead || !user || !selectedDisp || dispositionSaveRef.current) return false;
    const lead = currentLead;
    const visit = dispositionVisitRef.current.generation;
    const isSameVisit = () => dispositionVisitRef.current.generation === visit;
    if (convertedClientId) convertedVisitRef.current = { generation: visit, clientId: convertedClientId };
    const clientId = convertedVisitRef.current?.generation === visit ? convertedVisitRef.current.clientId : undefined;
    const masterId = lead.lead_id || lead.id;
    const contactWriteId = clientId || masterId;
    if ((selectedDisp.requireNotes || (selectedDisp.minNoteChars ?? 0) > 0)
        && noteText.trim().length < Math.max(selectedDisp.minNoteChars || 0, 1)) {
      setNoteError(true);
      toast.error(`Notes must be at least ${Math.max(selectedDisp.minNoteChars || 0, 1)} characters`);
      return false;
    }
    if (selectedDisp.callbackScheduler && (!callbackDate || !callbackTime)) {
      toast.error("Please select a callback date and time"); return false;
    }
    if (selectedDisp.appointmentScheduler && (!aptTitle || !aptDate || !aptStartTime || !aptEndTime)) {
      toast.error("Please fill in all appointment details"); return false;
    }
    let callbackDueAtISO: string | null = null;
    if (selectedDisp.callbackScheduler && callbackDate) {
      const [h, rest] = callbackTime.split(':');
      const [min, period] = (rest || '').split(' ');
      let hours24 = parseInt(h, 10);
      if (period === 'PM' && hours24 < 12) hours24 += 12;
      if (period === 'AM' && hours24 === 12) hours24 = 0;
      callbackDueAtISO = new Date(callbackDate.getFullYear(), callbackDate.getMonth(), callbackDate.getDate(), hours24, parseInt(min || '0', 10)).toISOString();
    }
    const saveOwner = Symbol("disposition-save");
    dispositionSaveOwnerRef.current = saveOwner;
    dispositionSaveRef.current = true; setDispositionSaving(true);
    try {
      const advanced = await runAdvanceCampaignLead({
        campaignLeadId: lead.id,
        callId: currentCallId,
        dispositionId: selectedDisp.id,
        callbackDueAt: callbackDueAtISO,
        callbackNote: selectedDisp.callbackScheduler ? noteText : null,
        appointment: selectedDisp.appointmentScheduler ? { title: aptTitle, notes: aptNotes || noteText, status: "Scheduled", ...bookingTimes(aptDate, aptStartTime, aptEndTime) } : null,
        notes: noteText,
        convertedClientId: clientId,
        expectedVersion: lead.disposition_version ?? 0,
        releaseLock,
      });
      if (!advanced || !isSameVisit()) return false;
      lastAdvancedLeadRef.current = advanced;
      savedDraftRef.current = draftFingerprint;
      setLeadQueue((prev) => applyPersistedDisposition(prev, lead.id, advanced));
      // Save Only keeps this persisted (possibly terminal) row visible in wrap-up.
      // Save & Next removes/reorders by this ID only after confirmed persistence/release.
      if (selectedDisp.appointmentScheduler || selectedDisp.callbackScheduler) {
        try { void Promise.resolve(fetchAppointments({ silent: true })).catch(() => {}); } catch { /* refresh is nonfatal */ }
      }
      if (!isSameVisit()) return false;
      if (twilioCallDuration > 0) scheduleRecordingHistoryRefresh(contactWriteId);
      historySessionCacheRef.current.delete(contactWriteId);
      return true;
    } catch (error) {
      if (isSameVisit()) {
        setIsPaused(true);
        toast.error("Failed to save: " + (error instanceof Error ? error.message : String(error)));
      }
      return false;
    } finally {
      if (dispositionSaveOwnerRef.current === saveOwner) {
        dispositionSaveRef.current = false; setDispositionSaving(false);
        dispositionSaveOwnerRef.current = null;
      }
    }
  };

  const proceedSaveOnly = async (convertedClientId?: string) => {
    const toastId = toast.loading("Saving call data...");
    let settled = false; // true once the loading toast was promoted or dismissed
    try {
      const success = await saveCallData(convertedClientId);
      if (success) {
        setShouldAdvanceAfterModal(false);
        fetchHistory(convertedClientId || currentLead.lead_id || currentLead.id, {
          campaignLeadId: currentLead.id,
        });
        toast.success("Call saved successfully", { id: toastId, duration: 3000 });
        settled = true;
        if (!lastAdvancedLeadRef.current?.replayed && selectedDisp && isConvertedDisposition({ pipeline_stage_id: selectedDisp.pipeline_stage_id }, pipelineStagesForConversion)) {
          setDialerStats(prev => prev ? { ...prev, policies_sold: prev.policies_sold + 1, last_updated_at: new Date().toISOString() } : prev);
          // Trusted Policies Sold comes from the server, which counts each policy on its Sold Date.
          void reconcileTrustedStats();
          if (user?.id) upsertDialerStats(user.id, { policies_sold: 1 }).catch(() => {});
        }
        // Reconcile trusted totals from `calls`/`wins` once the Twilio status
        // callback + win insert have had time to land.
        window.setTimeout(() => { void reconcileTrustedStats(); }, 3000);

        // Local call_attempts / last_called_at / status / retry / callback are already
        // mirrored from the PERSISTED advance_campaign_lead result inside saveCallData —
        // no optimistic local-only increment here (local must not diverge from the DB).
        // Save Only keeps the lock but changed attempts/status/retry/callback —
        // refresh Team/Open metrics so counts reflect the new state.
        if (lockMode) emitQueueMetricsRefresh();
      } else {
        // Validation/save failed inside saveCallData (it surfaced its own bounded
        // error toast). Drop the loading toast; do NOT advance or release the lock.
        toast.dismiss(toastId);
        settled = true;
      }
    } catch (error: any) {
      toast.error(`Save failed: ${error.message}`, { id: toastId, duration: 5000 });
      settled = true;
    } finally {
      // Belt-and-suspenders: guarantee the loading toast never orphans if a path
      // above neither promoted nor dismissed it (Phase D). Guarded so we never
      // dismiss the success/error toast we just showed under the same id.
      if (!settled) toast.dismiss(toastId);
    }
  };

  const proceedSaveAndNext = async (convertedClientId?: string) => {
    const toastId = toast.loading("Saving...");
    let settled = false; // true once the loading toast was promoted or dismissed
    try {
      const success = await saveCallData(convertedClientId, true);
      if (success) {
        setShouldAdvanceAfterModal(true);
        toast.success("Saved successfully", { id: toastId, duration: 3000 });
        settled = true;
        if (!lastAdvancedLeadRef.current?.replayed && selectedDisp && isConvertedDisposition({ pipeline_stage_id: selectedDisp.pipeline_stage_id }, pipelineStagesForConversion)) {
          setDialerStats(prev => prev ? { ...prev, policies_sold: prev.policies_sold + 1, last_updated_at: new Date().toISOString() } : prev);
          // Trusted Policies Sold comes from the server, which counts each policy on its Sold Date.
          void reconcileTrustedStats();
          if (user?.id) upsertDialerStats(user.id, { policies_sold: 1 }).catch(() => {});
        }
        // Reconcile trusted totals from `calls`/`wins` once the Twilio status
        // callback + win insert have had time to land.
        window.setTimeout(() => { void reconcileTrustedStats(); }, 3000);

        if (lockMode) {
          // Team/Open: same path as skip/advance — get_next_queue_lead + enrich + heartbeat
          setShowWrapUp(false);
          setSelectedDisp(null);
          setNoteText("");
          setNoteError(false);
          setCurrentCallId(null);
          stopHeartbeat();
          // The canonical save has already confirmed lock release.
          // Lock released — mask immediately so the disposed lead can't stay
          // revealed during the next claim; loadLockModeLead re-confirms (Issue 5).
          setConfirmedLockLeadId(null);
          const loaded = await loadLockModeLead(campaignType);
          if (loaded === false) {
            toast("Queue empty — no more leads available");
          }
        } else {
          // ── Queue Lifecycle: re-insert disposed lead at correct priority tier ──
          // Resolve callbackDueAt from the inline callback scheduler if active
          let callbackDueAt: string | null = null;
          if (selectedDisp?.callbackScheduler && callbackDate && callbackTime) {
            // Build ISO from the selected date + time (same values used to save the appointment)
            const [h, rest] = callbackTime.split(':');
            const [min, period] = (rest || '').split(' ');
            let hours24 = parseInt(h, 10);
            if (period === 'PM' && hours24 < 12) hours24 += 12;
            if (period === 'AM' && hours24 === 12) hours24 = 0;
            callbackDueAt = new Date(
              callbackDate.getFullYear(),
              callbackDate.getMonth(),
              callbackDate.getDate(),
              hours24,
              parseInt(min || '0', 10),
            ).toISOString();
          }

          // Personal: re-sort the private in-memory queue from the now-PERSISTED
          // disposition. Use the authoritative advance_campaign_lead row (merged onto
          // the current lead so joined contact fields survive) so the disposed lead's
          // call_attempts / last_called_at / status reflect the DB, not stale state.
          const persisted = lastAdvancedLeadRef.current;
          const disposedLead = { ...currentLead, ...persisted, id: currentLead.id } as CampaignLead;
          if (currentLead) {
            applyQueueLifecycle(
              disposedLead,
              selectedDisp?.name || '',
              callbackDueAt,
            );
          }

          // UI wrap-up cleanup (replaces handleAdvance — queue reset is the advance)
          setShowWrapUp(false);
          setSelectedDisp(null);
          setNoteText("");
          setNoteError(false);
          setCurrentCallId(null);
          setCallbackDate(undefined);
          setCallbackTime("");
          setClaimRingActive(false);
          cancelClaimTimer();
          
          if (autoDialEnabled) {
            console.log("[DialerPage] Reactive machine will handle the next call after save-and-next");
          }
        }
      } else {
        // Save failed (saveCallData surfaced its own bounded error toast). Drop
        // the loading toast; do NOT advance the queue or release the Team/Open lock.
        toast.dismiss(toastId);
        settled = true;
      }
    } catch (error: any) {
      toast.error(`Save failed: ${error.message}`, { id: toastId, duration: 5000 });
      settled = true;
    } finally {
      // Guarantee the loading toast never orphans; guarded so we don't dismiss the
      // success/error toast just shown under the same id (Phase D).
      if (!settled) toast.dismiss(toastId);
    }
  };

  // ── Sold/Convert disposition gating ─────────────────────────────────────────
  const isSelectedDispConverting = useCallback(
    () =>
      !!selectedDisp &&
      isConvertedDisposition({ pipeline_stage_id: selectedDisp.pipeline_stage_id }, pipelineStagesForConversion),
    [selectedDisp, pipelineStagesForConversion],
  );

  // Mirror saveCallData's top validations so the conversion modal only opens on
  // otherwise-valid wrap-up input (we never convert and then fail the save).
  const validateBeforeSave = (): boolean => {
    if (!selectedDisp) {
      toast.error("Please select a disposition");
      return false;
    }
    if (selectedDisp.requireNotes && noteText.length < (selectedDisp.minNoteChars || 0)) {
      setNoteError(true);
      toast.error(`Notes must be at least ${selectedDisp.minNoteChars} characters`);
      return false;
    }
    if (selectedDisp.callbackScheduler && (!callbackDate || !callbackTime)) {
      toast.error("Please select a callback date and time");
      return false;
    }
    if (
      selectedDisp.appointmentScheduler &&
      (!aptTitle || !aptDate || !aptStartTime || !aptEndTime)
    ) {
      toast.error("Please fill in all appointment details");
      return false;
    }
    return true;
  };

  const openConversionGate = (action: "save_only" | "save_and_next") => {
    if (convertModalOpen) return; // single modal only — prevent double-open
    // Conversion is durable even when the following disposition RPC fails.
    // Retry that same visit without trying to convert the deleted master again.
    const converted = convertedVisitRef.current;
    if (converted?.generation === dispositionVisitRef.current.generation) {
      if (action === "save_and_next") void proceedSaveAndNext(converted.clientId);
      else void proceedSaveOnly(converted.clientId);
      return;
    }
    // Team/Open: fail CLOSED until the full master lead is loaded — converting the campaign copy
    // would permanently discard the lead's custom_fields (plan §4.3-4). Nothing is saved or
    // advanced; wrap-up stays open.
    const convertBlock = teamOpenConvertBlock(
      lockMode,
      teamOpenMaster.status,
      !!currentLead?.id &&
        confirmedLockLeadId === currentLead.id &&
        teamOpenDialSession?.campaignLeadId === currentLead.id,
      !!teamOpenLeadId && claimedLeadIds.has(teamOpenLeadId),
    );
    if (convertBlock) {
      // Nothing saved, advanced or released; disposition + notes stay on screen. Retry = ONE
      // visit-bound read (a retained stale Retry does nothing); it never converts or submits.
      const retryRead = teamOpenMaster.retry;
      toast.error(convertBlock.message, {
        duration: 12000,
        action: convertBlock.offerRetry ? { label: "Retry loading record", onClick: () => void retryRead() } : undefined,
      });
      return;
    }
    if (!validateBeforeSave()) return;
    conversionSucceededRef.current = false;
    setPendingConversionAction(action);
    setConvertModalOpen(true);
  };

  const handleConversionSuccess = async (clientId: string) => {
    // Synchronous flag set before any await: ConvertLeadModal calls onClose()
    // immediately after onSuccess(), and that close must not run the cancel path.
    conversionSucceededRef.current = true;
    const action = pendingConversionAction;
    setPendingConversionAction(null);
    setConvertModalOpen(false);
    // Conversion succeeded → run the intended action. Save + sold-stat increment
    // (already gated by isConvertedDisposition inside the proceed* handlers) now
    // run for the first time, attaching follow-up data to the new client id.
    if (action === "save_and_next") {
      await proceedSaveAndNext(clientId);
    } else {
      await proceedSaveOnly(clientId);
    }
  };

  const handleConversionCancel = () => {
    setConvertModalOpen(false);
    if (conversionSucceededRef.current) {
      // Post-success close — no cancel side effects.
      conversionSucceededRef.current = false;
      return;
    }
    // True cancel/close: clear pending conversion, deselect the converting
    // disposition, keep wrap-up open. Do NOT save, advance, or release the lock.
    setPendingConversionAction(null);
    setSelectedDisp(null);
    setNoteError(false);
    toast.error(
      "Conversion is required for this disposition. Please complete conversion or choose another disposition.",
    );
  };

  // Button entry points. Converting dispositions are gated behind ConvertLeadModal;
  // everything else saves immediately as before.
  const handleSaveOnly = () => {
    if (isSelectedDispConverting()) {
      openConversionGate("save_only");
      return;
    }
    void proceedSaveOnly();
  };

  const handleSaveAndNext = () => {
    if (isSelectedDispConverting()) {
      openConversionGate("save_and_next");
      return;
    }
    void proceedSaveAndNext();
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!currentLead?.lead_id) return;
    const leadId = currentLead.lead_id;
    const visit = dispositionVisitRef.current.generation;
    try {
      await leadsSupabaseApi.update(leadId, { status: newStatus as any });
      if (dispositionVisitRef.current.generation !== visit) return;
      toast.success(`Contact status updated to ${newStatus}`);
    } catch (error) {
      if (dispositionVisitRef.current.generation === visit) toast.error("Contact status update failed: " + (error instanceof Error ? error.message : String(error)));
    }
  };

  const currentStatusColor = useMemo(() => {
    if (!currentLead?.status) return "#6B7280";
    const status = currentLead.status.toLowerCase().trim();
    
    // 1. Try exact match in set stages
    const stage = leadStages.find(s => s.name.toLowerCase().trim() === status);
    if (stage) return stage.color;
    
    // 2. Try partial match in set stages (e.g. "New Lead" matches "New")
    const partialStage = leadStages.find(s => {
      const sName = s.name.toLowerCase().trim();
      return status.includes(sName) || sName.includes(status);
    });
    if (partialStage) return partialStage.color;

    // 3. Try exact match in fallbackStatusColors (case-insensitive)
    const fallbackKey = Object.keys(fallbackStatusColors).find(k => k.toLowerCase().trim() === status);
    if (fallbackKey) return fallbackStatusColors[fallbackKey];

    // 4. Try fuzzy match in fallbackStatusColors
    const fuzzyFallbackKey = Object.keys(fallbackStatusColors).find(k => {
      const kLow = k.toLowerCase().trim();
      return status.includes(kLow) || kLow.includes(status);
    });
    if (fuzzyFallbackKey) return fallbackStatusColors[fuzzyFallbackKey];
    
    // 5. If leadStages is loaded but no match, use the default stage color or first stage color
    if (leadStages.length > 0) {
      const defaultStage = leadStages.find(s => s.isDefault) || leadStages[0];
      return defaultStage.color;
    }
    
    return "#6B7280";
  }, [leadStages, currentLead?.status]);



  // ── Queue Position Persistence: save on every lead advance ──
  useEffect(() => {
    if (!user?.id || !selectedCampaignId || !currentLead) return;
    const leadId = currentLead.lead_id || currentLead.id;
    if (!leadId) return;
    (supabase as any) // eslint-disable-line @typescript-eslint/no-explicit-any
      .from('dialer_queue_state')
      .upsert({
        user_id: user.id,
        campaign_id: selectedCampaignId,
        current_lead_id: leadId,
        queue_index: currentLeadIndex,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,campaign_id' })
      .then(() => {})
      .catch(() => {});
  }, [currentLeadIndex, currentLead, user?.id, selectedCampaignId]);

  const startEditing = () => {
    if (!currentLead) return;
    setEditForm({
      first_name: currentLead.first_name || "",
      last_name: currentLead.last_name || "",
      phone: currentLead.phone || "",
      email: currentLead.email || "",
      state: currentLead.state || "",
      age: currentLead.age || "",
      date_of_birth: currentLead.date_of_birth || "",
      best_time_to_call: currentLead.best_time_to_call || "",
      spouse_info: currentLead.spouse_info || "",
      source: currentLead.source || "",
      ...currentLead.custom_fields
    });
    setIsEditingContact(true);
  };

  const saveInlineEdit = async () => {
    if (!currentLead) return;
    const editedId = currentLead.id;
    const visit = dispositionVisitRef.current.generation;
    try {
      const masterId = currentLead.lead_id || currentLead.id;
      const { first_name, last_name, phone, email, state, age, date_of_birth, best_time_to_call, spouse_info, source, ...customFields } = editForm;
      
      const parsedAge = age ? parseInt(String(age)) : undefined;
      const updateData: any = {
        firstName: first_name,
        lastName: last_name,
        phone,
        email,
        state,
        age: isNaN(Number(parsedAge)) ? undefined : Number(parsedAge),
        dateOfBirth: date_of_birth,
        bestTimeToCall: best_time_to_call,
        spouseInfo: spouse_info || "",
        leadSource: source,
        customFields
      };

      await leadsSupabaseApi.update(masterId, updateData);
      
      // Update denormalized fields in campaign_leads if it's a campaign lead
      if (currentLead.id && currentLead.id !== masterId) {
        const { error } = await supabase
          .from('campaign_leads')
          .update({
            first_name,
            last_name,
            phone,
            email,
            state
          })
          .eq('id', editedId)
          .eq('organization_id', organizationId);
        if (error) throw error;
      }
      if (dispositionVisitRef.current.generation !== visit) return;
      // Update local queue
      setLeadQueue(prev => prev.map((l) => l.id === editedId ? {
        ...l, 
        first_name, 
        last_name, 
        phone, 
        email, 
        state, 
        age: isNaN(Number(parsedAge)) ? l.age : Number(parsedAge), 
        date_of_birth, 
        best_time_to_call, 
        spouse_info, 
        source,
        custom_fields: customFields
      } : l));
      
      setIsEditingContact(false);
      toast.success("Contact updated");
    } catch (err: any) {
      toast.error("Failed to update contact: " + err.message);
    }
  };

  async function handleSaveCallback() {
    if (!currentLead || !user || !callbackDate || standaloneBookingPendingRef.current) return;
    standaloneBookingPendingRef.current = true;
    const scope = standaloneBookingScope;
    try {
      const masterId = currentLead.lead_id || currentLead.id;
      await saveAppointment({
        request_id: standaloneBookingRequestRef.current,
        master_lead_id: masterId,
        campaign_lead_id: currentLead.id,
        agent_id: user.id,
        campaign_id: selectedCampaignId!,
        title: "Callback",
        date: format(callbackDate, "yyyy-MM-dd"),
        time: callbackTime,
        end_time: "",
        notes: "",
      }, organizationId);
    } catch (error) {
      if (scope === standaloneBookingScopeRef.current) toast.error(error instanceof Error ? error.message : "Callback could not be saved. Retry.");
      return;
    } finally { if (scope === standaloneBookingScopeRef.current) standaloneBookingPendingRef.current = false; }
    if (scope !== standaloneBookingScopeRef.current) return;
    standaloneBookingRequestRef.current = crypto.randomUUID();
    setShowCallbackModal(false);
    setCallbackDate(undefined);
    setCallbackTime("");
    if (shouldAdvanceAfterModal) {
      handleAdvance();
    }
  }


  const handleOpenTemplates = () => setShowTemplatesModal(true);

  const emailBlock = isImpersonating ? "Read-only while viewing as another user."
    : !currentLead?.lead_id ? "Open the saved contact before sending email."
    : contactChannels.email || (!selectedEmailConnectionId ? "Connect an email inbox in Settings." : null);

  async function handleSendMessage() {
    if (smsTab !== "email" || emailBlock || emailPending.current || !messageText.trim()) return;
    const isCurrentVisit = captureVisit();
    const tabVisit = composerVisit.current;
    const contactId = currentLead.lead_id;
    const campaignLeadId = currentLead.id;
    emailPending.current = true;
    setSendingEmail(true);
    try {
      const receipt = await emailSupabaseApi.sendContactEmail({
        contact_id: contactId,
        contact_type: "lead",
        to_email: currentLead.email,
        subject: subjectText.trim() || "Following up",
        body_text: messageText.trim(),
        connection_id: selectedEmailConnectionId,
      });
      if (!isCurrentVisit()) return;
      if (!receipt.success) throw new Error(receipt.error || "Email could not be sent.");
      if (tabVisit === composerVisit.current) {
        setMessageText(value => value === messageText ? "" : value);
        setSubjectText(value => value === subjectText ? "" : value);
      }
      toast.success("Email sent");
      void fetchHistory(contactId, { campaignLeadId });
    } catch (error) {
      if (isCurrentVisit()) toast.error(error instanceof Error ? error.message : "Email could not be sent.");
    } finally {
      emailPending.current = false;
      setSendingEmail(false);
    }
  }

  function handleSmsTabChange(tab: "sms" | "email") {
    if (tab === smsTab) return;
    composerVisit.current++;
    setSmsTab(tab);
    setMessageText("");
    setSubjectText("");
  }

  /* ─── RENDER ─── */

  // Selection screen
  if (!selectedCampaignId) {
    return (
      <>
        <CampaignSelection
          campaigns={campaigns}
          campaignsLoading={campaignCardsLoading}
          campaignStateStats={campaignStateStats ?? {}}
          campaignLastDialed={campaignLastDialed ?? {}}
          campaignEditPermissions={campaignEditPermissions}
          campaignStatsLoading={campaignStatsLoading}
          campaignStatsError={campaignStatsError}
          presence={campaignPresence}
          leadershipView={isLeadershipViewer}
          assigneeProfiles={campaignAssigneeProfiles}
          onRetryStats={() => void refetchCampaignStats()}
          onRefreshCampaigns={() => void refetchCampaigns()}
          onSelectCampaign={handleSelectCampaign}
          onPrefetchCampaign={prefetchCampaignHeaderStats}
          onOpenSettings={(id) => {
            setSettingsCampaignId(id);
            setCallingSettingsOpen(true);
          }}
        />
        <CampaignSettingsModal
          open={callingSettingsOpen}
          onOpenChange={(open) => { setCallingSettingsOpen(open); if (!open) setSettingsCampaignId(null); }}
          campaignName={campaigns.find(c => c.id === settingsCampaignId)?.name || ""}
          settingsEditPolicy={settingsEditPolicy}
          setSettingsEditPolicy={setSettingsEditPolicy}
          settingsGrantUserIds={settingsGrantUserIds}
          onToggleGrantUser={toggleGrantUser}
          orgProfiles={orgPickerProfiles}
          isAdminOrSuper={isAdminOrSuper}
          isUnlimited={isUnlimited}
          setIsUnlimited={setIsUnlimited}
          maxAttemptsValue={maxAttemptsValue}
          setMaxAttemptsValue={setMaxAttemptsValue}
          callingHoursStart={callingHoursStart}
          setCallingHoursStart={setCallingHoursStart}
          callingHoursEnd={callingHoursEnd}
          setCallingHoursEnd={setCallingHoursEnd}
          retryIntervalMinutes={retryIntervalMinutes ?? 1440}
          setRetryIntervalMinutes={setRetryIntervalMinutes}
          ringTimeoutValue={ringTimeoutValue}
          setRingTimeoutValue={setRingTimeoutValue}
          settingsAutoDialEnabled={settingsAutoDialEnabled}
          setSettingsAutoDialEnabled={setSettingsAutoDialEnabled}
          localPresenceEnabled={localPresenceEnabled}
          setLocalPresenceEnabled={setLocalPresenceEnabled}
          requireLicensedStateAccess={requireLicensedStateAccess}
          setRequireLicensedStateAccess={setRequireLicensedStateAccess}
          canEditSettings={canEditSelectedSettings}
          licensedStateApplicable={licensedStateApplicable}
          sessionActive={sessionActive}
          errorMessage={callingSettingsError}
          loading={callingSettingsLoading}
          saving={callingSettingsSaving}
          onSave={handleSaveCallingSettings}
        />
      </>
    );
  }

  // Dialer view
  if (loadingLeads && leadQueue.length === 0) {
    return (
      <div className="flex flex-col h-full bg-background text-foreground items-center justify-center p-6">
        <Loader2 className="w-6 h-6 animate-spin text-primary mb-3" />
        <p className="text-sm text-muted-foreground">Loading lead queue…</p>
      </div>
    );
  }

  if (leadQueue.length === 0) {
    return (
      <div className="flex flex-col h-full bg-background text-foreground items-center justify-center p-6 text-center">
        {/* Team/Open: accurate empty/exhausted/ineligible state from get_queue_metrics.
            Personal: cheap static message (in-memory queue is the source of truth). */}
        {lockMode && selectedCampaignId ? (
          <QueueExhaustedNotice campaignId={selectedCampaignId} requireLicensedStateAccess={requireLicensedStateAccess} />
        ) : (
          <>
            <div className="bg-accent/30 p-8 rounded-full mb-6">
              <Users className="w-12 h-12 text-muted-foreground opacity-40" />
            </div>
            <h2 className="text-xl font-bold mb-8">Campaign Queue Empty</h2>
          </>
        )}
        <button
          onClick={() => void handleEndDialerSession()}
          className="bg-primary text-primary-foreground px-6 py-2 rounded-lg font-semibold hover:bg-primary/90 transition-colors"
        >
          Return to Campaigns
        </button>
      </div>
    );
  }

  return (
    <>
      {/* ─── Mid-Call Refresh Recovery Banner ─── */}
      {orphanCall && (
        <div className="fixed top-0 left-0 right-0 z-[100] bg-amber-600 text-white px-4 py-3 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-3">
            <span className="text-lg">&#9888;</span>
            <div>
              <p className="font-semibold text-sm">Active call detected after page reload</p>
              <p className="text-xs opacity-90">
                Call {orphanCall.id.slice(0, 8)}... is still {orphanCall.status} on the network.
                Audio cannot be restored — use Hang Up to terminate cleanly.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={hangUpOrphan}
              className="bg-red-700 hover:bg-red-800 text-white text-sm font-semibold px-4 py-1.5 rounded-lg transition-colors"
            >
              Hang Up
            </button>
            <button
              onClick={dismissOrphanCall}
              className="text-white/70 hover:text-white text-sm px-2 py-1.5 transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      <MessageTemplatesPickerModal
        open={showTemplatesModal}
        onOpenChange={setShowTemplatesModal}
        channel={smsTab}
        mergeInput={messageTemplateMergeInput}
        hasDraft={!!messageText.trim() || (smsTab === "email" && !!subjectText.trim())}
        onApply={({ body, subject }) => {
          setMessageText(body);
          if (subject !== null) setSubjectText(subject);
        }}
      />
      {showCallerIdWarning && pendingCall && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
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
                  Calling from <span className="font-mono text-foreground">{pendingCall.proposedNumber}</span> instead.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setShowCallerIdWarning(false); setPendingCall(null); }}
                className="flex-1 py-2 rounded-lg bg-accent text-foreground text-sm font-medium hover:bg-accent/80"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowCallerIdWarning(false);
                  if (pendingCall) {
                    handleManualCall();
                  }
                  setPendingCall(null);
                }}
                className="flex-1 py-2 rounded-lg bg-warning text-warning-foreground text-sm font-medium hover:bg-warning/90"
              >
                Call Anyway
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-col h-full overflow-hidden bg-background text-foreground">
      {/* ── TOP CONTROL BAR ── */}
      <div className="flex shrink-0 items-center overflow-x-auto border-b px-4 py-1 gap-4">
        {/* LEFT */}
        <button
          onClick={() => void handleEndDialerSession()}
          className="border border-destructive text-destructive text-xs rounded-lg px-3 py-1 font-semibold shrink-0 hover:bg-destructive hover:text-destructive-foreground transition-colors"
        >
          ← End Session
        </button>

        {/* CENTER: centered inline stats in subtle boxes */}
        <DialerHeaderStats
          status={!selectedCampaignId ? "ok" : trustedStatus.scope === trustedScope ? trustedStatus.kind : "unavailable"}
          updatedAt={trustedStatus.scope === trustedScope ? trustedStatus.updatedAt : null}
          timeZone={resolveUserTimeZone()}
          onRetry={() => void reconcileTrustedStats()}
          statsLoading={headerStatsLoading}
          sessionStartedAt={sessionStartedAt ?? dialerStats?.session_started_at}
          sessionElapsed={sessionElapsedDisplay}
          sessionStats={sessionStats}
          fmtSessionDuration={fmtSessionDuration}
          fmtDuration={fmtDuration}
        />

        {/* RIGHT */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Auto-Dial toggle */}
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground font-medium">Auto-Dial</label>
            <Switch
              checked={autoDialEnabled}
              disabled={settingsLoadedScope !== navigationScope}
              onCheckedChange={(checked) => {
                setAutoDialEnabled(checked);
                if (!checked) setIsPaused(false);
              }}
            />
          </div>

          {/* Pause/Resume button */}
          {autoDialEnabled && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs px-2 gap-1"
              onClick={() => {
                setIsPaused(!isPaused);
              }}
            >
              {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              {isPaused ? "Resume" : "Pause"}
            </Button>
          )}

          {/* Campaign type badge */}
          {(() => {
            const t = campaignType.toUpperCase();
            const isTeam = t === "TEAM";
            const isOpen = t.includes("OPEN");
            const dotColor = isTeam ? "#8b5cf6" : isOpen ? "#f59e0b" : "#22c55e";
            const typeLabel = isTeam ? "TEAM" : isOpen ? "OPEN" : "PERSONAL";
            return (
              <div className="flex items-center gap-1.5 bg-accent/30 border border-border px-2 py-0.5 rounded-full">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: dotColor }}
                />
                <span className="text-[10px] font-bold font-mono text-foreground uppercase tracking-widest">
                  {typeLabel} · {selectedCampaign?.name ?? "No Campaign"}
                </span>
              </div>
            );
          })()}
        </div>
      </div>


      {/* ── COLUMNS ── */}
      {isQueueExhausted ? (
        <div className="flex flex-1 items-center justify-center p-8 flex-col text-center bg-card/30 m-3 rounded-xl border border-dashed border-border/50">
          <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
            <Users className="w-8 h-8 text-muted-foreground/50" />
          </div>
          <h3 className="text-xl font-bold text-foreground mb-2">No Available Contacts In Queue.</h3>
          {nextAvailableTime && (
            <p className="text-sm font-semibold text-primary max-w-sm text-balance">
              Next eligible in {formatTimeUntil(nextAvailableTime.toISOString(), new Date())}
            </p>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 lg:flex-row lg:overflow-hidden max-lg:[&>*]:w-full max-lg:[&>*]:shrink-0">
            {/* ── NEW LEFT COLUMN (Contact Info) ── */}
            <div className="flex w-full shrink-0 flex-col overflow-hidden lg:w-[340px] xl:w-[380px] 2xl:w-[420px]">
          <div className="bg-card border rounded-xl flex flex-col overflow-hidden h-full">
            {/* Header section — shrink-0 */}
            <div className="p-3 border-b flex flex-col gap-2 bg-card shrink-0">
              <div className="flex items-center justify-between gap-2 overflow-hidden">
                {/* Name / Edit Fields */}
                {currentLead && (
                  <div className="flex-1 min-w-0">
                    {isEditingContact && !lockMode ? (
                      <div className="flex gap-1">
                        <input 
                          value={editForm.first_name || ""}
                          onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })}
                          className="bg-accent/50 border border-border rounded px-1.5 py-1 text-xs font-bold w-full focus:ring-1 focus:ring-primary outline-none"
                          placeholder="First"
                        />
                        <input 
                          value={editForm.last_name || ""}
                          onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })}
                          className="bg-accent/50 border border-border rounded px-1.5 py-1 text-xs font-bold w-full focus:ring-1 focus:ring-primary outline-none"
                          placeholder="Last"
                        />
                      </div>
                    ) : (
                      <h2 className="text-sm font-bold text-foreground truncate" title={`${currentLead?.first_name ?? ""} ${currentLead?.last_name ?? ""}`.trim()}>
                        {`${currentLead?.first_name ?? ""} ${currentLead?.last_name ?? ""}`.trim()}
                      </h2>
                    )}
                  </div>
                )}

                {/* Actions Group (Arrows + View/Edit) */}
                <div className="flex items-center gap-0.5 shrink-0">
                  {/* Arrows */}
                  <div className="flex items-center">
                    <button 
                      onClick={() => handleLeadSelect(currentLeadIndex - 1)}
                      disabled={currentLeadIndex <= 0 || !!navigationGuardRef.current()}
                      className="p-1 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded disabled:opacity-30 disabled:hover:bg-transparent"
                      title="Previous Lead"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => handleLeadSelect(currentLeadIndex + 1)}
                      disabled={currentLeadIndex >= leadQueue.length - 1 || !!navigationGuardRef.current()}
                      className="p-1 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded disabled:opacity-30 disabled:hover:bg-transparent"
                      title="Next Lead"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="w-px h-4 bg-border mx-0.5" />

                  {/* View/Edit */}
                  <button 
                    onClick={() => setShowFullViewDrawer(true)}
                    className="p-1 px-1 text-primary hover:bg-primary/10 rounded transition-colors"
                    title="Full View"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  {isEditingContact ? (
                    <div className="flex items-center gap-0.5">
                      <button 
                        onClick={lockMode ? () => { if (canEditTeamOpen) void teamOpenEdit.save(); } : saveInlineEdit}
                        disabled={lockMode && (!canEditTeamOpen || teamOpenEdit.saving)}
                        className="p-1 px-1 text-success hover:bg-success/10 rounded transition-colors disabled:opacity-40 disabled:hover:bg-transparent"
                        title="Save Edits"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={lockMode ? teamOpenEdit.cancel : () => setIsEditingContact(false)}
                        className="p-1 px-1 text-destructive hover:bg-destructive/10 rounded transition-colors"
                        title="Cancel"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button 
                      onClick={lockMode ? teamOpenEdit.start : startEditing}
                      disabled={lockMode && !canEditTeamOpen}
                      className="p-1 px-1 text-primary hover:bg-primary/10 rounded transition-colors disabled:opacity-40 disabled:hover:bg-transparent"
                      title={lockMode && !canEditTeamOpen ? "Editing is available once this lead is connected and its full record is available to you" : "Edit Contact"}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Status and Time */}
              {currentLead && (
                <div className="flex items-center gap-2 w-full">
                  <div className="relative flex-1">
                    <select
                      value={currentLead?.status || ""}
                      onChange={(e) => handleStatusChange(e.target.value)}
                      className="w-full text-[10px] text-center uppercase tracking-widest font-bold rounded-md px-6 py-1 border border-transparent appearance-none focus:ring-0 cursor-pointer transition-colors"
                      style={getStatusColorStyle(currentStatusColor)}
                    >
                      {leadStages.map(s => (
                        <option key={s.id} value={s.name} style={{ color: s.color }}>
                          {normalizeStatusDisplay(s.name)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3 h-3 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-60" />
                  </div>
                  
                  {contactLocalTimeDisplay && (
                    <div className="flex-1 inline-flex items-center justify-center bg-green-500/10 text-green-600 dark:text-green-400 rounded-md border border-green-500/20 py-1 px-2 text-xs font-bold tracking-widest shadow-sm whitespace-nowrap">
                      <Clock className="w-3 h-3 mr-1.5" />
                      {contactLocalTimeDisplay}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Staged lead reveal — DOB display formatted in LeadCard (formatDOB on date_of_birth) */}
            <LeadCard
              lead={currentLead}
              callStatus={callStatus}
              teamDetailsVisible={isTeamCampaign ? teamLeadDisplay.visible : undefined}
              callAttempts={currentLead?.call_attempts ?? 0}
              maxAttempts={selectedCampaign?.max_attempts ?? null}
              lastDisposition={history.find(h => h.type === "call")?.disposition ?? null}
              isClaimed={claimedLeadIds.has((currentLead?.lead_id || currentLead?.id) as string)}
              isEditing={isEditingContact}
              editForm={editForm}
              onEditChange={(key, val) => setEditForm((prev: any) => ({ ...prev, [key]: val }))}
              isAdvancing={isAdvancing}
              fieldDescriptors={dialerLeadFieldDescriptors}
              agents={agentRoster}
              assignedNumberDetails={masterLeadId && (
                <ContactNumberControl key={numberVisit} variant="details" model={contactNumbers} assignedPreview={contactFrom.preview}
                  dialerManagement={{ visitKey: numberVisit, canAssign: canAssignNumber,
                    oneCallEligibility: choice => contactFrom.captureCampaignOneCall(choice) ? null : "Unavailable for this campaign lead",
                    onOneCall: choice => handleCall("manual", choice) }} />
              )}
              teamOpenDetails={
                lockMode ? (
                  <TeamOpenLeadDetails
                    fields={teamOpenFields}
                    masterStatus={teamOpenMaster.status}
                    definitionsUnavailable={teamOpenCustomFieldDefsFailed && !teamOpenCustomFieldDefs}
                    isEditing={isEditingContact && teamOpenEdit.active && (!isTeamCampaign || canEditTeamOpen)}
                    draft={teamOpenEdit.draft}
                    errors={teamOpenEdit.errors}
                    saving={teamOpenEdit.saving}
                    onChange={teamOpenEdit.setField}
                    onRetry={() => void teamOpenMaster.retry()}
                  />
                ) : undefined
              }
            />
          </div>
        </div>

        {/* ── CENTER COLUMN (Conversation History) ── */}
        <ConversationHistory
          history={historyLeadId === (currentLead?.lead_id || currentLead?.id) ? history : []}
          loadingHistory={loadingHistory || historyLeadId !== (currentLead?.lead_id || currentLead?.id)}
          formatDateTime={formatDateTime}
          smsTab={smsTab}
          messageText={messageText}
          subjectText={subjectText}
          smsFromControl={masterLeadId && !isImpersonating ? <ContactFromNumberControl model={contactFrom}
            legacyNumber="" legacyOptions={numberLabels} onLegacyChange={() => {}} /> : null}
          smsComposer={<DialerSmsComposer key={numberVisit} contactId={masterLeadId} phone={currentLead?.phone}
            numbers={contactNumbers} from={contactFrom} blockReason={contactChannels.sms} onChannelChange={handleSmsTabChange}
            name={[currentLead?.first_name, currentLead?.last_name].filter(Boolean).join(" ")}
            text={messageText} onChange={setMessageText} onTemplates={handleOpenTemplates}
            onRefresh={() => { if (masterLeadId) void fetchHistory(masterLeadId, { campaignLeadId: currentLead.id }); }}
            savedIds={history.filter(item => item.type === "sms").map(item => item.id)} />}
          onSmsTabChange={handleSmsTabChange}
          onOpenTemplates={handleOpenTemplates}
          onSendMessage={handleSendMessage}
          emailBlock={emailBlock}
          sendingEmail={sendingEmail}
          onMessageChange={(text) => setMessageText(text)}
          onSubjectChange={(text) => setSubjectText(text)}
          historyEndRef={historyEndRef}
          emailConnections={emailConnections}
          selectedEmailConnectionId={selectedEmailConnectionId}
          onEmailConnectionChange={setSelectedEmailConnectionId}
        />

        {/* ── RIGHT COLUMN (Controls & Outcomes) ── */}
        <DialerActions
          callBlockedReason={callBlockedReason}
          skipBlockedReason={navigationGuardRef.current()}
          callPending={callPreflight}
          outcomeSaving={dispositionSaveRef.current}
          voiceCallState={twilioCallState}
          voiceCallDuration={twilioCallDuration}
          claimRingActive={claimRingActive}
          campaignType={campaignType}
          campaignId={selectedCampaignId || ""}
          organizationId={organizationId}
          userRole={profile?.role || "agent"}
          lockMode={lockMode}
          currentLead={currentLead}
          leftTab={leftTab}
          dispositions={dispositions}
          selectedDisp={selectedDisp}
          fmtDuration={fmtDuration}
          onHangUp={handleHangUp}
          onCall={handleManualCall}
          onSkip={handleSkip}
          onSelectTab={setLeftTab}
          onSelectDisposition={handleSelectDisposition}
          showWrapUp={showWrapUp}
          noteText={noteText}
          noteError={noteError}
          onNoteChange={setNoteText}
          onSaveAndNext={handleSaveAndNext}
          onSaveOnly={handleSaveOnly}
          callbackDate={callbackDate}
          setCallbackDate={setCallbackDate}
          callbackTime={callbackTime}
          setCallbackTime={setCallbackTime}
          aptTitle={aptTitle}
          setAptTitle={setAptTitle}
          aptDate={aptDate}
          setAptDate={setAptDate}
          aptStartTime={aptStartTime}
          setAptStartTime={setAptStartTime}
          aptEndTime={aptEndTime}
          setAptEndTime={setAptEndTime}
          queuePanelProps={{
            campaignType,
            campaignId: selectedCampaignId!,
            organizationId,
            userRole: (profile as any)?.role || "Agent",
            displayQueue: displayQueue as any,
            leadQueue: leadQueue as any,
            currentLeadIndex,
            onSelectLead: handleLeadSelect,
            queueSort,
            setQueueSort,
            showQueueFilters,
            setShowQueueFilters,
            loadingLeads,
            hasMoreLeads,
            currentOffset,
            fetchLeadsBatch,
            leadCallStats,
            onClearFilters: () => setQueueFilter({ status: '', state: '', leadSource: '', minAttempts: 0, maxAttempts: 99, minScore: 0, maxScore: 10 }),
            filterSummary: (queueSort !== 'smart' || queueFilter.status || queueFilter.state || queueFilter.leadSource || queueFilter.maxAttempts < 99 || queueFilter.minScore > 0 || queueFilter.maxScore < 10)
                ? `Showing ${displayQueue.length} of ${leadQueue.length} leads`
                : "",
          }}
          availableScripts={availableScripts}
          activeScriptId={activeScriptId}
          onOpenScript={setActiveScriptId}
        />
      </div>
      )}

      <AnimatePresence>
        {activeScriptId && (
          <DraggableScriptPopup
            name={availableScripts.find((s) => s.id === activeScriptId)?.name || "Script"}
            content={availableScripts.find((s) => s.id === activeScriptId)?.content || ""}
            onClose={() => setActiveScriptId(null)}
            initialX={window.innerWidth - 480}
            initialY={100}
          />
        )}
      </AnimatePresence>

      {/* ── CALLBACK MODAL ── */}
      <Dialog
        open={showCallbackModal}
        onOpenChange={(open) => {
          if (!open) {
            setShowCallbackModal(false);
            if (shouldAdvanceAfterModal) handleAdvance();
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Callback</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 py-2">
            <Calendar mode="single" selected={callbackDate} onSelect={setCallbackDate} />
            <input
              value={callbackTime}
              onChange={(e) => setCallbackTime(e.target.value)}
              placeholder="e.g. 2:30 PM"
              className="bg-accent border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
            />
          </div>
          <DialogFooter>
            <button
              onClick={() => {
                setShowCallbackModal(false);
                setCallbackDate(undefined);
                setCallbackTime("");
                if (shouldAdvanceAfterModal) handleAdvance();
              }}
              className="border border-border rounded-lg px-4 py-2 text-sm font-semibold"
            >
              Skip
            </button>
            <button
              onClick={handleSaveCallback}
              disabled={!callbackDate || !callbackTime}
              className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              Save Callback
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── APPOINTMENT MODAL ── */}
      <AppointmentModal
        open={showAppointmentModal}
        onClose={() => {
          setShowAppointmentModal(false);
          if (shouldAdvanceAfterModal) {
            handleAdvance();
          }
        }}
        onSave={async (data) => {
          if (!currentLead || !user || !selectedCampaignId) return false;
          try {
            await saveAppointment({ request_id: data.booking_request_id!,
              master_lead_id: currentLead.lead_id || currentLead.id, campaign_lead_id: currentLead.id,
              agent_id: user.id, campaign_id: selectedCampaignId, title: data.title,
              date: format(data.date, "yyyy-MM-dd"), time: data.startTime, end_time: data.endTime, notes: data.notes,
              type: data.type,
            }, organizationId);
            void Promise.resolve(fetchAppointments({ silent: true })).catch(() => {});
            return true;
          } catch (error) { toast.error(error instanceof Error ? error.message : "Appointment could not be saved. Retry."); return false; }
        }}
        prefillContactName={currentLead ? `${currentLead.first_name} ${currentLead.last_name}` : ""}
        prefillContactId={currentLead?.id}
      />

      {/* ── CONVERT LEAD MODAL (Sold / converting disposition gate) ── */}
      <ConvertLeadModal
        open={convertModalOpen}
        onClose={handleConversionCancel}
        lead={currentLead ? mapDialerLeadToContactLead(lockMode ? withTeamOpenMasterLead(currentLead, teamOpenMaster.master) : currentLead) : null}
        onSuccess={handleConversionSuccess}
        campaignId={selectedCampaignId}
        sourceCallId={currentCallId}
      />


      {showFullViewDrawer && currentLead && (
        <FullScreenContactView
          key={currentLead.lead_id || currentLead.id}
          contact={mapDialerLeadToContactLead(currentLead)}
          type="lead"
          onClose={() => setShowFullViewDrawer(false)}
          onUpdate={async (id, data) => {
            try {
              await leadsSupabaseApi.update(id, data);
              // Refresh local queue state by matching either the lead_id or the internal id
              setLeadQueue(prev => prev.map(l => (l.lead_id === id || l.id === id) ? {
                ...l,
                ...data,
                first_name: data.firstName ?? l.first_name,
                last_name: data.lastName ?? l.last_name,
                email: data.email ?? l.email,
                phone: data.phone ?? l.phone,
                state: data.state ?? l.state,
                status: data.status ?? l.status,
              } : l));
              toast.success("Contact updated successfully");
            } catch (err: any) {
              toast.error("Failed to update contact: " + err.message);
            }
          }}
          onDelete={async (id) => {
            try {
              await leadsSupabaseApi.delete(id);
              setLeadQueue(prev => prev.filter(l => l.id !== id));
              setShowFullViewDrawer(false);
              toast.success("Contact deleted");
            } catch (err: any) {
              toast.error("Failed to delete contact: " + err.message);
            }
          }}
        />
      )}

      {/* ── DNC Warning Modal ── */}
      <Dialog open={showDncWarning} onOpenChange={setShowDncWarning}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-500" />
              Do Not Call Warning
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-slate-300">
              This number is on the agency DNC list and cannot be called.
            </p>
            {dncReason && (
              <div className="bg-slate-800 rounded p-3">
                <p className="text-sm text-slate-400">Reason:</p>
                <p className="text-sm text-slate-200">{dncReason}</p>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowDncWarning(false)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                handleSkip();
                setShowDncWarning(false);
              }}
            >
              Skip to Next
            </Button>

          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── End-of-Session Modal ── */}
      <Dialog open={showSessionEnd} onOpenChange={setShowSessionEnd}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-blue-500" />
              Session Complete
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-800 rounded p-4">
                <p className="text-sm text-slate-400">Total Leads</p>
                <p className="text-2xl font-bold text-slate-200">
                  {autoDialSessionStats?.totalLeads || 0}
                </p>
              </div>
              <div className="bg-slate-800 rounded p-4">
                <p className="text-sm text-slate-400">Leads Dialed</p>
                <p className="text-2xl font-bold text-blue-400">
                  {autoDialSessionStats?.leadsDialed || 0}
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-400 text-center">
              Queue is now empty.
            </p>
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                void (async () => {
                  await endServerSession();
                  if (lockMode && selectedCampaignId) {
                    releaseAllAgentLocks(selectedCampaignId);
                  }
                  if (user?.id && selectedCampaignId) {
                    void (supabase as any) // eslint-disable-line @typescript-eslint/no-explicit-any
                      .from("dialer_queue_state")
                      .delete()
                      .eq("user_id", user.id)
                      .eq("campaign_id", selectedCampaignId);
                  }
                  setShowSessionEnd(false);
                  window.location.href = "/campaigns";
                })();
              }}
            >
              End Session
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Calling Settings Dialog ── */}
      <CampaignSettingsModal
        open={callingSettingsOpen}
        onOpenChange={(open) => { setCallingSettingsOpen(open); if (!open) setSettingsCampaignId(null); }}
        campaignName={(settingsCampaignId ? campaigns.find(c => c.id === settingsCampaignId) : selectedCampaign)?.name || ""}
        settingsEditPolicy={settingsEditPolicy}
        setSettingsEditPolicy={setSettingsEditPolicy}
        settingsGrantUserIds={settingsGrantUserIds}
        onToggleGrantUser={toggleGrantUser}
        orgProfiles={orgPickerProfiles}
        isAdminOrSuper={isAdminOrSuper}
        isUnlimited={isUnlimited}
        setIsUnlimited={setIsUnlimited}
        maxAttemptsValue={maxAttemptsValue}
        setMaxAttemptsValue={setMaxAttemptsValue}
        callingHoursStart={callingHoursStart}
        setCallingHoursStart={setCallingHoursStart}
        callingHoursEnd={callingHoursEnd}
        setCallingHoursEnd={setCallingHoursEnd}
        retryIntervalMinutes={retryIntervalMinutes ?? 1440}
        setRetryIntervalMinutes={setRetryIntervalMinutes}
        ringTimeoutValue={ringTimeoutValue}
        setRingTimeoutValue={setRingTimeoutValue}
        settingsAutoDialEnabled={settingsAutoDialEnabled}
        setSettingsAutoDialEnabled={setSettingsAutoDialEnabled}
        localPresenceEnabled={localPresenceEnabled}
        setLocalPresenceEnabled={setLocalPresenceEnabled}
        requireLicensedStateAccess={requireLicensedStateAccess}
        setRequireLicensedStateAccess={setRequireLicensedStateAccess}
        canEditSettings={canEditSelectedSettings}
        licensedStateApplicable={licensedStateApplicable}
        sessionActive={sessionActive}
        errorMessage={callingSettingsError}
        loading={callingSettingsLoading}
        saving={callingSettingsSaving}
        onSave={handleSaveCallingSettings}
      />

      {/* ── Early Access / Queue Override Modal ── */}
      <Dialog open={pendingOverrideId !== null} onOpenChange={(open) => { if (!open) setPendingOverrideId(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-500">
              <AlertTriangle className="w-5 h-5" />
              Lead Not Ready
            </DialogTitle>
            <DialogDescription className="pt-2">
              This lead is scheduled for a future retry or callback. Override the schedule and call now?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4 gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setPendingOverrideId(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmOverrideSelect}>
              Call Anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </>
  );
}
