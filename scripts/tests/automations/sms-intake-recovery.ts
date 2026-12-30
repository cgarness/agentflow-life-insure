// Run only on the two-agency loopback fixture. No production account, phone,
// caller, external API or real dispatch is needed. Deno 2.9 with node:sqlite.
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import type { Evidence } from "../../../services/sms-intake/journal.ts";
import { receiver, type Route } from "../../../services/sms-intake/receiver.ts";
import { reconcileOne } from "../../../services/sms-intake/reconcile.ts";
import { requireIntakeAdmission } from "../../../supabase/functions/_shared/sms/intakeGate.ts";
import { relayPath } from "../../../supabase/functions/_shared/sms/inboundRetention.ts";
import { isStop } from "../../../supabase/functions/_shared/sms/webhook.ts";
import { signedHeaders } from "../../../supabase/functions/_shared/sms/wire.ts";

type Handler = (req: Request) => Promise<Response>;
type Lab = {
  api: string;
  history136?: true;
  anon: string;
  service: string;
  transport: Handler;
  sql: (s: string) => Promise<string>;
  offline: (exercise: () => Promise<void>) => Promise<void>;
  snapshot: () => Promise<void>;
  before: (s: string) => Promise<string>;
  race: (path: string, key: Uint8Array, org: string) => Promise<number>;
};
const uid = () => crypto.randomUUID();
const sid = (prefix = "SM") => prefix + uid().replaceAll("-", "");
const base64 = () => randomBytes(32).toString("base64");
const other = "+12025550199", caller = "+12025550181";

function submission(url: string, r: Route, text: string, id = sid(), fields: Record<string, string> = {}) {
  const data: Record<string, string> = {
    MessageSid: id,
    AccountSid: r.account,
    From: caller,
    To: r.line,
    Body: text,
    ...fields,
  };
  const signature = createHmac("sha1", r.token).update(
    url + Object.keys(data).sort().map((k) => k + data[k]).join(""),
  ).digest("base64");
  return () =>
    new Request(url, {
      method: "POST",
      body: new URLSearchParams(data),
      headers: {
        "x-twilio-signature": signature,
        "i-twilio-idempotency-token": uid(),
      },
    });
}

async function edgeHandlers() {
  const fns: Handler[] = [];
  const original = Object.getOwnPropertyDescriptor(Deno, "serve")!;
  try {
    Object.defineProperty(Deno, "serve", { configurable: true, value: (fn: Handler) => fns.push(fn) });
    await import("../../../supabase/functions/twilio-sms-webhook/index.ts");
    await import("../../../supabase/functions/sms-inbound-recovery/index.ts");
  } finally {
    Object.defineProperty(Deno, "serve", original);
  }
  assert.equal(fns.length, 2);
  return fns;
}

// Each proof comes from actual committed retention, receipt and history rows.
// A real freeze would need a separate, independently controlled inventory.
const proofQuery = (org: string) =>
  `SELECT coalesce(json_agg(json_build_object(
  'fingerprint',t.fingerprint,'stopApplied',EXISTS(SELECT FROM private.communications_local_sms_restrictions s
    WHERE s.organization_id=t.organization_id AND s.phone_e164=m.from_number AND s.reason='stop'))),'[]')::text
  FROM private.inbound_sms_retention t JOIN private.inbound_sms_receipts r USING(organization_id,provider_sid)
  JOIN public.messages m ON m.organization_id=t.organization_id AND m.id=r.message_id AND m.provider_message_id=t.provider_sid
  WHERE t.organization_id='${org}' AND t.state='committed'`;

export async function checkIntakeRecovery(lab: Lab, includeFirstLine = false) {
  const { IntakeJournal } = await import("../../../services/sms-intake/journal.ts");
  assert.match(lab.api, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.match(Deno.env.get("PGOPTIONS") ?? "", /agentflow\.synthetic_channels=on\b/);
  const q = lab.sql;
  if (lab.history136) {
    // The pinned 136-history creates just two unrelated, inert UV fixtures.
    assert.equal(await q(`SELECT count(*) FROM public.organizations`), "2");
    assert.equal(
      await q(`SELECT count(*) FROM public.organizations WHERE slug IN
      ('uv-synthetic-pilot-20261019','uv-isolation-pilot-20261019')
      AND twilio_subaccount_sid IS NULL AND twilio_subaccount_auth_token_vault_key IS NULL`),
      "2",
    );
    for (const table of ["auth.users", "public.calls", "public.messages", "public.sms_dispatches"]) {
      assert.equal(await q("SELECT count(*) FROM " + table), "0");
    }
  } else {
    assert.equal(await q("SELECT count(*) FROM public.organizations"), "0");
  }
  assert.equal(await q("SELECT count(*) FROM private.inbound_sms_retention"), "0");
  const saved = globalThis.fetch;
  const account = sid("AC"), token = uid(), secret = base64(), key = randomBytes(32);
  const homes = [0, 1].map((i) => ({
    organization_id: uid(),
    line: "+1202555019" + i,
    account,
    token,
    service: null,
    lead: uid(),
    owner: uid(),
    next: uid(),
  }));
  const dir = await Deno.makeTempDir({ prefix: "af09-synthetic-" });
  const file = dir + "/journal.db";
  let journal = new IntakeJournal(file, key, true);
  let recorded: Evidence[] | null = null;
  const evidence = async (org: string): Promise<Evidence> => {
    assert(homes.some((h) => h.organization_id === org));
    if (recorded) return recorded.find((p) => p.organization_id === org)!;
    return {
      organization_id: org,
      committed: JSON.parse(await q(proofQuery(org))),
      checked_at: Date.now(),
      inventoryComplete: true,
    };
  };
  const [edge, recover] = await edgeHandlers();
  let receive: Handler;
  const serve = () =>
    Deno.serve({ hostname: "127.0.0.1", port: 0, onListen: () => {} }, (req) => receive(req));
  const server = serve();
  const origin = "http://127.0.0.1:" + server.addr.port;
  const callback = origin + "/v1/inbound?mode=synthetic";
  const config = { routes: homes, callback, secret, evidence };
  receive = receiver(journal, config);
  const env = {
    SUPABASE_URL: lab.api,
    SUPABASE_ANON_KEY: lab.anon,
    SUPABASE_SERVICE_ROLE_KEY: lab.service,
    SMS_INBOUND_RETENTION: "v1",
    SMS_INBOUND_RETENTION_KEY: base64(),
    SMS_INTAKE_SECRET: secret,
    SMS_INTAKE_CALLBACK_URL: callback,
    SMS_INTAKE_GATE: "v1",
    SMS_INTAKE_GATE_URL: origin + "/v1/admit",
    TWILIO_ACCOUNT_SID: account,
    TWILIO_AUTH_TOKEN: token,
    TWILIO_MASTER_ACCOUNT_SID: account,
    TWILIO_MASTER_AUTH_TOKEN: token,
  };
  const previous = new Map(Object.keys(env).map((k) => [k, Deno.env.get(k)]));
  const post = async (req: Request) => {
    const res = await saved(req);
    await res.text();
    return res.status;
  };
  const hold = async (org: string, to = other, sender: Route = homes.find((h) => h.organization_id === org)!) =>
    await assert.rejects(() => requireIntakeAdmission(org, to, sender), { code: "SMS_INTAKE_HOLD" });
  const incoming = homes.map((r) =>
    ["ordinary & one", "STOP", "ordinary + two", "STOPALL"].map((text) => submission(callback, r, text))
  );
  let sent = 0, lost = true;
  const orders: boolean[][] = [[], []];
  const statuses: number[] = [];
  const link = {
    target: lab.api + relayPath,
    callback,
    secret,
    transport: async (req: Request) => {
      const { organization_id, delivery } = await req.clone().json();
      const index = homes.findIndex((o) => o.organization_id === organization_id);
      orders[index].push(isStop(Object.fromEntries(new URLSearchParams(delivery.raw))));
      const res = await edge(req);
      statuses.push(res.status);
      if (lost) {
        lost = false;
        await res.text();
        throw Error("Simulated lost acknowledgment after commit");
      }
      return res;
    },
  };
  try {
    for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
    globalThis.fetch = (input, init) => {
      const req = new Request(input, init), url = new URL(req.url);
      if (url.origin === origin && url.pathname === "/v1/admit") return saved(req);
      if (url.origin === lab.api && url.pathname.startsWith("/rest/v1/")) return lab.transport(req);
      sent++;
      throw Error("Unexpected network request");
    };
    for (const r of homes) {
      const org = r.organization_id;
      await q(`BEGIN;
      INSERT INTO public.organizations(id,name,slug) VALUES('${org}','Synthetic intake','lab-${org}');
      ${
        [r.owner, r.next].map((id) => `
        INSERT INTO auth.users(id,email) VALUES('${id}','${id}@example.invalid');
        INSERT INTO public.profiles(id,organization_id,role,status,email) VALUES('${id}','${org}','Agent','Active','${id}@example.invalid')
          ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role='Agent',status='Active';`)
          .join("\n")
      }
      INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,imported_by_user_id,phone)
        VALUES('${r.lead}','${org}','${r.owner}','${r.owner}','${r.owner}','${caller.slice(-10)}');
      INSERT INTO public.phone_numbers(id,organization_id,phone_number,twilio_sid,status,assignment_type)
        VALUES(gen_random_uuid(),'${org}','${r.line}','${sid("PN")}','active','agency');
      INSERT INTO private.contact_number_settings(organization_id,voice_mode,sms_mode) VALUES('${org}','off','off');
      INSERT INTO private.inbound_sms_writer_gates(organization_id,enabled) VALUES('${org}',true);
      COMMIT;`);
      await requireIntakeAdmission(org, caller, r);
    }
    await lab.snapshot();
    const org = homes[0].organization_id;
    // The agencies share a provider account. A known recipient and account alone
    // cannot authorize another tenant's line, an unlisted number or a new service.
    await hold(org, other, homes[1]);
    await hold(org, other, { ...homes[0], line: "+12025550198" });
    await hold(org, other, { ...homes[0], account: sid("AC") });
    await hold(org, other, { ...homes[0], service: sid("MG") });
    assert.throws(() => receiver(journal, { ...config, routes: [...homes, homes[0]] }));
    const invalid = incoming[0][0]();
    invalid.headers.set("x-twilio-signature", "x".repeat(27) + "=");
    assert.equal(await post(invalid), 403);
    assert.equal(await post(submission(callback, homes[0], "STOP", sid(), { AccountSid: sid("AC") })()), 403);
    assert.equal(
      await post(submission(callback, homes[0], "STOP", sid(), { MessagingServiceSid: sid("MG") })()),
      403,
    );
    assert.equal(await post(submission(callback + "&extra=1", homes[0], "STOP")()), 404);
    assert.equal(await post(submission(callback, homes[0], "x".repeat(16400))()), 413);
    assert.equal(journal.status(org).total, 0);
    // Optional extended lab stage. Retain a second pair during the very
    // same shutdown, before the new line has a committed purchase receipt.
    const addition = includeFirstLine
      ? await prepareAddition(dir, homes[0], callback, secret, edge, q)
      : undefined;
    await lab.offline(async () => {
      if (addition) await addition.duringOutage();
      for (const events of incoming) {
        for (const send of events.slice(0, 2)) assert.equal(await post(send()), 503);
      }
      for (const r of homes) assert.equal(journal.status(r.organization_id).stops, 1);
    });
    // The primary receiver still has no listener. Two overlapping attempts at
    // every remaining delivery must leave exactly one independent event.
    for (const events of incoming) {
      for (const send of events.slice(2)) {
        assert.deepEqual(await Promise.all([post(send()), post(send())]), [503, 503]);
      }
    }
    assert.equal(await q("SELECT count(*) FROM public.messages"), "0");
    for (const r of homes) {
      const state = journal.status(r.organization_id);
      assert.equal(state.pending, 4);
      assert.equal(state.stops, 1);
      await hold(r.organization_id);
    }
    journal.close();
    const raw = await Deno.readFile(file);
    for (const value of [caller, "MessageSid", "ordinary", token, secret]) {
      assert(!new TextDecoder().decode(raw).includes(value));
    }
    assert.throws(() => new IntakeJournal(file, randomBytes(32)));
    assert.throws(() => new IntakeJournal(file + ".missing", key));
    journal = new IntakeJournal(file, key);
    receive = receiver(journal, config);
    for (const [i, r] of homes.entries()) {
      const id = r.organization_id;
      const peers = new IntakeJournal(file, key);
      try {
        const outcomes = await Promise.all([reconcileOne(journal, id, link), reconcileOne(peers, id, link)]);
        assert.deepEqual(outcomes, [i === 0 ? "review" : "confirmed", "no_claim"]);
      } finally {
        peers.close();
      }
      if (i === 0) {
        assert.equal(journal.status(id).review, 1);
        assert.equal(journal.reconcile(id, await evidence(id)), false); // three still pending
        assert.equal(journal.status(id).review, 0);
      }
      for (let j = 0; j < 3; j++) assert.equal(await reconcileOne(journal, id, link), "confirmed");
      assert.deepEqual(orders[i], [true, true, false, false]);
      assert.equal(journal.status(id).confirmed, 4);
      await hold(id, caller);
      await requireIntakeAdmission(id, other, r);
    }
    // Compare against the earlier copy using the same ticket inventory. Neither
    // the gate nor the operator may assume missing commits are safe to submit.
    recorded = await Promise.all(homes.map(async (r) => ({
      organization_id: r.organization_id,
      inventoryComplete: true,
      committed: JSON.parse(await lab.before(proofQuery(r.organization_id))),
      checked_at: Date.now(),
    })));
    for (const [i, r] of homes.entries()) {
      assert.equal(recorded[i].committed.length, 0);
      assert.equal(journal.reconcile(r.organization_id, recorded[i]), false);
      assert.equal(await reconcileOne(journal, r.organization_id, link), "no_claim");
      assert.equal(await post(incoming[i][0]()), 503);
      await hold(r.organization_id);
    }
    recorded = null;
    for (const [i, r] of homes.entries()) {
      const id = r.organization_id;
      await q(`UPDATE public.notifications SET read=true,dismissed_at=now() WHERE organization_id='${id}';
        UPDATE public.leads SET user_id='${r.next}',assigned_agent_id='${r.next}'
          WHERE organization_id='${id}' AND id='${r.lead}'`);
      for (const send of incoming[i]) {
        assert.deepEqual(await Promise.all([post(send()), post(send())]), [200, 200]);
      }
      const count = (table: string, p = "true") =>
        q("SELECT count(*) FROM " + table + " WHERE organization_id='" + id + "' AND " + p);
      assert.equal(await count("private.communications_local_sms_restrictions", "reason='stop'"), "1");
      assert.equal(await count("public.messages", "contact_id='" + r.lead + "'"), "4");
      assert.equal(await count("public.contact_activities", "activity_type='sms'"), "4");
      assert.equal(await count("public.notifications", "type='inbound_sms'"), "4");
      assert.equal(
        await count(
          "public.notifications",
          "read AND dismissed_at IS NOT NULL AND user_id='" + r.owner + "'",
        ),
        "4",
      );
      assert.equal(await count("private.inbound_sms_receipts", "message_id IS NOT NULL"), "4");
      assert.equal(await count("private.inbound_sms_retention", "state='committed'"), "4");
      assert.equal(await count("public.calls"), "0");
      assert.equal(await count("public.sms_dispatches"), "0");
      await hold(id, caller);
      const proof = await evidence(id);
      assert.equal(journal.reconcile(id, { ...proof, checked_at: Date.now() - 5000 }, other), false);
      assert.equal(journal.reconcile(id, { ...proof, inventoryComplete: false }, other), false);
      assert.equal(journal.reconcile(id, { ...proof, organization_id: uid() }, other), false);
      assert.equal(
        journal.reconcile(id, {
          ...proof,
          committed: proof.committed.map((v) => ({ ...v, stopApplied: false })),
        }, other),
        false,
      );
    }
    const body = JSON.stringify({ organization_id: org, delivery: { url: callback + "x" } });
    const bad = await edge(
      new Request(link.target, {
        method: "POST",
        headers: await signedHeaders(secret, relayPath, body),
        body,
      }),
    );
    assert.equal(bad.status, 403);
    await bad.text();
    const wrong = await edge(
      new Request(link.target, {
        method: "POST",
        headers: await signedHeaders(base64(), relayPath, body),
        body,
      }),
    );
    assert.equal(wrong.status, 403);
    await wrong.text();
    // The recovery endpoint remains a caller-authorized one-item worker.
    const worker = async (who: string) => {
      const res = await recover(
        new Request(lab.api + "/functions/v1/sms-inbound-recovery", {
          method: "POST",
          headers: { authorization: "Bearer " + who },
          body: JSON.stringify({ organization_id: org }),
        }),
      );
      await res.text();
      return res.status;
    };
    assert.equal(await worker(lab.anon), 403);
    assert.equal(await worker(lab.service), 409);
    // Positive control outside the outage batch. A ready primary can return a
    // matching receipt immediately. A paused writer cannot. Hand its retained
    // copy to the existing worker once, then match the separate journal to it.
    receive = receiver(journal, {
      ...config,
      onCaptured: async (agency) => {
        await reconcileOne(journal, agency, link);
      },
    });
    const ready = submission(callback, homes[0], "available");
    assert.equal(await post(ready()), 200);
    assert.equal(await post(ready()), 200);
    assert.equal(journal.status(org).confirmed, 5);
    const gate = (enabled: boolean) =>
      q(
        "UPDATE private.inbound_sms_writer_gates SET enabled=" + enabled + " WHERE organization_id='" + org +
          "'",
      );
    await gate(false);
    const pending = submission(callback, homes[0], "writer paused");
    assert.equal(await post(pending()), 503);
    assert.equal(journal.status(org).review, 1);
    assert.equal(await worker(lab.service), 409);
    await hold(org);
    await gate(true);
    assert.equal(await worker(lab.service), 200);
    assert.equal(journal.reconcile(org, await evidence(org)), true);
    assert.equal(await post(pending()), 200);
    assert.equal(journal.status(org).confirmed, 6);
    assert.deepEqual(statuses, [...Array(9).fill(200), 503]);
    assert.equal(await q("SELECT count(*) FROM public.messages"), "10");
    assert.equal(await q("SELECT count(*) FROM public.notifications WHERE type='inbound_sms'"), "10");
    assert.equal(await q("SELECT count(*) FROM public.contact_activities WHERE activity_type='sms'"), "10");
    assert.equal(await q("SELECT count(*) FROM public.sms_dispatches"), "0");
    receive = receiver(journal, config);
    const testSid = sid();
    assert.equal(await post(submission(callback, homes[0], "waiting", testSid)()), 503);
    assert.equal(await lab.race(file, key, org), 1);
    assert.equal(journal.status(org).active, 1);
    assert.equal(await post(submission(callback, homes[0], "STOP", testSid)()), 409);
    assert.equal(journal.status(org).review, 1);
    assert.equal(journal.status(org).conflicts, 1);
    await hold(org);
    await requireIntakeAdmission(homes[1].organization_id, other, homes[1]);
    assert.equal(await post(submission(callback, homes[1], "held")()), 503);
    const fake = () => Promise.resolve(Response.json({ result: "stored" }));
    assert.equal(
      await reconcileOne(journal, homes[1].organization_id, { ...link, transport: fake }),
      "review",
    );
    await hold(homes[1].organization_id);
    if (addition) await addition.afterRecovery();
    assert.equal(sent, 0);
    return {
      agencies: 2,
      offlineDatabase: 4,
      offlinePrimaryReceiver: 4,
      committed: addition ? 12 : 10,
      earlyPurchaseDeliveries: addition ? 2 : 0,
      outageRecovered: addition ? 10 : 8,
      controlReady: 1,
      controlPausedThenRecovered: 1,
      optOutRequests: addition ? 5 : 4,
      suppressedContacts: addition ? 3 : 2,
      orders: orders.map((order) => order.slice(0, 4)),
      recoveredLostReceipt: 1,
      repeatAcknowledgments: addition ? 18 : 16,
      restoredMissing: 8,
      retriedAfterRestore: 0,
      crossProcessClaimWinners: 1,
      conflicts: 1,
      invalidProofHeld: 1,
      dispatches: 0,
      calls: 0,
      unexpectedRequests: sent,
    };
  } finally {
    await server.shutdown();
    globalThis.fetch = saved;
    for (const [k, v] of previous) v === undefined ? Deno.env.delete(k) : Deno.env.set(k, v);
    journal.close();
    await Deno.remove(dir, { recursive: true });
  }
}

// This stage uses a separate private journal for the newly provisioned route.
// It never calls the provider or substitutes for the independent production feed.
async function prepareAddition(
  dir: string,
  home: Route & { next: string },
  callback: string,
  secret: string,
  edge: Handler,
  q: Lab["sql"],
) {
  const { RouteInventory } = await import("../../../services/sms-intake/routeInventory.ts");
  const { IntakeJournal } = await import("../../../services/sms-intake/journal.ts");
  const controlSecret = base64(), key = randomBytes(32), file = dir + "/first.db";
  const org = home.organization_id;
  const route = { ...home, line: "+12025550174" };
  const row = {
    organization_id: org,
    line: route.line,
    account: route.account,
    phoneSid: sid("PN"),
    service: null,
    active: true,
    sms: true,
    period: uid(),
    purchase: uid(),
  };
  let committed = false;
  const source = {
    agencies: () =>
      Promise.resolve({
        rows: committed ? [row] : [],
        next: null,
        total: +committed,
        observedAt: Date.now(),
        revision: committed ? 2 : 1,
      }),
    provider: () =>
      Promise.resolve({
        rows: committed ? [{ ...row, callback, method: "POST" }] : [],
        next: null,
        total: +committed,
        observedAt: Date.now(),
        revision: committed ? 2 : 1,
      }),
    token: (id: string) => id === route.account ? route.token : undefined,
  };
  const journal = new IntakeJournal(file, key, true);
  const inventory = new RouteInventory(journal, callback, source);
  const op = {
    kind: "purchase" as const,
    organization_id: org,
    line: route.line,
    account: route.account,
    phoneSid: null,
    service: null,
    operation: row.purchase,
  };
  await inventory.control("prepare", op, uid());
  const accept = receiver(journal, { inventory, callback, secret, controlSecret });
  const firstCaller = "+12025550173";
  const deliveries = ["first synthetic reply", "STOP"].map((text) =>
    submission(callback, route, text, sid(), { From: firstCaller })
  );
  return {
    duringOutage: async () => {
      try {
        for (const send of deliveries) assert.equal((await accept(send())).status, 503);
        assert.equal(journal.status(org).stops, 1);
        assert.equal(journal.status(org).pending, 2);
        assert.equal(
          await reconcileOne(journal, org, {
            inventory,
            callback,
            secret,
            target: "http://127.0.0.1:58761" + relayPath,
            transport: () => {
              throw Error("No relay before enrollment");
            },
          }),
          "no_claim",
        );
      } finally {
        journal.close();
      }
    },
    afterRecovery: async () => {
      const recovered = new IntakeJournal(file, key);
      try {
        const fresh = new RouteInventory(recovered, callback, source);
        const restrictions = "SELECT count(*) FROM private.communications_local_sms_restrictions WHERE " +
          "organization_id='" + org + "' AND phone_e164='" + firstCaller + "' AND reason='stop'";
        assert.equal(await q(restrictions), "0");
        await q(
          `INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,imported_by_user_id,phone)
          VALUES(gen_random_uuid(),'${org}','${home.next}','${home.next}','${home.next}','${
            firstCaller.slice(-10)
          }');
          INSERT INTO public.phone_numbers(id,organization_id,phone_number,twilio_sid,status,assignment_type)
          VALUES(gen_random_uuid(),'${org}','${row.line}','${row.phoneSid}','active','agency');`,
        );
        committed = true;
        await fresh.control("confirm", { ...op, phoneSid: row.phoneSid }, uid());
        const order: boolean[] = [];
        const link = {
          inventory: fresh,
          callback,
          secret,
          target: "http://127.0.0.1:58761" + relayPath,
          transport: async (req: Request) => {
            const { delivery } = await req.clone().json();
            assert.equal(delivery.route.phoneSid, row.phoneSid);
            order.push(isStop(Object.fromEntries(new URLSearchParams(delivery.raw))));
            return await edge(req);
          },
        };
        assert.equal(await reconcileOne(recovered, org, link), "confirmed");
        assert.equal(await q(restrictions), "1");
        assert.equal(await reconcileOne(recovered, org, link), "confirmed");
        assert.equal(await reconcileOne(recovered, org, link), "no_claim");
        assert.deepEqual(order, [true, false]);
        const evidence = async () => ({
          organization_id: org,
          checked_at: Date.now(),
          inventoryComplete: true,
          committed: JSON.parse(await q(proofQuery(org))),
        });
        const again = receiver(recovered, { inventory: fresh, callback, secret, controlSecret, evidence });
        for (const send of deliveries) assert.equal((await again(send())).status, 200);
        assert.equal(await q(restrictions), "1");
        assert.equal(await q("SELECT count(*) FROM public.messages"), "12");
        assert.equal(await q("SELECT count(DISTINCT provider_message_id) FROM public.messages"), "12");
        assert.equal(
          await q("SELECT count(*) FROM public.contact_activities WHERE activity_type='sms'"),
          "12",
        );
        assert.equal(await q("SELECT count(*) FROM public.notifications WHERE type='inbound_sms'"), "12");
        // Ownership changes in the original fixture also generated two separate alerts.
        assert.equal(await q("SELECT count(*) FROM public.notifications WHERE type='lead_claimed'"), "2");
        assert.equal(await q("SELECT count(*) FROM private.inbound_sms_receipts"), "12");
        assert.equal(await q("SELECT count(DISTINCT provider_sid) FROM private.inbound_sms_receipts"), "12");
        for (const table of ["public.calls", "public.sms_dispatches"]) {
          assert.equal(await q("SELECT count(*) FROM " + table), "0");
        }
      } finally {
        recovered.close();
      }
    },
  };
}

// Run serially in the disposable test process. No request leaves this function.
export async function checkIntakeAdmission() {
  const org = crypto.randomUUID(), to = "+12025550186";
  const origin = "http://127.0.0.1:57999", endpoint = origin + "/v1/admit";
  const callback = origin + "/v1/inbound?mode=synthetic";
  const secret = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const sender = { line: "+12025550188", account: sid("AC"), service: sid("MG"), token: uid() };
  const direct = { ...sender, service: null };
  const config = {
    SMS_INTAKE_GATE: "v1",
    SMS_INTAKE_GATE_URL: endpoint,
    SMS_INTAKE_CALLBACK_URL: callback,
    SMS_INTAKE_SECRET: secret,
  };
  const keys = Object.keys(config), retention = "SMS_INBOUND_RETENTION_KEY";
  const control = "SMS_INTAKE_CONTROL_SECRET";
  const saved = new Map([...keys, retention, control].map((k) => [k, Deno.env.get(k)]));
  const original = globalThis.fetch, seen = new Set<string>();
  let held = 0, calls = 0, mode = "ok";
  const hold = async (agency: string = org, phone = to, route: typeof sender | typeof direct = sender) => {
    await assert.rejects(requireIntakeAdmission(agency, phone, route), { code: "SMS_INTAKE_HOLD", status: 503 });
    held++;
  };
  try {
    globalThis.fetch = async (url, init) => {
      calls++;
      assert.equal(String(url), endpoint);
      assert.equal(init?.method, "POST");
      assert.equal(init?.redirect, "error");
      assert.equal(init?.cache, "no-store");
      assert.equal(init?.credentials, "omit");
      assert.ok(init?.signal && new Headers(init.headers).get("authorization") === "Bearer " + secret);
      const request = JSON.parse(String(init?.body));
      assert.deepEqual(Object.keys(request).sort(), ["account", "challenge", "line", "organization_id", "service", "to"]);
      assert.equal(request.organization_id, org);
      assert.equal(request.to, to);
      assert.equal(request.line, sender.line);
      assert.equal(request.account, sender.account);
      assert.equal(request.service, mode.startsWith("direct") ? null : sender.service);
      assert.ok(typeof request.challenge === "string" && !seen.has(request.challenge));
      const prior = seen.values().next().value;
      seen.add(request.challenge);
      const answer = { ...request, allowed: true, checked_at: Date.now() };
      switch (mode) {
        case "denied":
          answer.allowed = false;
          break;
        case "wrong type":
          answer.allowed = "true";
          break;
        case "agency":
          answer.organization_id = crypto.randomUUID();
          break;
        case "phone":
          answer.to = "+12025550187";
          break;
        case "line":
          answer.line = "+12025550189";
          break;
        case "account":
          answer.account = sid("AC");
          break;
        case "service":
          answer.service = sid("MG");
          break;
        case "service removed":
          answer.service = null;
          break;
        case "direct missing service":
          delete answer.service;
          break;
        case "direct service added":
          answer.service = sender.service;
          break;
        case "replay":
          answer.challenge = prior;
          break;
        case "old":
          answer.checked_at -= 5000;
          break;
        case "future":
          answer.checked_at += 5000;
          break;
        case "missing time":
          delete answer.checked_at;
          break;
        case "extra":
          answer.extra = 1;
          break;
        case "wrong media":
          return new Response(JSON.stringify(answer));
        case "oversized":
          return new Response(" ".repeat(1025) + JSON.stringify(answer), {
            headers: { "content-type": "application/json" },
          });
        case "malformed":
          return Response.json(null);
        case "offline":
          throw Error("Synthetic outage");
        case "timeout":
          return await new Promise<Response>((_, reject) => {
            init!.signal!.addEventListener("abort", () => reject(Error("Timed out")), { once: true });
          });
      }
      return Response.json(answer, { status: Number(mode) || 200 });
    };
    for (const k of saved.keys()) Deno.env.delete(k);
    await requireIntakeAdmission(org, to, sender);
    Deno.env.set(control, base64());
    await hold();
    Deno.env.delete(control);
    for (const [k, value] of Object.entries(config)) {
      Deno.env.set(k, value);
      await hold();
      Deno.env.delete(k);
    }
    for (const [k, value] of Object.entries(config)) Deno.env.set(k, value);
    for (const [k, value] of Object.entries(config)) {
      Deno.env.delete(k);
      await hold();
      Deno.env.set(k, value);
    }
    const bad = {
      SMS_INTAKE_GATE: ["", "v2"],
      SMS_INTAKE_GATE_URL: [
        endpoint + "/",
        endpoint + "?",
        endpoint + "#",
        origin + "/v1/inbound",
        "http://127.0.0.1:57998/v1/admit",
        "https://example.invalid/v1/admit",
      ],
      SMS_INTAKE_CALLBACK_URL: [
        "",
        callback + "#",
        callback.replace("127.", "user@127."),
        callback.replace("127.0.0.1", "example.invalid"),
        endpoint,
      ],
      SMS_INTAKE_SECRET: ["", "n".repeat(44), secret.slice(0, 40)],
    };
    for (const key of Object.keys(bad) as (keyof typeof config)[]) {
      for (const value of bad[key]) {
        Deno.env.set(key, value);
        await hold();
      }
      Deno.env.set(key, config[key]);
    }
    Deno.env.set(retention, secret);
    await hold();
    Deno.env.delete(retention);
    Deno.env.set(control, secret);
    await hold();
    Deno.env.set(control, "");
    await hold();
    const alternate = base64();
    Deno.env.set(control, alternate);
    Deno.env.set(retention, alternate);
    await hold();
    Deno.env.delete(retention);
    await hold("invalid");
    await hold(org, "2025550186");
    await hold(org, to, { ...sender, line: "2025550188" });
    await hold(org, to, { ...sender, account: uid() });
    await hold(org, to, { ...sender, service: "" });
    await hold(org, to, { ...sender, service: undefined } as unknown as typeof sender);
    assert.equal(calls, 0);
    await requireIntakeAdmission(org, to, sender);
    for (
      mode of [
        "denied",
        "wrong type",
        "agency",
        "phone",
        "line",
        "account",
        "service",
        "service removed",
        "replay",
        "old",
        "future",
        "missing time",
        "extra",
        "wrong media",
        "oversized",
        "malformed",
        "201",
        "301",
        "403",
        "503",
        "offline",
        "timeout",
      ]
    ) {
      await hold();
    }
    mode = "direct missing service";
    await hold(org, to, direct);
    mode = "direct service added";
    await hold(org, to, direct);
    mode = "direct";
    Deno.env.delete(control);
    await requireIntakeAdmission(org, to, direct);
    assert.equal(calls, 26);
    assert.equal(seen.size, calls);
    assert.equal(held, 59);
    return { held, distinctChallenges: seen.size, allowed: 2, unconfigured: 1 };
  } finally {
    globalThis.fetch = original;
    for (const [key, value] of saved) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
}

// The existing CI runtime needs no SQLite or new permissions for this path.
if (import.meta.main) {
  assert.deepEqual(Deno.args, ["--gate"]);
  assert.match(Deno.env.get("PGOPTIONS") ?? "", /agentflow\.synthetic_channels=on\b/);
  const result = await checkIntakeAdmission();
  console.log("PASS item 09 intake admission", JSON.stringify(result));
}
