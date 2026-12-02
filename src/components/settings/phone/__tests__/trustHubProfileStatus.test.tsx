import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TrustHubRegistrationPanel } from "../TrustHubRegistrationPanel";
import type { TrustNumberRow } from "../trustHubTypes";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
const refresh = vi.fn().mockResolvedValue(undefined);
const show = (sid: string, numbers: TrustNumberRow[] = [], manage = true) => (
  <TrustHubRegistrationPanel trustHubProfileSid={sid} numbers={numbers} canManageTrustHub={manage} onRefresh={refresh} />
);
const response = (sid: string, status = "twilio-approved") => ({ data: { profile_sid: sid, status }, error: null });
const number = { id: "1", phone_number: "+13035550142", friendly_name: "Denver, CO", twilio_sid: "PN_one", status: "active" };

beforeEach(() => { invoke.mockReset(); refresh.mockClear(); });
afterEach(cleanup);

describe("Caller identity status", () => {
  it("starts with an unverified read, reports the profile separately and keeps an empty inventory explicit", async () => {
    let finish!: (v: unknown) => void;
    invoke.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(show("profile-1"));
    expect(screen.getByText("Checking registration…")).toBeInTheDocument();
    expect(screen.queryByText(/not registered|needs profile approval/i)).not.toBeInTheDocument();
    await act(async () => finish(response("profile-1")));
    expect(screen.getByText("Approved")).toBeInTheDocument();
    expect(screen.getByText("No active numbers")).toBeInTheDocument();
    expect(screen.queryByText(/^(Linked|Active)$/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Link numbers" })).not.toBeInTheDocument();
  });

  it("ignores a stale result for a previous profile and rejects a mismatched provider result", async () => {
    let finish!: (v: unknown) => void;
    invoke.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    invoke.mockResolvedValueOnce(response("old"));
    const view = render(show("old"));
    view.rerender(show("new", [number]));
    await screen.findByText("Status unavailable");
    await act(async () => finish(response("old")));
    expect(screen.queryByText("Approved")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Link numbers" })).not.toBeInTheDocument();
    invoke.mockResolvedValueOnce(response("new"));
    fireEvent.click(screen.getByRole("button", { name: "Retry status check" }));
    await screen.findByText("Approved");
    expect(screen.getByRole("button", { name: "Link numbers" })).toBeEnabled();
  });

  it("only offers a link action for eligible admin-owned operations and leaves program status unconfirmed", async () => {
    invoke.mockResolvedValue(response("profile-1"));
    const view = render(show("profile-1", [number], false));
    await screen.findByText("Approved");
    expect(screen.getByText("0 of 1 active numbers linked")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Link numbers" })).toBeNull();
    expect(screen.queryByText("Active")).toBeNull();
    view.rerender(show("profile-1", [number]));
    invoke.mockResolvedValueOnce({ data: { results: [{ ok: true }] }, error: null });
    fireEvent.click(screen.getByRole("button", { name: "Link numbers" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(invoke).toHaveBeenLastCalledWith("twilio-trust-hub", {
      body: { action: "assign-numbers", twilio_sids: ["PN_one"] },
    });
  });
});
