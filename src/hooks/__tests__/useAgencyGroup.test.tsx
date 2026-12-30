import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAgencyGroup } from "@/hooks/useAgencyGroup";

const { check, select, eq } = vi.hoisted(() => ({ check: vi.fn(), select: vi.fn(), eq: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ profile: { organization_id: "cedar" } }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from(table: string) {
      const data = table === "agency_group_members" ? { agency_group_id: "group", role: "leader" } : { id: "group", name: "Standings" };
      const query = {
        select(columns: string) { select(table, columns); return query; },
        eq(key: string, value: string) { eq(key, value); return query; },
        maybeSingle: async () => ({ data, error: null }),
        abortSignal: check,
      };
      return query;
    },
  },
}));

const returnHome = vi.fn();
const watch = { displayedOrgs: ["cedar", "harbor"], returnHome };
const active = (...ids: string[]) => ({ data: ids.map(organization_id => ({ organization_id })), error: null });
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe("membership checks for open group standings", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    check.mockResolvedValue(active("cedar", "harbor"));
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.resetAllMocks();
    vi.useRealTimers();
  });

  it("leaves ordinary dashboard and home lookups unpolled", async () => {
    const { result } = renderHook(() => useAgencyGroup());
    await tick(10000);
    expect(result.current.agencyGroup?.groupId).toBe("group");
    expect(check).not.toHaveBeenCalled();
  });

  it("reads only active membership IDs and leaves the group selectable when a peer leaves", async () => {
    const { result } = renderHook(() => useAgencyGroup(watch));
    await tick(0);
    expect(select).toHaveBeenLastCalledWith("agency_group_members", "organization_id");
    expect(eq).toHaveBeenCalledWith("agency_group_id", "group");
    expect(eq).toHaveBeenLastCalledWith("status", "active");
    await tick(2000);
    expect(returnHome).not.toHaveBeenCalled();
    check.mockResolvedValue(active("cedar"));
    await tick(2000);
    expect(returnHome).toHaveBeenCalledOnce();
    expect(result.current.agencyGroup?.groupId).toBe("group");
  });

  it.each([active("harbor"), { data: null, error: { code: "42501" } }])("removes the toggle after own membership loss or error", async response => {
    check.mockResolvedValue(response);
    const { result } = renderHook(() => useAgencyGroup(watch));
    await tick(0);
    expect(result.current.agencyGroup).toBeNull();
    expect(returnHome).toHaveBeenCalledOnce();
    await tick(8000);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("expires a stalled request and ignores its late success", async () => {
    let resolve!: (value: ReturnType<typeof active>) => void;
    check.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const { result } = renderHook(() => useAgencyGroup(watch));
    await tick(0);
    await tick(2000);
    expect(check.mock.calls[0][0].aborted).toBe(true);
    resolve(active("cedar", "harbor"));
    await tick(2000);
    expect(result.current.agencyGroup).toBeNull();
    expect(returnHome).toHaveBeenCalledOnce();
  });

  it("sends nothing while hidden and checks immediately on return", async () => {
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    renderHook(() => useAgencyGroup(watch));
    await tick(0);
    await tick(9000);
    expect(check).not.toHaveBeenCalled();
    check.mockRejectedValueOnce(new Error("unavailable"));
    visibility.mockReturnValue("visible");
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await tick(0);
    expect(check).toHaveBeenCalledOnce();
    expect(returnHome).toHaveBeenCalledOnce();
  });

  it("aborts a pending membership check when leaving the group view", async () => {
    let resolve!: (value: ReturnType<typeof active>) => void;
    check.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const { rerender } = renderHook((open: boolean) => useAgencyGroup(open ? watch : undefined), { initialProps: true });
    await tick(0);
    rerender(false);
    expect(check.mock.calls[0][0].aborted).toBe(true);
    resolve(active());
    await tick(5000);
    expect(check).toHaveBeenCalledOnce();
    expect(returnHome).not.toHaveBeenCalled();
  });
});
