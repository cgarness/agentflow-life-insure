import type { PropsWithChildren } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { pendingSmsStore, smsScopeKey } from "@/lib/sms-send/pendingSmsStore";
import { useContactNumberAffinity } from "../useContactNumberAffinity";

const fake = vi.hoisted(() => ({ rpc: vi.fn(), viewer: "agent", impersonating: false }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: fake.rpc } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({
  user: { id: "agent" }, profile: { organization_id: "agency", id: fake.viewer }, isImpersonating: fake.impersonating,
}) }));
const line = { id: "abc00000-1234-4890-abcd-123456789012", number: "+12025550110", readiness: "ready", provisional: false };
const reply = { ...line, number: "+12025550119" };
const allowed = { sms_access: true, voice_mode: "off", sms_mode: "off", voice: line, sms: reply, reply,
  history: "new", generation: 0 } as const;
const key = smsScopeKey({ organizationId: "agency", actorId: "agent", viewerId: "agent", contactType: "lead", contactId: "A" });
let client: QueryClient;
const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const hook = () => renderHook(({ id, type }: { id: string; type: "lead" | "client" }) =>
  useContactNumberAffinity(id, type), { wrapper, initialProps: { id: "A", type: "lead" as "lead" | "client" } });

beforeEach(() => {
  client = new QueryClient();
  fake.impersonating = false;
  fake.viewer = "agent";
  fake.rpc.mockReset().mockResolvedValue({ data: allowed, error: null });
  pendingSmsStore.bindAuthority({ realUserId: "agent", organizationId: "agency", impersonating: false });
});
afterEach(() => { cleanup(); client.clear(); pendingSmsStore.reset(); });

describe("contact numbers follow the real actor, viewer and typed contact", () => {
  it.each([false, undefined])("treats sms_access=%s as voice only even with a legacy sender and reply", async access => {
    fake.rpc.mockResolvedValue({ data: { ...allowed, sms_access: access }, error: null });
    const { result } = hook();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.voice.number).toBe(line.number);
    expect(result.current.data?.sms.number).toBeNull();
    expect(result.current.data?.reply).toBeNull();
    expect(result.current.canText).toBe(false);
    act(() => result.current.chooseOneText(reply));
    expect(result.current.override).toBeNull();
    expect(result.current.sender).toBeUndefined();
  });

  it("drops an outstanding read and one-text selection at denial, even after a fresh grant", async () => {
    const { result } = hook();
    await waitFor(() => expect(result.current.canText).toBe(true));
    act(() => result.current.chooseOneText(reply));
    expect(result.current.override).toEqual(reply);
    const saved = result.current;
    let resolve!: (r: unknown) => void;
    fake.rpc.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    let read: Promise<unknown>;
    act(() => { read = saved.refetch(); });
    act(() => pendingSmsStore.invalidateScope(key));
    expect(result.current.canText).toBe(false);
    expect(result.current.data?.reply).toBeNull();
    expect(saved.isSmsCurrent()).toBe(false);
    await act(async () => { resolve({ data: allowed, error: null }); await read; });
    expect(result.current.canText).toBe(false);
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.canText).toBe(true));
    act(() => saved.chooseOneText(reply));
    expect(result.current.override).toBeNull();
  });

  it("prevents a cached grant on a type switch, a return visit, or a new session", async () => {
    const { result, rerender } = hook();
    await waitFor(() => expect(result.current.canText).toBe(true));
    const prior = result.current;
    rerender({ id: "A", type: "client" });
    expect(result.current.canText).toBe(false);
    expect(prior.isSmsCurrent()).toBe(false);
    await waitFor(() => expect(result.current.canText).toBe(true));
    rerender({ id: "A", type: "lead" });
    expect(result.current.canText).toBe(false);
    await waitFor(() => expect(result.current.canText).toBe(true));
    const oldSession = result.current;
    act(() => pendingSmsStore.handleAuthEvent("SIGNED_OUT", null));
    expect(oldSession.isSmsCurrent()).toBe(false);
    expect(result.current.canText).toBe(false);
    await act(async () => prior.acceptPreview({ ...allowed, generation: 99 }));
    expect(result.current.data?.generation).not.toBe(99);
  });

  it("fails closed on a refresh error and never reads for another viewer", async () => {
    const { result, rerender } = hook();
    await waitFor(() => expect(result.current.canText).toBe(true));
    fake.rpc.mockResolvedValueOnce({ error: { message: "unavailable" }, data: null });
    await act(async () => { await result.current.refetch(); });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
    expect(result.current.canText).toBe(false);
    fake.viewer = "second";
    rerender({ id: "A", type: "lead" });
    fake.impersonating = true;
    rerender({ id: "A", type: "lead" });
    expect(result.current.sender).toBeUndefined();
    expect(fake.rpc).toHaveBeenCalledTimes(2);
  });
});
