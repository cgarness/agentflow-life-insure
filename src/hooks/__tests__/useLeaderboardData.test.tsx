import { performanceEnvelope, performanceFeed } from "@/test/fixtures/performance";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, waitFor, act, cleanup } from "@testing-library/react";
import { startOfDay, startOfMonth, startOfWeek } from "date-fns";

/**
 * Regression suite for the organization-leaderboard RLS accuracy fix.
 *
 * The defect being locked out: the org view used to reconstruct every agent's
 * metrics from raw `calls` / `appointments` / `clients` queries in the browser.
 * Under Agent RLS those queries silently return only the caller's own rows, so
 * every other agent rendered with fabricated zero/partial standings — and any
 * query error was also swallowed into zeros. Standings must come from the
 * `get_leaderboard_snapshot` aggregate RPC, and an RPC failure must surface an
 * explicit error state, never a plausible-looking zero board.
 */

const h = vi.hoisted(() => {
  const state = {
    rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
    rpcSelections: [] as string[],
    feedRequests: 0,
    feedArgs: [] as Record<string, unknown>[],
    fromTables: [] as string[],
    signals: [] as AbortSignal[],
    channelBindings: [] as Array<{ table: string; event: string }>,
    winInsert: null as null | ((payload: { new: Record<string, unknown> }) => void),
    /** When set, each wins read waits for a manual resolve. */
    holdWins: false,
    holdPhotos: false,
    photosPending: [] as Array<(v: { data: unknown; error: unknown }) => void>,
    winsPending: [] as Array<(v: { data: unknown; error: unknown }) => void>,
    subscribeCount: 0,
    removeChannelCount: 0,
    userId: "aaaa0000-0000-0000-0000-000000000001",
    orgId: "0f000000-0000-0000-0000-0000000000aa",
    groupWatch: undefined as undefined | { displayedOrgs: string[]; returnHome: () => void },
    agencyGroup: null as null | { groupId: string; groupName: string; role: "leader" | "member" },
    fromResult: (() => ({ data: [] as unknown, error: null as unknown })) as (table: string) => {
      data: unknown;
      error: unknown;
    },
    mode: "auto" as "auto" | "manual",
    pending: [] as Array<(v: { data: unknown; error: unknown }) => void>,
    autoResult: (() => ({ data: [] as unknown, error: null as unknown })) as () => {
      data: unknown;
      error: unknown;
    },
  };
  return state;
});

vi.mock("@/integrations/supabase/client", () => {
  const makeQuery = (table: string) => {
    const q: Record<string, unknown> = {};
    const chain = () => q;
    for (const m of [
      "select",
      "eq",
      "neq",
      "gt",
      "gte",
      "lt",
      "lte",
      "in",
      "order",
      "limit",
    ]) {
      q[m] = chain;
    }
    q.abortSignal = (signal: AbortSignal) => {
      h.signals.push(signal);
      return q;
    };
    q.maybeSingle = () => Promise.resolve({ data: null, error: null });
    q.then = (
      onFulfilled: (v: unknown) => unknown,
      onRejected?: (e: unknown) => unknown,
    ) => {
      if (table === "wins" && h.holdWins) {
        return new Promise<{ data: unknown; error: unknown }>((resolve) => h.winsPending.push(resolve)).then(onFulfilled, onRejected);
      }
      if (table === "profiles" && h.holdPhotos) {
        return new Promise<{ data: unknown; error: unknown }>((resolve) => h.photosPending.push(resolve)).then(onFulfilled, onRejected);
      }
      return Promise.resolve({ count: 0, ...h.fromResult(table) }).then(onFulfilled, onRejected);
    };
    return q;
  };
  const channelObj: Record<string, unknown> = {};
  channelObj.on = (
    _type: string,
    opts: { table: string; event: string },
    handler: (payload: { new: Record<string, unknown> }) => void,
  ) => {
    h.channelBindings.push({ table: opts.table, event: opts.event });
    if (opts.table === "wins") h.winInsert = handler;
    return channelObj;
  };
  channelObj.subscribe = () => {
    h.subscribeCount += 1;
    return channelObj;
  };
  return {
    supabase: {
      auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      // PostgREST builders are thenables with .abortSignal(); mirror that shape.
      rpc: (fn: string, args: Record<string, unknown>) => {
        if (fn === "get_leaderboard_recent_wins") {
          h.feedRequests++;
          h.feedArgs.push(args);
          const query = makeQuery("wins");
          const builder = { abortSignal: () => builder, then: (yes: any, no: any) => Promise.resolve(query).then((r: any) => yes(r.error ? r : { ...r, data: performanceFeed(r.data ?? []) }), no) };
          return builder;
        }
        const asOf = new Date(), org = h.orgId;
        h.rpcCalls.push({ fn, args });
        const result =
          h.mode === "manual"
            ? new Promise((resolve) => {
                h.pending.push(resolve as (v: { data: unknown; error: unknown }) => void);
              })
            : Promise.resolve(h.autoResult());
        const builder = {
          select: (columns: string) => { h.rpcSelections.push(columns); return builder; },
          abortSignal: (signal: AbortSignal) => {
            h.signals.push(signal);
            return builder;
          },
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            result.then((r: any) => onFulfilled(r.error ? r : { ...r, data: performanceEnvelope(r.data, args, org, asOf) }), onRejected),
        };
        return builder;
      },
      from: (table: string) => {
        h.fromTables.push(table);
        return makeQuery(table);
      },
      channel: () => channelObj,
      removeChannel: () => {
        h.removeChannelCount += 1;
      },
    },
  };
});

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    profile: { organization_id: h.orgId },
    user: { id: h.userId },
  }),
}));

vi.mock("@/hooks/useAgencyGroup", () => ({
  useAgencyGroup: (watch?: typeof h.groupWatch) => {
    h.groupWatch = watch;
    return { agencyGroup: h.agencyGroup };
  },
}));

import { useLeaderboardData } from "@/hooks/useLeaderboardData";
import { getLeaderboardRequestGate, resetLeaderboardRequestGates } from "@/lib/leaderboardRequestGate";
import { resetLeaderboardAvatarCache } from "@/lib/leaderboardAvatarCache";

type HookResult = ReturnType<typeof useLeaderboardData>;

let hookResult: HookResult;

function Probe() {
  hookResult = useLeaderboardData();
  return null;
}

const AGENT_A = "aaaa0000-0000-0000-0000-000000000001";
const AGENT_B = "aaaa0000-0000-0000-0000-000000000002";
const AGENT_C = "aaaa0000-0000-0000-0000-000000000003";

const rpcRow = (over: Record<string, unknown> = {}) => ({
  agent_id: AGENT_A,
  first_name: "Avery",
  last_name: "Adams",
  avatar_url: "",
  calls_made: 5,
  appointments_set: 2,
  policies_sold: 1,
  annualized_premium: 1200,
  talk_time_seconds: 300,
  recent_wins_7d: 3,
  ...over,
});

const rpcOk = (rows: unknown[]) => () => ({ data: rows, error: null });
const transientFailure = () => ({ data: null, error: { message: "unavailable", code: "500" } });
const rpcFail = () => () => ({
  data: null,
  error: { message: "permission denied", code: "42501" },
});

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

beforeEach(() => {
  resetLeaderboardAvatarCache();
  resetLeaderboardRequestGates();
  h.rpcCalls.length = 0;
  h.rpcSelections.length = 0;
  h.feedRequests = 0;
  h.feedArgs.length = 0;
  h.fromTables.length = 0;
  h.signals.length = 0;
  h.channelBindings.length = 0;
  h.winInsert = null;
  h.holdWins = false;
  h.holdPhotos = false;
  h.photosPending.length = 0;
  h.winsPending.length = 0;
  h.subscribeCount = 0;
  h.removeChannelCount = 0;
  h.userId = "aaaa0000-0000-0000-0000-000000000001";
  h.orgId = "0f000000-0000-0000-0000-0000000000aa";
  h.agencyGroup = null;
  h.fromResult = () => ({ data: [], error: null });
  h.pending.length = 0;
  h.mode = "auto";
  h.autoResult = rpcOk([]);
});

afterEach(() => {
  cleanup();
  resetLeaderboardAvatarCache();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("organization photos stay outside metric snapshots", () => {
  it("projects out a 6 MB inline image, commits numbers first and decorates photos without rank work", async () => {
    h.autoResult = rpcOk([rpcRow({ avatar_url: "x".repeat(6_000_000), calls_made: 27, policies_sold: 3 })]);
    h.holdPhotos = true;
    render(<Probe />);
    await waitFor(() => expect(h.photosPending).toHaveLength(1));
    expect(hookResult.initialLoading).toBe(false);
    expect(hookResult.agents[0]).toMatchObject({ callsMade: 27, policiesSold: 3, avatar_url: undefined });
    expect(hookResult.standingsStatus.kind).toBe("ok");
    expect(h.rpcSelections).toEqual([]); // minimal JSON envelope already omits photos
    const rankMotions = hookResult.rankMotions;
    const movements = hookResult.rankMovements;
    const updatedAt = hookResult.standingsStatus.lastUpdatedAt;
    await act(async () => h.photosPending[0]({ data: [{ id: AGENT_A, avatar_url: "https://photos.test/a.png" }], error: null }));
    await waitFor(() => expect(hookResult.agents[0].avatar_url).toBe("https://photos.test/a.png"));
    expect(hookResult.rankMotions).toBe(rankMotions);
    expect(hookResult.rankMovements).toBe(movements);
    expect(hookResult.standingsStatus.lastUpdatedAt).toBe(updatedAt);
    await flush();
    expect(h.fromTables.filter(table => table === "profiles")).toHaveLength(1);
    expect(h.rpcCalls).toHaveLength(1);
  });

  it("a photo failure preserves successful standings and its numeric result", async () => {
    h.autoResult = rpcOk([rpcRow({ policies_sold: 4 })]);
    h.fromResult = table => table === "profiles"
      ? { data: null, error: { message: "photos unavailable" } } : { data: [], error: null };
    render(<Probe />);
    await waitFor(() => expect(h.fromTables).toContain("profiles"));
    await flush();
    expect(hookResult.agents[0].policiesSold).toBe(4);
    expect(hookResult.standingsStatus.kind).toBe("ok");
    expect(hookResult.loadError).toBeNull();
    expect(hookResult.agents[0].avatar_url).toBeUndefined();
  });
});

describe("org view standings source", () => {
  it("loads standings from the get_leaderboard_snapshot aggregate RPC with half-open ISO bounds", async () => {
    h.autoResult = rpcOk([rpcRow(), rpcRow({ agent_id: AGENT_B, last_name: "Brooks" })]);
    render(<Probe />);

    await waitFor(() => expect(hookResult.agents).toHaveLength(2));

    const boardCalls = h.rpcCalls.filter((c) => c.fn === "get_leaderboard_snapshot");
    expect(boardCalls.length).toBeGreaterThan(0);
    expect(boardCalls[0].args).toEqual({ p_period: "today", p_group_id: null });
    expect(hookResult.performanceSnapshot?.start_at).toBe(startOfDay(new Date()).toISOString());

  });

  it("issues NO raw calls/appointments/clients reads for org standings", async () => {
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));

    // The wins feed (RecentWinsPanel) is org-readable under RLS and stays a
    // direct query; the RLS-broken metric tables must never be read here.
    expect(h.fromTables).not.toContain("calls");
    expect(h.fromTables).not.toContain("appointments");
    expect(h.fromTables).not.toContain("clients");
  });

  it("maps RPC fields without re-annualizing premium and derives conversion rate client-side", async () => {
    h.autoResult = rpcOk([
      rpcRow({ annualized_premium: 1200, calls_made: 10, policies_sold: 2 }),
      rpcRow({
        agent_id: AGENT_B,
        last_name: "Brooks",
        calls_made: 0,
        policies_sold: 2,
        annualized_premium: 0,
        recent_wins_7d: 0,
      }),
    ]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(2));

    const a = hookResult.agents.find((x) => x.id === AGENT_A)!;
    // The server already multiplied monthly premium × 12 exactly once.
    expect(a.premiumSold).toBe(1200);
    expect(a.conversionRate).toBe(20);
    expect(a.recentWins7d).toBe(3);
    expect(a.talkTime).toBe(300);
    expect(a.appointmentsSet).toBe(2);

    const b = hookResult.agents.find((x) => x.id === AGENT_B)!;
    expect(b.conversionRate).toBeNull(); // zero calls ⇒ 0, never NaN/Infinity
  });

  it("ranks fully tied standings deterministically by last name, first name, then id", async () => {
    const tied = { calls_made: 0, appointments_set: 0, policies_sold: 0, annualized_premium: 0, talk_time_seconds: 0, recent_wins_7d: 0 };
    h.autoResult = rpcOk([
      rpcRow({ ...tied, agent_id: AGENT_C, first_name: "Zoe", last_name: "Zimmer" }),
      rpcRow({ ...tied, agent_id: AGENT_B, first_name: "Avery", last_name: "Adams" }),
      rpcRow({ ...tied, agent_id: AGENT_A, first_name: "Avery", last_name: "Adams" }),
    ]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(3));

    expect(hookResult.agents.map((x) => x.id)).toEqual([AGENT_A, AGENT_B, AGENT_C]);
    expect(hookResult.agents.map((x) => x.rank)).toEqual([1, 2, 3]);
  });
});

// Policies lead → A, Calls lead → C, AP lead → B: only AP decides the order.
const AP_ROSTER = [
  rpcRow({
    agent_id: AGENT_A, first_name: "Avery", last_name: "Adams",
    policies_sold: 5, calls_made: 10, talk_time_seconds: 900,
    annualized_premium: 1200, appointments_set: 9, recent_wins_7d: 2,
  }),
  rpcRow({
    agent_id: AGENT_B, first_name: "Blake", last_name: "Brooks",
    policies_sold: 2, calls_made: 50, talk_time_seconds: 200,
    annualized_premium: 6000, appointments_set: 1, recent_wins_7d: 1,
  }),
  rpcRow({
    agent_id: AGENT_C, first_name: "Casey", last_name: "Cole",
    policies_sold: 1, calls_made: 90, talk_time_seconds: 100,
    annualized_premium: 300, appointments_set: 0, recent_wins_7d: 0,
  }),
];
const AGENT_D = "aaaa0000-0000-0000-0000-000000000004";

/** Loads the first snapshot, then answers each later fetch with `next`. */
const loadThenRefresh = async (first: unknown[], next: unknown[]) => {
  h.autoResult = rpcOk(first);
  render(<Probe />);
  await waitFor(() => expect(hookResult.agents).toHaveLength(first.length));
  h.autoResult = rpcOk(next);
  await act(async () => {
    await hookResult.fetchData({ silent: true });
  });
  await flush();
};

describe("AP is the only ranking metric", () => {
  it("ranks by AP — not Policies, Calls, Talk Time or Appointments — and exposes no metric API", async () => {
    h.autoResult = rpcOk(AP_ROSTER);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(3));
    expect(hookResult.agents.map((a) => a.id)).toEqual([AGENT_B, AGENT_A, AGENT_C]);
    expect(hookResult.agents.map((a) => a.rank)).toEqual([1, 2, 3]);
    expect(hookResult.agents.map((a) => a.premiumSold)).toEqual([6000, 1200, 300]); // never × 12 again
    expect("metric" in hookResult).toBe(false);
    expect("setMetric" in hookResult).toBe(false);
  });

  it("breaks AP ties by Policies, then Calls, then last name, first name and id", async () => {
    h.autoResult = rpcOk([
      rpcRow({ agent_id: AGENT_D, first_name: "Zed", last_name: "Zane", annualized_premium: 900, policies_sold: 2, calls_made: 99 }),
      rpcRow({ agent_id: AGENT_C, first_name: "Avery", last_name: "Adams", annualized_premium: 900, policies_sold: 3, calls_made: 1 }),
      rpcRow({ agent_id: AGENT_B, first_name: "Blake", last_name: "Brooks", annualized_premium: 900, policies_sold: 3, calls_made: 7 }),
      rpcRow({ agent_id: AGENT_A, first_name: "Blake", last_name: "Brooks", annualized_premium: 900, policies_sold: 3, calls_made: 7 }),
    ]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(4));
    expect(hookResult.agents.map((a) => a.id)).toEqual([AGENT_A, AGENT_B, AGENT_C, AGENT_D]);
  });

  it("a period change fetches with the visible refresh lifecycle and never shows movement across periods", async () => {
    h.autoResult = rpcOk(AP_ROSTER);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(3));

    h.mode = "manual";
    act(() => {
      hookResult.setPeriod("This Week");
    });
    await waitFor(() => expect(h.pending).toHaveLength(1));
    expect(hookResult.filterRefreshing).toBe(true);
    expect(h.rpcCalls.at(-1)?.args).toEqual({ p_period: "week", p_group_id: null });

    // Last week's leader differs; that is a different board, not a rank change.
    act(() => {
      h.pending[0]({ data: AP_ROSTER.map((r) => (r.agent_id === AGENT_C ? { ...r, annualized_premium: 9000 } : { ...r })), error: null });
    });
    await flush();
    expect(hookResult.filterRefreshing).toBe(false);
    expect(hookResult.agents.map((a) => a.id)).toEqual([AGENT_C, AGENT_B, AGENT_A]);
    expect(hookResult.rankMovements.size).toBe(0);
    expect(hookResult.rankMotions.size).toBe(0);
    expect(hookResult.newLeaderId).toBeNull();
  });

  it("Group view loads the group snapshot once, ranks it by AP, and shows no movement across the switch", async () => {
    h.agencyGroup = { groupId: "bbbb0000-0000-0000-0000-000000000001", groupName: "Summit", role: "member" };
    h.autoResult = rpcOk(AP_ROSTER);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(3));

    h.autoResult = rpcOk(AP_ROSTER.map((r) => (r.agent_id === AGENT_A ? { ...r, annualized_premium: 7000 } : { ...r })));
    act(() => hookResult.setView("group"));
    await waitFor(() => expect(hookResult.agents[0]?.id).toBe(AGENT_A));
    const groupCalls = h.rpcCalls.filter((c) => c.args.p_group_id === "bbbb0000-0000-0000-0000-000000000001");
    expect(groupCalls).toHaveLength(1);
    await waitFor(() => expect(h.feedArgs).toEqual([{ p_group_id: null }, { p_group_id: null }]));
    expect(hookResult.agents.map((a) => a.id)).toEqual([AGENT_A, AGENT_B, AGENT_C]);
    expect(hookResult.rankMovements.size).toBe(0);
  });
});

describe("movement follows real rank changes, tie-breaks included", () => {
  it("an AP change that reorders the board shows up/down movement and a new leader", async () => {
    await loadThenRefresh(AP_ROSTER, AP_ROSTER.map((r) => (r.agent_id === AGENT_C ? { ...r, annualized_premium: 8000 } : { ...r })));
    expect(hookResult.agents.map((a) => a.id)).toEqual([AGENT_C, AGENT_B, AGENT_A]);
    expect(hookResult.rankMovements.get(AGENT_C)).toEqual({ direction: "up", spots: 2 });
    expect(hookResult.rankMovements.get(AGENT_B)).toEqual({ direction: "down", spots: 1 });
    expect(hookResult.rankMovements.get(AGENT_A)).toEqual({ direction: "down", spots: 1 });
    expect(hookResult.newLeaderId).toBe(AGENT_C);
  });

  it("equal AP: a Policies tie-break that changes the order is shown as movement", async () => {
    const tied = [
      rpcRow({ agent_id: AGENT_A, first_name: "Avery", last_name: "Adams", annualized_premium: 2400, policies_sold: 2, calls_made: 10 }),
      rpcRow({ agent_id: AGENT_B, first_name: "Blake", last_name: "Brooks", annualized_premium: 2400, policies_sold: 1, calls_made: 10 }),
      rpcRow({ agent_id: AGENT_C, first_name: "Casey", last_name: "Cole", annualized_premium: 100, policies_sold: 1, calls_made: 10 }),
    ];
    // Blake records a known $0 policy: AP still ties, Policies now 3 vs 2.
    await loadThenRefresh(tied, tied.map((r) => (r.agent_id === AGENT_B ? { ...r, policies_sold: 3 } : { ...r })));
    expect(hookResult.agents.map((a) => a.id)).toEqual([AGENT_B, AGENT_A, AGENT_C]);
    expect(hookResult.rankMovements.get(AGENT_B)).toEqual({ direction: "up", spots: 1 });
    expect(hookResult.rankMovements.get(AGENT_A)).toEqual({ direction: "down", spots: 1 });
    expect(hookResult.rankMovements.has(AGENT_C)).toBe(false);
    expect(hookResult.rankMotions.size).toBeGreaterThan(0);
    expect(hookResult.newLeaderId).toBe(AGENT_B);
  });

  it("equal AP and Policies: a Calls tie-break that changes the order is shown as movement", async () => {
    const tied = [
      rpcRow({ agent_id: AGENT_A, first_name: "Avery", last_name: "Adams", annualized_premium: 1200, policies_sold: 1, calls_made: 10 }),
      rpcRow({ agent_id: AGENT_B, first_name: "Blake", last_name: "Brooks", annualized_premium: 1200, policies_sold: 1, calls_made: 5 }),
      rpcRow({ agent_id: AGENT_C, first_name: "Casey", last_name: "Cole", annualized_premium: 0, policies_sold: 0, calls_made: 1 }),
    ];
    await loadThenRefresh(tied, tied.map((r) => (r.agent_id === AGENT_B ? { ...r, calls_made: 12 } : { ...r })));
    expect(hookResult.agents.map((a) => a.id)).toEqual([AGENT_B, AGENT_A, AGENT_C]);
    expect(hookResult.rankMovements.get(AGENT_B)).toEqual({ direction: "up", spots: 1 });
    expect(hookResult.rankMovements.get(AGENT_A)).toEqual({ direction: "down", spots: 1 });
  });

  it("an all-$0 AP board is still ordered (and moves) by its Calls tie-break — never frozen", async () => {
    const zeros = [
      rpcRow({ agent_id: AGENT_A, first_name: "Avery", last_name: "Adams", annualized_premium: 0, policies_sold: 0, calls_made: 10 }),
      rpcRow({ agent_id: AGENT_B, first_name: "Blake", last_name: "Brooks", annualized_premium: 0, policies_sold: 0, calls_made: 5 }),
    ];
    await loadThenRefresh(zeros, zeros.map((r) => (r.agent_id === AGENT_B ? { ...r, calls_made: 11 } : { ...r })));
    expect(hookResult.standingsFrozen).toBe(false);
    expect(hookResult.agents.map((a) => a.id)).toEqual([AGENT_B, AGENT_A]);
    expect(hookResult.rankMovements.get(AGENT_B)).toEqual({ direction: "up", spots: 1 });
    // A $0 leader decided by a tie-break moves, without the "New #1" celebration.
    expect(hookResult.newLeaderId).toBeNull();
  });

  it("a value change that keeps every rank shows no movement", async () => {
    await loadThenRefresh(AP_ROSTER, AP_ROSTER.map((r) => (r.agent_id === AGENT_C ? { ...r, calls_made: 120 } : { ...r })));
    expect(hookResult.agents.map((a) => a.id)).toEqual([AGENT_B, AGENT_A, AGENT_C]);
    expect(hookResult.rankMovements.size).toBe(0);
    expect(hookResult.rankMotions.size).toBe(0);
  });

  it("an identical board (every sort value equal) is frozen and shows no movement", async () => {
    const same = { annualized_premium: 0, policies_sold: 0, calls_made: 0 };
    await loadThenRefresh(
      [rpcRow({ ...same, agent_id: AGENT_A }), rpcRow({ ...same, agent_id: AGENT_B, last_name: "Brooks" })],
      [rpcRow({ ...same, agent_id: AGENT_A }), rpcRow({ ...same, agent_id: AGENT_B, last_name: "Brooks" })],
    );
    expect(hookResult.standingsFrozen).toBe(true);
    expect(hookResult.rankMovements.size).toBe(0);
  });

  it("two refreshes of the same standings join one request; only the newest commits, in AP order", async () => {
    h.autoResult = rpcOk(AP_ROSTER);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(3));

    h.mode = "manual";
    const before = h.rpcCalls.length;
    act(() => {
      void hookResult.fetchData({ silent: true });
    });
    act(() => {
      void hookResult.fetchData({ silent: true });
    });
    await waitFor(() => expect(h.pending).toHaveLength(1));
    expect(h.rpcCalls.length - before).toBe(1);

    act(() => {
      h.pending[0]({ data: AP_ROSTER.map((r) => ({ ...r })), error: null });
    });
    await flush();
    expect(hookResult.agents.map((a) => a.id)).toEqual([AGENT_B, AGENT_A, AGENT_C]);
  });
});

describe("error contract — failures are never zero standings", () => {
  it("surfaces loadError on an initial RPC failure instead of a fake empty board", async () => {
    h.autoResult = rpcFail();
    render(<Probe />);

    await waitFor(() => expect(hookResult.loadError).toBeTruthy());
    expect(hookResult.agents).toHaveLength(0);
    expect(hookResult.initialLoading).toBe(false);
  });

  it("keeps the last valid snapshot when a refresh fails", async () => {
    h.autoResult = rpcOk([rpcRow({ calls_made: 7 })]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    expect(hookResult.agents[0].callsMade).toBe(7);

    h.autoResult = transientFailure;
    await act(async () => {
      await hookResult.fetchData();
    });

    await waitFor(() => expect(hookResult.loadError).toBeTruthy());
    // The board must keep showing the last real standings — not zeros, not empty.
    expect(hookResult.agents).toHaveLength(1);
    expect(hookResult.agents[0].callsMade).toBe(7);
  });

  it("retry() is bounded: refused (no request) for 30 s after the last request, then clears the error and reloads", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    h.autoResult = rpcFail();
    render(<Probe />);
    await waitFor(() => expect(hookResult.loadError).toBeTruthy());
    const afterFailure = h.rpcCalls.length;
    expect(hookResult.standingsStatus.manualAvailableAt).toBeGreaterThan(Date.now());

    h.autoResult = rpcOk([rpcRow()]);
    await act(async () => {
      hookResult.retry();
    });
    await flush();
    expect(h.rpcCalls.length).toBe(afterFailure);
    expect(hookResult.loadError).toBeTruthy();

    vi.setSystemTime(new Date(Date.now() + 31_000));
    await act(async () => {
      hookResult.retry();
    });

    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    expect(hookResult.loadError).toBeNull();
    expect(h.rpcCalls.length).toBe(afterFailure + 1);
  });
});

describe("stale-response protection", () => {
  it("serializes: a newer queued request replaces an older queued one without a network call, and only the newest commits", async () => {
    h.mode = "manual";
    render(<Probe />);
    await waitFor(() => expect(h.pending).toHaveLength(1)); // Today, in flight

    act(() => {
      hookResult.setPeriod("This Week"); // queued behind Today
    });
    act(() => {
      hookResult.setPeriod("This Month"); // replaces the queued week request
    });
    await flush();
    expect(h.rpcCalls).toHaveLength(1);

    // The obsolete Today response lands: discarded, and only then does the newest start.
    act(() => {
      h.pending[0]({ data: [rpcRow({ calls_made: 1, first_name: "Old" })], error: null });
    });
    await waitFor(() => expect(h.pending).toHaveLength(2));
    expect(hookResult.agents).toHaveLength(0);
    // The week request never reached the network.
    expect(h.rpcCalls).toHaveLength(2);
    expect(h.rpcCalls[1].args.p_period).toBe("month");

    act(() => {
      h.pending[1]({ data: [rpcRow({ calls_made: 99, first_name: "New" })], error: null });
    });
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    expect(hookResult.agents[0].first_name).toBe("New");
    expect(hookResult.agents[0].callsMade).toBe(99);
  });

  it("a silent poll that joins the visible INITIAL fetch settles initialLoading with one request; nothing can resurrect it", async () => {
    h.mode = "manual";
    render(<Probe />);
    await waitFor(() => expect(h.pending).toHaveLength(1));
    expect(hookResult.initialLoading).toBe(true);

    // A silent poll for the same standings joins the in-flight request.
    act(() => {
      void hookResult.fetchData({ silent: true });
    });
    await flush();
    expect(h.rpcCalls).toHaveLength(1);

    act(() => {
      h.pending[0]({ data: [rpcRow({ calls_made: 99, first_name: "Poll" })], error: null });
    });
    await flush();
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    expect(hookResult.agents[0].first_name).toBe("Poll");
    expect(hookResult.initialLoading).toBe(false);
    expect(hookResult.filterRefreshing).toBe(false);

    await flush();
    expect(hookResult.initialLoading).toBe(false);
    expect(hookResult.filterRefreshing).toBe(false);
  });

  it("a silent poll that joins a visible FILTER refresh settles filterRefreshing", async () => {
    h.autoResult = rpcOk([rpcRow({ calls_made: 7 })]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    expect(hookResult.initialLoading).toBe(false);

    h.mode = "manual";
    act(() => {
      hookResult.setPeriod("This Week");
    });
    await waitFor(() => expect(h.pending).toHaveLength(1));
    expect(hookResult.filterRefreshing).toBe(true);

    act(() => {
      void hookResult.fetchData({ silent: true });
    });
    await flush();
    expect(h.pending).toHaveLength(1);

    act(() => {
      h.pending[0]({ data: [rpcRow({ calls_made: 42, first_name: "Week" })], error: null });
    });
    await flush();
    await waitFor(() => expect(hookResult.agents[0]?.callsMade).toBe(42));
    expect(hookResult.filterRefreshing).toBe(false);
    expect(hookResult.initialLoading).toBe(false);
  });

  it("a period switch mid-flight waits for the in-flight request, and the old period's late response never commits", async () => {
    h.mode = "manual";
    render(<Probe />);
    await waitFor(() => expect(h.pending).toHaveLength(1));

    act(() => {
      hookResult.setPeriod("This Week");
    });
    await flush();
    // Serialized: the week request waits for today's to settle.
    expect(h.pending).toHaveLength(1);

    act(() => {
      h.pending[0]({ data: [rpcRow({ calls_made: 5, first_name: "Today" })], error: null });
    });
    await waitFor(() => expect(h.pending).toHaveLength(2));
    expect(hookResult.agents).toHaveLength(0);

    expect(h.rpcCalls[h.rpcCalls.length - 1].args.p_period).toBe("week");

    act(() => {
      h.pending[1]({ data: [rpcRow({ calls_made: 42, first_name: "Week" })], error: null });
    });
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    expect(hookResult.agents[0].first_name).toBe("Week");
    expect(hookResult.agents[0].callsMade).toBe(42);
  });
});

// ── Request discipline and truthful states (2026-09-25 leaderboard recovery) ──

/** The production pause: `RAISE SQLSTATE 'PT503'` surfaces through PostgREST as this error. */
const rpcMaintenance = () => () => ({
  data: null,
  error: {
    code: "PT503",
    message: "Standings temporarily paused",
    hint: "Leaderboard maintenance is in progress. Avoid repeated retries.",
    details: null,
  },
});

const setVisibility = (state: "visible" | "hidden", dispatch = true) => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  if (dispatch) document.dispatchEvent(new Event("visibilitychange"));
};

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

afterEach(() => {
  Reflect.deleteProperty(document, "visibilityState");
});

describe("maintenance hold (PT503)", () => {
  it("shows maintenance — never zeros — and sends nothing else during the 5-minute hold, not even Recent Wins", async () => {
    h.autoResult = rpcMaintenance();
    render(<Probe />);
    await waitFor(() => expect(hookResult.standingsStatus.kind).toBe("maintenance"));
    expect(hookResult.loadError).toBe("Standings are paused for maintenance.");
    expect(hookResult.agents).toHaveLength(0);
    expect(hookResult.initialLoading).toBe(false);
    expect(hookResult.standingsStatus.nextCheckAt).toBeGreaterThanOrEqual(Date.now() + 260_000);

    const calls = h.rpcCalls.length;
    await act(async () => {
      await hookResult.fetchData({ silent: true, mode: "auto" });
    });
    await act(async () => {
      hookResult.retry();
    });
    await flush();
    expect(h.rpcCalls.length).toBe(calls);
    expect(h.feedRequests).toBe(0);
  });

  it("a remount during the hold shows maintenance with zero requests — never the skeleton or the empty roster", async () => {
    h.autoResult = rpcMaintenance();
    const first = render(<Probe />);
    await waitFor(() => expect(hookResult.standingsStatus.kind).toBe("maintenance"));
    first.unmount();
    const calls = h.rpcCalls.length;

    render(<Probe />);
    await waitFor(() => expect(hookResult.standingsStatus.kind).toBe("maintenance"));
    expect(h.rpcCalls.length).toBe(calls);
    expect(hookResult.initialLoading).toBe(false);
    expect(hookResult.loadError).toBeTruthy();
    expect(hookResult.agents).toHaveLength(0);
  });

  it("keeps the same-period snapshot behind the maintenance status, but never shows it under a newly selected period", async () => {
    h.autoResult = rpcOk([rpcRow({ first_name: "Today" })]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));

    h.autoResult = rpcMaintenance();
    await act(async () => {
      await hookResult.fetchData({ silent: true });
    });
    await waitFor(() => expect(hookResult.standingsStatus.kind).toBe("maintenance"));
    expect(hookResult.agents[0].first_name).toBe("Today");
    expect(hookResult.standingsStatus.lastUpdatedAt).not.toBeNull();

    const calls = h.rpcCalls.length;
    act(() => {
      hookResult.setPeriod("This Week");
    });
    await waitFor(() => expect(hookResult.agents).toHaveLength(0));
    expect(hookResult.standingsStatus.kind).toBe("maintenance");
    expect(hookResult.standingsStatus.lastUpdatedAt).toBeNull();
    expect(h.rpcCalls.length).toBe(calls);
  });
});

describe("request discipline", () => {
  it("group info arriving after mount does not re-send the org request", async () => {
    h.autoResult = rpcOk([rpcRow()]);
    const { rerender } = render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));

    h.agencyGroup = { groupId: "bbbb0000-0000-0000-0000-000000000001", groupName: "Summit", role: "member" };
    rerender(<Probe />);
    await flush();
    expect(hookResult.agencyGroup?.groupName).toBe("Summit");
    expect(h.rpcCalls.filter((c) => c.fn === "get_leaderboard_snapshot")).toHaveLength(1);
  });

  it("binds realtime to wins INSERTs only, once; tab switches, failures and period switches never re-subscribe", async () => {
    h.autoResult = rpcOk(AP_ROSTER);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(3));
    expect(h.channelBindings).toEqual([{ table: "wins", event: "INSERT" }]);
    expect(h.subscribeCount).toBe(1);

    act(() => setVisibility("hidden"));
    act(() => setVisibility("visible"));
    h.autoResult = rpcFail();
    await act(async () => {
      await hookResult.fetchData({ silent: true });
    });
    act(() => {
      hookResult.setPeriod("This Month");
    });
    await flush();
    expect(h.subscribeCount).toBe(1);
    expect(h.removeChannelCount).toBe(0);
  });

  it("a tab that mounts hidden defers its first load until it is shown", async () => {
    setVisibility("hidden", false);
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await flush();
    expect(h.rpcCalls).toHaveLength(0);
    expect(hookResult.initialLoading).toBe(true);

    act(() => setVisibility("visible"));
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    expect(h.rpcCalls).toHaveLength(1);
  });

  it("polls every 30 s only while visible — never on the legacy 4 s cadence — and not at all while hidden", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await advance(10);
    expect(hookResult.agents).toHaveLength(1);
    const standings = () => h.rpcCalls.filter((c) => c.fn === "get_leaderboard_snapshot").length;
    expect(standings()).toBe(1);

    await advance(4_000);
    expect(standings()).toBe(1);
    await advance(26_000); // 30 s after the first load
    expect(standings()).toBe(2);

    act(() => setVisibility("hidden"));
    await advance(120_000);
    expect(standings()).toBe(2);

    act(() => setVisibility("visible")); // data is now stale → one catch-up refresh
    await advance(10);
    expect(standings()).toBe(3);
  });

  it("a different viewer never sees the previous viewer's rows, and the old viewer's late response is discarded", async () => {
    h.mode = "manual";
    const { rerender } = render(<Probe />);
    await waitFor(() => expect(h.pending).toHaveLength(1));
    act(() => {
      h.pending[0]({ data: [rpcRow({ first_name: "First" })], error: null });
    });
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));

    act(() => {
      void hookResult.fetchData({ silent: true }); // old viewer's request, still in flight
    });
    await waitFor(() => expect(h.pending).toHaveLength(2));

    h.userId = "aaaa0000-0000-0000-0000-000000000009";
    rerender(<Probe />);
    expect(hookResult.agents).toHaveLength(0);
    expect(hookResult.initialLoading).toBe(true);
    await waitFor(() => expect(h.pending).toHaveLength(3)); // the new viewer's own request

    act(() => {
      h.pending[1]({ data: [rpcRow({ first_name: "Stale" })], error: null });
    });
    await flush();
    expect(hookResult.agents).toHaveLength(0);

    act(() => {
      h.pending[2]({ data: [rpcRow({ first_name: "Second" })], error: null });
    });
    await waitFor(() => expect(hookResult.agents[0]?.first_name).toBe("Second"));
  });

  it("unmounting mid-flight commits nothing and sends nothing further (no Recent Wins read)", async () => {
    h.mode = "manual";
    const { unmount } = render(<Probe />);
    await waitFor(() => expect(h.pending).toHaveLength(1));
    unmount();
    act(() => {
      h.pending[0]({ data: [rpcRow()], error: null });
    });
    await flush();
    expect(h.feedRequests).toBe(0);
  });
});

describe("Recent Wins truthfulness", () => {
  const WIN = { id: "dddd0000-0000-0000-0000-000000000001", agent_id: AGENT_A, agent_name: "Avery A.", contact_name: "C", campaign_name: "", policy_type: "Term", created_at: new Date().toISOString() };

  it("discards an agency response that arrives after switching to group standings", async () => {
    h.agencyGroup = { groupId: "bbbb0000-0000-0000-0000-000000000001", groupName: "Summit", role: "member" };
    h.autoResult = rpcOk([rpcRow()]);
    h.holdWins = true;
    render(<Probe />);
    await waitFor(() => expect(h.winsPending).toHaveLength(1));
    act(() => hookResult.setView("group"));
    act(() => h.winsPending[0]({ data: [WIN], error: null }));
    await waitFor(() => expect(h.winsPending).toHaveLength(2));
    expect(hookResult.wins).toEqual([]);
    expect(hookResult.winsStatus.kind).toBe("loading");
    expect(h.feedArgs).toEqual([{ p_group_id: null }, { p_group_id: null }]);
    act(() => h.winsPending[1]({ data: [{ ...WIN, premiumSold: 1440, premium_known: true }], error: null }));
    await waitFor(() => expect(hookResult.wins[0]?.premiumSold).toBe(1440));
  });

  it("ignores missing and other-agency Realtime hints in Group before scheduling any reads", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.agencyGroup = { groupId: "bbbb0000-0000-0000-0000-000000000001", groupName: "Summit", role: "member" };
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await advance(10);
    act(() => hookResult.setView("group"));
    await advance(10);
    expect(h.feedRequests).toBe(2);
    const reads = h.rpcCalls.length;
    act(() => h.winInsert?.({ new: WIN }));
    act(() => h.winInsert?.({ new: { ...WIN, organization_id: "0f000000-0000-0000-0000-0000000000bb" } }));
    await advance(16_000);
    expect(h.feedRequests).toBe(2);
    expect(h.rpcCalls).toHaveLength(reads);
    expect(hookResult.flashingWinId).toBeNull();
    h.fromResult = table => ({ data: table === "wins" ? [WIN] : [], error: null });
    act(() => h.winInsert?.({ new: { ...WIN, organization_id: h.orgId } }));
    await advance(10);
    expect(h.feedArgs.at(-1)).toEqual({ p_group_id: null });
    expect(hookResult.flashingWinId).toBe(WIN.id);
  });

  it("returns the board and TV to home without stale exports or late group responses after removal", async () => {
    h.agencyGroup = { groupId: "bbbb0000-0000-0000-0000-000000000001", groupName: "Summit", role: "member" };
    const peer = "0f000000-0000-0000-0000-0000000000bb";
    const groupRow = rpcRow({ organization_id: peer, first_name: "Peer" });
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    expect(h.groupWatch).toBeUndefined();
    h.autoResult = rpcOk([groupRow]);
    act(() => hookResult.setView("group"));
    await waitFor(() => expect(h.groupWatch?.displayedOrgs).toEqual([peer]));
    expect(hookResult.performanceSnapshot?.group_id).toBe(h.agencyGroup.groupId);
    h.mode = "manual";
    act(() => { void hookResult.fetchData({ silent: true }); });
    await waitFor(() => expect(h.pending).toHaveLength(1));
    act(() => h.groupWatch!.returnHome());
    expect(hookResult.view).toBe("org");
    expect(hookResult.performanceSnapshot).toBeNull();
    expect(hookResult.agents).toEqual([]);
    expect(hookResult.wins).toEqual([]);
    act(() => h.pending[0]({ data: [groupRow], error: null }));
    await waitFor(() => expect(h.pending).toHaveLength(2));
    expect(hookResult.agents).toEqual([]);
    expect(h.rpcCalls.at(-1)?.args.p_group_id).toBeNull();
    act(() => h.pending[1]({ data: [rpcRow()], error: null }));
    await waitFor(() => expect(hookResult.agents[0]?.organizationId).toBe(h.orgId));
    expect(h.groupWatch).toBeUndefined();
  });

  it("drops group standings, export and celebrations when membership is denied", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.agencyGroup = { groupId: "bbbb0000-0000-0000-0000-000000000001", groupName: "Summit", role: "member" };
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await advance(10);
    act(() => hookResult.setView("group"));
    await advance(10);
    h.fromResult = table => ({ data: table === "wins" ? [WIN] : [], error: null });
    act(() => h.winInsert?.({ new: { ...WIN, organization_id: h.orgId } }));
    await advance(15_600);
    expect(hookResult.performanceSnapshot?.group_id).toBe(h.agencyGroup.groupId);
    expect(hookResult.flashingWinId).toBe(WIN.id);
    expect(hookResult.spotlightAgentId).toBe(AGENT_A);
    const reads = h.feedRequests;
    h.autoResult = rpcFail();
    await act(async () => { await hookResult.fetchData({ silent: true }); });
    expect(hookResult.view).toBe("group");
    expect(hookResult.performanceSnapshot).toBeNull();
    expect(hookResult.agents).toEqual([]);
    expect(hookResult.wins).toEqual([]);
    expect(hookResult.flashingWinId).toBeNull();
    expect(hookResult.spotlightAgentId).toBeNull();
    expect(hookResult.standingsStatus).toMatchObject({ kind: "error", lastUpdatedAt: null });
    expect(h.feedRequests).toBe(reads);
  });

  it("clears only the feed when the agency wins read is explicitly refused", async () => {
    h.autoResult = rpcOk([rpcRow()]);
    h.fromResult = table => ({ data: table === "wins" ? [WIN] : [], error: null });
    render(<Probe />);
    await waitFor(() => expect(hookResult.wins).toHaveLength(1));
    h.fromResult = rpcFail();
    await act(async () => { await hookResult.fetchWins(); });
    expect(hookResult.winsStatus).toEqual({ kind: "error", lastUpdatedAt: null });
    expect(hookResult.wins).toEqual([]);
    expect(hookResult.agents).toHaveLength(1);
  });

  it("a failed Recent Wins read is an error state, never an empty feed", async () => {
    h.autoResult = rpcOk([rpcRow()]);
    h.fromResult = (t) => (t === "wins" ? { data: null, error: { code: "500", message: "boom" } } : { data: [], error: null });
    render(<Probe />);
    await waitFor(() => expect(hookResult.winsStatus.kind).toBe("error"));
    expect(hookResult.wins).toHaveLength(0);
    expect(hookResult.winsStatus.lastUpdatedAt).toBeNull();
  });

  it("keeps the list on screen when a later refresh fails", async () => {
    h.autoResult = rpcOk([rpcRow()]);
    h.fromResult = (t) => (t === "wins" ? { data: [WIN], error: null } : { data: [], error: null });
    render(<Probe />);
    await waitFor(() => expect(hookResult.wins).toHaveLength(1));
    expect(hookResult.winsStatus.kind).toBe("ok");

    h.fromResult = (t) => (t === "wins" ? { data: null, error: { code: "500", message: "boom" } } : { data: [], error: null });
    await act(async () => {
      await hookResult.fetchWins({ mode: "initial" });
    });
    await waitFor(() => expect(hookResult.winsStatus.kind).toBe("error"));
    expect(hookResult.wins).toHaveLength(1);
    expect(hookResult.winsStatus.lastUpdatedAt).not.toBeNull();
  });

  it("loads Recent Wins after the standings, never in parallel with them", async () => {
    h.mode = "manual";
    render(<Probe />);
    await waitFor(() => expect(h.pending).toHaveLength(1));
    expect(h.feedRequests).toBe(0);
    act(() => {
      h.pending[0]({ data: [rpcRow()], error: null });
    });
    await waitFor(() => expect(h.feedRequests).toBe(1));
  });
});

describe("review follow-ups", () => {
  it("a tab opened in the background during a hold settles into the hold's state when shown — no skeleton, no request", async () => {
    h.autoResult = rpcMaintenance();
    const first = render(<Probe />);
    await waitFor(() => expect(hookResult.standingsStatus.kind).toBe("maintenance"));
    first.unmount();
    const calls = h.rpcCalls.length;

    setVisibility("hidden", false);
    render(<Probe />);
    await flush();
    expect(hookResult.initialLoading).toBe(true);
    act(() => setVisibility("visible"));
    await waitFor(() => expect(hookResult.standingsStatus.kind).toBe("maintenance"));
    expect(hookResult.initialLoading).toBe(false);
    expect(h.rpcCalls.length).toBe(calls);
  });

  it("a Retry pressed during a period switch never leaves the old period's rows under the new label", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    h.autoResult = rpcOk([rpcRow({ first_name: "Today" })]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));

    vi.setSystemTime(new Date(Date.now() + 41_000));
    h.mode = "manual";
    act(() => {
      hookResult.retry(); // manual Today refresh, in flight
    });
    await waitFor(() => expect(h.pending).toHaveLength(1));
    act(() => {
      hookResult.setPeriod("This Week"); // queued
    });
    act(() => {
      hookResult.retry(); // joins the queued week load
    });
    act(() => {
      h.pending[0]({ data: [rpcRow({ first_name: "Today" })], error: null });
    });
    await waitFor(() => expect(h.pending).toHaveLength(2)); // the week load still runs
    act(() => {
      h.pending[1]({ data: [rpcRow({ first_name: "Week" })], error: null });
    });
    await waitFor(() => expect(hookResult.agents[0]?.first_name).toBe("Week"));
    expect(hookResult.period).toBe("This Week");
  });

  it("a burst of realtime wins becomes ONE spaced Recent Wins read, and the win on screen is celebrated", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    const WIN = { id: "dddd0000-0000-0000-0000-000000000009", agent_id: AGENT_A, agent_name: "Avery A.", contact_name: "C", campaign_name: "", policy_type: "Term", created_at: new Date().toISOString() };
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await advance(10);
    const winsReads = () => h.feedRequests;
    expect(winsReads()).toBe(1);

    h.fromResult = (t) => (t === "wins" ? { data: [WIN], error: null } : { data: [], error: null });
    for (let i = 0; i < 5; i += 1) {
      act(() => h.winInsert?.({ new: { organization_id: h.orgId, id: "dddd0000-0000-0000-0000-000000000009", agent_id: AGENT_A } }));
      await advance(1_000);
    }
    expect(winsReads()).toBe(1);
    await advance(10_000); // 15 s after the last wins read
    expect(winsReads()).toBe(2);
    expect(hookResult.wins[0]?.id).toBe("dddd0000-0000-0000-0000-000000000009");
    expect(hookResult.flashingWinId).toBe("dddd0000-0000-0000-0000-000000000009");
  });

  it("refreshes a historical repair without realtime celebration", async () => {
    vi.useFakeTimers({toFake:["setInterval","clearInterval","setTimeout","clearTimeout","Date"]});
    h.autoResult=rpcOk([rpcRow()]);render(<Probe/>);await advance(10);
    const repaired={id:"dddd0000-0000-0000-0000-000000000019",agent_id:AGENT_A,agent_name:"Avery A.",contact_name:"Historical",campaign_name:"",policy_type:"Term",created_at:new Date().toISOString(),celebrated:true};
    h.fromResult=t=>t==="wins"?{data:[repaired],error:null}:{data:[],error:null};
    act(()=>h.winInsert?.({new:{...repaired,organization_id:h.orgId}}));await advance(15_000);
    expect(hookResult.wins[0]?.id).toBe(repaired.id);expect(hookResult.flashingWinId).toBeNull();
  });

  it("with standings on screen, Recent Wins keep refreshing (spaced) during a standings hold", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await advance(10);
    h.autoResult = rpcMaintenance();
    await advance(30_000); // poll → PT503 → hold
    expect(hookResult.standingsStatus.kind).toBe("maintenance");
    expect(hookResult.agents).toHaveLength(1);
    const winsBefore = h.feedRequests;
    const standingsBefore = h.rpcCalls.length;
    await advance(60_000); // two more poll ticks inside the hold
    expect(h.rpcCalls.length).toBe(standingsBefore);
    const winsAfter = h.feedRequests;
    expect(winsAfter).toBeGreaterThan(winsBefore);
    expect(winsAfter - winsBefore).toBeLessThanOrEqual(2);
  });
});

describe("late-entered sales (Sold Date)", () => {
  it("a realtime sale sold on an earlier date shows the server's totals: no local increment, no duplicate row", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.autoResult = rpcOk([rpcRow({ policies_sold: 0, annualized_premium: 0, recent_wins_7d: 0 })]);
    render(<Probe />);
    await advance(10);
    expect(hookResult.agents[0]).toMatchObject({ policiesSold: 0, recentWins7d: 0 });
    const standingsBefore = h.rpcCalls.length;
    // Entered now with yesterday's Sold Date: Today stays 0 on the server; the 7-day count includes it.
    const now = new Date(), yesterday = new Date(now.getTime() - 86_400_000);
    const soldDate = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;
    const LATE = { id: "dddd0000-0000-0000-0000-000000000029", agent_id: AGENT_A, agent_name: "Avery A.", contact_name: "Late", campaign_name: "", policy_type: "Term",
      created_at: now.toISOString(), entered_at: now.toISOString(), sold_date: soldDate };
    h.fromResult = (t) => (t === "wins" ? { data: [LATE], error: null } : { data: [], error: null });
    h.autoResult = rpcOk([rpcRow({ policies_sold: 0, annualized_premium: 0, recent_wins_7d: 1 })]);
    act(() => h.winInsert?.({ new: { organization_id: h.orgId, id: LATE.id, agent_id: AGENT_A } }));
    act(() => h.winInsert?.({ new: { organization_id: h.orgId, id: LATE.id, agent_id: AGENT_A } })); // a redelivered event
    await advance(30_000);
    expect(hookResult.wins).toHaveLength(1);
    expect(hookResult.wins[0]).toMatchObject({ id: LATE.id, sold_date: soldDate, entered_at: LATE.entered_at });
    expect(h.rpcCalls.length).toBeGreaterThan(standingsBefore);
    expect(hookResult.agents[0]).toMatchObject({ policiesSold: 0, recentWins7d: 1 });
  });
});

describe("review follow-ups (2)", () => {
  it("the promised next check is when the next request is really sent, even after a timed-out request", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    h.mode = "manual"; // the load never settles
    render(<Probe />);
    await advance(10);
    await advance(25_000); // gate timeout
    expect(hookResult.standingsStatus.kind).toBe("error");
    const promised = hookResult.standingsStatus.nextCheckAt!;
    const calls = h.rpcCalls.length;
    await advance(promised - Date.now() - 1_000);
    expect(h.rpcCalls.length).toBe(calls);
    await advance(2_000);
    expect(h.rpcCalls.length).toBe(calls + 1);
  });

  it("an empty roster still loads its (org) Recent Wins instead of loading forever", async () => {
    h.autoResult = rpcOk([]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.winsStatus.kind).toBe("ok"));
    expect(h.feedRequests).toBe(1);
  });
});

describe("review follow-ups (3)", () => {
  it("celebrates a realtime win even when its Recent Wins read is joined by the post-standings read", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    const WIN = { id: "dddd0000-0000-0000-0000-000000000007", agent_id: AGENT_A, agent_name: "Avery A.", contact_name: "C", campaign_name: "", policy_type: "Term", created_at: new Date().toISOString() };
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await advance(10);

    h.mode = "manual"; // the next standings poll stays in flight
    await advance(30_000);
    expect(h.pending).toHaveLength(1);

    h.fromResult = (t) => (t === "wins" ? { data: [WIN], error: null } : { data: [], error: null });
    act(() => h.winInsert?.({ new: { organization_id: h.orgId, id: "dddd0000-0000-0000-0000-000000000007", agent_id: AGENT_A } }));
    await advance(10);
    act(() => {
      h.pending[0]({ data: [rpcRow()], error: null });
    });
    await advance(10);
    expect(hookResult.wins[0]?.id).toBe("dddd0000-0000-0000-0000-000000000007");
    expect(hookResult.flashingWinId).toBe("dddd0000-0000-0000-0000-000000000007");
  });
});

describe("review round 2", () => {
  const WIN = { id: "dddd0000-0000-0000-0000-000000000005", agent_id: AGENT_A, agent_name: "Avery A.", contact_name: "C", campaign_name: "", policy_type: "Term", created_at: new Date().toISOString() };

  it("Today → Week → Today while Today is in flight never sends the abandoned Week request", async () => {
    h.mode = "manual";
    render(<Probe />);
    await waitFor(() => expect(h.pending).toHaveLength(1));
    act(() => hookResult.setPeriod("This Week"));
    act(() => hookResult.setPeriod("Today"));
    act(() => {
      h.pending[0]({ data: [rpcRow({ first_name: "Today" })], error: null });
    });
    await waitFor(() => expect(hookResult.agents[0]?.first_name).toBe("Today"));
    await flush();
    expect(h.rpcCalls).toHaveLength(1);
  });

  it("a hold started by a request whose result was discarded still shows — never 'Live' during a hold", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await advance(10);
    expect(hookResult.standingsStatus.kind).toBe("ok");
    // Another request of this viewer (e.g. one the page had moved on from) meets the pause.
    const gate = getLeaderboardRequestGate(`${h.userId}:${h.orgId}`);
    await act(async () => {
      await gate.run({ endpoint: "org_standings", channel: "standings", key: "elsewhere", mode: "initial", owner: {}, load: () => Promise.resolve({ data: null, error: { code: "PT503" } }) });
    });
    await advance(30_000); // next poll tick meets the hold
    expect(hookResult.standingsStatus.kind).toBe("maintenance");
    expect(hookResult.agents).toHaveLength(1);
  });

  it("a realtime win queued behind a slow Recent Wins read is retried, not dropped", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.autoResult = rpcOk([rpcRow()]);
    h.holdWins = true;
    render(<Probe />);
    await advance(10);
    expect(h.winsPending).toHaveLength(1); // the post-standings wins read is still in flight
    await advance(16_000);
    act(() => h.winInsert?.({ new: { organization_id: h.orgId, id: "dddd0000-0000-0000-0000-000000000005", agent_id: AGENT_A } }));
    await advance(10);
    h.holdWins = false;
    h.fromResult = (t) => (t === "wins" ? { data: [WIN], error: null } : { data: [], error: null });
    act(() => h.winsPending[0]({ data: [], error: null })); // the slow read settles (without the win)
    await advance(10);
    expect(hookResult.wins).toHaveLength(0);
    // After a 16 s response the gate spaces the next read 2 × 16 s after it; the
    // deferred read then runs by itself.
    await advance(33_000);
    expect(hookResult.wins[0]?.id).toBe("dddd0000-0000-0000-0000-000000000005");
    expect(hookResult.flashingWinId).toBe("dddd0000-0000-0000-0000-000000000005");
  });

  it("a Recent Wins timer never sends a read after the tab is hidden", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await advance(10);
    const reads = () => h.feedRequests;
    const before = reads();
    act(() => h.winInsert?.({ new: { organization_id: h.orgId, id: "dddd0000-0000-0000-0000-000000000005", agent_id: AGENT_A } })); // < 15 s after the last read → timer
    act(() => setVisibility("hidden"));
    await advance(60_000);
    expect(reads()).toBe(before);
  });

  it("no Recent Wins read without standings of the current selection on screen", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    h.autoResult = rpcMaintenance();
    act(() => hookResult.setPeriod("This Week"));
    await waitFor(() => expect(hookResult.agents).toHaveLength(0));
    const reads = h.feedRequests;
    // Past the gate's spacing, so only the on-screen rule can refuse the read.
    vi.setSystemTime(new Date(Date.now() + 60_000));
    await act(async () => {
      await hookResult.fetchWins({ mode: "auto" });
    });
    expect(h.feedRequests).toBe(reads);
  });

  it("after midnight, a failed refresh never keeps yesterday's 'Today' rows", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 8, 25, 23, 59, 30));
    h.autoResult = rpcOk([rpcRow({ first_name: "Yesterday" })]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));

    vi.setSystemTime(new Date(2026, 8, 26, 0, 0, 30));
    h.autoResult = rpcMaintenance();
    await act(async () => {
      await hookResult.fetchData({ silent: true });
    });
    await waitFor(() => expect(hookResult.standingsStatus.kind).toBe("maintenance"));
    expect(hookResult.agents).toHaveLength(0);
  });
});

describe("review round 2 (deferred load)", () => {
  it("an early manual Retry on a failed new selection never leaves the spinner on, and keeps the times truthful", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    h.autoResult = rpcOk([rpcRow({ first_name: "Today" })]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));

    h.autoResult = rpcFail();
    act(() => hookResult.setPeriod("This Week"));
    await waitFor(() => expect(hookResult.standingsStatus.kind).toBe("error"));
    expect(hookResult.agents).toHaveLength(0);
    const calls = h.rpcCalls.length;

    await act(async () => {
      await hookResult.fetchData({ mode: "manual" }); // too early: deferred by the gate
    });
    await flush();
    expect(h.rpcCalls.length).toBe(calls);
    expect(hookResult.filterRefreshing).toBe(false);
    expect(hookResult.standingsStatus.manualAvailableAt).toBeGreaterThan(Date.now());
    expect(hookResult.standingsStatus.nextCheckAt).toBeGreaterThan(Date.now());
  });
});

describe("rev 1.2: visibility and connectivity are re-checked before every dispatch", () => {
  const setOnline = (online: boolean, dispatch = true) => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
    if (dispatch) window.dispatchEvent(new Event(online ? "online" : "offline"));
  };
  const winsReads = () => h.feedRequests;

  afterEach(() => {
    Reflect.deleteProperty(navigator, "onLine");
  });

  it("standings that resolve after the tab went hidden send no Recent Wins read; the catch-up on return reads standings, then wins, once", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.mode = "manual";
    render(<Probe />);
    await advance(10);
    expect(h.pending).toHaveLength(1);

    act(() => setVisibility("hidden"));
    act(() => h.pending[0]({ data: [rpcRow()], error: null }));
    await advance(10);
    expect(hookResult.agents).toHaveLength(1);
    expect(winsReads()).toBe(0);
    await advance(120_000);
    expect(winsReads()).toBe(0);
    expect(h.rpcCalls).toHaveLength(1);

    h.mode = "auto";
    h.autoResult = rpcOk([rpcRow()]);
    act(() => setVisibility("visible"));
    await advance(20_000);
    expect(h.rpcCalls).toHaveLength(2);
    expect(winsReads()).toBe(1);
  });

  it("an offline mount sends nothing (no standings, no Recent Wins), reports offline, and loads once when back online", async () => {
    setOnline(false, false);
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await flush();
    expect(h.rpcCalls).toHaveLength(0);
    expect(winsReads()).toBe(0);
    expect(hookResult.standingsStatus.offline).toBe(true);
    expect(hookResult.initialLoading).toBe(true);

    act(() => setOnline(true));
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    expect(h.rpcCalls).toHaveLength(1);
    await waitFor(() => expect(winsReads()).toBe(1));
    expect(hookResult.initialLoading).toBe(false);
  });

  it("a period switch while offline sends nothing and never shows the other period's rows; it loads on reconnect", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.autoResult = rpcOk([rpcRow({ first_name: "Today" })]);
    render(<Probe />);
    await advance(10);
    expect(hookResult.agents[0]?.first_name).toBe("Today");

    act(() => setOnline(false));
    act(() => hookResult.setPeriod("This Week"));
    await advance(10);
    expect(h.rpcCalls).toHaveLength(1);
    expect(hookResult.agents).toHaveLength(0);
    expect(hookResult.filterRefreshing).toBe(true);

    h.autoResult = rpcOk([rpcRow({ first_name: "Week" })]);
    act(() => setOnline(true));
    await advance(16_000);
    expect(h.rpcCalls).toHaveLength(2);
    expect(hookResult.agents[0]?.first_name).toBe("Week");
    expect(hookResult.filterRefreshing).toBe(false);
  });

  it("queued standings work re-checks the tab when it starts: hidden by then, it is never sent", async () => {
    h.mode = "manual";
    render(<Probe />);
    await waitFor(() => expect(h.pending).toHaveLength(1));
    act(() => hookResult.setPeriod("This Week")); // queued behind Today
    await flush();
    act(() => setVisibility("hidden"));
    act(() => h.pending[0]({ data: [rpcRow()], error: null }));
    await flush();
    await flush();
    expect(h.rpcCalls).toHaveLength(1);
    expect(winsReads()).toBe(0);
  });
});

describe("rev 1.2 review: deferred selections, catch-ups and offline wins", () => {
  const setOnline = (online: boolean, dispatch = true) => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
    if (dispatch) window.dispatchEvent(new Event(online ? "online" : "offline"));
  };
  const winsReads = () => h.feedRequests;

  afterEach(() => {
    Reflect.deleteProperty(navigator, "onLine");
  });

  it("a silent run refused for a NEW selection (midnight while hidden) stays loading on return — never an empty board", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(new Date(2026, 8, 25, 23, 59, 0));
    h.autoResult = rpcOk([rpcRow({ first_name: "Yesterday" })]);
    render(<Probe />);
    await advance(10);
    expect(hookResult.agents).toHaveLength(1);

    // The poll fires just after midnight while the tab is being hidden: the run is refused.
    vi.setSystemTime(new Date(2026, 8, 26, 0, 0, 30));
    act(() => setVisibility("hidden", false));
    await act(async () => {
      await hookResult.fetchData({ silent: true, mode: "auto" });
    });
    expect(hookResult.agents).toHaveLength(0);
    expect(hookResult.filterRefreshing).toBe(true);
    expect(h.rpcCalls).toHaveLength(1);

    h.autoResult = rpcOk([rpcRow({ first_name: "Today" })]);
    act(() => setVisibility("visible"));
    await advance(16_000);
    expect(hookResult.agents[0]?.first_name).toBe("Today");
    expect(hookResult.filterRefreshing).toBe(false);
  });

  it("leaving and returning during an in-flight catch-up reads standings and wins once each", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await advance(10);
    expect(h.rpcCalls).toHaveLength(1);
    const winsBefore = winsReads();

    act(() => setVisibility("hidden"));
    await advance(60_000);
    h.mode = "manual";
    act(() => setVisibility("visible")); // catch-up #1 is sent and stays in flight
    await advance(10);
    expect(h.rpcCalls).toHaveLength(2);
    act(() => setVisibility("hidden"));
    act(() => setVisibility("visible"));
    act(() => h.pending[0]({ data: [rpcRow()], error: null }));
    // Past the 15 s spacing timer the second return armed, before the next 30 s poll.
    await advance(20_000);
    expect(h.rpcCalls).toHaveLength(2);
    expect(winsReads() - winsBefore).toBe(1);
  });

  it("offline with no Recent Wins loaded never says they are loading; back online they load", async () => {
    h.autoResult = rpcOk([rpcRow()]);
    h.holdWins = true;
    render(<Probe />);
    await waitFor(() => expect(h.winsPending).toHaveLength(1));
    expect(hookResult.winsStatus.kind).toBe("loading");
    act(() => setOnline(false));
    expect(hookResult.winsStatus.kind).toBe("error");
    act(() => setOnline(true));
    expect(hookResult.winsStatus.kind).toBe("loading");
  });

  it("after a failure, a period switch while offline shows the offline state — not the previous period's error", async () => {
    h.autoResult = rpcOk([rpcRow()]);
    render(<Probe />);
    await waitFor(() => expect(hookResult.agents).toHaveLength(1));
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.autoResult = rpcFail();
    await act(async () => {
      await hookResult.fetchData({ silent: true, mode: "manual" });
    });
    // Manual spacing: the first manual run after a load may be refused; force a real failure.
    await act(async () => {
      await hookResult.fetchData({ silent: true });
    });
    await waitFor(() => expect(hookResult.standingsStatus.kind).toBe("error"));

    act(() => setOnline(false));
    act(() => hookResult.setPeriod("This Week"));
    await flush();
    expect(hookResult.agents).toHaveLength(0);
    expect(hookResult.loadError).toBeNull();
    expect(hookResult.standingsStatus.kind).toBe("ok");
    expect(hookResult.standingsStatus.offline).toBe(true);
    expect(hookResult.standingsStatus.lastUpdatedAt).toBeNull();
  });
});

describe("rev 1.2 review: follow-on reads", () => {
  it("Recent Wins resolves canonical premium in one read and never sends a client lookup, including after tab hide", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    h.autoResult = rpcOk([rpcRow()]);
    h.holdWins = true;
    render(<Probe />);
    await advance(10);
    expect(h.winsPending).toHaveLength(1);
    act(() => setVisibility("hidden"));
    const WIN_ROW = { id: "dddd0000-0000-0000-0000-000000000011", agent_id: AGENT_A, contact_id: "eeee0000-0000-0000-0000-000000000001", agent_name: "Avery A.", created_at: new Date().toISOString() };
    act(() => h.winsPending[0]({ data: [WIN_ROW], error: null }));
    await advance(10);
    expect(h.fromTables.filter((t) => t === "clients")).toHaveLength(0);
    expect(hookResult.winsStatus.kind).toBe("ok");

    h.holdWins = false;
    h.fromResult = (t) => (t === "wins" ? { data: [WIN_ROW], error: null } : { data: [], error: null });
    act(() => setVisibility("visible"));
    // The catch-up's wins read is spaced like any automatic read (by the next poll at the latest).
    await advance(45_000);
    expect(h.fromTables.filter((t) => t === "clients")).toHaveLength(0);
    expect(hookResult.wins[0]?.id).toBe("dddd0000-0000-0000-0000-000000000011");
  });
});
