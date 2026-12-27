import { performanceEnvelope } from "@/test/fixtures/performance";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, waitFor, fireEvent, cleanup, act, within } from "@testing-library/react";

/**
 * Regression suite for the Dashboard LeaderboardWidget.
 *
 * Data-source half (org leaderboard RLS accuracy fix, approved D1): standings
 * must come from the `get_org_leaderboard_stats` aggregate, ranked by its
 * canonical `policies_sold` — never rebuilt from raw `clients`/`profiles`
 * rows, which return zero rows for other agents under Agent RLS. Failures must
 * never render as a fake empty/zero board, and a superseded in-flight response
 * must never commit.
 *
 * Presentation half (standings-preview simplification): the widget shows only
 * rank, profile photo (initials fallback) and name for the top 3 — no points,
 * wins, trophies or "Your Standing" card — and never presents an all-zero
 * month's alphabetical tie-break as a real #1/#2/#3.
 */

type RpcResult = { data: unknown; error: unknown };
type GroupInfo = { groupId: string; groupName: string; role: "leader" | "member" };

const h = vi.hoisted(() => ({
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  rpcSelections: [] as string[],
  responseOrg: "0f000000-0000-0000-0000-0000000000aa",
  fromTables: [] as string[],
  photoRows: [] as Array<{ id: string; avatar_url: string | null }>,
  photoReads: [] as Array<{ columns: string; org: string; ids: string[] }>,
  holdPhotos: false,
  photosPending: [] as Array<(v: { data: unknown; error: unknown }) => void>,
  mode: "auto" as "auto" | "manual",
  pending: [] as Array<(v: { data: unknown; error: unknown }) => void>,
  autoResult: ((_fn: string) => ({ data: [] as unknown, error: null as unknown })) as (fn: string) => {
    data: unknown;
    error: unknown;
  },
  // Must stay the same object between renders — it is an effect dependency.
  agencyGroup: null as null | { groupId: string; groupName: string; role: "leader" | "member" },
  // Activity outside the active roster in the next envelopes (undefined: the fixture's zeros).
  excluded: undefined as undefined | { calls_made: number; appointments_set: number; policies_sold: number },
}));

vi.mock("@/integrations/supabase/client", () => {
  const makeQuery = (table: string) => {
    const q: Record<string, unknown> = {};
    const chain = () => q;
    for (const m of ["select", "eq", "in", "gte", "lt", "lte", "order", "limit", "abortSignal"]) q[m] = chain;
    if (table === "profiles") {
      const read = { columns: "", org: "", ids: [] as string[] };
      h.photoReads.push(read);
      q.select = (columns: string) => { read.columns = columns; return q; };
      q.eq = (column: string, value: string) => { if (column === "organization_id") read.org = value; return q; };
      q.in = (_column: string, ids: string[]) => { read.ids = ids; return q; };
    }
    q.then = (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      (table === "profiles" && h.holdPhotos
        ? new Promise(resolve => h.photosPending.push(resolve))
        : Promise.resolve({ data: table === "profiles" ? h.photoRows : [], error: null })).then(onFulfilled, onRejected);
    return q;
  };
  return {
    supabase: {
      auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      // PostgREST builders are thenables with .abortSignal(); mirror that shape.
      rpc: (fn: string, args: Record<string, unknown>) => {
        const logicalFn = args.p_group_id ? "get_agency_group_leaderboard" : "get_org_leaderboard_stats";
        const asOf = new Date();
        h.rpcCalls.push({ fn: logicalFn, args });
        const result =
          h.mode === "manual"
            ? new Promise((resolve) => {
                h.pending.push(resolve as (v: { data: unknown; error: unknown }) => void);
              })
            : Promise.resolve(h.autoResult(logicalFn));
        const builder = {
          select: (columns: string) => { h.rpcSelections.push(columns); return builder; },
          abortSignal: () => builder,
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            result.then((r: any) => onFulfilled(r.error ? r : { ...r, data: performanceEnvelope(r.data, args, h.responseOrg, asOf, h.excluded) }), onRejected),
        };
        return builder;
      },
      from: (table: string) => {
        h.fromTables.push(table);
        return makeQuery(table);
      },
    },
  };
});

vi.mock("@/hooks/useAgencyGroup", () => ({
  useAgencyGroup: () => ({ agencyGroup: h.agencyGroup, isLoading: false }),
}));

const navigateSpy = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useNavigate: () => navigateSpy,
}));

import LeaderboardWidget from "@/components/dashboard/widgets/LeaderboardWidget";
import { getLeaderboardRequestGate, resetLeaderboardRequestGates } from "@/lib/leaderboardRequestGate";
import { resetLeaderboardAvatarCache } from "@/lib/leaderboardAvatarCache";
import { DashboardRefreshTracker } from "@/lib/dashboardRefresh";

const ORG = "0f000000-0000-0000-0000-0000000000aa";
const AG1 = "aaaa0000-0000-0000-0000-000000000001";
const AG2 = "aaaa0000-0000-0000-0000-000000000002";
const AG3 = "aaaa0000-0000-0000-0000-000000000003";
const AG4 = "aaaa0000-0000-0000-0000-000000000004";
const AVERY_PHOTO = "https://cdn.example.test/avatars/avery.png";
const GROUP: GroupInfo = { groupId: "bbbb0000-0000-0000-0000-000000000001", groupName: "Summit Partners", role: "member" };
const NO_SALES_COPY = "No sales recorded yet this month.";

const rpcRow = (over: Record<string, unknown> = {}) => ({
  agent_id: AG1,
  first_name: "Avery",
  last_name: "Adams",
  avatar_url: "",
  calls_made: 10,
  appointments_set: 2,
  policies_sold: 4,
  annualized_premium: 4800,
  talk_time_seconds: 300,
  recent_wins_7d: 1,
  ...over,
});

const groupRow = (over: Record<string, unknown> = {}) => ({
  organization_id: "cccc0000-0000-0000-0000-000000000001",
  organization_name: "North Agency",
  agent_id: AG1,
  agent_first_name: "Gale",
  agent_last_name: "Grant",
  agent_avatar_url: "",
  calls_made: 5,
  appointments_set: 1,
  policies_sold: 6,
  talk_time_seconds: 100,
  ...over,
});

const THREE_ROWS = [
  rpcRow(),
  rpcRow({ agent_id: AG2, first_name: "Blake", last_name: "Brooks", policies_sold: 2 }),
  rpcRow({ agent_id: AG3, first_name: "Casey", last_name: "Cole", policies_sold: 1 }),
];

const GROUP_ROWS = [
  groupRow({ agent_id: AG3, agent_first_name: "Hana", agent_last_name: "Hill", organization_name: "South Agency", policies_sold: 2 }),
  groupRow(),
];

const rpcOk = (rows: unknown[]) => () => ({ data: rows, error: null });
const transientFailure = () => ({ data: null, error: { message: "unavailable", code: "500" } });
const rpcFail = () => () => ({
  data: null,
  error: { message: "permission denied", code: "42501" },
});
const byRpc =
  (org: () => RpcResult, group: () => RpcResult) =>
  (fn: string): RpcResult =>
    fn === "get_agency_group_leaderboard" ? group() : org();

const callsTo = (fn: string) => h.rpcCalls.filter((c) => c.fn === fn);
const rankedRows = () =>
  within(screen.getByRole("list", { name: /top agents/i })).getAllByRole("listitem");
const rankLabelOf = (row: HTMLElement) => within(row).getByText(/^#\d+$/).textContent;

// jsdom never loads images (no canvas), so Radix Avatar would stay on the
// initials forever. Make the real <img> path reachable; restoreAllMocks undoes it.
const imagesLoadInstantly = () => {
  vi.spyOn(window.HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
  vi.spyOn(window.HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(1);
};

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  resetLeaderboardAvatarCache();
  resetLeaderboardRequestGates();
  h.rpcCalls.length = 0;
  h.rpcSelections.length = 0;
  h.responseOrg = ORG;
  h.photoRows.length = 0;
  h.photoReads.length = 0;
  h.holdPhotos = false;
  h.photosPending.length = 0;
  h.fromTables.length = 0;
  h.pending.length = 0;
  h.mode = "auto";
  h.autoResult = rpcOk(THREE_ROWS);
  h.agencyGroup = null;
  h.excluded = undefined;
  navigateSpy.mockReset();
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  // Only the widget's own expected failure log may be silenced; any React
  // warning (missing key, bad nesting, act) must fail the test.
  const unexpected = consoleErrorSpy.mock.calls.filter(
    (args) => !String(args[0]).startsWith("[LeaderboardWidget]"),
  );
  cleanup();
  resetLeaderboardAvatarCache();
  vi.useRealTimers();
  vi.restoreAllMocks();
  expect(unexpected).toEqual([]);
});

describe("org standings source", () => {
  it("loads metrics/roster from the org RPC and reads only protected profile photos separately", async () => {
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());

    const boardCalls = callsTo("get_org_leaderboard_stats");
    expect(boardCalls.length).toBeGreaterThan(0);
    expect(boardCalls[0].args).toEqual({ p_period: "month", p_group_id: null });

    // The old fan-out derived wins from clients and rebuilt the roster from profiles.
    expect(h.fromTables).not.toContain("clients");
    expect(h.rpcSelections).toEqual([]); // photos never part of envelope
    await waitFor(() => expect(h.photoReads).toHaveLength(1));
    expect(h.photoReads[0]).toEqual({ columns: "id,avatar_url", org: ORG, ids: [AG1, AG2, AG3] });
  });

  it("stays on the org RPC by default even when an agency group exists", async () => {
    h.agencyGroup = GROUP;
    h.autoResult = byRpc(rpcOk(THREE_ROWS), rpcOk(GROUP_ROWS));
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());

    expect(screen.getByRole("button", { name: "Group" })).toBeInTheDocument();
    expect(callsTo("get_org_leaderboard_stats").length).toBeGreaterThan(0);
    expect(callsTo("get_agency_group_leaderboard")).toHaveLength(0);
    await waitFor(() => expect(h.photoReads).toHaveLength(1));
    expect(h.fromTables).toEqual(["profiles"]);
  });

  it("orders the top 3 by AP, exactly like the Leaderboard page — not by input order, name, policies or calls", async () => {
    // Every other signal disagrees with the AP order: Aaron Abbott is first in
    // input order, first alphabetically and top on policies, calls and recent
    // wins, yet has the lowest AP. Brooks and Diaz tie on AP, Policies and
    // Calls; their first names and ids sort the other way, so only the shared
    // last-name tie-break puts Brooks first.
    h.autoResult = rpcOk([
      rpcRow({ agent_id: AG1, first_name: "Aaron", last_name: "Abbott", policies_sold: 9, calls_made: 999, annualized_premium: 100, recent_wins_7d: 9 }),
      rpcRow({ agent_id: AG2, first_name: "Dana", last_name: "Diaz", policies_sold: 1, calls_made: 3, annualized_premium: 2400, recent_wins_7d: 0 }),
      rpcRow({ agent_id: AG3, first_name: "Casey", last_name: "Young", policies_sold: 2, calls_made: 2, annualized_premium: 9000, recent_wins_7d: 0 }),
      rpcRow({ agent_id: AG4, first_name: "Zoe", last_name: "Brooks", policies_sold: 1, calls_made: 3, annualized_premium: 2400, recent_wins_7d: 0 }),
    ]);
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(rankedRows()).toHaveLength(3));

    const rows = rankedRows();
    expect(rows.map(rankLabelOf)).toEqual(["#1", "#2", "#3"]);
    expect(within(rows[0]).getByText("Casey Young")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Zoe Brooks")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Dana Diaz")).toBeInTheDocument();
    expect(screen.queryByText("Aaron Abbott")).not.toBeInTheDocument();
  });

  it("a seller whose every premium is unknown follows the AP sellers and precedes agents with no sale", async () => {
    h.autoResult = rpcOk([
      rpcRow({ agent_id: AG1, first_name: "Aaron", last_name: "Abbott", policies_sold: 0, calls_made: 80, annualized_premium: 0 }),
      rpcRow({ agent_id: AG2, first_name: "Dana", last_name: "Diaz", policies_sold: 2, unknown_premiums: 2, calls_made: 1, annualized_premium: 0 }),
      rpcRow({ agent_id: AG3, first_name: "Casey", last_name: "Young", policies_sold: 1, calls_made: 1, annualized_premium: 1200 }),
    ]);
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(rankedRows()).toHaveLength(2));
    const rows = rankedRows();
    expect(within(rows[0]).getByText("Casey Young")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Dana Diaz")).toBeInTheDocument();
    // Ranks 1–2 of the page's AP ranking; the agent with no sale is not dressed up as #3.
    expect(screen.queryByText("Aaron Abbott")).not.toBeInTheDocument();
  });
});

describe("standings preview rows", () => {
  it("renders each agent's profile photo, with the existing initials fallback when there is no photo", async () => {
    imagesLoadInstantly();
    h.photoRows = [{ id: AG1, avatar_url: AVERY_PHOTO }, { id: AG2, avatar_url: null }, { id: AG3, avatar_url: "   " }];
    h.autoResult = rpcOk([
      rpcRow({ avatar_url: AVERY_PHOTO }),
      rpcRow({ agent_id: AG2, first_name: "Blake", last_name: "Brooks", avatar_url: null, policies_sold: 2 }),
      rpcRow({ agent_id: AG3, first_name: "Casey", last_name: "Cole", avatar_url: "   ", policies_sold: 1 }),
    ]);
    render(<LeaderboardWidget organizationId={ORG} userId={AG4} />);
    await waitFor(() => expect(rankedRows()).toHaveLength(3));
    await screen.findByRole("img", { name: "Avery Adams" });
    const [avery, blake, casey] = rankedRows();

    const photo = within(avery).getByRole("img", { name: "Avery Adams" });
    expect(photo).toHaveAttribute("src", AVERY_PHOTO);
    expect(within(avery).queryByText("AA")).not.toBeInTheDocument();

    expect(within(blake).queryByRole("img")).not.toBeInTheDocument();
    expect(within(blake).getByText("BB")).toBeInTheDocument();
    expect(within(casey).queryByRole("img")).not.toBeInTheDocument();
    expect(within(casey).getByText("CC")).toBeInTheDocument();

    // Photos and fallbacks share one consistent size.
    for (const avatarRoot of [
      photo.parentElement,
      within(blake).getByText("BB").parentElement,
      within(casey).getByText("CC").parentElement,
    ]) {
      expect(avatarRoot).toHaveClass("h-10", "w-10");
    }
  });

  it("renders a neutral placeholder name and initials when a profile has no name", async () => {
    h.autoResult = rpcOk([rpcRow({ first_name: "", last_name: "" })]);
    render(<LeaderboardWidget organizationId={ORG} userId={AG4} />);
    await waitFor(() => expect(rankedRows()).toHaveLength(1));
    const [row] = rankedRows();
    expect(within(row).getByText("Unnamed agent")).toBeInTheDocument();
    expect(within(row).getByText("?")).toBeInTheDocument();
    expect(rankLabelOf(row)).toBe("#1");
  });

  it.each([
    ["the user is in the top 3", AG1],
    ["the user is outside the top 3", AG4],
  ])("shows no points, wins, trophies, Your Standing card or motivational copy when %s", async (_label, userId) => {
    h.autoResult = rpcOk([
      ...THREE_ROWS.map((r, i) => ({ ...r, policies_sold: 987 - i })),
      rpcRow({ agent_id: AG4, first_name: "Dana", last_name: "Diaz", policies_sold: 1 }),
    ]);
    const { container } = render(<LeaderboardWidget organizationId={ORG} userId={userId} />);
    await waitFor(() => expect(rankedRows()).toHaveLength(3));

    // Per-element queries: concatenated textContent ("987pts") has no word boundary.
    expect(screen.queryAllByText(/\bpts\b/i)).toHaveLength(0);
    expect(screen.queryAllByText(/\bpoints?\b/i)).toHaveLength(0);
    expect(screen.queryAllByText(/\bwins?\b/i)).toHaveLength(0);
    expect(screen.queryAllByText(/98[567]/)).toHaveLength(0);
    expect(screen.queryByText(/Your Standing/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/On the podium!/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Keep pushing!/i)).not.toBeInTheDocument();
    expect(container.querySelector(".lucide-trophy, .lucide-medal, .lucide-star")).toBeNull();
    // No award-style decoration of any kind inside the standings rows.
    expect(screen.getByRole("list", { name: /top agents/i }).querySelector("svg")).toBeNull();
  });

  it("marks only the current user's row, with a subtle tint and a small You label and no score", async () => {
    render(<LeaderboardWidget organizationId={ORG} userId={AG2} />);
    await waitFor(() => expect(rankedRows()).toHaveLength(3));
    const [first, mine, third] = rankedRows();

    expect(within(mine).getByText("Blake Brooks")).toBeInTheDocument();
    expect(within(mine).getByText("You")).toBeInTheDocument();
    expect(mine).toHaveClass("bg-primary/5");
    for (const other of [first, third]) {
      expect(within(other).queryByText("You")).not.toBeInTheDocument();
      expect(other).not.toHaveClass("bg-primary/5");
    }
    expect(screen.getAllByText("You")).toHaveLength(1);
    expect(within(mine).queryAllByText(/\d/).filter((el) => el.textContent !== "#2")).toHaveLength(0);
  });

  it("marks no row and adds no standing card when the current user is outside the top 3", async () => {
    // Dana has a sale but ranks #4 (1–1 tie with Cole, broken by last name).
    h.autoResult = rpcOk([
      ...THREE_ROWS,
      rpcRow({ agent_id: AG4, first_name: "Dana", last_name: "Diaz", policies_sold: 1 }),
    ]);
    render(<LeaderboardWidget organizationId={ORG} userId={AG4} />);
    await waitFor(() => expect(rankedRows()).toHaveLength(3));

    expect(screen.queryByText("You")).not.toBeInTheDocument();
    expect(screen.queryByText("Dana Diaz")).not.toBeInTheDocument();
    for (const row of rankedRows()) expect(row).not.toHaveClass("bg-primary/5");
  });

  it("View Full Standings navigates to /leaderboard", async () => {
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(rankedRows()).toHaveLength(3));
    fireEvent.click(screen.getByRole("button", { name: /View Full Standings/i }));
    expect(navigateSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy).toHaveBeenCalledWith("/leaderboard");
  });
});

describe("zero-activity month", () => {
  it("shows the neutral no-sales message instead of an alphabetical #1/#2/#3 when nobody has sold", async () => {
    h.autoResult = rpcOk([
      rpcRow({ policies_sold: 0 }),
      rpcRow({ agent_id: AG2, first_name: "Blake", last_name: "Brooks", policies_sold: 0 }),
      rpcRow({ agent_id: AG3, first_name: "Casey", last_name: "Cole", policies_sold: 0 }),
    ]);
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText(NO_SALES_COPY)).toBeInTheDocument());

    expect(screen.queryByRole("list", { name: /top agents/i })).not.toBeInTheDocument();
    expect(screen.queryAllByText(/^#\d+$/)).toHaveLength(0);
    for (const name of ["Avery Adams", "Blake Brooks", "Casey Cole"]) {
      expect(screen.queryByText(name)).not.toBeInTheDocument();
    }
    expect(screen.queryByText("You")).not.toBeInTheDocument();
    expect(screen.queryByText("No sales data yet")).not.toBeInTheDocument();
    expect(screen.queryByText("Couldn't load standings")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /View Full Standings/i })).toBeInTheDocument();
    // Still the canonical source — the safeguard is presentation only.
    expect(callsTo("get_org_leaderboard_stats").length).toBeGreaterThan(0);
  });

  it("does not present a lone zero-sales agent as #1 either", async () => {
    h.autoResult = rpcOk([rpcRow({ policies_sold: 0 })]);
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText(NO_SALES_COPY)).toBeInTheDocument());
    expect(screen.queryByRole("list", { name: /top agents/i })).not.toBeInTheDocument();
    expect(screen.queryByText("You")).not.toBeInTheDocument();
  });

  it("keeps the stale note (with a working Retry) when a refresh fails over a zero-sales snapshot, and states the snapshot time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const zeroRows = THREE_ROWS.map((r) => ({ ...r, policies_sold: 0 }));
    h.autoResult = rpcOk(zeroRows);
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={0} />);
    await waitFor(() => expect(screen.getByText(NO_SALES_COPY)).toBeInTheDocument());

    // The Dashboard's Refresh (a bounded manual run) fails 30 s later.
    vi.setSystemTime(new Date(Date.now() + 31_000));
    h.autoResult = transientFailure;
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={1} />);
    await waitFor(() => expect(screen.getByText(/Refresh failed — showing results from/i)).toBeInTheDocument());
    // "No sales" is only known as of the snapshot, not now.
    expect(screen.getByText(/^No sales recorded as of /)).toBeInTheDocument();
    expect(screen.queryByText(NO_SALES_COPY)).not.toBeInTheDocument();

    vi.setSystemTime(new Date(Date.now() + 31_000));
    h.autoResult = rpcOk(zeroRows);
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => expect(screen.queryByText(/Refresh failed/i)).not.toBeInTheDocument());
    expect(screen.getByText(NO_SALES_COPY)).toBeInTheDocument();
  });

  // Zero-sale agents only tie, so in a partly-zero month they never fill the
  // remaining slots: sellers only, ranks unchanged. The viewer (Avery, first
  // alphabetically and so first among the zero ties) has no sale in each case.
  it.each([
    ["one agent has sold", { Blake: 3 }, ["#1 Blake Brooks"]],
    ["two agents have sold", { Blake: 3, Dana: 5 }, ["#1 Dana Diaz", "#2 Blake Brooks"]],
    [
      "three or more agents have sold",
      { Blake: 3, Dana: 5, Casey: 1, Evan: 2 },
      ["#1 Dana Diaz", "#2 Blake Brooks", "#3 Evan Ellis"],
    ],
  ])("shows only agents with a sale when %s", async (_label, sold, expected) => {
    const roster = [
      rpcRow({ agent_id: AG1, first_name: "Avery", last_name: "Adams" }),
      rpcRow({ agent_id: AG2, first_name: "Blake", last_name: "Brooks" }),
      rpcRow({ agent_id: AG3, first_name: "Casey", last_name: "Cole" }),
      rpcRow({ agent_id: AG4, first_name: "Dana", last_name: "Diaz" }),
      rpcRow({ agent_id: "aaaa0000-0000-0000-0000-000000000005", first_name: "Evan", last_name: "Ellis" }),
    ].map((r) => ({ ...r, policies_sold: (sold as Record<string, number>)[r.first_name] ?? 0 }));
    h.autoResult = rpcOk(roster);
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(rankedRows()).toHaveLength(expected.length));

    const shown = rankedRows().map((row) => `${rankLabelOf(row)} ${within(row).getByRole("paragraph").textContent}`);
    expect(shown).toEqual(expected);
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
    expect(screen.queryByText("You")).not.toBeInTheDocument();
    expect(screen.queryByText(NO_SALES_COPY)).not.toBeInTheDocument();
  });

  it("shows only agents with a sale in the group view too", async () => {
    h.agencyGroup = GROUP;
    h.autoResult = byRpc(
      rpcOk(THREE_ROWS),
      rpcOk([groupRow({ policies_sold: 2 }), groupRow({ agent_id: AG3, agent_first_name: "Hana", agent_last_name: "Hill", policies_sold: 0 })]),
    );
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await waitFor(() => expect(screen.getByText("Gale Grant")).toBeInTheDocument());
    expect(rankedRows()).toHaveLength(1);
    expect(screen.queryByText("Hana Hill")).not.toBeInTheDocument();
  });

  it("applies the same safeguard to the group view", async () => {
    h.agencyGroup = GROUP;
    h.autoResult = byRpc(rpcOk(THREE_ROWS), rpcOk(GROUP_ROWS.map((r) => ({ ...r, policies_sold: 0 }))));
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await waitFor(() => expect(screen.getByText(NO_SALES_COPY)).toBeInTheDocument());
    expect(screen.queryByText("Gale Grant")).not.toBeInTheDocument();
    expect(screen.queryByText("North Agency")).not.toBeInTheDocument();

    // The toggle stays available, so the user is never stuck in the group view.
    fireEvent.click(screen.getByRole("button", { name: "My Agency" }));
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    expect(screen.queryByText(NO_SALES_COPY)).not.toBeInTheDocument();
  });
});

describe("on-widget notes (material only)", () => {
  const ROUTINE_NOTES = /Active agents ·|As of |policies with unknown premium|Talk time includes|Stored call duration|unknown provenance/;

  it("after a successful load shows no routine caption and no premium or talk-time note", async () => {
    h.autoResult = rpcOk(THREE_ROWS.map((r) => ({ ...r, unknown_premiums: 1, estimated_duration_calls: 2, unknown_duration_calls: 3, conflicting_duration_calls: 1 })));
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(rankedRows()).toHaveLength(3));
    expect(screen.queryAllByText(ROUTINE_NOTES)).toHaveLength(0);
    expect(screen.queryByText(/Outside active roster/)).not.toBeInTheDocument();
  });

  it("qualifies 'No sales recorded yet this month.' with the activity outside the active roster", async () => {
    h.excluded = { calls_made: 0, appointments_set: 0, policies_sold: 2 };
    h.autoResult = rpcOk(THREE_ROWS.map((r) => ({ ...r, policies_sold: 0 })));
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText(NO_SALES_COPY)).toBeInTheDocument());
    expect(screen.getAllByText(/Outside active roster/)).toHaveLength(1);
    expect(screen.getByText("Outside active roster: 0 calls, 2 policies")).toBeInTheDocument();
    expect(screen.queryByText(/appointment/i)).not.toBeInTheDocument();
    expect(screen.queryAllByText(ROUTINE_NOTES)).toHaveLength(0);
  });
});

describe("empty roster", () => {
  it("shows the neutral empty state — no list, no trophy, no error", async () => {
    h.autoResult = rpcOk([]);
    const { container } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("No sales data yet")).toBeInTheDocument());

    expect(container.querySelector(".lucide-users")).not.toBeNull();
    expect(container.querySelector(".lucide-trophy")).toBeNull();
    expect(screen.queryByRole("list", { name: /top agents/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Couldn't load standings")).not.toBeInTheDocument();
    expect(screen.queryByText(NO_SALES_COPY)).not.toBeInTheDocument();
  });
});

describe("agency group view", () => {
  it("Group loads get_agency_group_leaderboard for the month, ranks it, and shows org names as secondary text", async () => {
    h.agencyGroup = GROUP;
    h.autoResult = byRpc(rpcOk(THREE_ROWS), rpcOk(GROUP_ROWS));
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await waitFor(() => expect(screen.getByText("Gale Grant")).toBeInTheDocument());

    const groupCalls = callsTo("get_agency_group_leaderboard");
    expect(groupCalls).toHaveLength(1);
    expect(groupCalls[0].args).toEqual({ p_group_id: GROUP.groupId, p_period: "month" });

    const [first, second] = rankedRows();
    expect(rankLabelOf(first)).toBe("#1");
    expect(within(first).getByText("Gale Grant")).toBeInTheDocument();
    expect(within(first).getByText("North Agency")).toBeInTheDocument();
    expect(rankLabelOf(second)).toBe("#2");
    expect(within(second).getByText("Hana Hill")).toBeInTheDocument();
    expect(within(second).getByText("South Agency")).toBeInTheDocument();
    expect(h.fromTables).toEqual(["profiles"]);

    // The current user (AG1 = Gale Grant here) is marked in the group view too.
    expect(within(first).getByText("You")).toBeInTheDocument();
    expect(first).toHaveClass("bg-primary/5");
    expect(within(second).queryByText("You")).not.toBeInTheDocument();
    expect(second).not.toHaveClass("bg-primary/5");
  });

  it("removes the Group snapshot when a refresh reports lost membership", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    h.agencyGroup = GROUP;
    h.autoResult = byRpc(rpcOk(THREE_ROWS), rpcOk(GROUP_ROWS));
    const view = (n: number) => <LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={n} />;
    const { rerender } = render(view(0));
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await waitFor(() => expect(screen.getByText("Gale Grant")).toBeInTheDocument());
    vi.setSystemTime(new Date(Date.now() + 31_000));
    h.autoResult = byRpc(rpcOk(THREE_ROWS), rpcFail());
    rerender(view(1));
    await waitFor(() => expect(screen.getByText("Couldn't load standings")).toBeInTheDocument());
    expect(screen.queryByText("Gale Grant")).not.toBeInTheDocument();
    expect(screen.queryByText("North Agency")).not.toBeInTheDocument();
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
  });

  it("stays on Group with a truthful error when the group RPC fails (D-12) — no silent switch to the org endpoint — and Retry re-requests the group", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    h.agencyGroup = GROUP;
    h.autoResult = byRpc(rpcOk(THREE_ROWS), rpcFail());
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    const orgCallsBefore = callsTo("get_org_leaderboard_stats").length;

    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await waitFor(() => expect(screen.getByText("Couldn't load standings")).toBeInTheDocument());
    // Group rows were never loaded, and org rows are not shown under Group.
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
    expect(callsTo("get_org_leaderboard_stats")).toHaveLength(orgCallsBefore);
    expect(callsTo("get_agency_group_leaderboard")).toHaveLength(1);

    // Retry is bounded (30 s), then really re-requests the group.
    vi.setSystemTime(new Date(Date.now() + 31_000));
    h.autoResult = byRpc(rpcOk(THREE_ROWS), rpcOk(GROUP_ROWS));
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => expect(callsTo("get_agency_group_leaderboard")).toHaveLength(2));
    await waitFor(() => expect(screen.getByText("Gale Grant")).toBeInTheDocument());

    // My Agency is still one click away.
    fireEvent.click(screen.getByRole("button", { name: "My Agency" }));
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
  });

  it("never shows Group rows under My Agency: a failing org load there is an error state, not the group snapshot", async () => {
    h.agencyGroup = GROUP;
    let orgFails = false;
    h.autoResult = byRpc(() => (orgFails ? rpcFail()() : rpcOk(THREE_ROWS)()), rpcOk(GROUP_ROWS));
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await waitFor(() => expect(screen.getByText("North Agency")).toBeInTheDocument());

    orgFails = true;
    fireEvent.click(screen.getByRole("button", { name: "My Agency" }));
    await waitFor(() => expect(screen.getByText("Couldn't load standings")).toBeInTheDocument());
    expect(screen.queryByText("Gale Grant")).not.toBeInTheDocument();
    expect(screen.queryByText("Hana Hill")).not.toBeInTheDocument();
    expect(screen.queryByText("North Agency")).not.toBeInTheDocument();
    expect(screen.queryByText("South Agency")).not.toBeInTheDocument();
  });
});

describe("truthful failure states", () => {
  it("shows the error state with a bounded Retry on initial failure — never the fake empty board — and Retry recovers", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    h.autoResult = rpcFail();
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);

    await waitFor(() => expect(screen.getByText("Couldn't load standings")).toBeInTheDocument());
    expect(screen.queryByText("No sales data yet")).not.toBeInTheDocument();
    expect(screen.queryByText(NO_SALES_COPY)).not.toBeInTheDocument();

    // Too soon: the Retry is announced as not yet available and sends nothing.
    const retry = screen.getByRole("button", { name: /Retry/i });
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(retry).toHaveAccessibleDescription(/Retry available at/);
    h.autoResult = rpcOk(THREE_ROWS);
    fireEvent.click(retry);
    await flush();
    expect(h.rpcCalls).toHaveLength(1);

    vi.setSystemTime(new Date(Date.now() + 31_000));
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    expect(screen.queryByText("Couldn't load standings")).not.toBeInTheDocument();
    expect(h.rpcCalls).toHaveLength(2);
  });

  it("keeps the last ranked snapshot behind the stale note when a same-viewer refresh fails", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={0} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());

    vi.setSystemTime(new Date(Date.now() + 31_000));
    h.autoResult = transientFailure;
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={1} />);
    await waitFor(() => expect(screen.getByText(/Refresh failed — showing results from/i)).toBeInTheDocument());
    // Never blanked into "No sales data yet" or fake zeros, and no skeleton flash.
    expect(screen.getByText("Avery Adams")).toBeInTheDocument();
    expect(screen.queryByText("No sales data yet")).not.toBeInTheDocument();

    vi.setSystemTime(new Date(Date.now() + 31_000));
    h.autoResult = rpcOk(THREE_ROWS);
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => expect(screen.queryByText(/Refresh failed/i)).not.toBeInTheDocument());
    expect(screen.getByText("Avery Adams")).toBeInTheDocument();
  });
});

describe("stale-response protection", () => {
  it("a superseded in-flight response cannot commit, or end the newer request's loading state; the newest one renders", async () => {
    h.mode = "manual";
    const { rerender, container } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(h.pending).toHaveLength(1));
    // Loading renders the three row placeholders, never a blank widget.
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(3);

    // Supersede the first request (cleanup cancels it) before it resolves.
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG2} />);
    await waitFor(() => expect(h.pending).toHaveLength(2));

    // The cancelled request resolves late with different data — must not render,
    // and must not flip the still-pending newer request into a fake empty board.
    act(() => {
      h.pending[0]({ data: [rpcRow({ first_name: "Stale" })], error: null });
    });
    await flush();
    expect(screen.queryByText("Stale Adams")).not.toBeInTheDocument();
    expect(screen.queryByText("No sales data yet")).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: /top agents/i })).not.toBeInTheDocument();
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(3);

    act(() => {
      h.pending[1]({ data: [rpcRow({ first_name: "Fresh" })], error: null });
    });
    await flush();
    await waitFor(() => expect(screen.getByText("Fresh Adams")).toBeInTheDocument());
    expect(screen.queryByText("Stale Adams")).not.toBeInTheDocument();
  });

  it("a superseded org response that resolves AFTER the newest one cannot overwrite it", async () => {
    h.mode = "manual";
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(h.pending).toHaveLength(1));
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG2} />);
    await waitFor(() => expect(h.pending).toHaveLength(2));

    act(() => {
      h.pending[1]({ data: [rpcRow({ first_name: "Fresh" })], error: null });
    });
    await waitFor(() => expect(screen.getByText("Fresh Adams")).toBeInTheDocument());

    act(() => {
      h.pending[0]({ data: [rpcRow({ first_name: "Stale" })], error: null });
    });
    await flush();
    expect(screen.getByText("Fresh Adams")).toBeInTheDocument();
    expect(screen.queryByText("Stale Adams")).not.toBeInTheDocument();
  });

  it("a superseded group response that resolves AFTER the newest one cannot overwrite it", async () => {
    h.agencyGroup = GROUP;
    h.mode = "manual";
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(h.pending).toHaveLength(1));
    act(() => {
      h.pending[0]({ data: THREE_ROWS, error: null });
    });
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await waitFor(() => expect(h.pending).toHaveLength(2));
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG2} />);
    await waitFor(() => expect(h.pending).toHaveLength(3));
    expect(callsTo("get_agency_group_leaderboard")).toHaveLength(2);

    act(() => {
      h.pending[2]({ data: [groupRow({ agent_first_name: "Fresh" })], error: null });
    });
    await waitFor(() => expect(screen.getByText("Fresh Grant")).toBeInTheDocument());

    act(() => {
      h.pending[1]({ data: [groupRow({ agent_first_name: "Stale" })], error: null });
    });
    await flush();
    expect(screen.getByText("Fresh Grant")).toBeInTheDocument();
    expect(screen.queryByText("Stale Grant")).not.toBeInTheDocument();
  });
});

// ── Leaderboard recovery (2026-09-25): request discipline + truthful maintenance ──

const rpcMaintenance = () => () => ({
  data: null,
  error: { code: "PT503", message: "Standings temporarily paused", hint: "Avoid repeated retries.", details: null },
});

describe("maintenance and refresh discipline", () => {
  it("with nothing loaded, the pause reads as maintenance; Retry waits for the hold and nothing promises an automatic check", async () => {
    h.autoResult = rpcMaintenance();
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Standings are paused for maintenance.")).toBeInTheDocument());
    expect(screen.getByText("The leaderboard is temporarily unavailable.")).toBeInTheDocument();
    expect(screen.queryByText(/automatically/i)).not.toBeInTheDocument();
    expect(screen.queryByText("No sales data yet")).not.toBeInTheDocument();
    const retry = screen.getByRole("button", { name: /Retry/i });
    expect(retry).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(retry);
    await flush();
    expect(h.rpcCalls).toHaveLength(1);
  });

  it("over a snapshot, maintenance keeps the rows and names their time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={0} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());

    vi.setSystemTime(new Date(Date.now() + 31_000));
    h.autoResult = rpcMaintenance();
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={1} />);
    await waitFor(() =>
      expect(screen.getByText(/Standings are paused for maintenance — showing results from/)).toBeInTheDocument(),
    );
    expect(screen.getByText("Avery Adams")).toBeInTheDocument();
  });

  it("a remount (edit-mode toggle, hide/restore) never counts as a Refresh click", async () => {
    // During an error backoff a remount's initial load is held, while a manual
    // run 30 s after the last request would be sent — so a remount that counted
    // as a click would be visible as an extra request.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.spyOn(Math, "random").mockReturnValue(1); // backoff = 30 s + 20 % = 36 s
    h.autoResult = rpcFail();
    const first = render(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={3} />);
    await waitFor(() => expect(screen.getByText("Couldn't load standings")).toBeInTheDocument());
    first.unmount();
    expect(callsTo("get_org_leaderboard_stats")).toHaveLength(1);

    vi.setSystemTime(new Date(Date.now() + 31_000));
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={3} />);
    await waitFor(() => expect(screen.getByText("Couldn't load standings")).toBeInTheDocument());
    await flush();
    expect(callsTo("get_org_leaderboard_stats")).toHaveLength(1);
  });

  it("a Refresh within 30 s of the last load sends nothing and says when standings can refresh", async () => {
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={0} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={1} />);
    await waitFor(() => expect(screen.getByText(/Standings can refresh again at/)).toBeInTheDocument());
    expect(callsTo("get_org_leaderboard_stats")).toHaveLength(1);
    expect(screen.getByText("Avery Adams")).toBeInTheDocument();
  });

  it("group info arriving after mount does not send a second org request", async () => {
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    h.agencyGroup = GROUP;
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await flush();
    expect(screen.getByRole("button", { name: "Group" })).toBeInTheDocument();
    expect(callsTo("get_org_leaderboard_stats")).toHaveLength(1);
  });

  it("a different viewer never sees the previous viewer's rows", async () => {
    const { rerender, container } = render(<LeaderboardWidget userId={AG1} organizationId={ORG} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    h.mode = "manual";
    rerender(<LeaderboardWidget userId={AG2} organizationId="0f000000-0000-0000-0000-0000000000bb" />);
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(3);
  });
});

describe("review follow-ups", () => {
  it("a view switch never shows the other view's rows while it loads", async () => {
    h.agencyGroup = GROUP;
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    h.mode = "manual";
    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await waitFor(() => expect(h.pending).toHaveLength(1));
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
    act(() => {
      h.pending[0]({ data: GROUP_ROWS, error: null });
    });
    await waitFor(() => expect(screen.getByText("Gale Grant")).toBeInTheDocument());
  });

  it("sends nothing until the viewer's organization is known", async () => {
    const { rerender } = render(<LeaderboardWidget organizationId={null} userId={AG1} />);
    await flush();
    expect(h.rpcCalls).toHaveLength(0);
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    expect(h.rpcCalls).toHaveLength(1);
  });
});

describe("review round 2", () => {
  it("an empty roster still says when a too-early Refresh can run", async () => {
    h.autoResult = rpcOk([]);
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={0} />);
    await waitFor(() => expect(screen.getByText("No sales data yet")).toBeInTheDocument());
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={1} />);
    await waitFor(() => expect(screen.getByText(/Standings can refresh again at/)).toBeInTheDocument());
    expect(h.rpcCalls).toHaveLength(1);
  });
});

describe("rev 1.2: coordinated refresh and offline", () => {
  const setOnline = (online: boolean, dispatch = true) => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
    if (dispatch) window.dispatchEvent(new Event(online ? "online" : "offline"));
  };
  const setVisibility = (state: "visible" | "hidden", dispatch = true) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    if (dispatch) document.dispatchEvent(new Event("visibilitychange"));
  };

  afterEach(() => {
    Reflect.deleteProperty(navigator, "onLine");
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("a Refresh the gate spaces (or holds) is reported deferred at once — it never holds up the other sections", async () => {
    const tracker = new DashboardRefreshTracker();
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={0} refreshTracker={tracker} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    expect(tracker.mountedSections()).toEqual(["leaderboard"]);
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={1} refreshTracker={tracker} />);
    let summary!: Awaited<ReturnType<DashboardRefreshTracker["wait"]>>;
    await act(async () => {
      summary = await tracker.wait(1);
    });
    expect(summary.outcomes.leaderboard).toMatchObject({ status: "deferred" });
    expect(summary.pending).toEqual([]);
    expect(callsTo("get_org_leaderboard_stats")).toHaveLength(1);
  });

  it("a successful Refresh completes while its separate photo revalidation is still pending", async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 8, 26, 12));
    const tracker = new DashboardRefreshTracker();
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={0} refreshTracker={tracker} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText("Avery Adams")).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(301_000); });
    h.holdPhotos = true;
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={1} refreshTracker={tracker} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(h.photosPending).toHaveLength(1);
    let summary!: Awaited<ReturnType<DashboardRefreshTracker["wait"]>>;
    await act(async () => { summary = await tracker.wait(1); });
    expect(summary.pending).toEqual([]);
    expect(summary.outcomes.leaderboard).toEqual({ status: "ok" });
    expect(screen.getByText("Avery Adams")).toBeInTheDocument();
    await act(async () => h.photosPending[0]({ data: null, error: { message: "photo unavailable" } }));
    expect(screen.queryByText(/Couldn't load standings/)).toBeNull();
  });

  it("an offline mount sends nothing, says it is offline (no Retry that cannot succeed), and loads once on reconnect", async () => {
    setOnline(false, false);
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Standings are not updating.")).toBeInTheDocument());
    expect(screen.getByText("You're offline — standings can't load until you reconnect.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Retry/i })).not.toBeInTheDocument();
    expect(screen.queryByText("No sales data yet")).not.toBeInTheDocument();
    expect(h.rpcCalls).toHaveLength(0);

    act(() => setOnline(true));
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    expect(callsTo("get_org_leaderboard_stats")).toHaveLength(1);
  });

  it("a background mount shown while still offline says it is offline — never an endless skeleton", async () => {
    setVisibility("hidden", false);
    const { container } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await flush();
    expect(h.rpcCalls).toHaveLength(0);
    act(() => setOnline(false));
    act(() => setVisibility("visible"));
    await waitFor(() => expect(screen.getByText("Standings are not updating.")).toBeInTheDocument());
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(0);
    act(() => setOnline(true));
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    expect(callsTo("get_org_leaderboard_stats")).toHaveLength(1);
  });

  it("a view switch and a Refresh while offline, then reconnect: one read for the view, never 'No sales data yet' without a read", async () => {
    h.agencyGroup = GROUP;
    h.autoResult = byRpc(rpcOk(THREE_ROWS), rpcOk(GROUP_ROWS));
    const tracker = new DashboardRefreshTracker();
    const { rerender } = render(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={0} refreshTracker={tracker} />);
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());

    act(() => setOnline(false));
    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await waitFor(() => expect(screen.getByText("Standings are not updating.")).toBeInTheDocument());
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
    rerender(<LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={1} refreshTracker={tracker} />);
    let summary!: Awaited<ReturnType<DashboardRefreshTracker["wait"]>>;
    await act(async () => {
      summary = await tracker.wait(1);
    });
    expect(summary.outcomes.leaderboard).toEqual({ status: "inactive" });
    expect(callsTo("get_agency_group_leaderboard")).toHaveLength(0);

    act(() => setOnline(true));
    await waitFor(() => expect(screen.getByText("Hana Hill")).toBeInTheDocument());
    expect(callsTo("get_agency_group_leaderboard")).toHaveLength(1);
    expect(screen.queryByText("No sales data yet")).not.toBeInTheDocument();
  });

  it("after a failure, an offline view switch shows the offline state — not the other view's error", async () => {
    h.agencyGroup = GROUP;
    h.autoResult = byRpc(rpcFail(), rpcOk(GROUP_ROWS));
    render(<LeaderboardWidget organizationId={ORG} userId={AG1} />);
    await waitFor(() => expect(screen.getByText("Couldn't load standings")).toBeInTheDocument());
    act(() => setOnline(false));
    fireEvent.click(screen.getByRole("button", { name: "Group" }));
    await waitFor(() => expect(screen.getByText("Standings are not updating.")).toBeInTheDocument());
    expect(screen.queryByText("Couldn't load standings")).not.toBeInTheDocument();
  });
});

describe("rev 1.3: the month is part of the snapshot identity", () => {
  const SEPT = new Date(2026, 8, 30, 23, 58);
  const OCT = new Date(2026, 9, 1, 0, 5);
  const view = (signal: number) => <LeaderboardWidget organizationId={ORG} userId={AG1} refreshSignal={signal} />;
  const setOnline = (online: boolean, dispatch = true) => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
    if (dispatch) window.dispatchEvent(new Event(online ? "online" : "offline"));
  };

  afterEach(() => {
    Reflect.deleteProperty(navigator, "onLine");
  });

  const loadSeptember = async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SEPT);
    const utils = render(view(0));
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    vi.setSystemTime(OCT);
    return utils;
  };

  it("September loaded, the clock in October, and the Refresh fails: never September's podium under 'this month'", async () => {
    const { rerender } = await loadSeptember();
    h.autoResult = rpcFail();
    rerender(view(1));
    await waitFor(() => expect(screen.getByText("Couldn't load standings")).toBeInTheDocument());
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: /top agents this month/i })).not.toBeInTheDocument();
    expect(callsTo("get_org_leaderboard_stats").at(-1)!.args.p_period).toBe("month");
  });

  it("a new-month Refresh deferred offline never shows September's podium", async () => {
    const { rerender } = await loadSeptember();
    act(() => setOnline(false));
    rerender(view(1));
    await waitFor(() => expect(screen.getByText("Standings are not updating.")).toBeInTheDocument());
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
    expect(callsTo("get_org_leaderboard_stats")).toHaveLength(1);
  });

  it("a new-month Refresh held by maintenance never shows September's podium", async () => {
    const { rerender } = await loadSeptember();
    // Another read of this viewer meets the pause: the endpoint is now held.
    await act(async () => {
      await getLeaderboardRequestGate(`${AG1}:${ORG}`).run({
        endpoint: "org_standings",
        channel: "standings",
        key: "elsewhere",
        mode: "initial",
        owner: {},
        load: () => Promise.resolve({ data: null, error: { code: "PT503" } }),
      });
    });
    const sent = h.rpcCalls.length;
    rerender(view(1));
    await waitFor(() => expect(screen.getByText("Standings are paused for maintenance.")).toBeInTheDocument());
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
    expect(h.rpcCalls).toHaveLength(sent);
  });

  // A September Refresh still on the wire at local midnight settles in October.
  const refreshAcrossMidnight = async (answer: { data: unknown; error: unknown }) => {
    const { rerender } = await loadSeptember();
    vi.setSystemTime(new Date(2026, 8, 30, 23, 59, 40));
    h.mode = "manual";
    rerender(view(1));
    await waitFor(() => expect(callsTo("get_org_leaderboard_stats")).toHaveLength(2));
    expect(callsTo("get_org_leaderboard_stats")[1].args.p_period).toBe("month");
    vi.setSystemTime(new Date(2026, 9, 1, 0, 0, 5));
    await act(async () => {
      h.pending[0](answer);
    });
    return rerender;
  };

  it("a Refresh that fails after midnight never keeps September's podium", async () => {
    await refreshAcrossMidnight(rpcFail()());
    await waitFor(() => expect(screen.getByText("Couldn't load standings")).toBeInTheDocument());
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
    expect(screen.queryByText(/showing results from/)).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: /top agents this month/i })).not.toBeInTheDocument();
  });

  it("September's rows answered after midnight are never committed as this month's; the next Refresh loads October", async () => {
    const rerender = await refreshAcrossMidnight(rpcOk(THREE_ROWS)());
    await waitFor(() => expect(screen.getByText("Couldn't load standings")).toBeInTheDocument());
    expect(screen.queryByText("Avery Adams")).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: /top agents this month/i })).not.toBeInTheDocument();
    // Nothing is on screen for October, so the next Refresh is a first load (not spaced).
    h.mode = "auto";
    rerender(view(2));
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    const calls = callsTo("get_org_leaderboard_stats");
    expect(calls).toHaveLength(3);
    expect(calls[2].args.p_period).toBe("month");
  });

  it("a same-month failed Refresh still keeps the snapshot (unchanged)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 1, 9, 0));
    const { rerender } = render(view(0));
    await waitFor(() => expect(screen.getByText("Avery Adams")).toBeInTheDocument());
    vi.setSystemTime(new Date(2026, 9, 1, 9, 1));
    h.autoResult = transientFailure;
    rerender(view(1));
    await waitFor(() => expect(screen.getByText(/Refresh failed — showing results from/)).toBeInTheDocument());
    expect(screen.getByText("Avery Adams")).toBeInTheDocument();
  });

  it("no polling: crossing into a new month with no Refresh sends nothing", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
    vi.setSystemTime(SEPT);
    render(view(0));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByText("Avery Adams")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60 * 60_000);
    });
    expect(h.rpcCalls).toHaveLength(1);
  });
});
