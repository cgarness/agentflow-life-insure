// Loopback only. fixture.mjs verifies Docker isolation and synthetic keys before SQL is enabled.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { newManualSmsRequestId } from "../../../src/lib/sms-intent.ts";
import { settings, sql } from "../../../e2e/automations-local/fixture.mjs";
const origin = settings.API_URL;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const secret = Deno.env.get("PGRST_JWT_SECRET");
if (!secret) throw Error("Generated local signing key required");
const account = "AC" + "a".repeat(32);
Deno.env.set("TWILIO_MASTER_ACCOUNT_SID", account);
Deno.env.set("TWILIO_MASTER_AUTH_TOKEN", crypto.randomUUID());
Deno.env.set("SUPABASE_URL", origin);
Deno.env.set("SUPABASE_ANON_KEY", settings.ANON_KEY);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", settings.SERVICE_ROLE_KEY);
const id = (n: number) => "09000000-12ab-4abc-8def-" + String(n).padStart(12, "0");
const encode = (x: unknown) =>
  btoa(JSON.stringify(x)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
function claims(n: number) {
  return {
    sub: id(n),
    role: "authenticated",
    session_id: id(n + 500),
    exp: Math.floor(Date.now() / 1000) + 600,
    app_metadata: {
      organization_id: id(Math.floor(n / 10)),
      role: n % 10 === 1 ? "Admin" : n % 10 === 2 ? "Team Leader" : "Agent",
    },
  };
}
const sessions = new Map<string, ReturnType<typeof claims>>();
function token(n: number) {
  const c = claims(n);
  const data = encode({ typ: "JWT", alg: "HS256" }) + "." + encode(c);
  const jwt = "Bearer " + data + "." + createHmac("sha256", secret!).update(data).digest("base64url");
  sessions.set(jwt, c);
  return jwt;
}
if (!Deno.env.get("PGOPTIONS")?.includes("agentflow.synthetic_channels=on")) {
  throw Error("Synthetic channels required");
}
sql(`
-- Isolated SMS tests only. These records are destroyed with the disposable database.
BEGIN;
SET LOCAL agentflow.synthetic_channels = 'on';
DO $$ BEGIN IF current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on'
 THEN RAISE EXCEPTION 'Expected synthetic SMS database'; END IF; END $$;
CREATE OR REPLACE FUNCTION pg_temp.manual_id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('09000000-12ab-4abc-8def-'||lpad(n::text,12,'0'))::uuid
$$;
INSERT INTO public.organizations(id,name,slug)
SELECT pg_temp.manual_id(n),'Synthetic handoff '||n,'synthetic-handoff-'||n FROM generate_series(1,4) n;
INSERT INTO auth.users(id,email)
SELECT pg_temp.manual_id(n),'manual-'||n||'@example.invalid' FROM generate_series(11,44) n WHERE n%10 BETWEEN 1 AND 4;
INSERT INTO public.profiles(id,organization_id,role,status,email)
SELECT pg_temp.manual_id(n),pg_temp.manual_id(n/10),CASE n%10 WHEN 1 THEN 'Admin' WHEN 2 THEN 'Team Leader' ELSE 'Agent' END,
 'Active','manual-'||n||'@example.invalid' FROM generate_series(11,44) n WHERE n%10 BETWEEN 1 AND 4
ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id, role=excluded.role,status='Active',is_super_admin=false;
UPDATE public.profiles SET upline_id=pg_temp.manual_id(n-1) FROM unnest(ARRAY[13,23,33,43]) n WHERE id=pg_temp.manual_id(n);
UPDATE public.profiles SET upline_id=upline_id FROM unnest(ARRAY[13,23,33,43]) n WHERE id=pg_temp.manual_id(n);
INSERT INTO private.communications_agreement_acceptances(actor_id,organization_id,version,terms_text)
SELECT pg_temp.manual_id(n),pg_temp.manual_id(n/10),version,terms_text
 FROM private.current_communications_agreement() CROSS JOIN generate_series(11,44) n WHERE n%10 BETWEEN 1 AND 4;
INSERT INTO auth.sessions(id,user_id,created_at)
SELECT pg_temp.manual_id(n+500),pg_temp.manual_id(n),now() FROM generate_series(11,44) n WHERE n%10 BETWEEN 1 AND 4;
INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,imported_by_user_id,phone)
SELECT pg_temp.manual_id(n*100+i),pg_temp.manual_id(n),pg_temp.manual_id(n*10+3),pg_temp.manual_id(n*10+3),
 pg_temp.manual_id(n*10+3),'20255501'||n||i FROM generate_series(1,4)n CROSS JOIN generate_series(1,9)i;
INSERT INTO public.phone_numbers(id,organization_id,phone_number,status,assignment_type,is_default,twilio_sid,daily_call_limit)
 SELECT pg_temp.manual_id(600+n),pg_temp.manual_id(n),'+1206555018'||n,'active','agency',true,'PN'||repeat('b',31)||n,500 FROM generate_series(1,4)n;
INSERT INTO public.phone_settings(organization_id,account_sid,auth_token)
 SELECT pg_temp.manual_id(n),'AC'||repeat('a',32),gen_random_uuid()::text FROM unnest(ARRAY[1,4]) n;
INSERT INTO public.sms_agency_policies(organization_id,enforced,send_enabled,uv_profile_id,uv_project,sender_name,selected_phone_ids,active_from)
 SELECT pg_temp.manual_id(n),true,true,pg_temp.manual_id(n*10+1),'jzdzeevjpootbeuniygx','Synthetic agency',ARRAY[pg_temp.manual_id(600+n)],now()-interval '1 hour' FROM unnest(ARRAY[2,3])n;
INSERT INTO public.a2p_accounts(organization_id,account_sid,account_scope,primary_profile_sid,fee_version,fees,fees_valid_until,enabled,sms_enforced)
 SELECT pg_temp.manual_id(n),'AC'||repeat('a',32),'master','BU'||repeat('b',31)||n,'synthetic','[{"amount":0}]',now()+interval '1 day',true,true FROM unnest(ARRAY[2,3])n;
INSERT INTO public.a2p_registrations(organization_id,created_by,account_sid,brand_status,identity_status,campaign_status,messaging_service_sid,is_test,last_synced_at)
 SELECT pg_temp.manual_id(n),pg_temp.manual_id(n*10+1),'AC'||repeat('a',32),'APPROVED','VERIFIED','VERIFIED','MG'||repeat('c',31)||n,false,now() FROM unnest(ARRAY[2,3])n;
INSERT INTO public.a2p_numbers(organization_id,phone_number_id,phone_sid,messaging_service_sid,status,pool_member,checked_at)
 SELECT pg_temp.manual_id(n),pg_temp.manual_id(600+n),'PN'||repeat('b',31)||n,'MG'||repeat('c',31)||n,'registered',true,now() FROM unnest(ARRAY[2,3])n;
INSERT INTO private.contact_number_reconciliation(organization_id,complete) VALUES(pg_temp.manual_id(3),true);
SELECT public.set_contact_number_modes(pg_temp.manual_id(3),'enforced','enforced');
SELECT public.set_contact_number_modes(pg_temp.manual_id(4),'shadow','shadow');
COMMIT;
`);
type Row = Record<string, unknown>;
type Handler = (req: Request) => Promise<Response>;
let handler: Handler;
const realFetch = globalThis.fetch;
let submitted = 0;
type Hook = (path: string) => Promise<void> | void;
let beforeDb: Hook = () => {};
let afterDb: Hook = () => {};
let provider = () => Response.json({ sid: "SM" + crypto.randomUUID().replaceAll("-", ""), status: "queued" });
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init);
  const u = new URL(req.url);
  if (u.origin === origin && u.pathname === "/auth/v1/user") {
    const c = sessions.get(req.headers.get("authorization") ?? "");
    return c ? Response.json({ ...c, id: c.sub }) : Response.json({}, { status: 401 });
  }
  if (u.origin === origin && u.pathname.startsWith("/rest/v1/")) {
    await beforeDb(u.pathname);
    const res = await realFetch(req, { redirect: "error" });
    try {
      await afterDb(u.pathname);
    } catch (error) {
      await res.body?.cancel();
      throw error;
    }
    return res;
  }
  if (
    req.method === "GET" && (u.origin === "https://api.twilio.com" || u.origin === "https://messaging.twilio.com")
  ) {
    const n = u.pathname.match(/PNb{31}([23])(?:\.json)?$/)?.[1];
    assert.ok(n);
    return Response.json({
      sid: "PN" + "b".repeat(31) + n,
      phone_number: "+1206555018" + n,
      capabilities: { sms: true },
      account_sid: account,
      service_sid: "MG" + "c".repeat(31) + n,
    });
  }
  assert.equal(u.href, "https://api.twilio.com/2010-04-01/Accounts/" + account + "/Messages.json");
  assert.equal(req.method, "POST");
  submitted++;
  return provider();
};
const serve = Object.getOwnPropertyDescriptor(Deno, "serve")!;
try {
  Object.defineProperty(Deno, "serve", {
    configurable: true,
    value: (fn: Handler) => {
      handler = fn;
    },
  });
  await import("../../../supabase/functions/twilio-sms/index.ts");
} finally {
  Object.defineProperty(Deno, "serve", serve);
}
function payload(org: number, slot = 1, actor = org * 10 + 3) {
  const base = {
    to: "+120255501" + org + slot,
    from: "+1206555018" + org,
    contact_type: "lead",
    contact_id: id(org * 100 + slot),
    actor_id: id(actor),
    organization_id: id(org),
    request_id: newManualSmsRequestId(),
  };
  const body = "Synthetic handoff";
  return org === 3
    ? { ...base, expected_sender_id: id(603), manual_v2: { first_use: { sender_id: id(603), generation: 0, body } } }
    : { ...base, manual_v2: { body } };
}
async function send(data: Row, actor: number) {
  const res = await handler(
    new Request(origin + "/functions/v1/twilio-sms", {
      method: "POST",
      headers: { Authorization: token(actor), "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  );
  const json = await res.json();
  return { status: res.status, json };
}
const transfer = (org: number, i: number) =>
  sql(
    "update public.leads set user_id='" + id(org * 10 + 4) + "', assigned_agent_id='" + id(org * 10 + 4) +
      "' where id='" + id(100 * org + i) + "'",
  );
const report = (name: string, before: number, expected: number) => {
  assert.equal(submitted - before, expected, name);
  console.log(name, "simulated submissions", submitted - before);
};
function refuse(r: Awaited<ReturnType<typeof send>>) {
  assert.ok(r.status >= 400 && !r.json.success, "request unexpectedly allowed");
  assert.equal(r.json.provider_message_id, undefined);
  assert.equal(r.json.message_id, undefined);
}
const reset: Hook = () => {};
const accepted = provider;
const count = (table: string, org: number, slot: number) =>
  Number(
    sql(
      "select count(*) from " + table + " where organization_id='" + id(org) + "' and contact_id='" +
        id(org * 100 + slot) + "'",
    ),
  );
const begin = "/rest/v1/rpc/manual_sms_begin", prep = "/rest/v1/rpc/manual_sms_prepare";
const label = ["", "direct", "managed", "first use", "shadow"];
for (const org of [1, 2, 3, 4]) {
  const owner = org * 10 + 3, peer = owner + 1, action = payload(org);
  const initial = submitted;
  refuse(await send({ ...action, actor_id: id(peer) }, peer));
  refuse(await send({ ...action, view_as: true }, owner));
  refuse(await send({ ...action, request_id: undefined }, owner));
  refuse(await send({ ...action, contact_id: undefined, contact_type: undefined }, owner));
  refuse(await send({ ...action, contact_id: undefined, contact_type: undefined, request_id: undefined }, owner));
  refuse(await send({ ...action, to: "+12025550199" }, owner));
  const { manual_v2, ...identity } = action;
  const old = { ...identity, request_id: crypto.randomUUID(), ...manual_v2 };
  for (const request of [old, { ...action, request_id: old.request_id }, { ...action, ...manual_v2 }]) {
    const held = await send(request, owner);
    assert.equal(held.status, 409);
    assert.equal(held.json.code, "SEND_REVIEW");
  }
  assert.equal(count("private.manual_sms_requests", org, 1), 0);
  assert.equal(count("public.messages", org, 1), 0);
  assert.equal(count("public.contact_activities", org, 1), 0);
  report(label[org] + " invalid or denied", initial, 0);

  // Two clients reach the first mutating RPC before either is allowed to proceed.
  const stage = org === 1 || org === 4 ? begin : prep;
  let arrivals = 0;
  const barrier = Promise.withResolvers<void>();
  const timer = setTimeout(() => barrier.reject(Error("handoff barrier timeout")), 8000);
  beforeDb = async (path) => {
    if (path !== stage) return;
    if (++arrivals === 2) barrier.resolve();
    await barrier.promise;
  };
  let results;
  try {
    results = await Promise.all([
      send(action, owner),
      send({ ...action, request_id: action.request_id.toUpperCase() }, owner),
    ]);
  } finally {
    clearTimeout(timer);
    beforeDb = reset;
  }
  assert.equal(arrivals, 2);
  assert.equal(results.filter((r) => r.json.success && !r.json.replayed).length, 1);
  const winner = results.find((r) => r.json.success && !r.json.replayed)!;
  const replay = await send(action, owner);
  assert.equal(replay.json.replayed, true);
  assert.equal(replay.json.message_id, winner.json.message_id);
  assert.match(replay.json.provider_message_id, /^SM[a-f0-9]{32}$/);
  refuse(await send({ ...action, from: "+12065550189" }, owner));
  if (manual_v2.first_use) {
    refuse(await send({ ...action, manual_v2: { first_use: { ...manual_v2.first_use, generation: 1 } } }, owner));
  } else refuse(await send({ ...action, manual_v2: { body: "Changed" } }, owner));
  assert.equal(count("private.manual_sms_requests", org, 1), 1);
  assert.equal(count("public.messages", org, 1), 1);
  assert.ok(count("public.contact_activities", org, 1) <= 1);
  report(label[org] + " concurrent pair, replay and changed intent", initial, 1);

  // A transfer commits after the caller checks, immediately before the DB's final decision.
  const second = payload(org, 2);
  let hit = false;
  beforeDb = (path) => {
    if (path === begin) {
      hit = true;
      transfer(org, 2);
    }
  };
  refuse(await send(second, owner));
  beforeDb = reset;
  assert.ok(hit);
  assert.equal(count("public.messages", org, 2), 0);
  assert.equal(count("public.contact_activities", org, 2), 0);
  report(label[org] + " transfer before grant", initial + 1, 0);

  // Reverse the order. A committed grant may already be underway, but a receipt is now private.
  const third = payload(org, 3);
  hit = false;
  afterDb = (path) => {
    if (path === begin) {
      hit = true;
      transfer(org, 3);
    }
  };
  refuse(await send(third, owner));
  afterDb = reset;
  assert.ok(hit);
  refuse(await send(third, owner));
  report(label[org] + " transfer after grant, restricted replay", initial + 1, 1);

  const fourth = payload(org, 4);
  hit = false;
  afterDb = (path) => {
    if (path === begin) {
      hit = true;
      throw Error("synthetic lost response");
    }
  };
  refuse(await send(fourth, owner));
  afterDb = reset;
  assert.ok(hit);
  refuse(await send(fourth, owner));
  report(label[org] + " lost grant response and retry", initial + 2, 0);
  const fifth = payload(org, 5);
  provider = () => Response.json({}, { status: 503 });
  refuse(await send(fifth, owner));
  provider = accepted;
  refuse(await send(fifth, owner));
  report(label[org] + " provider unavailable and retry", initial + 2, 1);
}
// Pause after the transaction has committed. The contender must never receive
// the owner's private grant or cancel a still-unsettled request.
for (const [org, stage] of [[1, begin], [2, prep], [2, begin], [3, prep], [3, begin]] as const) {
  const owner = org * 10 + 3;
  const action = payload(org, org === 3 ? (stage === prep ? 8 : 9) : 1);
  const atGate = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  const initial = submitted;
  const timeout = setTimeout(() => {
    atGate.reject(Error("commit barrier timeout"));
    release.resolve();
  }, 8000);
  afterDb = async (path) => {
    if (path !== stage) return;
    afterDb = reset;
    atGate.resolve();
    await release.promise;
  };
  const winner = send(action, owner);
  try {
    await atGate.promise;
    refuse(await send(action, owner));
    assert.equal(submitted, initial);
  } finally {
    release.resolve();
    clearTimeout(timeout);
    afterDb = reset;
  }
  assert.equal((await winner).json.success, true);
  assert.equal((await send(action, owner)).json.replayed, true);
  report(label[org] + (stage === prep ? " while prepared" : " while attempting"), initial, 1);
}
const priorChecks = submitted;
const preview = payload(1);
assert.equal((await send({ ...preview, action: "preview", request_id: undefined }, 13)).status, 200);
assert.equal(count("private.manual_sms_requests", 1, 1), 2);
report("preview with text", priorChecks, 0);
const lost = payload(1);
afterDb = (path) => {
  if (path.endsWith("/manual_sms_finish")) throw Error("synthetic receipt response loss");
};
const result = await send(lost, 13);
afterDb = reset;
assert.ok(result.json.success);
assert.equal((await send(lost, 13)).json.replayed, true);
report("lost finish response and replay", priorChecks, 1);
const missing = payload(1);
provider = () => Response.json({ status: "queued" });
refuse(await send(missing, 13));
provider = accepted;
refuse(await send(missing, 13));
report("missing provider SID and replay", priorChecks + 1, 1);
const reserved = payload(2);
afterDb = (path) => {
  if (path === prep) throw Error("synthetic prepare response loss");
};
refuse(await send(reserved, 23));
afterDb = reset;
refuse(await send(reserved, 23));
report("stranded preparation and replay", priorChecks + 2, 0);
const late = payload(1);
provider = () => {
  throw Error("synthetic lost provider response");
};
refuse(await send(late, 13));
provider = accepted;
refuse(await send(late, 13));
report("transport loss and replay", priorChecks + 2, 1);
const legacy = payload(4);
const migrated = { ...legacy, contact_id: undefined, contact_type: undefined, lead_id: legacy.contact_id };
assert.equal((await send(migrated, 43)).json.success, true);
assert.equal((await send(legacy, 43)).json.replayed, true);
report("legacy lead and equivalent typed replay", priorChecks + 3, 1);
const firstAgency = payload(1);
const otherAgency = { ...payload(2), request_id: firstAgency.request_id };
const otherActor = { ...firstAgency, actor_id: id(11) };
for (const [data, actor] of [[firstAgency, 13], [otherAgency, 23], [otherActor, 11]] as const) {
  const result = await send(data, actor);
  assert.ok(result.json.success && !result.json.replayed);
}
report("same UUID scoped to real actor and organization", priorChecks + 4, 3);
const checkpoint = submitted;
const single = payload(1, 6);
provider = () => Response.json({ code: "21610" }, { status: 400 });
refuse(await send(single, 13));
provider = accepted;
refuse(await send({ ...single, request_id: newManualSmsRequestId() }, 13));
assert.equal(
  sql(
    "select count(*) from private.communications_local_sms_restrictions where organization_id='" + id(1) +
      "' and phone_e164='" + single.to + "'",
  ),
  "1",
);
report("provider suppression and fresh intent", checkpoint, 1);
const beforeManagedBlock = submitted;
const blocked = payload(2, 6);
provider = () => Response.json({ code: 21610 }, { status: 400 });
refuse(await send(blocked, 23));
provider = accepted;
refuse(await send({ ...blocked, request_id: newManualSmsRequestId() }, 23));
assert.equal(
  sql(
    "select count(*) from public.sms_suppressions where organization_id='" + id(2) + "' and phone_e164='" +
      blocked.to + "'",
  ),
  "1",
);
report("managed provider suppression and fresh intent", beforeManagedBlock, 1);
const beforeRaces = submitted;
async function changed(org: number, slot: number, statement: string) {
  let fired = false;
  beforeDb = (path) => {
    if (path === begin) {
      fired = true;
      sql(statement);
    }
  };
  refuse(await send(payload(org, slot), org * 10 + 3));
  beforeDb = reset;
  assert.ok(fired);
  assert.equal(count("public.messages", org, slot), 0);
  assert.equal(count("public.contact_activities", org, slot), 0);
}
await changed(1, 7, "update public.leads set phone='2025550196' where id='" + id(107) + "'");
await changed(
  1,
  8,
  "insert into public.clients(organization_id,assigned_agent_id,lead_id) values('" + id(1) + "','" + id(14) +
    "','" + id(108) + "')",
);
await changed(2, 7, "update public.leads set status='DNC' where id='" + id(207) + "'");
await changed(
  2,
  8,
  "update public.sms_agency_policies set send_enabled=false where organization_id='" + id(2) + "'",
);
await changed(
  3,
  6,
  "select public.sms_record_suppression('" + id(3) + "','" + payload(3, 6).to + "','stop','synthetic-stop')",
);
await changed(
  3,
  7,
  "update public.a2p_numbers set checked_at=null,status='unregistered' where organization_id='" + id(3) + "'",
);
await changed(4, 6, "delete from public.leads where id='" + id(406) + "'");
await changed(4, 7, "delete from private.communications_agreement_acceptances where actor_id='" + id(43) + "'");
report("phone, conversion, DNC, settings, STOP, registration, deletion, agreement races", beforeRaces, 0);
globalThis.fetch = realFetch;
console.log("PASS manual handoff native");
