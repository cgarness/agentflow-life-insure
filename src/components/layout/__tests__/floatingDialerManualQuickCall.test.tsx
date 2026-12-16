import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TwilioProvider, useTwilio } from "@/contexts/TwilioContext";
import { destroyTwilioDevice } from "@/lib/twilio-voice";
import { dispatchQuickCall, type QuickCallContactType } from "@/lib/quick-call";
import FloatingDialer from "../FloatingDialer";

const org = "11111111-1111-4111-8111-111111111111";
const agent = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const profile = { id: agent, role: "Agent", first_name: "Casey", last_name: "Tester", organization_id: org };
const to = "+12025550121", from = "+13125550142", fallback = "+12025550143";
const senderId = "88888888-8888-4888-8888-888888888888";
const sid = "CA" + "1".repeat(32);
const reply = (data: unknown) => ({ data, error: null });
const normalize = (phone: string) => phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");

const h = vi.hoisted(() => ({
  connect: vi.fn(), rpc: vi.fn(), error: vi.fn(), lookup: vi.fn(),
}));
type Row = Record<string, unknown>;
type Contact = { id: string; type: QuickCallContactType; first_name: string; last_name: string; phone: string };
const client: Contact = { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", type: "client", first_name: "Carmen", last_name: "Lake", phone: "(202) 555-0121" };
const lead: Contact = { ...client, id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", type: "lead", first_name: "Dana" };
const recruit: Contact = { ...client, id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", type: "recruit", first_name: "Emil" };
let visible: Contact[], hidden: Contact[], calls: Row[], logRows: Row[], dispositions: Row[];
let blocked: boolean, viewAs: boolean;
let authorizationError: string | null;
const session = { access_token: "isolated", user: { id: agent, app_metadata: { organization_id: org } } };

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({
  user: session.user, realProfile: profile, profile, isImpersonating: viewAs,
}) }));
vi.mock("@/hooks/useOrganization", () => ({ useOrganization: () => ({ organizationId: org }) }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: h.error, success: vi.fn(), warning: vi.fn(), message: vi.fn() }) }));

class Events {
  private listeners = new Map<string, Array<() => void>>();
  on(event: string, handler: () => void) {
    const listeners = this.listeners.get(event) ?? [];
    this.listeners.set(event, [...listeners, handler]);
  }
  emit(event: string) { this.listeners.get(event)?.forEach(fn => fn()); }
}

class OutboundCall extends Events {
  readonly direction = "OUTGOING";
  readonly parameters = { CallSid: sid };
  status = () => "open";
  getRemoteStream = () => null;
  getLocalStream = () => null;
  disconnect = () => this.emit("disconnect");
  mute = vi.fn();
}
let sdkCall: OutboundCall;
let incoming: (call: unknown) => void;
vi.mock("@twilio/voice-sdk", () => ({
  Call: { Codec: { Opus: "opus", PCMU: "pcmu" } },
  Device: class {
    static State = { Registered: "registered" };
    state = "unregistered";
    private events = new Map<string, () => void>();
    on(event: string, fn: () => void) {
      if (event === "incoming") incoming = fn;
      this.events.set(event, fn);
    }
    async register() {
      this.state = "registered";
      this.events.get("registered")?.();
    }
    async unregister() { this.state = "unregistered"; }
    destroy() {}
    connect = h.connect;
  },
}));

// The database double implements the small read/write surface the real provider and dialer use.
// Contact visibility of the RPC itself is exercised separately under database roles.
function tableQuery(table: string) {
  const filter: Record<string, unknown> = {};
  let inserted: Row | undefined, update: Row | undefined;
  function rows(): Row[] {
    if (table === "calls") {
      if (inserted) { calls.push(inserted); return [inserted]; }
      const matching = calls.filter(row => Object.entries(filter).every(([k, v]) => row[k] === v));
      if (update) matching.forEach(row => Object.assign(row, update));
      return matching;
    }
    if (table === "call_logs" && inserted) { logRows.push(inserted); return []; }
    if (table === "phone_numbers") return [
      { id: "77777777-7777-4777-8777-777777777777", phone_number: fallback, is_default: true },
      { id: senderId, phone_number: from },
    ].map(row => ({ ...row, organization_id: org, status: "active", assignment_type: "agency", area_code: row.phone_number.slice(2, 5) }));
    if (table === "phone_settings") return [{ organization_id: org, recording_enabled: false }];
    if (table === "dispositions") return [{ id: "handled", name: "Handled", organization_id: org, color: "#777777", sort_order: 1 }];
    return [];
  }
  const b = {
    select: () => b, in: () => b, not: () => b, gte: () => b, neq: () => b,
    order: () => b, limit: () => b, or: () => b, is: () => b,
    eq: (key: string, value: unknown) => { filter[key] = value; return b; },
    insert: (row: Row) => { inserted = row; return b; },
    update: (row: Row) => { update = row; return b; },
    maybeSingle: async () => reply(rows()[0] ?? null),
    then: (resolve: (r: ReturnType<typeof reply>) => unknown) => Promise.resolve(reply(rows())).then(resolve),
  };
  return b;
}
vi.mock("@/integrations/supabase/client", () => {
  const channel = { on: () => channel, subscribe: () => channel };
  return { supabase: {
    from: (table: string) => tableQuery(table), rpc: h.rpc,
    auth: { getSession: async () => reply({ session }) },
    channel: () => channel, removeChannel: vi.fn(),
    functions: { invoke: async () => reply({ token: "fake-token", identity: "fake-agent", expires_in: 3600 }) },
  } };
});

const contactsAt = (contacts: Contact[], phone: string) => contacts.filter(c => normalize(c.phone) === normalize(phone));
const rpcCalls = (name: string) => h.rpc.mock.calls.filter(([rpc]) => rpc === name).map(([, args]) => args);
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
    getUserMedia: async () => ({ getTracks: () => [{ kind: "audio", stop: vi.fn() }] }),
  } });
  visible = []; hidden = []; calls = []; logRows = []; dispositions = []; blocked = false; viewAs = false;
  authorizationError = null;
  sdkCall = new OutboundCall();
  h.connect.mockReset().mockResolvedValue(sdkCall);
  h.error.mockClear();
  h.lookup.mockReset().mockImplementation(async (phone: string) => reply(contactsAt(visible, phone)));
  h.rpc.mockReset().mockImplementation(async (name, args) => {
    switch (name) {
      case "quick_call_visible_phone_matches": return h.lookup(args.p_phone);
      case "contact_number_modes": return reply({ voice: "enforced", sms: "off" });
      case "preview_contact_numbers": {
        const sender = { id: senderId, number: from, readiness: "ready", provisional: false, state: "established" };
        return reply({ voice_mode: "enforced", sms_mode: "off", generation: 1, history: "reconciled", voice: sender, sms: sender });
      }
      case "authorize_contact_call":
        if (authorizationError) return { data: null, error: { message: authorizationError } };
        if (args.p_unsaved && contactsAt([...visible, ...hidden], args.p_phone).length)
          return { data: null, error: { message: "affinity_select_contact" } };
        return reply({ enabled: true, number: args.p_candidate });
      case "check_dialer_dnc": return reply({ blocked, match: null });
      case "save_disposition_with_booking": {
        const call = calls.find(row => row.id === args.p_input.p_call_id);
        if (!call) throw new Error("Disposition references an unknown synthetic call");
        const result = { call_id: call.id, contact_id: call.contact_id, contact_type: call.contact_type, lock_released: true, dnc_suppressed: false, replayed: false };
        dispositions.push({ ...result, disposition_id: args.p_input.p_disposition_id });
        return reply(result);
      }
      default: return reply(null);
    }
  });
});
afterEach(async () => { cleanup(); await destroyTwilioDevice(); });

function VoiceState() {
  const { status, callState } = useTwilio();
  return <output data-testid="voice-state">{status} {callState}</output>;
}
const app = () => <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><TwilioProvider><VoiceState /><FloatingDialer /></TwilioProvider></MemoryRouter>;
async function open() {
  const view = render(app());
  await waitFor(() => expect(screen.getByTestId("voice-state")).toHaveTextContent("ready idle"));
  act(() => { window.dispatchEvent(new Event("toggle-floating-dialer")); });
  return view;
}
function phoneInput() { return screen.getByPlaceholderText("Phone number"); }
function paste(input: HTMLElement, value: string) {
  // jsdom dispatches clipboard events but leaves the browser's default text insertion to the test.
  if (fireEvent.paste(input, { clipboardData: { getData: () => value } })) {
    fireEvent.input(input, { inputType: "insertFromPaste", data: value, target: { value } });
  }
}
function pressCall() { fireEvent.click(screen.getAllByRole("button", { name: /^call$/i }).at(-1)!); }
async function expectConnected(contact: Contact | null, destination = to) {
  await waitFor(() => expect(h.connect).toHaveBeenCalledTimes(1));
  expect(calls).toHaveLength(1);
  const number = contact ? from : fallback;
  const identity = { p_contact: contact?.id ?? null, p_type: contact?.type ?? null, p_unsaved: !contact };
  expect(rpcCalls("authorize_contact_call")).toEqual([expect.objectContaining({ ...identity, p_phone: destination, p_candidate: number })]);
  if (contact) expect(rpcCalls("preview_contact_numbers")).toContainEqual({ p_contact: contact.id, p_type: contact.type, p_campaign: null });
  expect(calls[0]).toMatchObject({
    contact_id: contact?.id ?? null, contact_type: contact?.type ?? null, contact_phone: destination,
    contact_name: contact ? contact.first_name + " " + contact.last_name : null,
    organization_id: org, caller_id_used: number, status: "ringing",
  });
  expect(h.connect).toHaveBeenCalledWith({ params: { CallRowId: calls[0].id, OrgId: org, CallerId: number, To: destination } });
}

it.each(["paste", "keypad"])("resolves the client on the first %s call and saves the outcome against that call", async mode => {
  visible.push(client);
  await open();
  if (mode === "paste") paste(phoneInput(), "+1 (202) 555-0121");
  else for (const digit of "2025550121") fireEvent.click(screen.getByRole("button", { name: digit }));
  pressCall();
  await expectConnected(client);
  expect(rpcCalls("quick_call_visible_phone_matches")).toContainEqual(expect.objectContaining({ p_organization_id: org }));
  act(() => sdkCall.emit("accept"));
  expect(screen.getByTestId("voice-state")).toHaveTextContent("active");
  expect(calls[0].twilio_call_sid).toBe(sid);
  act(() => sdkCall.emit("disconnect"));
  await waitFor(() => expect(calls[0].status).toBe("completed"));
  fireEvent.click(await screen.findByRole("button", { name: "Handled" }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Close" }));
  await waitFor(() => expect(dispositions).toEqual([expect.objectContaining({
    call_id: calls[0].id, contact_id: client.id, contact_type: "client", disposition_id: "handled",
  })]));
  expect(logRows).toHaveLength(1);
  expect(h.connect).toHaveBeenCalledTimes(1);
});

it.each([lead, recruit])("resolves a $type from the name-or-phone input", async contact => {
  visible.push(contact);
  await open();
  fireEvent.change(screen.getByPlaceholderText(/name or phone/i), { target: { value: "202.555.0121" } });
  pressCall();
  await expectConnected(contact);
});
it("waits for a household member and calls only the selected contact", async () => {
  visible.push(lead, client);
  await open();
  paste(phoneInput(), to);
  pressCall();
  const choice = await screen.findByRole("button", { name: /Carmen Lake.*client/i });
  expect(screen.getByRole("button", { name: /Dana Lake.*lead/i })).toBeVisible();
  expect(h.connect).not.toHaveBeenCalled();
  expect(rpcCalls("authorize_contact_call")).toHaveLength(0);
  fireEvent.click(choice);
  await expectConnected(client);
});
it("retains an explicit contact on a shared number", async () => {
  visible.push(lead, client);
  await open();
  act(() => { dispatchQuickCall({ contactId: client.id, type: client.type, name: "Carmen Lake", phone: client.phone }); });
  paste(phoneInput(), "+1 202-555-0121");
  pressCall();
  await expectConnected(client);
});
it("submits an unknown number for ordinary server authorization", async () => {
  await open();
  paste(phoneInput(), to);
  pressCall();
  await expectConnected(null);
});
it("submits an inaccessible number as unsaved and shows the server refusal privately", async () => {
  hidden.push(client);
  await open();
  paste(phoneInput(), to);
  pressCall();
  await waitFor(() => expect(h.error).toHaveBeenCalledWith(expect.stringMatching(/contact/i)));
  expect(h.error.mock.calls.flat().join(" ")).not.toMatch(/refresh|Carmen|client|Lake/i);
  expect(screen.queryByText(/Carmen/)).toBeNull();
  expect(rpcCalls("authorize_contact_call")).toEqual([expect.objectContaining({ p_unsaved: true, p_contact: null, p_type: null })]);
  expect(calls).toHaveLength(0);
  expect(h.connect).not.toHaveBeenCalled();
});
it("reports an affinity_dnc rejection from caller authorization before any further DNC check or call", async () => {
  visible.push(client);
  authorizationError = "affinity_dnc";
  await open();
  paste(phoneInput(), to);
  pressCall();
  await waitFor(() => expect(h.error).toHaveBeenCalledWith(
    "This number is on your agency’s Do Not Call list. The call was blocked.",
  ));
  expect(rpcCalls("authorize_contact_call")).toEqual([expect.objectContaining({ p_contact: client.id, p_type: "client" })]);
  expect(rpcCalls("check_dialer_dnc")).toHaveLength(0);
  expect(calls).toHaveLength(0);
  expect(h.connect).not.toHaveBeenCalled();
});
it("stops before insert or connect when DNC blocks a resolved contact", async () => {
  visible.push(client);
  blocked = true;
  await open();
  paste(phoneInput(), to);
  pressCall();
  await waitFor(() => expect(h.error).toHaveBeenCalledWith(expect.stringMatching(/DNC/i)));
  expect(rpcCalls("check_dialer_dnc")).toEqual([{ p_phone: to, p_campaign_lead_id: null }]);
  expect(calls).toHaveLength(0);
  expect(h.connect).not.toHaveBeenCalled();
});
it.each(["error", "incomplete"])("requires Retry on a lookup %s", async failure => {
  visible.push(client);
  h.lookup.mockResolvedValueOnce(failure === "error"
    ? { data: null, error: { message: "Synthetic lookup failure" } }
    : reply([{ id: client.id, type: "client" }]));
  await open();
  paste(phoneInput(), to);
  pressCall();
  const retry = await screen.findByRole("button", { name: /retry/i });
  expect(rpcCalls("authorize_contact_call")).toHaveLength(0);
  expect(h.connect).not.toHaveBeenCalled();
  fireEvent.click(retry);
  await waitFor(() => expect(h.lookup).toHaveBeenCalledTimes(2));
  await expectConnected(client);
});

function holdLookup(contact = client) {
  let resolve!: (result: ReturnType<typeof reply>) => void;
  const pending = new Promise<ReturnType<typeof reply>>(yes => { resolve = yes; });
  h.lookup.mockImplementationOnce(() => pending);
  return () => resolve(reply([contact]));
}
it("reserves the first click while exact matching is pending", async () => {
  visible.push(client);
  const release = holdLookup();
  await open();
  paste(phoneInput(), to);
  const callButton = screen.getByRole("button", { name: /^call$/i });
  act(() => { callButton.click(); callButton.click(); });
  await waitFor(() => expect(h.lookup).toHaveBeenCalledTimes(1));
  expect(h.connect).not.toHaveBeenCalled();
  await act(async () => release());
  await expectConnected(client);
});
it.each(["digits", "View As"])("discards an outstanding Call after changing %s", async change => {
  visible.push(client);
  const release = holdLookup();
  const view = await open();
  paste(phoneInput(), to);
  pressCall();
  await waitFor(() => expect(h.lookup).toHaveBeenCalledTimes(1));
  if (change === "digits") fireEvent.input(phoneInput(), { target: { value: "2025550122" } });
  else { viewAs = true; view.rerender(app()); }
  await act(async () => release());
  expect(screen.queryByText("Carmen Lake")).toBeNull();
  expect(rpcCalls("authorize_contact_call")).toHaveLength(0);
  expect(h.connect).not.toHaveBeenCalled();
});

it("joins a debounced lookup already in flight when Call is pressed", async () => {
  visible.push(client);
  const release = holdLookup();
  await open();
  paste(phoneInput(), to);
  await waitFor(() => expect(h.lookup).toHaveBeenCalledTimes(1));
  pressCall();
  expect(h.connect).not.toHaveBeenCalled();
  await act(async () => release());
  await expectConnected(client);
  expect(h.lookup).toHaveBeenCalledTimes(1);
});

it.each(["old", "new"])("calls only the new destination when the %s lookup responds first", async first => {
  const newDestination = "+12025550122";
  const other = { ...recruit, phone: newDestination };
  visible.push(client, other);
  const releaseOld = holdLookup();
  const releaseNew = holdLookup(other);
  await open();
  paste(phoneInput(), to);
  pressCall();
  await waitFor(() => expect(h.lookup).toHaveBeenCalledTimes(1));
  paste(phoneInput(), newDestination);
  pressCall();
  await waitFor(() => expect(h.lookup).toHaveBeenCalledTimes(2));
  if (first === "old") {
    await act(async () => releaseOld());
    // Stale completion cannot start the old call or release the newer attempt's lock.
    expect(screen.getByRole("button", { name: /^call$/i })).toBeDisabled();
    expect(h.connect).not.toHaveBeenCalled();
  }
  await act(async () => releaseNew());
  await expectConnected(other, newDestination);
  if (first === "new") {
    await act(async () => releaseOld());
    expect(h.connect).toHaveBeenCalledTimes(1);
    expect(rpcCalls("authorize_contact_call")).toHaveLength(1);
  }
});

it("shows the answering agent's contact only after the provider observes the exact claim", async () => {
  const rowId = "99999999-9999-4999-8999-999999999999";
  const leg = Object.assign(new Events(), {
    direction: "INCOMING", parameters: { CallSid: sid, From: to, To: from },
    customParameters: new Map([["af_call_row_id", rowId]]),
    accept: () => leg.emit("accept"), disconnect: () => leg.emit("disconnect"),
    status: () => "open", getRemoteStream: () => null, getLocalStream: () => null, mute: vi.fn(),
  });
  let confirmed = false;
  const prior = h.rpc.getMockImplementation()!;
  h.rpc.mockImplementation(async (name, args) => {
    if (name === "get_inbound_call_identity") return reply({
      calls_row_id: rowId, agent_id: confirmed ? agent : null, status: confirmed ? "connected" : "ringing",
      contact_id: null, contact_type: null, contact_name: null, contact_phone: to, caller_id_used: from,
    });
    if (name === "get_answered_call_contact") return reply(lead);
    return prior(name, args);
  });
  await open();
  act(() => incoming(leg));
  fireEvent.click(await screen.findByRole("button", { name: "Answer" }));
  await waitFor(() => expect(screen.getByTestId("voice-state")).toHaveTextContent("active"));
  expect(rpcCalls("get_answered_call_contact")).toHaveLength(0);
  confirmed = true;
  await screen.findByRole("button", { name: /View Full Contact for lead Dana Lake/ }, { timeout: 2500 });
  expect(rpcCalls("get_answered_call_contact")).toEqual([{
    p_call_row_id: rowId, p_organization_id: org, p_expected_agent: agent,
  }]);
  expect(rpcCalls("quick_call_visible_phone_matches")).toHaveLength(0);
  expect(h.connect).not.toHaveBeenCalled();
  act(() => leg.emit("disconnect"));
  await waitFor(() => expect(screen.queryByRole("button", { name: /View Full Contact/ })).toBeNull());
  // Let the provider finish its deferred reset before the test environment closes.
  await waitFor(() => expect(screen.getByTestId("voice-state")).toHaveTextContent("ready idle"));
  expect(calls).toHaveLength(0);
});
