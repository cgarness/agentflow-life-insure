import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GlobalSearch, { type SearchResult } from "../GlobalSearch";

const { navigate, rpc, auth } = vi.hoisted(() => ({
  navigate: vi.fn(), rpc: vi.fn(), auth: vi.fn(),
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => navigate }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: auth }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

const profile = { id: "agent", role: "Agent", organization_id: "cedar", status: "Active" };
const viewer = { user: { id: profile.id }, realProfile: profile };
const lead: SearchResult = { id: "one", title: "Casey Sample", subtitle: "2025550111", result_type: "lead", match_field: "name", relevance: 100 };
const other = { ...lead, id: "two", title: "Casey Example", subtitle: "2025550112" };
const ok = (...data: SearchResult[]) => ({ data, error: null });
const field = () => screen.getByRole("textbox");
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const key = (key: string) => fireEvent.keyDown(field(), { key });
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
function expectHidden() {
  expect(screen.queryByText(lead.title)).toBeNull();
  expect(document.body.textContent).not.toContain(lead.subtitle);
}

describe("scoped global search", () => {
  const read = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    auth.mockReturnValue(viewer);
    rpc.mockReturnValue({ abortSignal: read });
    read.mockResolvedValue(ok(lead));
  });
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
    vi.useRealTimers();
  });

  it("debounces valid terms only, opens authorized links and stops after selection", async () => {
    render(<GlobalSearch />);
    type("c");
    await tick(3000);
    type("c".repeat(101));
    await tick(3000);
    type("  Casey ");
    await tick(249);
    expect(rpc).not.toHaveBeenCalled();
    await tick(1);
    expect(rpc).toHaveBeenCalledWith("global_search", { search_query: "Casey" });
    fireEvent.mouseDown(screen.getByText(lead.title));
    expect(navigate).toHaveBeenCalledWith("/leads/one");
    expectHidden();
    await tick(5000);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("rechecks without typing, removes a transferred match and never selects a replacement at its index", async () => {
    read.mockResolvedValueOnce(ok(lead)).mockResolvedValueOnce(ok(other));
    render(<GlobalSearch />);
    type("Casey");
    await tick(250);
    key("ArrowDown");
    await tick(2000);
    expectHidden();
    expect(screen.getByText(other.title)).toBeInTheDocument();
    key("Enter");
    expect(navigate).not.toHaveBeenCalled();
    key("ArrowDown");
    key("Enter");
    expect(navigate).toHaveBeenCalledWith("/leads/two");
  });

  it("discovers newly authorized records and removes them on denial", async () => {
    read.mockResolvedValueOnce(ok()).mockResolvedValueOnce(ok(lead)).mockResolvedValueOnce(ok());
    render(<GlobalSearch />);
    type("Casey");
    await tick(250);
    expect(screen.getByText(/No results/)).toBeInTheDocument();
    await tick(2000);
    expect(screen.getByText(lead.title)).toBeInTheDocument();
    await tick(2000);
    expectHidden();
  });

  it.each([
    ["actor", { user: { id: "peer" }, realProfile: { ...profile, id: "peer" } }],
    ["organization", { ...viewer, realProfile: { ...profile, organization_id: "harbor" } }],
    ["role", { ...viewer, realProfile: { ...profile, role: "Team Leader" } }],
    ["inactive", { ...viewer, realProfile: { ...profile, status: "Inactive" } }],
    ["View As", { ...viewer, isImpersonating: true }],
    ["unverified", { ...viewer, isRealProfilePending: true }],
    ["mismatched", { ...viewer, user: { id: "peer" } }],
  ])("clears the query, phone and title on %s changes", async (_, next) => {
    const { rerender } = render(<GlobalSearch />);
    type("Casey");
    await tick(250);
    expect(screen.getByText(lead.title)).toBeInTheDocument();
    auth.mockReturnValue(next);
    rerender(<GlobalSearch />);
    expectHidden();
    expect(screen.queryByDisplayValue("Casey")).toBeNull();
    await tick(4500);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it.each(["Escape", "outside", "visibilitychange", "blur", "offline", "Tab"])("discards replies after %s and reopens with a fresh read", async event => {
    let resolve!: (value: ReturnType<typeof ok>) => void;
    read.mockReturnValueOnce(new Promise(done => { resolve = done; })).mockResolvedValue(ok());
    render(<GlobalSearch />);
    type("Casey");
    await tick(250);
    if (event === "Escape") key(event);
    else if (event === "Tab") fireEvent.blur(field(), { relatedTarget: document.body });
    else if (event === "outside") fireEvent.mouseDown(document.body);
    else fireEvent(event === "visibilitychange" ? document : window, new Event(event));
    expect(read.mock.calls[0][0].aborted).toBe(true);
    resolve(ok(lead));
    await tick(3000);
    expectHidden();
    expect(rpc).toHaveBeenCalledTimes(1);
    fireEvent.focus(field());
    expectHidden();
    await tick(250);
    expect(screen.getByText(/No results/)).toBeInTheDocument();
  });

  it("prevents an old request from restoring matches over a changed term", async () => {
    let resolve!: (value: ReturnType<typeof ok>) => void;
    read.mockResolvedValueOnce(ok(lead)).mockReturnValueOnce(new Promise(done => { resolve = done; })).mockResolvedValue(ok(other));
    render(<GlobalSearch />);
    type("Casey");
    await tick(2250);
    type("Example");
    expectHidden();
    await tick(250);
    resolve(ok(lead));
    await tick(1);
    expectHidden();
    expect(screen.getByText(other.title)).toBeInTheDocument();
  });

  it("expires stalled reads and clears on both RPC and network errors", async () => {
    let resolve!: (value: ReturnType<typeof ok>) => void;
    read.mockResolvedValueOnce(ok(lead)).mockReturnValueOnce(new Promise(done => { resolve = done; }))
      .mockResolvedValueOnce({ data: [lead], error: { message: "Denied" } }).mockRejectedValueOnce(new Error("offline"));
    render(<GlobalSearch />);
    type("Casey");
    await tick(4250);
    expect(read.mock.calls[1][0].aborted).toBe(true);
    expectHidden();
    resolve(ok(lead));
    await tick(2000);
    expectHidden();
    expect(screen.getByRole("status")).toHaveTextContent("Search unavailable");
    await tick(2000);
    expect(screen.getByText(lead.title)).toBeInTheDocument();
  });
});
