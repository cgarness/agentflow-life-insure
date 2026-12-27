// Last test in a disposable SMS history. fixture.mjs verifies the local keys,
// database label and isolated network. No Twilio, delivery worker or real user.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { settings, sql } from "../../../e2e/automations-local/fixture.mjs";

const origin = settings.API_URL;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.ok(Deno.env.get("PGOPTIONS")?.includes("agentflow.synthetic_channels=on"));
// The browser agency already owns its synthetic messaging service in the shared history.
// Use this fixture's UUIDs for distinct, deterministic 32-hex provider identifiers.
const id = (n: number) => "09d00000-12ab-4abc-8def-" + String(n).padStart(12, "0");
const providerSid = (prefix: string, n: number) => prefix + id(n).replaceAll("-", "");
const account = providerSid("AC", 1);
const service = providerSid("MG", 1);
const token = crypto.randomUUID();
const legacyToken = crypto.randomUUID();
Deno.env.set("SUPABASE_URL", origin);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", settings.SERVICE_ROLE_KEY);
Deno.env.set("TWILIO_MASTER_ACCOUNT_SID", account);
Deno.env.set("TWILIO_MASTER_AUTH_TOKEN", token);
Deno.env.set("TWILIO_AUTH_TOKEN", legacyToken);

const sid = (n: number) => providerSid("SM", n);
const line = "+12065550174", legacy = "+12065550175";
const from = (n: number) => "+1202555019" + n;
const org = id(1), owner = id(13), peer = id(14);
sql(`
BEGIN;
SET LOCAL agentflow.synthetic_channels='on';
INSERT INTO public.organizations(id,name,slug)
VALUES ('${org}','Inbound','inbound-test'), ('${id(2)}','Legacy','inbound-legacy');
INSERT INTO auth.users(id,email) VALUES
  ('${id(11)}','inbound-admin@example.invalid'), ('${owner}','inbound-owner@example.invalid'),
  ('${peer}','inbound-peer@example.invalid');
INSERT INTO public.profiles(id,organization_id,role,status,email)
SELECT id,'${org}',CASE WHEN id='${id(11)}' THEN 'Admin' ELSE 'Agent' END,'Active',email
FROM auth.users WHERE id IN ('${id(11)}','${owner}','${peer}')
ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,
  role=excluded.role,status='Active',is_super_admin=false;
INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,imported_by_user_id,phone)
SELECT ('09d00000-12ab-4abc-8def-00000000010'||n)::uuid,'${org}','${owner}','${owner}','${owner}',
  '(202) 555-019'||n FROM generate_series(1,6) n;
INSERT INTO public.phone_numbers(id,organization_id,phone_number,status,assignment_type,is_default,twilio_sid,daily_call_limit)
VALUES ('${id(61)}','${org}','${line}','active','agency',true,'${providerSid("PN", 61)}',500),
       ('${id(62)}','${id(2)}','${legacy}','active','agency',true,'${providerSid("PN", 62)}',500);
INSERT INTO public.sms_agency_policies(organization_id,enforced,send_enabled,uv_profile_id,uv_project,sender_name,selected_phone_ids,active_from)
VALUES ('${org}',true,true,'${id(11)}','jzdzeevjpootbeuniygx','Synthetic inbound',ARRAY['${id(61)}'::uuid],now()-interval '1 hour');
INSERT INTO public.a2p_accounts(organization_id,account_sid,account_scope,primary_profile_sid,fee_version,fees,fees_valid_until,enabled,sms_enforced)
VALUES ('${org}','${account}','master','${providerSid("BU", 1)}','synthetic','[{"amount":0}]',now()+interval '1 day',true,true);
INSERT INTO public.a2p_registrations(organization_id,created_by,account_sid,brand_status,identity_status,campaign_status,messaging_service_sid,is_test,last_synced_at)
VALUES ('${org}','${id(11)}','${account}','APPROVED','VERIFIED','VERIFIED','${service}',false,now());

-- Count committed calls made by workflow_message_insert_trigger through the real
-- handle_message_workflow_events and its public wrapper. Only the downstream
-- transport is substituted. No body is captured, and a rollback undoes the count.
CREATE TABLE private.inbound_test_original AS SELECT
  pg_get_functiondef('private.workflow_dispatch_event(uuid,text,text,uuid,text,jsonb)'::regprocedure) AS definition;
CREATE TABLE private.inbound_test_dispatch(message_id uuid, contact_id uuid);
CREATE OR REPLACE FUNCTION private.workflow_dispatch_event(p_org_id uuid,p_trigger_type text,
 p_trigger_key text,p_contact_id uuid,p_contact_type text DEFAULT 'lead',p_metadata jsonb DEFAULT '{}')
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF p_org_id='${org}' AND p_trigger_type='sms_received' THEN
    INSERT INTO private.inbound_test_dispatch VALUES ((p_metadata->>'message_id')::uuid,p_contact_id);
  END IF;
END $$;

-- A pair of HTTP requests alone does not prove overlap. Hold the first write
-- until a second backend is actually blocked by this transaction, or fail.
CREATE TABLE private.inbound_test_overlap(holder integer,waiter integer);
CREATE FUNCTION private.inbound_test_gate() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE deadline timestamptz := clock_timestamp()+interval '5 seconds'; waiter integer;
BEGIN
  LOOP
    SELECT l.pid INTO waiter FROM pg_catalog.pg_locks l
      WHERE NOT l.granted AND pg_backend_pid()=ANY(pg_blocking_pids(l.pid)) LIMIT 1;
    EXIT WHEN FOUND;
    IF clock_timestamp()>deadline THEN RAISE EXCEPTION 'Expected two concurrent transactions'; END IF;
    PERFORM pg_sleep(0.01);
  END LOOP;
  INSERT INTO private.inbound_test_overlap VALUES(pg_backend_pid(),waiter);
  RETURN NEW;
END $$;
CREATE TRIGGER inbound_test_gate BEFORE INSERT ON public.messages FOR EACH ROW
  WHEN (NEW.provider_message_id='${sid(1)}') EXECUTE FUNCTION private.inbound_test_gate();
CREATE FUNCTION private.inbound_test_abort() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  RAISE EXCEPTION 'Synthetic alert failure';
END $$;
CREATE TRIGGER inbound_test_abort BEFORE INSERT ON public.notifications FOR EACH ROW
  WHEN (NEW.event_key='inbound_sms:${sid(2)}') EXECUTE FUNCTION private.inbound_test_abort();
CREATE FUNCTION private.inbound_test_skip() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  RETURN NULL;
END $$;
COMMIT;
`);

const realFetch = globalThis.fetch;
const calls: string[] = [];
const observations: unknown[] = [];
const outcomes: unknown[] = [];
let beforeWrite = () => {};
let dropReply = false;
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init);
  const u = new URL(req.url);
  if (u.origin !== origin || !u.pathname.startsWith("/rest/v1/")) throw Error("Local database only");
  const rpc = u.pathname.split("/rpc/")[1];
  if (rpc) calls.push(rpc);
  if (rpc === "store_inbound_sms") beforeWrite();
  const res = await realFetch(req);
  if (rpc === "observe_receipted_inbound_sms" || rpc === "store_inbound_sms") {
    const value = await res.clone().json();
    (rpc === "observe_receipted_inbound_sms" ? observations : outcomes).push(res.ok ? value : value.message);
    if (rpc === "store_inbound_sms" && res.ok && dropReply) {
      dropReply = false;
      throw new TypeError("Synthetic loss after commit");
    }
  }
  return res;
};

type Handler = (req: Request) => Promise<Response>;
const handlers: Handler[] = [];
const serve = Object.getOwnPropertyDescriptor(Deno, "serve")!;
try {
  Object.defineProperty(Deno, "serve", { configurable: true, value: (fn: Handler) => handlers.push(fn) });
  await import("../../../supabase/functions/twilio-sms-webhook/index.ts");
} finally {
  Object.defineProperty(Deno, "serve", serve);
}
assert.equal(handlers.length, 1);

async function deliver(n: number, expected: number, changes: Record<string, string | null> = {}) {
  const params: Record<string, string> = {
    To: line, From: from(n), Body: n === 2 ? "STOP" : "Synthetic inbound",
    AccountSid: account, MessagingServiceSid: service, MessageSid: sid(n),
  };
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete params[key];
    else params[key] = value;
  }
  const url = origin + "/functions/v1/twilio-sms-webhook";
  const data = url + Object.keys(params).sort().map((key) => key + params[key]).join("");
  const signature = createHmac("sha1", params.To === legacy ? legacyToken : token).update(data).digest("base64");
  const res = await handlers[0](new Request(url, {
    method: "POST", headers: { "X-Twilio-Signature": signature }, body: new URLSearchParams(params),
  }));
  assert.equal(res.status, expected, "signed delivery " + n + ", last RPC " + calls.at(-1));
  assert.equal(await res.text(), '<?xml version="1.0" encoding="UTF-8"?><Response/>');
}

// Count each durable effect separately, matching dispatch to the actual saved ID.
function check(n: number, expectedOwner: string | null) {
  const contact = id(100 + n);
  const result = sql(`SELECT
    (SELECT count(*) FROM private.inbound_sms_receipts WHERE organization_id='${org}' AND provider_sid='${sid(n)}') receipts,
    (SELECT count(*) FROM public.messages WHERE organization_id='${org}' AND provider_message_id='${sid(n)}') messages,
    (SELECT count(*) FROM private.inbound_sms_receipts r JOIN public.messages m ON m.id=r.message_id
      JOIN private.inbound_test_dispatch d ON d.message_id=m.id AND d.contact_id=m.contact_id
      WHERE r.organization_id='${org}' AND r.provider_sid='${sid(n)}' AND m.contact_id='${contact}') triggers,
    (SELECT count(*) FROM public.contact_activities WHERE organization_id='${org}'
      AND contact_id='${contact}' AND activity_type='sms' AND description='Received SMS') activities,
    (SELECT coalesce(string_agg(user_id::text,','),'') FROM public.notifications
      WHERE organization_id='${org}' AND event_key='inbound_sms:${sid(n)}')`);
  assert.equal(result, expectedOwner ? "1|1|1|1|" + expectedOwner : "0|0|0|0|", "durable effects for " + n);
}

// Legacy non-STOP callbacks reach the real observer. A missing account must
// travel as SQL NULL rather than silently selecting a different RPC signature.
for (const field of ["MessageSid", "AccountSid"]) {
  await deliver(4, 503, { To: legacy, [field]: null });
  assert.equal(observations.at(-1), "affinity_inbound_provenance");
}
assert.deepEqual(calls, ["observe_receipted_inbound_sms", "observe_receipted_inbound_sms"]);
await deliver(4, 403, { AccountSid: "AC" + "e".repeat(32) });
await deliver(4, 403, { MessagingServiceSid: "MG" + "e".repeat(32) });
assert.equal(calls.length, 2);
assert.equal(sql(`SELECT count(*) FROM private.inbound_sms_receipts WHERE organization_id IN ('${org}','${id(2)}')`), "0");
console.log("PASS real observer rejects absent provenance and current agency account/service checks precede storage");

await Promise.all([deliver(1, 200), deliver(1, 200)]);
assert.deepEqual(outcomes.slice().sort(), ["replay", "stored"]);
assert.deepEqual(observations.slice(-2).sort(), [false, true]);
assert.equal(sql("SELECT count(*) FROM private.inbound_test_overlap WHERE holder<>waiter"), "1");
check(1, owner);
sql("DROP TRIGGER inbound_test_gate ON public.messages");
console.log("PASS two overlapping backend sessions, one stored message, activity, alert and workflow trigger call");

// STOP and observation have committed before the injected alert failure.
// A duplicate observation returning false must not prevent a successful retry.
calls.length = 0;
await deliver(2, 503);
assert.deepEqual(calls, ["sms_record_suppression", "observe_receipted_inbound_sms", "store_inbound_sms"]);
assert.equal(outcomes.at(-1), "Synthetic alert failure");
const suppression = `SELECT
  (SELECT count(*) FROM public.sms_suppressions WHERE organization_id='${org}' AND phone_e164='${from(2)}') suppressions,
  (SELECT count(*) FROM public.sms_suppression_events WHERE organization_id='${org}' AND source_id='inbound:${sid(2)}') events,
  (SELECT count(*) FROM private.contact_number_inbound_sms WHERE organization_id='${org}' AND provider_sid='${sid(2)}') observations`;
assert.equal(sql(suppression), "1|1|1");
check(2, null);
sql("DROP TRIGGER inbound_test_abort ON public.notifications");
await deliver(2, 200);
await deliver(2, 200);
assert.deepEqual(observations.slice(-3), [false, false, false]);
assert.deepEqual(outcomes.slice(-2), ["stored", "replay"]);
assert.equal(sql(suppression), "1|1|1");
check(2, owner);
console.log("PASS durable STOP survives full writer rollback and retry with one committed workflow trigger call");

// Transfer between observation and write, then lose the successful response
// and transfer back. No new selection or reset of read/dismissal state.
beforeWrite = () => sql(`UPDATE public.leads SET user_id='${peer}',assigned_agent_id='${peer}' WHERE id='${id(103)}'`);
dropReply = true;
await deliver(3, 503);
beforeWrite = () => {};
assert.equal(dropReply, false);
assert.equal(outcomes.at(-1), "stored");
check(3, peer);
sql(`UPDATE public.notifications SET read=true,dismissed_at=now() WHERE event_key='inbound_sms:${sid(3)}';
UPDATE public.leads SET user_id='${owner}',assigned_agent_id='${owner}' WHERE id='${id(103)}'`);
assert.equal(sql(`SELECT user_id FROM public.leads WHERE id='${id(103)}'`), owner);
await deliver(3, 200);
assert.equal(outcomes.at(-1), "replay");
check(3, peer);
assert.equal(sql(`SELECT count(*) FROM public.notifications WHERE event_key='inbound_sms:${sid(3)}'
  AND read AND dismissed_at IS NOT NULL`), "1");
assert.equal(sql("SELECT count(*) FROM private.inbound_test_dispatch"), "3");
console.log("PASS lost acknowledgement, owner changes and replay preserve audience, read and dismissal");

// A trigger may silently suppress an insert. The writer must still refuse
// acknowledgement, then permit one successful write on the next delivery.
for (const [n, table, condition, stage] of [
  [4, "contact_activities", `NEW.contact_id='${id(104)}'`, "activity"],
  [5, "notifications", `NEW.event_key='inbound_sms:${sid(5)}'`, "alert"],
  [6, "messages", `NEW.provider_message_id='${sid(6)}'`, "history"],
] as const) {
  sql(`CREATE TRIGGER inbound_test_skip BEFORE INSERT ON public.${table} FOR EACH ROW
    WHEN (${condition}) EXECUTE FUNCTION private.inbound_test_skip()`);
  await deliver(n, 503);
  assert.equal(outcomes.at(-1), `inbound_sms_${stage}_failed`);
  check(n, null);
  assert.equal(sql("SELECT count(*) FROM private.inbound_test_dispatch"), String(n - 1));
  sql(`DROP TRIGGER inbound_test_skip ON public.${table}`);
  await deliver(n, 200);
  await deliver(n, 200);
  assert.deepEqual(outcomes.slice(-2), ["stored", "replay"]);
  check(n, owner);
  assert.equal(sql("SELECT count(*) FROM private.inbound_test_dispatch"), String(n));
  console.log("PASS suppressed", stage, "insert rolls back, then one retry commits and one replay is inert");
}

sql(`BEGIN;
DO $$ BEGIN
  EXECUTE (SELECT definition FROM private.inbound_test_original);
  IF (SELECT definition FROM private.inbound_test_original) IS DISTINCT FROM
    pg_get_functiondef('private.workflow_dispatch_event(uuid,text,text,uuid,text,jsonb)'::regprocedure) THEN
    RAISE EXCEPTION 'Dispatcher restoration failed';
  END IF;
END $$;
DROP TABLE private.inbound_test_original, private.inbound_test_dispatch, private.inbound_test_overlap;
DROP FUNCTION private.inbound_test_skip(), private.inbound_test_gate(), private.inbound_test_abort();
COMMIT;`);
assert.equal(sql("SELECT count(*) FROM pg_trigger WHERE tgname LIKE 'inbound_test_%'"), "0");
console.log("PASS dispatcher restored and synthetic probes removed");
