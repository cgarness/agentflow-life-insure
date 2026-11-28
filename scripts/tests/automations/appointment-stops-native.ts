// Run after appointment-stops-fixture.sql on the same disposable local AgentFlow database, with Deno network limited to
// loopback. Two stop checks of the reminder record, through the real worker: every lease goes through
// runAutomationClaim and dispatchChannel, and every provider request is a synthetic Twilio call counted in `calls`. A
// signed-in Admin of the agency books and moves appointments as the CRM does; replies come through the SMS reply
// observer (automation_observe_sms_reply, as the signed webhook's row records them) or, for a reply whose recording
// failed when it arrived, through the worker's reply repair; calls are written as the dialer writes them. The
// appointments booked here stand for Friday at 2 PM (T): a day and half a minute ahead, so the day before really
// arrives here. T2 is the next day, an hour earlier. Time passes further only where a step says so (the fixture's
// automation_stops_fixture_due).
//
// For each case the script prints the event order it tested, the expected number of hour-before texts for T (zero)
// and the number the synthetic provider was asked to send. Where that number is not zero, the case is a known gap: it
// is pinned at what happens now (PINNED below), so the harness stays green while the fix waits for approval, and a
// change in either direction fails here.
import assert from "node:assert/strict";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.98.0";
import { dispatchChannel } from "../../../supabase/functions/_shared/automations/channel.ts";
import { type AutomationClaim, runAutomationClaim } from "../../../supabase/functions/_shared/automations/runtime.ts";
import { allowConsent, calls, db, endpoint, id, interceptOnce, pendingInterceptors, testFetch } from "./channel-transport.ts";

allowConsent(true);
Deno.env.set("SUPABASE_URL", endpoint);
const settings = JSON.parse(
  await Deno.readTextFile((Deno.env.get("AUTOMATION_TEST_SETTINGS") ?? Deno.env.get("AUTOMATIONS_LOCAL_SETTINGS"))!),
);
const org = id(1);
const flow = id(70);
const agencyNumber = "+12025550141";
const phoneOf = (n: number) => "+1202555" + String(n).padStart(4, "0");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Strict equality that shows what was found, so a failed check reads without a rerun. */
function expect(actual: unknown, expected: unknown, label = "") {
  assert.deepStrictEqual(actual, expected,
    `${label}\n  found:    ${JSON.stringify(actual)}\n  expected: ${JSON.stringify(expected)}`);
}
const leads = [121, 122, 123, 124, 125, 126, 127];
expect(calls.filter((c) => leads.map(phoneOf).includes(c.get("To") ?? "")).length, 0,
  "no provider request for these leads before the checks");

// ---- What the fixture lets this script read and do ----
interface Run {
  id: string;
  status: string;
  reason: string | null;
  replaced_stop_reason: string | null;
  node: string;
  due_at: string;
  ended_at: string | null;
  stops_from: string | null;
  slot_start: string | null;
  steps: Record<string, string>;
  messages: Record<string, { state: string; authorized_at: string }>;
  record: { node: string; starts_at: string; attempt: number }[];
}
interface Lead {
  runs: Run[];
  latest_reply_at: string | null;
  unprocessed_changes: number;
}
async function leadOf(n: number): Promise<Lead> {
  for (let attempt = 0;; attempt++) {
    const { data, error } = await db.rpc("automation_stops_fixture_runs", { p_contact: id(n) });
    if (!error) return data as Lead;
    // PostgREST finds the fixture's functions once its schema cache has reloaded.
    if (attempt < 60 && (error.code === "PGRST202" || /schema cache/i.test(error.message))) {
      await sleep(250);
      continue;
    }
    throw new Error("The fixture's runs could not be read: " + error.message);
  }
}
const runsOf = async (n: number) => (await leadOf(n)).runs;
/** Time passes for these runs: each next step is due now (see automation_stops_fixture_due). */
async function due(runs: string[]) {
  const { data, error } = await db.rpc("automation_stops_fixture_due", { p_runs: runs });
  assert.ifError(error);
  expect([...(data as string[])].sort(), [...runs].sort(), "time passes for exactly these runs");
}
const order = ["w24", "t24", "w1", "t1"];
/** A run as the suites show one: how it ended (and the stop rule's end it keeps), and its steps in graph order. */
const show = (r: Run) =>
  `${r.status}:${r.reason ?? "-"}${r.replaced_stop_reason ? ` (kept: ${r.replaced_stop_reason})` : ""} [` +
  `${order.filter((k) => k in r.steps).map((k) => `${k}=${r.steps[k]}`).join(", ")}]`;
const shown = async (n: number) => (await runsOf(n)).map(show).join(" | ");

// ---- The worker ----
const outcomes: { run: string; node: string; status: string; reason?: string }[] = [];
const channelDependencies = {
  fetch: testFetch,
  env: (name: string) => name === "SUPABASE_URL" ? endpoint : "synthetic-fixture-only",
};
/** One lease, as the worker runs it: the real runtime and channel code, with the outcome noted for the checks. */
async function work(claim: AutomationClaim) {
  await runAutomationClaim(db, claim, async (db, claim, node, contact) => {
    const outcome = await dispatchChannel(db, claim, node, contact, channelDependencies);
    outcomes.push({ run: claim.run_id, node: claim.node_id, ...outcome });
    return outcome;
  });
}
const outcomeOf = (run: string, node: string) => outcomes.filter((o) => o.run === run && o.node === node);
async function claimWork(limit: number): Promise<AutomationClaim[]> {
  const { data, error } = await db.rpc("automation_claim_work", { p_limit: limit });
  assert.ifError(error);
  return data as AutomationClaim[];
}
async function events() {
  for (let pass = 0; pass < 3; pass++) {
    const { error } = await db.rpc("automation_process_events", { p_limit: 25 });
    assert.ifError(error);
  }
}
async function repair() {
  const { error } = await db.rpc("automation_repair_messages", { p_limit: 25 });
  assert.ifError(error);
}
/** The worker's pass: events, then every lease of this automation that is due, one at a time, then events again, then
 * the repair of messages and replies. Work of any other automation is left alone; the fixture paused the others. */
async function drain() {
  await events();
  for (let page = 0; page < 50; page++) {
    const claims = await claimWork(10);
    if (claims.length === 0) break;
    for (const claim of claims) if (claim.workflow_id === flow) await work(claim);
  }
  await events();
  await repair();
}
/** Another worker, leasing only: time passes for one run and that worker takes its next lease and works it, with no
 * event pass in between. */
async function leaseOnly(run: string) {
  await due([run]);
  const claims = await claimWork(10);
  expect(claims.map((c) => c.run_id), [run], "only this run is due");
  await work(claims[0]);
}
/** That worker takes the run along its reminders until it holds the lease of its hour-before text. */
async function leaseToHourBefore(run: string) {
  for (let turn = 0; turn < 6; turn++) {
    const r = (await Promise.all(leads.map(runsOf))).flat().find((x) => x.id === run)!;
    if (r.node === "t1" && r.status === "queued") break;
    assert.ok(["queued", "waiting"].includes(r.status), `the run is still following the appointment: ${show(r)}`);
    await leaseOnly(run);
  }
  await due([run]);
  const claims = await claimWork(10);
  expect(claims.map((c) => [c.run_id, c.node_id]), [[run, "t1"]], "the run's hour-before text is leased");
  return claims[0];
}
const rpcAt = (fn: string, run: string) => (url: URL, body: string) =>
  url.pathname === `/rest/v1/rpc/${fn}` && JSON.parse(body).p_run === run;

// ---- The provider ----
const dateOf = (d: Date) =>
  new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(d);
const timeOf = (d: Date) =>
  new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZoneName: "short", timeZone: "UTC" }).format(d);
const dayBefore = (d: Date) => `Day before: see you ${dateOf(d)} at ${timeOf(d)}`;
const hourBefore = (d: Date) => `Hour before: see you ${dateOf(d)} at ${timeOf(d)}`;
/** The texts the synthetic provider was asked to send to a lead, in order. */
const sent = (n: number) => calls.filter((c) => c.get("To") === phoneOf(n)).map((c) => c.get("Body"));
const count = (n: number, body: string) => sent(n).filter((b) => b === body).length;

// ---- A signed-in Admin of the agency, as the CRM acts for a person ----
const email = "af-stops-admin@example.invalid";
const password = crypto.randomUUID() + "-Aa1";
const made = await fetch(endpoint + "/auth/v1/admin/users", {
  method: "POST",
  headers: { "Content-Type": "application/json", apikey: settings.SERVICE_ROLE_KEY, Authorization: "Bearer " + settings.SERVICE_ROLE_KEY },
  body: JSON.stringify({
    email,
    password,
    email_confirm: true,
    user_metadata: { first_name: "Stops", last_name: "Admin", organization_id: org, role: "Admin" },
  }),
});
assert.ok(made.ok, "the Admin's account was created: " + made.status + " " + (await made.clone().text()).slice(0, 200));
const adminId = (await made.json()).id as string;
const onboarded = await db.from("profiles").update({ onboarding_complete: true }).eq("id", adminId).eq("organization_id", org)
  .select("id,role");
assert.ifError(onboarded.error);
expect(onboarded.data, [{ id: adminId, role: "Admin" }], "the Admin belongs to the agency");
const login = await fetch(endpoint + "/auth/v1/token?grant_type=password", {
  method: "POST",
  headers: { "Content-Type": "application/json", apikey: settings.ANON_KEY },
  body: JSON.stringify({ email, password }),
});
assert.ok(login.ok, "the Admin signed in: " + login.status);
const person = createClient(endpoint, settings.ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { headers: { Authorization: "Bearer " + (await login.json()).access_token } },
});
/** The calendar's booking service, as the CRM books. */
async function book(n: number, start: Date) {
  const { data, error } = await person.rpc("create_appointment_once", {
    p_request_id: crypto.randomUUID(),
    p_appointment: {
      title: "Reminder stops " + n,
      contact_id: id(n),
      start_time: start.toISOString(),
      end_time: new Date(start.getTime() + 30 * 60_000).toISOString(),
      status: "Scheduled",
    },
  });
  assert.ifError(error);
  return (data as { id: string }).id;
}
/** A calendar save, as the CRM's updateAppointment makes it. */
async function move(appointment: string, start: Date) {
  const { data, error } = await person.from("appointments")
    .update({ start_time: start.toISOString(), end_time: new Date(start.getTime() + 30 * 60_000).toISOString() })
    .eq("id", appointment).eq("organization_id", org).select("id");
  assert.ifError(error);
  expect(data?.length, 1, "the save was applied");
}
/** A verified inbound reply from the lead, recorded as it arrives (the signed webhook's row, then the reply observer). */
async function reply(n: number) {
  const { error } = await db.rpc("automation_observe_sms_reply", {
    p_org: org,
    p_sid: "SM" + crypto.randomUUID().replaceAll("-", ""),
    p_from: phoneOf(n),
    p_to: agencyNumber,
    p_at: new Date().toISOString(),
  });
  assert.ifError(error);
}
/** A verified inbound reply from the lead that arrives now, but whose recording fails and waits for the worker's repair. */
async function lateReply(n: number) {
  const { data, error } = await db.rpc("automation_stops_fixture_late_reply", { p_contact: id(n) });
  assert.ifError(error);
  return data as string;
}
async function call(n: number, ended: boolean) {
  const { error } = await db.rpc("automation_stops_fixture_call", { p_contact: id(n), p_ended: ended });
  assert.ifError(error);
}
/** The worker's event pass, held open after it has run (see the fixture), and the moment it is known to be held. */
function heldPass(holdMs: number, watch: string) {
  const result = db.rpc("automation_stops_fixture_held_pass", { p_hold_ms: holdMs, p_watch: watch }).then(({ data, error }) => {
    assert.ifError(error);
    return { ...(data as { processed: number; kept: string | null; started_at: string; committing_at: string }),
      returned_at: new Date().toISOString() };
  });
  const held = (async () => {
    for (let poll = 0; poll < 60; poll++) {
      const { data, error } = await db.rpc("automation_stops_fixture_pass_held");
      assert.ifError(error);
      if (data === true) return new Date().toISOString();
      await sleep(50);
    }
    throw new Error("The held event pass never reached its hold.");
  })();
  return { result, held };
}

// ---- What each case found ----
interface Finding {
  check: string;
  order: string[];
  expected: number;
  observed: number;
  detail: string;
}
const findings: Finding[] = [];
/** Interceptors set at a final authorization that a send check's refusal kept the worker from reaching. */
let unreached = 0;
// What happens now, by case: the hour-before texts for T the synthetic provider was asked to send. Zero is the expected
// count in every case; a case pinned above zero is a known gap awaiting an approved fix.
const PINNED: Record<string, number> = { "1a": 0, "1b": 0, "1c": 1, "2a": 1, "2b": 1, "2c": 1, "2d": 0 };

// ---- The day before Friday at 2 PM (T) ----
const T = new Date(Math.ceil((Date.now() + 24 * 3600_000 + 30_000) / 1000) * 1000);
const T2 = new Date(T.getTime() + 23 * 3600_000);
const appointment: Record<number, string> = {};
for (const n of leads) appointment[n] = await book(n, T);
await drain();
for (const n of leads) {
  const runs = await runsOf(n);
  expect(runs.length, 1, `lead ${n}'s booking started one run: ${await shown(n)}`);
  assert.ok(runs[0].status === "waiting" && runs[0].node === "w24" &&
    new Date(runs[0].due_at).getTime() === T.getTime() - 24 * 3600_000,
    `lead ${n}'s run waits until a day before T: ${show(runs[0])} due ${runs[0].due_at}`);
}
const first = (n: number) => runsOf(n).then((runs) => runs[0].id);
await sleep(Math.max(0, T.getTime() - 24 * 3600_000 - Date.now()) + 1500);
await due(await Promise.all(leads.map(first)));
await drain();
for (const n of leads) {
  expect(sent(n), [dayBefore(T)], `lead ${n} got its day-before text for T`);
  expect(await shown(n), "waiting:- [w24=elapsed, t24=accepted:Verified provider receipt, w1=wait]",
    `lead ${n}'s run waits for the hour before T`);
}

// ---- Check 1: an earlier qualifying reply, then a later reply that becomes the latest on record ----
// 1a Lead 121: the first reply comes while the run follows T and is recorded as it arrives; the second comes after that
// run has ended, while the appointment is still at T; then the move to T2 and straight back.
const order1: Record<string, string[]> = {};
await reply(121);
const ended121 = await shown(121);
await reply(121);
await move(appointment[121], T2);
await drain();
await move(appointment[121], T);
await drain();
order1["1a"] = [
  "booked for T; the day-before text went out",
  `reply 1, recorded as it arrived (the run: ${ended121})`,
  "reply 2, still at T, after that run had ended: the latest reply on record",
  "moved to T2 (processed), then back to T (processed)",
];
// 1b Lead 122: the first reply comes while the run follows T and is recorded as it arrives; the appointment moves to T2;
// the second reply comes during the detour; the appointment moves back to T.
await reply(122);
const ended122 = await shown(122);
await move(appointment[122], T2);
await drain();
const away122 = await shown(122);
await reply(122);
await move(appointment[122], T);
await drain();
order1["1b"] = [
  "booked for T; the day-before text went out",
  `reply 1, recorded as it arrived (the run: ${ended122})`,
  `moved to T2 (processed: ${away122})`,
  "reply 2, during the detour: the latest reply on record",
  "moved back to T (processed)",
];
// 1c Lead 123: the first reply arrives while the run follows T, but its recording fails and waits for the worker's repair;
// the appointment moves to T2 and the worker processes the move, then its repair records that reply with the moment it
// arrived; the second reply comes during the detour; the appointment moves back to T.
const received123 = await lateReply(123);
const following123 = await shown(123);
await move(appointment[123], T2);
await drain();
const repaired123 = await leadOf(123);
expect(new Date(repaired123.latest_reply_at!).getTime(), new Date(received123).getTime(),
  "lead 123: the repair recorded the first reply with the moment it arrived");
assert.ok(new Date(repaired123.latest_reply_at!).getTime() < new Date(repaired123.runs[0].ended_at!).getTime() &&
  repaired123.runs[0].reason === "Appointment was rescheduled",
  `lead 123: the first reply arrived while the first run followed T, and the move replaced that run before the reply was ` +
    `recorded: ${repaired123.runs.map(show).join(" | ")}`);
await reply(123);
const latest123 = (await leadOf(123)).latest_reply_at!;
assert.ok(new Date(latest123).getTime() > new Date(received123).getTime(), "lead 123: the second reply is the latest on record");
await move(appointment[123], T);
await drain();
order1["1c"] = [
  `booked for T; the day-before text went out (the run: ${following123})`,
  `reply 1 at ${received123}, while that run followed T; its recording failed and waited for repair`,
  `moved to T2 (processed); the worker's repair then recorded reply 1 with that time (${repaired123.runs.map(show).join(" | ")})`,
  `reply 2 at ${latest123}, during the detour: the latest reply on record`,
  "moved back to T (processed)",
];
// The hour before T, for the three leads.
async function hourBeforeT(ns: number[]) {
  for (let turn = 0; turn < 4; turn++) {
    const waiting = (await Promise.all(ns.map(runsOf))).flat().filter((r) => r.status === "waiting" && r.node === "w1");
    if (!waiting.length) return;
    await due(waiting.map((r) => r.id));
    await drain();
  }
}
await hourBeforeT([121, 122, 123]);
for (const [check, n] of [["1a", 121], ["1b", 122], ["1c", 123]] as const) {
  expect(count(n, dayBefore(T)), 1, `lead ${n}: one day-before text for T in all`);
  expect(sent(n).filter((b) => b !== dayBefore(T) && b !== hourBefore(T)), [], `lead ${n}: no other text`);
  findings.push({
    check,
    order: [...order1[check], "the hour before T"],
    expected: 0,
    observed: count(n, hourBefore(T)),
    detail: await shown(n),
  });
}

// ---- Check 2: a stop the move back finds on an older run, while another worker is at the final send decision ----
// Leads 124 to 127: a call with the lead starts; during it the appointment moves to T2 and the worker processes the
// move (the first run's reminders were for T, and every reminder it passed is still ahead for T2, so the automation
// starts over there and records that run as rescheduled; the call has no length yet, so no stop rule sees it); the
// call ends after three minutes, a conversation during the first run; the appointment moves back to T.
const check2 = [124, 125, 126, 127];
for (const n of check2) await call(n, false);
for (const n of check2) await move(appointment[n], T2);
await drain();
for (const n of check2) await call(n, true);
const older: Record<number, string> = {};
const t2run: Record<number, string> = {};
for (const n of check2) {
  const runs = await runsOf(n);
  expect(runs.map(show), [
    "stopped:Appointment was rescheduled [w24=elapsed, t24=accepted:Verified provider receipt, w1=wait]",
    "waiting:- [w24=wait]",
  ], `lead ${n}: the first run was replaced at the move, keeping no stop, and a new run follows T2`);
  expect(new Date(runs[1].slot_start!).getTime(), T2.getTime(), `lead ${n}: the new run waits for T2`);
  [older[n], t2run[n]] = [runs[0].id, runs[1].id];
}
const setup2 = [
  "booked for T; the day-before text went out",
  "a call with the lead started",
  "during the call, moved to T2 (processed: the first run recorded as rescheduled, a new run follows T2)",
  "the call ended after three minutes (a reached contact during the first run)",
  "moved back to T",
];
/** The case's own evidence once it has run: the older run's kept stop, and when the hour-before text was authorized. */
async function settle(n: number) {
  const runs = await runsOf(n);
  return {
    kept: runs.find((r) => r.id === older[n])?.replaced_stop_reason ?? null,
    authorized: runs.find((r) => r.id === t2run[n])?.messages.t1?.authorized_at ?? null,
    shown: runs.map(show).join(" | "),
  };
}
// 2a Lead 124: the move back is not yet processed (no event pass has run since) when the other worker takes the T2 run
// along T's reminders and makes the hour-before text's send check and final authorization.
await move(appointment[124], T);
const lease124 = await leaseToHourBefore(t2run[124]);
const pendingAtDecision124 = (await leadOf(124)).unprocessed_changes;
assert.ok(pendingAtDecision124 > 0, "lead 124: the move back is not processed yet");
await work(lease124);
const pendingAfterDecision124 = (await leadOf(124)).unprocessed_changes;
if (count(124, hourBefore(T)) > 0) {
  assert.ok(pendingAfterDecision124 > 0, "lead 124: the text went out while the move back was still unprocessed");
}
await drain();
const after124 = await settle(124);
expect(after124.kept, "Contact was reached", "lead 124: the event pass then found the stop rule's end on the older run");
findings.push({
  check: "2a",
  order: [...setup2, `the T2 run's hour-before text: send check and final authorization, with ${pendingAfterDecision124} ` +
    `changes of the appointment still unprocessed`, "then the event pass processed the move back and kept the older run's " +
    `stop ("${after124.kept}")`],
  expected: 0,
  observed: count(124, hourBefore(T)),
  detail: `${after124.shown}; outcome ${JSON.stringify(outcomeOf(t2run[124], "t1"))}`,
});
// 2b Lead 125: the other worker has passed the send check; just before its final authorization an event pass processes
// the move back and is held open, having found the stop on the older run, until after the authorization was asked for.
// A text its send check already refuses never reaches the final authorization; then no pass is held and the move back is
// processed by the worker's next pass, and the case records that.
await drain();
await move(appointment[125], T);
const lease125 = await leaseToHourBefore(t2run[125]);
let pass125: ReturnType<typeof heldPass> | undefined;
let heldAt125 = "";
const pending125 = pendingInterceptors();
interceptOnce(rpcAt("automation_begin_message", t2run[125]), async () => {
  pass125 = heldPass(2000, older[125]);
  heldAt125 = await pass125.held;
});
await work(lease125);
const decided125 = new Date().toISOString();
const reached125 = pendingInterceptors() === pending125;
if (!reached125) unreached++;
const passed125 = pass125 ? await pass125.result : undefined;
await drain();
const after125 = await settle(125);
expect(passed125?.kept ?? after125.kept, "Contact was reached",
  "lead 125: the move back's pass found the stop rule's end on the older run");
if (count(125, hourBefore(T)) > 0) {
  // The interleaving this case is about: the send check ran before the pass, and the final authorization waited for
  // the pass's locks and recorded the handoff only after the pass, with the stop it found, had committed.
  assert.ok(reached125 && passed125 && after125.authorized &&
    new Date(after125.authorized).getTime() > new Date(passed125.committing_at).getTime(),
    `lead 125: the text was authorized after the held pass committed: ${after125.authorized} / ${passed125?.committing_at}`);
}
findings.push({
  check: "2b",
  order: [...setup2, "the T2 run's hour-before text: its send check",
    reached125
      ? `at its final authorization: an event pass processed the move back and was held open (held at ${heldAt125}, ` +
        `kept "${passed125!.kept}" inside it, committing at ${passed125!.committing_at}); the final authorization ` +
        `answered at ${decided125}, and the text was authorized at ${after125.authorized ?? "never"}`
      : `its send check refused it (${JSON.stringify(outcomeOf(t2run[125], "t1"))}), so it never reached the final ` +
        "authorization and no pass was held; the worker's next pass processed the move back"],
  expected: 0,
  observed: count(125, hourBefore(T)),
  detail: `${after125.shown}; outcome ${JSON.stringify(outcomeOf(t2run[125], "t1"))}`,
});
// 2c Lead 126: just before the other worker's send check, an event pass processes the move back and is held open, having
// found the stop on the older run; the send check, the request's reservation and the final authorization follow.
await move(appointment[126], T);
const lease126 = await leaseToHourBefore(t2run[126]);
let pass126!: ReturnType<typeof heldPass>;
let heldAt126 = "";
const pending126 = pendingInterceptors();
interceptOnce(rpcAt("automation_message_check", t2run[126]), async () => {
  pass126 = heldPass(2000, older[126]);
  heldAt126 = await pass126.held;
});
// The send check is sent as soon as the interceptor returns, at heldAt126.
await work(lease126);
const decided126 = new Date().toISOString();
expect(pendingInterceptors(), pending126, "lead 126: the send check was reached");
const passed126 = await pass126.result;
await drain();
const after126 = await settle(126);
expect(passed126.kept, "Contact was reached", "lead 126: the held pass had found the stop rule's end before it committed");
if (count(126, hourBefore(T)) > 0) {
  // The send check ran while the pass was still open, and the handoff was recorded only after it committed.
  assert.ok(new Date(heldAt126).getTime() < new Date(passed126.committing_at).getTime() && after126.authorized &&
    new Date(after126.authorized).getTime() > new Date(passed126.committing_at).getTime(),
    `lead 126: the send check ran inside the held pass and the text was authorized after it committed: ` +
      `${heldAt126} / ${passed126.committing_at} / ${after126.authorized}`);
}
findings.push({
  check: "2c",
  order: [...setup2, `at the T2 run's hour-before send check: an event pass processed the move back and was held open ` +
    `(held at ${heldAt126}, kept "${passed126.kept}" inside it, committing at ${passed126.committing_at})`,
    "the send check, the reservation and the final authorization followed",
    `the worker finished at ${decided126}; the text was authorized at ${after126.authorized ?? "never"}`],
  expected: 0,
  observed: count(126, hourBefore(T)),
  detail: `${after126.shown}; outcome ${JSON.stringify(outcomeOf(t2run[126], "t1"))}`,
});
// 2d Lead 127 (control): the event pass processes the move back and commits before the other worker's send check.
await move(appointment[127], T);
await events();
const kept127 = (await settle(127)).kept;
expect(kept127, "Contact was reached", "lead 127: the event pass found the stop rule's end on the older run");
const lease127 = await leaseToHourBefore(t2run[127]);
await work(lease127);
await drain();
const after127 = await settle(127);
findings.push({
  check: "2d",
  order: [...setup2, `the event pass processed the move back and committed (kept "${kept127}")`,
    "then the T2 run's hour-before text: send check and final authorization"],
  expected: 0,
  observed: count(127, hourBefore(T)),
  detail: `${after127.shown}; outcome ${JSON.stringify(outcomeOf(t2run[127], "t1"))}`,
});
for (const n of check2) {
  expect(count(n, dayBefore(T)), 1, `lead ${n}: one day-before text for T in all`);
  expect(sent(n).filter((b) => b !== dayBefore(T) && b !== hourBefore(T)), [], `lead ${n}: no other text`);
}

// ---- Report ----
for (const f of findings) {
  console.log(`CHECK ${f.check}: expected ${f.expected} hour-before texts for T, observed ${f.observed}` +
    (f.observed === f.expected ? "" : " (KNOWN GAP, pinned until an approved fix)"));
  f.order.forEach((step, i) => console.log(`  ${i + 1}. ${step}`));
  console.log(`  runs: ${f.detail}`);
}
expect(Object.fromEntries(findings.map((f) => [f.check, f.observed])), PINNED,
  "the observed hour-before texts for T, case by case, are what is pinned");
expect(pendingInterceptors(), unreached, "every interceptor was reached, or its final authorization never was");
console.log("Verified the two stop checks with the real worker: " +
  findings.map((f) => `${f.check} expected ${f.expected}, observed ${f.observed}`).join("; ") + ".");
