import React, { useLayoutEffect, useRef, useState } from "react";
import { z } from "zod";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganization } from "@/hooks/useOrganization";
import { invitationManagement, invitationSessionScope, invitationRequestId, clearInvitationRequest, invitationDeliveryMessage } from "@/lib/supabase-users";
import { UserRole } from "@/lib/types";
import StateMultiSelect from "./StateMultiSelect";
import type { LicensedStateEntry, ManagerOption } from "./userManagementTypes";

const invitationSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required"),
  lastName: z.string().trim().min(1, "Last name is required"),
  email: z.string().trim().email("Enter a valid email address"),
  role: z.enum(["Agent", "Team Leader", "Admin"]),
  licensedStates: z.array(z.object({ state: z.string(), licenseNumber: z.string() })),
  commissionLevel: z.string().trim(),
  uplineId: z.string().uuid().nullable(),
});

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  managers: ManagerOption[];
}

const InviteUserModal: React.FC<Props> = ({ open, onClose, onSuccess, managers }) => {
  const { toast } = useToast();
  const { user: currentUser, session, realProfile: currentProfile, automationSessionRevision: revision, isImpersonating, isRealProfilePending } = useAuth();
  const { organizationId } = useOrganization();
  const isTeamLeader = currentProfile?.role === "Team Leader" && !currentProfile.is_super_admin;
  const scope = invitationSessionScope(currentUser?.id, organizationId, session?.access_token);
  const canInvite = Boolean(scope && !isImpersonating && !isRealProfilePending && revision != null && currentProfile?.status === "Active" && currentUser?.id === currentProfile.id && organizationId &&
    organizationId === currentProfile.organization_id && (currentProfile.is_super_admin ||
      ["Admin", "Team Leader"].includes(currentProfile.role)));
  const generation = useRef(0);
  useLayoutEffect(() => {
    const current = generation.current + 1;
    generation.current = current;
    return () => { generation.current = current + 1; };
  }, [open, scope, revision, canInvite, isTeamLeader]);
  const inFlight = useRef(false);
  const firstField = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement>(null);
  const [pendingAction, setPendingAction] = useState<"copy" | "email" | null>(null);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    role: "Agent" as UserRole,
    licensedStates: [] as LicensedStateEntry[],
    commissionLevel: "50%",
    uplineId: null as string | null,
  });

  const resetForm = () =>
    setForm({ firstName: "", lastName: "", email: "", role: "Agent", licensedStates: [], commissionLevel: "50%", uplineId: null });

  const submit = async (copyLink: boolean) => {
    if (inFlight.current || !canInvite || revision == null) return;
    const started = generation.current;
    const parsed = invitationSchema.safeParse({ ...form,
      role: isTeamLeader ? "Agent" : form.role,
      uplineId: isTeamLeader ? currentUser?.id : form.uplineId,
    });
    if (!parsed.success) {
      toast({ title: "Check invitation details", description: parsed.error.issues[0].message, variant: "destructive" });
      return;
    }
    inFlight.current = true;
    setPendingAction(copyLink ? "copy" : "email");
    const data = { ...form, ...parsed.data, licensedStates: form.licensedStates };
    try {
      const operation = await invitationRequestId(scope, [copyLink, data]);
      if (generation.current !== started) return;
      if (copyLink) {
        const result = await invitationManagement.issueCopy(scope, revision, operation, data);
        if (generation.current !== started) return;
        try {
          await navigator.clipboard.writeText(result.link);
          if (generation.current === started) toast({ title: "Invite link copied" });
        } catch {
          if (generation.current === started) toast({ title: "Invitation created", description: "Copy the link from Pending Invites." });
        }
      } else {
        const result = await invitationManagement.issueSend(scope, revision, operation, data);
        if (generation.current !== started) return;
        toast({ title: "Invitation created", description: invitationDeliveryMessage(result.delivery) });
      }
      if (generation.current !== started) return;
      clearInvitationRequest(scope);
      resetForm();
      onSuccess();
      onClose();
    } catch (error: unknown) {
      if (generation.current === started) toast({ title: "Error", description: error instanceof Error ? error.message : "Could not create invitation", variant: "destructive" });
    } finally {
      inFlight.current = false;
      setPendingAction(null);
    }
  };
  const busy = pendingAction !== null;

  return (
    <Dialog open={open} onOpenChange={v => !v && !busy && onClose()}>
      <DialogContent className="w-[calc(100%-2rem)] sm:max-w-lg max-h-[90vh] overflow-y-auto"
        onOpenAutoFocus={event => {
          event.preventDefault();
          opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          firstField.current?.focus();
        }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus();
        }}>
        <DialogHeader>
          <DialogTitle>Invite User</DialogTitle>
          <DialogDescription>Invite someone to your agency by email or copy a signup link.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="invite-first-name">First Name *</Label>
              <Input id="invite-first-name" ref={firstField} value={form.firstName} onChange={e => setForm(p => ({ ...p, firstName: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="invite-last-name">Last Name *</Label>
              <Input id="invite-last-name" value={form.lastName} onChange={e => setForm(p => ({ ...p, lastName: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label htmlFor="invite-email">Email *</Label>
            <Input id="invite-email" type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="invite-role">Role</Label>
              <Select disabled={isTeamLeader || busy} value={isTeamLeader ? "Agent" : form.role} onValueChange={v => setForm(p => ({ ...p, role: v as UserRole }))}>
                <SelectTrigger id="invite-role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {!isTeamLeader && <SelectItem value="Admin">Admin</SelectItem>}
                  {!isTeamLeader && <SelectItem value="Team Leader">Team Leader</SelectItem>}
                  <SelectItem value="Agent">Agent</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="invite-upline">Upline Manager</Label>
              <Select disabled={isTeamLeader || busy} value={isTeamLeader ? currentUser?.id : form.uplineId || "_none"} onValueChange={v => setForm(p => ({ ...p, uplineId: v === "_none" ? null : v }))}>
                <SelectTrigger id="invite-upline"><SelectValue placeholder="Select manager" /></SelectTrigger>
                <SelectContent>
                  {isTeamLeader ? (
                    <SelectItem value={currentUser?.id || "_none"}>{currentProfile?.first_name} {currentProfile?.last_name}</SelectItem>
                  ) : <SelectItem value="_none">None</SelectItem>}
                  {!isTeamLeader && managers.map(m => (
                    <SelectItem key={m.id} value={m.id}>{m.firstName} {m.lastName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="invite-states">Licensed States</Label>
            <StateMultiSelect selected={form.licensedStates} onChange={v => setForm(p => ({ ...p, licensedStates: v }))} />
          </div>
          <div>
            <Label htmlFor="invite-commission">Commission Level</Label>
            <Input id="invite-commission" value={form.commissionLevel} onChange={e => setForm(p => ({ ...p, commissionLevel: e.target.value }))} placeholder="e.g. 75%" />
          </div>
        </div>
        <DialogFooter className="flex-col gap-3 sm:flex-col">
          <div className="flex gap-2 w-full justify-end">
            <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button onClick={() => submit(false)} disabled={busy || !canInvite}>{pendingAction === "email" ? "Sending..." : "Send Invitation"}</Button>
          </div>
          <div className="flex items-center gap-3 w-full">
            <Separator className="flex-1" />
            <span className="text-xs text-muted-foreground">OR</span>
            <Separator className="flex-1" />
          </div>
          <Button variant="outline" className="w-full" onClick={() => submit(true)} disabled={busy || !canInvite}>
            <Copy className="w-4 h-4 mr-2" />
            {pendingAction === "copy" ? "Copying..." : "Copy Invite Link"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default InviteUserModal;
