import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CallMonitoring from "../CallMonitoring";
import CallRecordingSettings from "../CallRecordingSettings";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(), channel: vi.fn(), removeChannel: vi.fn(), from: vi.fn(), logActivity: vi.fn(),
}));
vi.mock("@/hooks/useOrganization", () => ({ useOrganization: () => ({ organizationId: "agency" }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "admin" }, profile: null }) }));
vi.mock("@/lib/activityLogger", () => ({ logActivity: mocks.logActivity }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: mocks.invoke }, channel: mocks.channel,
    removeChannel: mocks.removeChannel, from: mocks.from,
  },
}));
afterEach(cleanup);
beforeEach(vi.resetAllMocks);

describe("Calls and recordings", () => {
  it("recovers a failed initial read via Retry, subscribes and limits live controls to working actions", async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { calls: [{ agent_name: "Unsuitable legacy response" }] }, error: null });
    mocks.invoke.mockResolvedValueOnce({ data: [{
      id: "call", agent_name: "Sam", contact_name: "Lee", contact_phone: "555-0100",
      direction: "inbound", created_at: new Date().toISOString(), started_at: null,
    }], error: null });
    const subscribe = vi.fn((onStatus: (status: string) => void) => { onStatus("SUBSCRIBED"); return {}; });
    const on = vi.fn().mockReturnValue({ subscribe });
    mocks.channel.mockReturnValue({ on });
    render(<CallMonitoring />);
    await screen.findByText("Live calls are temporarily unavailable.");
    expect(screen.queryByText("No active calls right now")).toBeNull();
    expect(screen.queryByText("Unsuitable legacy response")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("Sam");
    expect(subscribe).toHaveBeenCalledOnce();
    expect(screen.queryByText(/whisper|coming soon/i)).toBeNull();
    act(() => on.mock.calls[0][2]({ eventType: "UPDATE", new: { id: "call", status: "completed" } }));
    await screen.findByText("No active calls right now");
    expect(screen.getByText("Live calls will appear here automatically.")).toBeInTheDocument();
  });

  it("saves the working recording settings without writing the hidden transcription setting", async () => {
    const maybeRead = vi.fn().mockResolvedValue({ data: { id: "settings", recording_enabled: false, recording_retention_days: 7 }, error: null });
    const select = vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ maybeSingle: maybeRead }) });
    const upsert = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: "settings" }, error: null }),
    }) });
    mocks.from.mockReturnValue({ select, upsert });
    render(<CallRecordingSettings />);
    fireEvent.click(await screen.findByRole("switch", { name: "Record calls" }));
    expect(screen.queryByText(/transcription/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save recording settings" }));
    await waitFor(() => expect(mocks.logActivity).toHaveBeenCalled());
    expect(upsert.mock.calls[0][0]).toMatchObject({ recording_enabled: true, recording_retention_days: 7 });
    expect(upsert.mock.calls[0][0]).not.toHaveProperty("transcription_enabled");
  });
});
