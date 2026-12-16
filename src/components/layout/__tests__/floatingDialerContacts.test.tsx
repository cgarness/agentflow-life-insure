import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import FloatingDialer from "../FloatingDialer";

const org = "11111111-1111-4111-8111-111111111111";
const agent = "22222222-2222-4222-8222-222222222222";
const call = "33333333-3333-4333-8333-333333333333";
const next = "44444444-4444-4444-8444-444444444444";
const phone = "+12025550121";
const lead = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", type: "lead", first_name: "Taylor", last_name: "Example", phone };
const client = { ...lead, id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", type: "client", first_name: "Blair" };
const recruit = { ...lead, id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", type: "recruit", first_name: "Casey" };
const h = vi.hoisted(() => ({
  rpc: vi.fn(), dial: vi.fn(), hangUp: vi.fn(), init: vi.fn(), state: "idle", direction: "outbound",
  ready: true, actor: "", org: "", viewAs: false, claim: null as string | null,
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({
  user: { id: h.actor }, profile: { id: h.actor, role: "Agent" }, isImpersonating: h.viewAs,
}) }));
vi.mock("@/hooks/useOrganization", () => ({ useOrganization: () => ({ organizationId: h.org }) }));
vi.mock("@/hooks/useFloatingDialerDispositions", () => ({
  useFloatingDialerDispositions: () => ({ dispositions: [], pipelineStages: [], scopeKey: h.org + h.actor }),
}));
vi.mock("@/contexts/TwilioContext", () => ({ useTwilio: () => ({
  status: "ready", isReady: h.ready, callState: h.state, callDuration: 2, incomingCallerNumber: phone,
  incomingCallerName: "", lastCallDirection: h.direction, inboundClaimedCallRowId: h.claim,
  availableNumbers: [], selectedCallerNumber: "", makeCall: h.dial, hangUp: h.hangUp,
  initializeClient: h.init, incomingCallAlerts: { optIn: true },
}) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: h.rpc } }));
vi.mock("@/lib/incomingCallAlerts", () => ({ primeIncomingCallAudio: vi.fn() }));
vi.mock("@/components/contacts/ConvertLeadModal", () => ({ default: () => null }));
vi.mock("@/components/contacts/RecordPolicyModal", () => ({ default: () => null }));

function Path() { return <output data-testid="path">{useLocation().pathname}</output>; }
const app = () => <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
  <Path /><FloatingDialer />
</MemoryRouter>;
const open = () => act(() => { window.dispatchEvent(new CustomEvent("toggle-floating-dialer")); });
const action = () => screen.queryByRole("button", { name: /View Full Contact/ });
const success = (data: unknown) => ({ data, error: null });
beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(h, { actor: agent, org, state: "idle", direction: "outbound", viewAs: false, ready: true, claim: null });
  h.rpc.mockReset().mockResolvedValue(success(null));
});
afterEach(() => {
  expect(h.dial).not.toHaveBeenCalled();
  cleanup();
});

it.each([lead, client, recruit])("opens the exact $type from search without dialing, even before voice registration", async row => {
  h.ready = false;
  h.rpc.mockResolvedValue(success([lead, client, recruit]));
  render(app());
  open();
  fireEvent.change(screen.getByPlaceholderText("Name or phone number…"), { target: { value: "Example" } });
  const target = await screen.findByRole("button", { name: "View Full Contact for " + row.type + " " + row.first_name + " Example" });
  expect(target.closest("button button")).toBeNull();
  fireEvent.click(target);
  expect(screen.getByTestId("path")).toHaveTextContent("/" + row.type + "s/" + row.id);
  expect(h.rpc).toHaveBeenCalledTimes(1);
  expect(h.hangUp).not.toHaveBeenCalled();
});

it("keeps the selected card's View and Call actions separate", async () => {
  h.rpc.mockResolvedValue(success([lead]));
  render(app());
  open();
  fireEvent.change(screen.getByPlaceholderText("Name or phone number…"), { target: { value: "Taylor" } });
  fireEvent.click(await screen.findByRole("button", { name: /^Taylor Example.*lead/i }));
  expect(screen.getByPlaceholderText("Phone number")).toHaveValue(phone);
  expect(screen.getAllByRole("button", { name: /^Call$/i })[0]).toBeEnabled();
  fireEvent.click(action()!);
  expect(screen.getByTestId("path")).toHaveTextContent("/leads/" + lead.id);
});

it("opens a duplicate-choice row without starting its call", async () => {
  h.rpc.mockResolvedValue(success([lead, client]));
  render(app());
  open();
  fireEvent.change(screen.getByPlaceholderText("Phone number"), { target: { value: phone } });
  fireEvent.click(screen.getAllByRole("button", { name: /^call$/i }).at(-1)!);
  await screen.findByText("Choose a contact to call");
  fireEvent.click(screen.getByRole("button", { name: /View Full Contact for client/ }));
  expect(screen.getByTestId("path")).toHaveTextContent("/clients/" + client.id);
});

function ring() {
  Object.assign(h, { direction: "inbound", state: "incoming" });
  const view = render(app());
  return (state: string, claim: string | null) => {
    Object.assign(h, { state, claim });
    view.rerender(app());
  };
}

it("waits for confirmation, uses the exact row and keeps the live controls available", async () => {
  h.rpc.mockResolvedValue(success(lead));
  const change = ring();
  expect(action()).toBeNull();
  change("active", null);
  expect(h.rpc).not.toHaveBeenCalled();
  expect(action()).toBeNull();
  change("active", call);
  await screen.findByText("Taylor Example");
  change("active", call);
  expect(h.rpc.mock.calls).toEqual([["get_answered_call_contact", {
    p_call_row_id: call, p_organization_id: org, p_expected_agent: agent,
  }]]);
  fireEvent.click(action()!);
  expect(screen.getByTestId("path")).toHaveTextContent("/leads/" + lead.id);
  fireEvent.click(screen.getByRole("button", { name: "Expand dialer" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Hang Up" })).toBeVisible());
  expect(h.hangUp).not.toHaveBeenCalled();
  change("ended", null);
  expect(action()).toBeNull();
});

it("ignores a late answer after the call changes and clears the link immediately on identity changes", async () => {
  let release!: (result: unknown) => void;
  h.rpc.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }))
    .mockResolvedValueOnce(success(recruit));
  const change = ring();
  change("active", call);
  change("active", next);
  await screen.findByText("Casey Example");
  await act(async () => release(success(lead)));
  expect(screen.queryByText("Taylor Example")).toBeNull();
  expect(action()).toHaveAccessibleName(/recruit Casey/);
  h.viewAs = true;
  change("active", next);
  expect(action()).toBeNull();
  expect(h.rpc).toHaveBeenCalledTimes(2);
  h.viewAs = false;
  h.org = next;
  h.actor = call;
  change("active", next);
  await waitFor(() => expect(h.rpc).toHaveBeenCalledTimes(3));
  expect(action()).toBeNull();
  expect(screen.queryByText("Casey Example")).toBeNull();
});

it.each(["ambiguous", "invalid", "error", "offline"])("keeps controls with no link if the lookup is %s", async failure => {
  if (failure === "offline") h.rpc.mockRejectedValue(new Error("offline"));
  if (failure === "invalid") h.rpc.mockResolvedValue(success({ ...lead, id: "" }));
  if (failure === "error") h.rpc.mockResolvedValue({ data: lead, error: { message: "not available" } });
  const change = ring();
  await act(async () => change("active", call));
  expect(h.rpc).toHaveBeenCalledTimes(1);
  expect(action()).toBeNull();
  expect(screen.queryByText("Taylor Example")).toBeNull();
  await waitFor(() => expect(screen.getByRole("button", { name: "Hang Up" })).toBeVisible());
});
