import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

const status = z.object({
  email: z.enum(["email_opt_out", "missing_destination"]).nullable(),
  sms: z.enum(["sms_opt_out", "dnc", "missing_destination"]).nullable(),
  call: z.enum(["dnc", "missing_destination"]).nullable(),
});
export type ContactChannel = keyof z.infer<typeof status>;
export type OptOutChannel = ContactChannel | "all";
type Reasons = Record<ContactChannel, string | null>;
const checking = "Checking contact preferences…";
const unavailable = "Contact preferences unavailable.";
const invalidate = "agentflow:contact-preferences-updated";

export function useContactCommunicationChannels(
  actorId?: string, organizationId?: string, contactType?: string, contactId?: string,
  phone?: string | null, email?: string | null,
) {
  const key = JSON.stringify([actorId, organizationId, contactType, contactId, phone, email]);
  const enabled = !!actorId && !!organizationId && !!contactType && !!contactId;
  const [result, setResult] = useState<{ key: string; reasons: Reasons }>();
  const sequence = useRef({ latest: 0 });
  const refresh = useCallback(async () => {
    if (!enabled) return;
    const request = ++sequence.current.latest;
    let reasons: Reasons;
    try {
      const { data, error } = await supabase.rpc("get_contact_communication_channels", {
        p_org: organizationId, p_type: contactType, p_contact: contactId,
      });
      if (error) throw error;
      const flags = status.parse(data);
      reasons = {
        email: flags.email === "missing_destination" ? "No email address." : flags.email && "Email is blocked for this address.",
        sms: flags.sms === "missing_destination" ? "No valid phone number." : flags.sms === "dnc" ? "Agency Do Not Call blocks texts to this number." : flags.sms && "This number has opted out of texts.",
        call: flags.call === "missing_destination" ? "No valid phone number." : flags.call && "This number is on the agency Do Not Call list.",
      };
    } catch {
      reasons = { email: unavailable, sms: unavailable, call: unavailable };
    }
    if (request === sequence.current.latest) setResult({ key, reasons });
  }, [enabled, organizationId, contactType, contactId, key]);
  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const requests = sequence.current;
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    window.addEventListener(invalidate, refresh);
    return () => {
      requests.latest++;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(invalidate, refresh);
    };
  }, [enabled, refresh]);

  const recordOptOut = async (channel: OptOutChannel) => {
    if (!enabled) throw new Error(unavailable);
    const { error } = await supabase.rpc("record_contact_communication_opt_out", {
      p_org: organizationId, p_contact: contactId, p_type: contactType, p_channel: channel,
    });
    if (error) throw new Error("Could not record this contact preference.");
    await refresh();
    window.dispatchEvent(new Event(invalidate));
  };
  const pending = enabled ? checking : unavailable;
  return {
    ...(result?.key === key ? result.reasons : { email: pending, sms: pending, call: pending }),
    refresh, recordOptOut,
  };
}
