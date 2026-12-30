// Run only with the isolated Deno test fixture, no network permission.
// --contract works in the pinned CI runtime. --durable uses Deno 2.9 node:sqlite.
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import {
  type Assignment,
  type Observed,
  type Page,
  RouteInventory,
} from "../../../services/sms-intake/routeInventory.ts";
import { receiver } from "../../../services/sms-intake/receiver.ts";
import { reconcileOne } from "../../../services/sms-intake/reconcile.ts";
import { canonicalNumberConfig } from "../../../supabase/functions/_shared/twilioNumberConfig.ts";
import {
  type Change,
  protectNumber,
  routeResponse,
} from "../../../supabase/functions/_shared/sms/numberProtection.ts";
import { requireIntakeAdmission } from "../../../supabase/functions/_shared/sms/intakeGate.ts";
import {
  fingerprintOf,
  parseFormBody,
  receiptPath,
  relayPath,
} from "../../../supabase/functions/_shared/sms/inboundRetention.ts";
import { signedHeaders, verifyRequest } from "../../../supabase/functions/_shared/sms/wire.ts";
import { isStop } from "../../../supabase/functions/_shared/sms/webhook.ts";
import { reconcileSmsCallbacks } from "../../../supabase/functions/repair-twilio-number-ownership/reconcile.ts";

const uid = () => crypto.randomUUID();
const sid = (tag: string) => tag + uid().replaceAll("-", "");
const key = () => randomBytes(32).toString("base64");
const agency = uid(), second = uid(), newlyAdded = uid(), account = sid("AC"), another = sid("AC");
const url = "http://127.0.0.1:57311", callback = url + "/v1/inbound?fixture=09";
const secret = key(), controlSecret = key(), token = key();
const config = {
  SMS_INTAKE_GATE: "v1",
  SMS_INTAKE_GATE_URL: url + "/v1/admit",
  SMS_INTAKE_SECRET: secret,
  SMS_INTAKE_CALLBACK_URL: callback,
  SMS_INTAKE_CONTROL_SECRET: controlSecret,
};
const project = "https://lab.invalid", caller = "+12025550197", other = "+12025550198";
const line = (org: string, i: number): Assignment => ({
  organization_id: org,
  line: "+120255501" + String(i).padStart(2, "0"),
  phoneSid: sid("PN"),
  period: uid(),
  account,
  service: null,
  sms: true,
  active: true,
});
const change = (r: Assignment, kind: Change["kind"]): Change => ({
  kind,
  operation: r.purchase ?? r.phoneSid,
  organization_id: r.organization_id,
  line: r.line,
  account: r.account,
  phoneSid: r.phoneSid,
  service: r.service,
});
const sending = (r: Assignment, to = other) => requireIntakeAdmission(r.organization_id, to, r);
const held = (r: Assignment, to = other) => assert.rejects(() => sending(r, to), { code: "SMS_INTAKE_HOLD" });

async function contract() {
  const original = canonicalNumberConfig(project);
  const active = canonicalNumberConfig(project, true);
  assert.deepEqual(active, { ...original, smsUrl: callback, protected: true });
  const r = line(agency, 1);
  const request = change(r, "fleet");
  for (const [name, value] of Object.entries(config)) {
    Deno.env.delete(name);
    assert.throws(() => canonicalNumberConfig(project, true));
    Deno.env.set(name, value);
  }
  let calls = 0;
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    assert.equal(req.url, url + "/v1/routes");
    assert.equal(req.redirect, "error");
    const raw = await req.text();
    const nonce = await verifyRequest(req, raw, controlSecret, "/v1/routes");
    ++calls;
    if (calls === 1) return routeResponse(controlSecret, nonce, raw);
    if (calls === 2) return routeResponse(secret, nonce, raw);
    if (calls === 3) return routeResponse(controlSecret, uid(), raw);
    if (calls === 4) return routeResponse(controlSecret, nonce, raw + " ");
    if (calls === 5) return Response.json({ verified: true });
    throw Error("fixture offline");
  };
  await protectNumber("prepare", request);
  for (let n = 0; n < 5; n++) await assert.rejects(() => protectNumber("confirm", request));
  assert.equal(calls, 6);
  Deno.env.set("SMS_INTAKE_CONTROL_SECRET", secret);
  assert.throws(() => canonicalNumberConfig(project, true));
  Deno.env.set("SMS_INTAKE_CONTROL_SECRET", controlSecret);
  console.log(
    "PASS number protection contract: configuration, bound receipts, stale or unavailable evidence",
  );
}

async function durable() {
  const { IntakeJournal } = await import("../../../services/sms-intake/journal.ts");
  const dir = await Deno.makeTempDir({ prefix: "sms-synthetic-" }),
    file = dir + "/journal.db",
    storage = randomBytes(32);
  const assigned = Array.from({ length: 23 }, (_, i) => line(i % 2 ? agency : second, i));
  assigned.push({ ...line(second, 26), sms: false });
  function observe(a: Assignment): Observed {
    return {
      phoneSid: a.phoneSid,
      line: a.line,
      account: a.account,
      service: a.service,
      sms: a.sms,
      callback,
      method: "POST",
      useNumber: true,
    };
  }
  const provider = assigned.map(observe);
  let revision = 1, bad = "", installs = 0, authorizedNoWrite = "", routerCalls = 0;
  const page = <T>(rows: T[], cursor: string | null): Promise<Page<T>> => {
    const start = Number(cursor ?? 0), next = start + 7;
    return Promise.resolve({
      rows: structuredClone(rows.slice(start, next)),
      revision,
      total: rows.length + (bad === "partial" ? 1 : 0),
      next: next >= rows.length ? null : String(next),
      observedAt: Date.now() - (bad === "stale" ? 60000 : 0),
    });
  };
  const source = {
    agencies: (cursor: string | null) => page(assigned, cursor),
    provider: (cursor: string | null) => page(provider, cursor),
    token: (id: string) => [account, another].includes(id) ? token : undefined,
    noWrite: (c: Change) => c.operation === authorizedNoWrite,
    install: (a: Assignment, target: string, v: number) => {
      assert.equal(v, revision);
      const record = provider.find((p) => p.phoneSid === a.phoneSid)!;
      assert.equal(target, callback);
      assert.equal(record.account, a.account);
      installs++;
      if (bad !== "interrupt") {
        record.callback = target;
        revision++;
      }
      return Promise.reject(Error("simulated lost write response"));
    },
  };
  let journal = new IntakeJournal(file, storage, true);
  let inventory = new RouteInventory(journal, callback, source);
  const writes = new Map<string, { fingerprint: string; stopApplied: boolean }[]>();
  const evidence = (org: string) =>
    Promise.resolve({
      organization_id: org,
      inventoryComplete: true,
      checked_at: Date.now(),
      committed: writes.get(org) ?? [],
    });
  const makeReceiver = () => receiver(journal, { inventory, callback, secret, controlSecret, evidence });
  let handle = makeReceiver();
  let repeated: Request | undefined;
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    assert([url + "/v1/routes", url + "/v1/admit"].includes(req.url));
    if (req.url.endsWith("/routes") && !repeated) repeated = req.clone();
    routerCalls++;
    return await handle(req);
  };
  const capture = (a: Assignment, body: string) => {
    const f: Record<string, string> = {
      To: a.line,
      From: caller,
      Body: body,
      AccountSid: a.account,
      MessageSid: sid("SM"),
    };
    if (a.service) f.MessagingServiceSid = a.service;
    const sig = createHmac("sha1", token).update(
      callback + Object.keys(f).sort().map((k) => k + f[k]).join(""),
    ).digest("base64");
    return async () => {
      const response = await handle(
        new Request(callback, {
          method: "POST",
          body: new URLSearchParams(f),
          headers: { "x-twilio-signature": sig },
        }),
      );
      await response.text();
      return response.status;
    };
  };
  const order: boolean[] = [];
  const deliver = (org: string) =>
    reconcileOne(journal, org, {
      inventory,
      callback,
      secret,
      target: url + relayPath,
      transport: async (req) => {
        const raw = await req.text(), nonce = await verifyRequest(req, raw, secret, relayPath);
        const { organization_id, delivery } = JSON.parse(raw);
        assert.equal(organization_id, org);
        const f = parseFormBody(delivery.raw);
        assert(
          assigned.some((r) =>
            r.line === f.To && r.organization_id === org && delivery.route.phoneSid === r.phoneSid
          ),
        );
        const fingerprint = await fingerprintOf(org, delivery, f);
        const previous = writes.get(org) ?? [];
        assert(!previous.some((x) => x.fingerprint === fingerprint));
        order.push(isStop(f));
        writes.set(org, [...previous, { fingerprint, stopApplied: isStop(f) }]);
        const body = JSON.stringify({ nonce, organization_id, fingerprint, result: "stored" });
        return new Response(body, { headers: await signedHeaders(secret, receiptPath, body) });
      },
    });
  try {
    await inventory.refresh();
    const count = () => journal.routes()!.slots.filter((s) => s.verified).length;
    assert.equal(count(), 23);
    for (const a of assigned.slice(0, 23)) await sending(a);
    await held(assigned[23]);
    const local = { ...line(agency, 24), purchase: uid() };
    const toll = { ...line(newlyAdded, 25), line: "+18005550125", purchase: uid() };
    const prep = (a: Assignment) => protectNumber("prepare", { ...change(a, "purchase"), phoneSid: null });
    const finish = (a: Assignment) => protectNumber("confirm", change(a, "purchase"));
    await prep(local);
    assert(repeated);
    assert.equal((await handle(repeated)).status, 503);
    await held(local);
    await held(assigned[1]);
    await sending(assigned[0]);
    await prep(toll);
    await held(toll);
    const early = [
      capture(local, "hello"),
      capture(local, "STOP"),
      capture(toll, "hello"),
      capture(toll, "STOPALL"),
    ];
    for (const send of early) assert.equal(await send(), 503);
    for (const a of [local, toll]) {
      assert.equal(journal.status(a.organization_id).stops, 1);
      assert.equal(await deliver(a.organization_id), "no_claim");
      await assert.rejects(() => finish(a));
    }
    assert.equal(order.length, 0);
    journal.close();
    const raw = new TextDecoder().decode(await Deno.readFile(file));
    for (const value of [local.line, local.phoneSid, toll.line, token, controlSecret, "hello", caller]) {
      assert(!raw.includes(value));
    }
    journal = new IntakeJournal(file, storage);
    inventory = new RouteInventory(journal, callback, source);
    handle = makeReceiver();
    assert.equal(await early[0](), 503);
    await held(assigned[0]);
    assigned.push(local, toll);
    provider.push(observe(local), observe(toll));
    revision++;
    await finish(local);
    // The other agency's confirm was lost. The explicit receipt in the
    // complete inventory must be enough to recover it on the next sweep.
    assert.equal(count(), 25);
    for (const a of [local, toll]) {
      const org = a.organization_id;
      await held(a);
      assert.equal(journal.claim(org), null);
      assert.deepEqual(await Promise.all([deliver(org), deliver(org)]), ["confirmed", "no_claim"]);
      assert.equal(await deliver(org), "confirmed");
      await held(a, caller);
      await sending(a);
    }
    assert.deepEqual(order, [true, false, true, false]);
    for (const send of early) assert.equal(await send(), 200);
    assert.equal(order.length, 4);
    const join = assigned[0], service = sid("MG");
    const attachment = { ...change(join, "attachment"), service };
    await protectNumber("prepare", attachment);
    await held(join);
    const joinedStop = capture({ ...join, service }, "STOP");
    assert.equal(await joinedStop(), 503);
    assert.equal(await deliver(second), "no_claim");
    join.service = service;
    provider[0].service = service;
    revision++;
    await protectNumber("confirm", attachment);
    assert.equal(await deliver(second), "confirmed");
    await held(join, caller);
    await sending(join);
    await held({ ...join, service: null });
    assert.equal(await joinedStop(), 200);
    // Changing the service's effective destination must hold only its agency.
    provider[0].useNumber = false;
    provider[0].inbound = callback + "x";
    provider[0].inboundMethod = "POST";
    revision++;
    await inventory.refresh();
    await held(join);
    await sending(local);
    assert.equal(installs, 0);
    provider[0].inbound = callback;
    revision++;
    await inventory.refresh();
    await sending(join);
    for (const reason of ["partial", "stale"]) {
      bad = reason;
      await assert.rejects(() => inventory.refresh());
      await held(local);
      bad = "";
      await inventory.refresh();
      await sending(local);
    }
    revision--;
    await assert.rejects(() => inventory.refresh());
    await held(local);
    revision++;
    await inventory.refresh();
    await sending(local);
    const missing = { ...line(agency, 33), purchase: uid() };
    await prep(missing);
    await held(local);
    await inventory.refresh();
    await held(local);
    authorizedNoWrite = missing.purchase;
    revision++;
    await inventory.refresh();
    await sending(local);
    const external = line(agency, 34);
    assigned.push(external);
    const observed = { ...observe(external), callback: project + "/old" };
    provider.push(observed);
    revision++;
    await inventory.refresh();
    assert.equal(installs, 1);
    assert.equal(count(), 26);
    await sending(external);
    external.active = false;
    revision++;
    await inventory.refresh();
    await held(external);
    external.active = true;
    revision++;
    await inventory.refresh();
    await sending(external);
    observed.callback = project + "/reset";
    revision++;
    bad = "interrupt";
    await inventory.refresh();
    await inventory.refresh();
    await held(external);
    assert.equal(installs, 2);
    bad = "";
    // Simulate a later, authorized SMS-only update. A voice configuration
    // must never be included in the repair form.
    let updates = 0;
    const bulk = () =>
      reconcileSmsCallbacks({
        config: canonicalNumberConfig(project, true),
        rows: [{
          id: uid(),
          status: "active",
          twilio_sid: external.phoneSid,
          phone_number: external.line,
          organization_id: agency,
        }],
        clientFor: () =>
          Promise.resolve([{
            accountSid: account,
            lookup: () =>
              Promise.resolve({
                ok: true,
                status: 200,
                payload: {
                  sid: external.phoneSid,
                  phone_number: external.line,
                  account_sid: account,
                  sms_url: observed.callback,
                  sms_method: "POST",
                  voice_url: project + "/voice",
                  status_callback: project + "/status",
                  capabilities: { sms: true },
                },
              }),
            configure: (_, form) => {
              assert.deepEqual([...form.keys()], ["SmsUrl", "SmsMethod"]);
              observed.callback = form.get("SmsUrl")!;
              revision++;
              updates++;
              return Promise.resolve({ ok: true, status: 200, payload: {} });
            },
          }]),
      });
    assert.equal((await bulk()).updated, 1);
    assert.equal((await bulk()).alreadyCurrent, 1);
    assert.equal(updates, 1);
    await sending(external);
    const moving = assigned[2];
    const repair = { ...change(moving, "repair"), account: another };
    await protectNumber("prepare", repair);
    await held(moving);
    moving.account = another;
    provider[2].account = another;
    revision++;
    await protectNumber("confirm", repair);
    await sending(moving);
    await held({ ...moving, account });
    const late = capture(external, "held for previous owner");
    assert.equal(await late(), 503);
    const previous = external.organization_id;
    external.period = uid();
    external.organization_id = second;
    external.phoneSid = sid("PN");
    observed.phoneSid = external.phoneSid;
    revision++;
    await inventory.refresh();
    assert.equal(await deliver(previous), "no_claim");
    assert.equal(await deliver(second), "no_claim");
    await held(external);
    assert.equal(order.length, 5);
    // Repeated schedule discovers additions even when the notification is missing.
    await inventory.start(150);
    const discovered = line(newlyAdded, 35);
    assigned.push(discovered);
    provider.push(observe(discovered));
    revision++;
    for (let n = 0; n < 40 && !inventory.permits(newlyAdded, discovered.line, account, null); n++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    await sending(discovered);
    inventory.stop();
    // A separate provider revision follows each successful install. Refresh
    // before the next one rather than fencing it with the previous version.
    const batch = [36, 37, 38].map((i) => line(newlyAdded, i));
    assigned.push(...batch);
    provider.push(...batch.map((a) => ({ ...observe(a), callback: project + "/old" })));
    revision++;
    await inventory.refresh();
    assert.equal(installs, 5);
    for (const a of batch) await sending(a);
    const duringJoin = batch[0], nextService = sid("MG");
    const request = { ...change(duringJoin, "attachment"), service: nextService };
    await protectNumber("prepare", request);
    assert.equal(await capture(duringJoin, "STOP")(), 503);
    duringJoin.service = nextService;
    provider.find((a) => a.phoneSid === duringJoin.phoneSid)!.service = nextService;
    revision++;
    await protectNumber("confirm", request);
    assert.equal(await capture(duringJoin, "STOPALL")(), 503);
    assert.equal(await deliver(newlyAdded), "confirmed");
    assert.equal(journal.status(newlyAdded).review, 1);
    await held(duringJoin);
    assert.equal(order.length, 6);
    assert.equal(routerCalls > 30, true);
    console.log(
      "PASS 23 original lines, 2 automatic additions including first toll-free, 1 voice-only exclusion, 6 confirmed deliveries, 1 old-service hold, readback, ownership, reconnect, service override, schedule, partial inventory and restart",
    );
  } finally {
    inventory.stop();
    journal.close();
    await Deno.remove(dir, { recursive: true });
  }
}

if (import.meta.main) {
  assert.match(Deno.env.get("PGOPTIONS") ?? "", /agentflow\.synthetic_channels=on\b/);
  assert.equal(Deno.args.length, 1);
  assert(["--contract", "--durable"].includes(Deno.args[0]));
  const saved = globalThis.fetch;
  const savedEnv = Object.keys(config).map((k) => [k, Deno.env.get(k)] as const);
  try {
    globalThis.fetch = () => {
      throw Error("No network in fixture");
    };
    for (const [k, v] of Object.entries(config)) Deno.env.set(k, v);
    await contract();
    if (Deno.args[0] === "--durable") await durable();
  } finally {
    globalThis.fetch = saved;
    for (const [k, v] of savedEnv) v === undefined ? Deno.env.delete(k) : Deno.env.set(k, v);
  }
}
