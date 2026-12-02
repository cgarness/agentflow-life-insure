import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { NumberRoutingDialog } from "../NumberRoutingDialog";
import type { PhoneNumberRow } from "../NumberManagementSection";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
const org = "11111111-1111-4111-8111-111111111111";
const number: PhoneNumberRow = { id: "22222222-2222-4222-8222-222222222222", phone_number: "+13035550142", friendly_name: "Denver, CO",
  status: "active", area_code: "303", assigned_to: null, is_default: false, spam_status: null, spam_score: null, spam_checked_at: null };
const update = vi.fn();
const close = vi.fn();
const nav = vi.fn();
let mode: "legacy" | "v2" | null, room: boolean, fail: boolean, writtenId: string | null;
const records: Array<{ table: string; filters: Record<string, string>; values?: Record<string, unknown> }> = [];
const mount = () => render(<NumberRoutingDialog open organizationId={org} phoneNumber={number} onOpenChange={close} onUpdate={update} onAgencyRouting={nav} />);

beforeEach(() => {
  vi.clearAllMocks(); records.length = 0; mode = "v2"; room = false; fail = false; writtenId = number.id;
  from.mockImplementation((table: string) => {
    const record: (typeof records)[number] = { table, filters: {} };
    const query = {
      select() { return query; },
      eq(column: string, value: string) { record.filters[column] = value; return query; },
      update(values: Record<string, unknown>) { record.values = values; return query; },
      maybeSingle() {
        records.push(record);
        if (record.values) return Promise.resolve({ data: writtenId === null ? null : { id: writtenId }, error: null });
        const data = table === "phone_numbers" ? { id: number.id, inbounds_only: room } : mode ? { routing_engine: mode } : null;
        return Promise.resolve(fail ? { data: null, error: { message: "unavailable" } } : { data, error: null });
      },
    };
    return query;
  });
});
afterEach(cleanup);

describe("number-specific call routing", () => {
  it("keeps v2 strategy controls out of the editor and saves only the active greeting", async () => {
    mount();
    expect(screen.queryByText("Routing Strategy")).toBeNull();
    const field = await screen.findByRole("textbox", { name: "Initial voicemail greeting" });
    fireEvent.change(field, { target: { value: "Please leave a message." } });
    fireEvent.click(screen.getByRole("button", { name: "Save greeting" }));
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
    const writes = records.filter(r => r.values);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toEqual({ table: "phone_numbers", filters: { id: number.id, organization_id: org },
      values: { voicemail_greeting_text: "Please leave a message.", updated_at: expect.any(String) } });
    expect(records.every(r => r.filters.organization_id === org)).toBe(true);
  });
  it("offers legacy overrides only after a verified legacy configuration and blocks a save after a mode change", async () => {
    mode = null;
    mount();
    await screen.findByText("Routing Strategy");
    mode = "v2";
    fireEvent.click(screen.getByRole("button", { name: "Save Configuration" }));
    await screen.findByRole("textbox", { name: "Initial voicemail greeting" });
    expect(records.some(r => r.values)).toBe(false);
  });
  it.each([null, "unexpected-number-id"])("keeps the legacy editor open for an unconfirmed update (%s) and allows a verified retry", async receipt => {
    mode = "legacy"; writtenId = receipt; mount();
    const save = await screen.findByRole("button", { name: "Save Configuration" });
    fireEvent.click(save);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(save).toBeEnabled();

    writtenId = number.id; fireEvent.click(save);
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
    expect(close).toHaveBeenCalledWith(false);
    expect(toast.success).toHaveBeenCalledWith("Number configuration saved");
    const writes = records.filter(r => r.values);
    expect(writes).toHaveLength(2);
    expect(writes[1].filters).toEqual({ id: number.id, organization_id: org });
  });
  it("preserves the greeting draft when a save-time read temporarily fails", async () => {
    mount();
    const field = await screen.findByRole("textbox", { name: "Initial voicemail greeting" });
    fireEvent.change(field, { target: { value: "Call me back." } });
    fail = true; fireEvent.click(screen.getByRole("button", { name: "Save greeting" }));
    await screen.findByRole("alert");
    expect(field).toHaveValue("Call me back.");
    expect(records.some(r => r.values)).toBe(false);
    fail = false; fireEvent.click(screen.getByRole("button", { name: "Save greeting" }));
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
  });
  it("recognizes an Inbounds-only number even in a legacy agency", async () => {
    mode = "legacy"; room = true; mount();
    await screen.findByText("This number rings the Inbounds room.");
    expect(screen.queryByText("Routing Strategy")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open call routing" }));
    expect(nav).toHaveBeenCalledOnce();
  });
  it("offers retry on failed reads without enabling an editor", async () => {
    fail = true; mount();
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: /Save/ })).toBeNull();
    fail = false; mode = "legacy"; fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Routing Strategy");
    expect(records.some(r => r.values)).toBe(false);
  });
});
