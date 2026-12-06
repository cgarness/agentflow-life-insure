// Run after channel-fixture.sql on a disposable local AgentFlow database, with Deno network limited to loopback.
import assert from "node:assert/strict";
import { dispatchChannel } from "../../../supabase/functions/_shared/automations/channel.ts";
import {
  type AutomationClaim,
  runAutomationClaim,
} from "../../../supabase/functions/_shared/automations/runtime.ts";
import {
  allowConsent,
  calls,
  db,
  endpoint,
  id,
  interceptOnce,
  pendingInterceptors,
  testFetch,
  websiteReads,
} from "./channel-transport.ts";
if (Deno.args[0] === "sms-eligibility") {
  await verifyEligibility();
  Deno.exit(0);
}

allowConsent(false);
const send = (n: number) =>
  dispatchChannel(
    db,
    {
      organization_id: id(1),
      workflow_id: id(4),
      version_id: id(5),
      run_id: id(20 + n),
      node_id: "message",
      contact_id: id(10 + n),
      contact_type: "lead",
      lease_token: id(30 + n),
      stop_on_reply: true,
    },
    { type: "send_sms", config: { body: "Fixture {{first_name}}", purpose: "informational" } },
    { first_name: "Alex", phone: "+1202555014" + (n + 1) },
    { env: (name) => name === "SUPABASE_URL" ? endpoint : undefined, fetch: testFetch },
  );
const held = await send(2);
assert.equal(held.status, "held");
assert.match(held.reason ?? "", /not granted informational SMS permission/i);
assert.equal(calls.length, 0);
allowConsent(true);
const accepted = await send(1);
assert.equal(accepted.status, "accepted", accepted.reason);
assert.equal(calls.length, 1);
assert.equal(calls[0].get("From"), "+12025550141");
assert.equal(calls[0].get("To"), "+12025550142");
assert.equal(calls[0].get("Body"), "Fixture Alex");
assert.ok(
  calls[0].get("StatusCallback")?.startsWith(
    endpoint + "/functions/v1/automation-provider-receipt?sms=",
  ),
);
const replay = await send(1);
assert.equal(replay.status, "accepted", replay.reason);
assert.equal(calls.length, 1);
const { error: repairError } = await db.rpc("automation_repair_messages", { p_limit: 10 });
assert.ifError(repairError);
const history = await db.from("messages").select(
  "body,status,automation_message_id,created_by,provider_message_id",
)
  .eq("organization_id", id(1)).eq("contact_id", id(11)).maybeSingle();
assert.ifError(history.error);
assert.ok(history.data?.automation_message_id);
assert.equal(history.data?.created_by, null);
assert.equal(history.data?.body, "Fixture Alex");
assert.match(history.data?.provider_message_id ?? "", /^SM[0-9a-f]{32}$/);
console.log(
  "Verified native Automation SMS consent hold, sticky eligibility, one synthetic provider request, replay and attributed history.",
);

/** The four inquiry runs share a lead and differ only in how their owner prepared the draft. */
async function verifyEligibility() {
  // The helper verifies the disposable container label, internal network and synthetic token claims before SQL.
  const { sql } = await import("../../../e2e/automations-local/fixture.mjs");
  const org = id(1), other = id(90);
  const campaign = "QE" + "a".repeat(32);
  const phone = (n: number) => "+120255501" + (50 + n);
  const route = (purpose: "informational" | "marketing") => {
    const basis = purpose === "informational"
      ? "agency_attested"
      : "agency_written";
    sql(
      `INSERT INTO private.automation_sms_route_policies(organization_id,sender_id,campaign_sid,purpose,basis,
      verification_reference,valid_until,refusals_current_until,informational_only) VALUES ('${org}','${
        id(3)
      }','${campaign}',
      '${purpose}','${basis}','Synthetic campaign verification',now()+interval '1 day',now()+interval '1 hour',${purpose === "informational"})`,
    );
  };
  const record = (
    n: number,
    decision: "written_permission" | "refused",
    tenant = org,
  ) =>
    sql(
      `INSERT INTO private.automation_sms_permission_records(organization_id,phone_e164,purpose,decision,campaign_sid,
      reference,valid_until) VALUES ('${tenant}','${phone(n)}','${
        decision === "refused" ? "informational" : "marketing"
      }',
      '${decision}','${campaign}','Synthetic evidence reference',now()+interval '1 day')`,
    );
  const stop = (n: number) =>
    sql(
      `select public.sms_record_suppression('${org}','${
        phone(n)
      }','stop','fixture-${n}')`,
    );
  const dnc = (n: number) =>
    sql(
      `INSERT INTO public.dnc_list(organization_id,phone_number,reason,added_by)
    VALUES('${org}','${phone(n)}','Synthetic agency refusal','${id(2)}')`,
    );
  const { data, error } = await db.rpc("automation_claim_work_for_org", {
    p_organization_id: org,
    p_limit: 25,
  });
  assert.ifError(error);
  const claims: AutomationClaim[] = data.filter((c: AutomationClaim) =>
    c.contact_id && c.contact_id >= id(300)
  );
  assert.equal(
    claims.length,
    20,
    "four independent inquiry enrollments and sixteen controls",
  );
  const step = (n: number) => {
    const found = claims.filter((c) => c.contact_id === id(300 + n));
    assert.equal(found.length, 1, "one control run for case " + n);
    return found[0];
  };
  const leased = step(1);
  const foreign = await db.rpc("automation_sms_authorization", {
    p_org: other, p_run: leased.run_id, p_token: leased.lease_token,
    p_node: leased.node_id, p_recipient: phone(1), p_from: "+12025550141", p_purpose: "informational",
  });
  assert.ifError(foreign.error);
  assert.match(foreign.data?.issue ?? "", /leased/i);
  assert.equal(foreign.data?.basis, undefined);
  async function attempt(claim: AutomationClaim) {
    let result: { status: string; reason?: string } | undefined;
    await runAutomationClaim(
      db,
      claim,
      async (client, leased, node, contact) => {
        result = await dispatchChannel(client, leased, node, contact, {
          env: (k) => k === "SUPABASE_URL" ? endpoint : undefined,
          fetch: testFetch,
        });
        return result;
      },
    );
    assert.ok(result);
    return result;
  }
  async function denied(n: number, reason: RegExp) {
    const count = calls.length;
    const result = await attempt(step(n));
    assert.match(
      result.status,
      /^(held|skipped)$/,
      "case " + n + ": " + result.reason,
    );
    assert.match(result.reason ?? "", reason, "case " + n + ": " + result.reason);
    assert.equal(
      calls.length,
      count,
      "provider handoffs for blocked case " + n,
    );
  }
  async function sent(claim: AutomationClaim, expected: string) {
    const before = calls.length;
    const result = await attempt(claim);
    assert.equal(result.status, "accepted", result.reason);
    assert.equal(calls.length, before + 1);
    assert.equal(calls[before].get("Body"), expected);
  }
  assert.equal(sql(`SELECT source FROM private.automation_sms_campaign_sources WHERE organization_id='${org}'
    AND campaign_sid='${campaign}'`), "website");
  assert.equal(sql(`SELECT source FROM private.automation_sms_campaign_sources WHERE organization_id='${other}'
    AND campaign_sid='QE'||repeat('b',32)`), "configured_only");
  // PostgREST reloads its schema asynchronously after the migration commits.
  for (let retry = 0; ; retry++) {
    const { error } = await db.rpc("automation_legacy_sms_website_route", {p_org: org, p_from: "+12025550141"});
    if (!error) break;
    if (error.code !== "PGRST202" || retry >= 30) assert.ifError(error);
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  const legacyWebsite = async (tenant: string, from: string, recipient: string | null = null) => {
    const result = await db.rpc("automation_legacy_sms_website_route", {p_org: tenant, p_from: from, p_recipient: recipient});
    assert.ifError(result.error);
    return result.data;
  };
  assert.equal(await legacyWebsite(org, "+12025550141"), true);
  assert.equal(await legacyWebsite(other, "+12025550141"), false);
  assert.equal(await legacyWebsite(other, "+12025550181"), false);
  // A number added to the same campaign must inherit its existing website restriction.
  const newPhoneSid = "PN" + "0".repeat(30) + "c1";
  const newFrom = "+12025550191";
  sql(`BEGIN;
    INSERT INTO public.phone_numbers(id,organization_id,phone_number,status,assignment_type,is_default,twilio_sid,daily_call_limit)
      VALUES('${id(94)}','${org}','${newFrom}','active','agency',false,'${newPhoneSid}',500);
    INSERT INTO public.a2p_numbers(organization_id,phone_number_id,phone_sid,messaging_service_sid,status,pool_member,checked_at)
      VALUES('${org}','${id(94)}','${newPhoneSid}','MG'||repeat('0',30)||'a1','registered',true,now());
    UPDATE public.sms_agency_policies SET selected_phone_ids=array_append(selected_phone_ids,'${id(94)}'::uuid) WHERE organization_id='${org}';
    INSERT INTO private.contact_number_affinities(organization_id,phone_e164,sms_number_id,sms_number,sms_state)
      VALUES('${org}','${phone(17)}','${id(94)}','${newFrom}','established');
    COMMIT;`);
  assert.equal(await legacyWebsite(org, newFrom), true);
  // The migration retained the existing website contract. Local confirmation can rule out a send before any external request.
  const initialReads = websiteReads;
  allowConsent(true);
  await denied(1, /confirm|enroll/i);
  assert.equal(websiteReads, initialReads);
  sql(`INSERT INTO public.sms_enrollments(organization_id,phone_e164,marketing_confirmed)
    VALUES ('${org}','${phone(2)}',true), ('${org}','${phone(3)}',true)`);
  allowConsent(false);
  await denied(2, /permission|website|consent/i);
  assert.equal(websiteReads, initialReads + 1);
  allowConsent(true);
  await sent(step(3), "Following up on your inquiry.");
  assert.equal(websiteReads, initialReads + 3);

  allowConsent(false);
  route("informational");
  assert.equal(await legacyWebsite(org, "+12025550141"), false);
  assert.equal(await legacyWebsite(org, "+12025550141", phone(17)), true, "preflight checks the recipient's assigned number");
  // A real refusal on this phone in another tenant must not leak into these authorized runs.
  record(0, "refused", other);
  const origins = claims.filter((c) => c.contact_id === id(300));
  for (const claim of origins) {
    assert.equal(claim.context?.sms_purpose, "campaign");
    await sent(claim, "Following up on your inquiry.");
    assert.equal(calls.at(-1)?.get("To"), phone(0));
  }
  assert.equal(
    sql(
      `select count(*) from public.sms_enrollments where organization_id='${org}' and phone_e164='${
        phone(0)
      }'`,
    ),
    "0",
  );
  // The finished lease may report stale work or replay the receipt. Neither path may call the provider again.
  const before = calls.length;
  const replay = origins[0];
  const node = replay.graph.nodes.find((node) => node.id === replay.node_id)!;
  const replayResult = await dispatchChannel(
    db,
    replay,
    { type: "send_sms", version: node.version, config: node.config },
    { phone: phone(0) },
    {
      env: (k) => k === "SUPABASE_URL" ? endpoint : undefined,
      fetch: testFetch,
    },
  );
  assert.match(replayResult.status, /^(held|accepted)$/);
  assert.equal(calls.length, before);

  stop(4);
  await denied(4, /opted out|stop/i);
  dnc(5);
  await denied(5, /do.not.call|DNC/i);
  const finalCheck = (url: URL) =>
    url.pathname.endsWith("/rpc/automation_begin_message");
  interceptOnce(finalCheck, async () => {
    stop(6);
  });
  await denied(6, /opted out|stop/i);
  interceptOnce(finalCheck, async () => {
    dnc(7);
  });
  await denied(7, /do.not.call|DNC/i);
  assert.equal(
    pendingInterceptors(),
    0,
    "both late restrictions occurred after reservation",
  );
  record(8, "refused");
  await denied(8, /declined|refus/i);
  sql(
    `update private.automation_sms_route_policies set refusals_current_until=now() where organization_id='${org}'`,
  );
  await denied(9, /refusal/i);
  sql(
    `update private.automation_sms_route_policies set refusals_current_until=now()+interval '1 day' where organization_id='${org}'`,
  );
  sql(
    `update private.automation_channel_policies set local_start=((now() at time zone 'UTC')+interval '2 hours')::time,
      local_end=((now() at time zone 'UTC')+interval '3 hours')::time where organization_id='${org}' and channel='sms'`,
  );
  await denied(10, /window|hours/i);
  sql(
    `update private.automation_channel_policies set local_start=((now() at time zone 'UTC')-interval '1 hour')::time,
      local_end=((now() at time zone 'UTC')+interval '1 hour')::time where organization_id='${org}' and channel='sms'`,
  );
  sql(
    `update public.a2p_numbers set pool_member=false where organization_id='${org}'`,
  );
  await denied(11, /sender|registered|number|texting/i);
  sql(
    `update public.a2p_numbers set pool_member=true where organization_id='${org}'`,
  );
  const raced = calls.length;
  const race = await Promise.allSettled([attempt(step(12)), attempt(step(12))]);
  assert.ok(race.some(result => result.status === "fulfilled" && result.value.status === "accepted"));
  assert.equal(
    calls.length,
    raced + 1,
    "concurrent retry made exactly one provider handoff",
  );
  assert.equal(
    sql(
      `select count(*) from public.sms_dispatches where organization_id='${org}' and request_key='automation:${
        step(12).run_id
      }:${step(12).node_id}' and provider_sid is not null`,
    ),
    "1",
  );
  assert.equal(sql(`select count(*) from public.sms_dispatches where organization_id='${org}'
    and phone_e164='${phone(0)}' and automation_sms_basis='agency_attested' and cardinality(evidence_ids)=0 and state='accepted'`), "4");
  route("marketing");
  assert.equal(step(13).context?.sms_purpose, "marketing");
  await denied(13, /written|marketing/i);
  record(14, "written_permission", other);
  await denied(14, /written|marketing/i);
  record(15, "written_permission");
  await sent(step(15), "Ask about our newest promotion.");
  // A separately registered campaign and sender at the same website-linked agency have no website restriction.
  const newCampaign = "QE" + "c".repeat(32);
  const newService = "MG" + "0".repeat(30) + "c1";
  sql(`BEGIN;
    UPDATE public.phone_numbers SET is_default=false WHERE id='${id(3)}';
    UPDATE public.phone_numbers SET is_default=true WHERE id='${id(94)}';
    UPDATE public.a2p_registrations SET campaign_sid='${newCampaign}',messaging_service_sid='${newService}' WHERE organization_id='${org}';
    UPDATE public.a2p_numbers SET messaging_service_sid='${newService}',checked_at=now() WHERE organization_id='${org}' AND phone_number_id='${id(94)}';
    UPDATE public.sms_agency_policies SET selected_phone_ids=ARRAY['${id(94)}'::uuid] WHERE organization_id='${org}';
    COMMIT;`);
  assert.equal(await legacyWebsite(org, newFrom), false);
  async function assertDefault(claim: AutomationClaim, from: string, destination: string, sid: string, expected: string) {
    const tenant = claim.organization_id;
    const priorReads = websiteReads;
    const evidenceCount = () => sql(`SELECT (SELECT count(*) FROM private.automation_sms_permission_records
      WHERE organization_id='${tenant}' AND phone_e164='${destination}') +
      (SELECT count(*) FROM public.sms_enrollments WHERE organization_id='${tenant}' AND phone_e164='${destination}')`);
    assert.equal(evidenceCount(), "0");
    await sent(claim, expected);
    assert.equal(calls.at(-1)?.get("From"), from);
    assert.equal(calls.at(-1)?.get("To"), destination);
    const receipt = JSON.parse(sql(`SELECT to_jsonb(d) FROM public.sms_dispatches d WHERE organization_id='${tenant}'
      AND request_key='automation:${claim.run_id}:${claim.node_id}'`));
    assert.equal(receipt.state, "accepted");
    assert.equal(receipt.purpose, "marketing");
    assert.equal(receipt.automation_sms_basis, "agency_attested");
    assert.deepEqual(receipt.evidence_ids, []);
    const auth = receipt.automation_sms_authorization;
    assert.equal(auth.organization_id, tenant);
    assert.equal(auth.campaign_sid, sid);
    assert.equal(auth.publisher, tenant === org ? id(2) : id(91));
    assert.equal(auth.agreement_version, "2026-11-28.1");
    assert.equal(auth.route_reference, "agency_communications_agreement");
    assert.equal(auth.proof_id, null);
    assert.ok(!JSON.stringify(auth).includes(claim.lease_token));
    assert.equal(auth.uv_profile_id, null);
    assert.equal(auth.uv_project, null);
    assert.equal(websiteReads, priorReads);
    assert.equal(evidenceCount(), "0");
  }
  await assertDefault(step(16), newFrom, phone(16), newCampaign, "Ask about our newest promotion.");
  // Restore the installed registration before rehearsing rollback with every receipt still present.
  sql(`BEGIN;
    UPDATE public.phone_numbers SET is_default=false WHERE id='${id(94)}';
    UPDATE public.phone_numbers SET is_default=true WHERE id='${id(3)}';
    UPDATE public.sms_agency_policies SET selected_phone_ids=ARRAY['${id(3)}'::uuid] WHERE organization_id='${org}';
    UPDATE public.a2p_registrations SET campaign_sid='${campaign}',messaging_service_sid='MG'||repeat('0',30)||'a1' WHERE organization_id='${org}';
    COMMIT;`);
  const independent = await db.rpc("automation_claim_work_for_org", {p_organization_id: other, p_limit: 15});
  assert.ifError(independent.error);
  const independentRuns: AutomationClaim[] = independent.data;
  assert.equal(independentRuns.length, 11);
  const imported = (n: number) => {
    const matches = independentRuns.filter(c => c.contact_id === id(900 + n));
    assert.equal(matches.length, 1);
    return matches[0];
  };
  const next = imported(0);
  assert.equal(next.context?.sms_purpose, "campaign");
  const firstReads = websiteReads;
  const check = async (n = 0) => {
    const claim = imported(n);
    const result = await db.rpc("automation_sms_authorization", {p_org: other, p_run: claim.run_id, p_token: claim.lease_token,
      p_node: claim.node_id, p_recipient: phone(n), p_from: "+12025550181", p_purpose: "campaign"});
    assert.ifError(result.error);
    return result.data;
  };
  assert.match((await check()).issue, /configure.*permission source/i);
  sql(`INSERT INTO private.automation_sms_route_policies(organization_id,sender_id,campaign_sid,purpose,basis,verification_reference,valid_until,refusals_current_until,informational_only) VALUES ('${other}','${id(92)}','QE'||repeat('b',32),
    'informational','agency_attested','Independent registration',now()+interval '1 day',now()+interval '1 hour',true)`);
  // A different imported lead has no local recipient grant or website enrollment. Only the
  // publisher's agreement and the verified agency-held permission source apply.
  assert.equal(sql(`SELECT count(*) FROM private.automation_sms_permission_records WHERE organization_id='${other}' AND phone_e164='${phone(1)}'`), "0");
  assert.equal(sql(`SELECT count(*) FROM public.sms_enrollments WHERE organization_id='${other}' AND phone_e164='${phone(1)}'`), "0");
  await sent(imported(1), "Independent agency follow-up.");
  assert.equal(calls.at(-1)?.get("To"), phone(1));
  assert.match((await check()).issue, /declined informational/);
  sql(`INSERT INTO private.automation_sms_permission_records(organization_id,phone_e164,purpose,decision,campaign_sid,reference,valid_until)
    VALUES ('${other}','${phone(0)}','informational','written_permission','QE'||repeat('a',32),'Wrong campaign',now()+interval '1 day')`);
  assert.match((await check()).issue, /declined informational/);
  sql(`INSERT INTO private.automation_sms_permission_records(organization_id,phone_e164,purpose,decision,campaign_sid,reference,valid_until)
    VALUES ('${other}','${phone(0)}','informational','written_permission','QE'||repeat('b',32),'Subsequent signed permission',now()+interval '1 day')`);
  assert.equal((await check()).purpose, "informational");
  sql(`INSERT INTO private.automation_sms_route_policies(organization_id,sender_id,campaign_sid,purpose,basis,verification_reference,valid_until,refusals_current_until)
    VALUES ('${other}','${id(92)}','QE'||repeat('b',32),'marketing','agency_written','Mixed campaign',now()+interval '1 day',now()+interval '1 hour')`);
  assert.match((await check()).issue, /written marketing/);
  sql(`DELETE FROM private.automation_sms_route_policies WHERE organization_id='${other}' AND purpose='marketing'`);
  await sent(next, "Independent agency follow-up.");
  assert.equal(calls.at(-1)?.get("From"), "+12025550181");
  const mixedCampaign = "QE" + "b".repeat(32);
  sql(`INSERT INTO private.automation_sms_route_policies
    (organization_id,sender_id,campaign_sid,purpose,basis,verification_reference,valid_until,refusals_current_until)
    VALUES ('${other}','${id(92)}','${mixedCampaign}','marketing','agency_attested','Agency retains permission',
      now()+interval '1 day',now()+interval '1 hour')`);
  const acceptance = `actor_id='${id(91)}' AND organization_id='${other}'`;
  sql(`UPDATE private.communications_agreement_acceptances SET version='synthetic-old' WHERE ${acceptance}`);
  assert.match((await check(2)).issue, /accept.*agreement/i);
  sql(`UPDATE private.communications_agreement_acceptances SET version='2026-11-28.1' WHERE ${acceptance}`);
  await sent(imported(2), "Independent agency follow-up.");
  assert.equal(calls.at(-1)?.get("To"), phone(2));
  const dispatch = JSON.parse(sql(`SELECT to_jsonb(d) FROM public.sms_dispatches d
    WHERE organization_id='${other}' AND request_key='automation:${imported(2).run_id}:${imported(2).node_id}'`));
  assert.equal(dispatch.state, "accepted");
  assert.equal(dispatch.purpose, "marketing");
  assert.equal(dispatch.automation_sms_basis, "agency_attested");
  assert.deepEqual(dispatch.evidence_ids, []);
  assert.equal(dispatch.automation_sms_authorization.publisher, id(91));
  assert.equal(dispatch.automation_sms_authorization.agreement_version, "2026-11-28.1");
  assert.equal(dispatch.automation_sms_authorization.route_reference, "Agency retains permission");
  assert.equal(dispatch.automation_sms_authorization.proof_id, null);
  assert.equal(sql(`SELECT (SELECT count(*) FROM private.automation_sms_permission_records WHERE organization_id='${other}' AND phone_e164='${phone(2)}')
    + (SELECT count(*) FROM public.sms_enrollments WHERE organization_id='${other}' AND phone_e164='${phone(2)}')`), "0");

  const grant = (n: number, recorded: string, revoked = "NULL", sid = mixedCampaign) =>
    sql(`INSERT INTO private.automation_sms_permission_records
      (organization_id,phone_e164,purpose,decision,campaign_sid,reference,recorded_at,valid_until,revoked_at)
      VALUES ('${other}','${phone(n)}','marketing','written_permission','${sid}','Synthetic grant',${recorded},now()+interval '1 day',${revoked})`);
  grant(4, "now()");
  const finalRestrictions: [number, string, RegExp][] = [
    [3, `SELECT public.sms_record_suppression('${other}','${phone(3)}','stop','independent-stop')`, /opted out|stop/i],
    [4, `UPDATE private.automation_sms_permission_records SET revoked_at=now()
         WHERE organization_id='${other}' AND phone_e164='${phone(4)}'`, /declined marketing/i],
    [5, `INSERT INTO public.dnc_list(organization_id,phone_number,reason,added_by)
         VALUES ('${other}','${phone(5)}','Synthetic agency refusal','${id(91)}')`, /do.not.call/i],
  ];
  async function deniedAtHandoff(n: number, statement: string, reason: RegExp) {
    const before = calls.length;
    interceptOnce(finalCheck, async () => { sql(statement); });
    const result = await attempt(imported(n));
    assert.match(result.status, /^(held|skipped)$/);
    assert.match(result.reason ?? "", reason);
    assert.equal(pendingInterceptors(), 0);
    assert.equal(calls.length, before);
  }
  for (const restriction of finalRestrictions) await deniedAtHandoff(...restriction);
  grant(6, "now()-interval '2 hours'", "now()-interval '30 minutes'");
  grant(6, "now()-interval '1 hour'");
  grant(6, "now()", "NULL", campaign);
  assert.match((await check(6)).issue, /declined marketing/i);
  grant(6, "now()");
  await sent(imported(6), "Independent agency follow-up.");
  // A newly approved campaign at the agency without a website works with the same default.
  const independentCampaign = "QE" + "d".repeat(32);
  sql(`UPDATE public.a2p_registrations SET campaign_sid='${independentCampaign}' WHERE organization_id='${other}'`);
  sql(`UPDATE private.communications_agreement_acceptances SET version='synthetic-old' WHERE ${acceptance}`);
  assert.match((await check(7)).issue, /accept.*agreement/i);
  sql(`UPDATE private.communications_agreement_acceptances SET version='2026-11-28.1' WHERE ${acceptance}`);
  // The first tenant already has a DNC for this same phone. It must not transfer across agencies.
  await assertDefault(imported(7), "+12025550181", phone(7), independentCampaign, "Independent agency follow-up.");
  const lateDefaultRestrictions: [number, string, RegExp][] = [
    [8, `SELECT public.sms_record_suppression('${other}','${phone(8)}','stop','default-stop')`, /opted out|stop/i],
    [9, `INSERT INTO public.dnc_list(organization_id,phone_number,reason,added_by)
         VALUES ('${other}','${phone(9)}','Synthetic refusal','${id(91)}')`, /do.not.call/i],
    [10, `INSERT INTO private.automation_sms_route_policies
      (organization_id,sender_id,campaign_sid,purpose,basis,verification_reference,valid_until,refusals_current_until)
      VALUES ('${other}','${id(92)}','${independentCampaign}','marketing','agency_written','Stricter sender rule',
        now()+interval '1 day',now()+interval '1 hour')`, /written marketing|permission changed/i],
  ];
  for (const restriction of lateDefaultRestrictions) await deniedAtHandoff(...restriction);
  sql(`DELETE FROM private.automation_sms_route_policies WHERE organization_id='${other}' AND campaign_sid='${independentCampaign}';
    UPDATE public.a2p_registrations SET campaign_sid='${mixedCampaign}' WHERE organization_id='${other}'`);
  assert.equal(websiteReads, firstReads, "Independent tenant must never call a website integration");
  console.log(
    `Passed ${claims.length + independentRuns.length} runs across two agencies with ${calls.length} simulated handoffs. Verified agency-held marketing permission without a recipient record, scoped reauthorization, STOP and DNC at handoff, four wording origins, immutable versions and duplicate prevention.`,
  );
}
