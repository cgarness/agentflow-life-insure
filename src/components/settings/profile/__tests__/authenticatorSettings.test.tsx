import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthenticatorCard } from "../AuthenticatorCard";
import { ProfilePasswordCard } from "../ProfilePasswordCard";

const s = vi.hoisted(() => ({
  context: { user: { id: "one", email: "person@example.invalid" }, realProfile: { id: "one", is_super_admin: true }, isImpersonating: false },
  read: vi.fn(), verify: vi.fn(), remove: vi.fn(), create: vi.fn(), login: vi.fn(), close: vi.fn(), update: vi.fn(), toast: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => s.context }));
vi.mock("@/lib/accountVerification", () => ({ readVerification: s.read, removeAuthenticator: s.remove, verifyAuthenticator: s.verify }));
vi.mock("@/components/auth/AuthenticatorSetup", () => ({
  AuthenticatorSetup: ({ onVerified, onCancel, actorId }) => <>
    <button onClick={onVerified}>Complete setup for {actorId}</button>
    <button onClick={onCancel}>Cancel setup</button>
  </>,
}));
vi.mock("@/hooks/use-toast", () => ({ toast: s.toast }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { updateUser: s.update } } }));
vi.mock("@supabase/supabase-js", () => ({ createClient: s.create }));

const phone = { id: "first", name: "Phone" };
const backup = { id: "second", name: "Backup" };
const ready = { step: "ready", owner: false, devices: [] };
const owner = { ...ready, owner: true, devices: [phone] };
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const findButton = (name: string) => screen.findByRole("button", { name });

beforeEach(() => {
  vi.resetAllMocks();
  s.context.isImpersonating = false;
  s.context.realProfile = { id: "one", is_super_admin: false };
  s.read.mockResolvedValue(ready);
  s.remove.mockResolvedValue(undefined);
  vi.stubGlobal("crypto", { randomUUID: () => "test-unique" });
  s.create.mockReturnValue({ auth: { signInWithPassword: s.login, signOut: s.close } });
  const user = s.context.user;
  s.login.mockResolvedValue({ data: { user, session: { user } }, error: null });
  s.close.mockResolvedValue({ error: null });
  s.update.mockResolvedValue({ data: { user }, error: null });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function verify() {
  const input = await screen.findByLabelText("Verification code");
  expect(screen.queryByRole("checkbox")).toBeNull();
  fireEvent.change(input, { target: { value: "1".repeat(6) } });
  await act(async () => { click("Verify code"); });
}

describe("authenticator settings", () => {
  beforeEach(() => {
    s.context.realProfile.is_super_admin = true;
    s.read.mockResolvedValue(owner);
  });

  it("does not render or load an ordinary user's authenticators", () => {
    s.context.realProfile.is_super_admin = false;
    const { container } = render(<AuthenticatorCard />);
    expect(container).toBeEmptyDOMElement();
    expect(s.read).not.toHaveBeenCalled();
  });

  it("never offers enrollment after the server returns a non-owner decision", async () => {
    s.read.mockResolvedValue(ready);
    render(<AuthenticatorCard />);
    await screen.findByText(/Sign in again/);
    expect(screen.queryByRole("button", { name: "Add authenticator" })).toBeNull();
  });

  it("requires a fresh code for each backup setup and reloads after verification", async () => {
    render(<AuthenticatorCard />);
    fireEvent.click(await findButton("Add authenticator"));
    expect(screen.queryByRole("button", { name: "Complete setup for one" })).toBeNull();
    await verify();
    fireEvent.click(await findButton("Cancel setup"));
    expect(button("Add authenticator")).toHaveFocus();
    click("Add authenticator");
    await verify();
    s.read.mockResolvedValue({ ...owner, devices: [phone, backup] });
    fireEvent.click(await findButton("Complete setup for one"));
    expect(await findButton("Remove Phone")).toBeEnabled();
    expect(button("Remove Backup")).toBeEnabled();
    expect(screen.getByText("On")).toBeVisible();
    expect(s.read).toHaveBeenCalledTimes(2);
    expect(s.verify).toHaveBeenCalledTimes(2);
  });

  it("retains the only verified owner device and offers a separate backup", async () => {
    s.read.mockResolvedValue({ ...ready, owner: true, devices: [phone] });
    render(<AuthenticatorCard />);
    expect(await findButton("Remove Phone")).toBeDisabled();
    expect(button("Add authenticator")).toBeEnabled();
    expect(screen.getByText(/Verify another device/)).toBeVisible();
  });

  it("warns before leaving only one authenticator and honors cancellation", async () => {
    s.read.mockResolvedValue({ ...owner, devices: [phone, backup] });
    render(<AuthenticatorCard />);
    fireEvent.click(await findButton("Remove Backup"));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveAccessibleDescription(/only one authenticator left/);
    expect(dialog).toHaveAccessibleDescription(/could lock you out/);
    expect(button("Confirm removal")).toBeEnabled();
    click("Cancel");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(s.verify).not.toHaveBeenCalled();
    expect(s.remove).not.toHaveBeenCalled();
    expect(button("Remove Phone")).toBeEnabled();
    expect(button("Remove Backup")).toBeEnabled();
  });

  it("omits the one-device warning when a replacement and backup will remain", async () => {
    const replacement = { id: "third", name: "Replacement" };
    s.read.mockResolvedValue({ ...owner, devices: [phone, backup, replacement] });
    render(<AuthenticatorCard />);
    fireEvent.click(await findButton("Remove Phone"));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).not.toHaveAccessibleDescription(/only one authenticator left/);
    expect(dialog).toHaveAccessibleDescription(/Verify another authenticator/);
    click("Confirm removal");
    expect(await screen.findByLabelText("Authenticator")).toBeVisible();
    expect(screen.queryByRole("option", { name: "Phone" })).toBeNull();
    expect(screen.getByRole("option", { name: "Backup" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Replacement" })).toBeInTheDocument();
    expect(s.remove).not.toHaveBeenCalled();
  });

  it("requires confirmation and a fresh code from a remaining device to retire the selected one", async () => {
    s.read.mockResolvedValue({ ...ready, owner: true, devices: [phone, backup] });
    render(<AuthenticatorCard />);
    fireEvent.click(await findButton("Remove Phone"));
    click("Cancel");
    expect(s.remove).not.toHaveBeenCalled();
    click("Remove Phone");
    s.read.mockResolvedValue({ ...ready, owner: true, devices: [backup] });
    click("Confirm removal");
    expect(s.remove).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Authenticator")).toBeNull();
    await verify();
    await waitFor(() => expect(button("Remove Backup")).toBeDisabled());
    expect(s.verify).toHaveBeenCalledWith("one", "second", expect.any(String), false);
    expect(s.remove).toHaveBeenCalledWith("one", "first");
    expect(screen.queryByText("Phone")).toBeNull();
  });

  it("offers reload after an unconfirmed removal", async () => {
    s.read.mockResolvedValue({ ...owner, devices: [phone, backup] });
    s.remove.mockRejectedValue(new Error("private error details"));
    render(<AuthenticatorCard />);
    fireEvent.click(await findButton("Remove Phone"));
    expect(screen.getByText(/Verify another authenticator/)).toBeVisible();
    click("Confirm removal");
    await verify();
    expect(await screen.findByText(/Could not confirm the removal/)).toHaveAttribute("role", "alert");
    expect(screen.queryByText(/private error/)).toBeNull();
    click("Reload devices");
    expect(await findButton("Remove Phone")).toBeVisible();
  });

  it("keeps devices unchanged when the fresh code is refused", async () => {
    s.read.mockResolvedValue({ ...owner, devices: [phone, backup] });
    s.verify.mockRejectedValue(new Error("sensitive details"));
    render(<AuthenticatorCard />);
    fireEvent.click(await findButton("Remove Phone"));
    click("Confirm removal");
    await verify();
    await screen.findByText(/couldn’t verify that code/);
    click("Cancel");
    expect(s.remove).not.toHaveBeenCalled();
    expect(button("Remove Phone")).toBeEnabled();
    expect(button("Remove Backup")).toBeEnabled();
  });

  it("waits for verification and offers retry on a failed read", async () => {
    s.read.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ...ready, step: "challenge" });
    render(<AuthenticatorCard />);
    fireEvent.click(await findButton("Reload devices"));
    await screen.findByText(/Sign in again/);
    expect(screen.queryByRole("button", { name: "Add authenticator" })).toBeNull();
  });

  it.each(["View As", "changed profile"])("hides both cards in %s", mode => {
    if (mode === "View As") s.context.isImpersonating = true;
    else s.context.realProfile.id = "different";
    const { container } = render(<><AuthenticatorCard /><ProfilePasswordCard /></>);
    expect(container).toBeEmptyDOMElement();
    expect(s.read).not.toHaveBeenCalled();
  });
});

function submit() {
  const form = render(<ProfilePasswordCard />);
  click("Change Password");
  for (const [label, value] of [
    ["Current Password", "TestOnly!8"], ["New Password", "Changed!9"], ["Confirm New Password", "Changed!9"],
  ]) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  click("Update Password");
  return form;
}

describe("verified password changes", () => {
  it("requires an additional fresh code before an owner password change", async () => {
    s.context.realProfile.is_super_admin = true;
    s.read.mockResolvedValue(owner);
    submit();
    await screen.findByLabelText("Verification code");
    expect(s.update).not.toHaveBeenCalled();
    await verify();
    await waitFor(() => expect(s.update).toHaveBeenCalledOnce());
    expect(s.verify).toHaveBeenCalledWith("one", "first", expect.any(String), false);
    expect(s.read).toHaveBeenCalledTimes(2);
    expect(s.login).toHaveBeenCalledOnce();
  });

  it("does not update an owner password when fresh verification fails or is cancelled", async () => {
    s.context.realProfile.is_super_admin = true;
    s.read.mockResolvedValue(owner);
    s.verify.mockRejectedValue(new Error("sensitive details"));
    submit();
    await verify();
    await screen.findByText(/couldn’t verify that code/);
    click("Cancel");
    expect(s.update).not.toHaveBeenCalled();
    expect(button("Update Password")).toBeVisible();
  });

  it("discards a password change if the owner changes during verification", async () => {
    s.context.realProfile.is_super_admin = true;
    s.read.mockResolvedValueOnce(owner).mockResolvedValueOnce(ready);
    submit();
    await verify();
    await waitFor(() => expect(s.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" })));
    expect(s.update).not.toHaveBeenCalled();
  });

  it("verifies the password in memory, closes only that client and updates the verified account", async () => {
    submit();
    await waitFor(() => expect(s.update).toHaveBeenCalledTimes(1));
    expect(s.create.mock.calls[0][2].auth).toEqual({
      storageKey: "profile-reauth-test-unique", persistSession: false, detectSessionInUrl: false, autoRefreshToken: false,
    });
    expect(s.verify).not.toHaveBeenCalled();
    expect(s.close).toHaveBeenCalledWith({ scope: "local" });
    expect(s.close.mock.invocationCallOrder[0]).toBeLessThan(s.read.mock.invocationCallOrder[0]);
    expect(s.read).toHaveBeenCalledWith("one");
    expect(s.update).toHaveBeenCalledWith({ current_password: "TestOnly!8", password: "Changed!9" });
    expect(screen.getByLabelText("Current Password")).toHaveValue("");
  });

  it.each(["wrong account", "wrong password", "cleanup failed", "verification needed"])("stops for %s", async reason => {
    if (reason === "wrong account") s.login.mockResolvedValue({ data: { user: { id: "two" } } });
    if (reason === "wrong password") s.login.mockRejectedValue(new Error("sensitive detail"));
    if (reason === "cleanup failed") s.close.mockResolvedValue({ error: new Error("sensitive detail") });
    if (reason === "verification needed") s.read.mockResolvedValue({ ...ready, step: "challenge" });
    submit();
    await waitFor(() => expect(s.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" })));
    expect(s.close).toHaveBeenCalledTimes(1);
    expect(s.update).not.toHaveBeenCalled();
    expect(JSON.stringify(s.toast.mock.calls)).not.toMatch(/sensitive detail|TestOnly|Changed!9/);
  });

  it("discards a pending recheck when the profile is no longer open", async () => {
    let finish: (v: typeof ready) => void;
    s.read.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const form = submit();
    await waitFor(() => expect(s.read).toHaveBeenCalled());
    for (const label of ["Current Password", "New Password", "Confirm New Password"]) {
      expect(screen.getByLabelText(label)).toBeDisabled();
    }
    form.unmount();
    await act(async () => finish(ready));
    expect(s.update).not.toHaveBeenCalled();
  });
});
