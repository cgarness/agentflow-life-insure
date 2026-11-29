/**
 * Source audit (same pattern as `profileSetupWizardRemoval.test.ts`): `App.tsx` mounts the
 * pending-SMS authority bridge exactly once, inside `AuthProvider` and above the CRM page outlet, so
 * sign-out, a user change and View As clear pending SMS even when no SMS surface is mounted.
 * The bridge's behaviour is covered in `src/lib/sms-send/__tests__`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const APP = readFileSync(resolve(__dirname, "../../../App.tsx"), "utf8");
const at = (token: string) => APP.indexOf(token);

describe("App mounts the pending-SMS authority bridge", () => {
  it("imports it from the messaging components", () => {
    expect(APP).toMatch(/import \{ PendingSmsAuthorityBridge \} from "@\/components\/messaging\/PendingSmsAuthorityBridge";/);
  });

  it("renders it exactly once", () => {
    expect(APP.match(/<PendingSmsAuthorityBridge releaseOnUnmount\s*\/>/g) ?? []).toHaveLength(1);
  });

  it("binds the store once within approved CRM providers, above all of their routed pages", () => {
    const providers = APP.slice(at("function CrmProviders"), at("function GroupInviteRoute"));
    expect(providers).toMatch(/<SidebarProvider>\s*<PendingSmsAuthorityBridge releaseOnUnmount \/>\s*<AppErrorBoundaryWrapper><Outlet \/>/);
    expect(APP).toMatch(/<CommunicationsAgreementGate>\s*\{grant => \(\s*<AuthProvider [^>]*crmActorId=\{grant.actor_id\} signOutSession=\{logout\}>\s*<CrmProviders/);
  });
});
