import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { toast } from "sonner";
import InboundRoutingManager from "@/components/settings/InboundRoutingManager";

const db = vi.hoisted(() => ({
  engine: "v2" as "v2" | "legacy", org: "org-1", fail: false, failLoad: false, missingSettings: false, unconfiguredWeek: false, legacyGreeting: false,
  writes: [] as Array<{ table: string; payload: Record<string, unknown> }>,
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/hooks/useOrganization", () => ({ useOrganization: () => ({ organizationId: db.org }) }));
vi.mock("@/lib/agentAvailability", () => ({ announceRoutingEngine: vi.fn() }));
vi.mock("@/components/settings/inbound-routing/FallbackChainSection", () => ({ FallbackChainSection: () => <div>Fallback chain</div> }));
vi.mock("@/integrations/supabase/client", () => {
  const route = () => ({ id: "rt-1", routing_engine: db.engine, routing_mode: "assigned", auto_create_lead: true,
    after_hours_sms_enabled: false, after_hours_sms: "", voicemail_enabled: true, fallback_action: db.legacyGreeting ? "forward" : "voicemail",
    voicemail_greeting_text: db.legacyGreeting ? "" : "Hi", voicemail_greeting_url: "", forwarding_number: db.legacyGreeting ? "+12025550140" : "", inbound_fallback_chain: ["last_agent"],
    inbound_group_agent_ids: ["a1"], browser_ring_seconds: 20, mobile_ring_seconds: 20, voicemail_retention_days: 30 });
  const builder = (table: string) => {
    let write: Record<string, unknown> | undefined;
    let op: string;
    const result = () => {
      if (write && db.missingSettings && op === "insert") return { data: null, error: { code: "23505" } };
      if (write && db.fail || !write && db.failLoad) return { data: null, error: { message: "Failed" } };
      if (write) return { data: table === "business_hours" ? write : { ...route(), ...write, ...(db.missingSettings && !("routing_mode" in write) ? { routing_mode: "round_robin" } : {}) }, error: null };
      if (table === "inbound_routing_settings") return { data: db.missingSettings ? null : route(), error: null };
      if (table === "profiles") return { data: [{ id: "a1", first_name: "Agent", status: "Active", twilio_client_identity: "agent-a1" }], error: null };
      if (table === "business_hours") return { data: db.unconfiguredWeek ? [] : [{ id: "day-1", day_of_week: 1, is_open: true, open_time: "09:00", close_time: "17:00" }], error: null };
      return { data: [], count: 0, error: null };
    };
    const b: Record<string, unknown> = {};
    const self = () => b;
    b.select = b.eq = b.order = self;
    for (const action of ["upsert", "update", "insert"]) b[action] = (payload: Record<string, unknown>) => {
      write = payload; op = action; db.writes.push({ table, payload }); return b;
    };
    b.maybeSingle = async () => result();
    b.then = (resolve: (v: unknown) => void) => resolve(result());
    return b;
  };
  return { supabase: { from: builder } };
});

beforeEach(() => { db.engine = "v2"; db.org = "org-1"; db.writes = []; db.fail = db.failLoad = db.missingSettings = db.unconfiguredWeek = db.legacyGreeting = false; vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function openForms() {
  await screen.findByText("Who rings?");
  await screen.findByText("Advanced routing");
  for (const name of [/Inbound group & ring times/, /^Business hours$/, /Call handling & voicemail/]) {
    fireEvent.click(screen.getByText(name, { selector: "summary" }));
  }
}
const edit = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const lastWrite = () => db.writes[db.writes.length - 1];

describe("Inbound routing editors", () => {
  it("shows the active route first and puts inactive legacy fields under Advanced", async () => {
    render(<InboundRoutingManager />);
    await openForms();
    const advanced = screen.getByText("Advanced routing").closest("details")!;
    expect(advanced.open).toBe(false);
    expect(advanced.contains(screen.getByTestId("legacy-controls-retired"))).toBe(true);
    expect((screen.getByTestId("legacy-routing-controls") as HTMLFieldSetElement).disabled).toBe(true);
    expect(screen.getByText("Unassigned callers")).toBeTruthy();
    edit(screen.getByLabelText("Agency voicemail greeting"), "Thanks for calling.");
    fireEvent.click(screen.getByRole("button", { name: "Save call handling" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Call handling saved."));
    expect(lastWrite().payload).toEqual({ voicemail_greeting_text: "Thanks for calling.", updated_at: expect.any(String) });
    expect(db.writes).toHaveLength(1);
  });

  it("saves only lead creation when a v2 agency has a blank greeting from legacy forwarding", async () => {
    db.legacyGreeting = true;
    render(<InboundRoutingManager />); await openForms();
    fireEvent.click(screen.getByRole("switch", { name: "Create a lead for unmatched callers" }));
    fireEvent.click(screen.getByRole("button", { name: "Save call handling" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Call handling saved."));
    expect(db.writes).toEqual([{ table: "inbound_routing_settings", payload: { auto_create_lead: false, updated_at: expect.any(String) } }]);
  });

  it("saves hours, group timing and greeting independently without replacing another open draft", async () => {
    render(<InboundRoutingManager />);
    await openForms();
    const ring = screen.getByLabelText(/browser ring/i) as HTMLInputElement;
    const greeting = screen.getByLabelText("Agency voicemail greeting") as HTMLTextAreaElement;
    edit(ring, "25"); edit(greeting, "Draft greeting"); edit(screen.getByLabelText("Monday opening time"), "10:00");
    fireEvent.click(screen.getByRole("button", { name: "Save business hours" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Business hours saved."));
    expect(lastWrite().table).toBe("business_hours"); expect(ring.value).toBe("25"); expect(greeting.value).toBe("Draft greeting");
    fireEvent.click(screen.getByRole("button", { name: "Save group and ring times" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Inbound group and ring times saved."));
    expect(lastWrite().payload).toEqual({ browser_ring_seconds: 25, updated_at: expect.any(String) });
    expect(greeting.value).toBe("Draft greeting");
    expect((screen.getByRole("button", { name: "Save call handling" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("keeps a failed draft for retry and drops it when a different agency opens", async () => {
    const page = render(<InboundRoutingManager />); await openForms(); db.fail = true;
    const field = screen.getByLabelText("Agency voicemail greeting") as HTMLTextAreaElement;
    edit(field, "Draft"); fireEvent.click(screen.getByRole("button", { name: "Save call handling" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled()); expect(field.value).toBe("Draft");
    db.org = "org-2"; page.rerender(<InboundRoutingManager />); await openForms();
    expect((screen.getByLabelText("Agency voicemail greeting") as HTMLTextAreaElement).value).toBe("Hi");
    expect((screen.getByRole("button", { name: "Save call handling" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("keeps legacy strategies editable for an agency on legacy routing", async () => {
    db.engine = "legacy"; render(<InboundRoutingManager />); await openForms();
    expect(screen.queryByTestId("legacy-controls-retired")).toBeNull();
    expect((screen.getByTestId("legacy-routing-controls") as HTMLFieldSetElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("radio", { name: "Ring all" }));
    fireEvent.click(screen.getByRole("button", { name: "Save call handling" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Call handling saved."));
    expect(lastWrite().payload).toEqual({ routing_mode: "all-ring", updated_at: expect.any(String) });
  });

  it("recovers a first-time call handling edit when group provisioning concurrently creates the row", async () => {
    db.engine = "legacy"; db.missingSettings = true; render(<InboundRoutingManager />); await openForms();
    edit(screen.getByLabelText("Voicemail greeting"), "New agency greeting");
    fireEvent.click(screen.getByRole("button", { name: "Save call handling" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Call handling saved."));
    expect(db.writes).toHaveLength(2);
    expect(lastWrite().payload).toEqual({ voicemail_greeting_text: "New agency greeting", updated_at: expect.any(String) });
    expect(screen.getByRole("radio", { name: "Round robin" }).getAttribute("aria-checked")).toBe("true");
  });

  it("leaves missing weekdays closed in a partial schedule and writes only the edited day", async () => {
    vi.stubGlobal("crypto", webcrypto);
    render(<InboundRoutingManager />); await openForms();
    const tuesday = screen.getByRole("switch", { name: "Tuesday open" });
    expect(tuesday.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(tuesday);
    fireEvent.click(screen.getByRole("button", { name: "Save business hours" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Business hours saved."));
    expect(lastWrite().payload).toEqual([expect.objectContaining({ day_of_week: 2, is_open: true, organization_id: "org-1" })]);
  });

  it("keeps first-time hours explicitly unsaved and reuses the same day IDs on retry", async () => {
    vi.stubGlobal("crypto", webcrypto);
    db.unconfiguredWeek = true; render(<InboundRoutingManager />); await openForms();
    expect(screen.getByText(/suggested office hours/i)).toBeTruthy();
    db.fail = true;
    fireEvent.click(screen.getByRole("button", { name: "Save business hours" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    const original = lastWrite().payload; expect(original).toHaveLength(7);
    db.fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Save business hours" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Business hours saved."));
    expect(lastWrite().payload).toEqual(original);
    expect(screen.queryByText(/suggested office hours/i)).toBeNull();
  });

  it("offers a retry after a failed initial load and keeps save controls unavailable", async () => {
    db.failLoad = true; render(<InboundRoutingManager />);
    await screen.findByRole("alert"); expect(screen.queryByText("Save business hours")).toBeNull();
    db.failLoad = false; fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await openForms(); expect(db.writes).toHaveLength(0);
  });
});
