// Run with the automation import map and no network permission. Use the real entry points,
// Supabase client, signature verifier and dispatch guards. Only the HTTP boundary is synthetic.
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { GoTrueClient } from "https://esm.sh/@supabase/supabase-js@2";
import { newManualSmsRequestId } from "../../../src/lib/sms-intent.ts";

type Row = Record<string, unknown>;
type Handler = (req: Request) => Promise<Response>;
const handlers: Handler[] = [];
const serve = Object.getOwnPropertyDescriptor(Deno, "serve")!;
try {
  Object.defineProperty(Deno, "serve", { configurable: true, value: (fn: Handler) => handlers.push(fn) });
  await import("../../../supabase/functions/twilio-sms-webhook/index.ts");
  await import("../../../supabase/functions/twilio-sms/index.ts");
} finally {
  Object.defineProperty(Deno, "serve", serve);
}
assert.equal(handlers.length, 2);
const [inbound, outbound] = handlers;

const origin = "https://sms-preview.invalid";
const credential = crypto.randomUUID();
const account = "AC" + crypto.randomUUID().replaceAll("-", "");
const messageSid = () => "SM" + crypto.randomUUID().replaceAll("-", "");
const sid = messageSid();
const numberId = "PN" + "1".repeat(32), service = "MG" + "2".repeat(32);
const encode = (data: Row) => btoa(JSON.stringify(data)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const env: Record<string, string> = {
  SUPABASE_URL: origin, SUPABASE_ANON_KEY: crypto.randomUUID(), SUPABASE_SERVICE_ROLE_KEY: crypto.randomUUID(),
  TWILIO_AUTH_TOKEN: credential, TWILIO_ACCOUNT_SID: account,
};
const from = "+12025550101", to = "+12025550110", otherLine = "+12025550120";
const text = "PRIVATE-SMS-" + "x".repeat(90);
const id = (n: number) => "09000000-12ab-4abc-8def-" + String(n).padStart(12, "0");
const org = id(1), other = id(2), owner = id(13), peer = id(14);
const contact = { id: id(101), organization_id: org, phone: from, first_name: "Private", last_name: "Contact" };
const profile = (n: number, role: string, status = "Active") =>
  ({ id: id(n), role, status, organization_id: n < 20 ? org : other });

// Same grouped agencies as ordinary_sms_contact_scope.sql. A shared number or upline must
// never decide the alert recipient. The lead deliberately retains a stale assignment.
class Fixture {
  tables: Record<string, Row[]> = {
    leads: [
      { ...contact, user_id: owner, assigned_agent_id: peer },
      { ...contact, id: id(201), organization_id: other, user_id: id(23), assigned_agent_id: id(23) },
    ],
    clients: [], recruits: [],
    profiles: [
      profile(11, "Admin"), profile(12, "Team Leader"), { ...profile(13, "Agent"), upline_id: id(12) },
      profile(14, "Agent"), profile(15, "Team Leader"), profile(16, "Admin", "Inactive"),
      profile(21, "Admin"), profile(23, "Agent"),
    ],
    phone_numbers: [
      { id:id(60), phone_number: to, organization_id: org, status: "Active" },
      { phone_number: otherLine, organization_id: other, status: "Active" },
    ],
    phone_settings: [{ organization_id: org, account_sid: account, auth_token: credential }],
    sms_agency_policies: [], a2p_accounts: [], sms_dispatches: [],
  };
  messages: Row[] = [];
  activities: Row[] = [];
  alerts: Row[] = [];
  calls: string[] = [];
  provider: URLSearchParams[] = [];
  errors: unknown[] = [];
  fail = "";
  actor = owner;
  claims: Row = { sub: owner, role: "authenticated", exp: Math.floor(Date.now()/1000)+600,
    app_metadata: { organization_id: org, role: "Agent" } };
  intents = new Map<string,{signature:string,proof:string,outcome:Row}>();
  bearer = "";
  smsMode = "off";
  permission = true;
  access: unknown = true;
  providerCalls = 0;
  loseResponse = false;
  providerReply = () => Response.json({ sid, status: "queued" });
  afterPermission?: () => void;
  afterPrepare?: () => void;
  observations: Row[] = [];
  writes: Row[] = [];
  logs: unknown[][] = [];
  observed: unknown = false;
  receipt: unknown = "stored";
  loseReceipt = false;
  afterSave?: () => void;

  // Project exactly the fields requested, so omitting a required owner cannot pass.
  read(table: string, query: URLSearchParams) {
    let rows = this.tables[table];
    assert.ok(rows, "Unexpected table " + table);
    for (const [key, value] of query) {
      if (key === "select" || key === "limit" || key === "order") continue;
      if (value.startsWith("eq.")) rows = rows.filter(r => String(r[key]) === value.slice(3));
      else if (value.startsWith("in.(")) rows = rows.filter(r => value.slice(4, -1).split(",").includes(String(r[key])));
      else if (value.startsWith("ilike.%")) rows = rows.filter(r => String(r[key]).endsWith(value.slice(7)));
      else assert.fail("Unexpected filter " + key);
    }
    const fields = query.get("select");
    if (query.has("limit")) rows = rows.slice(0, Number(query.get("limit")));
    return Response.json(!fields || fields === "*" ? rows :
      rows.map(r => Object.fromEntries(fields.split(",").map(k => [k, r[k]]))));
  }

  async request(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.origin !== origin) this.providerCalls++;
    if (url.href === `https://api.twilio.com/2010-04-01/Accounts/${account}/IncomingPhoneNumbers/${numberId}.json` ||
      url.href === `https://messaging.twilio.com/v1/Services/${service}/PhoneNumbers/${numberId}`) {
      assert.equal(req.method, "GET");
      return Response.json({ sid: numberId, service_sid: service, account_sid: account, phone_number: to, capabilities: { sms: true } });
    }
    if (url.href === `https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`) {
      assert.equal(req.method, "POST");
      this.provider.push(new URLSearchParams(await req.text()));
      return this.providerReply();
    }
    assert.equal(url.origin, origin, "External transport denied");
    if (url.pathname === "/auth/v1/user") {
      assert.equal(req.headers.get("authorization"), this.bearer);
      return Response.json({ id: this.actor, app_metadata: { organization_id: org } });
    }
    assert.ok(url.pathname.startsWith("/rest/v1/"));
    const path = url.pathname.slice("/rest/v1/".length);
    this.calls.push(path);
    if (this.fail === path) return Response.json({ message: "fixture error" }, { status: 400 });
    if (req.method === "GET") return this.read(path, url.searchParams);
    assert.equal(req.method, "POST");
    const data = await req.json();
    switch (path) {
      case "rpc/get_my_communications_agreement":
        return Response.json({ accepted: true, actor_id: this.actor, organization_id: org, version: "fixture" });
      case "rpc/manual_sms_contact_access":
        assert.equal(req.headers.get("authorization"), this.bearer);
        assert.equal(req.headers.get("apikey"), env.SUPABASE_ANON_KEY);
        assert.deepEqual(Object.keys(data).sort(), ["p_id", "p_org", "p_type"]);
        assert.equal(data.p_org, org);
        assert.equal(data.p_id, contact.id);
        assert.ok(["lead", "client", "recruit"].includes(data.p_type));
        return Response.json(this.access);
      case "rpc/sms_describe_contact_sender":
        return Response.json({ sms: { id: id(60), number: to } });
      case "rpc/sticky_number_guard": return Response.json({ voice: "off", sms: this.smsMode });
      case "rpc/phone_number_setup_managed":
        this.afterPermission?.();
        return Response.json({ managed: false });
      case "rpc/manual_sms_resolve":
      case "rpc/manual_sms_prepare":
      case "rpc/manual_sms_begin":
      case "rpc/manual_sms_finish":
      case "rpc/manual_sms_cancel": {
        assert.equal(req.headers.get("authorization"), "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY);
        const p = data.p;
        const key = "manual:" + p.actor + ":" + p.request;
        assert.equal(p.org,org);
        assert.equal(p.actor,this.actor);
        assert.ok(!JSON.stringify(p).includes(this.bearer.slice(7)));
        const signature = JSON.stringify([p.contact,p.type,p.body,p.preferred,p.expected,p.override,p.generation,p.to]);
        const old = this.intents.get(key);
        const result = (result:string) => Response.json({result});
        if (this.tables.sms_dispatches.some(d=>d.request_key === key)) return result("review");
        if (old && old.signature !== signature) return result("review");
        if (path === "rpc/manual_sms_resolve") return old ? Response.json(old.outcome) : result("new");
        assert.equal(p.claims.sub,this.actor);
        assert.equal(p.contact,contact.id);
        if (old && old.proof !== p.proof) return result("review");
        if (path === "rpc/manual_sms_cancel") {
          assert.equal(old?.outcome.result,"prepared");
          old!.outcome = {result:"failed"};
          return result("cancelled");
        }
        if (path !== "rpc/manual_sms_finish") {
          if (!this.permission || !this.access) return result("denied");
          const proof = old?.proof ?? crypto.randomUUID();
          const prepared = path==="rpc/manual_sms_prepare";
          if (prepared) this.afterPrepare?.();
          if (!prepared && p.route==="managed") assert.equal(old?.outcome.result,"prepared");
          this.intents.set(key,{proof,signature,outcome:{result:prepared?"prepared":"attempting"}});
          return Response.json({result:prepared?"prepared":"granted",proof});
        }
        assert.equal(old?.outcome.result,"attempting");
        const saved = p.state==="accepted" && !["messages","contact_activities"].includes(this.fail);
        if (saved) {
          this.messages.push({direction:"outbound",organization_id:p.org,body:p.body,created_by:p.actor,
            contact_id:p.contact,contact_type:p.type,lead_id:p.type==="lead"?p.contact:undefined,provider_message_id:p.sid});
          this.activities.push({activity_type:"sms",description:"Sent SMS",organization_id:p.org,agent_id:p.actor,
            contact_id:p.contact,contact_type:p.type});
          this.afterSave?.();
        }
        old!.outcome = {result:p.state,provider_sid:p.sid,provider_status:p.status,message_id:saved?id(301):null,error_code:p.error};
        return result("recorded");
      }
      case "rpc/sms_record_suppression":
        assert.equal(req.headers.get("authorization"), "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY);
        assert.deepEqual(data, { p_org: org, p_phone: from, p_reason: "stop", p_source: "inbound:" + sid });
        return new Response(null, { status: 204 });
      case "rpc/observe_receipted_inbound_sms":
        assert.equal(req.headers.get("authorization"), "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY);
        this.observations.push(data);
        return Response.json(this.observed);
      case "rpc/store_inbound_sms": {
        assert.equal(req.headers.get("authorization"), "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY);
        const observed = this.observations.at(-1);
        assert.ok(observed);
        assert.deepEqual(data, observed);
        this.writes.push(data);
        return Response.json(this.receipt);
      }
      default: assert.fail("Unexpected write " + path);
    }
  }

  async receive({ body = text, line = to, status = 200, tamper = false, fields = {} as Record<string, string>, omit = "" } = {}) {
    const url = origin + "/functions/v1/twilio-sms-webhook";
    const form = new URLSearchParams({ From: from, To: line, Body: body, AccountSid: account, MessageSid: sid, ...fields });
    if (omit) form.delete(omit);
    const payload = url + [...form.keys()].sort().map(k => k + form.get(k)).join("");
    const signature = createHmac("sha1", credential).update(payload).digest("base64");
    if (tamper) form.set("Body", "STOP");
    const { log, warn, error } = console;
    try {
      console.log = console.warn = console.error = (...args) => { this.logs.push(args); };
      const reply = await inbound(new Request(url, { method: "POST", body: form, headers: { "X-Twilio-Signature": signature } }));
      assert.equal(reply.status, status);
      assert.equal(reply.headers.get("content-type"), "text/xml");
      assert.equal(await reply.text(), '<?xml version="1.0" encoding="UTF-8"?><Response/>');
      assert.equal(this.providerCalls, 0);
    } finally {
      Object.assign(console, { log, warn, error });
    }
  }

  enforce() {
    this.smsMode = "enforced";
    Object.assign(this.tables.phone_numbers[0], { id: id(60), assignment_type: "agency", inbounds_only: false, twilio_sid: numberId });
    this.tables.sms_agency_policies.push({ organization_id: org, enforced: true, send_enabled: true, selected_phone_ids: [id(60)] });
    this.tables.a2p_accounts.push({ organization_id: org, enabled: true, sms_enforced: true, account_scope: "master", account_sid: account });
    this.tables.a2p_registrations = [{ organization_id: org, account_sid: account, messaging_service_sid: service,
      brand_status: "APPROVED", identity_status: "VERIFIED", campaign_status: "VERIFIED", last_synced_at: new Date().toISOString() }];
    this.tables.a2p_numbers = [{ organization_id: org, phone_number_id: id(60), phone_sid: numberId,
      messaging_service_sid: service, status: "registered" }];
    return { actor_id: this.actor, organization_id: org, request_id: newManualSmsRequestId(), expected_sender_id: id(60) };
  }

  send(changes: Row = {}) {
    // The stubbed Auth endpoint verifies this same token and always returns current profile metadata.
    this.bearer = "Bearer " + encode({ alg: "HS256" }) + "." + encode(this.claims) + ".synthetic";
    return outbound(new Request(origin + "/functions/v1/twilio-sms", {
      method: "POST", headers: { Authorization: this.bearer, "Content-Type": "application/json" },
      body: JSON.stringify({ from: to, to: from, manual_v2: { body: text }, request_id: newManualSmsRequestId(), contact_id: contact.id, contact_type: "lead", ...changes }),
    }));
  }
}

function scenario(name: string, run: (f: Fixture) => Promise<void>) {
  Deno.test("SMS previews / " + name, { sanitizeOps: true, sanitizeResources: true }, async () => {
    const f = new Fixture();
    const originalFetch = fetch, get = Deno.env.get;
    // Each handler creates its own clients. Let their real refresh timers start
    // and stop only those clients when this scenario finishes, even on failure.
    const clients = new Set<GoTrueClient>();
    const start = GoTrueClient.prototype.startAutoRefresh;
    try {
      GoTrueClient.prototype.startAutoRefresh = function () {
        clients.add(this);
        return start.call(this);
      };
      Deno.env.get = key => env[key];
      globalThis.fetch = async (input, init) => {
        try {
          const response = await f.request(new Request(input, init));
          if (f.loseReceipt && new Request(input, init).url.endsWith("/rpc/store_inbound_sms")) {
            return Promise.reject(new TypeError("Synthetic transport loss " + text));
          }
          if (f.loseResponse && new Request(input, init).url.endsWith("/Messages.json")) return Promise.reject(new TypeError("Synthetic transport loss"));
          return response;
        } catch (error) {
          f.errors.push(error); // HTTP errors may be converted to ordinary failure responses.
          throw error;
        }
      };
      await run(f);
      if (f.errors.length) throw f.errors[0];
    } finally {
      GoTrueClient.prototype.startAutoRefresh = start;
      globalThis.fetch = originalFetch;
      Deno.env.get = get;
      await Promise.all(Array.from(clients, client => client.stopAutoRefresh()));
    }
  });
}

// The native receipt suite verifies the actual contact, owner, activity, alerts and
// deduplication in PostgreSQL. Only the signed HTTP contract is mocked here.
const observe = "rpc/observe_receipted_inbound_sms", write = "rpc/store_inbound_sms";
const suppression = "rpc/sms_record_suppression";
const signed = { p_org: org, p_from: from, p_to: to, p_sid: sid, p_account: account, p_body: text };
const reference = createHash("sha256").update(sid).digest("hex").slice(0, 16);

for (const observed of [false, true]) {
  scenario(`observer ${observed} still forwards signed fields to the writer on delivery and replay`, async f => {
    f.observed = observed;
    await f.receive();
    f.tables.leads[0].user_id = peer;
    f.receipt = "replay";
    await f.receive();
    const calls = ["phone_numbers", "sms_agency_policies", observe, write];
    assert.deepEqual(f.calls, [...calls, ...calls]);
    assert.deepEqual(f.writes, [signed, signed]);
    assert.deepEqual(f.logs, []);
  });
}

scenario("a different destination selects its agency and a new message passes through unchanged", async f => {
  await f.receive({ line: otherLine });
  const next = messageSid();
  await f.receive({ body: "", fields: { MessageSid: next } });
  assert.deepEqual(f.writes, [{ ...signed, p_org: other, p_to: otherLine }, { ...signed, p_sid: next, p_body: "" }]);
});

scenario("additional signed fields cannot supply an agency, recipient or contact to storage", async f => {
  await f.receive({ fields: { organization_id: other, contact_id: contact.id, user_id: peer, p_body: "other" } });
  assert.deepEqual(f.writes, [signed]);
});

for (const omit of ["MessageSid", "AccountSid"]) {
  scenario(`signed callback missing ${omit} cannot use a permissive observer to bypass provenance`, async f => {
    await f.receive({ omit, status: 503 });
    assert.deepEqual(f.observations, [{ ...signed, ...(omit === "MessageSid" ? { p_sid: "" } : { p_account: null }) }]);
    assert.equal(f.calls.at(-1), observe);
    assert.deepEqual(f.writes, []);
  });

  scenario(`STOP with missing ${omit} fails the existing account gate`, async f => {
    await f.receive({ body: "STOP", omit, status: 403 });
    assert.deepEqual(f.calls, ["phone_numbers", "sms_agency_policies"]);
  });
}

for (const field of ["MessageSid", "AccountSid"]) {
  scenario(`invalid signed ${field} cannot be used for a receipt`, async f => {
    await f.receive({ fields: { [field]: "malformed" }, status: 503 });
    assert.equal(f.calls.at(-1), observe);
    assert.deepEqual(f.writes, []);
  });
}

scenario("signed STOP for another account cannot record suppression or history", async f => {
  await f.receive({ body: "STOP", fields: { AccountSid: "AC" + "3".repeat(32) }, status: 403 });
  assert.deepEqual(f.calls.filter(c => c.startsWith("rpc/")), []);
});

scenario("enrolled agency requires its account and messaging service before any writes", async f => {
  f.enforce();
  await f.receive({ fields: { MessagingServiceSid: service, AccountSid: "AC" + "3".repeat(32) }, status: 403 });
  await f.receive({ fields: { MessagingServiceSid: "MG" + "4".repeat(32) }, status: 403 });
  assert.deepEqual(f.calls.filter(c => c.startsWith("rpc/")), []);
  await f.receive({ fields: { MessagingServiceSid: service } });
  assert.deepEqual(f.calls.filter(c => c.startsWith("rpc/")), [observe, write]);
  assert.deepEqual(f.writes, [signed]);
});

scenario("a missing observation result cannot be confused with false", async f => {
  f.observed = null;
  await f.receive({ status: 503 });
  assert.equal(f.calls.at(-1), observe);
  assert.deepEqual(f.writes, []);
});

for (const result of ["review", null, "unknown", { result: "stored" }, false]) {
  scenario(`unconfirmed receipt ${JSON.stringify(result)} needs reconciliation`, async f => {
    f.receipt = result;
    await f.receive({ status: 503 });
    assert.deepEqual(f.writes, [signed]);
    const phase = result === "review" ? "review" : "write";
    assert.deepEqual(f.logs, [[`[twilio-sms-webhook] ${phase} failed`, reference]]);
  });
}

scenario("response loss after a write leaves a safe diagnostic and accepts replay", async f => {
  f.loseReceipt = true;
  await f.receive({ status: 503 });
  f.loseReceipt = false;
  f.receipt = "replay";
  await f.receive();
  assert.deepEqual(f.writes, [signed, signed]);
  assert.deepEqual(f.logs, [["[twilio-sms-webhook] write failed", reference]]);
});

scenario("unknown receiving line is ignored before any writes", async f => {
  await f.receive({ line: "+12025550199" });
  assert.ok(f.calls.length && f.calls.every(c => c === "phone_numbers"));
});

scenario("receiving line lookup error stays retryable without writes", async f => {
  f.fail = "phone_numbers";
  await f.receive({ status: 503 });
  assert.deepEqual(f.calls, ["phone_numbers"]);
});

scenario("tampered STOP fails signature validation before writes", async f => {
  await f.receive({ tamper: true, status: 403 });
  assert.deepEqual(f.calls, ["phone_numbers", "sms_agency_policies", "a2p_accounts", "phone_settings"]);
});

const stops: Record<string, string>[] = [{ Body: "STOP" }, { Body: "  revoke " }, { Body: text, OptOutType: "STOP" }];
for (const fields of stops) {
  scenario(`signed ${fields.OptOutType ? "OptOutType" : fields.Body.trim()} records the opt-out before observation and history`, async f => {
    await f.receive({ fields });
    assert.deepEqual(f.calls.filter(c => c.startsWith("rpc/")), [suppression, observe, write]);
    assert.deepEqual(f.writes, [{ ...signed, p_body: fields.Body }]);
  });
}

for (const body of ["HELP", "START"]) {
  scenario(`${body} preserves the signed message without changing suppression`, async f => {
    await f.receive({ body });
    assert.deepEqual(f.calls.filter(c => c.startsWith("rpc/")), [observe, write]);
    assert.deepEqual(f.writes, [{ ...signed, p_body: body }]);
  });
}

for (const [rpc, phase] of [[suppression, "suppression"], [observe, "observation"], [write, "write"]]) {
  scenario(rpc + " failure stays retryable with no subsequent write", async f => {
    f.fail = rpc;
    await f.receive({ body: "STOP", status: 503 });
    const ordered = [suppression, observe, write];
    assert.deepEqual(f.calls.filter(c => c.startsWith("rpc/")), ordered.slice(0, ordered.indexOf(rpc) + 1));
    assert.deepEqual(f.logs, [[`[twilio-sms-webhook] ${phase} failed`, reference]]);
    f.fail = "";
    await f.receive({ body: "STOP" });
    assert.deepEqual(f.calls.slice(-3), ordered);
    assert.deepEqual(f.writes, [{ ...signed, p_body: "STOP" }]);
  });
}

scenario("legacy, mixed and rewrapped requests stay unconfirmed without a submission", async f => {
  const first_use = { sender_id: id(60), generation: 0, body: text };
  const request_id = crypto.randomUUID();
  for (const invalid of [
    { manual_v2: undefined, request_id, body: text }, { manual_v2: undefined, request_id, first_use },
    { request_id }, { request_id, manual_v2: { first_use } }, { manual_v2: undefined, body: text },
    { body: text }, { first_use }, { manual_v2: { body: text, first_use } },
    { manual_v2: { body: text, actor_id: peer } }, { manual_v2: null }, { manual_v2: [text] },
  ]) {
    const res = await f.send(invalid);
    assert.equal(res.status, 409);
    assert.equal((await res.json()).code, "SEND_REVIEW");
  }
  assert.equal(f.intents.size, 0);
  assert.equal(f.providerCalls, 0);
  assert.equal(f.messages.length, 0);
});

scenario("direct sender keeps the original body only in the send and history", async f => {
  const reply = await f.send();
  assert.equal(reply.status, 200, await reply.text());
  assert.equal(f.provider.length, 1);
  assert.deepEqual(Object.fromEntries(f.provider[0]), { From: to, To: from, Body: text });
  assert.equal(f.messages.length, 1);
  assert.equal(f.messages[0].body, text);
  assert.equal(f.messages[0].direction, "outbound");
  assert.equal(f.messages[0].organization_id, org);
  assert.equal(f.messages[0].provider_message_id, sid);
  assert.deepEqual(f.activities, [{
    organization_id: org, agent_id: owner, contact_type: "lead", contact_id: contact.id,
    activity_type: "sms", description: "Sent SMS",
  }]);
  assert.deepEqual(f.alerts, []);
});

scenario("suppressed destination reaches neither provider nor activity", async f => {
  f.permission = false;
  const reply = await f.send();
  assert.equal(reply.status, 403);
  assert.equal((await reply.json()).code, "SEND_SCOPE");
  assert.deepEqual([f.provider, f.messages, f.activities, f.alerts], [[], [], [], []]);
});

for (const route of ["direct", "preview", "enforced", "first"]) {
  scenario(route + " denies a searchable peer before any provider lookup", async f => {
    f.actor = peer;
    f.claims.sub = peer;
    f.access = false;
    const params: Row = route === "direct" ? {} : route === "preview" ? { action: "preview" } : f.enforce();
    if (route === "first") params.manual_v2 = { first_use: { sender_id: id(60), generation: 0, body: text } };
    const reply = await f.send(params);
    assert.equal(reply.status, 403);
    assert.equal((await reply.json()).code, "CONTACT_SCOPE");
    assert.equal(f.providerCalls, 0);
    assert.ok(!f.calls.includes("rpc/sms_describe_contact_sender") && !f.calls.includes("rpc/phone_number_setup_managed"));
    assert.deepEqual([f.messages, f.activities], [[], []]);
  });
}

for (const type of ["client", "recruit", "lead"]) {
  scenario(type + " direct uses the current link and ignores an older lead", async f => {
    if (type !== "lead") f.tables[type + "s"].push({ ...contact, assigned_agent_id: owner });
    const reply = await f.send({ contact_type: type, lead_id: id(888) });
    assert.equal(reply.status, 200, await reply.text());
    assert.equal(f.provider.length, 1);
    assert.equal(f.calls.filter(c => c === "rpc/manual_sms_contact_access").length, 3);
    const saved = f.messages[0];
    assert.deepEqual([saved.contact_id, saved.contact_type, saved.created_by, saved.lead_id],
      [contact.id, type, owner, type === "lead" ? contact.id : undefined]);
    assert.equal(f.activities[0].contact_type, type);
  });
}

scenario("only an absent current ID permits a legacy lead link", async f => {
  const reply = await f.send({ contact_id: null, contact_type: undefined, lead_id: contact.id });
  assert.equal(reply.status, 200, await reply.text());
  assert.equal(f.messages[0].contact_id, contact.id);
  assert.equal(f.messages[0].contact_type, "lead");
  assert.equal(f.activities[0].contact_id, contact.id);
});
scenario("unlinked and unkeyed sends fail before any submission",async f=>{
  for(const request_id of [undefined,null,"",0,"bad","00000000-0000-0000-0000-000000000000"]) {
    assert.equal((await f.send({request_id})).status,400);
  }
  assert.equal((await f.send({contact_id:undefined,contact_type:undefined,request_id:undefined})).status,403);
  assert.equal(f.intents.size,0);
  assert.equal(f.providerCalls,0);
});
scenario("preview with a body is read-only even without a request ID",async f=>{
  assert.equal((await f.send({action:"preview",request_id:undefined,body:text,manual_v2:undefined})).status,200);
  assert.equal(f.intents.size,0);
  assert.equal(f.providerCalls,0);
});
scenario("a second direct request with the same canonical ID cannot submit again after enforcement",async f=>{
  const request_id = newManualSmsRequestId();
  assert.equal((await f.send({request_id})).status,200);
  const managed = f.enforce();
  const again = await f.send({...managed,expected_sender_id:undefined,request_id:request_id.toUpperCase()});
  assert.equal((await again.json()).replayed,true);
  for(const change of [{manual_v2:{body:"changed"}},{from:otherLine},{expected_sender_id:id(60)}]) {
    const res=await f.send({...managed,expected_sender_id:undefined,request_id,...change});
    assert.equal((await res.json()).code,"SEND_REVIEW");
  }
  assert.equal(f.provider.length,1);
  assert.equal(f.messages.length,1);
});
scenario("final receipt hidden when access changes while saving",async f=>{
  f.afterSave=()=>f.access=false;
  const reply=await f.send();
  const result=await reply.json();
  assert.equal(result.code,"SEND_REVIEW");
  assert.ok(!result.message_id && !result.provider_message_id);
  assert.equal(f.provider.length,1);
});
scenario("malformed or incomplete links never fall through to the old lead or bare path", async f => {
  for (const fields of [{ contact_id: "" }, { contact_id: false }, { contact_id: "bad" },
    { contact_type: null }, { contact_type: undefined }, { contact_type: "unknown" },
    { contact_id: null, contact_type: "client" }, { contact_id: null, lead_id: "" },
    { contact_id: null, contact_type: null, lead_id: null }]) {
    const res = await f.send({ lead_id: contact.id, ...fields });
    assert.equal(res.status, 403, JSON.stringify(fields));
  }
  assert.equal(f.providerCalls, 0);
});

scenario("invalid session or asserted identity cannot be repaired by current Auth metadata", async f => {
  for (const fields of [{exp:1},{role:"service_role"},{ sub: peer }, { app_metadata: {} }, { app_metadata: null },
    { app_metadata: { organization_id: "" } }, { app_metadata: { organization_id: other } }]) {
    const saved = f.claims;
    f.claims = { ...saved, ...fields };
    assert.equal((await f.send()).status, 403);
    f.claims = saved;
  }
  for (const fields of [{ actor_id: peer }, { organization_id: other }, { view_as: true }]) {
    assert.equal((await f.send(fields)).status, 403);
  }
  f.tables.profiles.find(p => p.id === owner)!.status = "Inactive";
  assert.equal((await f.send()).status, 403);
  assert.ok(!f.calls.includes("leads") && !f.calls.includes("rpc/manual_sms_contact_access"));
  assert.equal(f.providerCalls, 0);
});
scenario("missing or malformed permission answers never grant access", async f => {
  for (const invalid of [null, "true", {}]) {
    f.access = invalid;
    assert.equal((await f.send()).status, 403);
  }
  f.fail = "rpc/manual_sms_contact_access";
  assert.equal((await f.send()).status, 503);
  assert.equal(f.providerCalls, 0);
});
scenario("direct rechecks access, phone and conversion after sender selection", async f => {
  for (const change of ["transfer", "phone", "conversion"]) {
    f.afterPermission = () => {
      if (change === "transfer") f.access = false;
      if (change === "phone") f.tables.leads[0].phone = otherLine;
      if (change === "conversion") f.tables.clients.push({ id: id(99), lead_id: contact.id, organization_id: org });
    };
    const res = await f.send();
    assert.equal((await res.json()).code, change === "transfer" ? "CONTACT_SCOPE" :
      change === "phone" ? "CONTACT_CHANGED" : "CONTACT_CONVERTED");
    f.access = true;
    f.tables.leads[0].phone = from;
  }
  assert.equal(f.provider.length, 0);
});
scenario("direct accepted with failed history has a distinct non-retryable result", async f => {
  f.fail = "messages";
  const reply = await f.send();
  assert.equal(reply.status, 503);
  assert.equal((await reply.json()).code, "SEND_ACCEPTED_REVIEW");
  assert.equal(f.provider.length, 1);
  assert.deepEqual(f.activities, []);
});
scenario("malformed provider success never creates a saved message", async f => {
  f.providerReply = () => Response.json({ sid: "bad", status: "queued" });
  const reply = await f.send();
  assert.equal(reply.status, 503);
  assert.equal((await reply.json()).code, "SEND_UNCERTAIN");
  assert.equal(f.provider.length, 1);
  assert.deepEqual([f.messages, f.activities], [[], []]);
});

for (const route of ["assigned", "override", "first", "unbound"]) {
  scenario(route + " requires current access and submits exactly once", async f => {
    const params: Row = f.enforce();
    if (route === "unbound") f.smsMode = "off";
    if (route === "first") params.manual_v2 = { first_use: { sender_id: id(60), generation: 0, body: text } };
    if (route === "override") params.override_sender_id = id(60);
    const res = await f.send(params);
    assert.equal(res.status, 200, await res.text());
    assert.equal(f.providerCalls, 3); // registration and membership lookups plus one submission
    assert.equal(f.provider.length, 1);
    assert.deepEqual(Object.fromEntries(f.provider[0]), { From: to, To: from, Body: text, MessagingServiceSid: service });
    assert.ok(f.calls.includes("rpc/manual_sms_begin"));
    assert.ok(f.calls.indexOf("rpc/manual_sms_contact_access") < f.calls.indexOf("rpc/phone_number_setup_managed"));
    assert.ok(f.calls.lastIndexOf("rpc/manual_sms_contact_access") > f.calls.indexOf("rpc/phone_number_setup_managed"));
  });
}

scenario("transfer after preparation cancels the reservation before handoff", async f => {
  f.afterPrepare = () => f.access = false;
  const res = await f.send(f.enforce());
  assert.equal(res.status, 403, await res.text());
  assert.ok(f.calls.includes("rpc/manual_sms_cancel"));
  assert.ok(!f.calls.includes("rpc/manual_sms_begin"));
  assert.equal(f.providerCalls, 2);
  assert.equal(f.provider.length, 0);
});

scenario("revoked replay with a prior dispatch hides the receipt and cannot prove non-send", async f => {
  const params = f.enforce();
  f.tables.sms_dispatches.push({ organization_id: org, actor_id: owner, request_key: "manual:" + owner + ":" + params.request_id,
    state: "accepted", message_id: id(301), provider_sid: sid });
  f.access = false;
  const result = await (await f.send(params)).json();
  assert.equal(result.code, "SEND_REVIEW");
  assert.ok(!result.message_id && !result.provider_message_id);
  assert.equal(f.providerCalls, 0);
});

scenario("manual preview checks again before returning the sender, without sending", async f => {
  const res = await f.send({ action: "preview" });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).sms.number, to);
  assert.ok(f.calls.lastIndexOf("rpc/manual_sms_contact_access") > f.calls.indexOf("rpc/sms_describe_contact_sender"));
  assert.equal(f.providerCalls, 0);
});

scenario("versioned or enforced sends cannot omit the link", async f => {
  const bare = { contact_id: undefined, contact_type: undefined };
  assert.equal((await f.send({ ...bare, actor_id: owner, organization_id: org, request_id: newManualSmsRequestId() })).status, 403);
  f.enforce();
  assert.equal((await f.send(bare)).status, 403);
  assert.equal(f.providerCalls, 0);
});

scenario("a failed activity cannot negate a saved direct receipt", async f => {
  f.fail = "contact_activities";
  const res = await f.send();
  assert.equal(res.status, 503);
  assert.equal((await res.json()).code, "SEND_ACCEPTED_REVIEW");
  assert.equal(f.messages.length,0);
  assert.equal(f.provider.length, 1);
});

scenario("a lost sender on a prior unbound intent cannot prove non-send", async f => {
  const params = f.enforce();
  f.smsMode = "off";
  f.tables.a2p_numbers = [];
  f.tables.sms_dispatches.push({ organization_id: org, actor_id: owner, request_key: "manual:" + owner + ":" + params.request_id,
    state: "attempting" });
  assert.equal((await (await f.send(params)).json()).code, "SEND_REVIEW");
  assert.equal((await (await f.send({ ...params, request_id: newManualSmsRequestId() })).json()).code, "SENDER_NOT_SELECTED");
  assert.equal(f.providerCalls, 0);
});

scenario("full international destination must match, including country code", async f => {
  f.tables.leads[0].phone = "+442025550101";
  assert.equal((await f.send()).status, 403);
  assert.equal(f.providerCalls, 0);
});

scenario("provider transport loss leaves a direct send unconfirmed", async f => {
  f.loseResponse = true;
  const result = await f.send();
  assert.equal((await result.json()).code, "SEND_UNCERTAIN");
  assert.equal(f.provider.length, 1);
  assert.equal(f.messages.length, 0);
});
