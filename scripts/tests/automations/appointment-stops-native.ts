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
// Each stopped case must give the provider zero hour-before texts for T. An eligible control goes through the
// same move-back delay, then gives the provider exactly one due text. Each case reports its actual event order.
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
const leads = [121, 122, 123, 124, 125, 126, 127, 128];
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
    return { ...(data as { processed: number; kept: string | null; started_at: string; blocked_handoff_at: string | null; committing_at: string }),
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
const moved = [...check2, 128]; // The same moves without a reply or a call for the positive control.
for (const n of moved) await move(appointment[n], T2);
await drain();
for (const n of check2) await call(n, true);
const older: Record<number, string> = {};
const t2run: Record<number, string> = {};
for (const n of moved) {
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
const stoppedStep = "skipped:Stopped by a stop rule for this appointment time";
const handoffRefusal = "Run no longer permits a provider handoff.";

/** Process the move, then explicitly retry any held hour-before step, rather than inspecting only its first attempt. */
async function finishAfterMove(n: number) {
  await events();
  expect((await leadOf(n)).unprocessed_changes, 0, `lead ${n}: the appointment changes committed`);
  const run = (await runsOf(n)).find((r) => r.id === t2run[n])!;
  if (run.status === "held" && run.node === "t1") await leaseOnly(run.id);
  await drain();
  return await settle(n);
}
async function finalAttempt(n: number, claim: AutomationClaim) {
  let reached = false;
  interceptOnce(rpcAt("automation_begin_message", t2run[n]), async () => { reached = true; });
  await work(claim);
  assert.ok(reached, `lead ${n}: the worker actually asked for the final provider handoff`);
}

// 2a and the eligible control. With the move still unprocessed, the handoff has to wait in either case.
for (const n of [124, 128]) {
  await move(appointment[n], T);
  const claim = await leaseToHourBefore(t2run[n]);
  assert.ok((await leadOf(n)).unprocessed_changes > 0, `lead ${n}: the move back is pending before the final decision`);
  await finalAttempt(n, claim);
  const waiting = await leadOf(n);
  const held = waiting.runs.find((r) => r.id === t2run[n])!;
  assert.ok(waiting.unprocessed_changes > 0, `lead ${n}: the move back is still pending after the final decision`);
  expect([held.status, held.node, held.reason], ["held", "t1", handoffRefusal], `lead ${n}: a retriable hold at the hour-before step`);
  expect(sent(n), [dayBefore(T)], `lead ${n}: no provider call for the held text`);
  assert.ok(!held.messages.t1 && !held.record.some((g) => g.node === "t1"), `lead ${n}: the hold did not spend the reminder`);
  const after = await finishAfterMove(n);
  const wasStopped = n === 124;
  expect(after.kept, wasStopped ? "Contact was reached" : null, `lead ${n}: the move-back pass retained only an actual stop`);
  const finished = (await runsOf(n)).find((r) => r.id === t2run[n])!;
  expect(finished.steps.t1, wasStopped ? stoppedStep : "accepted:Verified provider receipt",
    `lead ${n}: the same held reminder was rechecked after the move`);
  // Run another full worker pass after the retry, then count provider calls and ledger entries across all runs.
  await drain();
  expect(sent(n), wasStopped ? [dayBefore(T)] : [dayBefore(T), hourBefore(T)], `lead ${n}: only the due texts were dispatched`);
  const hourRecords = (await runsOf(n)).flatMap((r) => r.record).filter((g) => g.node === "t1");
  expect(hourRecords.map((g) => [new Date(g.starts_at).getTime(), g.attempt]), wasStopped ? [] : [[T.getTime(), 1]],
    `lead ${n}: no duplicate, retry or phantom handoff for T`);
  findings.push({ check: wasStopped ? "2a" : "eligible control", expected: wasStopped ? 0 : 1, observed: count(n, hourBefore(T)),
    order: [...(wasStopped ? setup2 : ["booked for T; the day-before text went out", "moved to T2 (processed), then back to T without a stop"]),
      "reached final authorization while the move was pending; the text was held",
      "processed the move, re-leased the held step, and ran another worker pass"],
    detail: after.shown });
}

// 2b/2c. In 2b start the event pass after the precheck, at final authorization. In 2c start it before the precheck.
// The held event transaction returns a PostgreSQL lock witness for the actual provider-handoff request in 2b.
for (const n of [125, 126]) {
  await move(appointment[n], T);
  const claim = await leaseToHourBefore(t2run[n]);
  const atHandoff = n === 125;
  const hook = atHandoff ? "automation_begin_message" : "automation_message_check";
  let pass: ReturnType<typeof heldPass> | undefined;
  let precheckFinishedWhileOpen = false;
  interceptOnce(rpcAt(hook, t2run[n]), async () => {
    pass = heldPass(2500, older[n]);
    await pass.held;
    const outside = await leadOf(n);
    assert.ok(outside.unprocessed_changes > 0 && !outside.runs.find((r) => r.id === older[n])!.replaced_stop_reason,
      `lead ${n}: event processing really is still uncommitted when the worker makes its ${hook} request`);
  });
  if (!atHandoff) {
    // The runtime only asks for this reservation cleanup after an eligible precheck. Observe its completion with
    // the event transaction still open; a timestamp captured before calling the precheck would not prove that.
    interceptOnce(rpcAt("automation_release_refused_dispatch", t2run[n]), async () => {
      const { data, error } = await db.rpc("automation_stops_fixture_pass_held");
      assert.ifError(error);
      precheckFinishedWhileOpen = data === true;
    });
  }
  await work(claim);
  assert.ok(pass, `lead ${n}: the worker reached ${hook}`);
  const processed = await pass.result;
  expect(processed.kept, "Contact was reached", `lead ${n}: the event worker found the older run's stop before it committed`);
  if (atHandoff) {
    assert.ok(processed.blocked_handoff_at, "2b: PostgreSQL saw automation_begin_message waiting on the uncommitted event pass");
  } else {
    assert.ok(precheckFinishedWhileOpen, "2c: the worker completed its send check while the event pass still held the transaction");
  }
  const after = await finishAfterMove(n);
  expect(after.authorized, null, `lead ${n}: no hour-before provider authorization`);
  expect((await runsOf(n)).find((r) => r.id === t2run[n])!.steps.t1, stoppedStep,
    `lead ${n}: the worker eventually skipped the reminder for the recorded stop`);
  findings.push({ check: atHandoff ? "2b" : "2c", expected: 0, observed: count(n, hourBefore(T)),
    order: [...setup2, atHandoff ? "send check passed, then the move-back event pass was held open" :
      "the move-back pass was held open; the worker completed the send check before it committed",
      ...(processed.blocked_handoff_at ? [`the handoff request was blocked on that transaction at ${processed.blocked_handoff_at}`] : []),
      `the event pass committed its stop at ${processed.committing_at}; the reminder was skipped`],
    detail: after.shown });
}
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
    "then the T2 run's hour-before send check saw the committed stop"],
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
  console.log(`CHECK ${f.check}: expected ${f.expected} hour-before texts for T, observed ${f.observed}`);
  f.order.forEach((step, i) => console.log(`  ${i + 1}. ${step}`));
  console.log(`  runs: ${f.detail}`);
  expect(f.observed, f.expected, `hour-before provider handoffs for ${f.check}`);
}
expect(pendingInterceptors(), 0, "every planned interleaving was reached");
console.log("Verified the two stop checks with the real worker: " +
  findings.map((f) => `${f.check} expected ${f.expected}, observed ${f.observed}`).join("; ") + ".");
