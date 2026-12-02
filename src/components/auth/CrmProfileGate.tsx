import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import OnboardingLoadingState from "@/components/onboarding/OnboardingLoadingState";
import { useAuth } from "@/contexts/AuthContext";
import type { CommunicationsAgreement } from "@/lib/communicationsAgreement";

type Props = {
  grant: Pick<CommunicationsAgreement, "actor_id" | "organization_id">;
  children: ReactNode;
};

export function CrmProfileGate({ grant, children }: Props) {
  const { user, realProfile, isLoading, isRealProfilePending, logout } = useAuth();
  if (isLoading) return <OnboardingLoadingState />;
  if (!user || user.id !== grant.actor_id) return <Navigate to="/login" replace />;
  if (isRealProfilePending) return <OnboardingLoadingState />;
  if (!realProfile || realProfile.id !== grant.actor_id || realProfile.organization_id !== grant.organization_id) {
    return (
      <main className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
        <div className="space-y-4">
          <p role="status">We couldn’t verify your agency profile.</p>
          <button type="button" className="mr-4 underline" onClick={() => window.location.reload()}>Try again</button>
          <button type="button" className="underline" onClick={() => void logout().catch(() => undefined)}>Sign out</button>
        </div>
      </main>
    );
  }
  return <>{children}</>;
}
