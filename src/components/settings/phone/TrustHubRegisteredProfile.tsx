import { useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { formatPhoneNumber } from "@/utils/phoneUtils";
import type { TrustNumberRow } from "./trustHubTypes";

interface Props {
  profileSid: string;
  numbers: TrustNumberRow[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
}

const businessStatus: Record<string, { label: string; variant: BadgeProps["variant"] }> = {
  "twilio-approved": { label: "Approved", variant: "success" },
  approved: { label: "Approved", variant: "success" },
  "twilio-rejected": { label: "Rejected", variant: "error" },
  rejected: { label: "Rejected", variant: "error" },
  draft: { label: "Draft", variant: "neutral" },
  "pending-review": { label: "Under review", variant: "neutral" },
  "in-review": { label: "Under review", variant: "neutral" },
  pending: { label: "Under review", variant: "neutral" },
  review: { label: "Under review", variant: "neutral" },
};

type StatusResponse = { status?: string; profile_sid?: string; error?: string };
type AssignResponse = { results?: { ok: boolean; error?: string }[]; profile_sid?: string; error?: string };

export function TrustHubRegisteredProfile({ profileSid, numbers, canManage, onRefresh }: Props) {
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    async function check() {
      try {
        const { data, error } = await supabase.functions.invoke<StatusResponse>("twilio-trust-hub", {
          body: { action: "check-status" },
        });
        if (error || data?.error || data?.profile_sid !== profileSid || !data.status?.trim()) {
          throw new Error("Status unavailable");
        }
        if (current) setStatus(data.status.trim().toLowerCase().replace(/_/g, "-"));
      } catch {
        if (current) setCheckFailed(true);
      }
    }
    void check();
    return () => { current = false; };
  }, [profileSid, revision]);

  const active = numbers.filter(number => number.status?.toLowerCase() === "active");
  const unlinked = active.filter(number => number.trust_hub_status !== "approved");
  const linked = active.length - unlinked.length;
  const linkable = unlinked.flatMap(number => number.twilio_sid ? [number.twilio_sid] : []);
  const checking = status === null && !checkFailed;
  const result = status ? businessStatus[status] : undefined;
  const display = result?.label ?? (checking ? "Checking registration…" : checkFailed ? "Status unavailable" : "Unconfirmed");

  async function linkNumbers() {
    if (!canManage || status !== "twilio-approved" || assigning || !linkable.length) return;
    setAssigning(true);
    try {
      const { data, error } = await supabase.functions.invoke<AssignResponse>("twilio-trust-hub", {
        body: { action: "assign-numbers", twilio_sids: linkable },
      });
      if (!mounted.current) return;
      if (error || data?.error || !Array.isArray(data?.results) || (data.profile_sid && data.profile_sid !== profileSid)) {
        throw new Error(data?.error ?? "Could not confirm number links.");
      }
      const count = data.results.filter(row => row.ok).length;
      if (count) toast.success(count === 1 ? "Linked one number." : `Linked ${count} numbers.`);
      for (const message of new Set(data.results.filter(row => !row.ok).map(row => row.error || "A number could not be linked."))) {
        toast.error(message);
      }
      await onRefresh();
    } catch (error) {
      if (mounted.current) toast.error(error instanceof Error ? error.message : "Could not link numbers.");
    } finally {
      if (mounted.current) setAssigning(false);
    }
  }

  return (
    <section className="divide-y rounded-lg border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="space-y-1">
          <h4 className="text-sm font-semibold">Business profile</h4>
          <Badge variant={result?.variant ?? "neutral"} aria-live="polite">{display}</Badge>
          {result?.label === "Rejected" && (
            <p className="text-sm text-muted-foreground">Contact <a className="underline" href="mailto:support@agentflow.com">support</a> to review your registration.</p>
          )}
        </div>
        <Button type="button" variant="outline" size="sm" className="min-h-11 sm:min-h-9" disabled={checking}
          onClick={() => { setStatus(null); setCheckFailed(false); setRevision(value => value + 1); }}>
          <RefreshCw className="mr-2 h-4 w-4" />{checkFailed ? "Retry status check" : "Refresh status"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h4 className="text-sm font-semibold">Number links</h4>
          <p className="mt-1 text-sm text-muted-foreground">
            {active.length ? `${linked} of ${active.length} active numbers linked` : "No active numbers"}
          </p>
        </div>
        {canManage && status === "twilio-approved" && linkable.length > 0 && (
          <Button type="button" size="sm" className="min-h-11 sm:min-h-9" disabled={assigning} onClick={() => void linkNumbers()}>
            {assigning && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{assigning ? "Linking…" : "Link numbers"}
          </Button>
        )}
      </div>
      {active.length > 0 && (
        <details className="px-4">
          <summary className="cursor-pointer py-3 text-sm font-medium">Review number links</summary>
          <ul className="divide-y pb-2">
            {active.map(number => (
              <li className="flex items-center justify-between gap-3 py-2" key={number.id}>
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{number.friendly_name || formatPhoneNumber(number.phone_number)}</p>
                  {number.friendly_name && <p className="text-xs text-muted-foreground">{formatPhoneNumber(number.phone_number)}</p>}
                </div>
                <Badge variant={number.trust_hub_status === "approved" ? "success" : "neutral"}>
                  {number.trust_hub_status === "approved" ? "Linked" : "Link unconfirmed"}
                </Badge>
              </li>
            ))}
          </ul>
        </details>
      )}
      <details className="px-4">
        <summary className="cursor-pointer py-3 text-sm font-medium">Network programs</summary>
        <p className="pb-4 text-sm text-muted-foreground">
          Individual enrollment status for SHAKEN/STIR, Voice Integrity and CNAM is unavailable.
        </p>
      </details>
    </section>
  );
}
