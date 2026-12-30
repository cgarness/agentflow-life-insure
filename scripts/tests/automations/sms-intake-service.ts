// Synthetic process drill. Run from the repository root with Deno 2.9.
// All listeners bind only loopback. No outbound text operation exists here.
import assert from "node:assert/strict";
import { archiveFixture } from "./sms-intake-archive.ts";
import { createHmac, randomBytes } from "node:crypto";
import type { Assignment, Observed } from "../../../services/sms-intake/routeInventory.ts";
import type { Evidence } from "../../../services/sms-intake/journal.ts";
import {
  fingerprintOf,
  parseFormBody,
  receiptPath,
  relayPath,
} from "../../../supabase/functions/_shared/sms/inboundRetention.ts";
import { controlPath } from "../../../supabase/functions/_shared/sms/numberProtection.ts";
import { signedHeaders, verifyRequest } from "../../../supabase/functions/_shared/sms/wire.ts";
import { isStop } from "../../../supabase/functions/_shared/sms/webhook.ts";

type Health = {
  boot: string;
  revision: number;
  paused: boolean;
  inventoryReady: boolean;
  pending: number;
  confirmed: number;
  review: number;
  stops: number;
  verified: number;
  conflicts: number;
};
const uid = () => crypto.randomUUID();
const sid = (type: string) => type + uid().replaceAll("-", "");
const key = () => randomBytes(32).toString("base64");
const hostname = "127.0.0.1";
const origin = (port: number) => "http://" + hostname + ":" + port;
const caller = "+12025550191", other = "+12025550192";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function drill(dir: string) {
  await using archive = await archiveFixture();
  await archive.start(true);
  const supervisorSecret = key();
  let supervised = false;
  const secret = key(), sourceSecret = key(), controlSecret = key(), token = key();
  const account = sid("AC"), first = uid(), second = uid();
  const reserved = Deno.listen({ hostname, port: 0 });
  const url = origin(reserved.addr.port), callback = url + "/v1/inbound";
  const number = (org: string, i: number): Assignment => ({
    organization_id: org,
    line: "+120255501" + String(i).padStart(2, "0"),
    account,
    service: null,
    phoneSid: sid("PN"),
    period: uid(),
    sms: true,
    active: true,
  });
  const observe = ({ account, line, phoneSid, service, sms }: Assignment): Observed => ({
    account,
    line,
    phoneSid,
    service,
    sms,
    callback,
    method: "POST",
  });
  const rows = Array.from({ length: 23 }, (_, i) => number(i % 2 ? first : second, i));
  // One untouched agency is a positive control after the cold restore.
  const control = rows[22];
  control.organization_id = uid();
  const observed = rows.map(observe);
  const added = { ...number(uid(), 23), purchase: uid(), line: "+18005550123" };
  const imported = number(first, 24);
  let revision = 1, sweeps = 0, installs = 0, fault = "";
  let failure: unknown;
  function listen(handler: (r: Request, u: URL) => Promise<Response> | Response) {
    return Deno.serve({
      hostname,
      port: 0,
      onListen() {},
      onError(error) {
        failure ??= error;
        return new Response(null, { status: 500 });
      },
    }, (req) => {
      const u = new URL(req.url);
      if (u.pathname !== relayPath && u.pathname !== "/v1/supervise") {
        assert(req.headers.get("authorization") === "Bearer " + sourceSecret);
      }
      return handler(req, u);
    });
  }
  function page(req: Request, u: URL, all: Assignment[] | Observed[]) {
    assert.equal(req.method, "GET");
    const start = Number(u.searchParams.get("cursor") ?? 0), end = start + 10;
    return Response.json({
      revision,
      observedAt: Date.now() - (fault === "stale" && all === rows ? 60000 : 0),
      total: all.length + Number(fault === "partial" && all === observed),
      rows: all.slice(start, end),
      next: end < all.length ? String(end) : null,
    });
  }
  await using assignments = listen(async (req, u) => {
    if (u.pathname === "/v1/supervise") {
      const raw = await req.text();
      const nonce = await verifyRequest(req, raw, supervisorSecret, u.pathname);
      const scope = JSON.parse(raw);
      if (
        !supervised || scope.revision !== revision || scope.callback !== callback || fault === "revoked"
      ) {
        return new Response(null, { status: 403 });
      }
      const body = JSON.stringify({
        ...scope,
        nonce,
        ok: true,
        revision: fault === "stale-grant" ? revision - 1 : revision,
        expiresAt: Date.now() + 5000,
      });
      return new Response(body, {
        headers: await signedHeaders(supervisorSecret, u.pathname + "/receipt", body),
      });
    }
    assert.equal(u.pathname, "/v1/assignments");
    if (!u.search) sweeps++;
    return page(req, u, rows);
  });
  // This simulator remembers deliveries independently of the service disk
  // and the primary. It does not assume a corresponding live provider API.
  const arrivals = new Map<string, Map<string, boolean>>();
  await using provider = listen(async (req, u) => {
    if (u.pathname === "/v1/captures") {
      assert.equal(req.method, "GET");
      const org = u.searchParams.get("organization_id")!;
      if (fault === "no-captures" || Number(u.searchParams.get("revision")) !== revision) {
        return new Response(null, { status: 503 });
      }
      const captures = [...(arrivals.get(org) ?? [])].map(([fingerprint, stop]) => ({
        fingerprint,
        stop,
      }));
      if (captures.length && fault === "changed-stop") captures[0].stop = !captures[0].stop;
      if (captures.length && fault === "wrong-capture") captures[0].fingerprint = "0".repeat(64);
      if (captures.length && fault === "duplicate-capture") captures.push(captures[0]);
      return Response.json({
        revision,
        organization_id: org,
        checked_at: Date.now() - (fault === "old-captures" ? 30000 : 0),
        inventoryComplete: fault !== "partial-captures",
        captures,
      });
    }
    if (u.pathname === "/v1/numbers") return page(req, u, observed);
    assert.equal(u.pathname, "/v1/install");
    assert.equal(req.method, "POST");
    assert.deepEqual(await req.json(), { expected: imported, callback, revision });
    assert.equal(++installs, 1);
    const current = observed.find((n) => n.phoneSid === imported.phoneSid)!;
    current.callback = callback;
    current.method = "POST";
    revision++;
    return Response.json({ applied: true });
  });

  const committed: Evidence["committed"] = [];
  const attempts: string[] = [];
  const reply = sid("SM"), stop = sid("SM"), uncertain = sid("SM");
  let delayed: Evidence["committed"][number] | undefined;
  await using primary = listen(async (req, u) => {
    if (u.pathname === "/v1/evidence") {
      assert.equal(req.method, "GET");
      const org = u.searchParams.get("organization_id");
      assert(org === added.organization_id || rows.some((a) => a.organization_id === org));
      if (fault === "offline" || Number(u.searchParams.get("revision")) !== revision) {
        return new Response(null, { status: 503 });
      }
      const receipts = org === added.organization_id ? committed.slice() : [];
      if (receipts.length && fault === "duplicate") receipts.push(receipts[0]);
      if (receipts.length && fault === "missing-stop") {
        receipts[0] = { ...receipts[0], stopApplied: false };
      }
      return Response.json({
        revision,
        writerReady: fault !== "paused",
        inventoryComplete: true,
        checked_at: Date.now(),
        organization_id: org,
        committed: receipts,
      });
    }
    assert.equal(u.pathname, relayPath);
    assert.equal(req.method, "POST");
    assert.equal(req.headers.get("x-agentflow-intake"), "v1");
    const raw = await req.text(), nonce = await verifyRequest(req, raw, secret, relayPath);
    const { organization_id, delivery } = JSON.parse(raw);
    const form = parseFormBody(delivery.raw);
    assert.equal(organization_id, added.organization_id);
    assert.equal(form.To, added.line);
    assert.equal(delivery.route.phoneSid, added.phoneSid);
    assert.equal(fault, "");
    assert.equal(form.MessageSid, [stop, reply, uncertain][attempts.length]);
    assert.equal(form.Body, ["STOP", "synthetic reply", "uncertain reply"][attempts.length]);
    attempts.push(form.MessageSid);
    const fingerprint = await fingerprintOf(organization_id, delivery, form);
    const receipt = { fingerprint, stopApplied: isStop(form) };
    // Simulate a committed write with a mismatched response. Keep its independent
    // evidence unavailable until the operator finishes verifying that outcome.
    const lost = form.MessageSid === uncertain;
    if (lost) delayed = receipt;
    else committed.push(receipt);
    const body = JSON.stringify({
      nonce: lost ? uid() : nonce,
      organization_id,
      fingerprint,
      result: "stored",
    });
    return new Response(body, { headers: await signedHeaders(secret, receiptPath, body) });
  });

  const file = dir + "/service.json";
  const config = {
    version: "local-09",
    callback,
    journal: dir + "/intake.db",
    intervalMs: 500,
    archive: archive.origin,
    archiveSecret: archive.secret,
    key: key(),
    secret,
    controlSecret,
    sourceSecret,
    tokens: { [account]: token },
    assignments: origin(assignments.addr.port),
    provider: origin(provider.addr.port),
    primary: origin(primary.addr.port),
  };
  reserved.close();
  function privateFile(path: string, value: unknown) {
    return Deno.writeTextFile(path, JSON.stringify(value), { mode: 0o600 });
  }
  function redacted(output: string) {
    const sensitive = [
      config.key,
      archive.secret,
      supervisorSecret,
      secret,
      controlSecret,
      sourceSecret,
      token,
      account,
      added.line,
      caller,
      reply,
    ];
    for (const value of sensitive) {
      assert(!output.includes(value), "Unexpected private material");
    }
  }

  let child: Deno.ChildProcess | undefined;
  let exit: Deno.CommandOutput | undefined;
  async function wait(label: string, check: () => boolean | Promise<boolean>) {
    const until = performance.now() + 10000;
    do {
      if (failure) throw failure;
      if (await check()) return;
      await sleep(40);
    } while (performance.now() < until);
    throw Error("Timed out waiting for " + label);
  }
  function launch(init = false) {
    assert(!child);
    exit = undefined;
    child = new Deno.Command(Deno.execPath(), {
      clearEnv: true,
      stdin: "null",
      stdout: "piped",
      stderr: "piped",
      args: [
        "run",
        "--no-lock",
        "--cached-only",
        "--node-modules-dir=manual",
        "--import-map=e2e/automations-local/import-map.json",
        "--allow-net=" + hostname,
        "--allow-read=" + dir,
        "--allow-write=" + dir,
        "services/sms-intake/main.ts",
        file,
        ...(init ? ["--init"] : []),
      ],
    }).spawn();
    void child.output().then((out) => {
      exit = out;
    });
  }
  async function shutdown(refused = false) {
    if (!refused) child!.kill("SIGTERM");
    await wait("process shutdown", () => !!exit);
    assert(exit);
    child = undefined;
    redacted(new TextDecoder().decode(exit.stdout));
    redacted(new TextDecoder().decode(exit.stderr));
    assert.equal(exit.success, !refused);
  }
  const request = (path: string, init?: RequestInit) =>
    fetch(url + path, { ...init, redirect: "error", signal: AbortSignal.timeout(2500) });
  async function health(label: string, ready: (state: Health) => boolean) {
    let result: Health | undefined;
    await wait(label, async () => {
      assert(!exit, "Intake service exited during " + label);
      const response = await request("/health").catch(() => null);
      if (!response) return false;
      assert.equal(response.status, 200);
      const text = await response.text();
      redacted(text);
      result = JSON.parse(text) as Health;
      return ready(result);
    });
    return result!;
  }
  const current = (s: Health) => s.inventoryReady && s.revision === revision;
  async function permit() {
    const { boot } = await health("complete inventory", current);
    if (!supervised) {
      await privateFile(file + ".permit", { boot, revision, expiresAt: Date.now() + 120000 });
    }
    return await health("operator approval", (s) => current(s) && !s.paused);
  }
  async function cycles() {
    const before = sweeps;
    await wait("two further inventory checks", () => sweeps >= before + 2);
  }
  async function admitted({ organization_id, line, account, service }: Assignment, to = other) {
    const input = { organization_id, line, account, service, to, challenge: uid() };
    const response = await request("/v1/admit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
      body: JSON.stringify(input),
    });
    if (response.status === 503) {
      await response.body?.cancel();
      return false;
    }
    assert.equal(response.status, 200);
    const { checked_at, allowed, ...scope } = await response.json();
    assert.deepEqual(scope, input);
    assert(Number.isSafeInteger(checked_at));
    return allowed === true;
  }
  const allow = (a: Assignment, to = other) => wait("scoped admission", () => admitted(a, to));
  const held = async (a: Assignment, to = other) => assert.equal(await admitted(a, to), false);
  async function submit(a: Assignment, Body: string, MessageSid: string) {
    const data: Record<string, string> = {
      To: a.line,
      From: caller,
      AccountSid: a.account,
      MessageSid,
      Body,
    };
    const signature = createHmac("sha1", token).update(
      callback + Object.keys(data).sort().map((k) => k + data[k]).join(""),
    ).digest("base64");
    const raw = new URLSearchParams(data).toString();
    const fingerprint = await fingerprintOf(a.organization_id, {
      url: callback,
      signature,
      raw,
      deliveryId: null,
      contentType: "application/x-www-form-urlencoded",
    }, data);
    const history = arrivals.get(a.organization_id) ?? new Map<string, boolean>();
    history.set(fingerprint, isStop(data));
    arrivals.set(a.organization_id, history);
    const response = await request("/v1/inbound", {
      method: "POST",
      body: new URLSearchParams(data),
      headers: { "x-twilio-signature": signature },
    });
    await response.body?.cancel();
    return response.status;
  }
  try {
    await privateFile(file, config);
    // A missing journal must never be silently replaced with an empty one.
    launch();
    await shutdown(true);
    await Deno.chmod(file, 0o640);
    launch(true);
    await shutdown(true);
    await Deno.chmod(file, 0o600);
    launch(true);
    const start = await health("initial inventory", current);
    assert(start.paused && start.verified === 23 && !start.pending && !start.confirmed);
    await held(rows[0]);
    await permit();
    for (const a of rows) await allow(a);
    await held({ ...rows[0], organization_id: first });
    await privateFile(file + ".permit", { boot: start.boot, revision, expiresAt: Date.now() - 1 });
    await health("expired approval", (s) => s.paused);
    await privateFile(file + ".permit", { boot: start.boot, revision, expiresAt: Date.now() + 600000 });
    assert((await health("oversized approval", current)).paused);
    await held(rows[0]);
    await permit();

    // Explicitly start supervised operation. No local file is written by
    // the supervisor. Only this boot's fresh, signed decisions can enable it.
    await shutdown();
    await Deno.remove(file + ".permit");
    supervised = true;
    await privateFile(file, { ...config, supervisorSecret });
    launch();
    await health("first supervised inventory", (s) => current(s) && !s.paused && s.verified === 23);

    // Reserve a new agency's first number before any purchase receipt exists.
    const change = {
      kind: "purchase",
      operation: added.purchase,
      organization_id: added.organization_id,
      line: added.line,
      account,
      service: null,
      phoneSid: null,
    };
    const body = JSON.stringify({ action: "prepare", change, callback });
    const headers = await signedHeaders(controlSecret, controlPath, body);
    const prepared = await request(controlPath, { method: "POST", body, headers });
    assert.equal(prepared.status, 200);
    await prepared.body?.cancel();
    fault = "offline";
    const firstReply = () => submit(added, "synthetic reply", reply);
    const firstStop = () => submit(added, "STOP", stop);
    // The original holds the first reply when archive writes are blocked.
    // The failed copy must recover independently without a repeated callback.
    await archive.stop(true);
    assert.equal(await firstReply(), 503);
    await health("local durability without archive", (s) => s.pending === 1);
    await held(rows[0]);
    await archive.start();
    await cycles();
    assert.equal(await firstStop(), 503);
    assert.equal(await firstStop(), 503);
    const retained = (s: Health) => s.pending === 2 && s.stops === 1 && !s.confirmed;
    await health("reply and STOP retained", retained);

    // Assignment alone cannot release a held text. Independent route evidence
    // still cannot authorize a replay while the primary is unavailable.
    rows.push(added);
    revision++;
    fault = "";
    await permit();
    await cycles();
    await held(added);
    await allow(rows[0]);
    assert.equal(attempts.length, 0);
    fault = "offline";
    observed.push(observe(added));
    revision++;
    assert.equal((await permit()).verified, 24);
    await cycles();
    await held(added);
    assert.equal(attempts.length, 0);

    await assert.rejects(() => Deno.stat(file + ".permit"), Deno.errors.NotFound);
    await shutdown();
    supervised = false;
    const backup = dir + "/cold-copy.db";
    await Deno.copyFile(config.journal, backup);
    redacted(new TextDecoder().decode(await Deno.readFile(backup)));
    // Prove the independent copy works with no access to the original disk
    // or its key. Both server processes stop before offline restoration.
    const originalKey = config.key;
    await Deno.remove(config.journal);
    const recovery = await archive.recover();
    config.key = recovery.key;
    await Deno.writeFile(config.journal, recovery.bytes, { createNew: true, mode: 0o600 });
    await privateFile(file, config);
    fault = "";
    launch();
    const restarted = await health("durable restart", current);
    assert(restarted.boot !== start.boot && restarted.paused && retained(restarted));
    await cycles();
    await held(added);
    assert.equal(attempts.length, 0);
    await permit();
    await health("STOP first recovery", (s) => s.confirmed === 2 && s.pending === 0);
    assert.deepEqual(attempts, [stop, reply]);
    assert.deepEqual(committed.map((r) => r.stopApplied), [true, false]);
    await wait(
      "duplicate acknowledgment",
      async () => await firstReply() === 200 && await firstStop() === 200,
    );
    await held(added, caller);
    await allow(added);
    await allow(rows[0], caller);
    for (
      fault of [
        "duplicate",
        "missing-stop",
        "paused",
        "old-captures",
        "partial-captures",
        "changed-stop",
        "wrong-capture",
        "duplicate-capture",
        "no-captures",
      ]
    ) {
      await held(added);
      assert.equal(await firstStop(), 503);
    }
    fault = "";
    await allow(added);

    // An uncertain response stays held across repeated scans until the
    // primary independently supplies the exact receipt.
    assert.equal(await submit(added, "uncertain reply", uncertain), 503);
    await health("ambiguous outcome", (s) => s.review === 1);
    await cycles();
    await held(added);
    await allow(rows[0]);
    assert(delayed);
    // Repeat a total journal loss *after* forwarding. A missing response
    // must survive restoration as a review even without the third receipt.
    await shutdown();
    await Deno.remove(config.journal);
    const fenced = await archive.recover();
    config.key = fenced.key;
    await Deno.writeFile(config.journal, fenced.bytes, { createNew: true, mode: 0o600 });
    await Deno.remove(file + ".permit");
    supervised = true;
    await privateFile(file, { ...config, supervisorSecret });
    launch();
    await health(
      "new supervised boot, retained attempts",
      (s) => current(s) && !s.paused && s.review === 3,
    );
    await cycles();
    await held(added);
    assert.deepEqual(attempts, [stop, reply, uncertain]);
    committed.push(delayed);
    await health("independent resolution", (s) => s.confirmed === 3 && !s.review);
    await allow(added);

    for (fault of ["partial", "stale"]) {
      await health("failed " + fault + " inventory", (s) => s.paused && !s.inventoryReady);
      await held(added);
      fault = "";
      await health("inventory recovery", current);
      await allow(added);
    }
    for (fault of ["revoked", "stale-grant"]) {
      await health("closed on supervisor refusal", (s) => s.paused);
      await held(added);
      fault = "";
      await allow(added);
    }
    await privateFile(file + ".pause", {});
    await held(added);
    await Deno.remove(file + ".pause");
    await allow(added);
    rows.push(imported);
    observed.push({ ...observe(imported), callback: url + "/v1/old", method: "GET" });
    revision++;
    const repaired = await health(
      "independent callback readback",
      (s) => current(s) && s.verified === 25 && !s.paused,
    );
    assert.equal(installs, 1);
    // A verified new line enrolls without any new local operator grant.
    assert(!repaired.paused);
    await assert.rejects(() => Deno.stat(file + ".permit"), Deno.errors.NotFound);
    await allow(imported);
    const suspended = rows[0];
    suspended.active = false;
    revision++;
    assert.equal((await permit()).verified, 24);
    await held(suspended);
    await held(rows[2]);
    await allow(imported);
    suspended.active = true;
    revision++;
    assert.equal((await permit()).verified, 25);
    await allow(suspended);
    await held(added, caller);

    const last = rows.pop()!, lastObservation = observed.pop()!;
    assert(last === imported);
    revision++;
    await health("number removed", (s) => current(s) && s.verified === 24);
    await held(imported);
    rows.push(last);
    observed.push(lastObservation);
    revision++;
    await allow(imported);
    await assert.rejects(() => Deno.stat(file + ".permit"), Deno.errors.NotFound);
    // Same digits with a different acquisition must never inherit a pending reply.
    fault = "offline";
    assert.equal(await submit(suspended, "prior owner", sid("SM")), 503);
    suspended.organization_id = uid();
    suspended.phoneSid = observed[0].phoneSid = sid("PN");
    suspended.period = uid();
    revision++;
    await health("ownership change", current);
    fault = "";
    await permit();
    await held(suspended);
    await allow(imported);
    await cycles();
    await health("retained ownership conflict", (s) => s.pending + s.review === 1);
    assert.deepEqual(attempts, [stop, reply, uncertain]);

    const conflict = sid("SM");
    fault = "offline";
    // A STOP after the backup has no primary receipt while the writer is down.
    assert.equal(await submit(imported, "STOP", sid("SM")), 503);
    await health("later opt-out", (s) => s.stops === 2);
    await held(imported, caller);
    assert.equal(await submit(imported, "original", conflict), 503);
    assert.equal(await submit(imported, "different", conflict), 409);
    fault = "";
    await cycles();
    await health("conflicting deliveries held", (s) => s.conflicts === 1);
    await held(imported);
    await allow(added);
    await shutdown();

    // Restore to a distinct file, preserving the current journal. This backup
    // predates the primary receipts. No event may be written a second time.
    supervised = false;
    config.key = originalKey;
    const restored = dir + "/restored.db";
    await Deno.copyFile(backup, restored);
    await privateFile(file, { ...config, journal: restored, key: key() });
    launch();
    await shutdown(true);
    await privateFile(file, { ...config, journal: restored });
    launch();
    const recovered = await health("backup restore", current);
    assert(recovered.paused && retained(recovered));
    await permit();
    await cycles();
    await held(added, caller);
    await held(added);
    // The older journal has neither the later STOP nor the conflict.
    // Even a fresh operator grant cannot override an incomplete capture set.
    for (let i = 0; i < 12; i++) {
      await allow(control, caller);
      await held(imported, caller);
      await held(imported);
      await sleep(80);
    }
    await shutdown();
    assert.equal(installs, 1);
    assert.deepEqual(attempts, [stop, reply, uncertain]);
    if (failure) throw failure;
    console.log(
      "PASS independent encrypted archive: 2 disk losses, reply and STOP bodies restored in priority order, uncertain handoff held, signed supervision, automatic additions and reconnect, offline recovery ms",
      recovery.elapsed,
      fenced.elapsed,
    );
    console.log(
      "PASS local intake process: 23 existing lines, 2 additions, STOP first, outage, isolated holds, suspension, reuse, restart, post-backup STOP hold and cold restore without replay",
    );
  } finally {
    if (child && !exit) {
      child.kill("SIGKILL");
      await child.status;
    }
  }
}

if (import.meta.main) {
  assert.match(Deno.env.get("PGOPTIONS") ?? "", /agentflow\.synthetic_channels=on\b/);
  assert.equal(Deno.args.length, 0);
  const dir = await Deno.makeTempDir({ dir: "/tmp", prefix: "sms-service-09-" });
  try {
    await Deno.chmod(dir, 0o700);
    await drill(dir);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
}
