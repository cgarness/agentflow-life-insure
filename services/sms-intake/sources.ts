// Rehearsal only. A provider observation is independent of an agency assignment.
// The three private readers must never follow a redirect or use public DNS.
import { z } from "zod";
import { boundedBody, UUID } from "../../supabase/functions/_shared/sms/wire.ts";
import type { Evidence } from "./journal.ts";
import type { Assignment, InventorySource, Observed, Page } from "./routeInventory.ts";

type Config = {
  assignments: string;
  provider: string;
  primary: string;
  sourceSecret: string;
  tokens: Record<string, string>;
};
const unavailable = () => new Error("SMS source unavailable or inconsistent");
const account = z.string().regex(/^AC[0-9a-f]{32}$/i);
const organization = z.string().regex(UUID).refine((s) => s === s.toLowerCase());
const revision = z.number().int().positive().safe();
const identity = z.object({
  line: z.string().regex(/^\+[1-9]\d{6,14}$/),
  account,
  phoneSid: z.string().regex(/^PN[0-9a-f]{32}$/i),
  service: z.string().regex(/^MG[0-9a-f]{32}$/i).nullable(),
  sms: z.boolean(),
});
// Reject additional fields before an assignment can enter the durable journal.
const assignment = identity.extend({
  organization_id: organization,
  period: z.string().regex(UUID),
  active: z.boolean(),
  purchase: z.string().regex(/^[a-zA-Z0-9_.:-]{1,128}$/).optional(),
}).strict();
const observed = identity.extend({
  callback: z.string().max(2048),
  method: z.string().max(16),
  useNumber: z.boolean().optional(),
  inbound: z.string().max(2048).optional(),
  inboundMethod: z.string().max(16).optional(),
}).strict();
const cursor = z.string().min(1).max(512).nullable();
const page = <T>(row: z.ZodType<T>) =>
  z.object({
    revision,
    observedAt: z.number().int().positive().safe(),
    total: z.number().int().min(0).max(1024),
    rows: z.array(row).max(1024),
    next: cursor,
  }).strict();
const deliveries = z.object({
  organization_id: organization,
  revision,
  checked_at: z.number().int().positive().safe(),
  inventoryComplete: z.literal(true),
  captures: z.array(
    z.object({
      fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
      stop: z.boolean(),
    }).strict(),
  ).max(4096),
}).strict();
export type CaptureProof = z.infer<typeof deliveries>;
const proof = z.object({
  organization_id: organization,
  revision,
  checked_at: z.number().int().positive().safe(),
  inventoryComplete: z.literal(true),
  writerReady: z.literal(true),
  committed: z.array(
    z.object({
      fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
      stopApplied: z.boolean(),
    }).strict(),
  ).max(4096),
}).strict();

function local(origin: string) {
  if (typeof origin !== "string") return false;
  const match = /^http:\/\/127\.0\.0\.1:([1-9]\d{3,4})$/.exec(origin);
  return !!match && Number(match[1]) >= 1024 && Number(match[1]) <= 65535;
}

// Immediately before a conditional correction, independently re-read both full
// lists. A match on the first page cannot exclude a conflicting later page.
async function recheck<T extends Assignment | Observed>(
  read: (cursor: string | null) => Promise<Page<T>>,
  expected: Assignment,
  version: number,
  started: number,
) {
  const lines = new Set<string>(), ids = new Set<string>(), cursors = new Set<string>();
  let next: string | null = null, total = -1, found: T | undefined;
  do {
    const result: Page<T> = await read(next);
    if (
      result.revision !== version || result.observedAt < started - 2000 || result.observedAt > Date.now() ||
      (total !== -1 && result.total !== total) || Date.now() - started > 2000
    ) throw unavailable();
    total = result.total;
    for (const row of result.rows) {
      if (lines.has(row.line) || ids.has(row.phoneSid)) throw unavailable();
      lines.add(row.line);
      ids.add(row.phoneSid);
      if (row.line === expected.line) found = row;
    }
    next = result.next;
    if (next !== null) {
      if (!result.rows.length || cursors.has(next) || lines.size >= total) throw unavailable();
      cursors.add(next);
    }
  } while (next !== null);
  if (!found || lines.size !== total) throw unavailable();
  return found;
}

export function createSources({ assignments, provider, primary, sourceSecret, tokens }: Config) {
  if (
    ![assignments, provider, primary].every(local) ||
    typeof sourceSecret !== "string" || !/^[!-~]{32,256}$/.test(sourceSecret)
  ) {
    throw unavailable();
  }
  // Resolve each master or subaccount independently. Never substitute a parent credential.
  const credentials = new Map(Object.entries(tokens));
  for (const [id, token] of credentials) {
    if (
      !account.safeParse(id).success || typeof token !== "string" ||
      !/^[!-~]{16,256}$/.test(token) || token === sourceSecret
    ) {
      throw unavailable();
    }
  }
  async function request<T>(url: string, schema: z.ZodType<T>, data?: object): Promise<T> {
    try {
      const signal = AbortSignal.timeout(2000);
      const response = await fetch(url, {
        method: data ? "POST" : "GET",
        body: data ? JSON.stringify(data) : undefined,
        headers: {
          authorization: "Bearer " + sourceSecret,
          ...(data && { "content-type": "application/json" }),
        },
        signal,
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
      });
      if (
        response.status !== 200 || response.redirected || response.url !== url || !response.body ||
        response.headers.get("content-type")?.split(";")[0] !== "application/json"
      ) {
        await response.body?.cancel();
        throw unavailable();
      }
      const stream = new Request(url, { method: "POST", body: response.body });
      const result = schema.parse(JSON.parse(await boundedBody(stream, 512 * 1024)));
      if (signal.aborted) throw unavailable();
      return result;
    } catch {
      // Do not propagate response material, URLs, or validation details.
      throw unavailable();
    }
  }
  function reader<T>(url: string, schema: z.ZodType<Page<T>>) {
    return (value: string | null) => {
      if (!cursor.safeParse(value).success) throw unavailable();
      return request(url + (value === null ? "" : "?" + new URLSearchParams({ cursor: value })), schema);
    };
  }
  const agencies = reader<Assignment>(assignments + "/v1/assignments", page(assignment));
  const numbers = reader<Observed>(provider + "/v1/numbers", page(observed));
  const source: InventorySource = {
    agencies,
    provider: numbers,
    token: (id) => credentials.get(id),
    async install(binding, callback, version) {
      const parsed = assignment.safeParse(binding);
      if (
        !parsed.success || !parsed.data.active || !parsed.data.sms || !credentials.has(parsed.data.account) ||
        !revision.safeParse(version).success || !callback.endsWith("/v1/inbound") ||
        !local(callback.slice(0, -"/v1/inbound".length))
      ) throw unavailable();
      const expected = parsed.data;
      const started = Date.now();
      const [owner, route] = await Promise.all([
        recheck(agencies, expected, version, started),
        recheck(numbers, expected, version, started),
      ]);
      if (
        JSON.stringify(owner) !== JSON.stringify(expected) || !route.sms ||
        route.account !== expected.account || route.service !== expected.service ||
        route.phoneSid !== expected.phoneSid || (route.callback === callback && route.method === "POST") ||
        (route.service && route.useNumber !== true &&
          !(route.useNumber === false && route.inbound === callback && route.inboundMethod === "POST"))
      ) throw unavailable();
      // The simulator must atomically compare revision and exact assignment at
      // write time. RouteInventory fences attempts and reads back even on timeout.
      await request(provider + "/v1/install", z.object({ applied: z.literal(true) }).strict(), {
        expected,
        callback,
        revision: version,
      });
    },
  };
  async function evidence(org: string, version: number): Promise<Evidence> {
    if (!organization.safeParse(org).success || !revision.safeParse(version).success) throw unavailable();
    const result = await request(
      primary + "/v1/evidence?organization_id=" + org + "&revision=" + version,
      proof,
    );
    const { organization_id, committed, checked_at, inventoryComplete } = result;
    const age = Date.now() - checked_at;
    if (
      organization_id !== org || result.revision !== version || age < 0 || age > 2000 ||
      new Set(committed.map((item) => item.fingerprint)).size !== committed.length
    ) throw unavailable();
    return { organization_id, checked_at, inventoryComplete, committed };
  }
  // An older journal and the primary can both be missing the same delivery.
  // Require a separate complete record, including uncommitted STOP callbacks.
  async function captures(org: string, version: number): Promise<CaptureProof> {
    if (!organization.safeParse(org).success || !revision.safeParse(version).success) throw unavailable();
    const result = await request(
      provider + "/v1/captures?organization_id=" + org + "&revision=" + version,
      deliveries,
    );
    const age = Date.now() - result.checked_at;
    if (
      result.organization_id !== org || result.revision !== version || age < 0 || age > 2000 ||
      new Set(result.captures.map((item) => item.fingerprint)).size !== result.captures.length
    ) throw unavailable();
    return result;
  }
  return { source, evidence, captures };
}
