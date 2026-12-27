/**
 * Real DialerPage timeout → canonical disposition → manual redial regression.
 * Only external process boundaries are synthetic: auth, Supabase and Voice.js.
 * Navigation, action guards, timeout effects and disposition persistence run unchanged.
 * No network requests or phone calls are made.
 */
import React, { useSyncExternalStore } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContactCallerRoutingContext } from "@/contexts/ContactCallerRoutingContext";

const ids = vi.hoisted(() => ({
  org: "aaaaaaaa-0000-4000-8000-000000000001", user: "bbbbbbbb-0000-4000-8000-000000000001",
  campaign: "cccccccc-0000-4000-8000-000000000001", first: "dddddddd-0000-4000-8000-000000000001",
  second: "dddddddd-0000-4000-8000-000000000002", contact: "eeeeeeee-0000-4000-8000-000000000001",
  other: "eeeeeeee-0000-4000-8000-000000000002", noAnswer: "ffffffff-0000-4000-8000-000000000001",
}));
const fixtures = vi.hoisted(() => ({
  line: { id: "99999999-0000-4000-8000-000000000199", number: "+15550000199" },
  otherLine: { id: "99999999-0000-4000-8000-000000000198", number: "+15550000198" },
  first: { id: ids.first, lead_id: ids.contact, campaign_id: ids.campaign, organization_id: ids.org,
    first_name: "Jane", last_name: "Timeout", phone: "+15550000101", state: "TX", status: "Queued",
    call_attempts: 0, disposition_version: 0, last_called_at: null },
  second: { id: ids.second, lead_id: ids.other, campaign_id: ids.campaign, organization_id: ids.org,
    first_name: "Sam", last_name: "Next", phone: "+15550000102", state: "TX", status: "Queued",
    call_attempts: 0, disposition_version: 0, last_called_at: null },
  dispositions: [
    { id: ids.noAnswer, name: "No Answer", color: "#777777", isLocked: false, requireNotes: false,
      minNoteChars: 0, automationTrigger: false, campaignAction: "none", dncAutoAdd: false,
      countsAsContacted: false, callbackScheduler: false, appointmentScheduler: false,
      pipelineStageId: null, order: 1, usageCount: 0, createdAt: "", updatedAt: "" },
    { id: "ffffffff-0000-4000-8000-000000000002", name: "Follow Up", color: "#777777",
      isLocked: false, requireNotes: false, minNoteChars: 0, automationTrigger: false,
      campaignAction: "none", dncAutoAdd: false, countsAsContacted: false,
      callbackScheduler: false, appointmentScheduler: false, pipelineStageId: null,
      order: 2, usageCount: 0, createdAt: "", updatedAt: "" },
    { id: "ffffffff-0000-4000-8000-000000000003", name: "Appt Set", color: "#777777",
      isLocked: false, requireNotes: false, minNoteChars: 0, automationTrigger: false,
      campaignAction: "none", dncAutoAdd: false, countsAsContacted: true,
      callbackScheduler: false, appointmentScheduler: true, pipelineStageId: null,
      order: 3, usageCount: 0, createdAt: "", updatedAt: "" },
  ],
}));
const h = vi.hoisted(() => ({
  rpc: [] as Array<{ name: string; args: Record<string, unknown> }>,
  tables: {} as Record<string, unknown[]>, queueReads: 0, released: false, saves: 0,
  pendingSave: null as Promise<unknown> | null, failSave: false, malformedSave: false,
  admitted: true as boolean | null, savedStatus: "Called",
  receipts: new Map<string, { fingerprint: string; data: Record<string, unknown> }>(),
  voiceRevision: 0, listeners: new Set<() => void>(), attempt: 0,
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn(),
    message: vi.fn(), loading: vi.fn(), dismiss: vi.fn() }),
}));
const stable = vi.hoisted(() => {
  const profile = { id: ids.user, organization_id: ids.org, role: "Agent", status: "Active", first_name: "QA", last_name: "Agent" };
  return {
    auth: { user: { id: ids.user, email: "qa@example.test" }, profile, realProfile: profile, session: {}, loading: false, isImpersonating: false },
    org: { organizationId: ids.org, loading: false },
    branding: { formatDate: (v: unknown) => String(v), formatDateTime: (v: unknown) => String(v), branding: {} },
    perms: { isLoading: false, permissions: {}, has: () => true, getDataScope: () => "own", hasFeatureAccess: () => false, hasContactsPermission: () => true },
    calendar: { fetchAppointments: async () => {} },
    twilio: {
      status: "ready", errorMessage: null, callState: "idle", callDuration: 0,
      currentCall: null as null | ReturnType<typeof fakeCall>, lastCallDirection: "outbound",
      availableNumbers: [fixtures.line, fixtures.otherLine].map(line => ({ id: line.id, phone_number: line.number, friendly_name: "Campaign line",
        organization_id: ids.org, assignment_type: "agency", status: "active" })), selectedCallerNumber: null, setSelectedCallerNumber: () => {},
      makeCall: vi.fn<(...args: unknown[]) => Promise<string | undefined>>(), hangUp: vi.fn(),
      hangUpOrphan: () => {}, dismissOrphanCall: () => {}, orphanCall: null,
      initializeClient: async () => {}, destroyClient: () => {},
      getSmartCallerId: async () => "+15550000199", setCallerIdCampaignGroupId: () => {},
      applyDialSessionRingTimeout: vi.fn(),
    },
  };
});

function makeBuilder(table: string) {
  let single = false;
  const b: Record<string, unknown> = {};
  for (const name of ["select", "eq", "neq", "in", "is", "not", "gte", "gt", "lte", "lt", "like", "ilike", "contains", "order", "limit", "range", "or", "filter", "match", "abortSignal", "insert", "update", "upsert", "delete"])
    b[name] = () => b;
  b.single = b.maybeSingle = () => { single = true; return b; };
  b.then = (resolve: (value: unknown) => unknown) => Promise.resolve({
    data: single ? h.tables[table]?.[0] ?? null : h.tables[table] ?? [], error: null,
  }).then(resolve);
  return b;
}
function savedResult(input: Record<string, unknown>) {
  const key = String(input.p_call_id);
  const fingerprint = JSON.stringify([input.p_campaign_lead_id, input.p_disposition_id,
    input.p_notes, input.p_callback_due_at, input.p_callback_note]);
  const prior = h.receipts.get(key);
  // The canonical service rejects changed data for an already disposed call.
  if (prior && prior.fingerprint !== fingerprint) return {
    data: null, error: { message: "Disposition already saved with different data" },
  };
  if (prior) return { data: { ...prior.data, replayed: true, lock_released: input.p_release_lock === true }, error: null };
  h.saves += 1;
  h.released ||= input.p_release_lock === true;
  const data = {
    id: input.p_campaign_lead_id, call_id: input.p_call_id,
    contact_id: input.p_campaign_lead_id === ids.second ? ids.other : ids.contact, contact_type: "lead",
    call_attempts: h.saves, last_called_at: new Date().toISOString(),
    retry_eligible_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    status: h.savedStatus, disposition: "No Answer", disposition_version: h.saves,
    callback_due_at: null, scheduled_callback_at: null, callback_agent_id: null,
    dnc_suppressed: false, lock_released: input.p_release_lock === true, replayed: false,
  };
  h.receipts.set(key, { fingerprint, data });
  return { data, error: null };
}
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: makeBuilder,
  rpc: (name: string, args: Record<string, unknown>) => {
    h.rpc.push({ name, args });
    if (name === "preview_contact_numbers") {
      const channel = { ...fixtures.line, state: "unassigned", provisional: true, readiness: "ready" };
      return Promise.resolve({ data: { sms_access: true, voice_mode: "enforced", sms_mode: "enforced", history: "new", generation: 0,
        voice: channel, sms: channel }, error: null });
    }
    if (name === "contact_number_options") return Promise.resolve({ data: [fixtures.line, fixtures.otherLine].map(line => ({
      ...line, readiness: "ready", voice_readiness: "ready", provisional: false,
    })), error: null });
    if (name === "get_contact_communication_channels") return Promise.resolve({ data: { call: null, sms: null, email: null }, error: null });
    if (name === "check_dialer_dnc") return Promise.resolve({ data: { blocked: false, match: null }, error: null });
    if (name === "get_outbound_admission") return Promise.resolve({ data: { admitted: h.admitted }, error: null });
    if (name === "get_next_queue_lead") { h.queueReads += 1; return Promise.resolve({ data: [h.released ? fixtures.second : fixtures.first], error: null }); }
    if (name === "renew_lead_lock" || name === "release_lead_lock") return Promise.resolve({ data: true, error: null });
    if (name === "start_dialer_session") return Promise.resolve({ data: { id: "session-1", campaign_id: ids.campaign, started_at: new Date().toISOString() }, error: null });
    if (name === "save_disposition_with_booking") {
      if (h.pendingSave) return h.pendingSave;
      if (h.failSave) return Promise.resolve({ data: null, error: { message: "Synthetic outcome save failed" } });
      if (h.malformedSave) return Promise.resolve({ data: {}, error: null });
      return Promise.resolve(savedResult(args.p_input as Record<string, unknown>));
    }
    if (name === "get_trusted_today_dialer_stats_v2") return Promise.resolve({ data: [{
      calls_made: h.attempt, contacted_calls: 0, total_talk_seconds: 0, policies_sold: 0,
      session_duration_seconds: 0, closed_session_duration_seconds: 0, active_session_id: null,
      active_session_started_at: null, policy_date_basis: "sold_date", policy_sale_date: args.p_sale_date,
    }], error: null });
    return Promise.resolve({ data: [], error: null });
  },
  auth: { getSession: async () => ({ data: { session: null }, error: null }),
    getUser: async () => ({ data: { user: { id: ids.user } }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  functions: { invoke: async () => ({ data: null, error: null }) },
  channel: () => { const channel = { on: () => channel, subscribe: () => channel, unsubscribe() {} }; return channel; },
  removeChannel: () => {},
} }));
vi.mock("sonner", () => ({ toast: h.toast, Toaster: () => null }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => stable.auth }));
vi.mock("@/hooks/useOrganization", () => ({ useOrganization: () => stable.org }));
vi.mock("@/contexts/BrandingContext", () => ({ useBranding: () => stable.branding }));
vi.mock("@/contexts/CalendarContext", () => ({ useCalendar: () => stable.calendar }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => stable.perms }));
vi.mock("@/contexts/TwilioContext", () => ({ useTwilio: () => {
  useSyncExternalStore(subscribeVoice, () => h.voiceRevision);
  return stable.twilio;
} }));
vi.mock("@/lib/supabase-dispositions", async original => ({
  ...(await original<object>()), dispositionsSupabaseApi: { getAll: async () => fixtures.dispositions },
}));
vi.mock("@/lib/dialer-api", async original => ({
  ...(await original<object>()), getCampaignLeads: async () => [fixtures.first, fixtures.second],
  getLeadHistory: async () => [], getContactCallStats: async () => ({}),
}));
// Keep appointment submission real; replace only the Radix time widget's UI boundary.
vi.mock("@/components/dialer/TimeSelect", () => {
  const TimeSelect = ({ value, onChange, "aria-label": label }: {
    value?: string; onChange: (value: string) => void; "aria-label"?: string;
  }) => <input aria-label={label} value={value ?? ""} onChange={event => onChange(event.target.value)} />;
  return { default: TimeSelect, TimeSelect };
});

import DialerPage from "@/pages/DialerPage";

function subscribeVoice(listener: () => void) {
  h.listeners.add(listener);
  return () => { h.listeners.delete(listener); };
}
function updateVoice(patch: Partial<typeof stable.twilio>) {
  Object.assign(stable.twilio, patch);
  h.voiceRevision += 1;
  h.listeners.forEach(listener => listener());
}
function fakeCall(id: string) {
  let status = "ringing";
  const listeners = new Map<string, Set<() => void>>();
  return { id, callControlId: id, direction: "OUTGOING", status: () => status,
    on: (name: string, callback: () => void) => { const group = listeners.get(name) ?? new Set(); group.add(callback); listeners.set(name, group); },
    removeListener: (name: string, callback: () => void) => { listeners.get(name)?.delete(callback); },
    emit: (name: string) => { if (name === "accept") status = "open"; if (name === "disconnect") status = "closed"; listeners.get(name)?.forEach(callback => callback()); },
  };
}
function LocationProbe() { return <output data-testid="location">{useLocation().search}</output>; }
const saves = () => h.rpc.filter(entry => entry.name === "save_disposition_with_booking").map(entry => entry.args.p_input as Record<string, unknown>);
const selectedContact = () => new URLSearchParams(screen.getByTestId("location").textContent ?? "").get("contact");
const callButton = () => screen.getByRole("button", { name: /^call$/i });
const routing = {
  getContactCallerRole: (id: string, number: string) => [fixtures.line, fixtures.otherLine].some(line => id === line.id && number === line.number) ? "agency" as const : null,
  resolveContactLocalCaller: async (_phone: string, eligible: readonly string[]) => eligible.includes(fixtures.line.number) ? fixtures.line.number : "",
};
let queryClient: QueryClient | undefined;

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-03T18:00:00Z"));
  localStorage.clear();
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } } as unknown as typeof IntersectionObserver;
  Element.prototype.scrollIntoView ??= () => {};
  h.rpc = []; h.tables = {}; h.queueReads = 0; h.released = false; h.saves = 0;
  h.pendingSave = null; h.failSave = false; h.malformedSave = false; h.admitted = true;
  h.savedStatus = "Called"; h.receipts.clear();
  h.attempt = 0; h.listeners.clear(); h.voiceRevision = 0;
  Object.assign(stable.twilio, { status: "ready", callState: "idle", currentCall: null, lastCallDirection: "outbound", callDuration: 0 });
  stable.twilio.applyDialSessionRingTimeout.mockClear();
  stable.twilio.makeCall.mockReset().mockImplementation(async () => {
    const id = `99999999-0000-4000-8000-${String(++h.attempt).padStart(12, "0")}`;
    updateVoice({ callState: "dialing", currentCall: fakeCall(id), lastCallDirection: "outbound" });
    return id;
  });
  stable.twilio.hangUp.mockReset().mockImplementation(() => {
    stable.twilio.currentCall?.emit("disconnect");
    updateVoice({ callState: "ended" });
    setTimeout(() => updateVoice({ callState: "idle", currentCall: null }), 200);
  });
  for (const mock of [h.toast, h.toast.error, h.toast.success, h.toast.info, h.toast.warning]) mock.mockClear();
});
afterEach(() => {
  cleanup(); queryClient?.clear(); queryClient = undefined;
  vi.clearAllTimers(); vi.useRealTimers();
});

async function mountOnLead(type: "Personal" | "Team" | "Open Pool" = "Personal", autoDial = false) {
  h.tables = { campaigns: [{ id: ids.campaign, name: "Timeout test", type, status: "Active", user_id: ids.user,
    created_by: ids.user, assigned_agent_ids: [ids.user], auto_dial_enabled: autoDial,
    calling_hours_start: "00:00", calling_hours_end: "23:59", ring_timeout_seconds: 2,
    retry_interval_minutes: 60, max_attempts: null }], pipeline_stages: [] };
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, gcTime: Infinity } } });
  await act(async () => { render(<MemoryRouter initialEntries={[`/dialer?campaign=${ids.campaign}`]}>
    <QueryClientProvider client={queryClient!}><ContactCallerRoutingContext.Provider value={routing}>
      <DialerPage /><LocationProbe />
    </ContactCallerRoutingContext.Provider></QueryClientProvider>
  </MemoryRouter>); });
  await tick(100);
  expect(callButton()).toBeEnabled();
  expect(stable.twilio.applyDialSessionRingTimeout).toHaveBeenCalledWith(2);
  expect(selectedContact()).toBe(ids.contact);
}
async function tick(ms: number) { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); }
async function dial() {
  const before = stable.twilio.makeCall.mock.calls.length;
  await act(async () => { fireEvent.click(callButton()); });
  expect(stable.twilio.makeCall).toHaveBeenCalledTimes(before + 1);
  expect(stable.twilio.callState).toBe("dialing");
}
async function timeOut() { await tick(2000); await tick(200); }

describe("ring timeout retains a lead for deliberate manual redial", () => {
  it.each(["Personal", "Team", "Open Pool"] as const)("%s keeps the lead and its lock after a confirmed No Answer save", async type => {
    await mountOnLead(type);
    const initialQueueReads = h.queueReads;
    await dial();
    const firstAttempt = stable.twilio.currentCall!.id;
    await timeOut();
    expect(stable.twilio.hangUp).toHaveBeenCalledTimes(1);
    expect(saves()).toHaveLength(1);
    expect(saves()[0]).toMatchObject({ p_campaign_lead_id: ids.first, p_call_id: firstAttempt,
      p_disposition_id: ids.noAnswer, p_release_lock: false });
    expect(selectedContact()).toBe(ids.contact);
    expect(h.queueReads).toBe(initialQueueReads);
    expect(h.rpc.some(entry => entry.name === "release_lead_lock")).toBe(false);
    expect(callButton()).toBeEnabled();
    await dial();
    expect(stable.twilio.currentCall!.id).not.toBe(firstAttempt);
    expect(stable.twilio.makeCall.mock.calls.map(args => (args[2] as { campaignLeadId: string }).campaignLeadId)).toEqual([ids.first, ids.first]);
    expect(saves()).toHaveLength(1);
  });

  it("keeps a lead-visit manual choice for redial after a confirmed timeout", async () => {
    await mountOnLead("Team");
    const from = screen.getByRole("combobox", { name: "From number" });
    fireEvent.change(from, { target: { value: fixtures.otherLine.id } });
    await dial();
    await timeOut();
    expect(from).toHaveValue(fixtures.otherLine.id);
    expect(selectedContact()).toBe(ids.contact);
    await dial();
    expect(stable.twilio.makeCall.mock.calls.map(args => args[1])).toEqual([fixtures.otherLine.number, fixtures.otherLine.number]);
    expect(stable.twilio.makeCall.mock.calls.map(args => args[2])).toEqual([
      expect.objectContaining({campaignLeadId: ids.first, expectedCallerNumber: fixtures.otherLine.number}),
      expect.objectContaining({campaignLeadId: ids.first, expectedCallerNumber: fixtures.otherLine.number}),
    ]);
  });

  it("keeps redial blocked until the prior canonical save is confirmed", async () => {
    await mountOnLead("Team");
    let resolveSave!: (value: unknown) => void;
    h.pendingSave = new Promise(resolve => { resolveSave = resolve; });
    await dial();
    await timeOut();
    expect(saves()).toHaveLength(1);
    expect(selectedContact()).toBe(ids.contact);
    expect(callButton()).toBeDisabled();
    expect(screen.getByRole("group", { name: "Call outcome" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^follow up$/i })).toBeDisabled();
    expect(screen.getByPlaceholderText("Enter call notes...")).toBeDisabled();
    expect(screen.getByRole("button", { name: /^save$/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^save & next$/i })).toBeDisabled();
    await act(async () => {
      fireEvent.click(callButton()); fireEvent.click(callButton());
      // Also exercise the handler guard when an event bypasses native fieldset suppression.
      fireEvent.click(screen.getByRole("button", { name: /^follow up$/i }));
    });
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(1);
    h.pendingSave = null;
    await act(async () => { resolveSave(savedResult(saves()[0])); });
    expect(callButton()).toBeEnabled();
    expect(screen.getByRole("group", { name: "Call outcome" })).toBeEnabled();
    expect(screen.getByRole("button", { name: /^follow up$/i })).toBeEnabled();
    expect(screen.getByPlaceholderText("Enter call notes...")).toBeEnabled();
    expect(screen.getByPlaceholderText("Enter call notes...")).toHaveValue("");
    // Save still requires an outcome; selecting one proves its save controls have unlocked.
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^follow up$/i })); });
    expect(screen.getByRole("button", { name: /^save$/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /^save & next$/i })).toBeEnabled();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^follow up$/i })); });
    await dial();
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(2);
    expect(selectedContact()).toBe(ids.contact);
  });

  it("retains a failed timeout outcome, blocks redial, and permits Save then a fresh call", async () => {
    await mountOnLead("Team");
    h.failSave = true;
    await dial();
    const firstAttempt = stable.twilio.currentCall!.id;
    await timeOut();
    expect(h.toast.error).toHaveBeenCalledWith("Synthetic outcome save failed");
    expect(selectedContact()).toBe(ids.contact);
    expect(h.queueReads).toBe(1);
    expect(callButton()).toBeDisabled();
    expect(document.getElementById("dialer-call-reason")).toHaveTextContent("Save the current outcome before calling again.");
    await act(async () => { fireEvent.click(callButton()); });
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(1);
    h.failSave = false;
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^save$/i })); });
    expect(saves()).toHaveLength(2);
    expect(saves()[1]).toMatchObject({ p_call_id: firstAttempt, p_disposition_id: ids.noAnswer, p_release_lock: false });
    expect(callButton()).toBeEnabled();
    await dial();
    expect(stable.twilio.currentCall!.id).not.toBe(firstAttempt);
    expect(selectedContact()).toBe(ids.contact);
  });

  it.each([
    [null, "Unable to verify whether this call started. Disposition was not saved."],
    [false, "Call was blocked before dialing. No campaign attempt was recorded."],
  ] as const)("admission=%s reproduces the same-lead disabled Call fallback without dispatching again", async (admitted, message) => {
    await mountOnLead();
    h.admitted = admitted;
    await dial();
    await timeOut();
    expect(selectedContact()).toBe(ids.contact);
    expect(saves()).toHaveLength(0);
    expect(h.toast.error).toHaveBeenCalledWith(message);
    expect(callButton()).toBeDisabled();
    expect(document.getElementById("dialer-call-reason")).toHaveTextContent("Save the current outcome before calling again.");
    await act(async () => { fireEvent.click(callButton()); });
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(1);
    h.admitted = true;
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^save$/i })); });
    expect(saves()).toHaveLength(1);
    expect(callButton()).toBeEnabled();
    await dial();
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(2);
  });

  it("an unconfirmed canonical save response reproduces the same-lead disabled Call fallback", async () => {
    await mountOnLead();
    h.malformedSave = true;
    await dial();
    await timeOut();
    expect(selectedContact()).toBe(ids.contact);
    expect(saves()).toHaveLength(1);
    expect(h.toast.error).toHaveBeenCalledWith("Disposition save was not confirmed. Keep this lead open and retry.");
    expect(callButton()).toBeDisabled();
    expect(document.getElementById("dialer-call-reason")).toHaveTextContent("Save the current outcome before calling again.");
    await act(async () => { fireEvent.click(callButton()); });
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(1);
  });

  it.each(["Personal", "Team"] as const)("%s keeps active Auto Dial's confirmed-save and next-lead behavior", async type => {
    await mountOnLead(type, true);
    await dial();
    await timeOut();
    expect(saves()).toHaveLength(1);
    expect(saves()[0].p_release_lock).toBe(type === "Team");
    expect(selectedContact()).toBe(ids.other);
    await tick(2000);
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(2);
    expect((stable.twilio.makeCall.mock.calls[1][2] as { campaignLeadId: string }).campaignLeadId).toBe(ids.second);
  });

  it("keeps a timed-out lead when Auto Dial is paused", async () => {
    await mountOnLead("Team", true);
    await dial();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^pause$/i })); });
    await timeOut();
    expect(saves()[0].p_release_lock).toBe(false);
    expect(selectedContact()).toBe(ids.contact);
    await tick(2000);
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(1);
    expect(callButton()).toBeEnabled();
    await dial();
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(2);
  });

  it("an explicit No Answer selection still saves and advances", async () => {
    await mountOnLead("Team");
    await dial();
    await tick(400);
    await act(async () => { stable.twilio.hangUp(); });
    await tick(200);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^no answer$/i })); });
    expect(saves()).toHaveLength(1);
    expect(saves()[0].p_release_lock).toBe(true);
    expect(selectedContact()).toBe(ids.other);
    expect(h.queueReads).toBe(2);
    await tick(2000);
    expect(saves()).toHaveLength(1);
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(1);
  });

  it("does not hang up or auto-dispose an answered call when the original timeout expires", async () => {
    await mountOnLead();
    await dial();
    await tick(400);
    await act(async () => {
      stable.twilio.currentCall!.emit("accept");
      updateVoice({ callState: "active" });
    });
    await tick(3000);
    expect(stable.twilio.hangUp).not.toHaveBeenCalled();
    expect(stable.twilio.callState).toBe("active");
    expect(saves()).toHaveLength(0);
    expect(selectedContact()).toBe(ids.contact);
  });

  it("preserves an outcome and notes entered while ringing for the agent's Save", async () => {
    await mountOnLead();
    await dial();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^follow up$/i }));
      fireEvent.change(screen.getByPlaceholderText("Enter call notes..."), { target: { value: "Keep this note for the follow-up." } });
    });
    await timeOut();
    expect(screen.getByPlaceholderText("Enter call notes...")).toHaveValue("Keep this note for the follow-up.");
    expect(saves()).toHaveLength(0);
    expect(selectedContact()).toBe(ids.contact);
    expect(callButton()).toBeDisabled();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^save$/i })); });
    expect(saves()).toHaveLength(1);
    expect(saves()[0]).toMatchObject({ p_disposition_id: fixtures.dispositions[1].id,
      p_notes: "Keep this note for the follow-up.", p_release_lock: false });
    expect(callButton()).toBeEnabled();
  });

  it("a deferred prior-attempt timeout cannot dispose or move a newer manual attempt", async () => {
    await mountOnLead();
    await dial();
    await tick(400);
    await act(async () => { stable.twilio.hangUp(); });
    await tick(200);
    await dial();
    const secondAttempt = stable.twilio.currentCall!.id;
    await tick(1400); // first attempt's original timeout has now passed
    expect(saves()).toHaveLength(0);
    expect(stable.twilio.callState).toBe("dialing");
    expect(selectedContact()).toBe(ids.contact);
    await tick(600); // second attempt reaches its own timeout
    await tick(200); // commit the provider's ended state before its cosmetic idle reset
    expect(saves()).toHaveLength(1);
    expect(saves()[0].p_call_id).toBe(secondAttempt);
    expect(selectedContact()).toBe(ids.contact);
  });

  it.each(["", "Preserve the successfully saved note."])("Save Only completes this call before its old timeout, with notes=%j", async notes => {
    await mountOnLead();
    await dial();
    await tick(400);
    await act(async () => { stable.twilio.hangUp(); });
    await tick(200);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^follow up$/i }));
      fireEvent.change(screen.getByPlaceholderText("Enter call notes..."), { target: { value: notes } });
    });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^save$/i })); });
    expect(saves()).toHaveLength(1);
    expect(saves()[0]).toMatchObject({ p_disposition_id: fixtures.dispositions[1].id, p_notes: notes, p_release_lock: false });
    expect(callButton()).toBeEnabled();
    await tick(1400); // original unanswered timer now expires after successful Save Only
    expect.soft(saves()).toHaveLength(1);
    expect.soft(h.toast.error).not.toHaveBeenCalledWith("Disposition already saved with different data");
    expect(callButton()).toBeEnabled();
    expect(screen.getByPlaceholderText("Enter call notes...")).toHaveValue(notes);
    expect(selectedContact()).toBe(ids.contact);
    await dial();
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(2);
  });

  it("does not re-enable calling when the canonical timeout result makes the lead terminal", async () => {
    await mountOnLead();
    h.savedStatus = "Completed";
    await dial();
    await timeOut();
    expect(saves()).toHaveLength(1);
    expect(selectedContact()).toBe(ids.contact);
    expect(callButton()).toBeDisabled();
    expect(document.getElementById("dialer-call-reason")).toHaveTextContent("This lead is no longer eligible in the campaign queue.");
    await act(async () => { fireEvent.click(callButton()); });
    expect(stable.twilio.makeCall).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])("uses the current Auto Dial mode when a deferred timeout fires (initial=%s)", async initial => {
    await mountOnLead("Team", initial);
    await dial();
    await tick(400);
    await act(async () => { stable.twilio.hangUp(); });
    await tick(200);
    await act(async () => { fireEvent.click(screen.getByRole("switch")); });
    await tick(1400);
    expect(saves()).toHaveLength(1);
    expect(saves()[0].p_release_lock).toBe(!initial);
    expect(selectedContact()).toBe(initial ? ids.contact : ids.other);
  });

  it("a prior saved appointment's hidden scheduler values do not block the next lead after timeout", async () => {
    await mountOnLead();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^appt set$/i })); });
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Appointment start time"), { target: { value: "12:00 PM" } });
      fireEvent.change(screen.getByLabelText("Appointment end time"), { target: { value: "12:30 PM" } });
    });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^save & next$/i })); });
    expect(saves()).toHaveLength(1);
    expect(h.rpc.find(entry => entry.name === "save_disposition_with_booking")?.args.p_appointment).toMatchObject({ title: "Call with Jane" });
    expect(selectedContact()).toBe(ids.other);
    expect(screen.queryByLabelText("Appointment start time")).not.toBeInTheDocument();
    await dial();
    await timeOut();
    expect(saves()).toHaveLength(2);
    expect(saves()[1]).toMatchObject({ p_campaign_lead_id: ids.second, p_disposition_id: ids.noAnswer, p_release_lock: false });
    expect(selectedContact()).toBe(ids.other);
    expect(callButton()).toBeEnabled();
    await dial();
    expect(stable.twilio.makeCall.mock.calls.map(args => (args[2] as { campaignLeadId: string }).campaignLeadId)).toEqual([ids.second, ids.second]);
  });
});
