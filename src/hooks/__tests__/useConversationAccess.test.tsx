import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useConversationAccess } from "../useConversationAccess";

const { rpc, refresh, read, members, contact } = vi.hoisted(() => ({
  rpc: vi.fn(), refresh: vi.fn(), read: vi.fn(), members: vi.fn(), contact: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, auth: { refreshSession: refresh } } }));
vi.mock("@/lib/supabase-users", () => ({ usersSupabaseApi: { getAgentScopeIds: members } }));
vi.mock("@/lib/supabase-messages", () => ({ messagesSupabaseApi: { resolveScopedContact: contact } }));

const viewer = { viewerId: "agent", role: "Agent", organizationId: "one", isImpersonating: false };
const lead = { contact_id: "id", contact_name: "Sample", contact_type: "lead" as const, contact_phone: "123" };
const tick = (ms = 2000) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const ok = (id: string) => ({ data: id.repeat(32), error: null });
const selected = (key: string) => ({ key, contact: lead });

beforeEach(() => {
  vi.useFakeTimers();
  rpc.mockReturnValue({ abortSignal: read });
  read.mockResolvedValue(ok("a"));
  contact.mockResolvedValue(lead);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("open conversation access", () => {
  it("waits for an authorized marker, then does no inbox work on an unchanged check", async () => {
    const { result } = renderHook(() => useConversationAccess("agent", viewer, null));
    expect(result.current.key).toBeNull();
    await tick(0);
    const key = result.current.key;
    expect(key).toBeTruthy();
    await tick();
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(result.current.key).toBe(key);
    expect(contact).not.toHaveBeenCalled();
  });

  it("rotates the list and keeps a draft only for the same verified contact", async () => {
    const { result, rerender } = renderHook((key: string) => useConversationAccess("agent", viewer, selected(key)), { initialProps: "" });
    await tick(0);
    const original = result.current.key!;
    rerender(original);
    read.mockResolvedValue(ok("b"));
    await tick();
    expect(result.current.listKey).not.toBe(original);
    expect(result.current.key).toBe(original);
    expect(contact).toHaveBeenCalledWith("id", { kind: "agents", organizationId: "one", agentIds: ["agent"] });
    read.mockResolvedValue(ok("c"));
    contact.mockResolvedValue({ ...lead, contact_type: "recruit" });
    await tick();
    expect(result.current.key).not.toBe(original);
  });

  it("refreshes the hierarchy before trusting a leader's selected thread", async () => {
    const leader = { ...viewer, role: "Team Leader" };
    const { result, rerender } = renderHook((key: string) => useConversationAccess("agent", leader, selected(key)), { initialProps: "" });
    await tick(0);
    const original = result.current.key!;
    rerender(original);
    members.mockResolvedValue(["agent"]);
    contact.mockResolvedValue(null);
    read.mockResolvedValue(ok("b"));
    await tick();
    expect(members).toHaveBeenCalledOnce();
    expect(contact).toHaveBeenCalledWith("id", { kind: "agents", organizationId: "one", agentIds: ["agent"] });
    expect(result.current.key).not.toBe(original);
  });

  it("drops a stalled check and cannot revive stale rows on its late response", async () => {
    const { result } = renderHook(() => useConversationAccess("agent", viewer, null));
    await tick(0);
    const first = result.current.key;
    let finish!: (arg: unknown) => void;
    read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await tick();
    await tick();
    const recovered = result.current.key;
    expect(recovered).toBeTruthy();
    expect(recovered).not.toBe(first);
    await act(async () => finish(ok("f")));
    expect(result.current.key).toBe(recovered);
  });

  it("hides data on failure and waits for proof after reconnect or a manual retry", async () => {
    const { result } = renderHook(() => useConversationAccess("agent", viewer, null));
    await tick(0);
    read.mockRejectedValueOnce(new Error("offline"));
    await tick();
    expect(result.current.error).toBeTruthy();
    expect(result.current.key).toBeNull();
    act(() => result.current.retry());
    await tick(0);
    expect(result.current.key).toBeTruthy();
    act(() => { window.dispatchEvent(new Event("offline")); });
    expect(result.current.key).toBeNull();
    act(() => { window.dispatchEvent(new Event("online")); });
    await tick(0);
    expect(result.current.key).toBeTruthy();
  });

  it("masks a hidden tab, then checks again before displaying it", async () => {
    const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const { result } = renderHook(() => useConversationAccess("agent", viewer, null));
    await tick(0);
    const initial = result.current.key;
    visibility.mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await tick(6000);
    expect(read).toHaveBeenCalledOnce();
    expect(result.current.masked).toBe(true);
    visibility.mockReturnValue(false);
    read.mockResolvedValue(ok("d"));
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(result.current.masked).toBe(true);
    await tick(0);
    expect(result.current.masked).toBe(false);
    expect(result.current.key).not.toBe(initial);
  });

  it("drops a stale role immediately and retries failed token renewal with backoff", async () => {
    const { result } = renderHook(() => useConversationAccess("agent", viewer, null));
    await tick(0);
    refresh.mockRejectedValueOnce(new Error("failed"));
    read.mockResolvedValue({ data: "refresh", error: null });
    await tick(8000);
    expect(result.current.key).toBeNull();
    expect(refresh).toHaveBeenCalledOnce();
    await tick(4000);
    expect(refresh).toHaveBeenCalledTimes(2);
    read.mockResolvedValue(ok("e"));
    await tick();
    expect(result.current.key).toBeTruthy();
  });

  it("does not use an actor's authority as a fallback for an unresolved or mismatched viewer", async () => {
    const { result, rerender } = renderHook((actor: string) => useConversationAccess(actor, viewer, null), { initialProps: "agent" });
    await tick(0);
    rerender("different");
    expect(result.current.key).toBeNull();
    await tick();
    expect(read).toHaveBeenCalledOnce();
    rerender("agent");
    expect(result.current.key).toBeNull();
  });

  it("binds View As to the real actor and the effective profile", async () => {
    const asAgent = { ...viewer, isImpersonating: true };
    renderHook(() => useConversationAccess("operator", asAgent, null));
    await tick(0);
    expect(rpc).toHaveBeenCalledWith("conversation_access_revision",
      { p_actor: "operator", p_viewer: "agent", p_org: "one", p_role: "Agent" });
  });
});
