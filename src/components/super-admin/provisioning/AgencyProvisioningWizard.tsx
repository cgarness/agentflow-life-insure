import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  agencyDetailsSchema, firstAdminSchema, saveFirstAgency, checkFirstAgency, usersSupabaseApi, AgencySaveRefused,
  type AgencyDetails, type AgencyReceipt,
} from "@/lib/supabase-users";

const empty: AgencyDetails = { name: "", slug: "", firstName: "", lastName: "", email: "" };
const labels: Record<keyof AgencyDetails, string> = {
  name: "Agency name", slug: "URL slug (optional)", firstName: "First name", lastName: "Last name (optional)", email: "Admin email",
};
const messages: Record<AgencyReceipt["delivery"], string> = {
  unsent: "The first Admin invitation is ready to send.",
  accepted: "The email provider accepted the first Admin invitation.",
  declined: "The email could not be sent. You can retry after one minute.",
  sending: "Email acceptance is unconfirmed. Check the status before taking further action.",
  unknown: "The provider’s response was inconclusive. Contact platform support before sending another invitation.",
};

export default function AgencyProvisioningWizard({ operator, revision, onClose, onCommit }: {
  operator: string; revision: number; onClose: () => void; onCommit: () => void;
}) {
  const storageKey = "agentflow.first-agency." + operator;
  const [request, setRequest] = useState<string | null>(() => {
    try { return sessionStorage.getItem(storageKey); } catch { return null; }
  });
  const [lookup, setLookup] = useState("");
  const [phase, setPhase] = useState<"agency" | "admin" | "check" | "saved">(request ? "check" : "agency");
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof AgencyDetails, string>>>({});
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState<AgencyReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const active = useRef(true);
  const pending = useRef(false);
  const refreshed = useRef(false);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const fields: (keyof AgencyDetails)[] = phase === "agency" ? ["name","slug"] : ["firstName","lastName","email"];
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    if (busy) return;
    if (phase === "agency" || phase === "admin") document.getElementById("agency-field-" + (phase === "agency" ? "name" : "firstName"))?.focus();
    else statusRef.current?.focus();
  }, [phase, busy]);
  function remember(id: string | null) {
    if (id) sessionStorage.setItem(storageKey, id);
    else { try { sessionStorage.removeItem(storageKey); } catch { /* Recovery can be repeated if storage becomes unavailable. */ } }
    setRequest(id);
  }
  function showSaved(result: AgencyReceipt) {
    setReceipt(result); setPhase("saved");
    if (!refreshed.current) { refreshed.current = true; onCommit(); }
  }
  async function reconcile(id: string) {
    const result = await checkFirstAgency(id, revision);
    if (!active.current) return;
    if (result.state === "closed") {
      remember(null); setPhase("agency"); setMessage("No agency was created. You can submit a new request.");
    } else showSaved(result);
  }
  async function send(id: string, saved: AgencyReceipt) {
    try {
      await usersSupabaseApi.sendInviteEmail(saved.invitation_id, {
        request_id: id, revision, expected_attempt: saved.attempt, retry: saved.delivery === "declined",
      });
    } catch { /* The database receipt resolves declined, busy and uncertain handoffs. */ }
    if (active.current) await reconcile(id);
  }
  async function act(job: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setMessage("");
    try { await job(); }
    catch {
      if (active.current) { setPhase("check"); setMessage("Check this request to see whether the agency and invitation were saved."); }
    } finally {
      pending.current = false; if (active.current) setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    const result = (phase === "agency" ? agencyDetailsSchema : firstAdminSchema).safeParse(values);
    if (!result.success) {
      const next: Partial<Record<keyof AgencyDetails, string>> = {};
      for (const issue of result.error.issues) next[issue.path[0] as keyof AgencyDetails] = issue.message;
      setErrors(next); document.getElementById("agency-field-" + result.error.issues[0].path[0])?.focus(); return;
    }
    setErrors({}); setMessage("");
    if (phase === "agency") { setPhase("admin"); return; }
    void act(async () => {
      const id = crypto.randomUUID();
      try { remember(id); } catch { setMessage("Enable session storage to save and recover this request."); return; }
      let saved: AgencyReceipt;
      try { saved = await saveFirstAgency(id, revision, values); }
      catch (error) {
        if (error instanceof AgencySaveRefused && active.current) { remember(null); setMessage(error.message); return; }
        throw error;
      }
      if (!active.current) return;
      showSaved(saved);
      if (saved.created && saved.invitation_status === "pending" && saved.delivery === "unsent") await send(id, saved);
    });
  }
  function close() {
    if (pending.current) return;
    if (phase === "saved" && (receipt?.delivery === "accepted" || receipt?.invitation_status !== "pending")) remember(null);
    onClose();
  }
  const pendingInvite = receipt?.invitation_status === "pending";
  const invitationMessage = receipt?.invitation_status === "accepted" ? "The first Admin accepted the invitation."
    : receipt?.invitation_status === "unavailable" ? "This invitation has expired or is unavailable."
    : receipt?.delivery === "declined" && receipt.attempt >= 3 ? "The sending limit was reached. Contact platform support."
    : receipt ? messages[receipt.delivery] : "";
  const editing = phase === "agency" || phase === "admin";
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg [--primary:224_76%_48%] dark:[--primary:221_83%_53%] [--input:215_16%_47%] dark:[--input:214_17%_53%] [&_form_button]:min-h-11 sm:[&_form_button]:min-h-10 [&_input]:min-h-11 sm:[&_input]:min-h-10" onCloseAutoFocus={event => {
      event.preventDefault(); document.getElementById("new-agency-trigger")?.focus();
    }}>
      <DialogHeader>
        <DialogTitle>{phase === "saved" ? "Agency created" : "New agency"}</DialogTitle>
        <DialogDescription>{phase === "agency" ? "Enter the agency details." : phase === "admin"
          ? "Choose the first agency Admin. Saving creates the agency and its invitation together."
          : phase === "check" ? "Recover the status of your previous request." : "First Admin invitation"}</DialogDescription>
      </DialogHeader>
      {editing ? <form className="space-y-4" onSubmit={submit} noValidate>
        {phase === "agency" && <details className="text-sm">
          <summary className="cursor-pointer">Check a previous request</summary>
          <Label htmlFor="agency-reference">Request reference</Label>
          <div className="mt-1 flex gap-2"><Input id="agency-reference" value={lookup} onChange={e => setLookup(e.target.value)} />
            <Button type="button" variant="outline" disabled={busy} onClick={() => {
              if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(lookup.trim())) { setMessage("Enter the full request reference."); return; }
              void act(async () => { remember(lookup.trim()); await reconcile(lookup.trim()); });
            }}>Check</Button></div>
        </details>}
        {fields.map(field => <div className="space-y-1.5" key={field}>
          <Label htmlFor={"agency-field-" + field}>{labels[field]}</Label>
          <Input id={"agency-field-" + field} type={field === "email" ? "email" : "text"} className="text-base sm:text-sm"
            disabled={busy} value={values[field]} aria-invalid={!!errors[field]}
            aria-describedby={errors[field] ? "agency-error-" + field : undefined}
            onChange={e => setValues({ ...values, [field]: e.target.value })} />
          {errors[field] && <p className="text-sm text-destructive" id={"agency-error-" + field}>{errors[field]}</p>}
        </div>)}
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={phase === "agency" ? close : () => { setErrors({}); setMessage(""); setPhase("agency"); }}>
            {phase === "agency" ? "Cancel" : "Back"}
          </Button>
          <Button type="submit" disabled={busy}>{phase === "agency" ? "Continue" : busy ? "Saving…" : "Create agency and invite Admin"}</Button>
        </DialogFooter>
      </form> : <>
        <p ref={statusRef} tabIndex={-1} role="status" className="text-sm text-foreground">{phase === "saved" && receipt
          ? invitationMessage
          : message || "Check the saved request before trying again."}</p>
        {request && <p className="break-all text-xs text-muted-foreground">Request reference <code>{request}</code></p>}
        {phase === "saved" && receipt?.delivery !== "accepted" && <Button variant="outline" disabled={busy} onClick={() => {
          remember(null); refreshed.current = false; setReceipt(null); setValues(empty); setMessage(""); setPhase("agency");
        }}>Start another agency</Button>}
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={busy} onClick={close}>Done</Button>
          {request && (phase === "check" || receipt?.delivery === "sending" || receipt?.delivery === "unknown") &&
            <Button disabled={busy} onClick={() => void act(() => reconcile(request))}>{busy ? "Checking…" : "Check status"}</Button>}
          {phase === "saved" && request && receipt && pendingInvite && (receipt.delivery === "unsent" || (receipt.delivery === "declined" && receipt.attempt < 3)) &&
            <Button disabled={busy} onClick={() => void act(() => send(request, receipt))}>{busy ? "Sending…" : receipt.delivery === "unsent" ? "Send invitation" : "Retry email"}</Button>}
        </DialogFooter>
      </>}
    </DialogContent>
  </Dialog>;
}
