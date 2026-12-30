import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isPageActive, isPageOffline, onPageActivityChange } from "@/lib/pageActivity";
import { useAuth } from "@/contexts/AuthContext";

export type AgencyGroupInfo = {
  groupId: string;
  groupName: string;
  role: "leader" | "member";
};

type GroupWatch = { displayedOrgs: string[]; returnHome: () => void };

export function useAgencyGroup(watch?: GroupWatch): { agencyGroup: AgencyGroupInfo | null; isLoading: boolean } {
  const { profile } = useAuth();
  const orgId = profile?.organization_id ?? null;
  const [agencyGroup, setAgencyGroup] = useState<AgencyGroupInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!orgId) {
      setAgencyGroup(null);
      setIsLoading(false);
      return;
    }
    (async () => {
      setIsLoading(true);
      const { data: member } = await supabase
        .from("agency_group_members")
        .select("agency_group_id, role")
        .eq("organization_id", orgId)
        .eq("status", "active")
        .maybeSingle();

      if (!member) {
        if (!cancelled) {
          setAgencyGroup(null);
          setIsLoading(false);
        }
        return;
      }

      const { data: group } = await supabase
        .from("agency_groups")
        .select("id, name")
        .eq("id", member.agency_group_id)
        .maybeSingle();

      if (cancelled) return;
      if (group) {
        setAgencyGroup({
          groupId: group.id,
          groupName: group.name,
          role: (member.role as "leader" | "member") ?? "member",
        });
      } else {
        setAgencyGroup(null);
      }
      setIsLoading(false);
    })();
    return () => { cancelled = true; };
  }, [orgId]);

  // Only an open group board opts in. Read membership IDs, never scores or wins.
  // Check every displayed organization because a peer can leave independently.
  const groupId = agencyGroup?.groupId;
  const { displayedOrgs, returnHome } = watch ?? {};
  useEffect(() => {
    if (!groupId || !orgId || !displayedOrgs || !returnHome) return;
    let current: AbortController | undefined;
    let timer: number | undefined;
    const stop = () => {
      window.clearInterval(timer);
      current?.abort();
      current = undefined;
    };
    const revoke = (stillMember = false) => {
      stop();
      if (!stillMember) setAgencyGroup(null);
      returnHome();
    };
    const verify = async () => {
      if (!isPageActive()) return;
      if (current) return revoke(); // A stalled check must not retain stale rows.
      current = new AbortController();
      const { signal } = current;
      try {
        const { data, error } = await supabase.from("agency_group_members")
          .select("organization_id").eq("agency_group_id", groupId).eq("status", "active")
          .abortSignal(signal);
        if (signal.aborted) return;
        current = undefined;
        if (error || !data) return revoke();
        const members = new Set(data.map(row => row.organization_id));
        if (!members.has(orgId)) return revoke();
        if (displayedOrgs.some(id => !members.has(id))) revoke(true);
      } catch {
        if (!signal.aborted) revoke();
      }
    };
    const sync = () => {
      stop();
      if (isPageOffline()) return revoke();
      if (!isPageActive()) return;
      timer = window.setInterval(verify, 2000);
      void verify();
    };
    const unsubscribe = onPageActivityChange(sync);
    sync();
    return () => { unsubscribe(); stop(); };
  }, [orgId, groupId, displayedOrgs, returnHome]);

  return { agencyGroup, isLoading };
}
