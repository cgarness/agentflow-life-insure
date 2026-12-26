// Run with the automation import map and no network permission. Use the real entry points,
// Supabase client, signature verifier and dispatch guards. Only the HTTP boundary is synthetic.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { GoTrueClient } from "https://esm.sh/@supabase/supabase-js@2";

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
const org = id(1), other = id(2), owner = id(13), peer = id(14), admin = id(11);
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
  identity?: Row;
  inboundSid = sid;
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

  // Model the existing resolver's last-ten candidate count, including cross-type collisions.
  resolve(args: Row) {
    const digits = (v: unknown) => String(v).replace(/\D/g, "").slice(-10);
    const matches = ["lead", "client", "recruit"].flatMap(type =>
      this.tables[type + "s"].filter(r => r.organization_id === args.p_org_id && digits(r.phone) === digits(args.p_phone))
        .map(r => ({ contact_type: type, contact_id: r.id, contact_name: "Private Contact" })));
    if (matches.length === 1) return { ...matches[0], resolution: "unique", match_count: 1 };
    return { resolution: matches.length ? "ambiguous" : "not_found", match_count: matches.length, contact_id: null, contact_type: null };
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
      case "rpc/resolve_inbound_contact":
        assert.equal(req.headers.get("authorization"), "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY);
        return Response.json(this.identity ?? this.resolve(data));
      case "rpc/sms_record_suppression":
        assert.deepEqual(data, { p_org: org, p_phone: from, p_reason: "stop", p_source: "inbound:" + sid });
        break;
      case "rpc/observe_contact_inbound_sms":
        assert.equal(data.p_org, data.p_to === otherLine ? other : org);
        assert.equal(data.p_from, from);
        break;
      case "messages":
        this.messages.push(data);
        this.afterSave?.();
        return Response.json({ id: id(300 + this.messages.length) }, { status: 201 });
      case "contact_activities": this.activities.push(data); break;
      case "notifications":
        // Model the real unique constraint only when the handler explicitly requests it.
        assert.equal(url.searchParams.get("on_conflict"), "user_id,event_key");
        assert.match(req.headers.get("prefer") ?? "", /resolution=ignore-duplicates/);
        for (const row of data) {
          assert.equal(row.event_key, "inbound_sms:" + (this.inboundSid || "msg:" + id(300 + this.messages.length)));
          if (!this.alerts.some(a => a.user_id === row.user_id && a.event_key === row.event_key)) this.alerts.push(row);
        }
        break;
      default: assert.fail("Unexpected write " + path);
    }
    return new Response(null, { status: 204 });
  }

  async receive({ body = text, line = to, status = 200, tamper = false } = {}) {
    const url = origin + "/functions/v1/twilio-sms-webhook";
    const form = new URLSearchParams({ From: from, To: line, Body: body, AccountSid: account, MessageSid: this.inboundSid });
    const payload = url + [...form.keys()].sort().map(k => k + form.get(k)).join("");
    const signature = createHmac("sha1", credential).update(payload).digest("base64");
    if (tamper) form.set("Body", "STOP");
    const reply = await inbound(new Request(url, { method: "POST", body: form, headers: { "X-Twilio-Signature": signature } }));
    assert.equal(reply.status, status);
    assert.match(await reply.text(), /<Response\/>$/);
    assert.equal(this.provider.length, 0);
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
    return { actor_id: this.actor, organization_id: org, request_id: crypto.randomUUID(), expected_sender_id: id(60) };
  }

  send(changes: Row = {}) {
    // The stubbed Auth endpoint verifies this same token and always returns current profile metadata.
    this.bearer = "Bearer " + encode({ alg: "HS256" }) + "." + encode(this.claims) + ".synthetic";
    return outbound(new Request(origin + "/functions/v1/twilio-sms", {
      method: "POST", headers: { Authorization: this.bearer, "Content-Type": "application/json" },
      body: JSON.stringify({ from: to, to: from, body: text, request_id: crypto.randomUUID(), contact_id: contact.id, contact_type: "lead", ...changes }),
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
          if (f.loseResponse && new Request(input, init).url.endsWith("/Messages.json")) return Promise.reject(new TypeError("Synthetic transport loss"));
          return response;
        } catch (error) {
          f.errors.push(error); // The handlers deliberately swallow some notification failures.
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

for (const type of ["lead", "client", "recruit"]) {
  scenario(type + " selects its current owner and emits only generic copies", async f => {
    if (type !== "lead") {
      f.tables.leads.shift();
      f.tables[type + "s"].push({ ...contact, phone: "(202) 555-0101", assigned_agent_id: owner });
    }
    await f.receive();
    const link = { contact_id: contact.id, contact_type: type };
    assert.equal(f.messages.length, 1);
    assert.equal(f.messages[0].body, text);
    assert.equal(f.messages[0].direction, "inbound");
    assert.equal(f.messages[0].organization_id, org);
    assert.equal(f.messages[0].provider_message_id, sid);
    assert.equal(f.messages[0].contact_id, contact.id);
    assert.equal(f.messages[0].contact_type, type);
    assert.equal(f.messages[0].lead_id, type === "lead" ? contact.id : undefined);
    assert.deepEqual(f.alerts, [{
      organization_id: org, user_id: owner, type: "inbound_sms", event_key: "inbound_sms:" + sid,
      title: "New Text Message", body: "Open the conversation to read the message.", read: false,
      action_url: `/${type}s/${contact.id}`, action_label: "View Contact", metadata: link,
    }]);
    assert.deepEqual(f.activities, [{ ...link, organization_id: org, activity_type: "sms", description: "Received SMS" }]);
    assert.ok(f.calls.indexOf("rpc/observe_contact_inbound_sms") >= 0);
    assert.ok(f.calls.indexOf("rpc/observe_contact_inbound_sms") < f.calls.indexOf("messages"));
  });
}

scenario("shared phone in grouped agency follows the receiving line", async f => {
  await f.receive({ line: otherLine });
  assert.deepEqual(f.alerts.map(a => [a.organization_id, a.user_id]), [[other, id(23)]]);
  assert.equal(f.messages[0].contact_id, id(201));
});

scenario("duplicate signed delivery leaves a single owner alert", async f => {
  await f.receive();
  f.alerts[0].read = true;
  await f.receive();
  assert.deepEqual(f.alerts.map(a => [a.user_id, a.read]), [[owner, true]]);
});

scenario("a new signed text follows a transfer in the same handler instance", async f => {
  await f.receive();
  f.tables.leads[0].user_id = peer;
  f.inboundSid = messageSid();
  await f.receive();
  assert.deepEqual(f.alerts.map(a => a.user_id), [owner, peer]);
});

scenario("transfer during message storage routes the alert to the new owner", async f => {
  f.tables.leads[0].assigned_agent_id = owner;
  f.afterSave = () => { f.tables.leads[0].user_id = peer; };
  await f.receive();
  assert.equal(f.messages[0].contact_id, contact.id);
  assert.deepEqual(f.alerts.map(a => a.user_id), [peer]);
});

for (const change of ["phone change", "owner lookup error"]) {
  scenario(change + " during storage keeps history but suppresses the alert", async f => {
    f.afterSave = () => {
      if (change === "phone change") f.tables.leads[0].phone = "+12025550199";
      else f.fail = "leads";
    };
    await f.receive();
    assert.equal(f.messages[0].contact_id, contact.id);
    assert.equal(f.messages[0].body, text);
    assert.deepEqual(f.alerts, []);
  });
}

scenario("legacy callback without a SID keeps the saved message key", async f => {
  f.inboundSid = "";
  await f.receive();
  assert.equal(f.alerts[0].event_key, "inbound_sms:msg:" + id(301));
});

scenario("only active same-agency Admins receive an explicitly unassigned lead", async f => {
  f.tables.leads[0].user_id = null;
  f.tables.leads[0].assigned_agent_id = null;
  f.tables.profiles.push(profile(17, "Admin"));
  await f.receive();
  assert.deepEqual(f.alerts.map(a => a.user_id).sort(), [admin, id(17)]);
});

for (const [label, user] of Object.entries({ inactive: id(16), foreign: id(23), missing: id(18), omitted: undefined })) {
  scenario(label + " owner never falls back to Admins", async f => {
    f.tables.leads[0].user_id = user;
    await f.receive();
    assert.equal(f.messages[0].body, text);
    assert.deepEqual(f.alerts, []);
  });
}

for (const reason of ["shared lead", "shared client", "suffix", "unknown", "resolver error", "typed error", "stale ID", "bad count"]) {
  scenario(reason + " stores unlinked history without previews", async f => {
    switch (reason) {
      case "shared lead": f.tables.leads.push({ ...contact, id: id(102), user_id: peer }); break;
      case "shared client": f.tables.clients.push({ ...contact, id: id(111), assigned_agent_id: peer }); break;
      case "suffix": f.tables.leads[0].phone = "+442025550101"; break;
      case "unknown": f.tables.leads.shift(); break;
      case "resolver error": f.fail = "rpc/resolve_inbound_contact"; break;
      case "typed error": f.fail = "leads"; break;
      case "stale ID": f.identity = { resolution: "unique", match_count: 1, contact_id: id(201), contact_type: "lead" }; break;
      case "bad count": f.identity = { resolution: "unique", match_count: 2, contact_id: contact.id, contact_type: "lead" }; break;
    }
    await f.receive();
    assert.equal(f.messages[0].body, text);
    for (const key of ["contact_id", "contact_type", "lead_id"]) assert.equal(f.messages[0][key] ?? null, null);
    assert.deepEqual(f.activities, []);
    assert.deepEqual(f.alerts, []);
  });
}

scenario("profile lookup failure suppresses the notification", async f => {
  f.fail = "profiles";
  await f.receive();
  assert.ok(f.calls.includes("profiles"));
  assert.deepEqual(f.alerts, []);
});

scenario("history insert failure cannot emit an alert or activity", async f => {
  f.fail = "messages";
  await f.receive();
  assert.ok(f.calls.includes("messages"));
  assert.deepEqual(f.alerts, []);
  assert.deepEqual(f.activities, []);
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

scenario("signed STOP is recorded before observation or contact lookup, even for ambiguous phones", async f => {
  f.tables.clients.push({ ...contact, assigned_agent_id: peer });
  await f.receive({ body: "STOP" });
  assert.deepEqual(f.calls.filter(c => c.startsWith("rpc/")), [
    "rpc/sms_record_suppression", "rpc/observe_contact_inbound_sms", "rpc/resolve_inbound_contact",
  ]);
  assert.equal(f.messages[0].body, "STOP");
  assert.deepEqual(f.alerts, []);
});

for (const rpc of ["sms_record_suppression", "observe_contact_inbound_sms"]) {
  scenario(rpc + " failure stays retryable without a partial alert", async f => {
    f.fail = "rpc/" + rpc;
    await f.receive({ body: "STOP", status: 503 });
    assert.equal(f.calls.at(-1), f.fail);
    assert.deepEqual([f.messages, f.activities, f.alerts], [[], [], []]);
  });
}

scenario("legacy direct sender keeps the original body only in the send and history", async f => {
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
    if (route === "first") Object.assign(params, { body: undefined, first_use: { sender_id: id(60), generation: 0, body: text } });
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
  assert.equal((await f.send({action:"preview",request_id:undefined})).status,200);
  assert.equal(f.intents.size,0);
  assert.equal(f.providerCalls,0);
});
scenario("a second direct request with the same canonical ID cannot submit again after enforcement",async f=>{
  const request_id = crypto.randomUUID();
  assert.equal((await f.send({request_id})).status,200);
  const managed = f.enforce();
  const again = await f.send({...managed,expected_sender_id:undefined,request_id:request_id.toUpperCase()});
  assert.equal((await again.json()).replayed,true);
  for(const change of [{body:"changed"},{from:otherLine},{expected_sender_id:id(60)}]) {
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
    if (route === "first") Object.assign(params, { body: undefined, first_use: { sender_id: id(60), generation: 0, body: text } });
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
  assert.equal((await f.send({ ...bare, actor_id: owner, organization_id: org, request_id: id(1001) })).status, 403);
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
  assert.equal((await (await f.send({ ...params, request_id: id(555) })).json()).code, "SENDER_NOT_SELECTED");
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
