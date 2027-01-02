import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountVerificationGate } from "@/components/auth/AccountVerificationGate";
import { AuthenticatorChallenge } from "@/components/auth/AuthenticatorChallenge";
import { beginAuthenticator, cancelEnrollment, readVerification, removeAuthenticator, verifyAuthenticator } from "@/lib/accountVerification";

const api = vi.hoisted(() => ({
  actor: "a", login: "first", rotation: 0, revision: 0, owner: true, role: "Admin", level: "aal1", method: "password",
  devices: [] as string[], logout: vi.fn(), rpc: vi.fn(), verify: vi.fn(), remove: vi.fn(), enroll: vi.fn(), toast: vi.fn(),
  getUser: vi.fn(), getSession: vi.fn(), getLevel: vi.fn(),
}));
vi.mock("@/hooks/use-toast", () => ({ toast: api.toast }));
vi.mock("@/hooks/useAutomationSession", () => ({ sessionKey: () => api.login }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: api.actor }, session: { user: { id: api.actor }, access_token: "test-only-" + api.login + api.rotation + api.revision },
    logout: api.logout, isLoading: false,
    profile: { is_super_admin: !api.owner }, isImpersonating: true,
  }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: api.getUser, getSession: api.getSession,
      mfa: { getAuthenticatorAssuranceLevel: api.getLevel, challengeAndVerify: api.verify, unenroll: api.remove, enroll: api.enroll } },
    rpc: api.rpc,
  },
}));

const decision = () => ({ data: {
  actor_id: api.actor, active: true, owner: api.owner,
  step: !api.owner ? "ready" : api.devices.length ? (api.level === "aal2" ? "ready" : "challenge")
    : api.method === "password" ? "setup" : "blocked",
} });
function gate(recovery = false) {
  return <MemoryRouter><AccountVerificationGate recovery={recovery}>
    <div>Verified content</div>
  </AccountVerificationGate></MemoryRouter>;
}
const closed = () => expect(screen.queryByText("Verified content")).toBeNull();
const codeField = () => screen.findByLabelText("Verification code");
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Verify code" }));

beforeEach(() => {
  vi.resetAllMocks();
  Object.assign(api, { actor: "a", login: "first", rotation: 0, revision: 0, owner: true, role: "Admin", level: "aal1",
    devices: [], method: "password" });
  api.getSession.mockImplementation(async () => ({
    data: { session: { user: { id: api.actor }, access_token: "test-only-" + api.login + api.rotation + api.revision } },
  }));
  api.getUser.mockImplementation(async () => ({ data: { user: {
    id: api.actor, email_confirmed_at: "2027-01-01", app_metadata: { role: api.role, is_super_admin: api.owner },
    factors: api.devices.map(id => ({ id, friendly_name: id, status: "verified", factor_type: "totp" })),
  } } }));
  api.getLevel.mockImplementation(async () => ({ data: { currentLevel: api.level,
    nextLevel: api.devices.length ? "aal2" : api.level, currentAuthenticationMethods: [{ method: api.method }] } }));
  api.rpc.mockImplementation(async () => decision());
  api.verify.mockImplementation(async () => {
    api.level = "aal2";
    return { data: { user: { id: api.actor } } };
  });
  api.logout.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe("real actor and trusted profile", () => {
  it.each(["Agent", "Team Leader", "Admin"])("preserves password login for an unenrolled %s", async role => {
    api.owner = false;
    api.role = role;
    render(gate());
    closed();
    await screen.findByText("Verified content");
    expect(api.verify).not.toHaveBeenCalled();
    expect(api.getLevel).not.toHaveBeenCalled();
    expect(api.rpc).toHaveBeenCalledWith("get_my_account_verification");
  });

  it("requires owner setup regardless of the selected View As profile", async () => {
    render(gate());
    await screen.findByLabelText("Device name");
    closed();
    fireEvent.click(screen.getByRole("button", {name: "Cancel"}));
    expect(api.logout).toHaveBeenCalledOnce();
  });

  it("explains closed enrollment without offering the owner another attempt", async () => {
    api.enroll.mockResolvedValueOnce({
      data: null, error: { code: "mfa_totp_enroll_not_enabled", message: "private diagnostic" },
    });
    render(gate());
    fireEvent.change(await screen.findByLabelText("Device name"), { target: { value: "Phone" } });
    fireEvent.click(screen.getByRole("button", { name: "Set up authenticator" }));
    const notice = await screen.findByText(/Adding authenticators is currently turned off/);
    expect(notice).toHaveAttribute("role", "alert");
    expect(notice).toHaveTextContent(/Contact AgentFlow support/);
    expect(screen.queryByText(/retry|private diagnostic/i)).toBeNull();
    expect(screen.queryByRole("button", { name: "Set up authenticator" })).toBeNull();
    expect(screen.queryByLabelText("Verification code")).toBeNull();
    expect(api.enroll).toHaveBeenCalledOnce();
    closed();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.logout).toHaveBeenCalledOnce();
  });

  it("keeps other enrollment failures private and allows a different device name", async () => {
    api.enroll.mockResolvedValueOnce({
      data: null, error: { code: "mfa_factor_name_conflict", message: "private diagnostic" },
    });
    render(gate());
    const input = await screen.findByLabelText("Device name");
    fireEvent.change(input, { target: { value: "Phone" } });
    fireEvent.click(screen.getByRole("button", { name: "Set up authenticator" }));
    expect(await screen.findByText(/Try a different device name or retry/)).toHaveAttribute("role", "alert");
    expect(screen.queryByText(/currently turned off|private diagnostic/i)).toBeNull();
    fireEvent.change(input, { target: { value: "New phone" } });
    expect(screen.getByRole("button", { name: "Set up authenticator" })).toBeEnabled();
    expect(screen.queryByText(/Try a different device name/)).toBeNull();
    closed();
  });

  it("keeps a recovery email alone from becoming owner enrollment", async () => {
    render(gate(true));
    await screen.findByText("Verification needed");
    expect(screen.queryByLabelText("Device name")).toBeNull();
    closed();
  });

  it("requires a password sign-in for owner setup", async () => {
    api.method = "otp";
    expect((await readVerification("a")).step).toBe("blocked");
  });

  it.each([null, { ...decision().data, actor_id: "b" }, { ...decision().data, active: false },
    { ...decision().data, owner: null }, { ...decision().data, step: "unknown" },
    { ...decision().data, step: "ready" }, { ...decision().data, owner: false, step: "ready" }])("keeps an unresolved or stale actor closed", async data => {
    api.rpc.mockResolvedValue({data});
    render(gate());
    await screen.findByRole("button", { name: "Try again" });
    closed();
  });

  it("retries an unavailable read without loading the application first", async () => {
    api.owner = false;
    api.getUser.mockRejectedValueOnce(new Error("local offline fixture"));
    render(gate());
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByText("Verified content");
  });

  it("holds the same verified workspace during a temporary refresh failure until retry", async () => {
    api.devices = ["Primary"];
    api.level = "aal2";
    const view = render(gate());
    const workspace = await screen.findByText("Verified content");
    api.rpc.mockResolvedValueOnce({ error: {}, status: 503, data: null });
    api.rotation++;
    view.rerender(gate());
    expect(workspace).not.toBeVisible();
    await screen.findByText("Connection interrupted");
    expect(workspace).toBeInTheDocument();
    expect(workspace).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(workspace).toBeVisible());
    expect(screen.getByText("Verified content")).toBe(workspace);
  });

  it("drops an earlier workspace on a confirmed denial during rotation", async () => {
    api.owner = false;
    const view = render(gate());
    await screen.findByText("Verified content");
    api.rotation++;
    api.rpc.mockResolvedValueOnce({ error: {}, status: 403, data: null });
    view.rerender(gate());
    await screen.findByRole("button", { name: "Try again" });
    closed();
  });

  it("never mounts content on an initial temporary failure or ambiguous assurance", async () => {
    api.getUser.mockResolvedValueOnce({ data: {}, error: { status: 503 } });
    render(gate());
    const retry = await screen.findByRole("button", { name: "Try again" });
    closed();
    api.level = "unknown";
    fireEvent.click(retry);
    await screen.findByRole("button", { name: "Try again" });
    closed();
  });

  it("discards an earlier account's late response", async () => {
    let finish!: (value: unknown) => void;
    api.owner = false;
    const late = decision();
    api.rpc.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = render(gate());
    await waitFor(() => expect(api.rpc).toHaveBeenCalled());
    api.actor = "b";
    api.login = "second";
    api.owner = true;
    api.devices = ["Primary"];
    view.rerender(gate());
    await codeField();
    await act(async () => finish(late));
    closed();
  });

  it("never transfers reset eligibility to a new login", async () => {
    api.owner = false;
    const view = render(gate(true));
    await screen.findByText("Verified content");
    api.login = "second";
    view.rerender(gate(true));
    closed();
    expect(screen.getByText("Invalid reset link")).toBeInTheDocument();
  });
});

describe("verified devices", () => {
  it.each(["Agent", "Team Leader", "Admin"])("keeps recovery and login unchanged for %s", async role => {
    api.owner = false;
    api.role = role;
    const view = render(gate(true));
    await screen.findByText("Verified content");
    view.unmount();
    render(gate());
    await screen.findByText("Verified content");
    expect(screen.queryByLabelText("Verification code")).toBeNull();
    expect(api.getLevel).not.toHaveBeenCalled();
    expect(api.verify).not.toHaveBeenCalled();
  });

  it("does not allow agency accounts to manage or verify any authenticator", async () => {
    api.owner = false;
    api.devices = ["Phone", "Backup"];
    expect(await readVerification("a")).toEqual({ owner: false, step: "ready", devices: [] });
    await expect(beginAuthenticator("a", "Trial")).rejects.toThrow();
    await expect(removeAuthenticator("a", "Phone")).rejects.toThrow();
    await expect(verifyAuthenticator("a", "Phone", "1".repeat(6))).rejects.toThrow();
    await cancelEnrollment("a", "Trial");
    expect(api.enroll).not.toHaveBeenCalled();
    expect(api.remove).not.toHaveBeenCalled();
    expect(api.verify).not.toHaveBeenCalled();
  });

  it("keeps the owner blocked when the server rules out first setup", async () => {
    api.rpc.mockResolvedValue({ data: { ...decision().data, step: "blocked" } });
    render(gate());
    await screen.findByText("Verification needed");
    expect(screen.queryByLabelText("Device name")).toBeNull();
    await expect(beginAuthenticator("a", "Trial")).rejects.toThrow();
    expect(api.enroll).not.toHaveBeenCalled();
  });

  it.each(["aal1", "aal2"])("requires a fresh backup code on owner recovery from %s", async level => {
    api.level = level;
    api.devices = ["Phone","Backup"];
    render(gate(true));
    const code = await codeField();
    expect(screen.queryByRole("checkbox")).toBeNull();
    closed();
    fireEvent.change(screen.getByLabelText("Authenticator"), { target: { value: "Backup" } });
    fireEvent.change(code, { target: { value: "1".repeat(6) } });
    submit();
    await screen.findByText("Verified content");
    expect(api.verify).toHaveBeenCalledWith(expect.objectContaining({ factorId: "Backup" }));
    expect(api.getLevel.mock.calls.length).toBeGreaterThan(1);
  });

  it("holds the workspace until assurance is confirmed", async () => {
    api.devices = ["Phone"];
    api.verify.mockResolvedValue({data: {user:{id:"a"}}});
    render(gate());
    const field = await codeField();
    fireEvent.change(field, {target: {value: "short"}});
    submit();
    expect(api.verify).not.toHaveBeenCalled();
    fireEvent.change(field, {target: {value: "1".repeat(6)}});
    submit();
    await screen.findByText(/couldn’t verify that code/);
    expect(field).toHaveValue("");
    expect(screen.queryByRole("checkbox")).toBeNull();
    closed();
  });

  it("reuses a verified login, but requires a new challenge on a different login", async () => {
    api.devices = ["Primary"];
    api.level = "aal2";
    const view = render(gate());
    await screen.findByText("Verified content");
    view.rerender(gate());
    expect(api.rpc).toHaveBeenCalledOnce();
    api.level = "aal1";
    api.login = "second";
    view.rerender(gate());
    closed();
    await codeField();
    closed();
  });

  it("rechecks a refreshed login without remounting the workspace", async () => {
    api.devices = ["Primary"];
    api.level = "aal2";
    const view = render(gate());
    const workspace = await screen.findByText("Verified content");
    api.revision++;
    view.rerender(gate());
    expect(workspace).not.toBeVisible();
    await waitFor(() => expect(workspace).toBeVisible());
    expect(screen.getByText("Verified content")).toBe(workspace);
    expect(api.rpc).toHaveBeenCalledTimes(2);
  });

  it("checks the last owner device again at removal time", async () => {
    api.devices = ["Backup"];
    api.level = "aal2";
    await expect(removeAuthenticator("a", "Backup")).rejects.toThrow();
    expect(api.remove).not.toHaveBeenCalled();
  });
});

describe("optional browser trust UI", () => {
  function form(rememberBrowser: () => Promise<void>, purpose: "sign-in" | "recovery" | "settings" = "sign-in") {
    api.devices = ["Primary"];
    const success = vi.fn();
    render(<AuthenticatorChallenge actorId={api.actor} purpose={purpose} onCancel={() => {}}
      onVerified={success} devices={[{ id: "Primary", name: "Primary" }]} rememberBrowser={rememberBrowser} />);
    return success;
  }

  it.each(["recovery", "settings"] as const)("never offers trust during %s", purpose => {
    form(vi.fn(), purpose);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it.each([false, true])("respects the explicit checkbox choice (%s) only after code verification", async checked => {
    const remember = vi.fn().mockResolvedValue(undefined);
    const success = form(remember);
    const choice = screen.getByRole("checkbox", { name: "Trust this device for 30 days" });
    expect(choice).not.toBeChecked();
    if (checked) fireEvent.click(choice);
    fireEvent.change(await codeField(), { target: { value: "1".repeat(6) } });
    submit();
    await waitFor(() => expect(success).toHaveBeenCalledOnce());
    expect(remember).toHaveBeenCalledTimes(checked ? 1 : 0);
    if (checked) expect(remember.mock.invocationCallOrder[0]).toBeGreaterThan(api.verify.mock.invocationCallOrder[0]);
  });

  it("never remembers an unsuccessful attempt", async () => {
    api.verify.mockResolvedValue({ error: {}, data: null });
    const remember = vi.fn();
    const success = form(remember);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.change(await codeField(), { target: { value: "1".repeat(6) } });
    submit();
    await screen.findByText(/couldn’t verify that code/);
    expect(success).not.toHaveBeenCalled();
    expect(remember).not.toHaveBeenCalled();
  });

  it("does not transfer the checked choice across a change of login", async () => {
    api.verify.mockImplementation(async () => {
      api.login = "other";
      api.level = "aal2";
      return { data: { user: { id: api.actor } } };
    });
    const remember = vi.fn();
    const success = form(remember);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.change(await codeField(), { target: { value: "1".repeat(6) } });
    submit();
    await screen.findByText(/couldn’t verify that code/);
    expect(success).not.toHaveBeenCalled();
    expect(remember).not.toHaveBeenCalled();
  });

  it("keeps verified login usable and reports an unavailable save", async () => {
    const remember = vi.fn().mockRejectedValue(new Error("private diagnostic"));
    const success = form(remember);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.change(await codeField(), { target: { value: "1".repeat(6) } });
    submit();
    await waitFor(() => expect(success).toHaveBeenCalledOnce());
    expect(api.toast).toHaveBeenCalledWith({ title: "Signed in. This browser could not be remembered." });
  });
});
