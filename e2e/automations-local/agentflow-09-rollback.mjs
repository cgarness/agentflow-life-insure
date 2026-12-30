// Loopback only, from a disposable AF09_STAGE=outage. No live settings or archives.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { checkIntakeRecovery } from "../../scripts/tests/automations/sms-intake-recovery.ts";
import { paths, requireSmsDrain } from "../../scripts/tests/automations/sms-cutover.ts";
import { IntakeJournal } from "../../services/sms-intake/journal.ts";

const encoding = new TextEncoder();
const decode = (b) => new TextDecoder().decode(b).trim();
const revision = "e9fc3d9a730e336b967ad70334e2de52eb412927";
const flags = [
  "run",
  "--cached-only",
  "--no-lock",
  "--node-modules-dir=manual",
  "--import-map=e2e/automations-local/import-map.json",
];
const script = "e2e/automations-local/agentflow-09-rollback.mjs";
const pausedAt = performance.now();
const elapsed = (start) => Math.ceil(performance.now() - start);

async function childClaim() {
  const { file, key, org } = await new Response(Deno.stdin.readable).json();
  assert.match(file, /^\/tmp\/af09-synthetic-[a-zA-Z0-9_-]+\/journal\.db$/);
  const db = new IntakeJournal(file, Uint8Array.from(key));
  try {
    console.log(db.claim(org) ? "1" : "0");
  } finally {
    db.close();
  }
}

async function race(file, key, org) {
  const compete = async () => {
    const child = new Deno.Command(Deno.execPath(), {
      clearEnv: true,
      stdin: "piped",
      stdout: "piped",
      stderr: "piped",
      args: [...flags, "--allow-read=/tmp", "--allow-write=/tmp", script, "--claim"],
    }).spawn();
    const input = child.stdin.getWriter();
    await input.write(encoding.encode(JSON.stringify({ file, key: [...key], org })));
    await input.close();
    const out = await child.output();
    assert.ok(out.success && /^[01]$/.test(decode(out.stdout)), "Isolated claim failed");
    return Number(decode(out.stdout));
  };
  return (await Promise.all([compete(), compete()])).reduce((a, b) => a + b);
}

async function run() {
  assert.deepEqual(Deno.args, ["--outage"]);
  assert.equal(Deno.env.get("AF09_DISPOSABLE_STACK"), revision);
  assert.equal(Deno.env.get("PGOPTIONS"), "-c agentflow.synthetic_channels=on");
  const { settings } = await import("./fixture.mjs");
  const db = settings.DB_CONTAINER;
  assert.equal(db, Deno.env.get("AUTOMATIONS_DB_CONTAINER"));
  assert.match(db, /^af-auto-test-\d+-db$/);
  assert.equal(settings.API_URL, "http://127.0.0.1:54340");
  const docker = async (args, body) => {
    const child = new Deno.Command("docker", {
      args,
      stdin: body === undefined ? "null" : "piped",
      stdout: "piped",
      stderr: "piped",
    }).spawn();
    if (body !== undefined) {
      const w = child.stdin.getWriter();
      await w.write(encoding.encode(body));
      await w.close();
    }
    const out = await child.output();
    if (!out.success) throw Error("Disposable database operation failed: " + args[0]);
    return decode(out.stdout);
  };
  const sql = (s) =>
    docker([
      "exec",
      "-i",
      "-e",
      "PGPASSWORD",
      "-e",
      "PGOPTIONS",
      db,
      "psql",
      "-XAtq",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      "postgres",
    ], s);
  assert.equal(await sql("show cron.launch_active_jobs"), "off");
  const transport = globalThis.fetch.bind(globalThis);
  const op = randomUUID(), timings = {};
  const proofTables = [
    "private.inbound_sms_retention",
    "private.inbound_sms_receipts",
    "private.communications_local_sms_restrictions",
    "public.messages",
  ];
  const project = (name) => "af09_snapshot." + name.split(".")[1];
  const snapshot = async () => {
    const start = performance.now();
    // Snapshot just the receipt/STOP proof relations. Include a positive sentinel
    // so an empty or unexecuted restore cannot satisfy an expected empty result.
    await sql(
      "BEGIN ISOLATION LEVEL REPEATABLE READ; CREATE SCHEMA af09_snapshot;" +
        proofTables.map((t) => "CREATE TABLE " + project(t) + " AS TABLE " + t + ";").join("\n") +
        "CREATE TABLE af09_snapshot.seal AS SELECT '" + op + "'::uuid AS id; COMMIT;",
    );
    const dump = await docker([
      "exec",
      "-e",
      "PGPASSWORD",
      db,
      "pg_dump",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "--schema=af09_snapshot",
      "--no-privileges",
      "--no-owner",
    ]);
    assert.ok(dump.includes("af09_snapshot.seal"));
    await sql("ALTER SCHEMA af09_snapshot RENAME TO af09_before;");
    timings.capture = elapsed(start);
    return dump;
  };
  let copy;
  const offline = async (exercise) => {
    const start = performance.now();
    assert.ok(copy);
    await docker(["stop", "--time", "30", db]);
    try {
      assert.equal(await docker(["inspect", "-f", "{{.State.Running}}", db]), "false");
      await exercise();
    } finally {
      await docker(["start", db]);
    }
    for (let i = 0; i < 100; i++) {
      try {
        const res = await transport(settings.API_URL + "/rest/v1/rpc/claim_inbound_sms", {
          method: "POST",
          headers: {
            authorization: "Bearer " + settings.SERVICE_ROLE_KEY,
            "content-type": "application/json",
          },
          body: JSON.stringify({ p_org: randomUUID(), p_sid: null }),
          redirect: "error",
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok && await res.json() === null) break;
      } catch { /* wait for database and PostgREST */ }
      if (i === 99) throw Error("Database did not resume");
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    timings.stopAndResume = elapsed(start);
    const restore = performance.now();
    await sql(copy + "\n");
    assert.equal(await sql("SELECT id FROM af09_snapshot.seal"), op);
    for (const table of proofTables) {
      const name = project(table);
      assert.equal(
        await sql(
          "SELECT count(*) FROM ((TABLE " + name + " EXCEPT ALL TABLE " +
            name.replace("af09_snapshot.", "af09_before.") +
            ") UNION ALL (TABLE " + name.replace("af09_snapshot.", "af09_before.") + " EXCEPT ALL TABLE " +
            name + ")) d",
        ),
        "0",
      );
    }
    timings.restoreAndCompare = elapsed(restore);
  };
  const before = (statement) => {
    assert.ok(statement.startsWith("SELECT coalesce(json_agg"));
    for (const table of proofTables) {
      assert.ok(statement.includes(table));
      statement = statement.replaceAll(table, project(table));
    }
    return sql(statement);
  };
  const result = await checkIntakeRecovery({
    history136: true,
    api: settings.API_URL,
    anon: settings.ANON_KEY,
    service: settings.SERVICE_ROLE_KEY,
    sql,
    transport: (req) => transport(req, { redirect: "error" }),
    snapshot: async () => {
      copy = await snapshot();
    },
    offline,
    before,
    race,
  }, true);
  assert.equal(result.committed, 12);
  assert.equal(result.outageRecovered, 10);
  assert.equal(result.retriedAfterRestore, 0);
  // The deliberately ambiguous requests at the end MUST keep this stack paused.
  const rollback = performance.now();
  await sql("UPDATE private.inbound_sms_writer_gates SET enabled=false WHERE enabled;");
  assert.equal(await sql("SELECT count(*) FROM private.inbound_sms_writer_gates WHERE enabled"), "0");
  assert.equal(await sql("SELECT count(*) FROM public.sms_dispatches"), "0");
  assert.equal(await sql("SELECT count(*) FROM public.calls"), "0");
  assert.equal(
    await sql("SELECT count(*) FROM private.inbound_sms_receipts WHERE message_id IS NOT NULL"),
    "12",
  );
  const inventory = {
    pauseId: op,
    ingressClosed: true,
    allInstancesAccountedFor: true,
    callbacksRetained: true,
    legacyRoutingDisabled: true,
    pendingDispatches: 0,
    routes: Object.fromEntries(paths.map((p) => [p, { started: 0, finished: 0, unresolved: 0 }])),
  };
  inventory.routes.inbound = {
    started: result.committed + result.conflicts + result.invalidProofHeld,
    finished: result.committed,
    unresolved: result.conflicts + result.invalidProofHeld,
  };
  assert.throws(() => requireSmsDrain(op, inventory, "receipts"), /inbound/);
  timings.rollbackToPaused = elapsed(rollback);
  timings.total = elapsed(pausedAt);
  console.log(
    "PASS item 09 isolated outage, receipt recovery, stale-copy refusal and rollback to paused",
    result,
    timings,
  );
}
if (Deno.args[0] === "--claim") await childClaim();
else await run();
