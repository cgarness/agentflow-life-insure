import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { invitationManagement, invitationDeliveryMessage, invitationRequestId, clearInvitationRequest, type PendingInvitation } from "@/lib/supabase-users";
import { formatDate } from "./userManagementUtils";

type Props = { revision: number; scope: string; active: boolean };
type Action = "copy" | "resend" | "revoke";

export default function PendingInvitesTable({ revision, scope, active }: Props) {
  const { toast } = useToast();
  const [rows, setRows] = useState<PendingInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [confirming, setConfirming] = useState("");
  const generation = useRef(0);
  const listSequence = useRef(0);
  const lock = useRef(false);
  const refreshButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const current = generation.current + 1;
    generation.current = current;
    lock.current = false;
    return () => { generation.current = current + 1; };
  }, [scope, revision, active]);

  const refresh = useCallback(async () => {
    if (!active) return;
    const started = generation.current;
    const sequence = ++listSequence.current;
    const isCurrent = () => started === generation.current && sequence === listSequence.current;
    try {
      const updated = await invitationManagement.list(scope, revision);
      if (!isCurrent()) return;
      setRows(updated);
      setError("");
    } catch {
      if (!isCurrent()) return;
      setRows([]);
      setError("Invitations could not be loaded. Refresh to check your access.");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [active, revision, scope]);
  useEffect(() => {
    if (!active) return;
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [active, refresh]);

  async function act(row: PendingInvitation, action: Action) {
    if (lock.current || !active) return;
    const started = generation.current;
    lock.current = true;
    setBusy(row.id);
    try {
      if (action === "copy") {
        const { link } = await invitationManagement.copy(scope, revision, row.id);
        if (started !== generation.current) return;
        await navigator.clipboard.writeText(link);
        if (started === generation.current) toast({ title: "Invite link copied" });
      } else if (action === "revoke") {
        const result = await invitationManagement.revoke(scope, revision, row.id);
        if (started !== generation.current) return;
        toast({ title: result.revoked ? "Invitation revoked" : "Invitation already closed" });
        setConfirming("");
        refreshButton.current?.focus();
      } else {
        const key = scope + ".resend." + row.id;
        const operation = await invitationRequestId(key, row.send_version);
        if (started !== generation.current) return;
        const result = await invitationManagement.resend(scope, revision, row.id, operation, row.send_version);
        if (started !== generation.current) return;
        clearInvitationRequest(key);
        toast({ title: invitationDeliveryMessage(result.delivery) });
      }
    } catch {
      if (started === generation.current) toast({ title: action === "copy" ? "Link could not be copied" : "Check the invitation status", variant: "destructive" });
    } finally {
      if (started === generation.current) {
        lock.current = false;
        setBusy("");
        void refresh();
      }
    }
  }

  if (!active) return null;
  return (
    <section aria-label="Pending invitations" className="mt-6 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-semibold">Pending invitations</h4>
        <Button ref={refreshButton} variant="outline" size="sm" onClick={refresh}>Refresh</Button>
      </div>
      {loading && <p role="status">Loading invitations…</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {!loading && !error && !rows.length && <p className="text-muted-foreground">No pending invitations</p>}
      <ul className="divide-y rounded-lg border bg-card">
        {rows.map(row => (
          <li key={row.id} className="flex min-w-0 flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 space-y-1">
              <p className="break-words font-medium">{[row.first_name, row.last_name].filter(Boolean).join(" ") || row.email}</p>
              <p className="break-all text-sm text-muted-foreground">{row.email}</p>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>{row.role}</span>
                <Badge variant={row.status === "Expired" ? "warning" : "neutral"}>{row.status}</Badge>
                {row.created_at && <span className="text-muted-foreground">Created {formatDate(row.created_at)}</span>}
                {row.expires_at && <span className="text-muted-foreground">{row.status === "Expired" ? "Expired" : "Expires"} {formatDate(row.expires_at)}</span>}
              </div>
              {row.last_delivery && <p className="text-sm text-muted-foreground">{invitationDeliveryMessage(row.last_delivery)}</p>}
            </div>
            <div className="flex flex-wrap gap-2" aria-label={`Actions for ${row.email}`}>
              {confirming === row.id ? <>
                <Button variant="outline" onClick={() => setConfirming("")} disabled={!!busy}>Cancel</Button>
                <Button variant="destructive" onClick={() => act(row, "revoke")} disabled={!!busy}>Confirm revoke</Button>
              </> : <>
                {row.can_copy && <Button variant="outline" onClick={() => act(row, "copy")} disabled={!!busy}>Copy link</Button>}
                {row.can_resend && <Button variant="outline" onClick={() => act(row, "resend")} disabled={!!busy}>Resend</Button>}
                {row.can_revoke && <Button variant="ghost" onClick={() => setConfirming(row.id)} disabled={!!busy}>Revoke</Button>}
              </>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
