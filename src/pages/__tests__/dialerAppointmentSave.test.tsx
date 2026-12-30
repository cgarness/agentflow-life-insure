/**
 * Main Dialer live save path — appointment / callback-shadow writer (implementation_plan.md root §19).
 *
 * Mounts the REAL DialerPage on a campaign lead, picks a scheduler disposition, fills date + time and
 * clicks Save or Save & Next, then inspects every write that reaches the (mocked) Supabase client:
 *
 *   - ONE `appointments` INSERT per intended row (appointment, callback shadow, or both) — never an extra
 *     insert from CalendarContext.addAppointment;
 *   - the callback shadow's `start_time` is EXACTLY the canonical `p_callback_due_at` sent to
 *     `advance_campaign_lead` (string equality + an offset guard: an offset-less string would parse as LOCAL
 *     time in JS and hide the bug, while Postgres timestamptz reads it as UTC);
 *   - `created_by` = `user_id` = the dialing agent;
 *   - ONE silent Calendar refresh after a successful scheduler write, none after a failed one;
 *   - a failed booking rolls back the complete server transaction and retains the draft.
 *
 * Process boundaries are mocked (Supabase client, auth/org/Twilio/branding/permission contexts, toast); the
 * dialer-api WRITERS run for real. TimeSelect (a Radix Select) is swapped for a native input that emits the
 * same "h:mm AM/PM" values. Run under `TZ=UTC` and `TZ=America/Los_Angeles`.
 * Also verifies Team pre-call display against those real lock/save handlers (no Voice SDK calls).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { act, render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { emailSupabaseApi } from "@/lib/supabase-email";
import { formatInTimeZone } from "date-fns-tz";
import { ContactCallerRoutingContext, type ContactCallerCampaign } from "@/contexts/ContactCallerRoutingContext";
import type { ContactNumberAffinity } from "@/lib/number-affinity";
import { pendingSmsStore } from "@/lib/sms-send/pendingSmsStore";

const { ORG, USER, CAMP, CL, LEAD, CLIENT, STAGE } = vi.hoisted(() => ({
  ORG: "aaaaaaaa-0000-4000-8000-00000000000a",
  USER: "bbbbbbbb-0000-4000-8000-00000000000b",
  CAMP: "cccccccc-0000-4000-8000-00000000000c",
  CL: "dddddddd-0000-4000-8000-00000000000d",
  LEAD: "eeeeeeee-0000-4000-8000-00000000000e",
  CLIENT: "ffffffff-0000-4000-8000-00000000000f",
  STAGE: "99999999-0000-4000-8000-000000000009",
}));

const h = vi.hoisted(() => ({
  writes: [] as Array<{ table: string; op: string; payload: unknown }>,
  rpc: [] as Array<{ name: string; args: Record<string, unknown> }>,
  events: [] as string[],
  failAppointmentInsert: false,
  failCallWrite: false,
  emptyQueue: false,
  renewal: "owned" as "owned" | "lost" | "error",
  failAdvance: false,
  queueRows: null as null | Record<string, unknown>[],
  advancePending: null as Promise<unknown> | null,
  sessionPending: null as Promise<unknown> | null,
  failRelease: false,
  /** Fail only the appointments INSERTs whose payload matches (e.g. the appointment but not the shadow). */
  failAppointmentWhen: null as null | ((payload: Record<string, unknown>) => boolean),
  /** How the Calendar refresh behaves: resolves, rejects, throws synchronously, or is missing entirely. */
  refreshMode: "resolve" as "resolve" | "reject" | "throw" | "missing",
  tableData: {} as Record<string, unknown[]>,
  /** Server Policies Sold for the agent-local Sold Date (get_trusted_today_dialer_stats_v2). */
  trustedPolicies: 0,
  contactDnc: false,
  emailOptOut: false,
  campaignType: "Personal",
  localPresence: true,
  campaignGroupId: null as string | null,
  campaignListPending: null as Promise<void> | null,
  numberPreview: null as ContactNumberAffinity | null,
  numberOptions: [] as Array<{ id: string; number: string; readiness: string; voice_readiness: string; provisional: boolean }>,
  fetchAppointments: vi.fn(async (_opts?: { silent?: boolean }) => {}),
  toast: Object.assign(vi.fn(), {
    error: vi.fn(), success: vi.fn(), loading: vi.fn(() => "tid"), dismiss: vi.fn(),
    info: vi.fn(), warning: vi.fn(), message: vi.fn(),
  }),
}));

const LINES = [
  { id: "90000000-0000-4000-8000-000000000001", number: "+13035550148", label: "Denver, CO" },
  { id: "90000000-0000-4000-8000-000000000002", number: "+16025550132", label: "Phoenix, AZ" },
];
const dialerInventory = LINES.map(line => ({
  id: line.id, phone_number: line.number, friendly_name: line.label,
  assignment_type: "agency", organization_id: ORG, active: true, status: "active",
}));
const campaignRouting = {
  resolveContactLocalCaller: vi.fn(async (_phone: string, candidates: readonly string[], campaign?: ContactCallerCampaign) =>
    campaign?.localPresenceEnabled ? candidates.find(number => number === LINES[1].number) ?? "" : candidates[0] ?? ""),
  getContactCallerRole: (id: string, number: string) =>
    LINES.some(line => line.id === id && line.number === number) ? "agency" as const : null,
};
function contactPreview(split = false): ContactNumberAffinity {
  const sender = (line: typeof LINES[number]) => ({
    id: line.id, number: line.number, readiness: "ready",
    state: split ? "established" : "unassigned", provisional: !split, version: split ? 1 : 0,
  });
  return {
    sms_access: true, voice_mode: "enforced", sms_mode: "enforced", history: split ? "reconciled" : "new",
    generation: 3, voice: sender(LINES[0]), sms: sender(LINES[split ? 1 : 0]),
  };
}

const LEAD_ROW = {
  id: CL, lead_id: LEAD, campaign_id: CAMP, organization_id: ORG, first_name: "Jane", last_name: "Probe", phone: "+15125550123",
  email: "jane@probe.local", state: "TX", status: "Queued", call_attempts: 0, last_called_at: null,
};

function makeBuilder(table: string) {
  let op = "select";
  let single = false;
  let writePayload: unknown = null;
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "neq", "in", "is", "not", "gte", "gt", "lte", "lt", "like", "ilike",
    "contains", "order", "limit", "range", "or", "filter", "match", "abortSignal", "csv"]) b[m] = () => b;
  const write = (kind: string) => (payload?: unknown) => {
    op = kind;
    writePayload = payload;
    h.writes.push({ table, op: kind, payload });
    h.events.push(`${kind}:${table}`);
    return b;
  };
  b.insert = write("insert"); b.update = write("update"); b.upsert = write("upsert"); b.delete = write("delete");
  b.single = () => { single = true; return b; };
  b.maybeSingle = () => { single = true; return b; };
  b.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => {
    const failThisInsert =
      h.failAppointmentInsert || (h.failAppointmentWhen?.((writePayload ?? {}) as Record<string, unknown>) ?? false);
    if (table === "appointments" && op === "insert" && failThisInsert) {
      return Promise.resolve({ data: null, error: { message: "boom:appointments" } }).then(res, rej);
    }
    if (table === "calls" && op !== "select" && h.failCallWrite) {
      return Promise.resolve({ data: null, error: { message: "boom:calls" } }).then(res, rej);
    }
    if (table === "campaigns" && !single && op === "select" && h.campaignListPending) {
      return h.campaignListPending.then(() => ({ data: h.tableData.campaigns, error: null })).then(res, rej);
    }
    const rows = h.tableData[table] ?? [];
    const data = op === "select" ? (single ? rows[0] ?? null : rows) : null;
    return Promise.resolve({ data, error: null }).then(res, rej);
  };
  return b;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => makeBuilder(t),
    rpc: (name: string, args: Record<string, unknown>) => {
      h.rpc.push({ name, args });
      h.events.push(`rpc:${name}`);
      if (name === "get_trusted_today_dialer_stats_v2") return Promise.resolve({data:[{calls_made:0,contacted_calls:0,total_talk_seconds:0,policies_sold:h.trustedPolicies,session_duration_seconds:0,closed_session_duration_seconds:0,active_session_id:null,active_session_started_at:null,
        policy_date_basis:"sold_date",policy_sale_date:args.p_sale_date}],error:null});
      if (name === "get_contact_communication_channels") return Promise.resolve({
        data: { email: h.emailOptOut ? "email_opt_out" : null, sms: h.contactDnc ? "dnc" : null, call: h.contactDnc ? "dnc" : null }, error: null,
      });
      if (name === "manual_sms_contact_access") return Promise.resolve({data:true, error:null});
      if (name === "preview_contact_numbers") return Promise.resolve({data:h.numberPreview, error:null});
      if (name === "contact_number_options") return Promise.resolve({data:h.numberOptions, error:null});
      if (name === "check_dialer_dnc") return Promise.resolve({data:{blocked:false,match:null},error:null});
      if (name === "save_disposition_with_booking") {
        if (h.advancePending) return h.advancePending;
        const booking = args.p_appointment as Record<string,unknown>|null;
        args=args.p_input as Record<string,unknown>;
        if (h.failCallWrite) return Promise.resolve({ data: null, error: { message: "boom:calls" } });
        if (h.failAdvance) return Promise.resolve({ data: null, error: { message: "DNC persistence failed" } });
        const disp=DISPS.find(d=>d.id===args.p_disposition_id);
        const common={organization_id:ORG,user_id:USER,created_by:USER,contact_id:args.p_converted_client_id??LEAD,status:"Scheduled"};
        const bookings: Record<string,unknown>[]=[];
        if(disp?.appointmentScheduler)bookings.push({...booking,...common});
        if(disp?.callbackScheduler)bookings.push({...common,title:"Callback",start_time:args.p_callback_due_at,end_time:null,notes:args.p_callback_note,type:"Follow Up"});
        if(bookings.some(p=>h.failAppointmentInsert||h.failAppointmentWhen?.(p)))return Promise.resolve({data:null,error:{message:"boom:appointments"}});
        for(const payload of bookings){h.writes.push({table:"appointments",op:"insert",payload});h.events.push("insert:appointments");}
        return Promise.resolve({ data: {
          id: args.p_campaign_lead_id, call_attempts: 1, last_called_at: new Date().toISOString(),
          retry_eligible_at: null, status: "Called", callback_due_at: args.p_callback_due_at,
          scheduled_callback_at: args.p_callback_due_at, callback_agent_id: USER,
          call_id: args.p_call_id ?? null, contact_id: args.p_converted_client_id ?? LEAD,
          contact_type: args.p_converted_client_id ? "client" : "lead", disposition_version: 1,
          dnc_suppressed: false, replayed: false, lock_released: !!args.p_release_lock && !h.failRelease,
        }, error: null });
      }
      if (name === "get_next_queue_lead") return Promise.resolve({ data: h.emptyQueue ? [] : [LEAD_ROW], error: null });
      if (name === "renew_lead_lock") return Promise.resolve(h.renewal === "error"
        ? { data: null, error: { message: "temporary renewal error" } }
        : { data: h.renewal === "owned", error: null });
      if (name === "release_lead_lock") return Promise.resolve({ data: true, error: null });
      if (name === "start_dialer_session") {
        if (h.sessionPending) return h.sessionPending;
        return Promise.resolve({ data: { id: "sess-1", campaign_id: CAMP, started_at: new Date().toISOString() }, error: null });
      }
      return Promise.resolve({ data: [], error: null });
    },
    functions: { invoke: async () => ({ data: null, error: null }) },
    auth: {
      getSession: async () => ({ data: { session: { access_token: "fixture-token", user: { id: USER } } }, error: null }),
      getUser: async () => ({ data: { user: { id: USER } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    channel: () => { const ch = { on: () => ch, subscribe: () => ch, unsubscribe() {} }; return ch; },
    removeChannel: () => {},
  },
}));

vi.mock("sonner", () => ({ toast: h.toast, Toaster: () => null }));

// Every mocked hook returns the SAME object on every render (a fresh object per render re-runs effects).
const stable = vi.hoisted(() => {
  const profile = { id: "bbbbbbbb-0000-4000-8000-00000000000b", organization_id: "aaaaaaaa-0000-4000-8000-00000000000a", role: "Agent", status: "Active", first_name: "QA", last_name: "Agent" };
  const auth = { user: { id: profile.id, email: "qa@dialer.test" }, profile, realProfile: profile, session: {}, loading: false, isImpersonating: false };
  const org = { organizationId: profile.organization_id, loading: false };
  const twilio = {
    status: "ready", errorMessage: null, callState: "idle", callDuration: 0,
    currentCall: null, availableNumbers: [] as typeof dialerInventory, selectedCallerNumber: null as string | null,
    setSelectedCallerNumber: () => {}, makeCall: vi.fn(async ():Promise<string|null> => null), hangUp: () => {},
    lastCallDirection: null, hangUpOrphan: () => {}, dismissOrphanCall: () => {},
    orphanCall: null, initializeClient: async () => {}, destroyClient: () => {},
    getSmartCallerId: async () => "+15550001111", setCallerIdCampaignGroupId: () => {},
    applyDialSessionRingTimeout: () => {},
  };
  const branding = { formatDate: (d: unknown) => String(d), formatDateTime: (d: unknown) => String(d), branding: {} };
  const perms = { isLoading: false, permissions: {}, has: () => true, getDataScope: () => "own", hasFeatureAccess: () => false, hasContactsPermission: () => true };
  return { auth, org, twilio, branding, perms };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => stable.auth }));
vi.mock("@/hooks/useOrganization", () => ({ useOrganization: () => stable.org }));
vi.mock("@/contexts/TwilioContext", () => ({ useTwilio: () => stable.twilio }));
vi.mock("@/contexts/BrandingContext", () => ({ useBranding: () => stable.branding }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => stable.perms }));

// CalendarContext: `addAppointment` is exposed ONLY to prove the Dialer never calls it; the Dialer's
// Calendar synchronisation is the silent `fetchAppointments` refresh.
const calendar = vi.hoisted(() => ({ v: null as null | Record<string, unknown>, addAppointment: vi.fn(async () => ({})) }));
vi.mock("@/contexts/CalendarContext", () => ({
  // Built once per test (reset in beforeEach) so the value is stable across renders.
  useCalendar: () => (calendar.v ??= {
    addAppointment: calendar.addAppointment,
    ...(h.refreshMode === "missing"
      ? {}
      : {
          fetchAppointments: (opts?: { silent?: boolean }) => {
            h.events.push("calendar:fetchAppointments");
            void h.fetchAppointments(opts);
            if (h.refreshMode === "throw") throw new Error("refresh threw synchronously");
            if (h.refreshMode === "reject") return Promise.reject(new Error("refresh rejected"));
            return Promise.resolve();
          },
        }),
  }),
}));

// Radix Select → native input; the emitted value format ("h:mm AM/PM") is unchanged.
vi.mock("@/components/dialer/TimeSelect", () => {
  const TimeSelect = ({ value, onChange, "aria-label": aria }: { value?: string; onChange: (v: string) => void; "aria-label"?: string }) =>
    React.createElement("input", { "aria-label": aria, value: value ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value) });
  return { default: TimeSelect, TimeSelect };
});

// ConvertLeadModal → completes the conversion to CLIENT when opened (the real modal's success contract:
// onSuccess(clientId) then onClose()).
vi.mock("@/components/contacts/ConvertLeadModal", () => ({
  default: ({ open, onSuccess, onClose }: { open: boolean; onSuccess: (id: string) => void; onClose: () => void }) =>
    open
      ? React.createElement("button", { onClick: () => { onSuccess(CLIENT); onClose(); } }, "Complete conversion (test)")
      : null,
}));

const { DISPS } = vi.hoisted(() => {
  const base = {
    color: "#00f", isLocked: false, requireNotes: false, minNoteChars: 0, automationTrigger: false,
    campaignAction: "none", dncAutoAdd: false, countsAsContacted: true, usageCount: 0, createdAt: "", updatedAt: "",
  };
  return { DISPS: [
    { ...base, id: "f0000000-0000-4000-8000-000000000001", name: "Call Back", order: 1, callbackScheduler: true, appointmentScheduler: false, pipelineStageId: null },
    { ...base, id: "f0000000-0000-4000-8000-000000000002", name: "Appt Set", order: 2, callbackScheduler: false, appointmentScheduler: true, pipelineStageId: null },
    { ...base, id: "f0000000-0000-4000-8000-000000000003", name: "Both Sched", order: 3, callbackScheduler: true, appointmentScheduler: true, pipelineStageId: null },
    { ...base, id: "f0000000-0000-4000-8000-000000000004", name: "Sold Later", order: 4, callbackScheduler: true, appointmentScheduler: false, pipelineStageId: "99999999-0000-4000-8000-000000000009" },
  ] };
});
vi.mock("@/lib/supabase-dispositions", async (orig) => ({
  ...(await orig<object>()),
  dispositionsSupabaseApi: { getAll: vi.fn(async () => DISPS) },
}));

// Only the dialer-api READ helpers are stubbed; saveAppointment / saveCall / saveNote / updateLeadStatus /
// advanceCampaignLead run for real against the mocked client. saveAppointment is spied (call count).
const api = vi.hoisted(() => ({ saveAppointmentSpy: vi.fn() }));
vi.mock("@/lib/dialer-api", async (orig) => {
  const actual = await orig<typeof import("@/lib/dialer-api")>();
  return {
    ...actual,
    getCampaignLeads: vi.fn(async () => h.queueRows ?? [LEAD_ROW]),
    getLeadHistory: vi.fn(async () => []),
    getContactCallStats: vi.fn(async () => ({})),
    saveAppointment: (...args: Parameters<typeof actual.saveAppointment>) => {
      api.saveAppointmentSpy(...args);
      return actual.saveAppointment(...args);
    },
  };
});

import DialerPage from "@/pages/DialerPage";

/** An offset-bearing ISO instant (see header). */
const ABSOLUTE_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?(Z|[+-]\d{2}:\d{2})$/;

beforeEach(() => {
  // Campaign hydration and queue preferences must not carry over from the previous mount.
  localStorage.clear();
  (globalThis as Record<string, unknown>).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  (globalThis as Record<string, unknown>).IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => {});
  h.writes = []; h.rpc = []; h.events = []; h.failAppointmentInsert = false; h.campaignType = "Personal";
  h.failAdvance = false; h.failRelease = false;
  h.queueRows=null; h.advancePending=null; h.sessionPending=null;
  h.localPresence = true; h.campaignGroupId = null; h.campaignListPending = null; h.numberPreview = contactPreview();
  h.numberOptions = LINES.map(({ id, number }) => ({ id, number, readiness: "ready", voice_readiness: "ready", provisional: true }));
  stable.twilio.availableNumbers = dialerInventory;
  stable.twilio.selectedCallerNumber = null;
  campaignRouting.resolveContactLocalCaller.mockClear();
  stable.twilio.status="ready"; stable.twilio.makeCall.mockReset().mockResolvedValue(null);
  h.failAppointmentWhen = null; h.refreshMode = "resolve"; calendar.v = null;
  h.failCallWrite = false; h.emptyQueue = false; h.renewal = "owned";
  h.tableData = {}; h.trustedPolicies = 0; h.contactDnc = false; h.emailOptOut = false;
  stable.twilio.makeCall.mockClear();
  calendar.addAppointment.mockClear(); h.fetchAppointments.mockClear(); api.saveAppointmentSpy.mockClear();
  for (const k of ["error", "success", "loading", "dismiss", "info"] as const) h.toast[k].mockClear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

async function mountOnLead(campaignType: "Personal" | "Team" | "Open Pool" = "Personal", master?: Record<string, unknown> | null) {
  h.campaignType = campaignType;
  h.tableData = {
    campaigns: [{ id: CAMP, name: "Mine", type: campaignType, status: "Active", user_id: USER, assigned_agent_ids: [USER], created_by: USER, local_presence_enabled: h.localPresence, number_group_id: h.campaignGroupId }],
    // One converting lead stage (read by the conversion gate and the lead-status colour lookup).
    pipeline_stages: [{ id: STAGE, name: "Sold", color: "#22c55e", convert_to_client: true, pipeline_type: "lead", order: 1 }],
    ...(master === undefined ? {} : { campaign_leads: [{ ...LEAD_ROW, lead: master }] }),
  };
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
  render(
    <MemoryRouter initialEntries={[`/dialer?campaign=${CAMP}`]}>
      <QueryClientProvider client={qc}>
        <ContactCallerRoutingContext.Provider value={campaignRouting}><DialerPage /></ContactCallerRoutingContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  await screen.findByRole("button", { name: /^call back$/i }, { timeout: 8000 });
}

function pickDisposition(name: RegExp) {
  fireEvent.click(screen.getByRole("button", { name }));
}
function fillCallback(ymd: string, time: string) {
  const section = screen.getByText("Schedule Callback").parentElement!;
  fireEvent.change(section.querySelector('input[type="date"]')!, { target: { value: ymd } });
  fireEvent.change(screen.getByLabelText("Callback time"), { target: { value: time } });
}
function fillAppointment(ymd: string, start: string, end: string) {
  const section = screen.getByText("Schedule Appointment").parentElement!;
  fireEvent.change(section.querySelector('input[type="date"]')!, { target: { value: ymd } });
  fireEvent.change(screen.getByLabelText("Appointment start time"), { target: { value: start } });
  fireEvent.change(screen.getByLabelText("Appointment end time"), { target: { value: end } });
}
async function save(which: "Save" | "Save & Next") {
  fireEvent.click(screen.getByRole("button", { name: which === "Save" ? /^save$/i : /^save & next$/i }));
  await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith(expect.stringMatching(/saved successfully/i), expect.anything()), { timeout: 8000 });
}

const appointmentInserts = () =>
  h.writes.filter((w) => w.table === "appointments" && w.op === "insert").map((w) => w.payload as Record<string, unknown>);
const advanceCalls = () => h.rpc.filter((r) => r.name === "save_disposition_with_booking").map(r=>({...r,args:r.args.p_input as Record<string,unknown>}));
const canonicalDue = () => advanceCalls()[0]?.args.p_callback_due_at as string | undefined;

describe("authoritative disposition failure handling", () => {
  it.each(["Personal", "Team"] as const)("%s failed Save & Next retains the draft and never claims another lead", async type => {
    await mountOnLead(type);
    pickDisposition(/^call back$/i); fillCallback("2026-10-15", "2:30 PM");
    const queueReads = h.rpc.filter(r => r.name === "get_next_queue_lead").length;
    h.failAdvance = true;
    fireEvent.click(screen.getByRole("button", { name: /^save & next$/i }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("DNC persistence failed"));
    expect(h.toast.success).not.toHaveBeenCalled();
    expect(h.rpc.filter(r => r.name === "get_next_queue_lead")).toHaveLength(queueReads);
    expect(h.rpc.some(r => r.name === "release_lead_lock")).toBe(false);
    expect(screen.getByLabelText("Callback time")).toHaveValue("2:30 PM");
    expect(appointmentInserts()).toHaveLength(0);
    h.failAdvance = false;
    await save("Save & Next");
    expect(advanceCalls()[0].args.p_operation_id).toBe(advanceCalls()[1].args.p_operation_id);
  });
  it("failed Team lock release is not reported as a successful save", async () => {
    await mountOnLead("Team");
    pickDisposition(/^call back$/i); fillCallback("2026-10-15", "2:30 PM");
    h.failRelease = true;
    const queueReads = h.rpc.filter(r => r.name === "get_next_queue_lead").length;
    fireEvent.click(screen.getByRole("button", { name: /^save & next$/i }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Lead lock release was not confirmed."));
    expect(h.toast.success).not.toHaveBeenCalled();
    expect(h.rpc.filter(r => r.name === "get_next_queue_lead")).toHaveLength(queueReads);
    expect(screen.getByLabelText("Callback time")).toHaveValue("2:30 PM");
  });
  it("conversion remains gated, and a failed post-conversion save retries with the original client lineage", async () => {
    await mountOnLead(); pickDisposition(/^sold later$/i); fillCallback("2026-10-15", "2:30 PM");
    h.failAdvance = true;
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    const convert = await screen.findByRole("button", { name: /complete conversion/i });
    expect(advanceCalls()).toHaveLength(0);
    fireEvent.click(convert);
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("DNC persistence failed"));
    expect(h.toast.success).not.toHaveBeenCalled();
    h.failAdvance = false;
    await save("Save");
    expect(screen.queryByRole("button", { name: /complete conversion/i })).toBeNull();
    expect(advanceCalls().map(r => r.args.p_converted_client_id)).toEqual([CLIENT, CLIENT]);
    expect(advanceCalls()[0].args.p_operation_id).toBe(advanceCalls()[1].args.p_operation_id);
    expect(appointmentInserts()[0].contact_id).toBe(CLIENT);
  });
});

function expectSilentRefreshAfterInserts(expectedInserts: number) {
  expect(h.fetchAppointments).toHaveBeenCalledTimes(1);
  expect(h.fetchAppointments).toHaveBeenCalledWith({ silent: true });
  const lastInsert = h.events.lastIndexOf("insert:appointments");
  expect(h.events.filter((e) => e === "insert:appointments")).toHaveLength(expectedInserts);
  expect(h.events.indexOf("calendar:fetchAppointments")).toBeGreaterThan(lastInsert);
}

describe.each(["Save", "Save & Next"] as const)("Personal campaign — %s", (which) => {
  it("callback: ONE shadow insert at exactly the canonical callback instant, created_by = user_id = agent, one silent refresh", async () => {
    await mountOnLead("Personal");
    pickDisposition(/^call back$/i);
    fillCallback("2026-10-15", "2:30 PM");
    await save(which);

    expect(api.saveAppointmentSpy).not.toHaveBeenCalled();
    expect(calendar.addAppointment).not.toHaveBeenCalled();
    const inserts = appointmentInserts();
    expect(inserts).toHaveLength(1);
    const shadow = inserts[0];
    expect(shadow.title).toBe("Callback");

    // Canonical campaign callback instant (unchanged DialerPage computation) → advance_campaign_lead.
    expect(advanceCalls()).toHaveLength(1);
    const due = canonicalDue();
    expect(due).toBe(new Date(2026, 9, 15, 14, 30).toISOString());
    // THE regression: the shadow is the same absolute instant, as an offset-bearing string.
    expect(shadow.start_time).toMatch(ABSOLUTE_ISO);
    expect(shadow.start_time).toBe(due);
    expect(shadow.end_time).toBeNull();

    expect(shadow.user_id).toBe(USER);
    expect(shadow.created_by).toBe(USER);
    expect(shadow.organization_id).toBe(ORG);
    expect(shadow.contact_id).toBe(LEAD);
    expect(shadow.status).toBe("Scheduled");
    expect(shadow.type).toBe("Follow Up");

    expectSilentRefreshAfterInserts(1);
  }, 30000);

  it("appointment: ONE insert with absolute start/end instants, created_by = agent, one silent refresh", async () => {
    await mountOnLead("Personal");
    pickDisposition(/^appt set$/i);
    fillAppointment("2026-10-15", "2:30 PM", "3:00 PM");
    await save(which);

    expect(api.saveAppointmentSpy).not.toHaveBeenCalled();
    expect(calendar.addAppointment).not.toHaveBeenCalled();
    const inserts = appointmentInserts();
    expect(inserts).toHaveLength(1);
    const appt = inserts[0];
    expect(appt.start_time).toMatch(ABSOLUTE_ISO);
    expect(appt.end_time).toMatch(ABSOLUTE_ISO);
    expect(appt.start_time).toBe(new Date(2026, 9, 15, 14, 30).toISOString());
    expect(appt.end_time).toBe(new Date(2026, 9, 15, 15, 0).toISOString());
    expect(appt.user_id).toBe(USER);
    expect(appt.created_by).toBe(USER);
    expect(appt.organization_id).toBe(ORG);
    expectSilentRefreshAfterInserts(1);
  }, 30000);
});

describe("Personal campaign — other cases", () => {
  it("both schedulers on one disposition: exactly TWO intentional inserts (appointment + callback shadow), one refresh", async () => {
    await mountOnLead("Personal");
    pickDisposition(/^both sched$/i);
    fillAppointment("2026-10-15", "10:00 AM", "10:30 AM");
    fillCallback("2026-10-16", "9:15 AM");
    await save("Save");

    expect(api.saveAppointmentSpy).not.toHaveBeenCalled();
    expect(calendar.addAppointment).not.toHaveBeenCalled();
    const inserts = appointmentInserts();
    expect(inserts).toHaveLength(2);
    const shadow = inserts.find((p) => p.title === "Callback")!;
    const appt = inserts.find((p) => p.title !== "Callback")!;
    expect(appt.start_time).toBe(new Date(2026, 9, 15, 10, 0).toISOString());
    expect(shadow.start_time).toMatch(ABSOLUTE_ISO);
    expect(shadow.start_time).toBe(canonicalDue());
    expect(shadow.start_time).toBe(new Date(2026, 9, 16, 9, 15).toISOString());
    for (const p of inserts) {
      expect(p.created_by).toBe(USER);
      expect(p.user_id).toBe(USER);
    }
    expectSilentRefreshAfterInserts(2);
  }, 30000);

  it("a failed booking keeps the disposition draft and commits no partial scheduling", async () => {
    h.failAppointmentInsert=true;await mountOnLead("Personal");pickDisposition(/^call back$/i);fillCallback("2026-10-15","2:30 PM");
    fireEvent.click(screen.getByRole("button",{name:/^save$/i}));
    await waitFor(()=>expect(h.toast.error).toHaveBeenCalledWith("boom:appointments"));
    expect(h.toast.success).not.toHaveBeenCalled();expect(appointmentInserts()).toHaveLength(0);
    expect(h.fetchAppointments).not.toHaveBeenCalled();expect(screen.getByLabelText("Callback time")).toHaveValue("2:30 PM");
    h.failAppointmentInsert=false;await save("Save");expect(appointmentInserts()).toHaveLength(1);
    expect(advanceCalls()[0].args.p_operation_id).toBe(advanceCalls()[1].args.p_operation_id);
  });

  it("conversion path: the shadow attaches to the NEW client id, still one insert at the canonical instant", async () => {
    await mountOnLead("Personal");
    pickDisposition(/^sold later$/i);
    fillCallback("2026-10-15", "2:30 PM");
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /complete conversion \(test\)/i }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Call saved successfully", expect.anything()), { timeout: 8000 });

    const inserts = appointmentInserts();
    expect(inserts).toHaveLength(1);
    expect(inserts[0].contact_id).toBe(CLIENT);
    expect(inserts[0].start_time).toBe(canonicalDue());
    expect(inserts[0].created_by).toBe(USER);
    expect(calendar.addAppointment).not.toHaveBeenCalled();
    expectSilentRefreshAfterInserts(1);
  }, 30000);
});

describe("Dialer Policies Sold by agent-local Sold Date", () => {
  const policiesSold = () => screen.getByText("Policies Sold").nextElementSibling?.textContent;
  const statsCalls = () => h.rpc.filter((r) => r.name === "get_trusted_today_dialer_stats_v2");
  it.each([
    [0, "a sale entered today but sold on an earlier date"],
    [1, "a sale whose Sold Date is today"],
  ] as const)("conversion shows the server total %i (%s), never a local +1", async (serverTotal, _case) => {
    await mountOnLead("Personal");
    await waitFor(() => expect(policiesSold()).toBe("0"));
    pickDisposition(/^sold later$/i);
    fillCallback("2026-10-15", "2:30 PM");
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    const convert = await screen.findByRole("button", { name: /complete conversion \(test\)/i });
    h.trustedPolicies = serverTotal;
    const before = statsCalls().length;
    fireEvent.click(convert);
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Call saved successfully", expect.anything()), { timeout: 8000 });
    // The save re-reads the server total at once; no local increment is added on top of it.
    await waitFor(() => expect(statsCalls().length).toBeGreaterThan(before));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(policiesSold()).toBe(String(serverTotal));
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    for (const { args } of statsCalls()) {
      expect(args.p_sale_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(args.p_sale_date).toBe(formatInTimeZone(new Date(String(args.p_start)), zone, "yyyy-MM-dd"));
    }
    expect(h.rpc.some((r) => r.name === "get_trusted_today_dialer_stats")).toBe(false);
  }, 30000);
});

describe("Team/Open campaign (lock mode)", () => {
  it("Save & Next callback: ONE shadow insert at exactly the canonical callback instant, one refresh, lock released", async () => {
    await mountOnLead("Team");
    pickDisposition(/^call back$/i);
    fillCallback("2026-10-15", "2:30 PM");
    await save("Save & Next");

    expect(api.saveAppointmentSpy).not.toHaveBeenCalled();
    expect(calendar.addAppointment).not.toHaveBeenCalled();
    const inserts = appointmentInserts();
    expect(inserts).toHaveLength(1);
    expect(inserts[0].start_time).toMatch(ABSOLUTE_ISO);
    expect(advanceCalls()).toHaveLength(1);
    expect(inserts[0].start_time).toBe(canonicalDue());
    expect(inserts[0].created_by).toBe(USER);
    expect(inserts[0].user_id).toBe(USER);
    expectSilentRefreshAfterInserts(1);
    // Team/Open lifecycle continues exactly as before: the lock is released and the next lead requested.
    expect(advanceCalls()[0].args.p_release_lock).toBe(true);
    expect(h.rpc.some((r) => r.name === "release_lead_lock")).toBe(false);
  }, 30000);
});

const AUTHORIZED_MASTER = {
  id: LEAD, organization_id: ORG, user_id: USER,
  notes: "Ask about the imported coverage goal",
  custom_fields: { CoverageGoal: "Final expense", Smoker: false, Empty: "", __agentflow: "private" },
};

describe("Team lead details with the existing lock lifecycle", () => {
  it("shows the authorized master fields before calling while Edit and Sold/Convert stay gated", async () => {
    await mountOnLead("Team", AUTHORIZED_MASTER);
    const grid = await screen.findByTestId("team-open-lead-details");
    expect(within(grid).getByText("Final expense")).toBeInTheDocument();
    expect(within(grid).getByText("No")).toBeInTheDocument();
    expect(within(grid).getByText(AUTHORIZED_MASTER.notes)).toBeInTheDocument();
    expect(within(grid).queryByText("Empty")).toBeNull();
    expect(grid.textContent).not.toContain("__agentflow");
    expect(stable.twilio.makeCall).not.toHaveBeenCalled();
    expect(h.rpc.filter((r) => r.name === "get_next_queue_lead")).toHaveLength(1);
    expect(screen.getByTitle(/Editing is available once this lead is connected/)).toBeDisabled();
    pickDisposition(/^sold later$/i);
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith(
      expect.stringMatching(/isn't the one you dialled under your current lock/), expect.anything(),
    ));
    expect(screen.queryByRole("button", { name: /complete conversion/i })).toBeNull();
    expect(h.writes.filter((w) => ["calls", "appointments", "leads", "campaign_leads"].includes(w.table))).toEqual([]);
    expect(h.rpc.filter((r) => ["claim_lead", "save_disposition_with_booking", "release_lead_lock"].includes(r.name))).toEqual([]);
    expect(screen.getByTestId("team-open-lead-details")).toBeInTheDocument();
  }, 30000);

  it("shows the campaign copy and an access notice when the master row is RLS-hidden", async () => {
    await mountOnLead("Team", null);
    const grid = await screen.findByTestId("team-open-lead-details");
    expect(within(grid).getByText("Jane")).toBeInTheDocument();
    expect(within(grid).getByText(/full contact record isn't available to you yet/)).toBeInTheDocument();
    expect(within(grid).queryByText("Final expense")).toBeNull();
    expect(stable.twilio.makeCall).not.toHaveBeenCalled();
    expect(h.rpc.some((r) => r.name === "claim_lead")).toBe(false);
  }, 30000);

  it("keeps Open Pool staged before an outbound call", async () => {
    await mountOnLead("Open Pool", AUTHORIZED_MASTER);
    await waitFor(() => expect(h.rpc.some((r) => r.name === "get_next_queue_lead")).toBe(true));
    expect(screen.queryByTestId("team-open-lead-details")).toBeNull();
    expect(screen.queryByText("Final expense")).toBeNull();
    expect(stable.twilio.makeCall).not.toHaveBeenCalled();
  }, 30000);

  it("keeps Personal on its existing full card without acquiring a Team lock", async () => {
    await mountOnLead("Personal");
    expect(await screen.findByText("Jane")).toBeInTheDocument();
    expect(screen.queryByTestId("team-open-lead-details")).toBeNull();
    expect(h.rpc.some((r) => r.name === "get_next_queue_lead")).toBe(false);
  }, 30000);

  it.each(["owned", "error"] as const)("renews the same queue-row lock every 30 seconds and keeps details on %s", async (renewal) => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    h.renewal = renewal;
    await mountOnLead("Team", AUTHORIZED_MASTER);
    await screen.findByTestId("team-open-lead-details");
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(h.rpc.filter((r) => r.name === "renew_lead_lock")).toEqual([
      { name: "renew_lead_lock", args: { p_campaign_lead_id: CL } },
    ]);
    expect(screen.getByTestId("team-open-lead-details")).toBeInTheDocument();
    expect(h.rpc.some((r) => r.name === "release_lead_lock" || r.name === "claim_lead")).toBe(false);
  }, 30000);

  it("masks on definitive lock loss and requests the next lead through the existing queue RPC", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    await mountOnLead("Team", AUTHORIZED_MASTER);
    await screen.findByTestId("team-open-lead-details");
    h.renewal = "lost"; h.emptyQueue = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    await waitFor(() => expect(screen.queryByTestId("team-open-lead-details")).toBeNull());
    expect(h.rpc.filter((r) => r.name === "get_next_queue_lead")).toHaveLength(2);
    expect(h.rpc.some((r) => r.name === "claim_lead" || r.name === "save_disposition_with_booking")).toBe(false);
  }, 30000);

  it("a lost lock masks details but retains an unsaved disposition without loading another lead", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    await mountOnLead("Team", AUTHORIZED_MASTER);
    await screen.findByTestId("team-open-lead-details");
    pickDisposition(/^call back$/i);
    fillCallback("2026-10-15", "2:30 PM");
    h.renewal = "lost";
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    await waitFor(() => expect(screen.queryByTestId("team-open-lead-details")).toBeNull());
    expect(h.rpc.filter((r) => r.name === "get_next_queue_lead")).toHaveLength(1);
    expect(screen.getByLabelText("Callback time")).toHaveValue("2:30 PM");
    expect(screen.getByRole("button", { name: /^call$/i })).toBeDisabled();
    expect(screen.getByText(/Lead lock is not confirmed/)).toBeInTheDocument();
    expect(advanceCalls()).toHaveLength(0);
    expect(h.toast.success).not.toHaveBeenCalled();
  }, 30000);

  it("Skip keeps per-agent suppression and release-before-next without incrementing attempts", async () => {
    await mountOnLead("Team", AUTHORIZED_MASTER);
    await screen.findByTestId("team-open-lead-details");
    h.emptyQueue = true;
    fireEvent.click(screen.getByRole("button", { name: /^skip$/i }));
    await waitFor(() => expect(h.rpc.filter((r) => r.name === "get_next_queue_lead")).toHaveLength(2));
    expect(h.writes.filter((w) => w.table === "campaign_lead_agent_suppressions")).toEqual([
      { table: "campaign_lead_agent_suppressions", op: "upsert", payload: expect.objectContaining({
        organization_id: ORG, campaign_id: CAMP, campaign_lead_id: CL, agent_id: USER, reason: "skip",
      }) },
    ]);
    expect(h.rpc.filter((r) => r.name === "release_lead_lock")).toEqual([
      { name: "release_lead_lock", args: { p_campaign_lead_id: CL } },
    ]);
    expect(h.events.lastIndexOf("rpc:get_next_queue_lead")).toBeGreaterThan(h.events.indexOf("rpc:release_lead_lock"));
    expect(advanceCalls()).toHaveLength(0);
    expect(h.writes.some((w) => w.table === "campaign_leads")).toBe(false);
    expect(screen.queryByTestId("team-open-lead-details")).toBeNull();
  }, 30000);

  it("Save keeps the existing lock and the visible Team details", async () => {
    await mountOnLead("Team", AUTHORIZED_MASTER);
    await screen.findByTestId("team-open-lead-details");
    pickDisposition(/^call back$/i);
    fillCallback("2026-10-15", "2:30 PM");
    await save("Save");
    expect(advanceCalls()).toHaveLength(1);
    expect(advanceCalls()[0].args.p_release_lock).toBe(false);
    expect(h.rpc.some((r) => r.name === "release_lead_lock")).toBe(false);
    expect(h.rpc.filter((r) => r.name === "get_next_queue_lead")).toHaveLength(1);
    expect(screen.getByTestId("team-open-lead-details")).toBeInTheDocument();
  }, 30000);

  it("a failed call save retains the lock, lead, and current details without advancing", async () => {
    await mountOnLead("Team", AUTHORIZED_MASTER);
    await screen.findByTestId("team-open-lead-details");
    h.failCallWrite = true;
    pickDisposition(/^call back$/i);
    fillCallback("2026-10-15", "2:30 PM");
    fireEvent.click(screen.getByRole("button", { name: /^save & next$/i }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("boom:calls"));
    expect(advanceCalls()).toHaveLength(1);
    expect(h.rpc.some((r) => r.name === "release_lead_lock" || r.name === "claim_lead")).toBe(false);
    expect(h.rpc.filter((r) => r.name === "get_next_queue_lead")).toHaveLength(1);
    expect(screen.getByTestId("team-open-lead-details")).toBeInTheDocument();
  }, 30000);
});

describe("failure isolation", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => { unhandled.push(reason); };
  beforeEach(() => { unhandled.length = 0; process.on("unhandledRejection", onUnhandled); });
  afterEach(() => { process.off("unhandledRejection", onUnhandled); });

  const noScheduleFailureToast = () =>
    expect(h.toast.error.mock.calls.map((c) => String(c[0])).filter((m) => /may not have saved/.test(m))).toEqual([]);

  it.each(["reject", "throw", "missing"] as const)(
    "a Calendar refresh that %s never makes the saved callback look failed or blocks the save",
    async (mode) => {
      h.refreshMode = mode;
      await mountOnLead("Personal");
      pickDisposition(/^call back$/i);
      fillCallback("2026-10-15", "2:30 PM");
      await save("Save & Next");

      expect(appointmentInserts()).toHaveLength(1);
      expect(appointmentInserts()[0].start_time).toBe(canonicalDue());
      expect(advanceCalls()).toHaveLength(1);
      expect(h.writes.some((w) => w.table === "calls")).toBe(false); // Core call write belongs to the RPC.
      expect(h.toast.success).toHaveBeenCalledWith("Saved successfully", expect.anything());
      noScheduleFailureToast();
      await new Promise((r) => setTimeout(r, 20));
      expect(unhandled).toEqual([]);
    },
    30000,
  );

  it.each([false,true])("booking failure is atomic even with both schedulers: %s", async both => {
    h.failAppointmentWhen=p=>p.title!=="Callback";await mountOnLead("Personal");
    pickDisposition(both?/^both sched$/i:/^appt set$/i);fillAppointment("2026-10-15","10:00 AM","10:30 AM");
    if(both)fillCallback("2026-10-16","9:15 AM");
    fireEvent.click(screen.getByRole("button",{name:/^save$/i}));
    await waitFor(()=>expect(h.toast.error).toHaveBeenCalledWith("boom:appointments"));
    expect(appointmentInserts()).toHaveLength(0);expect(h.fetchAppointments).not.toHaveBeenCalled();
    expect(h.toast.success).not.toHaveBeenCalled();expect(calendar.addAppointment).not.toHaveBeenCalled();
  });

});


describe("P0 real Dialer page actions", () => {
  it("rapid Skip clicks persist once and resort to exactly one next contact", async () => {
    const next={...LEAD_ROW,id:"d0000000-0000-4000-8000-000000000002",lead_id:"e0000000-0000-4000-8000-000000000002",first_name:"Second"};
    h.queueRows=[LEAD_ROW,next];
    let resolve!: (v:unknown)=>void;h.advancePending=new Promise(r=>{resolve=r;});
    await mountOnLead();
    const skip=screen.getByRole("button",{name:"Skip"});
    act(()=>{fireEvent.click(skip);fireEvent.click(skip);fireEvent.click(skip);});
    await waitFor(()=>expect(h.rpc.filter(r=>r.name==="save_disposition_with_booking")).toHaveLength(1));
    expect(skip).toBeDisabled();
    await act(async()=>resolve({data:{id:CL,status:"Skipped",call_attempts:0,retry_eligible_at:"2099-01-01T00:00:00Z",disposition_version:1,replayed:false,lock_released:false,call_id:null,contact_id:LEAD,contact_type:"lead",dnc_suppressed:false},error:null}));
    await screen.findByText("Second Probe");
    expect(h.rpc.filter(r=>r.name==="save_disposition_with_booking")).toHaveLength(1);
    expect(screen.queryByText("Jane Probe")).not.toBeInTheDocument();
  });
  it("Skip and arrows cannot discard a callback draft or a failed save", async () => {
    h.queueRows=[LEAD_ROW,{...LEAD_ROW,id:"d0000000-0000-4000-8000-000000000002",first_name:"Second"}];
    await mountOnLead();pickDisposition(/^call back$/i);fillCallback("2026-11-06","2:00 PM");
    expect(screen.getByRole("button",{name:"Skip"})).toBeDisabled();
    expect(screen.getByTitle("Next Lead")).toBeDisabled();
    h.failAdvance=true;fireEvent.click(screen.getByRole("button",{name:/^Save & Next$/i}));
    await waitFor(()=>expect(h.toast.error).toHaveBeenCalledWith("DNC persistence failed"));
    fireEvent.click(screen.getByRole("button",{name:"Skip"}));
    expect(screen.getByLabelText("Callback time")).toHaveValue("2:00 PM");
    expect(screen.getByText("Jane Probe")).toBeInTheDocument();
  });
  it("shows the agency DNC reason and never starts a call to a blocked contact", async () => {
    h.contactDnc = true;
    await mountOnLead();
    await screen.findByText("This number is on the agency Do Not Call list.");
    const call = screen.getByRole("button", { name: /^Call$/ });
    expect(call).toBeDisabled();
    fireEvent.click(call);
    expect(stable.twilio.makeCall).not.toHaveBeenCalled();
  });
  it.each([false, true])("honors the email opt-out (%s) from the dialer composer", async optedOut => {
    h.emailOptOut = optedOut;
    const connections = vi.spyOn(emailSupabaseApi, "getMyConnections").mockResolvedValue([{
      id: CLIENT, provider: "google", provider_account_email: "agent@example.invalid",
      provider_account_name: null, status: "connected", last_sync_at: null, last_error: null,
      created_at: "", updated_at: "",
    }]);
    const send = vi.spyOn(emailSupabaseApi, "sendContactEmail").mockResolvedValue({ success: true });
    try {
      await mountOnLead();
      fireEvent.click(screen.getByRole("button", { name: /^email$/i }));
      fireEvent.change(screen.getByLabelText("Email subject"), { target: { value: "Your appointment" } });
      fireEvent.change(screen.getByLabelText("Email message"), { target: { value: "Friday at 2 PM" } });
      const sendButton = screen.getByTitle("Send Email");
      if (optedOut) {
        await screen.findByText("Email is blocked for this address.");
        expect(sendButton).toBeDisabled();
        fireEvent.click(sendButton);
        expect(send).not.toHaveBeenCalled();
      } else {
        await waitFor(() => expect(sendButton).toBeEnabled());
        fireEvent.click(sendButton);
        await waitFor(() => expect(send).toHaveBeenCalledWith({
          contact_id: LEAD, contact_type: "lead", to_email: LEAD_ROW.email, connection_id: CLIENT,
          subject: "Your appointment", body_text: "Friday at 2 PM",
        }));
      }
    } finally {
      connections.mockRestore();
      send.mockRestore();
    }
  });
  it("rapid Call clicks share one preflight and never write optimistic call telemetry", async () => {
    let resolve!: (v:unknown)=>void;h.sessionPending=new Promise(r=>{resolve=r;});
    stable.twilio.makeCall.mockResolvedValue("f0000000-0000-4000-8000-000000000099");
    await mountOnLead();const call=screen.getByRole("button",{name:/^Call$/});
    act(()=>{fireEvent.click(call);fireEvent.click(call);fireEvent.click(call);});
    await waitFor(()=>expect(h.rpc.filter(r=>r.name==="start_dialer_session")).toHaveLength(1));
    expect(stable.twilio.makeCall).not.toHaveBeenCalled();
    await act(async()=>resolve({data:{id:"sess-1",campaign_id:CAMP,started_at:new Date().toISOString()},error:null}));
    await waitFor(()=>expect(stable.twilio.makeCall).toHaveBeenCalledTimes(1));
    expect(h.rpc.filter(r=>Number(r.args.p_calls_made)>0)).toHaveLength(0);
  });
  it("Call shows readiness and does not dispatch while the phone is connecting", async () => {
    stable.twilio.status="connecting";await mountOnLead();
    expect(screen.getByRole("button",{name:/^Call$/})).toBeDisabled();
    expect(screen.getByText(/Phone is connecting/)).toBeInTheDocument();
    expect(stable.twilio.makeCall).not.toHaveBeenCalled();
  });
});

describe("Power Dialer From and saved numbers", () => {
  const from = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "From number" });
  const currentLabel = () => from().selectedOptions[0]?.textContent;

  beforeEach(() => {
    // The preceding lock-heartbeat tests replace intervals. Give the lead-card
    // transition a fresh frame clock here so jsdom paints the second lead.
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => window.setTimeout(() => cb(performance.now()), 16));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => window.clearTimeout(id));
    // A valid browser-wide manual number must not preselect the campaign lead's header.
    localStorage.setItem("voice_manual_caller_id", LINES[0].number);
    stable.twilio.selectedCallerNumber = LINES[0].number;
    pendingSmsStore.reset();
    pendingSmsStore.bindAuthority({ realUserId: USER, organizationId: ORG, impersonating: false });
  });
  afterEach(() => { cleanup(); pendingSmsStore.reset(); vi.unstubAllGlobals(); });

  async function expectHeader(label: RegExp) {
    await waitFor(() => {
      expect(from()).toBeEnabled();
      expect(currentLabel()).toMatch(label);
    });
    // Verify placement relative to Conversation History and the removal of the old composer strip.
    const header = screen.getByText("Conversation History").parentElement!.parentElement!;
    expect(within(header).getByLabelText("From number")).toBe(from());
    // The only remaining "Contact numbers" group is the saved assignment in lead details.
    await waitFor(() => {
      const assignment = screen.getByRole("group", { name: "Contact numbers" });
      expect(within(assignment).getByText("Assigned Number")).toBeVisible();
    });
  }
  async function expectCallFrom(number: string, contactId = LEAD, membershipId = CL) {
    const call = screen.getByRole("button", { name: /^Call$/ });
    await waitFor(() => expect(call).toBeEnabled());
    fireEvent.click(call);
    await waitFor(() => expect(stable.twilio.makeCall).toHaveBeenCalledWith(
      LEAD_ROW.phone, number, expect.objectContaining({ contactId, campaignId: CAMP, campaignLeadId: membershipId }),
    ));
  }
  async function sendTestText() {
    const transport = vi.fn<typeof fetch>();
    transport.mockResolvedValueOnce(new Response(JSON.stringify({ error: "fixture_rejection" }), { status: 400 }));
    vi.stubGlobal("fetch", transport);
    fireEvent.change(screen.getByLabelText("SMS message"), { target: { value: "Synthetic test message" } });
    const send = screen.getByTitle("Send SMS");
    await waitFor(() => expect(send).toBeEnabled());
    fireEvent.click(send);
    await waitFor(() => expect(transport).toHaveBeenCalledTimes(1));
    const [url, init] = transport.mock.calls[0];
    expect(url).toMatch(/\/functions\/v1\/twilio-sms$/);
    return JSON.parse(String(init?.body));
  }

  it("shows AI in the header; automatic voice and SMS independently resolve their eligible numbers", async () => {
    await mountOnLead();
    await expectHeader(/AI Local Presence/);
    expect(screen.getByText("Not assigned")).toBeVisible();
    expect(stable.twilio.makeCall).not.toHaveBeenCalled();
    expect(h.rpc).toContainEqual({ name: "preview_contact_numbers", args: { p_contact: LEAD, p_type: "lead", p_campaign: CAMP } });
    const sms = await sendTestText();
    expect(sms).toMatchObject({ contact_id: LEAD, from: LINES[0].number, expected_sender_id: LINES[0].id });
    expect(sms.body).toBe("Synthetic test message");
    expect(sms).not.toHaveProperty("manual_v2");
    expect(sms.first_use).toBeUndefined();
    expect(sms.override_sender_id).toBeUndefined();
    await expectCallFrom(LINES[1].number);
  });
  it("selects a named line without confirmation and sends that agency line as ordinary first use", async () => {
    await mountOnLead();
    await expectHeader(/AI Local Presence/);
    const namedOption = within(from()).getByRole("option", { name: /Phoenix, AZ/i }) as HTMLOptionElement;
    fireEvent.change(from(), { target: { value: namedOption.value } });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Not assigned")).toBeVisible();
    const sms = await sendTestText();
    expect(sms).toMatchObject({ contact_id: LEAD, first_use: { sender_id: LINES[1].id, generation: 3, body: "Synthetic test message" } });
    expect(sms.override_sender_id).toBeUndefined();
    expect(h.rpc.some(req => req.name === "change_contact_number")).toBe(false);
  });
  it("uses the manual caller on one lead, then resets to AI when the next lead loads", async () => {
    localStorage.setItem("voice_manual_caller_id", LINES[1].number);
    stable.twilio.selectedCallerNumber = LINES[1].number;
    const next = {
      ...LEAD_ROW, id: "d0000000-0000-4000-8000-000000000002",
      lead_id: "e0000000-0000-4000-8000-000000000002", first_name: "Second",
    };
    h.queueRows = [LEAD_ROW, next];
    await mountOnLead();
    await expectHeader(/AI Local Presence/);
    fireEvent.change(from(), { target: { value: LINES[0].id } });
    await expectCallFrom(LINES[0].number);
    expect(localStorage.getItem("voice_manual_caller_id")).toBe(LINES[1].number);
    fireEvent.click(screen.getByTitle("Next Lead"));
    await screen.findByText("Second Probe");
    await expectHeader(/AI Local Presence/);
    await expectCallFrom(LINES[1].number, next.lead_id, next.id);
    expect(localStorage.getItem("voice_manual_caller_id")).toBe(LINES[1].number);
  });
  it("shows separate saved numbers and actually uses the saved voice and SMS lines", async () => {
    h.numberPreview = contactPreview(true);
    await mountOnLead();
    await expectHeader(/Saved numbers/i);
    const detail = screen.getByRole("group", { name: "Contact numbers" });
    expect(within(detail).getByText("Calls").parentElement).toHaveTextContent(/303.*555.*0148/);
    expect(within(detail).getByText("Texts").parentElement).toHaveTextContent(/602.*555.*0132/);
    const sms = await sendTestText();
    expect(sms).toMatchObject({ contact_id: LEAD, from: LINES[1].number, expected_sender_id: LINES[1].id });
    expect(sms.override_sender_id).toBeUndefined();
    await expectCallFrom(LINES[0].number);
  });
  it("cancels a pending call if the agent changes From during preflight", async () => {
    let authorize!: (value: unknown) => void;
    h.sessionPending = new Promise(resolve => { authorize = resolve; });
    await mountOnLead();
    await expectHeader(/AI Local Presence/);
    const call = screen.getByRole("button", { name: /^Call$/ });
    await waitFor(() => expect(call).toBeEnabled());
    fireEvent.click(call);
    await waitFor(() => expect(h.rpc.some(req => req.name === "start_dialer_session")).toBe(true));
    fireEvent.change(from(), { target: { value: LINES[0].id } });
    expect(from()).toHaveValue(LINES[0].id);
    await act(async () => authorize({ data: { id:"session", campaign_id: CAMP, started_at: new Date().toISOString() }, error: null }));
    await waitFor(() => expect(call).toBeEnabled());
    expect(stable.twilio.makeCall).not.toHaveBeenCalled();
    expect(h.writes.some(write => write.table === "calls")).toBe(false);
  });
  it("blocks both actions when the current lead's number preview fails", async () => {
    h.numberPreview = null;
    await mountOnLead();
    await waitFor(() => expect(h.rpc.some(req => req.name === "preview_contact_numbers")).toBe(true));
    fireEvent.change(screen.getByLabelText("SMS message"), { target: { value: "Should stay unsent" } });
    expect(from()).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Call$/ })).toBeDisabled();
    expect(screen.getByTitle("Send SMS")).toBeDisabled();
    expect(stable.twilio.makeCall).not.toHaveBeenCalled();
  });
  it("waits for the live dialable campaign list before using cached calling or texting settings", async () => {
    const cacheKey = `af:dialer:campaigns:v1:${ORG}:${USER}`;
    localStorage.setItem(cacheKey, JSON.stringify([{
      id: CAMP, name: "Mine", type: "Personal", status: "Active", user_id: USER,
      assigned_agent_ids: [USER], created_by: USER, local_presence_enabled: true, number_group_id: null,
    }]));
    h.localPresence = false;
    h.campaignGroupId = "a5555555-0000-4000-8000-000000000005";
    let finishCampaignRead!: () => void;
    h.campaignListPending = new Promise(resolve => { finishCampaignRead = resolve; });
    await mountOnLead();
    await waitFor(() => expect(h.rpc.some(req => req.name === "preview_contact_numbers")).toBe(true));
    fireEvent.change(screen.getByLabelText("SMS message"), { target: { value: "Synthetic draft" } });
    expect(from()).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Call$/ })).toBeDisabled();
    expect(screen.getByTitle("Send SMS")).toBeDisabled();
    expect(campaignRouting.resolveContactLocalCaller).not.toHaveBeenCalled();

    await act(async () => { finishCampaignRead(); });
    await expectHeader(/Campaign rotation/i);
    expect(screen.getByTitle("Send SMS")).toBeEnabled();
    await expectCallFrom(LINES[0].number);
    expect(campaignRouting.resolveContactLocalCaller).toHaveBeenCalledWith(LEAD_ROW.phone, expect.any(Array),
      { groupId: h.campaignGroupId, localPresenceEnabled: false });
  });
  it("honors campaign rotation when Local Presence is off, including with a browser-wide manual number", async () => {
    h.localPresence = false;
    localStorage.setItem("voice_manual_caller_id", LINES[1].number);
    stable.twilio.selectedCallerNumber = LINES[1].number;
    await mountOnLead();
    await expectHeader(/Campaign rotation/i);
    expect(within(from()).queryByRole("option", { name: "AI Local Presence" })).toBeNull();
    await expectCallFrom(LINES[0].number);
    expect(campaignRouting.resolveContactLocalCaller).toHaveBeenCalledWith(LEAD_ROW.phone, expect.any(Array),
      expect.objectContaining({ localPresenceEnabled: false }));
  });
});
