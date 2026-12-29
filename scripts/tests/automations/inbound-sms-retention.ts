// Run in an isolated, synthetic database AFTER the retention migration. The
// normal entry uses the same loopback-only guard as the other SMS fixtures.
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";

type Handler = (req: Request) => Promise<Response>;
type Local = {
  api: string;
  service: string;
  anon: string;
  sql: (query: string) => string | Promise<string>;
  transport: Handler;
  restart?: () => Promise<void>;
};
async function handlers() {
  const captured: Handler[] = [];
  const saved = Object.getOwnPropertyDescriptor(Deno, "serve")!;
  try {
    Object.defineProperty(Deno, "serve", {
      configurable: true,
      value: (fn: Handler) => captured.push(fn),
    });
    await import("../../../supabase/functions/twilio-sms-webhook/index.ts");
    await import("../../../supabase/functions/sms-inbound-recovery/index.ts");
  } finally {
    Object.defineProperty(Deno, "serve", saved);
  }
  assert.equal(captured.length, 2);
  return captured;
}

export async function checkInboundRetention(local: Local) {
  assert.match(local.api, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.match(Deno.env.get("PGOPTIONS") ?? "", /agentflow\.synthetic_channels=on\b/);
  const org = crypto.randomUUID(), owner = crypto.randomUUID(), lead = crypto.randomUUID();
  const tag = org.replaceAll("-", "");
  const sid = (i: number) => "SM" + tag.slice(0, 28) + i.toString(16).padStart(4, "0");
  const line = "+12025550189", caller = "+12025550184";
  const token = crypto.randomUUID();
  const key = randomBytes(32).toString("base64");
  const env = {
    SUPABASE_URL: local.api,
    SUPABASE_ANON_KEY: local.anon,
    SUPABASE_SERVICE_ROLE_KEY: local.service,
    SMS_INBOUND_RETENTION_KEY: key,
    SMS_INBOUND_RETENTION: "v1",
    TWILIO_MASTER_ACCOUNT_SID: "AC" + tag,
    TWILIO_MASTER_AUTH_TOKEN: token,
    TWILIO_AUTH_TOKEN: token,
    TWILIO_ACCOUNT_SID: "AC" + tag,
  };
  const endpoint = local.api + "/functions/v1/twilio-sms-webhook?mode=synthetic";
  const original = globalThis.fetch;
  const prev = new Map(Object.keys(env).map(k => [k, Deno.env.get(k)]));
  const q = local.sql;
  const queues = "private.inbound_sms_retention";
  const filters = "organization_id='" + org + "'";
  const gate = (enabled: boolean) => q(
    "UPDATE private.inbound_sms_writer_gates SET enabled=" + enabled + " WHERE " + filters,
  );
  const count = async (table: string, predicate = "true") =>
    Number(await q("SELECT count(*) FROM " + table + " WHERE " + filters + " AND " + predicate));
  let fail = "", lost = false, corrupt = false, wrongAgency = false;
  globalThis.fetch = async (url, init) => {
    const req = new Request(url, init);
    const u = new URL(req.url);
    if (u.origin !== local.api || !u.pathname.startsWith("/rest/v1/")) throw Error("Local-only exercise");
    const op = u.pathname.split("/rpc/")[1];
    if (fail && op === fail) return Response.json({ code: "TEST" }, { status: 503 });
    const result = await local.transport(req);
    if (op === "finish_inbound_sms" && lost && result.ok) {
      lost = false;
      throw Error("Synthetic loss after commit");
    }
    if (op === "claim_inbound_sms" && (corrupt || wrongAgency) && result.ok) {
      const ticket = await result.json();
      assert.ok(ticket?.envelope);
      if (corrupt) ticket.envelope = ticket.envelope.slice(0, 23) +
        (ticket.envelope[23] === "A" ? "B" : "A") + ticket.envelope.slice(24);
      if (wrongAgency) ticket.org = crypto.randomUUID();
      return Response.json(ticket);
    }
    return result;
  };
  try {
    for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
    const [receive, recover] = await handlers();
    const deliver = async (i: number, text: string, valid = true, changes: Record<string, string> = {}) => {
      const fields: Record<string, string> = {
        MessageSid: sid(i), AccountSid: env.TWILIO_ACCOUNT_SID, From: caller, To: line, Body: text, ...changes,
      };
      const input = endpoint + Object.keys(fields).sort().map(k => k + fields[k]).join("");
      const signature = createHmac("sha1", token).update(input).digest("base64");
      const response = await receive(new Request(endpoint, {
        method: "POST", body: new URLSearchParams(fields),
        headers: { "x-twilio-signature": valid ? signature : "", "i-twilio-idempotency-token": crypto.randomUUID() },
      }));
      await response.text();
      return response.status;
    };
    const retry = async (role = local.service, extra = {}) => {
      const res = await recover(new Request(local.api + "/functions/v1/sms-inbound-recovery", {
        method: "POST", body: JSON.stringify({ organization_id: org, ...extra }),
        headers: role ? { authorization: "Bearer " + role } : {},
      }));
      assert.match(await res.text(), /^\{"result":"[a-z_]+"\}$/);
      return res.status;
    };
    await q(`
      BEGIN;
      SET LOCAL agentflow.synthetic_channels='on';
      INSERT INTO public.organizations(id,name,slug) VALUES('${org}','Local hold','hold-${tag}');
      INSERT INTO auth.users(id,email) VALUES('${owner}','hold-${tag}@example.invalid');
      INSERT INTO public.profiles(id,organization_id,role,status,email)
       VALUES ('${owner}','${org}','Agent','Active','hold-${tag}@example.invalid')
       ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role='Agent',status='Active';
      INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,imported_by_user_id,phone)
        VALUES('${lead}','${org}','${owner}','${owner}','${owner}','2025550184');
      INSERT INTO public.phone_numbers(id,organization_id,phone_number,twilio_sid,status,assignment_type)
        VALUES(gen_random_uuid(),'${org}','${line}','PN${tag}','active','agency');
      INSERT INTO private.contact_number_settings(organization_id,voice_mode,sms_mode)
        VALUES('${org}','off','off');
      INSERT INTO private.inbound_sms_writer_gates(organization_id) VALUES('${org}');
      COMMIT;`);
    assert.equal(await retry(""), 401);
    assert.equal(await retry(local.service, { body: "forbidden" }), 400);
    assert.equal(await retry(local.anon), 403);
    assert.equal(await deliver(1, "STOP", false), 403);
    assert.equal(await deliver(1, "unknown line", true, { To: "+12025550151" }), 503);
    const other = "AC" + crypto.randomUUID().replaceAll("-", "");
    assert.equal(await deliver(1, "other account", true, { AccountSid: other }), 403);
    assert.equal(await count(queues), 0);
    assert.equal(await count("private.communications_local_sms_restrictions"), 0);

    assert.equal(await deliver(1, "STOP"), 503);
    assert.equal(await deliver(1, "STOP"), 503);
    assert.equal(await count("private.communications_local_sms_restrictions", "reason='stop'"), 1);
    assert.equal(await count(queues, "state='pending' AND envelope LIKE 'v1.%' AND attempts=0"), 1);
    assert.equal(await count("public.messages"), 0);
    assert.equal(await retry(), 409);
    if (local.restart) await local.restart();
    await gate(true);
    assert.equal(await retry(), 200);
    await gate(false);
    assert.equal(await deliver(1, "STOP"), 200);
    assert.equal(await count("private.communications_local_sms_restrictions", "reason='stop'"), 1);
    await gate(true);
    assert.equal(await count(queues, "state='committed' AND envelope IS NULL"), 1);
    assert.equal(await count("public.messages"), 1);

    // A failure to record STOP cannot produce a successful acknowledgement.
    fail = "sms_record_suppression";
    assert.equal(await deliver(2, "STOP"), 503);
    assert.equal(await count(queues, "state='pending'"), 1);
    assert.equal(await count("public.messages"), 1);
    assert.equal(await retry(), 503);
    assert.equal(await count("public.messages"), 1);
    await gate(false);
    await gate(true);
    fail = "";
    assert.equal(await retry(), 200);
    lost = true;
    assert.equal(await deliver(3, "one & only + \u2603"), 503);
    assert.equal(lost, false);
    assert.equal(await deliver(3, "one & only + \u2603"), 200);
    assert.equal(await deliver(3, "different"), 503);
    assert.equal(await count("public.messages"), 3);

    fail = "capture_inbound_sms";
    assert.equal(await deliver(4, "storage down"), 503);
    assert.equal(await count(queues), 3);
    fail = "finish_inbound_sms";
    assert.equal(await deliver(4, "storage down"), 503);
    fail = "";
    assert.equal(await count(queues, "state='pending' AND lease IS NOT NULL"), 1);
    await gate(false);
    await gate(true);
    assert.equal(await retry(), 200);

    corrupt = true;
    assert.equal(await deliver(5, "tamper check"), 503);
    corrupt = false;
    assert.equal(await count(queues, "state='review' AND envelope IS NOT NULL"), 1);
    wrongAgency = true;
    assert.equal(await deliver(6, "mismatched scope"), 503);
    wrongAgency = false;
    assert.equal(await count("public.messages"), 4);
    await gate(false);
    await gate(true);
    assert.equal(await retry(), 200);

    const duplicates = await Promise.all([deliver(7, "racing"), deliver(7, "racing")]);
    assert.ok(duplicates.includes(200) && duplicates.every(s => s === 503 || s === 200));
    assert.equal(await deliver(7, "racing"), 200);
    assert.equal(await count("public.messages"), 6);
    assert.equal(await count("public.contact_activities", "activity_type='sms'"), 6);
    assert.equal(await count("public.notifications", "type='inbound_sms'"), 6);
    assert.equal(await count("private.inbound_sms_receipts", "message_id IS NOT NULL"), 6);
    assert.equal(await count(queues, "state='committed' AND envelope IS NULL"), 6);
    assert.equal(await count("public.sms_dispatches"), 0);
    assert.equal(await retry(), 409);
    Deno.env.delete("SMS_INBOUND_RETENTION_KEY");
    assert.equal(await deliver(8, "missing key"), 503);
    assert.equal(await count(queues), 7);
    assert.equal(await count("public.messages"), 6);
    Deno.env.set("SMS_INBOUND_RETENTION_KEY", "invalid");
    assert.equal(await deliver(8, "invalid key"), 503);
    Deno.env.set("SMS_INBOUND_RETENTION_KEY", key);
    Deno.env.delete("SMS_INBOUND_RETENTION");
    assert.equal(await deliver(8, "missing mode"), 503);
    assert.equal(await count(queues), 7);
    // Both settings absent is the explicit pre-activation compatibility case.
    Deno.env.delete("SMS_INBOUND_RETENTION_KEY");
    assert.equal(await deliver(8, "before activation"), 200);
    assert.equal(await deliver(8, "before activation"), 200);
    assert.equal(await count(queues), 7);
    Deno.env.set("SMS_INBOUND_RETENTION_KEY", key);
    Deno.env.set("SMS_INBOUND_RETENTION", "v1");
    assert.equal(await deliver(8, "before activation"), 200);
    assert.equal(await count(queues, "state='committed' AND envelope IS NULL"), 7);
    // A changed key or platform binding cannot release a pending delivery.
    await gate(false);
    assert.equal(await deliver(9, "key change"), 503);
    await gate(true);
    Deno.env.set("SMS_INBOUND_RETENTION_KEY", randomBytes(32).toString("base64"));
    assert.equal(await retry(), 409);
    Deno.env.set("SMS_INBOUND_RETENTION_KEY", key);
    await gate(false);
    assert.equal(await deliver(10, "account change"), 503);
    await gate(true);
    Deno.env.set("TWILIO_MASTER_ACCOUNT_SID", other);
    Deno.env.set("TWILIO_ACCOUNT_SID", other);
    assert.equal(await retry(), 409);
    Deno.env.set("TWILIO_MASTER_ACCOUNT_SID", env.TWILIO_MASTER_ACCOUNT_SID);
    Deno.env.set("TWILIO_ACCOUNT_SID", env.TWILIO_ACCOUNT_SID);
    assert.equal(await deliver(10, "account change"), 503);
    assert.equal(await count(queues, "state='review' AND envelope IS NOT NULL"), 3);
    assert.equal(await count(queues, "state='pending'"), 0);
    assert.equal(await count("public.messages"), 7);
    assert.equal(await count("public.notifications", "type='inbound_sms'"), 7);
    assert.equal(await count("public.contact_activities", "activity_type='sms'"), 7);
    assert.equal(await count("private.inbound_sms_receipts", "message_id IS NOT NULL"), 7);
    assert.equal(await count("public.sms_dispatches"), 0);
    await gate(false);
    // Enroll the synthetic line in the managed policy. A signed STOP received
    // while paused protects the caller immediately. Transfer twice to verify
    // the original alert stays read and dismissed on a later replay.
    const peer = crypto.randomUUID();
    const serviceSid = "MG" + tag;
    const managed = { MessagingServiceSid: serviceSid };
    await q(`
      BEGIN;
      SET LOCAL agentflow.synthetic_channels='on';
      INSERT INTO auth.users(id,email) VALUES('${peer}','hold-peer-${tag}@example.invalid');
      INSERT INTO public.profiles(id,organization_id,role,status,email)
        VALUES ('${peer}','${org}','Agent','Active','hold-peer-${tag}@example.invalid')
        ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role='Agent',status='Active';
      INSERT INTO public.sms_agency_policies(organization_id,enforced,send_enabled,uv_profile_id,
        uv_project,sender_name,selected_phone_ids,active_from)
        SELECT '${org}',true,false,NULL,NULL,'Synthetic inbound',ARRAY[id],
          now()-interval '1 hour' FROM public.phone_numbers WHERE ${filters} AND phone_number='${line}';
      INSERT INTO public.a2p_accounts(organization_id,account_sid,account_scope,primary_profile_sid,
        fee_version,fees,fees_valid_until,enabled,sms_enforced)
        VALUES ('${org}','AC${tag}','master','BU${tag}','synthetic','[{"amount":0}]',now()+interval '1 day',true,true);
      INSERT INTO public.a2p_registrations(organization_id,created_by,account_sid,brand_status,identity_status,
        campaign_status,messaging_service_sid,is_test,last_synced_at)
        VALUES ('${org}','${owner}','AC${tag}','APPROVED','VERIFIED','VERIFIED','${serviceSid}',false,now());
      COMMIT;`);
    assert.equal(await deliver(11, "STOP"), 403);
    assert.equal(await deliver(11, "STOP", true, managed), 503);
    assert.equal(await count("public.sms_suppressions", "phone_e164='" + caller + "'"), 1);
    assert.equal(await count("public.messages"), 7);
    const transfer = (user: string) => q(
      `UPDATE public.leads SET user_id='${user}',assigned_agent_id='${user}' WHERE ${filters} AND id='${lead}'`,
    );
    await transfer(peer);
    await gate(true);
    assert.equal(await retry(), 200);
    const alert = "event_key='inbound_sms:" + sid(11) + "'";
    await q("UPDATE public.notifications SET read=true,dismissed_at=now() WHERE " + filters + " AND " + alert);
    await transfer(owner);
    assert.equal(await deliver(11, "STOP", true, managed), 200);
    assert.equal(await count("public.notifications", alert + " AND read AND dismissed_at IS NOT NULL AND user_id='" + peer + "'"), 1);
    assert.equal(await count("public.sms_suppression_events", "source_id='inbound:" + sid(11) + "'"), 1);
    assert.equal(await count(queues, "state='committed' AND envelope IS NULL"), 8);
    assert.equal(await count("public.messages"), 8);
    assert.equal(await count("public.notifications", "type='inbound_sms'"), 8);
    assert.equal(await count("public.contact_activities", "activity_type='sms'"), 8);
    assert.equal(await count("private.inbound_sms_receipts", "message_id IS NOT NULL"), 8);
    assert.equal(await count("public.sms_dispatches"), 0);
    await gate(false);
    return { histories: 8, alerts: 8, activities: 8, review: 3, dispatches: 0, restarted: !!local.restart };
  } finally {
    globalThis.fetch = original;
    for (const [k, v] of prev) v === undefined ? Deno.env.delete(k) : Deno.env.set(k, v);
  }
}

if (import.meta.main) {
  const { settings, sql } = await import("../../../e2e/automations-local/fixture.mjs");
  const fetchLocal = globalThis.fetch;
  console.log(await checkInboundRetention({
    api: settings.API_URL, service: settings.SERVICE_ROLE_KEY, anon: settings.ANON_KEY,
    sql, transport: req => fetchLocal(req, { redirect: "error" }),
  }));
}
