// Server-side only. Number writers have a separate control credential. No callback,
// credential, organization or control endpoint is taken from browser input.
import { boundedBody, digest, signedHeaders, UUID, verifyRequest } from "./wire.ts";

export type Change = {
  kind: "purchase" | "attachment" | "repair" | "fleet" | "update";
  organization_id: string;
  line: string;
  account: string;
  phoneSid: string | null;
  service: string | null;
  operation: string;
};

export const controlPath = "/v1/routes";
const resultPath = controlPath + "/receipt";
const blocked = () => new Error("SMS route verification pending");
const secretKey = (s?: string): s is string =>
  !!s && s.length === 44 &&
  atob(s).length === 32 && btoa(atob(s)) === s;

function env(k: string) {
  // Vite's offline Node tests also import the pure number configuration helper.
  const runtime = globalThis as unknown as {
    Deno?: { env: { get(k: string): string | undefined } };
    process?: { env: Record<string, string | undefined> };
  };
  if (runtime.Deno) return runtime.Deno.env.get(k);
  if (runtime.process?.env) return runtime.process.env[k];
  throw blocked();
}

export function protectionConfig() {
  try {
    const mode = env("SMS_INTAKE_GATE"), callback = env("SMS_INTAKE_CALLBACK_URL");
    const gate = env("SMS_INTAKE_GATE_URL"), admission = env("SMS_INTAKE_SECRET");
    const secret = env("SMS_INTAKE_CONTROL_SECRET");
    if ([mode, callback, gate, admission, secret].every((v) => v === undefined)) return null;
    if (
      mode !== "v1" || !callback || !secretKey(secret) || !secretKey(admission) ||
      secret === admission || [secret, admission].includes(env("SMS_INBOUND_RETENTION_KEY") ?? "")
    ) throw blocked();
    const url = new URL(callback);
    if (
      (url.protocol !== "https:" &&
        !(url.protocol === "http:" && url.hostname === "127.0.0.1" && url.port)) ||
      callback !== url.origin + "/v1/inbound" + url.search || gate !== url.origin + "/v1/admit"
    ) throw blocked();
    return { callback, secret, endpoint: url.origin + controlPath };
  } catch {
    throw blocked();
  }
}

export function validChange(c: Change, action: string): boolean {
  return !!c && Object.keys(c).length === 7 && ["prepare", "confirm"].includes(action) &&
    ["purchase", "attachment", "repair", "fleet", "update"].includes(c.kind) &&
    typeof c.organization_id === "string" && UUID.test(c.organization_id) &&
    c.organization_id.toLowerCase() === c.organization_id &&
    typeof c.line === "string" && /^\+[1-9]\d{6,14}$/.test(c.line) &&
    typeof c.account === "string" && /^AC[0-9a-f]{32}$/i.test(c.account) &&
    (c.kind === "purchase" && action === "prepare"
      ? c.phoneSid === null
      : typeof c.phoneSid === "string" && /^PN[0-9a-f]{32}$/i.test(c.phoneSid)) &&
    (c.kind === "attachment"
      ? typeof c.service === "string" && /^MG[0-9a-f]{32}$/i.test(c.service)
      : c.service === null) &&
    typeof c.operation === "string" && /^[a-zA-Z0-9_.:-]{1,128}$/.test(c.operation);
}

export async function routeResponse(secret: string, nonce: string, raw: string) {
  const body = JSON.stringify({ nonce, request: await digest(raw), verified: true });
  const headers = await signedHeaders(secret, resultPath, body);
  return new Response(body, { headers: { ...headers, "cache-control": "no-store" } });
}

// No automatic second request after an unknown result. Once a purchase is
// recorded its receipt remains authoritative, even if confirmation is delayed.
export async function protectNumber(action: "prepare" | "confirm", change: Change): Promise<void> {
  const config = protectionConfig();
  if (!config) return;
  try {
    if (!validChange(change, action)) throw blocked();
    const { secret, endpoint, callback } = config;
    const body = JSON.stringify({ action, change, callback });
    const headers = await signedHeaders(secret, controlPath, body);
    const signal = AbortSignal.timeout(8000);
    const res = await fetch(
      new Request(endpoint, {
        method: "POST",
        body,
        headers,
        signal,
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
      }),
    );
    if (
      res.status !== 200 || res.redirected || (res.url && res.url !== endpoint) ||
      !res.body || res.headers.get("content-type")?.split(";")[0] !== "application/json"
    ) {
      await res.body?.cancel();
      throw blocked();
    }
    const signed = new Request(endpoint + "/receipt", {
      method: "POST",
      headers: res.headers,
      body: res.body,
      ...{ duplex: "half" as const },
    });
    const raw = await boundedBody(signed, 1024);
    await verifyRequest(signed, raw, secret, resultPath);
    const result = JSON.parse(raw);
    if (
      signal.aborted || result.nonce !== headers["x-sms-nonce"] || result.verified !== true ||
      result.request !== await digest(body)
    ) throw blocked();
  } catch {
    throw blocked();
  }
}
