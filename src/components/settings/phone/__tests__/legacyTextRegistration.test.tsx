import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { PurchaseScope } from "@/lib/phone-number-purchase";
import { confirmedLegacyRegistrations, useLegacyTextRegistration } from "../useLegacyTextRegistration";
import type { NumberSetupRow } from "../useNumberSetupStatus";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
const line = { id: "denver", phone_number: "+13035550123", status: "active", assignment_type: "agency", inbounds_only: false };
const scope: PurchaseScope = { actor_id: "actor", organization_id: "org", view_as: false };
const candidate = { id: line.id, phone: line.phone_number };
const now = Date.parse("2026-12-02T20:00:00Z");
function overview(at: number) {
  const checked = new Date(at - 60_000).toISOString();
  return {
    account_enabled: true, sms_enforced: true,
    registration: { is_test: false, brand_status: "APPROVED", identity_status: "VERIFIED", campaign_status: "VERIFIED",
      sync_error: null as string | null, last_synced_at: checked, operation_pending: false },
    phones: [line],
    numbers: [{ phone_number_id: line.id, status: "registered", pool_member: true, checked_at: checked, event_at: checked, failure_reason: null }],
  };
}
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
beforeEach(() => { invoke.mockReset(); });
afterEach(() => { cleanup(); client.clear(); });

describe("legacy carrier registration", () => {
  it("requires recent confirmed agency and number evidence for the same active local number", () => {
    const data = overview(now), reg = data.registration, sender = data.numbers[0];
    expect(confirmedLegacyRegistrations(data, [candidate], now).map(row => row.id)).toEqual([line.id]);
    const expired = new Date(now - 86_400_000).toISOString();
    const invalid = [
      { ...data, account_enabled: false }, { ...data, sms_enforced: false },
      ...[{ is_test: true }, { brand_status: "PENDING" }, { campaign_status: "FAILED" }, { identity_status: null },
        { operation_pending: true }, { sync_error: "failed" }, { last_synced_at: expired }]
        .map(change => ({ ...data, registration: { ...reg, ...change } })),
      ...[{ pool_member: false }, { checked_at: expired }, { checked_at: "invalid" }, { event_at: null },
        { event_at: "2100-01-01T00:00:00Z" }, { status: "pending_deregistration" }, { phone_number_id: "other" }]
        .map(change => ({ ...data, numbers: [{ ...sender, ...change }] })),
      ...[{ phone_number: "+13035550999" }, { id: "another" }, { status: "released" }, { assignment_type: "personal" }]
        .map(change => ({ ...data, phones: [{ ...line, ...change }] })),
      { ...data, numbers: [sender, sender] },
    ];
    for (const value of invalid) expect(confirmedLegacyRegistrations(value, [candidate], now)).toEqual([]);
  });

  it("fetches once for untracked eligible lines only and removes registration on failed refresh or scope loss", async () => {
    const ok = () => ({ data: overview(Date.now()), error: null });
    invoke.mockResolvedValue(ok());
    const rows = new Map<string, NumberSetupRow>();
    const hook = renderHook(({ auth, items, receipts }: { auth: PurchaseScope | null; items: typeof line[]; receipts?: Map<string, NumberSetupRow> }) =>
      useLegacyTextRegistration(auth, items, receipts), { wrapper, initialProps: { auth: null, items: [line], receipts: rows } });
    hook.rerender({ auth: scope, items: [line], receipts: undefined });
    hook.rerender({ auth: scope, items: [{ ...line, assignment_type: "personal" }, { ...line, id: "room", inbounds_only: true },
      { ...line, id: "toll", phone_number: "(800) 555-0173" }, { ...line, id: "released", status: "released" }], receipts: rows });
    hook.rerender({ auth: scope, items: [line], receipts: new Map([[line.id, {} as NumberSetupRow]]) });
    expect(invoke).not.toHaveBeenCalled();

    hook.rerender({ auth: scope, items: [line], receipts: rows });
    await waitFor(() => expect(hook.result.current.has(line.id)).toBe(true));
    expect(invoke).toHaveBeenCalledExactlyOnceWith("a2p-registration", expect.objectContaining({ body: { action: "overview", ...scope } }));
    invoke.mockResolvedValueOnce({ data: null, error: new Error("read failed") });
    await act(async () => { await client.invalidateQueries({ queryKey: ["legacy-text-registration"] }); });
    await waitFor(() => expect(hook.result.current.size).toBe(0));

    let resolve!: (data: ReturnType<typeof ok>) => void;
    invoke.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    const other = { ...scope, organization_id: "another" };
    hook.rerender({ auth: other, items: [line], receipts: rows });
    expect(hook.result.current.size).toBe(0);
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(3));
    hook.rerender({ auth: null, items: [line], receipts: rows });
    await act(async () => { resolve(ok()); });
    expect(hook.result.current.size).toBe(0);
  });

  it("removes the badge at the freshness deadline even before the next background read", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    try {
      const data = overview(now);
      data.numbers[0].checked_at = new Date(now - 86_400_000 + 1_000).toISOString();
      invoke.mockResolvedValue({ data, error: null });
      const hook = renderHook(() => useLegacyTextRegistration(scope, [line], new Map()), { wrapper });
      await act(async () => { await vi.advanceTimersByTimeAsync(10); });
      expect(hook.result.current.has(line.id)).toBe(true);
      await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
      expect(hook.result.current.has(line.id)).toBe(false);
      expect(invoke).toHaveBeenCalledTimes(1);
      hook.unmount();
    } finally { vi.useRealTimers(); }
  });
});
