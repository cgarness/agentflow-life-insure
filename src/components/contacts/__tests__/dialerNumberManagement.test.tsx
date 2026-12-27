import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContactNumberControl, type DialerNumberManagement } from "../ContactNumberControl";
import { useContactNumberAffinity } from "@/hooks/useContactNumberAffinity";
import type { ContactNumberOption } from "@/lib/number-affinity";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), quickCall: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "actor" }, profile: { id: "actor", organization_id: "org" } }) }));
vi.mock("@/lib/quick-call", () => ({ dispatchQuickCall: mocks.quickCall }));

const option: ContactNumberOption = {
  id: "12345678-1111-4123-8123-123456789012", number: "+12025550119",
  provisional: false, readiness: "ready", voice_readiness: "ready",
};
const preview = {
  sms_access: true, voice_mode: "enforced", sms_mode: "enforced", generation: 4, history: "reconciled",
  voice: { ...option, state: "unassigned" }, sms: { ...option, state: "unassigned" },
  reply: { ...option, id: "aaaaaaaa-1111-4222-8333-cccccccccccc", number: "+12025550110" },
};

function RecordDetails({ management }: { management: DialerNumberManagement }) {
  const model = useContactNumberAffinity("lead", "lead", "campaign");
  return <>
    <ContactNumberControl variant="details" model={model} dialerManagement={management} />
    <output aria-label="One-text sender">{model.override?.number}</output>
  </>;
}

function mount(management: DialerNumberManagement, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const tree = (props: DialerNumberManagement) => <QueryClientProvider client={client}><RecordDetails management={props} /></QueryClientProvider>;
  const view = render(tree(management));
  return (next: DialerNumberManagement) => view.rerender(tree(next));
}

async function openAction(action: string) {
  fireEvent.click(await screen.findByRole("button", { name: "Manage" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Action" }), { target: { value: action } });
  if (action !== "reset") {
    await screen.findByRole("option", { name: /2025550119/ });
    fireEvent.change(screen.getByRole("combobox", { name: "Number" }), { target: { value: option.id } });
  }
}

function mutations() {
  return mocks.rpc.mock.calls.filter(([name]) => name === "change_contact_number");
}

beforeEach(() => {
  mocks.rpc.mockReset().mockImplementation(async (name: string) => {
    if (name === "contact_number_options") return { data: [option], error: null };
    if (name === "preview_contact_numbers" || name === "change_contact_number") return { data: preview, error: null };
    throw new Error("Unexpected RPC: " + name);
  });
  mocks.quickCall.mockClear();
});
afterEach(cleanup);

describe("Power Dialer assigned number management", () => {
  it.each(["voice", "sms", "both", "reset"])("writes the selected %s action with a reason and verified generation", async action => {
    mount({ visitKey: "visit", canAssign: true });
    await openAction(action);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Requested by lead" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "Confirm choice" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Confirm choice" }));
    await waitFor(() => expect(mutations()).toEqual([["change_contact_number", {
      p_contact: "lead", p_type: "lead", p_channel: action === "reset" ? "both" : action,
      p_number: action === "reset" ? null : option.id, p_generation: 4, p_reason: "Requested by lead",
    }]]));
  });

  it("offers text-once and reply-once to a non-editor without assigning or dialing", async () => {
    mount({ visitKey: "visit", canAssign: false });
    expect(await screen.findByText("Not assigned")).toBeInTheDocument();
    await openAction("one_text");
    expect(screen.queryByRole("option", { name: "Change texts" })).toBeNull();
    expect(screen.queryByRole("option", { name: "Reset both for review" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Confirm choice" }));
    await waitFor(() => expect(screen.getByLabelText("One-text sender")).toHaveTextContent(option.number!));
    fireEvent.click(screen.getByRole("button", { name: "Reply once" }));
    expect(screen.getByLabelText("One-text sender")).toHaveTextContent(preview.reply.number);
    expect(screen.getByText("Not assigned")).toBeInTheDocument();
    expect(mutations()).toEqual([]);
    expect(mocks.quickCall).not.toHaveBeenCalled();
  });

  it("delegates to the campaign call guard and keeps its rejection visible", async () => {
    const call = vi.fn().mockRejectedValue(new Error("Outside this campaign’s number group"));
    mount({ visitKey: "visit", canAssign: false, onOneCall: call, oneCallEligibility: () => null });
    await openAction("one_call");
    fireEvent.click(screen.getByRole("button", { name: "Call once" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Outside this campaign’s number group");
    expect(call).toHaveBeenCalledExactlyOnceWith(option);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(mutations()).toEqual([]);
    expect(mocks.quickCall).not.toHaveBeenCalled();
  });

  it("marks outside-group numbers ineligible before a call while retaining their text choices", async () => {
    const call = vi.fn();
    mount({ visitKey: "visit", canAssign: true, onOneCall: call, oneCallEligibility: () => "Outside this campaign’s number group" });
    await openAction("one_call");
    expect(screen.getByRole("option", { name: /2025550119.*Outside this campaign’s number group/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Call once" })).toBeDisabled();
    fireEvent.change(screen.getByRole("combobox", { name: "Action" }), { target: { value: "one_text" } });
    expect(screen.getByRole("option", { name: /2025550119.*Ready/ })).toBeEnabled();
    expect(call).not.toHaveBeenCalled();
  });

  it("clears canceled changes and closes stale drafts once the assignment generation changes", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mount({ visitKey: "visit", canAssign: true }, client);
    await openAction("voice");
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "First draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Manage" }));
    expect(screen.getByRole("combobox", { name: "Action" })).toHaveValue("one_text");
    expect(screen.getByRole("combobox", { name: "Number" })).toHaveValue("");
    fireEvent.change(screen.getByRole("combobox", { name: "Action" }), { target: { value: "reset" } });
    expect(screen.getByLabelText("Reason")).toHaveValue("");
    act(() => { client.setQueriesData({ queryKey: ["contact-numbers"] }, { ...preview, generation: 5 }); });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mutations()).toEqual([]);
  });

  it("shows verified unassigned numbers read-only in dual-off agencies and withholds that label for ambiguous records", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const dualOff = { ...preview, voice_mode: "off", sms_mode: "off" };
    mocks.rpc.mockImplementation(async () => ({ data: dualOff, error: null }));
    mount({ visitKey: "visit", canAssign: true }, client);
    expect(await screen.findByText("Not assigned")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Manage" })).toBeNull();
    act(() => { client.setQueriesData({ queryKey: ["contact-numbers"] }, { ...dualOff, history: "needs_review" }); });
    await waitFor(() => expect(screen.queryByText("Not assigned")).toBeNull());
    expect(screen.queryByRole("button", { name: "Manage" })).toBeNull();
  });

  it("blocks an unavailable campaign call and discards an open choice on a visit change", async () => {
    const rerender = mount({ visitKey: "visit-1", canAssign: true });
    await openAction("one_call");
    expect(screen.getByRole("button", { name: "Call once" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("unavailable for this campaign lead");
    rerender({ visitKey: "visit-2", canAssign: true, onOneCall: vi.fn() });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Manage" }));
    expect(screen.getByRole("combobox", { name: "Number" })).toHaveValue("");
    expect(mutations()).toEqual([]);
    expect(mocks.quickCall).not.toHaveBeenCalled();
  });
});

it("keeps verified voice controls but removes SMS details and SMS actions on a denied preview", async () => {
  mocks.rpc.mockImplementation(async (name: string) => name === "contact_number_options"
    ? { data: [option], error: null } : { data: { ...preview, sms_access: false }, error: null });
  mount({ visitKey: "denied", canAssign: true, onOneCall: vi.fn(), oneCallEligibility: () => null });
  const manage = await screen.findByRole("button", { name: "Manage" });
  expect(screen.queryByRole("button", { name: "Reply once" })).toBeNull();
  fireEvent.click(manage);
  expect(await screen.findByRole("option", { name: "Use once for a call" })).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Change calls" })).toBeInTheDocument();
  expect(screen.queryAllByRole("option", { name: /text|both/i })).toHaveLength(0);
  expect(mutations()).toHaveLength(0);
});
