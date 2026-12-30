// Disposable rehearsal only. No hosted destinations, real keys or customer data.
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { IntakeJournal } from "./journal.ts";
import { receiver } from "./receiver.ts";
import { RouteInventory } from "./routeInventory.ts";
import { createSources } from "./sources.ts";
import { RecoveryWorker } from "./worker.ts";
import { controlPath } from "../../supabase/functions/_shared/sms/numberProtection.ts";
import { intakeUrl, relaySecret } from "../../supabase/functions/_shared/sms/inboundRetention.ts";

const invalid = () => new Error("Invalid private rehearsal configuration");
const configuration = z.object({
  version: z.literal("local-09"),
  callback: z.string(),
  primary: z.string(),
  provider: z.string(),
  assignments: z.string(),
  journal: z.string(),
  key: z.string(),
  secret: z.string(),
  controlSecret: z.string(),
  sourceSecret: z.string(),
  tokens: z.record(z.string(), z.string().min(16)),
  intervalMs: z.number().int().min(100).max(10000),
}).strict();

function privateFile(path: string) {
  const stat = Deno.lstatSync(path);
  if (!stat.isFile || stat.nlink !== 1 || stat.mode === null || (stat.mode & 0o777) !== 0o600) {
    throw invalid();
  }
  return stat;
}
function read(path: string, stat = privateFile(path)) {
  if (stat.size > 256 * 1024) throw invalid();
  return JSON.parse(Deno.readTextFileSync(path));
}
function permit(path: string, boot: string, revision: number) {
  try {
    const stat = privateFile(path);
    const written = stat.mtime?.getTime();
    const grant = read(path, stat);
    const now = Date.now();
    return grant.boot === boot && grant.revision === revision && Object.keys(grant).length === 3 &&
      Number.isSafeInteger(grant.expiresAt) && grant.expiresAt > now && written !== undefined &&
      written <= now && grant.expiresAt <= written + 300000;
  } catch {
    return false;
  }
}

function load(path: string) {
  if (!path.startsWith("/") || Deno.realPathSync(path) !== path) throw invalid();
  const dir = path.slice(0, path.lastIndexOf("/"));
  const folder = Deno.lstatSync(dir);
  if (!folder.isDirectory || folder.mode === null || (folder.mode & 0o777) !== 0o700) throw invalid();
  const config = configuration.parse(read(path));
  const { callback, journal, primary, assignments, provider, key, secret, controlSecret, sourceSecret } =
    config;
  const url = new URL(intakeUrl(callback));
  if (
    callback !== url.origin + "/v1/inbound" || url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" || Number(url.port) < 1024 ||
    new Set([url.origin, primary, assignments, provider]).size !== 4 ||
    !journal.startsWith(dir + "/") || !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(journal.slice(dir.length + 1)) ||
    [journal, journal + ".lock", journal + "-wal", journal + "-shm", journal + "-journal"].some(
      (file) => file === path || file === path + ".permit",
    )
  ) throw invalid();
  const keys = [key, secret, controlSecret, sourceSecret].map(relaySecret);
  if (
    keys.some((v) => btoa(atob(v)) !== v) || new Set(keys).size !== 4 ||
    !Object.keys(config.tokens).length || Object.values(config.tokens).some((token) => keys.includes(token))
  ) {
    throw invalid();
  }
  return { config, url, sources: createSources(config) };
}

async function listen(
  path: string,
  setup: ReturnType<typeof load>,
  store: IntakeJournal,
  index: DatabaseSync,
) {
  const { config, url, sources } = setup;
  const { callback, controlSecret, secret, primary, intervalMs } = config;
  const owners = index.prepare(
    "SELECT organization_id FROM events UNION SELECT organization_id FROM conflicts",
  );
  const captures = index.prepare(`SELECT fingerprint, stop FROM events WHERE organization_id = ?
    UNION ALL SELECT fingerprint, stop FROM conflicts WHERE organization_id = ?`);
  const inventory = new RouteInventory(store, callback, sources.source);
  const worker = new RecoveryWorker(store, inventory, {
    intervalMs,
    primary,
    secret,
    permitted: (boot, rev) => permit(path + ".permit", boot, rev),
    eventOwners: () => owners.all().map((r) => String(r.organization_id)),
    readEvidence: sources.evidence,
    readCaptures: sources.captures,
    localCaptures: (org) =>
      captures.all(org, org).map((r) => ({
        fingerprint: String(r.fingerprint),
        stop: r.stop === 1,
      })),
  });
  const handle = receiver(store, {
    inventory,
    callback,
    secret,
    controlSecret,
    evidence: (org) => worker.evidence(org),
    onCaptured: (org) => worker.captured(org),
  });
  const server = Deno.serve({
    hostname: url.hostname,
    port: Number(url.port),
    onListen: () => {},
    onError: () => new Response(null, { status: 503 }),
  }, (request) => {
    if (request.method === "GET" && request.url === url.origin + "/health") {
      return Response.json(worker.health(), { headers: { "Cache-Control": "no-store" } });
    }
    if (request.url === url.origin + controlPath) return worker.exclusive(() => handle(request));
    return handle(request);
  });
  let stopping: Promise<void> | undefined;
  const stop = () => {
    stopping ??= Promise.all([worker.stop(), server.shutdown()]).then(() => {});
  };
  Deno.addSignalListener("SIGTERM", stop);
  Deno.addSignalListener("SIGINT", stop);
  try {
    await worker.start();
    await server.finished;
    await stopping;
  } finally {
    Deno.removeSignalListener("SIGTERM", stop);
    Deno.removeSignalListener("SIGINT", stop);
    await worker.stop();
  }
}

async function run() {
  const [path, flag] = Deno.args;
  if (!path || Deno.args.length > 2 || (flag !== undefined && flag !== "--init")) throw invalid();
  const setup = load(path);
  const { config } = setup;
  const { journal } = config;
  if (!flag) privateFile(journal);
  using lock = Deno.openSync(journal + ".lock", { read: true, write: true, create: true, mode: 0o600 });
  privateFile(journal + ".lock");
  if (!lock.tryLockSync(true)) throw invalid();
  const key = Uint8Array.from(atob(config.key), (c) => c.charCodeAt(0));
  const store = new IntakeJournal(journal, key, flag === "--init");
  key.fill(0);
  try {
    // Count historical owners as well as active assignments after a line moves.
    const index = new DatabaseSync(journal, { readOnly: true });
    try {
      await listen(path, setup, store, index);
    } finally {
      index.close();
    }
  } finally {
    store.close();
  }
}
if (import.meta.main) {
  try {
    await run();
  } catch {
    console.error("SMS rehearsal stopped. Check private files, local endpoints and journal ownership.");
    Deno.exitCode = 1;
  }
}
