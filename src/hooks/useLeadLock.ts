import { useRef, useCallback } from "react";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";

// ─── Types ───────────────────────────────────────────────────────────────────

/**
 * Filters applied by managers in campaign settings.
 * Only keys present and non-null are sent to the RPC.
 * Architecture note: this type is intentionally flat so that plan-based
 * limit enforcement (e.g. Starter plan = 2 active filters) can be added
 * later by counting the non-null keys before calling the RPC.
 */
export type QueueFilters = {
  status?: string;
  state?: string;
  lead_source?: string;
  max_attempts?: number;
  min_score?: number;
  max_score?: number;
};

/** Queue entries may include enrichment fields. Only the campaign row ID is shared by both RPCs. */
type QueueRow = Database["public"]["Functions"]["get_next_queue_lead"]["Returns"][number];
export type QueuedLead = Pick<QueueRow, "id"> & Record<string, unknown>;

// ─── Constants ───────────────────────────────────────────────────────────────

const HEARTBEAT_INTERVAL_MS = 30_000; // 30 seconds
const LOCK_TTL_MINUTES = 5;

// ─── Hook ────────────────────────────────────────────────────────────────────

/**
 * useLeadLock — Smart Queue Lock System
 *
 * Handles atomic lead fetching and locking for Team and Open Pool campaigns.
 * Personal campaigns bypass the lock and run a direct DB query instead.
 *
 * Usage:
 *   const { getNextLead, releaseLock, startHeartbeat, stopHeartbeat } = useLeadLock();
 */
export function useLeadLock() {
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── getNextLead ───────────────────────────────────────────────────────────
  /**
   * Fetches the next eligible lead for a campaign.
   *
   * - Team / Open Pool → calls get_next_queue_lead RPC (atomic fetch + lock)
   * - Personal          → owner-scoped server queue RPC
   *
   * Filters are sourced from the campaign record so agents cannot influence them.
   * Returns null when the queue is empty (not an error).
   */
  const getNextLead = useCallback(
    async (
      campaignId: string,
      campaignType: string,
      filters: QueueFilters = {}
    ): Promise<QueuedLead | null> => {
      const type = campaignType.toUpperCase();

      // ── Personal campaign: server eligibility, no lock needed ───────────────────
      if (type === "PERSONAL") {
        const { data, error } = await supabase.rpc("get_personal_queue_leads", {
          p_campaign_id: campaignId, p_limit: 1, p_offset: 0,
        });
        if (error) throw new Error(error.message);
        const row = data?.[0];
        if (row == null) return null;
        if (typeof row !== "object" || Array.isArray(row) || typeof row.id !== "string") {
          throw new Error("Personal queue returned a lead without a campaign row ID.");
        }
        return { ...row, id: row.id };
      }

      // ── Team / Open Pool: atomic RPC fetch + lock ─────────────────────────
      // Strip undefined/null values so the function only receives active filters.
      const activeFilters = Object.fromEntries(
        Object.entries(filters).filter(([, v]) => v !== undefined && v !== null)
      );

      const { data, error } = await supabase.rpc("get_next_queue_lead", {
        p_campaign_id: campaignId,
        p_filters: activeFilters,
      });

      if (error) {
        throw new Error(error.message);
      }

      // RPC returns an array (SETOF). Empty array = queue exhausted.
      return data?.[0] ?? null;
    },
    []
  );

  // ── releaseLock ───────────────────────────────────────────────────────────
  /**
   * Releases the agent's lock on a lead.
   * Call on: skip, Save & Next, session end, beforeunload.
   *
   * `campaignLeadId` is `campaign_leads.id` (the lock key) — NOT `leads.id`.
   * The canonical Build 1 RPC arg is `p_campaign_lead_id`; passing `p_lead_id`
   * is a no-op (Build 2 fix).
   */
  const releaseLock = useCallback(async (campaignLeadId: string): Promise<void> => {
    const { error } = await supabase.rpc("release_lead_lock", {
      p_campaign_lead_id: campaignLeadId,
    });

    if (error) {
      throw new Error(error.message);
    }
  }, []);

  // ── startHeartbeat ────────────────────────────────────────────────────────
  /**
   * Begins renewing the lock every 30 seconds.
   * If the server reports the lock was lost (returns false), a warning is
   * logged so the dialer layer can decide how to handle it (e.g. refetch).
   *
   * Only one heartbeat interval runs at a time — calling startHeartbeat while
   * one is already running will clear the previous interval first.
   */
  const startHeartbeat = useCallback(
    (campaignLeadId: string, onLockLost?: () => void): void => {
      if (heartbeatRef.current !== null) {
        clearInterval(heartbeatRef.current);
      }

      heartbeatRef.current = setInterval(async () => {
        // `campaignLeadId` is `campaign_leads.id` (the lock key). Canonical Build 1
        // arg is `p_campaign_lead_id`; passing `p_lead_id` makes renewal a no-op.
        const { data, error } = await supabase.rpc("renew_lead_lock", {
          p_campaign_lead_id: campaignLeadId,
        });

        if (error) {
          // Log only — never crash the dialer or silently advance on a transient
          // network error. The lead stays on screen; the next tick retries.
          console.error("[useLeadLock] renew_lead_lock RPC error:", error);
          return;
        }

        // data is boolean: false = lock no longer belongs to this agent
        if (data === false) {
          console.warn(
            `[useLeadLock] Lock lost for campaign_lead ${campaignLeadId} — lock expired or was reclaimed.`
          );
          onLockLost?.();
        }
      }, HEARTBEAT_INTERVAL_MS);
    },
    []
  );

  // ── stopHeartbeat ─────────────────────────────────────────────────────────
  /**
   * Clears the heartbeat interval. Call when navigating away from a lead,
   * when the session ends, or after releaseLock.
   */
  const stopHeartbeat = useCallback((): void => {
    if (heartbeatRef.current !== null) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  }, []);

  return {
    getNextLead,
    releaseLock,
    startHeartbeat,
    stopHeartbeat,
    /** Lock TTL in minutes (informational; matches the server-side default). */
    LOCK_TTL_MINUTES,
  };
}
