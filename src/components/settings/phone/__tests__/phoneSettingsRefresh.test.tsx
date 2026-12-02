import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { usePhoneSettingsController } from "../usePhoneSettingsController";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
vi.mock("@/hooks/useOrganization", () => ({ useOrganization: () => ({ organizationId: "agency" }) }));

type Result = { data: unknown; error: null | { message: string } };
const read = (data: unknown): Result => ({ data, error: null });
let inventory: () => Promise<Result>;

beforeEach(() => {
  inventory = async () => read([{ id: "denver" }]);
  from.mockImplementation((table: string) => {
    const result = table === "phone_numbers" ? inventory() : Promise.resolve(read(table === "phone_settings" ? null : []));
    const query = {
      select: () => query, eq: () => query, order: () => query,
      maybeSingle: () => query, not: () => query, then: result.then.bind(result),
    };
    return query;
  });
});

describe("phone settings directory refresh", () => {
  it("keeps an open directory mounted and ignores an older overlapping response", async () => {
    const hook = renderHook(() => usePhoneSettingsController());
    await waitFor(() => expect(hook.result.current.numbers[0]?.id).toBe("denver"));
    let completeEarlier!: (value: Result) => void;
    inventory = () => new Promise(resolve => { completeEarlier = resolve; });
    let earlier!: Promise<void>;
    act(() => { earlier = hook.result.current.fetchData(); });
    expect(hook.result.current.loading).toBe(false);
    expect(hook.result.current.numbers[0]?.id).toBe("denver");

    inventory = async () => read([{ id: "phoenix" }]);
    await act(async () => { await hook.result.current.fetchData(); });
    await act(async () => { completeEarlier(read([])); await earlier; });
    expect(hook.result.current.numbers[0]?.id).toBe("phoenix");
    expect(hook.result.current.loadError).toBeNull();
  });

  it("distinguishes an unsuccessful inventory read from a verified empty directory and recovers on retry", async () => {
    inventory = async () => ({ data: null, error: { message: "Unavailable" } });
    const hook = renderHook(() => usePhoneSettingsController());
    await waitFor(() => expect(hook.result.current.loadError).toBeTruthy());
    expect(hook.result.current.loading).toBe(false);
    inventory = async () => read([]);
    await act(async () => { await hook.result.current.fetchData(); });
    expect(hook.result.current.loadError).toBeNull();
    expect(hook.result.current.numbers).toEqual([]);
  });
});
