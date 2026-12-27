import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEND_DEADLINE_MS, SLOW_AFTER_MS, createPendingSmsStore, pendingSmsStore, type BeginInput, type PendingSmsStore } from "../pendingSmsStore";
import { REFUSAL_MESSAGES, createManualSmsSender, type ManualSmsRequestBody, type ManualSmsSenderDeps } from "../sendManualSms";
import { checkManualSmsAccess } from "../manualSmsSender";

const client = vi.hoisted(() => ({ rpc: vi.fn(), auth: { getSession: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: client }));

const SID = "SM0123456789abcdef0123456789abcdef";
const ORG = "11111111-1111-4111-8111-111111111111";
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MSG = "6f2c1a8e-7d3b-4c5a-9e1f-0a2b3c4d5e6f";

const flush = async () => {
  for (let i = 0; i < 50; i += 1) await Promise.resolve();
};

/** Deterministic timers: nothing fires until the test advances the clock. */
function fakeTime() {
  let now = 0;
  let seq = 0;
  let timers: { at: number; id: number; run: () => void }[] = [];
  return {
    now: () => now,
    schedule: (run: () => void, ms: number) => {
      const id = (seq += 1);
      timers.push({ at: now + ms, id, run });
      return () => { timers = timers.filter((t) => t.id !== id); };
    },
    async advance(ms: number) {
      const target = now + ms;
      for (;;) {
        await flush();
        const due = timers.filter((t) => t.at <= target).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        timers = timers.filter((t) => t !== due);
        now = due.at;
        due.run();
      }
      now = target;
      await flush();
    },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const receipt = (messageId = MSG) => JSON.stringify({ success: true, message_id: messageId, provider_message_id: SID, status: "queued" });
const coded = (code: string, error: string) => JSON.stringify({ success: false, code, error });
const savedRow = (over: Record<string, unknown> = {}) => ({
  id: MSG, direction: "outbound", body: "Hello", from_number: "+15550002222", to_number: "+15125550123", status: "queued",
  sent_at: "2026-10-14T15:00:00Z", created_at: "2026-10-14T15:00:00Z", contact_id: C1, lead_id: null,
  contact_type: "lead", created_by: A, organization_id: ORG, provider_message_id: SID, ...over,
});

let time: ReturnType<typeof fakeTime>;
let store: PendingSmsStore;
let posts: { body: ManualSmsRequestBody; token: string; signal: AbortSignal }[];
let reads: [string, string][];
let errors: string[];
let warnings: string[];
let online: boolean;
let checkAccess: ManualSmsSenderDeps["checkAccess"];
let session: () => Promise<{ accessToken: string; userId: string } | null>;
let post: (signal: AbortSignal) => Promise<{ status: number; text: string }>;
let read: () => Promise<unknown>;
let sender: ReturnType<typeof createManualSmsSender>;

function input(over: Partial<BeginInput> = {}): BeginInput {
  return {
    organizationId: ORG, actorId: A, viewerId: A, contactType: "lead", contactId: C1,
    to: "+15125550123", body: "Hello", senderPreference: null, contactLabel: "Alpha", ...over,
  };
}

/** A registered, empty SMS composer that the send cleared. */
function composer() {
  const state = { channel: "sms" as "sms" | "email", text: "Hello", revision: 0 };
  const restored: string[] = [];
  store.registerSink({
    id: "sink-1", scopeKey: `${ORG}|${A}|${A}|lead|${C1}`, getState: () => ({ ...state }),
    restore: (text) => { restored.push(text); state.text = text; state.revision += 1; },
  });
  const origin = { sinkId: "sink-1", clear: vi.fn(() => { state.text = ""; state.revision += 1; return state.revision; }) };
  return { state, restored, origin };
}

const only = () => store.getSnapshot()[0];

beforeEach(() => {
  time = fakeTime();
  store = createPendingSmsStore({ now: time.now });
  store.bindAuthority({ realUserId: A, organizationId: ORG, impersonating: false });
  posts = [];
  reads = [];
  errors = [];
  warnings = [];
  online = true;
  checkAccess = async () => true;
  session = async () => ({ accessToken: "token-a", userId: A });
  post = async () => ({ status: 200, text: receipt() });
  read = async () => savedRow();
  sender = createManualSmsSender({
    store,
    getSession: () => session(),
    checkAccess: (scope) => checkAccess(scope),
    post: (body, token, signal) => { posts.push({ body, token, signal }); return post(signal); },
    readRow: (id, org) => { reads.push([id, org]); return read(); },
    notify: { error: (m) => errors.push(m), warning: (m) => warnings.push(m) },
    now: time.now,
    schedule: time.schedule,
    isOnline: () => online,
  });
});

afterEach(() => vi.restoreAllMocks());

describe("submit is synchronous", () => {
  it("creates the pending send and clears the composer before anything is awaited", () => {
    const c = composer();
    const result = sender.submit({ ...input(), origin: c.origin });
    expect("localId" in result).toBe(true);
    expect(only().state).toBe("sending");
    expect(c.origin.clear).toHaveBeenCalledOnce();
    expect(c.state.text).toBe("");
    expect(posts, "nothing is dispatched synchronously").toHaveLength(0);
  });

  it("sends the versioned request contract exactly once", async () => {
    sender.submit(input());
    await time.advance(0);
    expect(posts).toHaveLength(1);
    expect(posts[0].token).toBe("token-a");
    expect(posts[0].body).toEqual({
      request_id: only().snapshot.requestId, actor_id: A, organization_id: ORG, view_as: false,
      to: "+15125550123", manual_v2: { body: "Hello" }, contact_id: C1, contact_type: "lead", lead_id: C1,
    });
    sender.submit(input({ contactId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", senderPreference: "+15550001111" }));
    await time.advance(0);
    expect(posts[1].body.from).toBe("+15550001111");
  });

  it("refuses offline, and View As, without creating anything", () => {
    const c = composer();
    online = false;
    expect(sender.submit({ ...input(), origin: c.origin })).toEqual({ ok: false, refusal: "offline" });
    online = true;
    expect(sender.submit(input({ viewerId: B }))).toEqual({ ok: false, refusal: "view_as" });
    expect(store.getSnapshot()).toEqual([]);
    expect(c.origin.clear).not.toHaveBeenCalled();
    expect(errors).toEqual([REFUSAL_MESSAGES.offline, REFUSAL_MESSAGES.view_as]);
  });

  it("a second submit while in flight is refused silently and dispatches nothing more", async () => {
    sender.submit(input());
    expect(sender.submit(input())).toEqual({ ok: false, refusal: "in_flight" });
    await time.advance(0);
    expect(posts).toHaveLength(1);
    expect(errors).toEqual([]);
  });
});

describe("normal success", () => {
  it("reads exactly the receipt's row and shows the saved sender; no toast", async () => {
    const events: string[] = [];
    store.subscribeScope(`${ORG}|${A}|${A}|lead|${C1}`, (e) => events.push(e));
    sender.submit(input());
    await time.advance(0);
    expect(only().state).toBe("accepted");
    expect(reads).toEqual([[MSG, ORG]]);
    expect(only().canonical?.row.from_number).toBe("+15550002222");
    expect(only().reconcile).toBe("done");
    expect(events).toEqual(["accepted"]);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it("a failed read after a valid receipt stays accepted, retried at +2 s and +10 s only", async () => {
    const events: string[] = [];
    store.subscribeScope(`${ORG}|${A}|${A}|lead|${C1}`, (e) => events.push(e));
    read = async () => { throw new Error("read failed"); };
    sender.submit(input());
    await time.advance(0);
    expect(only()).toMatchObject({ state: "accepted", reconcile: "pending" });
    await time.advance(1_999);
    expect(reads).toHaveLength(1);
    await time.advance(1);
    expect(reads).toHaveLength(2);
    await time.advance(8_000);
    expect(reads).toHaveLength(3);
    expect(only()).toMatchObject({ state: "accepted", reconcile: "unavailable" });
    expect(events).toEqual(["accepted", "recovery"]);
    await time.advance(120_000);
    expect(reads).toHaveLength(3);
    expect(errors).toEqual([]);
  });

  it("an empty read is retried and a later row attaches", async () => {
    let calls = 0;
    read = async () => (calls++ === 0 ? null : savedRow());
    sender.submit(input());
    await time.advance(0);
    expect(only().canonical).toBeNull();
    await time.advance(2_000);
    expect(only().canonical?.row.id).toBe(MSG);
  });

  it("a row that is not this contact's or actor's is never shown in its place", async () => {
    read = async () => savedRow({ created_by: B });
    sender.submit(input());
    await time.advance(0);
    expect(only()).toMatchObject({ state: "accepted", reconcile: "mismatch", canonical: null });
    await time.advance(20_000);
    expect(reads).toHaveLength(1);
  });
});

describe("proven non-sending", () => {
  it("restores the text into the untouched composer and reports the server reason", async () => {
    const c = composer();
    post = async () => ({ status: 409, text: coded("PHONE", "This number can't receive texts.") });
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(0);
    expect(only()).toMatchObject({ state: "not_sent", code: "PHONE", hidden: true });
    expect(c.restored).toEqual(["Hello"]);
    expect(errors).toEqual(["This number can't receive texts."]);
  });

  it("keeps the failed item (no restore) once a newer draft exists", async () => {
    const c = composer();
    let release!: () => void;
    post = () => new Promise((resolve) => { release = () => resolve({ status: 409, text: coded("PHONE", "No.") }); });
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(0);
    c.state.text = "a newer draft";
    c.state.revision += 1;
    release();
    await time.advance(0);
    expect(c.restored).toEqual([]);
    expect(c.state.text).toBe("a newer draft");
    expect(only()).toMatchObject({ state: "not_sent", hidden: false });
  });

  it("a missing session is not sent and cannot restore text into an unverified view", async () => {
    const c = composer();
    session = async () => null;
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(0);
    expect(posts).toHaveLength(0);
    expect(only()).toMatchObject({ state: "not_sent", reason: "session" });
    expect(only().invalidated).toBe(true);
    expect(c.restored).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("a session read that throws synchronously cannot strand a sending record", async () => {
    session = () => { throw new Error("boom"); };
    sender.submit(input());
    await time.advance(0);
    expect(only()).toMatchObject({ state: "not_sent", reason: "session" });
  });
});

describe("uncertain outcomes are never restored, resent or relabelled", () => {
  it("PROVIDER_REJECTED (provider 5xx) is Not confirmed, with one recovery refresh and no retry", async () => {
    const c = composer();
    const events: string[] = [];
    store.subscribeScope(`${ORG}|${A}|${A}|lead|${C1}`, (e) => events.push(e));
    post = async () => ({ status: 502, text: coded("PROVIDER_REJECTED", "Provider unavailable.") });
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(120_000);
    expect(only()).toMatchObject({ state: "uncertain", reason: "provider_rejected", hidden: false });
    expect(c.restored).toEqual([]);
    expect(posts).toHaveLength(1);
    expect(events).toEqual(["recovery"]);
    expect(errors).toEqual(["Provider unavailable."]);
  });

  it("an uncertain attempt followed by a different preflight error stays uncertain", async () => {
    post = async () => ({ status: 503, text: coded("SEND_UNCERTAIN", "Delivery could not be confirmed.") });
    sender.submit(input());
    await time.advance(0);
    post = async () => ({ status: 409, text: coded("PHONE", "No.") });
    const c = composer();
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(0);
    expect(posts.map((p) => p.body.request_id)).toEqual([posts[0].body.request_id, posts[0].body.request_id]);
    expect(only()).toMatchObject({ state: "uncertain", code: "SEND_UNCERTAIN" });
    expect(c.restored).toEqual([]);
  });

  it("holds an earlier-version request without restoring the draft or retrying", async () => {
    post = async () => ({ status: 409, text: coded("SEND_REVIEW", "Review the original request.") });
    const c = composer();
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(120_000);
    expect(only()).toMatchObject({ state: "uncertain", reason: "attempt_exists", code: "SEND_REVIEW" });
    expect(posts).toHaveLength(1);
    expect(c.restored).toEqual([]);
  });

  it("a dropped connection is Not confirmed and never retried", async () => {
    post = async () => { throw new TypeError("Failed to fetch"); };
    sender.submit(input());
    await time.advance(120_000);
    expect(only()).toMatchObject({ state: "uncertain", reason: "transport" });
    expect(posts).toHaveLength(1);
  });
});

describe("deadline and slow sends (D9)", () => {
  it("shows Still sending after 10 s", async () => {
    post = () => new Promise(() => {});
    sender.submit(input());
    await time.advance(SLOW_AFTER_MS - 1);
    expect(only().slow).toBe(false);
    await time.advance(1);
    expect(only()).toMatchObject({ state: "sending", slow: true });
  });

  it("a dispatched request at 60 s is Not confirmed and its browser request is aborted", async () => {
    post = (signal) => new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    });
    sender.submit(input());
    await time.advance(SEND_DEADLINE_MS);
    expect(posts[0].signal.aborted).toBe(true);
    expect(only()).toMatchObject({ state: "uncertain", reason: "deadline" });
  });

  it("a session that resolves after the deadline never starts the POST", async () => {
    const pending = deferred<{ accessToken: string; userId: string } | null>();
    session = () => pending.promise;
    sender.submit(input());
    await time.advance(SEND_DEADLINE_MS);
    expect(only()).toMatchObject({ state: "not_sent", reason: "deadline" });
    pending.resolve({ accessToken: "token-a", userId: A });
    await time.advance(0);
    expect(posts).toHaveLength(0);
  });
});

describe("authority changes before dispatch", () => {
  it("sign-out while the session is pending: no POST, nothing reported", async () => {
    const pending = deferred<{ accessToken: string; userId: string } | null>();
    session = () => pending.promise;
    sender.submit(input());
    store.handleAuthEvent("SIGNED_OUT", null);
    pending.resolve({ accessToken: "token-a", userId: A });
    await time.advance(0);
    expect(posts).toHaveLength(0);
    expect(store.getSnapshot()).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("A → B → A while the session is pending: no POST", async () => {
    const pending = deferred<{ accessToken: string; userId: string } | null>();
    session = () => pending.promise;
    sender.submit(input());
    store.bindAuthority({ realUserId: B, organizationId: ORG, impersonating: false });
    store.bindAuthority({ realUserId: A, organizationId: ORG, impersonating: false });
    pending.resolve({ accessToken: "token-a", userId: A });
    await time.advance(0);
    expect(posts).toHaveLength(0);
  });

  it("View As before the POST: not sent, no toast, no restore", async () => {
    const c = composer();
    const pending = deferred<{ accessToken: string; userId: string } | null>();
    session = () => pending.promise;
    sender.submit({ ...input(), origin: c.origin });
    store.bindAuthority({ realUserId: A, organizationId: ORG, impersonating: true });
    pending.resolve({ accessToken: "token-a", userId: A });
    await time.advance(0);
    expect(posts).toHaveLength(0);
    expect(only()).toMatchObject({ state: "not_sent", reason: "authority" });
    expect(c.restored).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("a session for another user is refused before the POST", async () => {
    session = async () => ({ accessToken: "token-b", userId: B });
    sender.submit(input());
    await time.advance(0);
    expect(posts).toHaveLength(0);
    expect(only()).toMatchObject({ state: "not_sent", reason: "authority" });
    expect(only().invalidated).toBe(true);
    expect(errors).toEqual([]);
  });

  it("once dispatched, a later View As neither resends nor reports the late result", async () => {
    const c = composer();
    let release!: () => void;
    post = () => new Promise((resolve) => { release = () => resolve({ status: 409, text: coded("PHONE", "No.") }); });
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(0);
    store.bindAuthority({ realUserId: A, organizationId: ORG, impersonating: true });
    release();
    await time.advance(0);
    expect(posts).toHaveLength(1);
    expect(only().state).toBe("not_sent");
    expect(c.restored).toEqual([]);
    expect(errors).toEqual([]);
  });
});

describe("toasts never misattribute a contact", () => {
  it("names the contact when its conversation is not on screen", async () => {
    post = async () => ({ status: 409, text: coded("PHONE", "No.") });
    sender.submit(input());
    await time.advance(0);
    expect(errors).toEqual(["Text to Alpha not sent: No."]);
  });

  it("uses the bare reason while that contact is on screen", async () => {
    store.subscribeScope(`${ORG}|${A}|${A}|lead|${C1}`, () => {});
    post = async () => ({ status: 503, text: coded("SEND_UNCERTAIN", "Not confirmed by the server.") });
    sender.submit(input());
    await time.advance(0);
    expect(errors).toEqual(["Not confirmed by the server."]);
  });

  it("never logs", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m));
    post = async () => ({ status: 502, text: coded("PROVIDER_REJECTED", "x") });
    sender.submit(input());
    await time.advance(0);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe("typed permission throughout a manual send", () => {
  it("checks only the captured identity before POST, before revealing a receipt, and on both sides of the saved row read", async () => {
    const sequence: string[] = [];
    checkAccess = async (scope) => {
      expect(scope).toEqual({ actorId: A, viewerId: A, organizationId: ORG, contactId: C1, contactType: "lead" });
      sequence.push("access");
      return true;
    };
    post = async () => { sequence.push("post"); return { status: 200, text: receipt() }; };
    read = async () => { sequence.push("read"); return savedRow(); };
    sender.submit(input());
    await time.advance(0);
    expect(sequence).toEqual(["access", "post", "access", "access", "read", "access"]);
    expect(only().canonical?.row.id).toBe(MSG);
  });

  it.each(["denied", "error"])("fails closed on %s before POST without restoring into a revoked contact", async (failure) => {
    const c = composer();
    const events: string[] = [];
    store.subscribeScope(`${ORG}|${A}|${A}|lead|${C1}`, (event) => events.push(event));
    checkAccess = async () => {
      if (failure === "error") throw new Error("Unavailable");
      return false;
    };
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(0);
    expect(posts).toEqual([]);
    expect(events).toEqual(["access_lost"]);
    expect(only()).toMatchObject({ state: "not_sent", hidden: true, invalidated: true });
    expect(c.restored).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("a grant from a previous visit cannot dispatch after the scope is invalidated", async () => {
    const gate = deferred<boolean>();
    checkAccess = () => gate.promise;
    sender.submit(input());
    await time.advance(0);
    store.invalidateScope(only().scopeKey);
    gate.resolve(true);
    await time.advance(0);
    expect(posts).toEqual([]);
    expect(only().snapshot.body).toBe("");
  });

  it("losing access before a receipt suppresses all details, callbacks and duplicate submissions", async () => {
    const returned = deferred<{ status: number; text: string }>();
    post = () => returned.promise;
    const c = composer();
    const events: string[] = [];
    store.subscribeScope(`${ORG}|${A}|${A}|lead|${C1}`, (e) => events.push(e));
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(0);
    checkAccess = async () => false;
    returned.resolve({ status: 200, text: receipt() });
    await time.advance(0);
    expect(events).toEqual(["access_lost"]);
    expect(only()).toMatchObject({ invalidated: true, state: "accepted", receipt: null, canonical: null });
    expect(reads).toHaveLength(0);
    expect(c.restored).toEqual([]);
    expect([...errors, ...warnings]).toEqual([]);
    checkAccess = async () => true;
    expect(sender.submit(input())).toEqual({ ok: false, refusal: "duplicate_unresolved" });
    expect(posts).toHaveLength(1);
  });

  it("does not toast or restore a refusal if permission was revoked while sending", async () => {
    const c = composer();
    post = async () => {
      checkAccess = async () => false;
      return { status: 409, text: coded("PHONE", "private server reason") };
    };
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(0);
    expect(c.restored).toEqual([]);
    expect(errors).toEqual([]);
    expect(only().message).toBeNull();
  });

  it.each([
    [200, receipt(), "accepted"],
    [503, coded("SEND_ACCEPTED_REVIEW", "Review history"), "accepted_review"],
  ] as const)("retains a private %i acceptance after another screen revokes and reopens the contact", async (status, text, state) => {
    const response = deferred<{ status: number; text: string }>();
    post = () => response.promise;
    const events: string[] = [];
    sender.submit(input());
    await time.advance(0);
    const r = only();
    expect(r.dispatched).toBe(true);
    store.invalidateScope(r.scopeKey);
    expect(only()).toMatchObject({ invalidated: true, state: "uncertain" });
    store.subscribeScope(r.scopeKey, (e) => events.push(e));
    checkAccess = async () => true;
    response.resolve({ status, text });
    await time.advance(20_000);
    expect(only()).toMatchObject({
      state, invalidated: true, hidden: true, receipt: null, canonical: null, message: null,
      snapshot: { requestId: r.snapshot.requestId, body: "", to: "", contactLabel: null, senderPreference: null },
    });
    expect([...events, ...errors, ...warnings, ...reads]).toEqual([]);
    expect(sender.submit(input())).toEqual({ ok: false, refusal: "duplicate_unresolved" });
    expect(posts).toHaveLength(1);
  });

  it("a late success across View As never emits an acceptance or starts a read", async () => {
    const returned = deferred<{ status: number; text: string }>();
    post = () => returned.promise;
    const events: string[] = [];
    store.subscribeScope(`${ORG}|${A}|${A}|lead|${C1}`, (e) => events.push(e));
    sender.submit(input());
    await time.advance(0);
    store.bindAuthority({ realUserId: A, organizationId: ORG, impersonating: true });
    store.bindAuthority({ realUserId: A, organizationId: ORG, impersonating: false });
    returned.resolve({ status: 200, text: receipt() });
    await time.advance(0);
    expect(only().receipt).toBeNull();
    expect(reads).toEqual([]);
    expect(events).toEqual([]);
    expect(store.isAuthorityCurrent(only())).toBe(false);
  });

  it("a saved row cannot reappear if permission is revoked while reading it", async () => {
    const pending = deferred<unknown>();
    read = () => pending.promise;
    sender.submit(input());
    await time.advance(0);
    expect(only().state).toBe("accepted");
    checkAccess = async () => false;
    pending.resolve(savedRow());
    await time.advance(20_000);
    expect(only()).toMatchObject({ state: "accepted", invalidated: true, canonical: null, receipt: null });
    expect(reads).toHaveLength(1);
  });

  it("a pending read cannot attach across an authority switch", async () => {
    const pending = deferred<unknown>();
    read = () => pending.promise;
    sender.submit(input());
    await time.advance(0);
    store.bindAuthority({ realUserId: A, organizationId: ORG, impersonating: true });
    pending.resolve(savedRow());
    await time.advance(20_000);
    expect(only().canonical).toBeNull();
    expect(reads).toHaveLength(1);
  });

  it("reads remain anchored to acceptance and never overlap or stop when one screen has observed the ID", async () => {
    const pending = deferred<unknown>();
    read = () => pending.promise;
    sender.submit(input());
    await time.advance(0);
    store.markObserved([only().localId]);
    await time.advance(3_000);
    expect(reads).toHaveLength(1);
    read = async () => null;
    pending.resolve(null);
    await time.advance(0);
    expect(reads).toHaveLength(2);
    await time.advance(6_999);
    expect(reads).toHaveLength(2);
    read = async () => savedRow();
    await time.advance(1);
    expect(reads).toHaveLength(3);
    expect(only().canonical?.row.id).toBe(MSG);
    expect(posts).toHaveLength(1);
  });

  it("a POST that ignores cancellation times out without accepting a later completion", async () => {
    const pending = deferred<{ status: number; text: string }>();
    post = () => pending.promise;
    sender.submit(input());
    await time.advance(SEND_DEADLINE_MS);
    expect(only()).toMatchObject({ state: "uncertain", reason: "deadline" });
    pending.resolve({ status: 200, text: receipt() });
    await time.advance(0);
    expect(only().receipt).toBeNull();
    expect(posts).toHaveLength(1);
  });
});

describe("recovery under a current session", () => {
  it("does not disclose a deadline result when contact access has since been lost", async () => {
    post = () => new Promise(() => {});
    sender.submit(input());
    await time.advance(0);
    checkAccess = async () => false;
    await time.advance(SEND_DEADLINE_MS);
    expect(only()).toMatchObject({ invalidated: true, hidden: true, state: "uncertain", message: null });
    expect(errors).toEqual([]);
  });

  it("takes a server scope refusal as denial even if an earlier check was granted", async () => {
    const c = composer();
    post = async () => ({ status: 403, text: coded("CONTACT_SCOPE", "Restricted") });
    sender.submit({ ...input(), origin: c.origin });
    await time.advance(0);
    expect(only().invalidated).toBe(true);
    expect(errors).toEqual([]);
    expect(c.restored).toEqual([]);
  });

  it.each([["CONTACT_CONVERTED", 409], ["CONTACT_CHANGED", 403]] as const)(
    "%s restores to the same authorized draft only after another check", async (code, status) => {
      const c = composer();
      const gate = deferred<boolean>();
      post = async () => {
        checkAccess = () => gate.promise;
        return { status, text: coded(code, "Review this contact.") };
      };
      sender.submit({ ...input(), origin: c.origin });
      await time.advance(0);
      expect(c.restored).toEqual([]);
      gate.resolve(true);
      await time.advance(0);
      expect(c.restored).toEqual(["Hello"]);
      expect(only()).toMatchObject({ state: "not_sent", code, invalidated: false });
    });

  it("an Edit must verify again and cannot recover an inaccessible draft", async () => {
    const c = composer();
    post = async () => ({ status: 409, text: coded("PHONE", "Refused") });
    sender.submit(input());
    await time.advance(0);
    c.state.text = "";
    checkAccess = async () => false;
    expect(await sender.editIntoComposer(only().localId, "sink-1")).toBe(false);
    expect(only().invalidated).toBe(true);
    expect(c.restored).toEqual([]);
  });

  it("an Edit can only fill an empty draft after the check finishes", async () => {
    const c = composer();
    post = async () => ({ status: 409, text: coded("PHONE", "Refused") });
    sender.submit(input());
    await time.advance(0);
    c.state.text = "";
    const gate = deferred<boolean>();
    checkAccess = () => gate.promise;
    const edit = sender.editIntoComposer(only().localId, "sink-1");
    c.state.text = "Other draft";
    gate.resolve(true);
    expect(await edit).toBe(false);
    expect(c.state.text).toBe("Other draft");
    c.state.text = "";
    expect(await sender.editIntoComposer(only().localId, "sink-1")).toBe(true);
    expect(c.restored).toEqual(["Hello"]);
  });
});

describe("authenticated contact check", () => {
  beforeEach(() => {
    pendingSmsStore.reset();
    pendingSmsStore.bindAuthority({ realUserId: A, organizationId: ORG, impersonating: false });
    client.auth.getSession.mockReset().mockResolvedValue({ data: { session: { access_token: "synthetic", user: { id: A } } } });
    client.rpc.mockReset().mockResolvedValue({ data: true, error: null });
  });
  afterEach(() => pendingSmsStore.reset());

  it("passes only the organization and typed parent to the caller-side predicate", async () => {
    expect(await checkManualSmsAccess(input({ contactType: "client" }))).toBe(true);
    expect(client.rpc).toHaveBeenCalledWith("manual_sms_contact_access", { p_org: ORG, p_id: C1, p_type: "client" });
  });

  it.each([false, null, "true", [true], { allowed: true }])("rejects malformed or denied access %j", async (data) => {
    client.rpc.mockResolvedValue({ data, error: null });
    expect(await checkManualSmsAccess(input())).toBe(false);
  });

  it("denies unavailable checks even if data accompanies the error", async () => {
    client.rpc.mockResolvedValueOnce({ data: true, error: new Error("unavailable") }).mockRejectedValueOnce(new Error("failed"));
    expect(await checkManualSmsAccess(input())).toBe(false);
    expect(await checkManualSmsAccess(input())).toBe(false);
  });

  it("does not read credentials for another agency, View As or an unbound scope", async () => {
    expect(await checkManualSmsAccess(input({ organizationId: B }))).toBe(false);
    pendingSmsStore.bindAuthority({ realUserId: A, organizationId: ORG, impersonating: true });
    expect(await checkManualSmsAccess(input())).toBe(false);
    pendingSmsStore.reset();
    expect(await checkManualSmsAccess(input())).toBe(false);
    expect(client.auth.getSession).not.toHaveBeenCalled();
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("refuses another actor's session without calling the RPC", async () => {
    client.auth.getSession.mockResolvedValue({ data: { session: { access_token: "synthetic", user: { id: B } } } });
    expect(await checkManualSmsAccess(input())).toBe(false);
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("refuses an old approval across a sign-out and sign-in", async () => {
    const gate = deferred<unknown>();
    client.rpc.mockReturnValue(gate.promise);
    const approval = checkManualSmsAccess(input());
    await flush();
    pendingSmsStore.handleAuthEvent("SIGNED_OUT", null);
    pendingSmsStore.handleAuthEvent("SIGNED_IN", A);
    gate.resolve({ data: true, error: null });
    expect(await approval).toBe(false);
  });
});
