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
      { phone_number: to, organization_id: org, status: "Active" },
      { phone_number: otherLine, organization_id: other, status: "Active" },
    ],
    phone_settings: [{ organization_id: org, account_sid: account, auth_token: credential }],
    sms_agency_policies: [], a2p_accounts: [],
  };
  messages: Row[] = [];
  activities: Row[] = [];
  alerts: Row[] = [];
  calls: string[] = [];
  provider: URLSearchParams[] = [];
  errors: unknown[] = [];
  fail = "";
  permission = true;
  identity?: Row;
  inboundSid = sid;
  afterSave?: () => void;

  // Project exactly the fields requested, so omitting a required owner cannot pass.
  read(table: string, query: URLSearchParams) {
    let rows = this.tables[table];
    assert.ok(rows, "Unexpected table " + table);
    for (const [key, value] of query) {
      if (key === "select" || key === "limit") continue;
      if (value.startsWith("eq.")) rows = rows.filter(r => r[key] === value.slice(3));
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
    if (url.href === `https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`) {
      assert.equal(req.method, "POST");
      this.provider.push(new URLSearchParams(await req.text()));
      return Response.json({ sid, status: "queued" });
    }
    assert.equal(url.origin, origin, "External transport denied");
    if (url.pathname === "/auth/v1/user") return Response.json({ id: owner });
    assert.ok(url.pathname.startsWith("/rest/v1/"));
    const path = url.pathname.slice("/rest/v1/".length);
    this.calls.push(path);
    if (this.fail === path) return Response.json({ message: "fixture error" }, { status: 400 });
    if (req.method === "GET") return this.read(path, url.searchParams);
    assert.equal(req.method, "POST");
    const data = await req.json();
    switch (path) {
      case "rpc/get_my_communications_agreement":
        return Response.json({ accepted: true, actor_id: owner, organization_id: org, version: "fixture" });
      case "rpc/sticky_number_guard": return Response.json({ voice: "off", sms: "off" });
      case "rpc/phone_number_setup_managed": return Response.json({ managed: false });
      case "rpc/authorize_manual_sms_destination":
        assert.deepEqual(data, { p_org: org, p_actor: owner, p_phone: from });
        return Response.json(this.permission);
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

  send() {
    return outbound(new Request(origin + "/functions/v1/twilio-sms", {
      method: "POST", headers: { Authorization: "Bearer " + crypto.randomUUID(), "Content-Type": "application/json" },
      body: JSON.stringify({ from: to, to: from, body: text, contact_id: contact.id, contact_type: "lead" }),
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
          return await f.request(new Request(input, init));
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
  assert.equal((await reply.json()).code, "SMS_SUPPRESSED");
  assert.deepEqual([f.provider, f.messages, f.activities, f.alerts], [[], [], [], []]);
});
