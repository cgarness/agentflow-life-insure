import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommunicationsAgreementGate } from "@/components/auth/CommunicationsAgreementGate";
import { agreementText, agreementVersion } from "@/lib/communicationsAgreement";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), auth: vi.fn(), logout: vi.fn(), refresh: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc, auth: { refreshSession: mocks.refresh } } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: mocks.auth }));

const actor = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const agency = "33333333-3333-4333-8333-333333333333";
function session(id = actor, organization = agency, token = "session-a") {
  const user = { id, app_metadata: { organization_id: organization } };
  return { user, session: { user, access_token: token }, isLoading: false, logout: mocks.logout,
    profile: { id: other, organization_id: agency }, isImpersonating: true };
}

const required = { actor_id: actor, organization_id: agency, version: agreementVersion,
  terms_text: agreementText, inactive: false, refresh_required: false, accepted: false, accepted_at: null };
const accepted = { ...required, accepted: true, accepted_at: "2026-11-28T18:15:00+00:00" };
const ok = (data: unknown) => ({ data, error: null });
const screenTree = () => (
  <MemoryRouter initialEntries={["/contacts"]}>
    <Routes>
      <Route path="/contacts" element={<CommunicationsAgreementGate>{row => <p>CRM {row.actor_id}</p>}</CommunicationsAgreementGate>} />
      <Route path="/login" element={<p>Login</p>} />
    </Routes>
  </MemoryRouter>
);
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  mocks.auth.mockReturnValue(session());
  mocks.logout.mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("communications agreement before CRM access", () => {
  it("binds one unchecked control to the approved text and submits the real actor and agency", async () => {
    mocks.rpc.mockResolvedValueOnce(ok(required)).mockResolvedValueOnce(ok(accepted));
    render(screenTree());
    const checkbox = await screen.findByRole("checkbox", { name: agreementText });
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(checkbox).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    expect(screen.getByRole("link", { name: /full communications terms/i })).toHaveAttribute("href", "/communications-terms");
    checkbox.focus();
    expect(checkbox).toHaveFocus();
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(`CRM ${actor}`)).toBeVisible();
    expect(mocks.rpc.mock.calls).toEqual([
      ["get_my_communications_agreement"],
      ["accept_communications_agreement", { p_version: agreementVersion, p_expected_actor: actor, p_expected_organization: agency }],
    ]);
  });

  it("opens a returning accepted session with a fresh server read and no write", async () => {
    mocks.rpc.mockResolvedValue(ok(accepted));
    render(screenTree());
    expect(await screen.findByText(`CRM ${actor}`)).toBeVisible();
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it.each([
    ["another user", { ...accepted, actor_id: other }],
    ["unknown version", { ...accepted, version: "later" }],
    ["different wording", { ...accepted, terms_text: "Changed" }],
    ["missing agency", { ...accepted, organization_id: null }],
    ["missing receipt", { ...accepted, accepted_at: null }],
  ])("holds the CRM closed for %s and supports a fresh retry", async (_, bad) => {
    mocks.rpc.mockResolvedValueOnce(ok(bad)).mockResolvedValueOnce(ok(required));
    render(screenTree());
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.queryByText(/CRM /)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("checkbox")).not.toBeChecked();
  });

  it("signs an inactive account out without offering acceptance", async () => {
    mocks.rpc.mockResolvedValue(ok({ ...required, inactive: true }));
    render(screenTree());
    await waitFor(() => expect(mocks.logout).toHaveBeenCalledOnce());
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByText(/CRM /)).toBeNull();
  });

  it("keeps an already-verified live CRM mounted on a transient background outage but closes on explicit denial", async () => {
    mocks.rpc.mockResolvedValueOnce(ok(accepted))
      .mockResolvedValueOnce({ data: null, error: { message: "offline" }, status: 503 })
      .mockResolvedValueOnce({ data: null, error: { message: "forbidden" }, status: 403 });
    render(screenTree());
    await screen.findByText(`CRM ${actor}`);
    await act(async () => { fireEvent(window, new Event("focus")); });
    expect(screen.getByText(`CRM ${actor}`)).toBeVisible();
    await act(async () => { fireEvent(window, new Event("focus")); });
    expect(screen.queryByText(/CRM /)).toBeNull();
    expect(screen.getByRole("alert")).toBeVisible();
  });

  it("lets a user sign out without accepting", async () => {
    mocks.rpc.mockResolvedValue(ok(required));
    render(screenTree());
    await screen.findByRole("checkbox");
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(mocks.logout).toHaveBeenCalledOnce();
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });

  it("keeps sign-out available while a first status read is pending", async () => {
    mocks.rpc.mockReturnValue(new Promise(() => {}));
    render(screenTree());
    expect(screen.getByRole("status")).toHaveTextContent("Preparing your workspace…");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(mocks.logout).toHaveBeenCalledOnce();
    expect(screen.queryByText(/CRM /)).toBeNull();
  });

  it("shows the workspace loader while retrying a failed agreement read", async () => {
    let finish!: (result: unknown) => void;
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: "offline" }, status: 503 })
      .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    render(screenTree());
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Preparing your workspace…")).toBeVisible();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();
    await act(async () => finish(ok(accepted)));
    expect(await screen.findByText(`CRM ${actor}`)).toBeVisible();
  });

  it("keeps the loader when a refreshed session’s agreement read is superseded by a focus check", async () => {
    const stale = { ...accepted, refresh_required: true };
    let finishOld!: (result: unknown) => void;
    let finishLatest!: (result: unknown) => void;
    mocks.refresh.mockResolvedValue({ error: null });
    mocks.rpc.mockResolvedValueOnce(ok(stale))
      .mockReturnValueOnce(new Promise(resolve => { finishOld = resolve; }))
      .mockReturnValueOnce(new Promise(resolve => { finishLatest = resolve; }));
    render(screenTree());
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(2));
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(3));
    await act(async () => finishOld(ok(stale)));
    expect(screen.queryByText("We couldn’t verify this session for your current agency.")).toBeNull();
    expect(screen.getByText("Preparing your workspace…")).toBeVisible();
    expect(screen.queryByText(/CRM /)).toBeNull();
    await act(async () => finishLatest(ok(accepted)));
    expect(await screen.findByText(`CRM ${actor}`)).toBeVisible();
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("holds a signed-out visitor outside CRM and makes no request", () => {
    mocks.auth.mockReturnValue({ user: null, session: null, isLoading: false });
    render(screenTree());
    expect(screen.getByText("Login")).toBeVisible();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("ignores an old acceptance response after a same-agency user switch", async () => {
    let finish!: (result: unknown) => void;
    mocks.rpc.mockResolvedValueOnce(ok(required))
      .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(ok({ ...required, actor_id: other }));
    const page = render(screenTree());
    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    mocks.auth.mockReturnValue(session(other));
    page.rerender(screenTree());
    expect(await screen.findByRole("checkbox")).not.toBeChecked();
    await act(async () => finish(ok(accepted)));
    expect(screen.queryByText(/CRM /)).toBeNull();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("refreshes a reassigned agent’s JWT before mounting any approved CRM children", async () => {
    const moved = { ...accepted, organization_id: other };
    mocks.rpc.mockResolvedValue(ok(moved));
    mocks.refresh.mockResolvedValue({ data: { session: session().session }, error: null });
    const page = render(screenTree());
    expect(await screen.findByText("We couldn’t verify this session for your current agency.")).toBeVisible();
    expect(screen.queryByText(/CRM /)).toBeNull();
    expect(mocks.refresh).toHaveBeenCalledOnce();
    mocks.auth.mockReturnValue(session(actor, other, "refreshed"));
    page.rerender(screenTree());
    expect(await screen.findByText(`CRM ${actor}`)).toBeVisible();
  });

  it("holds a server-identified stale token even when local user metadata matches", async () => {
    mocks.rpc.mockResolvedValue(ok({ ...accepted, refresh_required: true }));
    mocks.refresh.mockResolvedValue({ error: { message: "offline" }, data: { session: null } });
    render(screenTree());
    expect(await screen.findByText("We couldn’t verify this session for your current agency.")).toBeVisible();
    expect(screen.queryByText(/CRM /)).toBeNull();
  });

  it("preserves mounted CRM while a normally rotated token from the same session is being rechecked", async () => {
    const payload = btoa(JSON.stringify({ session_id: "same-session" }));
    mocks.auth.mockReturnValue(session(actor, agency, `header.${payload}.first`));
    mocks.rpc.mockResolvedValueOnce(ok(accepted)).mockReturnValueOnce(new Promise(() => {}));
    const page = render(screenTree());
    const original = await screen.findByText(`CRM ${actor}`);
    mocks.auth.mockReturnValue(session(actor, agency, `header.${payload}.second`));
    page.rerender(screenTree());
    expect(mocks.rpc).toHaveBeenCalledTimes(2);
    expect(screen.getByText(`CRM ${actor}`)).toBe(original);
  });

  it("discards an old identity’s cached CRM on a same-user session replacement", async () => {
    mocks.rpc.mockResolvedValueOnce(ok(accepted)).mockResolvedValueOnce(ok(required));
    const page = render(screenTree());
    await screen.findByText(`CRM ${actor}`);
    mocks.auth.mockReturnValue(session(actor, agency, "new-login"));
    page.rerender(screenTree());
    expect(screen.queryByText(/CRM /)).toBeNull();
    expect(await screen.findByRole("checkbox")).not.toBeChecked();
  });

  it("clears the checked choice when a fresh status reports an agency move", async () => {
    mocks.rpc.mockResolvedValueOnce(ok(required)).mockResolvedValueOnce(ok({ ...required, organization_id: other }))
      .mockResolvedValueOnce(ok(required));
    render(screenTree());
    fireEvent.click(await screen.findByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(screen.getByRole("checkbox")).not.toBeChecked());
    await act(async () => { fireEvent(window, new Event("focus")); });
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("requires a fresh unchecked choice after a failed or changed-agency receipt", async () => {
    mocks.rpc.mockResolvedValueOnce(ok(required)).mockResolvedValueOnce(ok({ ...accepted, organization_id: other })).mockResolvedValueOnce(ok(required));
    render(screenTree());
    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.queryByText(/CRM /)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("checkbox")).not.toBeChecked();
  });
});
