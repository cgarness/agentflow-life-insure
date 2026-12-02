import { lazy, Suspense, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganization } from "@/hooks/useOrganization";
import { useUnsavedChanges } from "@/contexts/UnsavedChangesContext";
import type { PhoneSystemView } from "@/config/settingsConfig";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import PhoneSettings from "./PhoneSettings";
import NumberReputation from "./NumberReputation";
import InboundRoutingManager from "./InboundRoutingManager";
import { StateLicensesSection } from "./state-licenses/StateLicensesSection";
import CallRecordingSettings from "./CallRecordingSettings";
import CallRecordingLibrary from "./CallRecordingLibrary";
import CallMonitoring from "./CallMonitoring";
import { NumberManagementSection } from "./phone/NumberManagementSection";
import { LocalPresenceSection } from "./phone/LocalPresenceSection";
import { NumberGroupsSection } from "./phone/NumberGroupsSection";
import { PhoneSystemNavigation } from "./phone/PhoneSystemNavigation";
import { usePhoneSettingsController } from "./phone/usePhoneSettingsController";

const A2pRegistration = lazy(() => import("./phone/a2p/A2pRegistration"));

function PhoneSectionLoading() {
  return (
    <div role="status">
      <span className="sr-only">Loading phone settings…</span>
      <Skeleton className="h-40 rounded-lg" />
    </div>
  );
}

type InventoryView = "caller-identity" | "local-presence" | "number-groups" | "phone-numbers";
function PhoneInventoryView({ view, onNavigate }: { view: InventoryView; onNavigate: (view: PhoneSystemView) => void }) {
  const phone = usePhoneSettingsController();
  if (phone.loadError) return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <p role="alert" className="text-sm text-foreground">{phone.loadError}</p>
      <Button variant="outline" disabled={phone.loading} onClick={() => void phone.fetchData()}>Retry</Button>
    </div>
  );
  if (phone.loading) return <PhoneSectionLoading />;

  switch (view) {
    case "caller-identity": return <PhoneSettings phone={phone} />;
    case "local-presence":
      return <LocalPresenceSection
        localPresenceEnabled={phone.secretBundle.local_presence_enabled !== false}
        onToggle={value => void phone.handleLocalPresenceToggle(value)}
        uniqueAreaCodes={phone.uniqueAreaCodes}
      />;
    case "number-groups":
      return <NumberGroupsSection
        organizationId={phone.organizationId ?? null}
        groups={phone.groups}
        groupMembers={phone.groupMembers}
        campaignGroupCounts={phone.campaignGroupCounts}
        numbers={phone.numbers}
        onRefresh={phone.fetchData}
      />;
    case "phone-numbers":
      return <NumberManagementSection
        organizationId={phone.organizationId ?? null}
        numbers={phone.numbers}
        setNumbers={phone.setNumbers}
        agents={phone.agents}
        groups={phone.groups}
        groupMembers={phone.groupMembers}
        onRefresh={phone.fetchData}
        onOpenTool={onNavigate}
      />;
  }
}

function PhoneSection({ view, onNavigate }: { view: PhoneSystemView; onNavigate: (view: PhoneSystemView) => void }) {
  switch (view) {
    case "a2p-registration":
      return <Suspense fallback={<PhoneSectionLoading />}><A2pRegistration /></Suspense>;
    case "inbound-routing": return <InboundRoutingManager />;
    case "state-licenses": return <StateLicensesSection />;
    case "number-reputation": return <NumberReputation />;
    case "call-recording": return <CallRecordingSettings />;
    case "recordings": return <CallRecordingLibrary />;
    case "monitoring": return <CallMonitoring />;
    default: return <PhoneInventoryView view={view} onNavigate={onNavigate} />;
  }
}

function Workspace({ view, canManageTexting }: { view: PhoneSystemView; canManageTexting: boolean }) {
  const [, setSearchParams] = useSearchParams();
  const { isAnyDirty, clearAll } = useUnsavedChanges();
  const [pending, setPending] = useState<PhoneSystemView | null>(null);
  const navigationOpener = useRef<HTMLElement | null>(null);
  function navigate(next: PhoneSystemView) {
    setSearchParams(previous => {
      const params = new URLSearchParams(previous);
      params.set("section", next);
      return params;
    });
  }
  function requestNavigation(next: PhoneSystemView) {
    if (next === view) return;
    if (isAnyDirty()) {
      navigationOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setPending(next);
    } else {
      navigate(next);
    }
  }
  return (
    <div className="min-w-0 space-y-4">
      <PhoneSystemNavigation view={view} canManageTexting={canManageTexting} onNavigate={requestNavigation} />
      <PhoneSection view={view} onNavigate={requestNavigation} />
      <AlertDialog open={pending !== null} onOpenChange={open => { if (!open) setPending(null); }}>
        <AlertDialogContent onCloseAutoFocus={event => {
          if (navigationOpener.current?.isConnected) {
            event.preventDefault();
            navigationOpener.current.focus();
          }
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>Leaving this section will discard your edits.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (pending) {
                clearAll();
                navigate(pending);
                setPending(null);
              }
            }}>Discard and leave</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function PhoneSystem({ view = "phone-numbers" }: { view?: PhoneSystemView }) {
  const { user, profile, realProfile, isImpersonating } = useAuth();
  const { organizationId } = useOrganization();
  const scope = JSON.stringify([organizationId, user?.id, profile?.id, profile?.role, realProfile?.role, realProfile?.status, isImpersonating]);
  const canManageTexting = Boolean(!isImpersonating && user && realProfile?.id === user.id
    && realProfile.organization_id && realProfile.organization_id === organizationId
    && realProfile.status === "Active" && ["Admin", "Super Admin"].includes(realProfile.role));
  return <Workspace key={scope} view={view} canManageTexting={canManageTexting} />;
}
