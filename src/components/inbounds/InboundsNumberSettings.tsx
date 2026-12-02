import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Switch } from "@/components/ui/switch";
import type { PhoneNumberRow } from "@/components/settings/phone/NumberManagementSection";
import { setRoomNumber } from "@/lib/inbounds/api";
import { INBOUNDS_ENABLED } from "@/lib/inbounds/contracts";

export function InboundsNumberSettings({ org, number, onRefresh }: {
  org: string | null;
  number: PhoneNumberRow;
  onRefresh: () => Promise<void>;
}) {
  const { realProfile, isImpersonating } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!INBOUNDS_ENABLED || isImpersonating || !org || realProfile?.organization_id !== org
    || !["Admin", "Super Admin"].includes(realProfile.role)) return null;
  const eligible = number.assignment_type === "agency" && !number.is_default
    && !number.is_direct_line && number.status?.toLowerCase() === "active";

  async function changeRoomNumber(enabled: boolean) {
    setBusy(true);
    setError("");
    try {
      await setRoomNumber(number.id, enabled);
      await onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Routing was not saved");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-1">
      <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium">
        Inbounds room only
        <Switch checked={!!number.inbounds_only} disabled={busy || (!eligible && !number.inbounds_only)}
          aria-label={`Use ${number.phone_number} for Inbounds only`} onCheckedChange={value => void changeRoomNumber(value)} />
      </label>
      <p className="text-xs text-muted-foreground">
        {eligible || number.inbounds_only
          ? "Rings the Inbounds room and removes this number from outbound caller ID and the CRM ring group."
          : "Available for active agency numbers that are neither default caller IDs nor direct lines."}
      </p>
      {busy && <span role="status" className="text-xs text-muted-foreground">Saving…</span>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
