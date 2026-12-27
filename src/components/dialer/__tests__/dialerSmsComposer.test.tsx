import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pendingSmsStore } from "@/lib/sms-send/pendingSmsStore";
import { useContactNumberAffinity } from "@/hooks/useContactNumberAffinity";
import { useContactFromNumber } from "@/hooks/useContactFromNumber";
import { DialerSmsComposer } from "../DialerSmsComposer";

const h = vi.hoisted(() => ({
  session: vi.fn(), rpc: vi.fn(), read: vi.fn(), eq: vi.fn(), post: vi.fn(), refresh: vi.fn(),
  impersonating: false, access: true, notify: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { error: h.notify, warning: h.notify } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({
  user: { id: "agent" }, profile: { id: "agent", organization_id: "org" }, isImpersonating: h.impersonating,
}) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  rpc: h.rpc, auth: { getSession: h.session },
  from: (table: string) => {
    expect(table).toBe("messages");
    return { select() { return this; }, eq: h.eq, maybeSingle: h.read };
  },
} }));
const id = "20000000-1111-4321-8444-912345678912";
const messageId = "30000000-1111-4321-8444-912345678912";
const sid = "SM" + "a".repeat(32);
const body = "Synthetic appointment";
const line = { number: "+12025550101", id, state: "established", provisional: false, readiness: "ready" };
const reply = (status: number, data: unknown) => ({ status, text: async () => JSON.stringify(data) });
function Composer() {
  const [text, setText] = useState("");
  const numbers = useContactNumberAffinity(id, "lead");
  const from = useContactFromNumber({ model: numbers, canAssign: false, legacyNumber: "" });
  return <DialerSmsComposer name="Example lead" phone="+12025550199" contactId={id} numbers={numbers}
    from={from} blockReason={null} text={text} onChange={setText} onTemplates={() => {}}
    onChannelChange={() => {}} onRefresh={h.refresh} />;
}
let client: QueryClient;
const mount = () => render(<QueryClientProvider client={client}><Composer /></QueryClientProvider>);
const send = async () => {
  mount();
  await waitFor(() => expect(screen.queryByText("Texting unavailable.")).toBeNull());
  fireEvent.change(screen.getByLabelText("SMS message"), { target: { value: body } });
  fireEvent.click(screen.getByTitle("Send SMS"));
};
beforeEach(() => {
  client = new QueryClient();
  h.access = true;
  h.impersonating = false;
  vi.resetAllMocks();
  vi.stubGlobal("fetch", h.post);
  h.eq.mockReturnThis();
  h.session.mockResolvedValue({ data: { session: { user: { id: "agent" }, access_token: "test" } } });
  h.rpc.mockImplementation(async (name, args) => {
    if (name === "preview_contact_numbers") return { data: { voice_mode: "off", sms_mode: "off", history: "reconciled",
      generation: 0, sms_access: h.access, sms: line, voice: line } };
    expect(name).toBe("manual_sms_contact_access");
    expect(args).toEqual({ p_org: "org", p_id: id, p_type: "lead" });
    return { data: h.access, error: null };
  });
  pendingSmsStore.bindAuthority({ realUserId: "agent", organizationId: "org", impersonating: false });
});
afterEach(() => { cleanup(); client.clear(); pendingSmsStore.reset(); vi.unstubAllGlobals(); });

describe("real dialer receipt handling", () => {
  it("uses a targeted messages read without activity IDs, then shows acceptance once", async () => {
    h.post.mockResolvedValue(reply(200, { success: true, message_id: messageId, provider_message_id: sid, status: "queued" }));
    h.read.mockResolvedValue({ data: { id: messageId, organization_id: "org", created_by: "agent", direction: "outbound",
      contact_id: id, contact_type: "lead", lead_id: null, provider_message_id: sid, body, from_number: line.number,
      to_number: "+12025550199", status: "queued", sent_at: null, created_at: "2026-12-26T15:00:00Z" }, error: null });
    await send();
    expect(await screen.findByText("Accepted")).toBeInTheDocument();
    expect(h.post).toHaveBeenCalledTimes(1);
    const request = JSON.parse(h.post.mock.calls[0][1].body);
    expect(request).toMatchObject({ request_id: expect.any(String), contact_id: id, manual_v2: { body } });
    expect(request).not.toHaveProperty("body");
    expect(h.eq.mock.calls).toEqual([["id", messageId], ["organization_id", "org"]]);
    expect(h.read).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(body)).toBeNull();
    expect(screen.queryByText(/delivered/i)).toBeNull();
  });

  it("hides a late accepted result, draft and sender after a transfer and does not restore on regrant", async () => {
    let release!: (value: unknown) => void;
    h.post.mockReturnValue(new Promise(resolve => { release = resolve; }));
    await send();
    await waitFor(() => expect(h.post).toHaveBeenCalledTimes(1));
    expect(screen.getByText(body)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("SMS message"), { target: { value: "new draft" } });
    h.access = false;
    await act(async () => { release(reply(503, { success: false, code: "SEND_ACCEPTED_REVIEW" })); });
    await waitFor(() => expect(pendingSmsStore.getSnapshot()[0].invalidated).toBe(true));
    expect(screen.queryByText(body)).toBeNull();
    expect(screen.queryByTestId("pending-sms-status")).toBeNull();
    expect(screen.getByLabelText("SMS message")).toHaveValue("");
    expect(screen.getByTitle("Send SMS")).toBeDisabled();
    expect(h.notify).not.toHaveBeenCalled();
    expect(h.read).not.toHaveBeenCalled();
    h.access = true;
    await act(async () => { await client.refetchQueries(); });
    await waitFor(() => expect(screen.queryByText("Texting unavailable.")).toBeNull());
    expect(screen.queryByText(body)).toBeNull();
    expect(screen.getByLabelText("SMS message")).toHaveValue("");
    expect(h.post).toHaveBeenCalledTimes(1);
  });

  it("blocks View As before reading credentials", () => {
    h.impersonating = true;
    mount();
    expect(screen.getByText(/Read-only/)).toBeInTheDocument();
    expect(h.session).not.toHaveBeenCalled();
    expect(h.rpc).not.toHaveBeenCalled();
    expect(h.post).not.toHaveBeenCalled();
  });
});
