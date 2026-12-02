import React, { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { NumberRoutingDialog } from "./NumberRoutingDialog";
import { PhoneNumberRoleModal } from "./PhoneNumberRoleModal";
import { useAuth } from "@/contexts/AuthContext";
import { logActivity } from "@/lib/activityLogger";
import { toggleDirectLine } from "./numberGroupMutations";
import { NumberPurchaseDialog } from "./NumberPurchaseDialog";
import { NumberDirectory, type DirectoryAgent } from "./NumberDirectory";
import { NumberDirectoryDetails, type DirectoryTool } from "./NumberDirectoryDetails";
import { useLegacyTextRegistration } from "./useLegacyTextRegistration";
import { useNumberSetupStatus } from "./useNumberSetupStatus";
import { getNumberPurchaseScope, type PurchaseCompletion } from "@/lib/phone-number-purchase";
import type { NumberGroupRow, NumberGroupMemberRow } from "./usePhoneSettingsController";

export interface PhoneNumberRow {
  inbounds_only?: boolean;
  id: string;
  phone_number: string;
  friendly_name: string | null;
  status: string | null;
  assigned_to: string | null;
  assignment_type?: string | null;
  area_code: string | null;
  is_default: boolean | null;
  spam_status: string | null;
  spam_score: number | null;
  spam_checked_at: string | null;
  shaken_stir_attestation?: string | null;
  trust_hub_status?: string | null;
  attestation_level?: string | null;
  twilio_sid?: string | null;
  inbound_routing_mode?: string | null;
  voicemail_enabled?: boolean | null;
  fallback_action?: string | null;
  voicemail_greeting_text?: string | null;
  forwarding_number?: string | null;
  is_direct_line?: boolean | null;
  voicemail_greeting_url?: string | null;
}

type Props = {
  organizationId: string | null;
  numbers: PhoneNumberRow[];
  setNumbers: React.Dispatch<React.SetStateAction<PhoneNumberRow[]>>;
  agents: DirectoryAgent[];
  groups: NumberGroupRow[];
  groupMembers: NumberGroupMemberRow[];
  onRefresh: () => Promise<void>;
  onOpenTool?: (tool: DirectoryTool) => void;
};

export const NumberManagementSection: React.FC<Props> = props => {
  const auth = useAuth();
  const scope = [props.organizationId, auth.user?.id, auth.profile?.id, auth.profile?.role, auth.isImpersonating].join("|");
  return <NumberManagementWorkspace key={scope} {...props} auth={auth} />;
};

function NumberManagementWorkspace({ organizationId, numbers, setNumbers, agents, groups, groupMembers, onRefresh, onOpenTool, auth }: Props & { auth: ReturnType<typeof useAuth> }) {
  const { user, profile, realProfile, isImpersonating } = auth;
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [releaseConfirm, setReleaseConfirm] = useState<string | null>(null);
  const [removeConfirm, setRemoveConfirm] = useState<string | null>(null);
  const [routingModalTarget, setRoutingModalTarget] = useState<PhoneNumberRow | null>(null);
  const [roleModalTarget, setRoleModalTarget] = useState<PhoneNumberRow | null>(null);
  const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null);
  const [releasingId, setReleasingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [savingNameId, setSavingNameId] = useState<string | null>(null);

  const canManageNumbers =
    profile?.role === "Admin" ||
    profile?.is_super_admin === true;

  const purchaseScope = getNumberPurchaseScope(user?.id, realProfile, organizationId, isImpersonating);
  const canPurchaseNumbers = !!purchaseScope;
  const setup = useNumberSetupStatus(purchaseScope, numbers);
  const registeredLegacyIds = useLegacyTextRegistration(purchaseScope, numbers, setup.rows);

  const releaseTarget = releaseConfirm ? numbers.find((n) => n.id === releaseConfirm) : null;

  const handleSetDefault = async (id: string) => {
    if (!organizationId) { toast.error("Missing organization context."); return; }
    if (settingDefaultId) return;
    const target = numbers.find((n) => n.id === id);
    if (target && target.status !== "active") {
      toast.error("Only active numbers can be set as default.");
      return;
    }
    if (target?.assignment_type === "personal") {
      toast.error(
        "Personal numbers cannot be default caller IDs because they are owner-only and excluded from automatic rotation.",
      );
      return;
    }
    setSettingDefaultId(id);
    try {
      const { error: clearErr } = await supabase
        .from("phone_numbers")
        .update({ is_default: false })
        .neq("id", id)
        .eq("organization_id", organizationId)
        .eq("is_default", true);
      if (clearErr) {
        toast.error(`Could not update default: ${clearErr.message}`);
        return;
      }
      const { error: setErr } = await supabase
        .from("phone_numbers")
        .update({ is_default: true })
        .eq("id", id)
        .eq("organization_id", organizationId);
      if (setErr) {
        if (setErr.message?.includes("idx_phone_numbers_one_default_per_org") || setErr.code === "23505") {
          toast.error("Another number is already the default. Refresh and try again.");
        } else {
          toast.error(`Could not set default: ${setErr.message}`);
        }
        await onRefresh();
        return;
      }
      setNumbers((prev) => prev.map((n) => ({ ...n, is_default: n.id === id })));
      toast.success("Default number updated");
      void logActivity({
        action: `Set default number to ${target?.phone_number ?? id}`,
        category: "telephony",
        organizationId,
        userId: user?.id,
        userName: profile ? `${profile.first_name} ${profile.last_name}` : undefined,
      });
    } finally {
      setSettingDefaultId(null);
    }
  };

  const handleSaveName = async (id: string, name: string) => {
    if (!organizationId) { toast.error("Missing organization context."); return false; }
    if (savingNameId) return false;
    setSavingNameId(id);
    try {
      const { error } = await supabase.from("phone_numbers").update({ friendly_name: name }).eq("id", id).eq("organization_id", organizationId);
      if (error) {
        toast.error(`Could not save name: ${error.message}`);
        return false;
      }
      setNumbers(prev => prev.map(n => n.id === id ? { ...n, friendly_name: name } : n));
      toast.success("Name updated");
      return true;
    } finally {
      setSavingNameId(null);
    }
  };

  const handleAssign = async (numberId: string, agentId: string | null) => {
    if (!organizationId) {
      toast.error("Missing organization context. Refresh and try again.");
      return;
    }
    if (agentId && !agents.some((a) => a.id === agentId)) {
      toast.error("That user is not in your organization.");
      return;
    }
    const current = numbers.find((n) => n.id === numberId);
    if (agentId === null && current?.assignment_type === "personal") {
      toast.error(
        "Personal numbers must have an assigned owner. Change this number back to Agency before clearing assignment.",
      );
      return;
    }
    const clearDirect = agentId === null && current?.is_direct_line === true;
    const patch: Record<string, unknown> = { assigned_to: agentId };
    if (clearDirect) patch.is_direct_line = false;

    const { error } = await supabase
      .from("phone_numbers")
      .update(patch)
      .eq("id", numberId)
      .eq("organization_id", organizationId);
    if (error) {
      toast.error(`Assignment failed: ${error.message}`);
      return;
    }
    setNumbers((prev) =>
      prev.map((n) =>
        n.id === numberId ? { ...n, assigned_to: agentId, ...(clearDirect ? { is_direct_line: false } : {}) } : n,
      ),
    );
    const agentName = agentId ? agents.find((a) => a.id === agentId) : null;
    const label = agentName ? `${agentName.first_name} ${agentName.last_name}` : "Unassigned";
    toast.success(clearDirect ? "Direct line cleared (no agent)" : "Assignment updated");
    void logActivity({
      action: agentId
        ? `Assigned ${current?.phone_number ?? numberId} to ${label}`
        : `Unassigned ${current?.phone_number ?? numberId}`,
      category: "telephony",
      organizationId,
      userId: user?.id,
      userName: profile ? `${profile.first_name} ${profile.last_name}` : undefined,
    });
  };

  const handleToggleDirectLine = async (n: PhoneNumberRow, next: boolean) => {
    if (next && !n.assigned_to) {
      toast.error("Assign an agent before marking as a direct line");
      return;
    }
    const { error } = await toggleDirectLine(n.id, next, organizationId ?? undefined);
    if (error) {
      toast.error(`Failed: ${error}`);
      return;
    }
    setNumbers((prev) => prev.map((row) => (row.id === n.id ? { ...row, is_direct_line: next } : row)));
    await onRefresh();
    toast.success(next ? "Marked as direct line" : "Direct line cleared");
    void logActivity({
      action: next
        ? `Enabled direct line on ${n.phone_number}`
        : `Disabled direct line on ${n.phone_number}`,
      category: "telephony",
      organizationId: organizationId ?? "",
      userId: user?.id,
      userName: profile ? `${profile.first_name} ${profile.last_name}` : undefined,
    });
  };

  const handleRelease = async (id: string) => {
    if (!organizationId) { toast.error("Missing organization context."); return; }
    if (releasingId) return;
    setReleasingId(id);
    try {
      const { error } = await supabase
        .from("phone_numbers")
        .update({ status: "released", assigned_to: null, is_default: false, is_direct_line: false })
        .eq("id", id)
        .eq("organization_id", organizationId);
      if (error) {
        toast.error(`Release failed: ${error.message}`);
        return;
      }
      await supabase
        .from("number_group_members")
        .delete()
        .eq("phone_number_id", id);
      const releasedNumber = numbers.find((n) => n.id === id);
      setNumbers((prev) =>
        prev.map((n) =>
          n.id === id
            ? { ...n, status: "released", assigned_to: null, is_default: false, is_direct_line: false }
            : n,
        ),
      );
      setReleaseConfirm(null);
      await onRefresh();
      toast.success("Number released from AgentFlow");
      void logActivity({
        action: `Released number ${releasedNumber?.phone_number ?? id} from AgentFlow`,
        category: "telephony",
        organizationId,
        userId: user?.id,
        userName: profile ? `${profile.first_name} ${profile.last_name}` : undefined,
      });
    } finally {
      setReleasingId(null);
    }
  };

  const handleRemove = async (id: string) => {
    if (!organizationId) { toast.error("Missing organization context."); return; }
    if (removingId) return;
    setRemovingId(id);
    try {
      const removedNumber = numbers.find((n) => n.id === id);
      const { error } = await supabase.from("phone_numbers").delete().eq("id", id).eq("organization_id", organizationId);
      if (error) {
        toast.error(`Remove failed: ${error.message}`);
        return;
      }
      setNumbers((prev) => prev.filter((n) => n.id !== id));
      setRemoveConfirm(null);
      toast.success("Number removed from AgentFlow");
      void logActivity({
        action: `Removed released number ${removedNumber?.phone_number ?? id} from AgentFlow`,
        category: "telephony",
        organizationId,
        userId: user?.id,
        userName: profile ? `${profile.first_name} ${profile.last_name}` : undefined,
      });
    } finally {
      setRemovingId(null);
    }
  };

  const handleNumbersPurchased = async (purchasedNumbers: string[], counts: PurchaseCompletion = { failedCount: 0, pendingCount: 0 }) => {
    await onRefresh();
    toast.success(`Purchased ${purchasedNumbers.length} number(s).`);
    void logActivity({
      action: purchasedNumbers.length === 1
        ? `Purchased phone number ${purchasedNumbers[0]}`
        : `Purchased ${purchasedNumbers.length} phone numbers`,
      category: "telephony",
      organizationId: organizationId ?? "",
      userId: user?.id,
      userName: realProfile ? `${realProfile.first_name} ${realProfile.last_name}` : undefined,
      metadata: { phoneNumbers: purchasedNumbers, ...counts },
    });
  };

  return (
    <>
      <NumberDirectory numbers={numbers} agents={agents} setupRows={setup.rows} registeredLegacyIds={registeredLegacyIds}
        setupChecking={canPurchaseNumbers && !setup.rows && !setup.readFailed} setupFailed={setup.readFailed}
        refreshStatus={() => void setup.refresh()} buyNumber={canPurchaseNumbers ? () => setPurchaseOpen(true) : undefined}
        details={(number, assignee) => {
          const ids = new Set(groupMembers.filter(member => member.phone_number_id === number.id).map(member => member.number_group_id));
          return <NumberDirectoryDetails number={number} organizationId={organizationId} agents={agents} assignee={assignee} groupNames={groups.filter(group => ids.has(group.id)).map(group => group.name)}
            manage={canManageNumbers} canOpenRegistration={canPurchaseNumbers} busyDefault={!!settingDefaultId} busyName={!!savingNameId}
            setup={setup} legacyRegistered={registeredLegacyIds.has(number.id)} onRefresh={onRefresh} onSaveName={name => handleSaveName(number.id, name)}
            onAssign={agent => void handleAssign(number.id, agent)} onSetDefault={() => void handleSetDefault(number.id)}
            onDirect={value => void handleToggleDirectLine(number, value)} onRole={() => setRoleModalTarget(number)}
            onRouting={() => setRoutingModalTarget(number)} onRelease={() => setReleaseConfirm(number.id)} onRemove={() => setRemoveConfirm(number.id)}
            onOpenTool={onOpenTool} />;
        }} />

      <NumberPurchaseDialog
        open={purchaseOpen}
        organizationId={organizationId}
        onOpenChange={setPurchaseOpen}
        onCompleted={handleNumbersPurchased}
      />

      <AlertDialog open={!!releaseConfirm} onOpenChange={() => setReleaseConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Release this number from AgentFlow?</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block">
                This marks the number as inactive in AgentFlow. It will no longer be available for outbound caller ID, local presence, or group membership.
              </span>
              <span className="block font-medium">
                This does not release the number from your Twilio account. To fully remove it, visit the Twilio Console after releasing here.
              </span>
              {releaseTarget?.is_default && (
                <span className="block text-destructive font-medium">
                  This is currently your default number. After release, another active number will need to be set as default.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!releasingId}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => releaseConfirm && void handleRelease(releaseConfirm)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={!!releasingId}
            >
              {releasingId ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Releasing…</> : "Release from AgentFlow"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!removeConfirm} onOpenChange={() => setRemoveConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this number?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the released number record from AgentFlow. The number may still exist in your Twilio account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!removingId}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => removeConfirm && void handleRemove(removeConfirm)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={!!removingId}
            >
              {removingId ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Removing…</> : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {routingModalTarget && organizationId && (
        <NumberRoutingDialog
          open={!!routingModalTarget}
          onOpenChange={(o) => !o && setRoutingModalTarget(null)}
          phoneNumber={routingModalTarget}
          organizationId={organizationId}
          onAgencyRouting={onOpenTool ? () => onOpenTool("inbound-routing") : undefined}
          onUpdate={onRefresh}
        />
      )}

      {roleModalTarget && organizationId && (
        <PhoneNumberRoleModal
          open={!!roleModalTarget}
          onOpenChange={(o) => !o && setRoleModalTarget(null)}
          phoneNumber={roleModalTarget}
          agents={agents}
          organizationId={organizationId}
          onUpdated={onRefresh}
        />
      )}
    </>
  );
}
