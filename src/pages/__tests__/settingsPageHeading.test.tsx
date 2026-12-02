/**
 * Part B, Area 6a (B6-01, B6-02, B6-42) — Settings shell heading and the default renderer.
 *
 * - The page h1 is the section's sidebar label (ALL_SETTINGS_SECTIONS, resolved through
 *   resolveSettingsPermissionSlug), so legacy phone slugs read "Phone System" and an unknown slug reads
 *   "Settings". It is never the generated "{slug} Settings" ("Email Settings Settings", "Dnc Settings").
 * - The default renderer says the section is not active yet instead of "Ready for configuration.", and (final
 *   polish, 2026-10-12) does not repeat the page h1 as its own h3: "Zapier & Webhooks" and the unknown-slug
 *   "Settings" each appear once.
 * - Phone System no longer repeats its own name as an inner h3 (loading or loaded).
 *
 * The real SettingsPage, SettingsSectionGate, SettingsRenderer and PhoneSystem render; only the section bodies
 * and the phone controller are stubbed.
 */
import React from "react";
import { useUnsavedChanges } from "@/contexts/UnsavedChangesContext";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  phoneLoading: false,
  isImpersonating: false,
  role: "Admin",
  permissions: {
    hasSettingsSectionAccess: (_slug: string) => true,
    isLoading: false,
    permissions: null as null,
  },
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({
  isLoading: false, user: { id: "admin" },
  realProfile: { id: "admin", role: h.role, organization_id: "org-1", status: "Active" }, isImpersonating: h.isImpersonating,
}) }));
vi.mock("@/hooks/useOrganization", () => ({ useOrganization: () => ({ isSuperAdmin: false, organizationId: "org-1" }) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => h.permissions }));

// Section bodies (not under test).
vi.mock("@/components/settings/MyProfile", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/CompanyBranding", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/UserManagement", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/CallScripts", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/DispositionsManager", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/ContactManagement", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/CalendarSettings", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/google-sheets/GoogleSheetsSettings", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/Permissions", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/EmailSetup", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/EmailSMSTemplates", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/Carriers", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/DNCSettings", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/CustomMenuLinks", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/ActivityLog", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/AgencyGroupSettings", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/WorkflowBuilder", () => ({ default: () => <div data-testid="section-body" /> }));
vi.mock("@/components/settings/commission-grids/CommissionGridsSettings", () => ({ default: () => <div data-testid="section-body" /> }));

// Phone System tab bodies and controller (PhoneSystem itself is real).
vi.mock("@/components/settings/phone/usePhoneSettingsController", () => ({
  usePhoneSettingsController: () => ({
    loading: h.phoneLoading,
    organizationId: "org-1",
    numbers: [],
    setNumbers: () => {},
    agents: [],
    groups: [],
    groupMembers: [],
    campaignGroupCounts: {},
    fetchData: () => {},
    secretBundle: {},
    handleLocalPresenceToggle: () => Promise.resolve(),
    uniqueAreaCodes: [],
  }),
}));
vi.mock("@/components/settings/phone/a2p/A2pRegistration", () => ({ default: () => <div data-testid="tab-body" /> }));
vi.mock("@/components/settings/PhoneSettings", () => ({ default: () => <div data-testid="tab-body" /> }));
vi.mock("@/components/settings/phone/NumberManagementSection", () => ({ NumberManagementSection: () => <div data-testid="tab-body" /> }));
vi.mock("@/components/settings/phone/LocalPresenceSection", () => ({ LocalPresenceSection: () => <div data-testid="tab-body" /> }));
vi.mock("@/components/settings/phone/NumberGroupsSection", () => ({ NumberGroupsSection: () => <div data-testid="tab-body" /> }));
vi.mock("@/components/settings/NumberReputation", () => ({ default: () => <div data-testid="tab-body" /> }));
vi.mock("@/components/settings/InboundRoutingManager", () => ({ default: function RoutingFixture() {
  const { registerDirty } = useUnsavedChanges();
  return <button data-testid="tab-body" onClick={() => registerDirty("test-routing", true)}>Edit fixture routing</button>;
} }));
vi.mock("@/components/settings/state-licenses/StateLicensesSection", () => ({ StateLicensesSection: () => <div data-testid="tab-body" /> }));
vi.mock("@/components/settings/CallRecordingSettings", () => ({ default: () => <div data-testid="tab-body" /> }));
vi.mock("@/components/settings/CallRecordingLibrary", () => ({ default: () => <div data-testid="tab-body" /> }));
vi.mock("@/components/settings/CallMonitoring", () => ({ default: () => <div data-testid="tab-body" /> }));

import SettingsPage from "@/pages/SettingsPage";
import SettingsRenderer from "@/components/settings/SettingsRenderer";
import { ADMIN_ONLY_SETTINGS_SECTIONS, ALL_SETTINGS_SECTIONS, PHONE_SYSTEM_LEGACY_SECTION_SLUGS } from "@/config/settingsConfig";

const COMING_SOON = "Coming soon — this section is not active yet.";

const renderAt = (slug: string) =>
  render(
    <MemoryRouter initialEntries={[`/settings?section=${slug}`]}>
      <SettingsPage />
    </MemoryRouter>,
  );

const h1Text = () => screen.getByRole("heading", { level: 1 }).textContent?.trim();
/** Phone System tab bodies (A2P is lazy) settle before assertions, so no Suspense update lands after a test. */
const settle = async (slug: string) => {
  if (PHONE_SYSTEM_LEGACY_SECTION_SLUGS.includes(slug)) await screen.findAllByTestId("tab-body");
};

beforeEach(() => {
  h.phoneLoading = false;
  h.isImpersonating = false;
  h.role = "Admin";
});
afterEach(cleanup);

describe("Settings page heading is the sidebar label (B6-01)", () => {
  it.each([
    ["my-profile", "My Profile"],
    ["email-settings", "Email Setup"],
    ["calendar-settings", "Calendar"],
    ["dnc", "DNC List"],
    ["automation", "Workflow Builder"],
    ["contact-management", "Contact Flow"],
    ["webhooks", "Zapier & Webhooks"],
    ["phone-system", "Phone System"],
    ["a2p-registration", "Phone System"],
    ["inbound-routing", "Phone System"],
    ["monitoring", "Phone System"],
  ])("?section=%s → h1 %j", async (slug, label) => {
    renderAt(slug);
    await settle(slug);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(h1Text()).toBe(label);
  });

  it("admin-only sections (kept out of the role-permission list) still get their authored heading and body", () => {
    expect(ADMIN_ONLY_SETTINGS_SECTIONS.map((s) => s.slug)).toEqual(["commission-grids"]);
    expect(ALL_SETTINGS_SECTIONS.map((s) => s.slug)).not.toContain("commission-grids");
    renderAt("commission-grids");
    expect(h1Text()).toBe("Commission Grids");
    expect(screen.getByTestId("section-body")).toBeInTheDocument();
    expect(screen.queryByText(COMING_SOON)).toBeNull();
  });

  it("an unknown slug falls back to \"Settings\" and the default renderer", () => {
    renderAt("not-a-real-section");
    expect(h1Text()).toBe("Settings");
    expect(screen.getByText(COMING_SOON)).toBeInTheDocument();
  });

  it("every sidebar slug and every legacy phone slug resolves to an authored label, never \"… Settings\"", async () => {
    const labels = new Set(ALL_SETTINGS_SECTIONS.map((s) => s.label));
    for (const { slug, label } of ALL_SETTINGS_SECTIONS) {
      renderAt(slug);
      await settle(slug);
      expect(h1Text()).toBe(label);
      cleanup();
    }
    for (const slug of PHONE_SYSTEM_LEGACY_SECTION_SLUGS) {
      renderAt(slug);
      await settle(slug);
      const text = h1Text();
      expect(text).toBe("Phone System");
      expect(labels.has(text as string)).toBe(true);
      cleanup();
    }
    for (const slug of [...ALL_SETTINGS_SECTIONS.map((s) => s.slug), ...PHONE_SYSTEM_LEGACY_SECTION_SLUGS]) {
      renderAt(slug);
      await settle(slug);
      expect(h1Text()).not.toMatch(/ Settings$/);
      expect(h1Text()).not.toBe(slug.replace(/-/g, " "));
      cleanup();
    }
  });
});

describe("Default renderer (B6-02)", () => {
  it("states the section is not active yet and does not repeat the page title as its own heading", () => {
    render(<SettingsRenderer activeSlug="webhooks" isSuperAdmin={false} />);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByText("Zapier & Webhooks")).toBeNull();
    expect(screen.getByText(COMING_SOON)).toBeInTheDocument();
    expect(screen.queryByText("Ready for configuration.")).toBeNull();
  });

  it.each([
    ["webhooks", "Zapier & Webhooks"],
    ["not-a-real-section", "Settings"],
  ])("?section=%s shows %j once, as the page h1, above the not-active notice", (slug, label) => {
    renderAt(slug);
    const headings = screen.getAllByRole("heading", { name: label });
    expect(headings).toHaveLength(1);
    expect(headings[0].tagName).toBe("H1");
    expect(screen.getAllByText(label)).toHaveLength(1);
    expect(screen.getByText(COMING_SOON)).toBeInTheDocument();
  });
});

function HistoryControls() {
  const location = useLocation();
  const navigate = useNavigate();
  return <>
    <output data-testid="location">{location.search}</output>
    <button onClick={() => navigate(-1)}>History back</button>
    <button onClick={() => navigate(1)}>History forward</button>
  </>;
}

const sections = () => within(screen.getByRole("navigation", { name: "Phone System sections" }));

describe("Phone System navigation", () => {
  it("opens the directory first and exposes four destinations under one Phone System h1", async () => {
    renderAt("phone-system");
    await settle("phone-system");
    const headings = screen.getAllByRole("heading", { name: "Phone System" });
    expect(headings).toHaveLength(1);
    expect(headings[0].tagName).toBe("H1");
    expect(sections().getAllByRole("link").map(link => link.textContent)).toEqual([
      "Numbers", "Call routing", "Registration", "Calls & recordings",
    ]);
    expect(sections().getByRole("link", { name: "Numbers" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("combobox", { name: "Phone System section" })).toHaveValue("phone-numbers");
  });

  it.each([
    ["a2p-registration", "Registration", "Business texting"],
    ["monitoring", "Calls & recordings", "Live calls"],
    ["inbound-routing", "Call routing", "Call handling"],
    ["state-licenses", "Call routing", "State licenses"],
    ["phone-numbers", "Numbers", "Directory"],
    ["number-reputation", "Numbers", "Reputation"],
    ["call-recording", "Calls & recordings", "Recording settings"],
    ["recordings", "Calls & recordings", "Recordings"],
  ])("opens bookmarked ?section=%s at the original tool", async (slug, group, tool) => {
    renderAt(slug);
    await settle(slug);
    expect(h1Text()).toBe("Phone System");
    expect(sections().getByRole("link", { name: group })).toHaveAttribute("aria-current", "page");
    if (group === "Numbers") {
      fireEvent.keyDown(screen.getByRole("button", { name: "Number tools" }), { key: "Enter" });
      expect(await screen.findByRole("menuitem", { name: tool })).toHaveAttribute("aria-current", "page");
    } else {
      expect(screen.getByRole("link", { name: tool })).toHaveAttribute("aria-current", "page");
    }
  });

  it.each(["Agent", "View As"])("hides Business texting in %s navigation but resolves its existing direct link", async mode => {
    h.role = mode === "Agent" ? "Agent" : "Admin";
    h.isImpersonating = mode === "View As";
    renderAt("caller-identity");
    await settle("caller-identity");
    expect(screen.queryByRole("link", { name: "Business texting" })).toBeNull();
    cleanup();
    renderAt("a2p-registration");
    await settle("a2p-registration");
    expect(screen.getByRole("link", { name: "Business texting" })).toHaveAttribute("aria-current", "page");
  });

  it("keeps pending routing edits until leaving is confirmed", () => {
    renderAt("inbound-routing");
    fireEvent.click(screen.getByRole("button", { name: "Edit fixture routing" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Phone System section" }), { target: { value: "phone-numbers" } });
    const dialog = screen.getByRole("alertdialog", { name: "Discard unsaved changes?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(sections().getByRole("link", { name: "Call routing" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(sections().getByRole("link", { name: "Numbers" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard and leave" }));
    expect(sections().getByRole("link", { name: "Numbers" })).toHaveAttribute("aria-current", "page");
  });

  it("keeps navigation available through loading and restores selected tools through browser history", async () => {
    const shell = () => (
      <MemoryRouter initialEntries={["/settings?section=phone-system"]}>
        <SettingsPage /><HistoryControls />
      </MemoryRouter>
    );
    const view = render(shell());
    fireEvent.click(sections().getByRole("link", { name: "Call routing" }));
    expect(screen.getByTestId("location")).toHaveTextContent("section=inbound-routing");
    fireEvent.click(screen.getByRole("link", { name: "State licenses" }));
    expect(screen.getByTestId("location")).toHaveTextContent("section=state-licenses");
    fireEvent.click(sections().getByRole("link", { name: "Numbers" }));
    h.phoneLoading = true;
    view.rerender(shell());
    expect(sections().getByRole("link", { name: "Numbers" })).toHaveAttribute("aria-current", "page");
    expect(screen.getAllByRole("heading", { name: "Phone System" })).toHaveLength(1);
    h.phoneLoading = false;
    view.rerender(shell());
    await settle("phone-numbers");
    fireEvent.click(screen.getByRole("button", { name: "History back" }));
    expect(screen.getByRole("link", { name: "State licenses" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "History forward" }));
    expect(screen.getByRole("combobox", { name: "Phone System section" })).toHaveValue("phone-numbers");
  });
});
