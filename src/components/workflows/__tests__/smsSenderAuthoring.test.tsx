import type { PropsWithChildren } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSmsSenderOptions } from "../useAutomationOptions";
import { newNode } from "../lib/draftGraph";
import ReviewSteps from "../review/ReviewSteps";
import { mountInspector, step } from "./inspectorHarness";

const api = vi.hoisted(() => ({smsSenderOptions: vi.fn(), savedMessages: vi.fn()}));
vi.mock("@/lib/automation-channels", () => ({getAutomationChannelOptions: vi.fn()}));
vi.mock("@/lib/automation-api", () => ({automationApi: api}));

const number = {id: "10000000-0000-4000-8000-000000000001", friendly_name: "Independence, OH", phone_number: "+12165556473"};
const label = "Independence, OH · (216) 555-6473";
const select = () => screen.getByRole("combobox", {name: "From number"});

beforeEach(() => {
  api.smsSenderOptions.mockImplementation(async (_offset, selected) =>
    ({items: [number], selected: selected === number.id ? number : null, more: false}));
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("starts a newly inserted text on local presence and switches among the three choices", async () => {
  const view = mountInspector(newNode("send_sms"));
  expect(select()).toHaveValue("local_presence");
  await screen.findByRole("option", {name: label});
  fireEvent.change(select(), {target: {value: number.id}});
  expect(view.latest().config).toEqual({sender_mode: "specific", sender_number_id: number.id});
  fireEvent.change(screen.getByLabelText("Message"), {target: {value: "Following up."}});
  expect(view.latest().config).toMatchObject({sender_mode: "specific", sender_number_id: number.id, body: "Following up."});
  fireEvent.change(select(), {target: {value: "automatic"}});
  expect(view.latest().config).toEqual({sender_mode: "automatic", body: "Following up."});
  fireEvent.change(select(), {target: {value: "local_presence"}});
  expect(view.latest().config).toEqual({sender_mode: "local_presence", body: "Following up."});
});

it.each([1, 2, 3])("reads historical v%s as automatic and upgrades only when the sender changes", async version => {
  const config = version === 1 ? {body: "Hello", purpose: "informational"} : {body: "Hello"};
  const view = mountInspector(step("send_sms", config, {version}));
  expect(select()).toHaveValue("automatic");
  expect(view.changes).toHaveLength(0);
  await screen.findByRole("option", {name: label});
  fireEvent.change(select(), {target: {value: number.id}});
  expect(view.latest()).toMatchObject({version: 4, config: {...config, sender_mode: "specific", sender_number_id: number.id}});
});

it("preserves a saved selection outside the first page and keeps an unavailable selection explicit", async () => {
  api.smsSenderOptions.mockResolvedValueOnce({items: [], selected: number, more: true})
    .mockResolvedValueOnce({items: [], selected: null, more: false});
  const config = {body: "Hello", sender_mode: "specific", sender_number_id: number.id};
  const saved = step("send_sms", config, {version: 4});
  const first = mountInspector(saved);
  expect(await screen.findByRole("option", {name: label})).toBeVisible();
  expect(select()).toHaveValue(number.id);
  expect(api.smsSenderOptions).toHaveBeenCalledWith(0, number.id);
  first.unmount();
  const second = mountInspector(saved);
  expect(await screen.findByRole("option", {name: "Selected number unavailable"})).toBeDisabled();
  expect(select()).toHaveValue(number.id);
  expect(second.changes).toHaveLength(0);
});

it("retries an unavailable agency list and can page for the specific number", async () => {
  api.smsSenderOptions.mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({items: [], selected: null, more: true})
    .mockResolvedValueOnce({items: [number], selected: null, more: false});
  const view = mountInspector(newNode("send_sms"));
  expect(select()).toHaveValue("local_presence");
  fireEvent.click(await screen.findByRole("button", {name: "Try again"}));
  fireEvent.click(await screen.findByRole("button", {name: "Load more numbers"}));
  expect(await screen.findByRole("option", {name: label})).toBeVisible();
  expect(api.smsSenderOptions).toHaveBeenCalledWith(50, "");
  expect(view.changes).toHaveLength(0);
});

it.each([
  [3, {}, "Automatic"], [4, {sender_mode: "automatic"}, "Automatic"],
  [4, {sender_mode: "local_presence"}, "AI Local Presence"],
  [4, {sender_mode: "specific", sender_number_id: number.id}, label],
] as const)("shows the published sender in review for a v%s step with %j", (version, config, expected) => {
  const node = step("send_sms", {body: "Hello", ...config}, {version});
  render(<ReviewSteps steps={[{node, path: "", depth: 0}]} names={{}} senders={{}} numberLabels={{[number.id]: label}}/>);
  expect(screen.getByText("From " + expected)).toBeVisible();
});

it("keeps the selected label during a lookup and clears every number when the author session changes", async () => {
  api.smsSenderOptions.mockResolvedValueOnce({items: [number], selected: null, more: false})
    .mockImplementation(() => new Promise(() => {}));
  const cache = new QueryClient({defaultOptions: {queries: {retry: false}}});
  const wrapper = ({children}: PropsWithChildren) => <QueryClientProvider client={cache}>{children}</QueryClientProvider>;
  const hook = renderHook(({scope, selected}) => useSmsSenderOptions(scope, selected), {
    wrapper, initialProps: {scope: "agency-one", selected: ""},
  });
  await waitFor(() => expect(hook.result.current.items).toEqual([number]));
  hook.rerender({scope: "agency-one", selected: number.id});
  expect(hook.result.current.items).toEqual([number]);
  hook.rerender({scope: "agency-two", selected: ""});
  expect(hook.result.current.items).toEqual([]);
});

it("associates a server sender problem with the From number selector", async () => {
  const message = "From number is unavailable. Choose a text-ready agency number.";
  mountInspector(step("send_sms", {body: "Hello", sender_mode: "specific", sender_number_id: number.id}, {version: 4}),
    {issues: [{message}]});
  expect(select()).toHaveAttribute("aria-invalid", "true");
  expect(select()).toHaveAccessibleDescription(new RegExp(message));
  await screen.findByRole("option", {name: label});
});
