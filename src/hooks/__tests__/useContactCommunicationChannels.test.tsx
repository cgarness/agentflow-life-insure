import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { useContactCommunicationChannels } from "../useContactCommunicationChannels";
import { MessageComposePanel } from "@/components/messaging/MessageComposePanel";
import { ContactOptOutControl } from "@/components/contacts/ContactOptOutControl";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
const allowed = { data: { email: null, sms: null, call: null }, error: null };
afterEach(cleanup);
beforeEach(() => rpc.mockReset());

describe("contact channel controls", () => {
  it("isolates an old lookup from the next selected contact and fails closed on lookup failure", async () => {
    let resolveFirst!: (v: unknown) => void;
    rpc.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
      .mockResolvedValueOnce({ data: { email: "email_opt_out", sms: null, call: null }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "unavailable" } });
    const { result, rerender } = renderHook(({ contactId }) =>
      useContactCommunicationChannels("operator", "agency", "lead", contactId), { initialProps: { contactId: "first" } });
    expect(result.current.email).toMatch(/Checking/);
    rerender({ contactId: "second" });
    await waitFor(() => expect(result.current.email).toMatch(/blocked/));
    await act(async () => resolveFirst(allowed));
    expect(result.current.email).toMatch(/blocked/);
    expect(result.current.sms).toBeNull();
    await act(() => result.current.refresh());
    expect(result.current.sms).toMatch(/unavailable/);
    expect(result.current.call).toMatch(/unavailable/);
  });

  it("a known SMS opt-out disables both click and Enter without losing the draft", async () => {
    rpc.mockResolvedValue({ data: { email: null, sms: "sms_opt_out", call: null }, error: null });
    const send = vi.fn();
    function Composer() {
      const channels = useContactCommunicationChannels("operator", "agency", "lead", "referral");
      return <MessageComposePanel channel="sms" onChannelChange={vi.fn()} messageText="Saved draft"
        onMessageChange={vi.fn()} subjectText="" onSubjectChange={vi.fn()} onOpenTemplates={vi.fn()}
        onSendMessage={send} blockedReason={channels.sms} />;
    }
    render(<Composer />);
    await screen.findByText("This number has opted out of texts.");
    const button = screen.getByTitle("Send SMS");
    expect(button).toBeDisabled();
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByLabelText("SMS message"), { key: "Enter" });
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("Saved draft")).toBeInTheDocument();
  });

  it("records only the explicitly chosen opt-out and refreshes current channel status", async () => {
    let optedOut = false;
    rpc.mockImplementation(async (name) => {
      if (name === "record_contact_communication_opt_out") {
        optedOut = true;
        return { data: null, error: null };
      }
      return { data: { email: null, sms: optedOut ? "sms_opt_out" : null, call: null }, error: null };
    });
    function Contact() {
      const channels = useContactCommunicationChannels("operator", "agency", "lead", "referral");
      return <ContactOptOutControl {...channels} />;
    }
    render(<Contact />);
    fireEvent.click(screen.getByText("Contact preferences"));
    await screen.findByText(/Texts available/);
    const select = screen.getByLabelText("Record a requested opt-out");
    fireEvent.change(select, { target: { value: "sms" } });
    fireEvent.click(screen.getByRole("button", { name: "Record opt-out" }));
    await screen.findByText(/This number has opted out of texts/);
    expect(rpc).toHaveBeenCalledWith("record_contact_communication_opt_out",
      { p_org: "agency", p_contact: "referral", p_type: "lead", p_channel: "sms" });
    expect(screen.getByText(/Calls available/)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Text messages" })).toBeDisabled();
  });
});
