/**
 * Corrective pass, defect 2 — the PROVIDER's lifecycle wiring, exercised by mounting `TwilioProvider`
 * against a fake SDK wrapper (no source-string assertions): cold start registers ONE Device and the
 * status follows the SDK's `registered`; an organization change tears the Device down and the UI says
 * "connecting" until the NEW Device registers; a same-identity recovery after `unregistered` is
 * deferred while a call is ringing and resumes when the call ends; sign-out tears the Device down.
 */
import React from "react";
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG1 = "11111111-1111-4111-8111-111111111111";
const ORG2 = "22222222-2222-4222-8222-222222222222";
const ROW = "33333333-3333-4333-8333-333333333333";

type Handlers = {
  onRegistered?: (d: unknown) => void;
  onUnregistered?: (d: unknown) => void;
  onError?: (e: Error, d: unknown) => void;
  onDeviceChange?: (d: unknown, lost: unknown[]) => void;
};

const ring = vi.hoisted(() => ({ calls: [] as unknown[] }));
const toastErrors = vi.hoisted(() => [] as string[]);
const routingFixture = vi.hoisted(() => ({
  numbers: [] as Array<Record<string, unknown>>,
  groupMembers: [] as string[],
  pendingMembers: null as Promise<string[]> | null,
  localPresenceEnabled: true,
  states: new Map<string, string>(),
}));
const outbound = vi.hoisted(() => ({
  current:true, caller:"+15550001111", failures: [] as unknown[],
  expectedCaller: undefined as string | undefined,
  authorization: { enabled: false } as { enabled: boolean; number?: string }, authorizations: [] as unknown[],
  insertMode: "ok" as "ok" | "ambiguous" | "failed", afterInsert: null as null | (() => void),
  recoveredIds: [] as unknown[],
  events: [] as string[], inserts: [] as unknown[], result: { data: { blocked: false, match: null }, error: null } as { data: unknown; error: unknown },
  pending: null as null | Promise<{ data: unknown; error: unknown }>,
}));
type FakeStream = { getTracks: () => Array<{ stop: () => void }>; track: { stop: ReturnType<typeof vi.fn>; kind: string } };
const mic = vi.hoisted(() => ({ pending: [] as Array<() => void>, gate: false, streams: [] as FakeStream[] }));
const voice = vi.hoisted(() => ({
  inits: [] as Array<{ opts: Handlers; device: { id: number; destroy: () => void }; resolve: (d: unknown) => void; reject: (e: Error) => void }>,
  destroys: 0,
  incoming: null as null | ((call: unknown) => void),
  /** the Device the fake wrapper currently reports (set once a test registers one) */
  registered: null as unknown,
  dialFactory: (() => { throw new Error("no dial factory"); }) as () => unknown,
}));

const authState = vi.hoisted(() => ({
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as string | null,
  real: null as Record<string, unknown> | null,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: authState.userId ? { id: authState.userId } : null,
    profile: authState.real,
    realProfile: authState.real,
    isImpersonating: false,
  }),
}));

vi.mock("@/integrations/supabase/client", () => {
  function makeBuilder(table: string) {
    let inserted = false;
    let recordId: unknown;
    let areaCode = "";
    let numberIds: unknown[] | null = null;
    const b: Record<string, unknown> = {
      select() { return b; }, update() { return b; }, insert(payload: unknown) { inserted = true; if (table === "calls") { outbound.events.push("insert"); outbound.inserts.push(payload); } return b; }, upsert() { return b; },
      eq(key: string,value: unknown) { if(key === "id")recordId=value; if(key === "area_code")areaCode=String(value);return b; },
      in(key: string, values: unknown[]) { if (key === "id") numberIds = values; return b; },
      or() { return b; }, order() { return b; }, limit() { return b; }, neq() { return b; }, is() { return b; },
      maybeSingle() {
        if (table === "phone_settings") return Promise.resolve({ data: { api_secret: JSON.stringify({ local_presence_enabled: routingFixture.localPresenceEnabled }) }, error: null });
        if (table === "area_code_mapping") return Promise.resolve({ data: { state: routingFixture.states.get(areaCode) }, error: null });
        const row=outbound.inserts.at(-1) as {id:string}|undefined;
        if(table === "calls" && inserted){outbound.afterInsert?.();return Promise.resolve(outbound.insertMode === "ok"?{data:{id:row!.id},error:null}:{data:null,error:{message:"insert response lost"}});}
        if(table === "calls" && recordId && outbound.insertMode === "ambiguous"){
          outbound.recoveredIds.push(recordId);return Promise.resolve({data:recordId===row?.id?{id:row.id}:null,error:null});
        }
        return Promise.resolve({data:null,error:null});
      },
      single() { return Promise.resolve({ data: table === "calls" && inserted ? { id: "55555555-5555-4555-8555-555555555555" } : null, error: null }); },
      then(resolve: (v: unknown) => unknown) {
        let data: Record<string, unknown>[] = [];
        if (table === "phone_numbers") data = routingFixture.numbers.filter(row => !numberIds || numberIds.includes(row.id));
        if (table === "number_group_members") {
          return (routingFixture.pendingMembers ?? Promise.resolve(routingFixture.groupMembers))
            .then(ids => resolve({ data: ids.map(id => ({ phone_number_id: id })), error: null }));
        }
        return Promise.resolve({ data, error: null }).then(resolve);
      },
    };
    return b;
  }
  const channel = { on() { return channel; }, subscribe() { return channel; } };
  return {
    supabase: {
      from: (table: string) => makeBuilder(table),
      rpc: (name: string, args:unknown) => {
        if(name === "authorize_contact_call") { outbound.authorizations.push(args); return Promise.resolve({ data: outbound.authorization, error: null }); }
        if(name === "contact_number_modes") return Promise.resolve({ data: { voice: "off", sms: "off" }, error: null });
        if(name === "record_dialer_dispatch_failure") outbound.failures.push(args);
        if (name === "check_dialer_dnc") { outbound.events.push("verify"); return outbound.pending ?? Promise.resolve(outbound.result); }
        return Promise.resolve({ data: null, error: null });
      },
      channel: () => channel,
      removeChannel: () => {},
      auth: {
        getSession: () => Promise.resolve({ data: { session: { access_token: "t", user: { id: authState.userId, app_metadata: { organization_id: authState.real?.organization_id } } } }, error: null }),
        refreshSession: () => Promise.resolve({ data: { session: { access_token: "t" } }, error: null }),
      },
      functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    },
  };
});

vi.mock("@twilio/voice-sdk", () => ({ Device: class {} }));
vi.mock("@/lib/twilio-voice", () => ({
  // The real wrapper resolves register() AFTER emitting `registered`; the test drives both by hand.
  initTwilioDevice: vi.fn((opts: Handlers) => new Promise((resolve, reject) => {
    const device = { id: voice.inits.length + 1, destroy: vi.fn() };
    voice.inits.push({ opts, device, resolve, reject });
  })),
  destroyTwilioDevice: vi.fn(async () => { voice.destroys += 1; }),
  twilioMakeCall: vi.fn(async () => { outbound.events.push("connect"); return voice.dialFactory(); }),
  twilioHangUp: vi.fn(),
  twilioHangUpAll: vi.fn(),
  twilioAnswerCall: vi.fn(async () => {}),
  getTwilioDevice: vi.fn(() => voice.registered),
  getCallSid: vi.fn(() => "CA" + "1".repeat(32)),
  getCallDirection: vi.fn((call: { direction?: string }) => call?.direction ?? "incoming"),
  getCallStatus: vi.fn(() => "pending"),
  clearIncomingCallHandlers: vi.fn(),
  subscribeToIncomingCalls: vi.fn((h: (call: unknown) => void) => { voice.incoming = h; }),
}));
vi.mock("@/lib/ringtoneOutputs", () => ({
  applyRingtoneOutputs: vi.fn(async (device: unknown) => { ring.calls.push(device); return { supported: true, applied: ["default"] }; }),
}));
vi.mock("sonner", () => ({
  toast: Object.assign(() => {}, { error: (message: string) => { toastErrors.push(message); }, success: () => {}, info: () => {}, message: () => {} }),
}));

import { TwilioProvider, useTwilio } from "@/contexts/TwilioContext";
import { ContactCallerRoutingContext } from "@/contexts/ContactCallerRoutingContext";

const Probe: React.FC = () => {
  const t = useTwilio();
  return (
    <div>
      <span data-testid="status">{t.status}</span>
      <span data-testid="callState">{t.callState}</span>
      <span data-testid="errorMessage">{t.errorMessage}</span>
      <button onClick={() => void t.answerIncomingCall()}>answer</button>
      <button onClick={() => void t.makeCall("+15550002222", outbound.caller, {isAttemptCurrent:()=>outbound.current, expectedCallerNumber:outbound.expectedCaller})}>dial</button>
    </div>
  );
};

function mount() {
  return render(
    <TwilioProvider>
      <Probe />
    </TwilioProvider>,
  );
}

const profileRow = (org: string) => ({
  id: USER, organization_id: org, role: "Agent", is_super_admin: false, first_name: "Ann", last_name: "Agent",
});

/** A ringing inbound leg as the Voice SDK hands it to the provider (parameters + custom parameters + events). */
function fakeIncomingCall() {
  const listeners = new Map<string, Array<(...a: unknown[]) => void>>();
  const call = {
    parameters: { From: "+15550001111", CallSid: "CA" + "1".repeat(32) },
    customParameters: new Map([["af_call_row_id", ROW]]),
    on(ev: string, fn: (...a: unknown[]) => void) { (listeners.get(ev) ?? listeners.set(ev, []).get(ev)!).push(fn); return call; },
    off() { return call; },
    removeListener() { return call; },
    emit(ev: string, ...a: unknown[]) { for (const fn of listeners.get(ev) ?? []) fn(...a); },
    reject: vi.fn(), accept: vi.fn(), disconnect: vi.fn(), ignore: vi.fn(), mute: vi.fn(),
    status: () => "pending", direction: "INCOMING", isMuted: () => false,
    getRemoteStream: () => null, getLocalStream: () => null,
  };
  return call;
}

/** An outbound leg as twilioMakeCall() returns it. */
function fakeOutboundCall() {
  const call = fakeIncomingCall();
  call.direction = "OUTGOING";
  call.customParameters = new Map();
  return call;
}

/** Puts the provider in `ready` with a pending RECOVERY whose microphone prompt is still open. */
async function readyWithPendingRecoveryPrompt() {
  mount();
  await waitFor(() => expect(voice.inits).toHaveLength(1));
  await registerLatest();
  await waitFor(() => expect(status()).toBe("ready"));
  expect(mic.streams).toHaveLength(1);
  mic.gate = true;                                                       // the NEXT prompt stays open
  const d1 = voice.inits[0];
  await act(async () => { d1.opts.onError?.(new Error("31486 busy"), d1.device); });   // Device stays registered
  await waitFor(() => expect(mic.pending).toHaveLength(1), { timeout: 4_000 });        // recovery is awaiting the mic
  expect(voice.inits).toHaveLength(1);
  return { d1 };
}

const registerLatest = async () => {
  const it = voice.inits[voice.inits.length - 1];
  voice.registered = it.device;
  await act(async () => { it.opts.onRegistered?.(it.device); it.resolve(it.device); });
};
const status = () => screen.getByTestId("status").textContent;
const callState = () => screen.getByTestId("callState").textContent;
const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  routingFixture.numbers = [{ phone_number: "+15550001111", status: "active", assignment_type: "agency", is_default: true }];
  routingFixture.groupMembers = [];
  routingFixture.pendingMembers = null;
  routingFixture.localPresenceEnabled = true;
  routingFixture.states.clear();
  toastErrors.length = 0;
  outbound.events = []; outbound.inserts = []; outbound.pending = null;
  outbound.current=true;outbound.failures=[];outbound.caller="+15550001111";
  outbound.expectedCaller=undefined;outbound.authorization={enabled:false};outbound.authorizations=[];
  outbound.insertMode="ok";outbound.afterInsert=null;outbound.recoveredIds=[];
  outbound.result = { data: { blocked: false, match: null }, error: null };
  ring.calls = [];
  mic.pending = [];
  mic.gate = false;
  mic.streams = [];
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      // Every permission result is a distinct stream with ONE stoppable track, recorded in order.
      getUserMedia: () => new Promise<unknown>((resolve) => {
        const track = { stop: vi.fn(), kind: "audio" };
        const stream: FakeStream = { getTracks: () => [track], track };
        mic.streams.push(stream);
        if (mic.gate) mic.pending.push(() => resolve(stream)); else resolve(stream);
      }),
    },
  });
  voice.inits = [];
  voice.destroys = 0;
  voice.incoming = null;
  voice.registered = null;
  voice.dialFactory = () => { throw new Error("no dial factory"); };
  authState.userId = USER;
  authState.real = profileRow(ORG1);
});
afterEach(cleanup);

describe("Full Contact View local caller selection", () => {
  const agency = (id: string, phone_number: string, extra: Record<string, unknown> = {}) => ({
    id, phone_number, area_code: phone_number.slice(2, 5), status: "active",
    organization_id: ORG1, assignment_type: "agency", ...extra,
  });
  const local = agency("local", "+12135550100");
  const fallback = agency("default", "+17025550100", { is_default: true });
  const mountRouting = () => renderHook(() => ({
    routing: React.useContext(ContactCallerRoutingContext)!,
    voice: useTwilio(),
  }), { wrapper: TwilioProvider }).result;

  it("ranks only ready agency numbers by area, state and fallback without changing or using the manual preference", async () => {
    const sameState = agency("other-ca", "+14155550100");
    const personal = agency("personal", "+12135550101", { assignment_type: "personal", assigned_to: USER });
    const ineligible = [
      agency("capped", "+12135550102", { daily_call_count: 1, daily_call_limit: 1 }),
      agency("inbound", "+12135550103", { inbounds_only: true }),
      agency("foreign", "+12135550104", { organization_id: ORG2 }),
      agency("someone-else", "+12135550105", { assignment_type: "personal", assigned_to: ROW }),
    ];
    routingFixture.numbers = [local, fallback, sameState, personal, ...ineligible];
    routingFixture.states = new Map([["213", "CA"], ["415", "CA"], ["702", "NV"]]);
    const result = mountRouting();
    await waitFor(() => expect(result.current.routing.getContactCallerRole(local.id, local.phone_number)).toBe("agency"));
    act(() => result.current.voice.setSelectedCallerNumber(personal.phone_number));
    const { resolveContactLocalCaller, getContactCallerRole } = result.current.routing;
    const resolve = (ready: string[]) => resolveContactLocalCaller("+12135550999", ready);
    const all = routingFixture.numbers.map(n => String(n.phone_number));
    expect(await resolve(all)).toBe(local.phone_number);
    expect(await resolve([sameState.phone_number, fallback.phone_number])).toBe(sameState.phone_number);
    expect(await resolve([fallback.phone_number])).toBe(fallback.phone_number);
    expect(await resolve([personal.phone_number, ...ineligible.map(n => n.phone_number)])).toBe("");
    expect(getContactCallerRole(personal.id, personal.phone_number)).toBe("personal");
    expect(getContactCallerRole(local.id, personal.phone_number)).toBeNull();
    expect(getContactCallerRole("someone-else", ineligible[3].phone_number)).toBeNull();
    expect(getContactCallerRole("foreign", ineligible[2].phone_number)).toBeNull();
    expect(result.current.voice.selectedCallerNumber).toBe(personal.phone_number);
    expect(outbound.authorizations).toEqual([]);
    expect(outbound.inserts).toEqual([]);
    expect(outbound.events).toEqual([]);
    act(() => result.current.voice.setSelectedCallerNumber(""));
  });

  it("honors the agency local-presence setting and the active group's membership", async () => {
    routingFixture.numbers = [local, fallback];
    routingFixture.localPresenceEnabled = false;
    const result = mountRouting();
    const resolve = () => result.current.routing.resolveContactLocalCaller("+12135550999", [local.phone_number, fallback.phone_number]);
    await waitFor(async () => expect(await resolve()).toBe(fallback.phone_number));
    routingFixture.groupMembers = [local.id];
    await act(async () => { result.current.voice.setCallerIdCampaignGroupId("local-only"); });
    await waitFor(async () => expect(await resolve()).toBe(local.phone_number));
    routingFixture.groupMembers = [];
    await act(async () => { result.current.voice.setCallerIdCampaignGroupId("empty"); });
    expect(await resolve()).toBe("");
  });

  it.each([true, false])("uses the campaign's local-presence setting (%s) without reusing a global manual choice", async enabled => {
    routingFixture.numbers = [local, fallback];
    routingFixture.localPresenceEnabled = !enabled;
    const result = mountRouting();
    act(() => result.current.voice.setSelectedCallerNumber(fallback.phone_number));
    const resolve = () => result.current.routing.resolveContactLocalCaller(
      "+12135550999", [local.phone_number, fallback.phone_number], { groupId: null, localPresenceEnabled: enabled },
    );
    await waitFor(async () => expect(await resolve()).toBe(enabled ? local.phone_number : fallback.phone_number));
    expect(result.current.voice.selectedCallerNumber).toBe(fallback.phone_number);
    expect(outbound.authorizations).toEqual([]);
    act(() => result.current.voice.setSelectedCallerNumber(""));
  });

  it("requires current group membership for agency lines and preserves manual eligibility for an established capped line and own personal", async () => {
    const capped = agency("capped", "+12135550102", { daily_call_count: 1, daily_call_limit: 1 });
    const personal = agency("personal", "+12135550103", { assignment_type: "personal", assigned_to: USER });
    const foreignPersonal = agency("another-agent", "+12135550104", { assignment_type: "personal", assigned_to: ROW });
    routingFixture.numbers = [local, fallback, capped, personal, foreignPersonal];
    const campaign = { groupId: "campaign-group", localPresenceEnabled: true };
    const result = mountRouting();
    const role = (row: typeof local) => result.current.routing.getContactCallerRole(row.id, row.phone_number, campaign);
    const resolve = (ready: string[]) => result.current.routing.resolveContactLocalCaller("+12135550999", ready, campaign);
    await waitFor(() => expect(result.current.routing.getContactCallerRole(local.id, local.phone_number)).toBe("agency"));
    expect(role(local)).toBeNull();
    expect(await resolve([local.phone_number])).toBe("");
    let finishGroup!: (ids: string[]) => void;
    routingFixture.pendingMembers = new Promise(resolve => { finishGroup = resolve; });
    await act(async () => result.current.voice.setCallerIdCampaignGroupId(campaign.groupId));
    expect(role(local)).toBeNull();
    expect(await resolve([local.phone_number])).toBe("");
    await act(async () => finishGroup([local.id, capped.id]));
    expect(role(local)).toBe("agency");
    expect(role(capped)).toBe("agency");
    expect(role(fallback)).toBeNull();
    expect(role(personal)).toBe("personal");
    expect(role(foreignPersonal)).toBeNull();
    expect(await resolve([capped.phone_number, personal.phone_number, fallback.phone_number])).toBe("");
    expect(await resolve([local.phone_number, fallback.phone_number])).toBe(local.phone_number);
    expect(await result.current.routing.resolveContactLocalCaller("+12135550999", [local.phone_number], {
      groupId: null, localPresenceEnabled: true,
    })).toBe("");
  });

  it("drops previous agency membership while the current agency reloads the same group", async () => {
    const other = agency("new-number", local.phone_number, { organization_id: ORG2 });
    const campaign = { groupId: "group", localPresenceEnabled: true };
    routingFixture.numbers = [local];
    routingFixture.groupMembers = [local.id];
    const { result, rerender } = renderHook(() => ({
      routing: React.useContext(ContactCallerRoutingContext)!,
      voice: useTwilio(),
    }), { wrapper: TwilioProvider });
    const resolve = () => result.current.routing.resolveContactLocalCaller(local.phone_number, [local.phone_number], campaign);
    await act(async () => result.current.voice.setCallerIdCampaignGroupId(campaign.groupId));
    await waitFor(async () => expect(await resolve()).toBe(local.phone_number));
    let finishGroup!: (ids: string[]) => void;
    routingFixture.pendingMembers = new Promise(resolveMembers => { finishGroup = resolveMembers; });
    routingFixture.numbers = [other];
    authState.real = profileRow(ORG2);
    rerender();
    await waitFor(() => expect(result.current.routing.getContactCallerRole(other.id, other.phone_number)).toBe("agency"));
    expect(result.current.routing.getContactCallerRole(other.id, other.phone_number, campaign)).toBeNull();
    expect(result.current.routing.getContactCallerRole(local.id, local.phone_number, campaign)).toBeNull();
    expect(await resolve()).toBe("");
    await act(async () => finishGroup([other.id]));
    expect(result.current.routing.getContactCallerRole(other.id, other.phone_number, campaign)).toBe("agency");
    expect(await resolve()).toBe(other.phone_number);
  });
});

describe("TwilioProvider — Device lifecycle wiring (behavioral)", () => {
  it("refuses a changed bound FROM before call insertion or provider connect, then releases the dial guard", async () => {
    outbound.expectedCaller = "+15550003333";
    outbound.caller = "+15550003333";
    outbound.authorization = { enabled: true, number: "+15550001111" };
    voice.dialFactory = fakeOutboundCall;
    mount(); await waitFor(() => expect(voice.inits).toHaveLength(1)); await registerLatest();
    await act(async () => screen.getByText("dial").click());
    expect(outbound.authorizations).toHaveLength(1);
    expect(outbound.authorizations[0]).toMatchObject({ p_override: null });
    expect(outbound.events).toEqual([]);
    expect(outbound.inserts).toEqual([]);
    expect(toastErrors).toContain("The FROM number changed. Review it before calling.");
    expect(callState()).toBe("idle");
    outbound.expectedCaller = "+15550001111";
    outbound.caller = "+15550001111";
    await act(async () => screen.getByText("dial").click());
    expect(outbound.events).toEqual(["verify", "insert", "connect"]);
  });

  it("accepts the same normalized bound FROM without marking the ordinary call as an override", async () => {
    outbound.expectedCaller = "(555) 000-1111";
    outbound.authorization = { enabled: true, number: "+15550001111" };
    voice.dialFactory = fakeOutboundCall;
    mount(); await waitFor(() => expect(voice.inits).toHaveLength(1)); await registerLatest();
    await act(async () => screen.getByText("dial").click());
    expect(outbound.authorizations[0]).toMatchObject({ p_override: null });
    expect(outbound.events).toEqual(["verify", "insert", "connect"]);
    expect(outbound.inserts[0]).toMatchObject({ caller_id_used: "+15550001111" });
  });

  it.each([
    { data: { blocked: true, match: { id: "dnc", phone_number: "+15550002222", reason: null } }, error: null },
    { data: null, error: { message: "database offline" } },
  ])("final DNC refusal/outage creates no call row and never reaches Voice.js", async response => {
    outbound.result = response;
    mount(); await waitFor(() => expect(voice.inits).toHaveLength(1)); await registerLatest();
    await act(async () => screen.getByText("dial").click());
    expect(outbound.events).toEqual(["verify"]);
    expect(outbound.inserts).toEqual([]);
    expect(callState()).toBe("idle");
    // The reentrancy guard is released after the failed verification, allowing a safe retry.
    outbound.result = { data: { blocked: false, match: null }, error: null };
    voice.dialFactory = fakeOutboundCall;
    await act(async () => screen.getByText("dial").click());
    expect(outbound.events).toEqual(["verify", "verify", "insert", "connect"]);
    expect(outbound.inserts[0]).not.toHaveProperty("duration");
  });
  it("reserves the dial before async verification, preventing two clicks from starting two calls", async () => {
    let finish!: (r: { data: unknown; error: unknown }) => void;
    outbound.pending = new Promise(resolve => { finish = resolve; });
    voice.dialFactory = fakeOutboundCall;
    mount(); await waitFor(() => expect(voice.inits).toHaveLength(1)); await registerLatest();
    await act(async () => { screen.getByText("dial").click(); screen.getByText("dial").click(); });
    expect(outbound.events).toEqual(["verify"]);
    await act(async () => finish(outbound.result));
    expect(outbound.events).toEqual(["verify", "insert", "connect"]);
  });
  it("cold start: ONE registration, the status becomes ready on the SDK's `registered` event, and ring outputs are applied to THAT Device (again on deviceChange)", async () => {
    mount();
    await waitFor(() => expect(voice.inits).toHaveLength(1));
    await settle();
    expect(voice.inits).toHaveLength(1);                 // profile/org effects did not double-register
    expect(status()).toBe("connecting");
    expect(ring.calls).toEqual([]);                      // nothing configured before a Device exists (defect 1)
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
    await waitFor(() => expect(ring.calls).toEqual([voice.inits[0].device]));   // the registered instance
    const d1 = voice.inits[0];
    await act(async () => { d1.opts.onDeviceChange?.(d1.device, []); });        // headset plugged in / removed
    await waitFor(() => expect(ring.calls).toEqual([d1.device, d1.device]));
  });

  it("a sign-out during the microphone prompt abandons that generation: the stale init never reaches the wrapper", async () => {
    mic.gate = true;
    const view = mount();
    await waitFor(() => expect(mic.pending).toHaveLength(1));   // mic prompt open, wrapper not called yet
    expect(voice.inits).toHaveLength(0);

    authState.real = profileRow(ORG2);                          // identity change while the prompt is open
    view.rerender(<TwilioProvider><Probe /></TwilioProvider>);
    await waitFor(() => expect(voice.destroys).toBe(1));
    await waitFor(() => expect(mic.pending).toHaveLength(2));   // the new generation's own prompt

    await act(async () => { mic.pending[0](); });               // the STALE prompt resolves first
    await settle();
    expect(voice.inits).toHaveLength(0);                        // pre-fix: the stale generation built a Device here
    await act(async () => { mic.pending[1](); });
    await waitFor(() => expect(voice.inits).toHaveLength(1));
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
    expect(voice.inits[0].device.destroy).not.toHaveBeenCalled();
  });

  it("microphone streams: a permission result returned to an obsolete attempt is STOPPED, never kept, and the wrapper is not called", async () => {
    mic.gate = true;
    const view = mount();
    await waitFor(() => expect(mic.pending).toHaveLength(1));   // permission prompt open
    authState.userId = null;                                    // sign-out completes while it is open
    authState.real = null;
    view.rerender(<TwilioProvider><Probe /></TwilioProvider>);
    await waitFor(() => expect(voice.destroys).toBe(1));
    await act(async () => { mic.pending[0](); });               // the permission resolves afterwards
    await settle();
    expect(voice.inits).toHaveLength(0);                        // no Device for a signed-out user
    expect(mic.streams[0].track.stop).toHaveBeenCalledTimes(1); // pre-fix: retained, never stopped
  });

  it("microphone streams: an OLD permission result arriving after a newer generation succeeded is stopped and does not replace the current stream", async () => {
    mic.gate = true;
    const view = mount();
    await waitFor(() => expect(mic.pending).toHaveLength(1));   // generation 1's prompt
    authState.real = profileRow(ORG2);                          // identity change → generation 2
    view.rerender(<TwilioProvider><Probe /></TwilioProvider>);
    await waitFor(() => expect(mic.pending).toHaveLength(2));
    await act(async () => { mic.pending[1](); });               // generation 2 gets ITS stream first
    await waitFor(() => expect(voice.inits).toHaveLength(1));
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));

    await act(async () => { mic.pending[0](); });               // generation 1's late result
    await settle();
    expect(mic.streams[0].track.stop).toHaveBeenCalledTimes(1); // stopped as obsolete …
    expect(mic.streams[1].track.stop).not.toHaveBeenCalled();   // … the current stream untouched

    authState.userId = null;                                    // sign-out releases the CURRENT stream
    authState.real = null;
    view.rerender(<TwilioProvider><Probe /></TwilioProvider>);
    await waitFor(() => expect(mic.streams[1].track.stop).toHaveBeenCalledTimes(1));   // pre-fix: never (overwritten by stream 1)
    expect(mic.streams[0].track.stop).toHaveBeenCalledTimes(1);                        // not stopped twice
  });

  it("microphone streams: a repeated recovery replaces the registration stream without leaking it, and never runs while a call is live", async () => {
    mount();
    await waitFor(() => expect(voice.inits).toHaveLength(1));
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
    expect(mic.streams).toHaveLength(1);

    const call = fakeIncomingCall();
    await act(async () => { voice.incoming!(call); });
    await waitFor(() => expect(callState()).toBe("incoming"));
    const d1 = voice.inits[0];
    await act(async () => { d1.opts.onUnregistered?.(d1.device); });   // socket drop while ringing
    await settle(2_300);
    expect(mic.streams).toHaveLength(1);                                 // deferred: no new capture during the ring
    expect(mic.streams[0].track.stop).not.toHaveBeenCalled();           // the live call's audio untouched
    await act(async () => { call.emit("cancel"); });
    await waitFor(() => expect(voice.inits).toHaveLength(2), { timeout: 4_000 });   // recovery resumed on idle
    await waitFor(() => expect(mic.streams).toHaveLength(2));
    expect(mic.streams[1].track.stop).not.toHaveBeenCalled();           // the replacement is retained
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
  }, 15_000);

  it("microphone streams: an idle recovery replaces the previous registration stream (stopped once) and keeps the new one", async () => {
    const view = mount();
    await waitFor(() => expect(voice.inits).toHaveLength(1));
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
    const d1 = voice.inits[0];
    await act(async () => { d1.opts.onUnregistered?.(d1.device); });   // socket drop while idle
    await waitFor(() => expect(voice.inits).toHaveLength(2), { timeout: 4_000 });   // bounded recovery ran
    await waitFor(() => expect(mic.streams).toHaveLength(2));
    expect(mic.streams[0].track.stop).toHaveBeenCalledTimes(1);        // pre-fix: overwritten, never stopped (leak)
    expect(mic.streams[1].track.stop).not.toHaveBeenCalled();
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
    authState.userId = null;
    authState.real = null;
    view.rerender(<TwilioProvider><Probe /></TwilioProvider>);
    await waitFor(() => expect(mic.streams[1].track.stop).toHaveBeenCalledTimes(1));
    expect(mic.streams[0].track.stop).toHaveBeenCalledTimes(1);
  }, 10_000);

  it("a call RINGING while recovery awaits the microphone: the registration stream is untouched, recovery defers, then resumes after the ring", async () => {
    await readyWithPendingRecoveryPrompt();
    const call = fakeIncomingCall();
    await act(async () => { voice.incoming!(call); });
    await waitFor(() => expect(callState()).toBe("incoming"));
    await act(async () => { mic.pending[0](); });                       // recovery's prompt resolves during the ring
    await settle();
    expect(mic.streams[1].track.stop).toHaveBeenCalledTimes(1);         // only the unused recovery stream is released
    expect(mic.streams[0].track.stop).not.toHaveBeenCalled();           // pre-fix: stopped and replaced
    expect(voice.inits).toHaveLength(1);                                // the wrapper was not re-entered
    expect(voice.destroys).toBe(0);                                     // the ringing Device and its listeners untouched
    mic.gate = false;
    await act(async () => { call.emit("cancel"); });
    await waitFor(() => expect(callState()).toBe("idle"), { timeout: 3_000 });
    await waitFor(() => expect(voice.inits).toHaveLength(2), { timeout: 4_000 });   // deferred recovery resumed
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
  }, 15_000);

  it("a call ANSWERED while recovery awaits the microphone: the call's capture stream stays intact, recovery resumes after the call", async () => {
    await readyWithPendingRecoveryPrompt();
    const call = fakeIncomingCall();
    await act(async () => { voice.incoming!(call); });
    await waitFor(() => expect(callState()).toBe("incoming"));
    mic.gate = false;                                                    // the ANSWER's own prompt resolves at once
    await act(async () => { screen.getByText("answer").click(); });
    await waitFor(() => expect(mic.streams).toHaveLength(3));            // [registration, recovery(pending), call]
    await act(async () => { call.emit("accept"); });
    await waitFor(() => expect(callState()).toBe("active"));
    const callStream = mic.streams[2];
    await act(async () => { mic.pending[0](); });                       // recovery's prompt resolves mid-call
    await settle();
    expect(callStream.track.stop).not.toHaveBeenCalled();               // pre-fix: the call's stream was stopped
    expect(mic.streams[1].track.stop).toHaveBeenCalledTimes(1);         // the unused recovery stream released
    expect(voice.inits).toHaveLength(1);
    expect(callState()).toBe("active");
    await act(async () => { call.emit("disconnect"); });
    await waitFor(() => expect(callState()).toBe("idle"), { timeout: 3_000 });
    await waitFor(() => expect(voice.inits).toHaveLength(2), { timeout: 4_000 });   // deferred recovery resumed
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
  }, 15_000);

  it("DIALING while recovery awaits the microphone: an outbound dial is refused by the provider's own guards (no Device is ready), and the answer's dialing window keeps its capture stream intact", async () => {
    await readyWithPendingRecoveryPrompt();
    // (1) outbound: makeCall refuses while the Device is not ready — no stream captured, no state change
    voice.dialFactory = () => fakeOutboundCall();
    await act(async () => { screen.getByText("dial").click(); });
    await settle(200);
    expect(callState()).toBe("idle");
    expect(mic.streams).toHaveLength(2);                                 // registration + the pending recovery prompt only
    // (2) the answer's dialing window (isDialingRef): both prompts open, recovery's resolves first
    const call = fakeIncomingCall();
    await act(async () => { voice.incoming!(call); });
    await waitFor(() => expect(callState()).toBe("incoming"));
    await act(async () => { screen.getByText("answer").click(); });      // the answer's prompt is pending too (gate on)
    await waitFor(() => expect(mic.pending).toHaveLength(2));
    await act(async () => { mic.pending[0](); });                        // recovery's prompt resolves while answering
    await settle();
    expect(mic.streams[1].track.stop).toHaveBeenCalledTimes(1);          // the unused recovery stream released
    expect(voice.inits).toHaveLength(1);
    await act(async () => { mic.pending[1](); });                        // the answer's prompt resolves: its stream is the call's
    await act(async () => { call.emit("accept"); });
    await waitFor(() => expect(callState()).toBe("active"));
    expect(mic.streams[2].track.stop).not.toHaveBeenCalled();            // pre-fix: stopped by the recovery
    mic.gate = false;
    await act(async () => { call.emit("disconnect"); });
    await waitFor(() => expect(callState()).toBe("idle"), { timeout: 3_000 });
    await waitFor(() => expect(voice.inits).toHaveLength(2), { timeout: 4_000 });   // deferred recovery resumed
  }, 15_000);

  it("a queued network-online callback followed by sign-out does not initialize a Device for the signed-out user", async () => {
    const view = mount();
    await waitFor(() => expect(voice.inits).toHaveLength(1));
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
    const d1 = voice.inits[0];
    await act(async () => { d1.opts.onUnregistered?.(d1.device); });   // not ready ⇒ the online handler will re-init
    await waitFor(() => expect(status()).toBe("connecting"));
    await act(async () => { window.dispatchEvent(new Event("online")); });   // 1 s re-init queued

    authState.userId = null;                                             // sign-out during that second
    authState.real = null;
    view.rerender(<TwilioProvider><Probe /></TwilioProvider>);
    await waitFor(() => expect(voice.destroys).toBe(1));
    await settle(3_500);                                                 // past the online delay AND the recovery delay
    expect(voice.inits).toHaveLength(1);                                 // pre-fix: the stale closure registered user A again
    expect(status()).not.toBe("ready");
  }, 10_000);

  it("network-online is an entry point of the SAME coordinator: it joins an in-flight registration instead of starting another", async () => {
    mount();
    await waitFor(() => expect(voice.inits).toHaveLength(1));   // registration in flight (never completes here)
    await act(async () => { window.dispatchEvent(new Event("online")); });
    await settle(1_300);                                        // past the handler's 1 s delay
    expect(voice.inits).toHaveLength(1);                        // in_flight: no second wrapper call, no teardown
    expect(voice.destroys).toBe(0);
  });

  it("organization change: the old Device is torn down, the UI says connecting until the NEW Device registers", async () => {
    const view = mount();
    await waitFor(() => expect(voice.inits).toHaveLength(1));
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));

    authState.real = profileRow(ORG2);
    view.rerender(<TwilioProvider><Probe /></TwilioProvider>);
    await waitFor(() => expect(voice.destroys).toBe(1));
    await waitFor(() => expect(voice.inits).toHaveLength(2));
    expect(status()).toBe("connecting");                 // pre-fix: stayed "ready" while nothing was registered
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
    expect(voice.destroys).toBe(1);
  });

  it("recovery after `unregistered` is DEFERRED while a call is ringing and resumes when the call ends", async () => {
    mount();
    await waitFor(() => expect(voice.inits).toHaveLength(1));
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
    expect(voice.incoming).not.toBeNull();

    const call = fakeIncomingCall();
    await act(async () => { voice.incoming!(call); });
    await waitFor(() => expect(callState()).toBe("incoming"));

    const d1 = voice.inits[0];
    await act(async () => { d1.opts.onUnregistered?.(d1.device); });   // socket drop while ringing
    await waitFor(() => expect(status()).toBe("connecting"));
    await settle(2_300);                                              // past the coordinator's 2 s recovery delay
    expect(voice.inits).toHaveLength(1);                              // deferred: the ring was never interrupted
    expect(voice.destroys).toBe(0);

    await act(async () => { call.emit("cancel"); });                  // caller hung up
    await waitFor(() => expect(callState()).toBe("idle"), { timeout: 3_000 });
    await waitFor(() => expect(voice.inits).toHaveLength(2));         // the deferred recovery ran on idle
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));
  }, 15_000);

  it("sign-out tears the Device down and starts nothing afterwards", async () => {
    const view = mount();
    await waitFor(() => expect(voice.inits).toHaveLength(1));
    await registerLatest();
    await waitFor(() => expect(status()).toBe("ready"));

    authState.userId = null;
    authState.real = null;
    view.rerender(<TwilioProvider><Probe /></TwilioProvider>);
    await waitFor(() => expect(voice.destroys).toBe(1));
    await settle();
    expect(voice.inits).toHaveLength(1);
    expect(status()).not.toBe("ready");
  });
});


describe("P0 outbound attempt ownership",()=>{
  it("a lead change during the microphone prompt cancels before inserting or connecting",async()=>{
    mount();await waitFor(()=>expect(voice.inits).toHaveLength(1));await registerLatest();
    mic.gate=true;voice.dialFactory=fakeOutboundCall;
    await act(async()=>screen.getByText("dial").click());
    await waitFor(()=>expect(mic.pending).toHaveLength(1));outbound.current=false;
    await act(async()=>mic.pending.shift()!());
    expect(outbound.inserts).toHaveLength(0);expect(outbound.events).not.toContain("connect");
    expect(mic.streams.at(-1)!.track.stop).toHaveBeenCalled();
  });
  it.each([['NotAllowedError','Allow it'],['NotFoundError','No microphone'],['NotReadableError','busy or unavailable']])("%s makes no call row or Voice.js dispatch and explains recovery",async(name,message)=>{
    mount();await waitFor(()=>expect(voice.inits).toHaveLength(1));await registerLatest();
    vi.spyOn(navigator.mediaDevices,"getUserMedia").mockRejectedValueOnce(new DOMException("unavailable",name));
    await act(async()=>screen.getByText("dial").click());
    expect(outbound.inserts).toHaveLength(0);expect(outbound.events).not.toContain("connect");
    expect(status()).toBe("error");
    expect(screen.getByTestId("errorMessage")).toHaveTextContent(message);
  });
  it("an ambiguous insert recovers the original UUID and connects once without another insert",async()=>{
    mount();await waitFor(()=>expect(voice.inits).toHaveLength(1));await registerLatest();
    outbound.insertMode="ambiguous";voice.dialFactory=fakeOutboundCall;
    await act(async()=>{screen.getByText("dial").click();screen.getByText("dial").click();});
    expect(outbound.inserts).toHaveLength(1);
    expect(outbound.recoveredIds).toEqual([(outbound.inserts[0] as {id:string}).id]);
    expect(outbound.events.filter(e=>e==="connect")).toHaveLength(1);
    expect(outbound.failures).toHaveLength(0);
  });
  it.each(['insert','device'])("a pre-connect %s failure retains one not-sent receipt and does not connect",async failure=>{
    mount();await waitFor(()=>expect(voice.inits).toHaveLength(1));await registerLatest();
    if(failure==='insert')outbound.insertMode="failed";else outbound.afterInsert=()=>{voice.registered=null;};
    await act(async()=>screen.getByText("dial").click());
    expect(outbound.inserts).toHaveLength(1);expect(outbound.events).not.toContain("connect");
    expect(outbound.failures).toEqual([{p_call_id:(outbound.inserts[0] as {id:string}).id,p_reason:"not_sent"}]);
    expect(callState()).toBe("idle");
  });
  it("an unauthorized caller ID creates no attempt",async()=>{
    mount();await waitFor(()=>expect(voice.inits).toHaveLength(1));await registerLatest();outbound.caller="+15559999999";
    await act(async()=>screen.getByText("dial").click());
    expect(outbound.inserts).toHaveLength(0);expect(outbound.events).not.toContain("connect");
  });
  it("a rejected connect records one uncertain attempt and never invents duration or disposition",async()=>{
    mount();await waitFor(()=>expect(voice.inits).toHaveLength(1));await registerLatest();
    voice.dialFactory=()=>{throw new Error("transport rejected");};
    await act(async()=>screen.getByText("dial").click());
    expect(outbound.events.filter(e=>e==="connect")).toHaveLength(1);expect(outbound.inserts).toHaveLength(1);
    const row=outbound.inserts[0] as {id:string;attempt_id:string};
    expect(row.id).toBe(row.attempt_id);expect(row).not.toHaveProperty("duration");expect(row).not.toHaveProperty("disposition_name");
    expect(outbound.failures).toEqual([{p_call_id:row.id,p_reason:"unconfirmed"}]);expect(callState()).toBe("idle");
  });
});
