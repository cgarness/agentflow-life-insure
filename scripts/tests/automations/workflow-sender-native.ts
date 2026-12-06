// Real published graphs, isolated PostgREST + worker, and a loopback-only simulated provider.
import assert from "node:assert/strict";
import { sql } from "../../../e2e/automations-local/fixture.mjs";
import { dispatchChannel } from "../../../supabase/functions/_shared/automations/channel.ts";
import { type AutomationClaim, runAutomationClaim } from "../../../supabase/functions/_shared/automations/runtime.ts";
import { digest } from "../../../supabase/functions/_shared/sms/wire.ts";
import { calls, db, endpoint, id, interceptOnce, pendingInterceptors, testFetch } from "./channel-transport.ts";

const org = id(90), orgDefault = "+12025550181", local = "+14155550181";
const localWorkflow = 1200, fixedWorkflow = 1201, automaticWorkflow = 1202;
const lease = await db.rpc("automation_claim_work_for_org", { p_organization_id: org, p_limit: 25 });
assert.ifError(lease.error);
const runs: AutomationClaim[] = lease.data;
assert.equal(runs.length, 20);
const leadPhone = (n: number) => sql(`SELECT phone FROM public.leads WHERE organization_id='${org}' AND id='${id(1300+n)}'`);
function claim(n: number, w: number) {
  const matches = runs.filter(r => r.contact_id === id(1300+n) && r.workflow_id === id(w));
  assert.equal(matches.length, 1, `expected one run for contact ${n}, workflow ${w}`);
  return matches[0];
}
function savedSender(n: number) {
  return sql(`SELECT sms_number FROM private.contact_number_affinities WHERE organization_id='${org}' AND phone_e164='${leadPhone(n)}'`);
}
async function attempt(run: AutomationClaim) {
  let outcome: {status: string; reason?: string} | undefined;
  await runAutomationClaim(db, run, async (client, leased, node, contact) => {
    outcome = await dispatchChannel(client, leased, node, contact, {
      env: k => k === "SUPABASE_URL" ? endpoint : undefined, fetch: testFetch,
    });
    return outcome;
  });
  assert.ok(outcome, "worker did not evaluate the published SMS step");
  return outcome;
}
async function sent(n: number, w: number, expectedFrom: string) {
  const run = claim(n,w), before = calls.length;
  const result = await attempt(run);
  assert.equal(result.status, "accepted", `contact ${n}, workflow ${w}: ${result.reason}`);
  assert.equal(calls.length, before+1, "expected exactly one simulated handoff");
  const request = calls[before];
  assert.equal(request.get("From"), expectedFrom);
  assert.equal(request.get("To"), leadPhone(n));
  assert.equal(request.get("Body"), "From-number test.");
  assert.equal(sql(`SELECT from_number FROM public.sms_dispatches WHERE organization_id='${org}'
    AND request_key='automation:${run.run_id}:${run.node_id}' AND state='accepted'`), expectedFrom);
}
async function held(n: number, w: number, reason: RegExp) {
  const before = calls.length;
  const result = await attempt(claim(n,w));
  assert.match(result.status, /^(held|skipped)$/, `contact ${n}: ${result.reason}`);
  assert.match(result.reason ?? "", reason, `contact ${n}`);
  assert.equal(calls.length, before);
}
function registered(numberId: number, enabled: boolean) {
  sql(`UPDATE public.a2p_numbers SET pool_member=${enabled} WHERE organization_id='${org}' AND phone_number_id='${id(numberId)}'`);
}
function atHandoff(n: number, w: number, change: () => void) {
  const run = claim(n,w);
  interceptOnce((url,body) => url.pathname.endsWith("/rpc/automation_begin_message") && JSON.parse(body).p_run === run.run_id,
    async () => {
      assert.equal(sql(`SELECT state FROM public.sms_dispatches WHERE organization_id='${org}'
        AND request_key='automation:${run.run_id}:${run.node_id}'`), "prepared");
      change();
    });
}

await sent(1,localWorkflow,local);                      // Exact area code.
assert.equal(savedSender(1),local);
await sent(1,automaticWorkflow,local);                  // Follow-up stays on the first accepted number.
await sent(2,localWorkflow,local);                      // 650 and 415 are distinct California area codes.
await sent(3,localWorkflow,orgDefault);                 // Neither Nevada nor the area code matches.
await sent(4,localWorkflow,orgDefault);                 // The contact's existing texting line wins.
await sent(5,localWorkflow,orgDefault);                 // SMS-ready saved calling line also wins.
await sent(6,fixedWorkflow,local);                      // Intentional one-step override on an existing conversation.
assert.equal(savedSender(6),orgDefault);
await sent(7,fixedWorkflow,local);                      // A fixed line cannot silently found a permanent assignment.
assert.equal(savedSender(7),"");
await sent(7,automaticWorkflow,orgDefault);
assert.equal(savedSender(7),orgDefault);

registered(1110,false);
await held(8,fixedWorkflow,/sender|number|registered/i);
await held(16,localWorkflow,/sender|number|registered/i); // Unready saved SMS cannot be silently replaced.
assert.equal(savedSender(16),local);
registered(1110,true);
atHandoff(9,fixedWorkflow,() => registered(1110,false));
await held(9,fixedWorkflow,/sender|number|registered/i);
assert.equal(pendingInterceptors(),0);
registered(1110,true);
atHandoff(10,localWorkflow,() => sql(`SELECT public.sms_record_suppression('${org}','${leadPhone(10)}','stop','workflow-from-late-stop')`));
await held(10,localWorkflow,/opted out|stop/i);
assert.equal(pendingInterceptors(),0);

const raced = calls.length;
const race = await Promise.allSettled([attempt(claim(11,localWorkflow)),attempt(claim(11,localWorkflow))]);
assert.ok(race.some(r => r.status === "fulfilled" && r.value.status === "accepted"));
assert.equal(calls.length,raced+1);
assert.equal(calls.at(-1)?.get("From"),local);
assert.equal(savedSender(11),local);
await sent(12,1203,orgDefault);                         // A different sender was published after this run queued.
await held(13,localWorkflow,/number|review|sender|reconcil/i);
await sent(14,1204,orgDefault);                         // Existing version 3 behavior still uses Automatic.

registered(92,false);
await sent(15,localWorkflow,local);                     // No match or ready default, one eligible agency fallback.
registered(92,true);

// Simulate a worker stopping immediately after reserving a number. A second worker resumes
// the same intent after the agency changes its default. The reservation stays authoritative.
const pending = claim(17,localWorkflow), destination = leadPhone(17);
const args = { p_org: org,p_run: pending.run_id,p_token: pending.lease_token,p_node: pending.node_id,p_recipient: destination };
const hash = (from: string) => digest(JSON.stringify([destination,from,"From-number test.","marketing",null,pending.contact_id,"lead",null]));
const forged = await db.rpc("automation_prepare_sms_dispatch", {
  ...args,p_purpose:"marketing",p_from:"+12025550141",p_body:"From-number test.",p_hash:await hash("+12025550141"),
  p_evidence:[],p_basis:"agency_attested",p_bound:true,
});
assert.ok(forged.error || forged.data?.issue, "refuse another tenant's number supplied at reservation");
assert.equal(sql(`SELECT count(*) FROM public.sms_dispatches WHERE organization_id='${org}'
  AND request_key='automation:${pending.run_id}:${pending.node_id}'`),"0");
const reserved = await db.rpc("automation_prepare_sms_dispatch", {
  ...args,p_purpose:"marketing",p_from:orgDefault,p_body:"From-number test.",p_hash:await hash(orgDefault),
  p_evidence:[],p_basis:"agency_attested",p_bound:true,
});
assert.ifError(reserved.error);
assert.equal(reserved.data?.state,"prepared",JSON.stringify(reserved.data));
assert.equal(reserved.data?.from_number,orgDefault);
sql(`BEGIN; UPDATE public.phone_numbers SET is_default=false WHERE organization_id='${org}' AND id='${id(92)}';
  UPDATE public.phone_numbers SET is_default=true WHERE organization_id='${org}' AND id='${id(1110)}'; COMMIT`);
await sent(17,localWorkflow,orgDefault);
assert.equal(savedSender(17),orgDefault);

atHandoff(18,localWorkflow,() => sql(`INSERT INTO public.dnc_list(organization_id,phone_number,reason,added_by)
 VALUES ('${org}','${leadPhone(18)}','Synthetic sender refusal','${id(91)}')`));
await held(18,localWorkflow,/do.not.call|dnc/i);
assert.equal(pendingInterceptors(),0);
const stagedOrg = id(1500), stagedLocal = "+14155550189", stagedDefault = "+12025550189";
const staged = await db.rpc("automation_claim_work_for_org", {p_organization_id:stagedOrg, p_limit:20});
assert.ifError(staged.error);
const stagedRuns: AutomationClaim[] = staged.data;
assert.equal(stagedRuns.length,16);
async function stagedSend(n: number, workflow: number, expectedFrom?: string) {
  const run = stagedRuns.find(r => r.contact_id === id(1300+n) && r.workflow_id === id(workflow));
  assert.ok(run);
  const before = calls.length, result = await attempt(run);
  if (expectedFrom) {
    assert.equal(result.status,"accepted",`contact ${n}, workflow ${workflow}: ${result.reason}`);
    assert.equal(calls.length,before+1);
    assert.equal(calls.at(-1)?.get("From"),expectedFrom);
    assert.equal(calls.at(-1)?.get("To"),"+1415555"+String(n).padStart(4,"0"));
  } else {
    assert.equal(result.status,"held",result.reason);
    assert.match(result.reason ?? "",/assignments.*paused|number|sender/i);
    assert.equal(calls.length,before);
  }
}
for (const [n,mode] of [[31,"off"],[33,"shadow"]] as const) {
  sql(`SELECT public.set_contact_number_modes('${stagedOrg}','off','${mode}')`);
  assert.equal(sql(`SELECT private.affinity_mode('${stagedOrg}','sms')`),mode);
  await stagedSend(n,1520,stagedLocal);
  await stagedSend(n,1522,stagedLocal);       // Existing accepted Local Presence origin persists across steps.
  await stagedSend(n+1,1521,stagedLocal);
  await stagedSend(n+1,1522,stagedDefault);   // Specific applies to one step, including in observation-only modes.
  const automaticFirst = mode === "off" ? 37 : 38;
  await stagedSend(automaticFirst,1522,stagedDefault);
  await stagedSend(automaticFirst,1520,stagedDefault); // A prior automatic sender wins over a new area-code match.
  if (mode === "off") {
    await stagedSend(39,1523,stagedDefault); // A v3 receipt predates the sender_mode field.
    await stagedSend(39,1520,stagedDefault);
  }
  assert.equal(sql(`SELECT count(*) FROM private.contact_number_affinities WHERE organization_id='${stagedOrg}'
    AND sms_number_id IS NOT NULL AND phone_e164 IN ('+1415555${String(n).padStart(4,"0")}','+1415555${String(n+1).padStart(4,"0")}')`),"0");
}
sql(`SELECT public.set_contact_number_modes('${stagedOrg}','off','guard_only')`);
await stagedSend(35,1520);                    // Guard-only holds new assignments but reuses established numbers.
await stagedSend(36,1520,stagedDefault);
console.log(`Passed ${runs.length+stagedRuns.length} published sender-selection runs and ${calls.length} simulated provider handoffs across all four sticky-number rollout modes, including a prepared replay and concurrent retry.`);
