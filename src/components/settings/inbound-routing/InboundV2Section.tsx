import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { announceRoutingEngine } from "@/lib/agentAvailability";
import {
  INBOUND_GROUP_MAX,
  RETENTION_DAYS_MAX,
  RETENTION_DAYS_MIN,
  RING_SECONDS_MAX,
  RING_SECONDS_MIN,
  clampInt,
  validateInboundGroupSelection,
} from "@/lib/inboundSettingsValidation";

import { InboundGroupFields, type AgentOption, type V2Settings } from "./InboundGroupFields";
import { useUnsavedChanges } from "@/contexts/UnsavedChangesContext";

const DEFAULTS: V2Settings = {
  routing_engine: "legacy",
  inbound_group_agent_ids: [],
  browser_ring_seconds: 20,
  mobile_ring_seconds: 20,
  voicemail_retention_days: 30,
};

/**
 * Inbound Calling v2 — administrator card (implementation_plan.md rev 3 §6.5, §7.2, §14).
 * The explicit inbound group (1–10 Active agents, D5/D10), the ring windows (D4/P5, P17 calibration),
 * voicemail retention (P13) and the per-organization engine flag (P15). Group and engine changes go
 * through the SECURITY DEFINER RPCs (set_inbound_group / set_inbound_routing_engine) which validate
 * membership server-side and refuse activation without a valid group and at least one fresh phone
 * registration; the numeric settings are a direct admin update on inbound_routing_settings.
 */
export const InboundV2Section: React.FC<{ organizationId: string | null; onEngineChange?: (engine: "legacy" | "v2") => void; otherEditsPending?: boolean; legacyDetails?: React.ReactNode; children?: React.ReactNode }> = ({ organizationId, onEngineChange, otherEditsPending, legacyDetails, children }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const scope = useRef(0);
  const { registerDirty } = useUnsavedChanges();
  const [switching, setSwitching] = useState(false);
  const [settings, setSettings] = useState<V2Settings>(DEFAULTS);
  const [saved, setSaved] = useState<V2Settings>(DEFAULTS);
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [prereq, setPrereq] = useState<{ fresh_registrations?: number; agents_without_mobile?: string[] } | null>(null);

  // Keep the parent callback out of `load`'s dependencies: an inline arrow from the parent would otherwise
  // re-create `load` on every parent render and the effect below would refetch, discarding unsaved edits.
  const onEngineChangeRef = useRef(onEngineChange);
  useEffect(() => { onEngineChangeRef.current = onEngineChange; }, [onEngineChange]);

  const load = useCallback(async () => {
    if (!organizationId) return;
    const request = ++scope.current;
    setLoading(true);
    setLoadFailed(false);
    try {
      const [{ data: rt, error: rtErr }, { data: profiles, error: pErr }, { data: regs }, { data: mobiles }] = await Promise.all([
        supabase.from("inbound_routing_settings").select("routing_engine, inbound_group_agent_ids, browser_ring_seconds, mobile_ring_seconds, voicemail_retention_days").eq("organization_id", organizationId).maybeSingle(),
        supabase.from("profiles").select("id, first_name, last_name, twilio_client_identity, status").eq("organization_id", organizationId).eq("status", "Active").order("first_name"),
        supabase.from("agent_phone_registrations").select("agent_id, registered, last_seen_at").eq("organization_id", organizationId).eq("registered", true),
        supabase.from("agent_inbound_settings").select("agent_id, mobile_forward_enabled, mobile_forward_number").eq("organization_id", organizationId),
      ]);
      if (request !== scope.current) return;
      if (rtErr) throw rtErr;
      if (pErr) throw pErr;
      const next: V2Settings = rt
        ? {
            routing_engine: rt.routing_engine === "v2" ? "v2" : "legacy",
            inbound_group_agent_ids: Array.isArray(rt.inbound_group_agent_ids) ? rt.inbound_group_agent_ids : [],
            browser_ring_seconds: clampInt(rt.browser_ring_seconds, RING_SECONDS_MIN, RING_SECONDS_MAX, 20),
            mobile_ring_seconds: clampInt(rt.mobile_ring_seconds, RING_SECONDS_MIN, RING_SECONDS_MAX, 20),
            voicemail_retention_days: clampInt(rt.voicemail_retention_days, RETENTION_DAYS_MIN, RETENTION_DAYS_MAX, 30),
          }
        : DEFAULTS;
      setSettings(next); setSaved(next);
      onEngineChangeRef.current?.(next.routing_engine);
      announceRoutingEngine(next.routing_engine);   // the availability surfaces follow the engine in-session
      const freshCutoff = Date.now() - 3 * 60 * 1000;
      const connected = new Set((regs ?? []).filter((r) => r.last_seen_at && new Date(r.last_seen_at).getTime() >= freshCutoff).map((r) => r.agent_id));
      const withMobile = new Set((mobiles ?? []).filter((m) => m.mobile_forward_enabled && !!m.mobile_forward_number).map((m) => m.agent_id));
      setAgents((profiles ?? []).map((p) => ({
        id: p.id,
        name: `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || p.id,
        hasIdentity: !!(p.twilio_client_identity || "").trim(),
        connected: connected.has(p.id),
        mobileConfigured: withMobile.has(p.id),
      })));
    } catch {
      if (request === scope.current) setLoadFailed(true);
    } finally {
      if (request === scope.current) setLoading(false);
    }
  }, [organizationId]);

  const cancelScope = useCallback(() => { scope.current++; }, []);
  useEffect(() => { void load(); return cancelScope; }, [load, cancelScope]);

  const isDirty = useMemo(() => JSON.stringify(settings) !== JSON.stringify(saved), [settings, saved]);
  const eligibleAgents = useMemo(() => agents.filter((a) => a.hasIdentity), [agents]);

  useEffect(() => {
    const key = "inbound-group:" + organizationId;
    registerDirty(key, isDirty);
    return () => registerDirty(key, false);
  }, [registerDirty, organizationId, isDirty]);

  const toggleAgent = (id: string, checked: boolean) => {
    setSettings((s) => {
      const ids = checked ? [...new Set([...s.inbound_group_agent_ids, id])] : s.inbound_group_agent_ids.filter((x) => x !== id);
      if (ids.length > INBOUND_GROUP_MAX) { toast.error(`At most ${INBOUND_GROUP_MAX} agents can be in the inbound group.`); return s; }
      return { ...s, inbound_group_agent_ids: ids };
    });
  };

  const handleSave = async () => {
    if (!organizationId || saving || switching || !isDirty) return;
    const request = scope.current;
    const idsChanged = JSON.stringify(settings.inbound_group_agent_ids) !== JSON.stringify(saved.inbound_group_agent_ids);
    const group = validateInboundGroupSelection(settings.inbound_group_agent_ids);
    if (group.ok === false && (idsChanged || settings.routing_engine === "v2")) { toast.error(group.message); return; }
    setSaving(true);
    try {
      if (group.ok && idsChanged) {
        const { data, error } = await supabase.rpc("set_inbound_group", { p_ids: group.ids });
        if (request !== scope.current) return;
        if (error) throw error;
        const receipt = data as { ok?: boolean; organization_id?: string };
        if (!receipt?.ok || receipt.organization_id !== organizationId) throw new Error("Group change could not be confirmed.");
        setSaved(previous => ({ ...previous, inbound_group_agent_ids: group.ids }));
      }
      const numeric = {
        browser_ring_seconds: clampInt(settings.browser_ring_seconds, RING_SECONDS_MIN, RING_SECONDS_MAX, 20),
        mobile_ring_seconds: clampInt(settings.mobile_ring_seconds, RING_SECONDS_MIN, RING_SECONDS_MAX, 20),
        voicemail_retention_days: clampInt(settings.voicemail_retention_days, RETENTION_DAYS_MIN, RETENTION_DAYS_MAX, 30),
      };
      const edits = Object.fromEntries(Object.entries(numeric).filter(([key, value]) => value !== saved[key as keyof typeof numeric]));
      if (Object.keys(edits).length) {
        const { data, error } = await supabase.from("inbound_routing_settings").update({ ...edits, updated_at: new Date().toISOString() })
          .eq("organization_id", organizationId).select("id").maybeSingle();
        if (request !== scope.current) return;
        if (error) throw error;
        if (!data) throw new Error("Save an inbound group before setting ring times.");
      }
      const next = { ...settings, ...numeric };
      setSaved(next); setSettings(next);
      toast.success("Inbound group and ring times saved.");
    } catch (e) {
      if (request === scope.current) toast.error(e instanceof Error ? e.message : "Couldn’t save the inbound group and ring times.");
    } finally {
      if (request === scope.current) setSaving(false);
    }
  };

  const handleEngine = async (engine: "legacy" | "v2") => {
    if (!organizationId) return;
    if (isDirty || saving || switching || otherEditsPending) return;
    const request = scope.current;
    setSwitching(true);
    try {
      const { data, error } = await supabase.rpc("set_inbound_routing_engine", { p_engine: engine });
      if (error) throw error;
      if (request !== scope.current) return;
      const d = (data && typeof data === "object" ? data : {}) as { routing_engine?: string; fresh_registrations?: number; agents_without_mobile?: string[] };
      if (d.routing_engine !== engine || (data as { organization_id?: string }).organization_id !== organizationId) {
        throw new Error("The routing change could not be confirmed.");
      }
      setPrereq({ fresh_registrations: d.fresh_registrations, agents_without_mobile: d.agents_without_mobile });
      toast.success(engine === "v2" ? "Inbound Calling v2 is active for this organization." : "Inbound routing returned to the legacy engine (new calls only; calls in progress finish on v2).");
      onEngineChangeRef.current?.(engine);
      announceRoutingEngine(engine);
      setSettings(prev => ({ ...prev, routing_engine: engine }));
      setSaved(prev => ({ ...prev, routing_engine: engine }));
    } catch (e) {
      if (request === scope.current) toast.error(`Could not switch the routing engine: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      if (request === scope.current) setSwitching(false);
    }
  };

  const active = settings.routing_engine === "v2";

  const ready = !loading && !loadFailed;
  return <div className="space-y-4" data-testid="inbound-v2-section">
    {loading ? <div className="h-12 animate-pulse rounded-lg bg-muted" aria-label="Loading inbound group" /> : loadFailed ? <div role="alert" className="space-y-2 rounded-lg border p-4">
    <p>Couldn’t load the inbound group and ring times.</p>
    <Button variant="outline" onClick={() => void load()}>Retry group settings</Button>
  </div> : <details className="rounded-lg border bg-card">
      <summary className="cursor-pointer px-4 py-3 text-base font-semibold focus-visible:ring-2 focus-visible:ring-ring">
        Inbound group &amp; ring times <span className="ml-1 text-xs font-normal text-muted-foreground">
          {isDirty ? "Unsaved changes" : active ? saved.inbound_group_agent_ids.length + " members" : "Inactive"}
        </span>
      </summary>
      <fieldset disabled={saving || switching} className="min-w-0 space-y-4 border-t p-4">
        <InboundGroupFields settings={settings} eligibleAgents={eligibleAgents} toggleAgent={toggleAgent}
          changeRing={change => setSettings(prev => ({ ...prev, ...change }))} />
        <Button onClick={() => void handleSave()} disabled={!isDirty}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{saving ? "Saving…" : "Save group and ring times"}
        </Button>
      </fieldset>
    </details>}
    {children}
    {ready && <details className="rounded-lg border bg-card">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring">Advanced routing</summary>
      <div className="space-y-4 border-t p-4">
        <p className="text-sm">Active routing engine · <strong>{active ? "Inbound Calling v2" : "Legacy routing"}</strong></p>
        <Button variant="outline" disabled={switching || saving || isDirty || otherEditsPending}
          onClick={() => void handleEngine(active ? "legacy" : "v2")}>
          {switching ? "Switching…" : active ? "Return to legacy routing" : "Activate Inbound Calling v2"}
        </Button>
        <p className="text-xs text-muted-foreground">{isDirty || otherEditsPending ? "Save pending edits before changing the routing engine." : "Switching affects new calls. Activation requires a saved group and at least one connected agent."}</p>
        {prereq && <p className="text-xs text-muted-foreground">Fresh phone registrations: {prereq.fresh_registrations ?? "—"}. Group members without a mobile number: {prereq.agents_without_mobile?.length ?? 0}.</p>}
        {legacyDetails}
      </div>
    </details>}
  </div>;
};
export default InboundV2Section;
