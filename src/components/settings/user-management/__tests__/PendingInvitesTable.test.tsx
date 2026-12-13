import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PendingInvitesTable from "../PendingInvitesTable";

const m = vi.hoisted(() => ({ list: vi.fn(), copy: vi.fn(), resend: vi.fn(), revoke: vi.fn(), toast: vi.fn(), write: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: m.toast }) }));
vi.mock("@/lib/supabase-users", () => ({ invitationManagement: m, invitationRequestId: async () => "request",
  clearInvitationRequest: () => {}, invitationDeliveryMessage: (s: string) => s }));
const row = { id: "fixture", first_name: "Taylor", last_name: "West", email: "t@example.invalid", role: "Agent",
  status: "Pending", can_copy: true, can_resend: true, can_revoke: true, send_version: 2, last_delivery: null };
const show = () => render(<PendingInvitesTable active scope="home" revision={4} />);
beforeEach(() => {
  vi.resetAllMocks(); m.list.mockResolvedValue([row]);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: m.write } });
});
afterEach(cleanup);
it("lists without requesting a link and copies only after an explicit click", async () => {
  m.copy.mockResolvedValue({ link: "https://site.invalid/invite" }); show();
  const button = await screen.findByRole("button", { name: "Copy link" });
  expect(m.copy).not.toHaveBeenCalled(); fireEvent.click(button);
  await waitFor(() => expect(m.write).toHaveBeenCalledWith("https://site.invalid/invite"));
  expect(m.copy).toHaveBeenCalledWith("home",4,"fixture"); expect(m.resend).not.toHaveBeenCalled();
});
it("resends with the displayed version and original operation", async () => {
  m.resend.mockResolvedValue({ delivery: "accepted" }); show();
  fireEvent.click(await screen.findByRole("button", { name: "Resend" }));
  await waitFor(() => expect(m.resend).toHaveBeenCalledWith("home",4,"fixture","request",2));
});
it("shows a closed result when no row changed", async () => {
  m.revoke.mockResolvedValue({ revoked: false }); show();
  fireEvent.click(await screen.findByRole("button", { name: "Revoke" })); fireEvent.click(screen.getByText("Confirm revoke"));
  await waitFor(() => expect(m.toast).toHaveBeenCalledWith({ title: "Invitation already closed" }));
});
it("shows only the allowed actions for an expired invitation", async () => {
  m.list.mockResolvedValue([{ ...row, status: "Expired", can_copy: false, can_resend: false }]); show();
  await screen.findByText("Expired"); expect(screen.queryByText("Copy link")).toBeNull(); expect(screen.queryByText("Resend")).toBeNull();
  expect(screen.getByText("Revoke")).toBeInTheDocument();
});
it("discards a late copy after its authority scope unmounts", async () => {
  let resolve!: (v: unknown) => void; m.copy.mockImplementation(() => new Promise(r => { resolve = r; })); const view = show();
  fireEvent.click(await screen.findByText("Copy link")); view.unmount();
  await act(async () => resolve({ link: "https://site.invalid/old-scope" }));
  expect(m.write).not.toHaveBeenCalled(); expect(m.toast).not.toHaveBeenCalled();
});
it("clears the old list when a fresh read is denied", async () => {
  show(); await screen.findByText(row.email); m.list.mockRejectedValue(new Error());
  fireEvent.click(screen.getByText("Refresh")); await screen.findByRole("alert");
  expect(screen.queryByText(row.email)).toBeNull();
});
