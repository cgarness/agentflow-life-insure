import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import type { OptOutChannel } from "@/hooks/useContactCommunicationChannels";

const choice = z.enum(["email", "sms", "call", "all"]);
interface Props {
  email: string | null;
  sms: string | null;
  call: string | null;
  recordOptOut: (channel: OptOutChannel) => Promise<void>;
}

export function ContactOptOutControl({ email, sms, call, recordOptOut }: Props) {
  const [selection, setSelection] = useState("");
  const [saving, setSaving] = useState(false);
  const options = [
    { value: "email", label: "Email", enabled: !email },
    { value: "sms", label: "Text messages", enabled: !sms },
    { value: "call", label: "Do Not Call (calls and texts)", enabled: !call },
    { value: "all", label: "All available channels", enabled: !email || !sms || !call },
  ];
  return (
    <details className="rounded-md border px-3 py-2 text-xs">
      <summary className="cursor-pointer font-medium">Contact preferences</summary>
      <div className="mt-3 space-y-2">
        <p>{email || "Email available."} {sms || "Texts available."} {call || "Calls available."}</p>
        <label className="block font-medium" htmlFor="contact-opt-out">Record a requested opt-out</label>
        <select id="contact-opt-out" value={selection} onChange={e => setSelection(e.target.value)} disabled={saving}
          className="w-full rounded-md border bg-background p-2">
          <option value="">Choose channels</option>
          {options.map(o => <option key={o.value} value={o.value} disabled={!o.enabled}>{o.label}</option>)}
        </select>
        <button type="button" className="rounded-md border px-2 py-1.5 font-medium disabled:opacity-50"
          disabled={saving || !options.some(o => o.value === selection && o.enabled)}
          onClick={async () => {
            const parsed = choice.safeParse(selection);
            if (!parsed.success || saving) return;
            setSaving(true);
            try {
              await recordOptOut(parsed.data);
              setSelection("");
              toast.success("Contact preference recorded.");
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Could not save contact preference.");
            } finally { setSaving(false); }
          }}>{saving ? "Saving…" : "Record opt-out"}</button>
      </div>
    </details>
  );
}
