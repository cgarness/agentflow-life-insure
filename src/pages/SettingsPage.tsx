import React, { useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { UnsavedChangesProvider } from "@/contexts/UnsavedChangesContext";
import SettingsRenderer from "@/components/settings/SettingsRenderer";
import SettingsSectionGate from "@/components/SettingsSectionGate";
import {
  findSettingsSectionLabel,
  isPhoneSystemSettingsSection,
  resolveSettingsPermissionSlug,
} from "@/config/settingsConfig";
import { useOrganization } from "@/hooks/useOrganization";
import { usePermissions } from "@/hooks/usePermissions";

const SettingsInner: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSlug = searchParams.get("section") || "my-profile";
  const { isLoading } = useAuth();
  const { isSuperAdmin } = useOrganization();
  const { hasSettingsSectionAccess, isLoading: permsLoading, permissions } = usePermissions();

  const firstAllowedSection = useMemo(() => {
    if (!permissions?.s?.length) return "my-profile";
    const allowed = permissions.s.filter((row) =>
      hasSettingsSectionAccess(resolveSettingsPermissionSlug(row.slug))
    );
    return allowed.find((row) => row.slug === "my-profile")?.slug ?? allowed[0]?.slug ?? "my-profile";
  }, [permissions, hasSettingsSectionAccess]);

  useEffect(() => {
    if (searchParams.get("section") === "spam") {
      setSearchParams({ section: "number-reputation" }, { replace: true });
    }
    if (searchParams.get("section") === "email") {
      setSearchParams({ section: "email-settings" }, { replace: true });
    }
    if (searchParams.get("section") === "goals") {
      setSearchParams({ section: "my-profile" }, { replace: true });
    }
    if (searchParams.get("section") === "master-admin") {
      setSearchParams({ section: "my-profile" }, { replace: true });
    }
    if (searchParams.get("section") === "twilio-connection") {
      setSearchParams({ section: "caller-identity" }, { replace: true });
    }
    if (searchParams.get("section") === "ai") {
      setSearchParams({ section: "my-profile" }, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (isLoading || permsLoading) return;

    const permSlug = resolveSettingsPermissionSlug(activeSlug);
    if (!hasSettingsSectionAccess(permSlug)) {
      setSearchParams({ section: firstAllowedSection }, { replace: true });
    }
  }, [
    activeSlug,
    isLoading,
    permsLoading,
    setSearchParams,
    hasSettingsSectionAccess,
    firstAllowedSection,
  ]);

  const phoneStackPage = isPhoneSystemSettingsSection(activeSlug);

  return (
    <div className={`space-y-6 ${activeSlug === "automation" ? "w-full" : "max-w-6xl mx-auto"}`}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">
          {findSettingsSectionLabel(resolveSettingsPermissionSlug(activeSlug)) ?? "Settings"}
        </h1>
      </div>

      <div
        className={phoneStackPage ? "min-w-0" : "min-h-[600px] rounded-xl border bg-card p-6"}
      >
        <SettingsSectionGate sectionSlug={activeSlug}>
          <SettingsRenderer activeSlug={activeSlug} isSuperAdmin={isSuperAdmin} />
        </SettingsSectionGate>
      </div>
    </div>
  );
};

const SettingsPage: React.FC = () => (
  <UnsavedChangesProvider>
    <SettingsInner />
  </UnsavedChangesProvider>
);

export default SettingsPage;
