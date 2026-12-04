import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganization } from "@/hooks/useOrganization";
import { usePermissions } from "@/hooks/usePermissions";
import { filterCampaignsForDialing } from "@/lib/campaign-assignee-scope";
import {
  startDialerSession,
  heartbeatDialerSession,
  endDialerSession,
} from "@/lib/supabase-dialer-sessions";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = any;

const HEARTBEAT_INTERVAL_MS = 45_000;
const DISPLAY_TICK_MS = 1_000;

/* Persist the visible campaign list so a hard refresh paints the cards
 * instantly (then revalidates silently). Namespaced by org + user so a
 * different tenant/user never sees cached rows. */
const CAMPAIGNS_CACHE_PREFIX = "af:dialer:campaigns:v1:";

function campaignsCacheKey(orgId: string, userId: string): string {
  return `${CAMPAIGNS_CACHE_PREFIX}${orgId}:${userId}`;
}

function readCampaignsCache(orgId: string, userId: string): AnyRecord[] | null {
  try {
    const raw = localStorage.getItem(campaignsCacheKey(orgId, userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeCampaignsCache(
  orgId: string,
  userId: string,
  list: AnyRecord[],
): void {
  try {
    localStorage.setItem(campaignsCacheKey(orgId, userId), JSON.stringify(list));
  } catch {
    /* quota / disabled storage — best-effort */
  }
}

interface SessionStats {
  calls_made: number;
  contacted_calls: number;
  total_talk_seconds: number;
  policies_sold: number;
}

interface UseDialerSessionReturn {
  campaigns: AnyRecord[];
  setCampaigns: React.Dispatch<React.SetStateAction<AnyRecord[]>>;
  campaignsLoading: boolean;
  campaignsVerified: boolean;
  campaignsViewAll: boolean;
  refetchCampaigns: (opts?: { silent?: boolean }) => Promise<void>;
  selectedCampaignId: string | null;
  setSelectedCampaignId: (id: string | null) => void;
  selectedCampaign: AnyRecord | undefined;
  sessionStats: SessionStats;
  setSessionStats: React.Dispatch<React.SetStateAction<SessionStats>>;
  activeSessionId: string | null;
  activeSessionCampaignId: string | null;
  sessionStartedAt: string | null;
  sessionElapsedDisplay: number;
  setBaseSessionSeconds: (seconds: number) => void;
  startServerSession: (campaignId: string) => Promise<boolean>;
  endServerSession: () => Promise<void>;
  bestEffortEndServerSession: (accessToken: string) => void;
}

/** Best-effort end for tab close — does not block unload. */
export function bestEffortEndDialerSessionRpc(
  sessionId: string,
  accessToken: string,
): void {
  const sbUrl = import.meta.env.VITE_SUPABASE_URL as string;
  const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  if (!sbUrl || !sessionId || !accessToken) return;
  void fetch(`${sbUrl}/rest/v1/rpc/end_dialer_session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      apikey: anon,
    },
    body: JSON.stringify({ p_session_id: sessionId }),
    keepalive: true,
  }).catch(() => {});
}

export function useDialerSession(canLeaveCampaign?: () => boolean): UseDialerSessionReturn {
  const { user, profile } = useAuth();
  const { organizationId } = useOrganization();
  const { getDataScope, hasFeatureAccess, isLoading: permissionsLoading } =
    usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const campaignsViewAll = useMemo(
    () =>
      Boolean(profile?.is_super_admin) ||
      getDataScope("campaigns") === "all" ||
      hasFeatureAccess("View All Campaigns"),
    [profile?.is_super_admin, getDataScope, hasFeatureAccess],
  );

  const [campaigns, setCampaigns] = useState<AnyRecord[]>([]);
  const [campaignsLoading, setCampaignsLoading] = useState(true);
  const hasLoadedCampaignsRef = useRef(false);
  const [verifiedCampaignScope, setVerifiedCampaignScope] = useState<string | null>(null);
  const campaignRead = useRef(0);
  const [sessionStats, setSessionStats] = useState<SessionStats>({
    calls_made: 0,
    contacted_calls: 0,
    total_talk_seconds: 0,
    policies_sold: 0,
  });

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionStartedAt, setSessionStartedAt] = useState<string | null>(null);
  const [sessionElapsedDisplay, setSessionElapsedDisplay] = useState(0);

  const activeSessionIdRef = useRef<string | null>(null);
  /**
   * The campaign the ACTIVE session belongs to. Without it, startServerSession short-circuits on
   * `activeSessionIdRef.current` alone and a cached session silently satisfies a request for a
   * DIFFERENT campaign — bypassing the server's campaign-context revalidation entirely.
   */
  const activeSessionCampaignRef = useRef<string | null>(null);
  const heartbeatIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const displayIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const identity = `${organizationId}:${user?.id}`;
  const identityRef = useRef(identity); identityRef.current = identity;
  const sessionIdentityRef = useRef<string | null>(null);
  const startInFlightRef = useRef<{ key: string; promise: Promise<boolean> } | null>(null);
  // Accumulated trusted duration of CLOSED sessions today for the selected
  // campaign (P1 Build 3B). The live display = this base + active elapsed, so
  // Session Duration persists/resumes across leaving and re-entering a campaign.
  const baseSessionSecondsRef = useRef(0);
  const sessionStartedAtRef = useRef<string | null>(null);

  const requestedCampaign = searchParams.get("campaign");
  const campaignRouteRef = useRef({ identity, campaign: requestedCampaign });
  const routeBlocked = campaignRouteRef.current.identity === identity && !!campaignRouteRef.current.campaign
    && campaignRouteRef.current.campaign !== requestedCampaign && canLeaveCampaign?.() === false;
  if (!routeBlocked) campaignRouteRef.current = { identity, campaign: requestedCampaign };
  const selectedCampaignId = campaignRouteRef.current.campaign;
  useEffect(() => {
    if (!routeBlocked) return;
    const restored = new URLSearchParams(searchParams);
    restored.set("campaign", selectedCampaignId!);
    setSearchParams(restored, { replace: true });
    toast.error("Finish the current action and save the outcome before switching campaigns.");
  }, [routeBlocked, searchParams, selectedCampaignId, setSearchParams]);
  useEffect(() => () => { identityRef.current = "unmounted"; }, []);

  const setSelectedCampaignId = (id: string | null) => {
    if (id) setSearchParams({ campaign: id });
    else setSearchParams({});
  };

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.id === selectedCampaignId),
    [campaigns, selectedCampaignId],
  );

  /**
   * A campaign id can arrive from a direct URL or a pasted query string, so it must be
   * re-validated against the DIALABLE set before anything loads. `campaigns` is already
   * filtered by `filterCampaignsForDialing`, so a `?campaign=` that resolves to nothing
   * is either a foreign campaign or one this user may manage but not dial.
   *
   * The database independently refuses the session (`start_dialer_session` →
   * `can_dial_campaign`); this is the UI half so the user gets the picker, not a failure.
   */
  const campaignParamRejected = Boolean(
    selectedCampaignId && !campaignsLoading && hasLoadedCampaignsRef.current && !selectedCampaign,
  );

  useEffect(() => {
    if (!campaignParamRejected) return;
    toast.error("That campaign isn't available to dial with your account.");
    setSearchParams({});
  }, [campaignParamRejected, setSearchParams]);

  const clearHeartbeatInterval = useCallback(() => {
    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = null;
    }
  }, []);

  const clearDisplayInterval = useCallback(() => {
    if (displayIntervalRef.current) {
      clearInterval(displayIntervalRef.current);
      displayIntervalRef.current = null;
    }
  }, []);

  const clearServerSessionLocalState = useCallback(() => {
    activeSessionIdRef.current = null;
    activeSessionCampaignRef.current = null;
    sessionStartedAtRef.current = null;
    setActiveSessionId(null);
    setSessionStartedAt(null);
    // No active session → freeze on the accumulated daily total (not 0).
    setSessionElapsedDisplay(baseSessionSecondsRef.current);
    clearHeartbeatInterval();
    clearDisplayInterval();
  }, [clearHeartbeatInterval, clearDisplayInterval]);

  useEffect(() => {
    if (sessionIdentityRef.current && sessionIdentityRef.current !== identity) clearServerSessionLocalState();
  }, [identity, clearServerSessionLocalState]);

  const startHeartbeatInterval = useCallback(
    (sessionId: string) => {
      clearHeartbeatInterval();
      heartbeatIntervalRef.current = setInterval(() => {
        void heartbeatDialerSession(sessionId).catch(() => {
          // Retry on next interval; stale cleanup protects abandoned sessions.
        });
      }, HEARTBEAT_INTERVAL_MS);
    },
    [clearHeartbeatInterval],
  );

  const startDisplayInterval = useCallback(
    (startedAt: string) => {
      clearDisplayInterval();
      const tick = () => {
        const liveElapsed = Math.floor(
          (Date.now() - new Date(startedAt).getTime()) / 1000,
        );
        // base = accumulated closed sessions today; live = current session.
        setSessionElapsedDisplay(
          baseSessionSecondsRef.current + Math.max(0, liveElapsed),
        );
      };
      tick();
      displayIntervalRef.current = setInterval(tick, DISPLAY_TICK_MS);
    },
    [clearDisplayInterval],
  );

  // Set the accumulated closed-session base (from trusted reconcile). When a
  // session is active the live ticker picks it up on the next tick; when idle
  // we immediately freeze the display on the new accumulated total.
  const setBaseSessionSeconds = useCallback((seconds: number) => {
    baseSessionSecondsRef.current = Math.max(0, seconds);
    if (activeSessionIdRef.current && sessionStartedAtRef.current) {
      const liveElapsed = Math.floor(
        (Date.now() - new Date(sessionStartedAtRef.current).getTime()) / 1000,
      );
      setSessionElapsedDisplay(
        baseSessionSecondsRef.current + Math.max(0, liveElapsed),
      );
    } else {
      setSessionElapsedDisplay(baseSessionSecondsRef.current);
    }
  }, []);

  const startServerSession = useCallback(
    async (campaignId: string): Promise<boolean> => {
      if (!user?.id) {
        toast.error("Sign in required to start a dialer session.");
        return false;
      }
      // Only short-circuit when the cached session is for THIS campaign. Any other request must
      // go to the server, which re-authorizes the active session's own campaign_id and refuses a
      // mismatch (start_dialer_session, migration 20260811201401).
      if (activeSessionIdRef.current && activeSessionCampaignRef.current === campaignId
          && sessionIdentityRef.current === identity) return true;
      const key = `${identity}:${campaignId}`;
      const pending = startInFlightRef.current;
      if (pending) {
        if (pending.key === key) return pending.promise;
        toast.error("Another campaign session is starting. Wait for it to finish.");
        return false;
      }
      const promise = (async () => {
        try {
          const session = await startDialerSession(campaignId);
          if (identityRef.current !== identity) return false;
          if (session.campaign_id !== campaignId) throw new Error("End the active campaign session before switching campaigns.");
          activeSessionIdRef.current = session.id;
          activeSessionCampaignRef.current = session.campaign_id;
          sessionIdentityRef.current = identity;
          sessionStartedAtRef.current = session.started_at;
          setActiveSessionId(session.id); setSessionStartedAt(session.started_at);
          startHeartbeatInterval(session.id); startDisplayInterval(session.started_at);
          return true;
        } catch (error) {
          if (identityRef.current === identity) toast.error(
            error && typeof error === "object" && "message" in error
              ? `Call not started: ${String(error.message)}`
              : "Couldn't start this campaign session. Please try again.");
          return false;
        }
      })();
      const entry = { key, promise }; startInFlightRef.current = entry;
      try { return await promise; }
      finally { if (startInFlightRef.current === entry) startInFlightRef.current = null; }
    },
    [user?.id, identity, startHeartbeatInterval, startDisplayInterval],
  );

  const endServerSession = useCallback(async () => {
    const sessionId = activeSessionIdRef.current;
    if (!sessionId) return;

    clearServerSessionLocalState();

    try {
      await endDialerSession(sessionId);
    } catch {
      console.warn(
        "[useDialerSession] end_dialer_session failed; stale cleanup will close the session.",
      );
    }
  }, [clearServerSessionLocalState]);

  const bestEffortEndServerSession = useCallback((accessToken: string) => {
    const sessionId = activeSessionIdRef.current;
    if (!sessionId) return;
    bestEffortEndDialerSessionRpc(sessionId, accessToken);
    clearServerSessionLocalState();
  }, [clearServerSessionLocalState]);

  // Unmount: stop intervals only — do not end server session (avoids strict-mode / remount false ends).
  useEffect(() => {
    return () => {
      clearHeartbeatInterval();
      clearDisplayInterval();
    };
  }, [clearHeartbeatInterval, clearDisplayInterval]);

  const refetchCampaigns = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!organizationId || !user?.id || permissionsLoading) return;
      const request = ++campaignRead.current;
      const silent = opts?.silent && hasLoadedCampaignsRef.current;
      if (!silent) setCampaignsLoading(true);
      const { data, error } = await supabase
        .from("campaigns")
        .select(
          "id, name, type, status, description, tags, total_leads, leads_contacted, leads_converted, max_attempts, calling_hours_start, calling_hours_end, retry_interval_hours, retry_interval_minutes, ring_timeout_seconds, auto_dial_enabled, local_presence_enabled, number_group_id, assigned_agent_ids, user_id, created_by, created_at",
        )
        .eq("organization_id", organizationId)
        .eq("status", "Active")
        .order("name", { ascending: true });
      if (identityRef.current !== identity || campaignRead.current !== request) return;
      if (error) {
        setVerifiedCampaignScope(null);
        console.error("[Dialer] campaigns fetch:", error);
        if (!silent) {
          toast.error(
            "Could not load campaigns. Check your connection.",
          );
        }
        setCampaigns([]);
        hasLoadedCampaignsRef.current = false;
        if (!silent) setCampaignsLoading(false);
        return;
      }
      if (data) {
        const userId = user?.id ?? "";
        // DIALER scope, deliberately NOT the management scope: `campaignsViewAll`
        // ("View All Campaigns") must never expose another agent's Personal campaign
        // for dialing. The database enforces the same rule in can_dial_campaign.
        const visible = userId ? filterCampaignsForDialing(data, userId) : [];
        setCampaigns(visible);
        setVerifiedCampaignScope(identity);
        hasLoadedCampaignsRef.current = true;
        if (organizationId && userId) {
          writeCampaignsCache(organizationId, userId, visible);
        }
      }
      if (!silent) setCampaignsLoading(false);
    },
    [organizationId, user?.id, permissionsLoading, identity],
  );

  useEffect(() => {
    hasLoadedCampaignsRef.current = false;
    setVerifiedCampaignScope(null);
    // Hydrate from cache for an instant first paint, then revalidate silently
    // so the user never sees an empty/placeholder buffer on hard refresh.
    let hydrated = false;
    if (organizationId && user?.id) {
      const cached = readCampaignsCache(organizationId, user.id);
      // Re-filter on read: a cache written under an older access rule must not surface a
      // campaign this user may no longer dial.
      const cachedVisible = cached ? filterCampaignsForDialing(cached, user.id) : [];
      if (cachedVisible.length > 0) {
        setCampaigns(cachedVisible);
        setCampaignsLoading(false);
        hasLoadedCampaignsRef.current = true;
        hydrated = true;
      }
    }
    void refetchCampaigns({ silent: hydrated });
  }, [refetchCampaigns, organizationId, user?.id]);

  return {
    campaigns,
    setCampaigns,
    campaignsLoading,
    campaignsVerified: verifiedCampaignScope === identity && !permissionsLoading,
    campaignsViewAll,
    refetchCampaigns,
    selectedCampaignId,
    setSelectedCampaignId,
    selectedCampaign,
    sessionStats,
    setSessionStats,
    activeSessionId,
    activeSessionCampaignId: sessionIdentityRef.current === identity ? activeSessionCampaignRef.current : null,
    sessionStartedAt,
    sessionElapsedDisplay,
    setBaseSessionSeconds,
    startServerSession,
    endServerSession,
    bestEffortEndServerSession,
  };
}
