import { useState, useLayoutEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  changeContactNumber, contactNumberOptions, readinessLabels,
  type ContactNumberOption, type ContactNumberType,
} from "@/lib/number-affinity";

export type DialerNumberManagement = {
  visitKey: string;
  canAssign: boolean;
  onOneCall?: (choice: ContactNumberOption) => void | Promise<void>;
  oneCallEligibility?: (choice: ContactNumberOption) => string | null;
};

const actionSchema = z.enum(["one_text", "one_call", "voice", "sms", "both", "reset"]);
const schema = z.object({
  action: actionSchema, number: z.string(), reason: z.string().trim().max(200),
}).superRefine((value, context) => {
  if (value.action !== "reset" && !z.string().uuid().safeParse(value.number).success) {
    context.addIssue({ code: "custom", path: ["number"], message: "Choose an available number." });
  }
  if (!value.action.startsWith("one_") && value.reason.length < 3) {
    context.addIssue({ code: "custom", path: ["reason"], message: "Add a short reason for this permanent change." });
  }
});

type Props = {
  smsAccess: boolean;
  isSmsCurrent: () => boolean;
  visit: string;
  open: boolean;
  onOpenChange: (value: boolean) => void;
  contactId: string;
  type: ContactNumberType;
  generation: number;
  onClosed?: () => void;
  onChanged: (revoked: boolean) => void;
  onOnce: (kind: "one_text" | "one_call", choice: ContactNumberOption) => void;
  dialerManagement?: DialerNumberManagement;
};

function oneCallBlock(management: DialerNumberManagement, choice?: ContactNumberOption) {
  if (!management.onOneCall) return "A one-time call is unavailable for this campaign lead.";
  if (!management.oneCallEligibility) return "Campaign number eligibility is unavailable.";
  if (!choice) return null;
  if (!choice.id || !choice.number) return "This number is unavailable for calls.";
  if (choice.voice_readiness !== "ready") return readinessLabels[choice.voice_readiness] ?? "This number is unavailable for calls.";
  return management.oneCallEligibility(choice);
}

export function ChangeNumberModal({ smsAccess, isSmsCurrent, visit, open, onOpenChange, contactId, type, generation, onChanged, onOnce, onClosed, dialerManagement }: Props) {
  const { user, profile, isImpersonating } = useAuth();
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = !!open && !!user?.id && user.id === profile?.id && !isImpersonating;
    return () => { active.current = false; };
  }, [open, user?.id, profile?.id, isImpersonating]);
  const [action, setAction] = useState<z.infer<typeof actionSchema>>(smsAccess ? "one_text" : "one_call");
  const [number, setNumber] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const options = useQuery({
    queryKey: ["contact-number-options", profile?.organization_id, user?.id, profile?.id, contactId, type, generation, visit, smsAccess],
    queryFn: () => contactNumberOptions(contactId, type), enabled: open && !isImpersonating && !!user?.id && profile?.id === user.id, retry: false, gcTime: 0,
  });
  const canAssign = dialerManagement?.canAssign ?? true;
  const permanent = !action.startsWith("one_");
  const choice = options.data?.find(row => row.id === number);
  const oneCall = action === "one_call" && !!dialerManagement;
  let blocked: string | null = null;
  if (permanent && !canAssign) blocked = "You do not have permission to change this assignment.";
  if (oneCall) blocked = oneCallBlock(dialerManagement, choice);
  if (dialerManagement && action === "one_text" && choice && choice.readiness !== "ready") {
    blocked = readinessLabels[choice.readiness] ?? "This number is unavailable for texts.";
  }

  async function submit() {
    if (!active.current || busy || blocked || (action !== "one_call" && action !== "voice" && (!smsAccess || !isSmsCurrent()))) return;
    const parsed = schema.safeParse({ action, number, reason });
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    let revoked = false;
    setBusy(true);
    setError("");
    try {
      if (action === "one_text" || action === "one_call") {
        if (!choice?.id) throw new Error("Choose an available number.");
        if (action === "one_call" && dialerManagement) {
          const reason = oneCallBlock(dialerManagement, choice);
          if (reason || !dialerManagement.onOneCall) throw new Error(reason ?? "A one-time call is unavailable for this campaign lead.");
          await dialerManagement.onOneCall(choice);
        } else {
          onOnce(action, choice);
        }
      } else {
        if (action !== "reset" && !choice) throw new Error("Choose an available number.");
        const saved = await changeContactNumber(contactId, type, action === "reset" ? "both" : action, action === "reset" ? null : number, generation, parsed.data.reason);
        revoked = saved.sms_access !== true;
      }
      if (!active.current) return;
      onChanged(revoked);
      onOpenChange(false);
    } catch (failure) {
      if (active.current) setError(failure instanceof Error ? failure.message : "Number change failed.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  return <Dialog open={open} onOpenChange={value => !busy && onOpenChange(value)}>
    <DialogContent onCloseAutoFocus={event => { if (onClosed) { event.preventDefault(); onClosed(); } }} className="w-[calc(100vw-2rem)] max-w-md grid-cols-1">
      <DialogHeader>
        <DialogTitle>Change contact number</DialogTitle>
        <DialogDescription>A one-time choice keeps the contact’s permanent numbers.</DialogDescription>
      </DialogHeader>
      <label className="grid min-w-0 gap-1 text-sm">Action
        <select aria-label="Action" className="min-w-0 w-full max-w-full rounded-md border bg-background p-2" value={action}
          onChange={event => { setAction(actionSchema.parse(event.target.value)); setError(""); }}>
          {smsAccess && <option value="one_text">Use once for a text</option>}<option value="one_call">Use once for a call</option>
          {canAssign && <>
            <option value="voice">Change calls</option>{smsAccess && <><option value="sms">Change texts</option>
            <option value="both">Change calls and texts</option><option value="reset">Reset both for review</option></>}
          </>}
        </select>
      </label>
      {action !== "reset" && <label className="grid min-w-0 gap-1 text-sm">Number
        <select aria-label="Number" className="min-w-0 w-full max-w-full rounded-md border bg-background p-2" value={number}
          onChange={event => { setNumber(event.target.value); setError(""); }}>
          <option value="">Choose a number</option>
          {options.data?.map(row => {
            const callBlock = oneCall ? oneCallBlock(dialerManagement, row) : null;
            const readiness = action === "one_call" || action === "voice" ? row.voice_readiness : row.readiness;
            const status = oneCall && readiness === "ready" ? "Ready to call" : readinessLabels[readiness] ?? "Unavailable";
            return <option key={row.id} value={row.id!} disabled={!!callBlock}>
              {row.number} · {callBlock ?? status}
            </option>;
          })}
        </select>
      </label>}
      {permanent && <label className="grid min-w-0 gap-1 text-sm">Reason
        <input className="min-w-0 w-full max-w-full rounded-md border bg-background p-2" maxLength={200} value={reason} onChange={event => setReason(event.target.value)} />
      </label>}
      {(blocked || error || options.error) && <p role="alert" className="text-sm text-destructive">{blocked || error || "Available numbers could not be loaded."}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button disabled={busy || options.isPending || options.isError || !!blocked} onClick={() => void submit()}>
          {oneCall ? (busy ? "Starting call…" : "Call once") : (busy ? "Saving…" : "Confirm choice")}
        </Button>
      </div>
    </DialogContent>
  </Dialog>;
}
