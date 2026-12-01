import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ReviewSteps from "../review/ReviewSteps";
import { mountInspector, step } from "./inspectorHarness";

const api = vi.hoisted(() => ({ channels: vi.fn(), savedMessages: vi.fn(async () => ({ items: [], more: false })) }));
vi.mock("@/lib/automation-channels", () => ({ getAutomationChannelOptions: api.channels }));
vi.mock("@/lib/automation-api", () => ({ automationApi: { savedMessages: api.savedMessages } }));

const connected = { id: "00000000-0000-4000-8000-0000000000bb", from_email: "agent@example.invalid", reply_to: "agent@example.invalid" };
const oldSender = { id: "00000000-0000-4000-8000-0000000000cc", from_email: "messages@example.invalid", reply_to: "replies@example.invalid" };

afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("pins an authorized connected inbox to a new email step when the author selects it", async () => {
  api.channels.mockResolvedValue({ senders: [connected], moreSenders: false });
  const view = mountInspector(step("send_email", { subject: "Appointment", body: "See you tomorrow." }));
  expect(await screen.findByRole("option", { name: connected.from_email })).toBeVisible();
  const selector = screen.getByRole("combobox", { name: "Email sender" });
  expect(selector).toHaveValue("");
  expect(view.changes).toHaveLength(0);
  fireEvent.change(selector, { target: { value: connected.id } });
  expect(view.latest().config).toMatchObject({ sender_id: connected.id, subject: "Appointment", body: "See you tomorrow." });
});

it("retains a pinned sender and its different reply address when a connected inbox becomes available", async () => {
  api.channels.mockImplementation(async ({ senderId }) => ({ senders: senderId ? [oldSender] : [connected], moreSenders: false }));
  const view = mountInspector(step("send_email", { sender_id: oldSender.id }));
  await screen.findByRole("option", { name: connected.from_email });
  expect(await screen.findByRole("option", { name: oldSender.from_email + " · Reply to " + oldSender.reply_to })).toBeVisible();
  expect(screen.getByRole("combobox", { name: "Email sender" })).toHaveValue(oldSender.id);
  expect(view.changes).toHaveLength(0);
});

it("opens the existing Email Setup screen without navigating away from a draft when no inbox is available", async () => {
  api.channels.mockResolvedValue({ senders: [], moreSenders: false });
  const view = mountInspector(step("send_email"));
  const link = await screen.findByRole("link", { name: /Connect your email in Settings/ });
  expect(link).toHaveAttribute("href", "/settings?section=email-settings");
  expect(link).toHaveAttribute("target", "_blank");
  expect(view.changes).toHaveLength(0);
});

it.each([
  [connected, "From " + connected.from_email],
  [oldSender, "From " + oldSender.from_email + " · Reply to " + oldSender.reply_to],
] as const)("shows the saved sender in publish review with a separate reply address only when needed", (sender, expected) => {
  const node = step("send_email", { sender_id: sender.id });
  render(<ReviewSteps steps={[{ node, path: "", depth: 0 }]} names={{}} senders={{ [sender.id]: sender }}/>);
  expect(screen.getByText(expected)).toBeVisible();
});
