import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Loader2, AlertCircle, RotateCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import AgencyGroupNoGroup from "./agency-group/AgencyGroupNoGroup";
import AgencyGroupLeaderView from "./agency-group/AgencyGroupLeaderView";
import AgencyGroupMemberView from "./agency-group/AgencyGroupMemberView";
import AgencyGroupPendingInvite from "./agency-group/AgencyGroupPendingInvite";
import type { AgencyGroup, AgencyGroupMember, AgencyGroupResource } from "./agency-group/types";

type Snapshot = {
  ownMember: AgencyGroupMember;
  group: AgencyGroup;
  masterOrgName: string;
  members: AgencyGroupMember[];
  resources: AgencyGroupResource[];
};

const RECHECK_MS = 5000;
const denied = "Your access to this group or its files has changed.";
const unavailable = "We couldn't verify group access. Check your connection and retry.";

async function membership(orgId: string, signal: AbortSignal) {
  const { data, error } = await supabase.from("agency_group_members")
    .select("*").eq("organization_id", orgId).in("status", ["active", "invited"])
    .abortSignal(signal).maybeSingle();
  if (error) throw error;
  if (!data || data.organization_id !== orgId || !data.id || !data.agency_group_id ||
      (data.status !== "active" && data.status !== "invited")) return null;
  return data as AgencyGroupMember;
}

function sameAccess(a: AgencyGroupMember, b: AgencyGroupMember | undefined) {
  return !!b && a.id === b.id && a.agency_group_id === b.agency_group_id && a.role === b.role && a.status === b.status;
}

async function snapshot(orgId: string, own: AgencyGroupMember, signal: AbortSignal): Promise<Snapshot | null> {
  const { data: group, error } = await supabase.from("agency_groups")
    .select("*").eq("id", own.agency_group_id).abortSignal(signal).maybeSingle();
  if (error) throw error;
  if (!group || signal.aborted) return null;
  const { data: master, error: masterErr } = await supabase.from("organizations")
    .select("name").eq("id", group.master_organization_id).abortSignal(signal).maybeSingle();
  if (masterErr) throw masterErr;

  const view: Snapshot = { group, ownMember: own, masterOrgName: master?.name ?? "", members: [], resources: [] };
  if (own.status === "active") {
    const [members, resources] = await Promise.all([
      supabase.from("agency_group_members").select("*, organizations:organization_id(name)")
        .eq("agency_group_id", group.id).abortSignal(signal),
      supabase.from("agency_group_resources").select("*, organizations:uploaded_by_org_id(name)")
        .eq("agency_group_id", group.id).order("created_at", { ascending: false }).abortSignal(signal),
    ]);
    if (members.error || resources.error) throw members.error || resources.error;
    view.members = (members.data ?? []) as AgencyGroupMember[];
    view.resources = (resources.data ?? []) as AgencyGroupResource[];
  }
  // A membership may have ended while the group queries were in flight.
  const current = await membership(orgId, signal);
  return current && sameAccess(own, current) ? view : null;
}

const AgencyGroupSettings: React.FC = () => {
  const { user, profile } = useAuth();
  if (!user || !profile?.organization_id) return null;
  const scope = JSON.stringify([user.id, profile.id, profile.organization_id, profile.role]);
  return <GroupView key={scope} orgId={profile.organization_id} />;
};

function GroupView({ orgId }: { orgId: string }) {
  const [view, setView] = useState<Snapshot | null>();
  const [masked, setMasked] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const reload = useRef<(reason?: "denied") => void>();
  const onChange = useCallback((reason?: "denied") => reload.current?.(reason), []);

  useLayoutEffect(() => {
    let request: AbortController | undefined;
    let timer: number | undefined;
    let last: Snapshot | null = null;
    let offline = !navigator.onLine;
    let blurred = false;

    function cancel() {
      request?.abort();
      clearTimeout(timer);
    }
    function clear(message: string | null = null) {
      cancel();
      last = null;
      setView(undefined);
      setLoadError(message);
    }

    async function check(full: boolean, afterDenial = false) {
      cancel();
      if (offline || blurred || document.hidden) return;
      request = new AbortController();
      const { signal } = request;
      timer = window.setTimeout(() => clear(unavailable), RECHECK_MS * 2);
      try {
        const own = await membership(orgId, signal);
        if (signal.aborted) return;
        if (afterDenial && own) return clear(denied);
        const unchanged = own && sameAccess(own, last?.ownMember);
        if (last && !unchanged) setView(undefined);
        // Poll just the home membership. A normal poll leaves open forms intact.
        const next = !own ? null : !full && unchanged
          ? last : await snapshot(orgId, own, signal);
        if (signal.aborted) return;
        clearTimeout(timer);
        last = next;
        setView(next);
        setLoadError(null);
        setMasked(false);
        if (next) timer = window.setTimeout(() => check(false), RECHECK_MS);
      } catch (error) {
        if (!signal.aborted) clear((error as { code?: string })?.code === "42501" ? denied : unavailable);
      }
    }

    function resume() {
      cancel();
      setMasked(true);
      if (!offline && !blurred && !document.hidden) void check(true);
    }
    function onBlur() { blurred = true; resume(); }
    function onFocus() { blurred = false; resume(); }
    function onOffline() { offline = true; clear(unavailable); }
    function onOnline() { offline = false; resume(); }
    reload.current = (reason) => {
      if (reason === "denied") {
        clear(denied);
        return void check(true, true);
      }
      if (offline) return clear(unavailable);
      clear();
      resume();
    };
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", resume);
    if (offline) onOffline();
    else resume();
    return () => {
      cancel();
      reload.current = undefined;
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [orgId]);

  if (loadError) {
    return (
      <div className="rounded-2xl bg-card border border-destructive/30 p-6">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-destructive mt-0.5 shrink-0" />
          <div className="flex-1">
            <h3 className="font-semibold text-foreground mb-1">Couldn't load Agency Group</h3>
            <p className="text-sm text-muted-foreground mb-3">{loadError}</p>
            <button
              onClick={() => onChange()}
              className="h-9 px-3 rounded-lg bg-accent text-foreground hover:bg-accent/70 inline-flex items-center gap-2"
            >
              <RotateCw className="w-4 h-4" /> Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Preserve an unsent invitation or rename draft across a focus change.
  return (
    <>
      {masked && <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>}
      <div hidden={masked}>
        {view === null && <AgencyGroupNoGroup onCreated={onChange} />}
        {view && (view.ownMember.status === "invited" ? (
          <AgencyGroupPendingInvite member={view.ownMember} groupName={view.group.name}
            masterOrgName={view.masterOrgName} onChange={onChange} />
        ) : view.group.master_organization_id === orgId ? (
          <AgencyGroupLeaderView key={view.ownMember.id} group={view.group}
            members={view.members} resources={view.resources} onChange={onChange} />
        ) : (
          <AgencyGroupMemberView key={view.ownMember.id} {...view} onChange={onChange} />
        ))}
      </div>
    </>
  );
}

export default AgencyGroupSettings;
