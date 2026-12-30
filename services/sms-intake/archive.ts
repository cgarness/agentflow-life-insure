// Independent encrypted archive for the local rehearsal. Only the offline
// restore process can read bodies. The running client has no archive key.
import { z } from "zod";
import { type IntakeEvent, IntakeJournal } from "./journal.ts";
import type { InventoryState } from "./routeInventory.ts";
import {
  boundedBody,
  signedHeaders,
  UUID,
  verifyRequest,
} from "../../supabase/functions/_shared/sms/wire.ts";
import {
  checkEnvelope,
  fingerprintOf,
  parseFormBody,
  relaySecret,
} from "../../supabase/functions/_shared/sms/inboundRetention.ts";
import { isStop } from "../../supabase/functions/_shared/sms/webhook.ts";

const endpoint = "/v1/retain";
const refused = () => Error("Private archive unavailable");
type Action =
  | { action: "capture"; event: IntakeEvent }
  | { action: "checkpoint"; state: InventoryState }
  | { action: "attempt"; org: string; fingerprint: string }
  | { action: "list"; org: string };

function local(origin: string) {
  const u = new URL(origin);
  if (
    u.origin !== origin || u.protocol !== "http:" || u.hostname !== "127.0.0.1" || Number(u.port) < 1024
  ) {
    throw refused();
  }
  return u;
}

// Bind responses to fresh nonces as well as authenticated paths. Neither
// response URLs nor inbound headers can select an outbound destination.
export async function exchange(origin: string, path: string, secret: string, message: object) {
  const url = local(origin).origin + path;
  const body = JSON.stringify(message);
  const headers = await signedHeaders(secret, path, body);
  const response = await fetch(url, {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.timeout(1500),
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
  });
  if (!response.body || response.status !== 200 || response.url !== url || response.redirected) {
    await response.body?.cancel();
    throw refused();
  }
  const req = new Request(url + "/receipt", {
    method: "POST",
    headers: response.headers,
    body: response.body,
  });
  const raw = await boundedBody(req, 512 * 1024);
  await verifyRequest(req, raw, secret, path + "/receipt");
  const result = JSON.parse(raw);
  if (result.nonce !== headers["x-sms-nonce"] || result.ok !== true) throw refused();
  return result;
}

export function archiveClient(origin: string, secret: string) {
  local(origin);
  relaySecret(secret);
  const request = (message: Action) => exchange(origin, endpoint, secret, message);
  return {
    capture: async (event: IntakeEvent) => {
      await request({ action: "capture", event });
    },
    checkpoint: async (state: InventoryState) => {
      await request({ action: "checkpoint", state });
    },
    fence: async (org: string, fingerprint: string) => {
      await request({ action: "attempt", org, fingerprint });
    },
    verify: async (org: string, expected: { fingerprint: string; stop: boolean }[]) => {
      const { rows, at } = await request({ action: "list", org });
      const ids = new Map(expected.map((x) => [x.fingerprint, x.stop]));
      if (
        !Array.isArray(rows) || rows.length > 4096 || rows.length !== ids.size ||
        !Number.isSafeInteger(at) || Date.now() < at || Date.now() - at > 2000 ||
        !rows.every((row) =>
          typeof row.stop === "boolean" && ids.get(row.fingerprint) === row.stop &&
          ids.delete(row.fingerprint)
        )
      ) throw refused();
      return at as number;
    },
  };
}

async function apply(store: IntakeJournal, command: Action) {
  switch (command.action) {
    case "checkpoint": {
      const state = command.state;
      if (
        !Number.isSafeInteger(state.revision) || state.revision < 1 ||
        !Number.isSafeInteger(state.seen) ||
        state.seen > Date.now() || Date.now() - state.seen > 30000 || state.incomplete
      ) throw refused();
      store.updateRoutes((prior) => {
        if (
          prior &&
          (prior.callback !== state.callback || prior.seen > state.seen ||
            prior.revision > state.revision ||
            prior.revision === state.revision && prior.signature !== state.signature)
        ) throw refused();
        return state;
      });
      break;
    }
    case "capture": {
      const { event } = command, { delivery } = event;
      checkEnvelope(delivery);
      const fields = parseFormBody(delivery.raw);
      if (
        !delivery.route || !UUID.test(delivery.route.period) || event.from !== fields.From ||
        event.sid !== fields.MessageSid || event.stop !== isStop(fields) ||
        event.fingerprint !== await fingerprintOf(event.organization_id, delivery, fields)
      ) throw refused();
      store.capture(event);
      break;
    }
    case "attempt":
      if (!store.fence(command.org, command.fingerprint)) throw refused();
      break;
    case "list":
      return { rows: store.retained(command.org), at: Date.now() };
    default:
      throw refused();
  }
  return {};
}

async function serve(store: IntakeJournal, origin: string, secret: string) {
  const u = local(origin);
  const fail = () => new Response(null, { status: 503 });
  const listener = Deno.serve(
    { hostname: u.hostname, port: Number(u.port), onListen() {}, onError: fail },
    async (req) => {
      if (req.url !== origin + endpoint || req.method !== "POST") return fail();
      const raw = await boundedBody(req, 1024 * 1024);
      const nonce = await verifyRequest(req, raw, secret, endpoint);
      const result = await apply(store, JSON.parse(raw));
      const body = JSON.stringify({ ok: true, nonce, ...result });
      return new Response(body, { headers: await signedHeaders(secret, endpoint + "/receipt", body) });
    },
  );
  const stop = () => {
    void listener.shutdown();
  };
  Deno.addSignalListener("SIGTERM", stop);
  try {
    await listener.finished;
  } finally {
    Deno.removeSignalListener("SIGTERM", stop);
  }
}

function dir(path: string) {
  const stat = Deno.lstatSync(path);
  if (
    Deno.realPathSync(path) !== path || !stat.isDirectory || stat.mode === null ||
    (stat.mode & 0o777) !== 0o700
  ) throw refused();
}
function read(path: string) {
  const stat = Deno.lstatSync(path);
  if (
    Deno.realPathSync(path) !== path || !stat.isFile || stat.nlink !== 1 || stat.mode === null ||
    (stat.mode & 0o777) !== 0o600 || stat.size > 8192
  ) throw refused();
  return JSON.parse(Deno.readTextFileSync(path));
}
function open(path: string, secret: string, create: boolean) {
  const bytes = Uint8Array.from(atob(relaySecret(secret)), (c) => c.charCodeAt(0));
  try {
    return new IntakeJournal(path, bytes, create);
  } finally {
    bytes.fill(0);
  }
}
async function start() {
  const [folder, mode, targetDir] = Deno.args;
  if (
    !["--init", "--serve", "--recover"].includes(mode) ||
    Deno.args.length !== (mode === "--recover" ? 3 : 2)
  ) throw refused();
  dir(folder);
  const { key, origin, secret } = z.object({ key: z.string(), origin: z.string(), secret: z.string() })
    .strict().parse(read(folder + "/archive.json"));
  if (relaySecret(key) === relaySecret(secret)) throw refused();
  using lock = Deno.openSync(folder + "/archive.lock", {
    create: true,
    write: true,
    read: true,
    mode: 0o600,
  });
  if (!lock.tryLockSync(true)) throw refused();
  const store = open(folder + "/archive.db", key, mode === "--init");
  try {
    if (mode !== "--recover") return await serve(store, origin, secret);
    dir(targetDir);
    if (targetDir === folder) throw refused();
    const targetKey = relaySecret(read(targetDir + "/restore.json").key);
    if (targetKey === key || targetKey === secret) throw refused();
    const target = open(targetDir + "/recovering.db", targetKey, true);
    try {
      store.recoverTo(target);
    } finally {
      target.close();
    }
    // Publish only after every encrypted record was verified. Never replace
    // an active journal or a partially recovered file from a failed operation.
    Deno.linkSync(targetDir + "/recovering.db", targetDir + "/recovered.db");
    Deno.removeSync(targetDir + "/recovering.db");
  } finally {
    store.close();
  }
}
if (import.meta.main) {
  try {
    await start();
  } catch {
    console.error("Private archive stopped. Check local storage and configuration.");
    Deno.exitCode = 1;
  }
}
