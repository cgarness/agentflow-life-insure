import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { optionalGreetingSchema } from "../inbound-routing/inboundRoutingSchema";
import { PhoneNumberRoutingModal, type PhoneNumberRoutingModalProps } from "./PhoneNumberRoutingModal";
import type { PhoneNumberRow } from "./NumberManagementSection";

type Mode = "legacy" | "v2" | "room";
type Props = Omit<PhoneNumberRoutingModalProps, "phoneNumber" | "verifyLegacyMode"> & {
  phoneNumber: PhoneNumberRow;
  onAgencyRouting?: () => void;
};

async function readMode(organizationId: string, numberId: string): Promise<Mode> {
  const [config, number] = await Promise.all([
    supabase.from("inbound_routing_settings").select("routing_engine").eq("organization_id", organizationId).maybeSingle(),
    supabase.from("phone_numbers").select("id,inbounds_only").eq("organization_id", organizationId).eq("id", numberId).maybeSingle(),
  ]);
  if (config.error || number.error || !number.data || number.data.id !== numberId) throw new Error("Routing unavailable");
  if (number.data.inbounds_only) return "room";
  if (!config.data || config.data.routing_engine === "legacy") return "legacy";
  if (config.data.routing_engine === "v2") return "v2";
  throw new Error("Unrecognized routing mode");
}

export function NumberRoutingDialog({ phoneNumber, organizationId, open, onOpenChange, onUpdate, onAgencyRouting }: Props) {
  const generation = useRef(0);
  const [mode, setMode] = useState<Mode | "loading" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [greeting, setGreeting] = useState(phoneNumber.voicemail_greeting_text || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const request = ++generation.current;
    if (open) {
      setMode("loading");
      void readMode(organizationId, phoneNumber.id)
        .then(value => { if (request === generation.current) setMode(value); })
        .catch(() => { if (request === generation.current) setMode("error"); });
    }
    return () => { generation.current += 1; };
  }, [open, organizationId, phoneNumber.id, attempt]);

  async function verifyMode(expected: Mode) {
    const request = generation.current;
    try {
      const latest = await readMode(organizationId, phoneNumber.id);
      if (request !== generation.current) return false;
      if (expected === latest) return true;
      setMode(latest);
      toast.info("Call routing changed. Review the current settings before saving.");
    } catch {
      if (request === generation.current) {
        const message = "Could not verify current routing. Your edits are still here. Try saving again.";
        if (expected === "legacy") toast.error(message);
        else setError(message);
      }
    }
    return false;
  }

  if (mode === "legacy") {
    return <PhoneNumberRoutingModal open={open} onOpenChange={onOpenChange} phoneNumber={phoneNumber}
      organizationId={organizationId} onUpdate={onUpdate} verifyLegacyMode={() => verifyMode("legacy")} />;
  }

  async function saveGreeting() {
    if (saving || (mode !== "v2" && mode !== "room")) return;
    const parsed = optionalGreetingSchema.safeParse(greeting);
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    setSaving(true);
    setError("");
    try {
      if (!await verifyMode(mode)) return;
      const { data, error: writeError } = await supabase.from("phone_numbers")
        .update({ voicemail_greeting_text: parsed.data || null, updated_at: new Date().toISOString() })
        .eq("organization_id", organizationId).eq("id", phoneNumber.id).select("id").maybeSingle();
      if (writeError || data?.id !== phoneNumber.id) throw new Error("Greeting could not be saved. Try again.");
      onUpdate();
      toast.success("Number greeting saved");
      onOpenChange(false);
    } catch {
      setError("Greeting could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const active = mode === "v2" || mode === "room";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Number routing</DialogTitle>
          <DialogDescription>{phoneNumber.friendly_name || phoneNumber.phone_number}</DialogDescription>
        </DialogHeader>
        {mode === "loading" && <p role="status" className="text-sm text-muted-foreground">Checking call routing…</p>}
        {mode === "error" && <div className="space-y-3">
          <p role="alert" className="text-sm">The current call routing could not be verified.</p>
          <Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>Retry</Button>
        </div>}
        {active && (
          <div className="space-y-4">
            <div>
              <p className="text-sm">{mode === "room" ? "This number rings the Inbounds room." : "This number follows your agency’s active call routing."}</p>
              {onAgencyRouting && <Button type="button" size="sm" variant="link" className="px-0" onClick={() => { onOpenChange(false); onAgencyRouting(); }}>Open call routing</Button>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="initial-number-greeting">Initial voicemail greeting</Label>
              <Textarea id="initial-number-greeting" value={greeting} onChange={e => setGreeting(e.target.value)}
                placeholder="Use the agency greeting" aria-describedby="number-greeting-help" className="text-base md:text-sm" />
              <p id="number-greeting-help" className="text-xs text-muted-foreground">Applies when a call goes straight to voicemail. A personal greeting or recorded audio can take precedence.</p>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Close</Button>
          {active && <Button type="button" disabled={saving || greeting === (phoneNumber.voicemail_greeting_text || "")} onClick={() => void saveGreeting()}>
            {saving ? "Saving…" : "Save greeting"}
          </Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
