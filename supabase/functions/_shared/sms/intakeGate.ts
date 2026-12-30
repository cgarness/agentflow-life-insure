import { SmsError, UUID } from "./wire.ts";

const timeoutMs = 2000;
const number = /^\+[1-9]\d{6,14}$/;
type Sender = Readonly<{ line: string; account: string; service: string | null }>;
const validKey = (key: string) => key.length === 44 && atob(key).length === 32 && btoa(atob(key)) === key;
const hold = () =>
  new SmsError("SMS_INTAKE_HOLD", "Texting is on hold while incoming opt-outs are verified. Do not resend.", 503);

// Only an entirely unconfigured installation uses the existing sender alone.
// Never infer the destination for a private admission request from client input.
function configuration() {
  try {
    const mode = Deno.env.get("SMS_INTAKE_GATE");
    const endpoint = Deno.env.get("SMS_INTAKE_GATE_URL");
    const callback = Deno.env.get("SMS_INTAKE_CALLBACK_URL");
    const secret = Deno.env.get("SMS_INTAKE_SECRET");
    const control = Deno.env.get("SMS_INTAKE_CONTROL_SECRET");
    if ([mode, endpoint, callback, secret, control].every(value => value === undefined)) return null;
    const retention = Deno.env.get("SMS_INBOUND_RETENTION_KEY");
    if (mode !== "v1" || !endpoint || !callback || !secret || !validKey(secret) || secret === retention ||
      (control !== undefined && (!validKey(control) || control === secret || control === retention))) throw hold();
    const url = new URL(callback);
    const local = url.protocol === "http:" && url.hostname === "127.0.0.1" && !!url.port;
    if ((!local && url.protocol !== "https:") || callback !== url.origin + "/v1/inbound" + url.search ||
      endpoint !== url.origin + "/v1/admit") throw hold();
    return { endpoint, secret };
  } catch {
    throw hold();
  }
}

export function checkIntakeConfiguration(): void {
  configuration();
}

async function readDecision(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw hold();
  const bytes = new Uint8Array(1024);
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      if (part.value.length > bytes.length - size) {
        await reader.cancel();
        throw hold();
      }
      bytes.set(part.value, size);
      size += part.value.length;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
  } finally {
    reader.releaseLock();
  }
}

// One fresh assessment per boundary. A successful call never grants a local
// dispatch, clears a STOP, authorizes a replay or establishes a provider result.
export async function requireIntakeAdmission(org: string, to: string, sender: Sender): Promise<void> {
  const config = configuration();
  if (!config) return;
  try {
    // Never forward the full sender object. Only the resolved route belongs in the request.
    const { line, account, service } = sender;
    if (typeof org !== "string" || !UUID.test(org) || typeof to !== "string" || !number.test(to) ||
      typeof line !== "string" || !number.test(line) || typeof account !== "string" || !/^AC[\da-f]{32}$/i.test(account) ||
      (service !== null && (typeof service !== "string" || !/^MG[\da-f]{32}$/i.test(service)))) throw hold();
    const challenge = crypto.randomUUID();
    const started = performance.now();
    const signal = AbortSignal.timeout(timeoutMs);
    const response = await fetch(config.endpoint, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      signal,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + config.secret },
      body: JSON.stringify({ organization_id: org, to, challenge, line, account, service }),
    });
    if (response.status !== 200 || response.redirected || (response.url && response.url !== config.endpoint) ||
      response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      await response.body?.cancel();
      throw hold();
    }
    const decision = await readDecision(response);
    if (!decision || Object.keys(decision).length !== 8 || decision.organization_id !== org || decision.to !== to ||
      decision.line !== line || decision.account !== account || decision.service !== service ||
      decision.challenge !== challenge || decision.allowed !== true || !Number.isSafeInteger(decision.checked_at) ||
      Math.abs(Date.now() - decision.checked_at) > timeoutMs || signal.aborted ||
      performance.now() - started >= timeoutMs) throw hold();
  } catch {
    // Transport, configuration and decoding errors must not expose the request.
    throw hold();
  }
}
