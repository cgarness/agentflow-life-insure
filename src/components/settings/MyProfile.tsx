import { UnderwriterVerifiedProfile } from "@/components/underwriter-verified/UnderwriterVerifiedProfile";
import React from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { User } from "lucide-react";
import { ProfileInfoCard } from "./profile/ProfileInfoCard";
import { ProfileStateLicensesCard } from "./profile/ProfileStateLicensesCard";
import { ProfileCarriersCard } from "./profile/ProfileCarriersCard";
import { ProfilePreferencesCard } from "./profile/ProfilePreferencesCard";
import { ProfileGoalsCard } from "./profile/ProfileGoalsCard";
import { AuthenticatorCard } from "./profile/AuthenticatorCard";
import { ProfilePasswordCard } from "./profile/ProfilePasswordCard";

const MyProfile: React.FC = () => {
  const { user, realProfile, isImpersonating } = useAuth();

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="bg-card border border-border rounded-lg p-10 text-center">
          <User className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground mb-4">No profile found</p>
          <Button onClick={() => window.location.reload()}>Reload</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ProfileInfoCard />
      <UnderwriterVerifiedProfile settings />

      <ProfileStateLicensesCard />
      <ProfileCarriersCard />
      <ProfilePreferencesCard />
      <ProfileGoalsCard />
      {!isImpersonating && realProfile?.id === user.id && (
        <>
          {realProfile.is_super_admin === true && <AuthenticatorCard />}
          <ProfilePasswordCard />
        </>
      )}
    </div>
  );
};

export default MyProfile;
