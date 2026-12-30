// No plaintext callback material, authorization headers or encryption keys are logged.
import type { Db } from "../a2p/types.ts";
import { loadOutboundTwilioCreds } from "../twilioOutboundCreds.ts";
import { inboundCredential, recordInboundStop } from "./webhook.ts";
import { digest, signedHeaders, SmsError, UUID, verifyRequest } from "./wire.ts";

function supabasePublicOrigin(): string {
  return (Deno.env.get("SUPABASE_URL") ?? "").trim().replace(/\/+$/, "");
}

export function edgeFunctionAbsoluteUrl(req: Request): string {
  const origin = supabasePublicOrigin();
  const search = new URL(req.url).search;
  return `${origin}/functions/v1/twilio-sms-webhook${search}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function validateTwilioSignature(
  fullUrl: string,
  signature: string,
  authToken: string,
  params: Record<string, string>,
): Promise<boolean> {
  if (!signature) return false;

  const sortedKeys = Object.keys(params).sort();
  let signingString = fullUrl;
  for (const k of sortedKeys) signingString += k + params[k];

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(authToken),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signingString),
  );
  const expected = bytesToBase64(new Uint8Array(sig));
  return timingSafeEqual(expected, signature);
}

export function parseFormBody(raw: string): Record<string, string> {
  const params: Record<string, string> = Object.create(null);
  const search = new URLSearchParams(raw);
  for (const [k, v] of search.entries()) {
    if (Object.hasOwn(params, k)) throw new SmsError("DUPLICATE", "Ambiguous callback.", 400);
    params[k] = v;
  }
  return params;
}

// ---------------------------------------------------------------------------
// Receiving organization
// ---------------------------------------------------------------------------

function digitsOnly(raw: string): string {
  return (raw || "").replace(/\D/g, "");
}

function buildPhoneCandidates(raw: string): string[] {
  const out = new Set<string>();
  const trimmed = (raw || "").trim();
  if (!trimmed) return [];
  out.add(trimmed);
  const d = digitsOnly(trimmed);
  if (d.length === 10) {
    out.add(`+1${d}`);
    out.add(`1${d}`);
    out.add(d);
  } else if (d.length === 11 && d.startsWith("1")) {
    out.add(`+${d}`);
    out.add(d);
    out.add(d.slice(1));
    out.add(`+1${d.slice(1)}`);
  } else if (d.length > 0) {
    out.add(`+${d}`);
  }
  return [...out];
}

export async function resolveOrgFromToNumber(
  supabase: Db,
  toNumber: string,
): Promise<string | null> {
  const numbers = buildPhoneCandidates(toNumber);
  if (Deno.env.get("SMS_INBOUND_RETENTION") === "v1" && numbers.length) {
    // Do not select a tenant by lookup order when aliases conflict.
    const { data, error } = await supabase.from("phone_numbers")
      .select("organization_id").in("phone_number", numbers).maybeSingle();
    if (error) throw new SmsError("WEBHOOK_LOOKUP", "Callback lookup unavailable.", 503);
    return data?.organization_id ?? null;
  }
  for (const cand of numbers) {
    const { data, error } = await supabase
      .from("phone_numbers")
      .select("organization_id")
      .eq("phone_number", cand)
      .maybeSingle();
    if (error) {
      throw new SmsError("WEBHOOK_LOOKUP", "Callback lookup unavailable.", 503);
    }
    if (data?.organization_id) return data.organization_id as string;
  }
  return null;
}

type Fields = Record<string, string>;
export interface Delivery {
  // Set by independent intake only, inside the authenticated relay and sealed envelope.
  route?: { period: string; phoneSid: string | null };
  url: string;
  signature: string;
  raw: string;
  contentType: string;
  deliveryId: string | null;
}
type Lease = { org: string; sid: string; fingerprint: string; envelope: string; lease: string };
type Result = "stored" | "replay" | "review" | "held";

export const relayPath = "/functions/v1/twilio-sms-webhook";
export const receiptPath = relayPath + "/receipt";

// A retained external URL is a fixed, independently configured signing context.
// Never infer it from Host, forwarded headers, form fields or an operator input.
export function intakeUrl(value: string): string {
  const u = new URL(value);
  if (u.href !== value || u.hash || value.includes("#") || u.username || u.password ||
      u.pathname !== "/v1/inbound" || (u.protocol !== "https:" &&
      !(u.protocol === "http:" && u.hostname === "127.0.0.1"))) {
    throw new Error("Invalid intake endpoint");
  }
  return value;
}

export function relaySecret(secret: string): string {
  if (decode64(secret).length !== 32) throw new Error("Invalid intake credentials");
  return secret;
}

export function relayConfig() {
  const secret = relaySecret(Deno.env.get("SMS_INTAKE_SECRET") ?? "");
  const url = intakeUrl(Deno.env.get("SMS_INTAKE_CALLBACK_URL") ?? "");
  if (!retentionEnabled() || Deno.env.get("SMS_INTAKE_GATE") !== "v1" ||
      Deno.env.get("SMS_INTAKE_GATE_URL") !== new URL(url).origin + "/v1/admit" ||
      secret === Deno.env.get("SMS_INBOUND_RETENTION_KEY")) throw new Error("Intake unavailable");
  return { secret, url };
}

export function checkEnvelope(d: Delivery) {
  if (!d || typeof d.raw !== "string" || utf8.encode(d.raw).length > 16384 ||
      d.raw.includes("\uFFFD") || typeof d.contentType !== "string" ||
      !/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(d.contentType) ||
      typeof d.signature !== "string" || !/^[A-Za-z0-9+/]{27}=$/.test(d.signature) ||
      !(d.deliveryId === null || (typeof d.deliveryId === "string" &&
      /^[\x21-\x7e]{1,256}$/.test(d.deliveryId)))) {
    throw new SmsError("ENVELOPE", "Invalid delivery.", 400);
  }
}

export async function acceptRelay(req: Request, body: string) {
  const { secret, url } = relayConfig();
  const nonce = await verifyRequest(req, body, secret, relayPath);
  const { organization_id: org, delivery } = JSON.parse(body);
  if (typeof org !== "string" || !UUID.test(org) || delivery?.url !== url) {
    throw new SmsError("RELAY_SCOPE", "Invalid delivery.", 403);
  }
  checkEnvelope(delivery);
  return { org, delivery: delivery as Delivery, nonce, secret };
}

export async function relayReceipt(relay: Awaited<ReturnType<typeof acceptRelay>>,
  result: "stored" | "replay", fields: Fields) {
  const fingerprint = await fingerprintOf(relay.org, relay.delivery, fields);
  const body = JSON.stringify({ result, nonce: relay.nonce, organization_id: relay.org, fingerprint });
  const headers = await signedHeaders(relay.secret, receiptPath, body);
  return new Response(body, { headers: { ...headers, "Cache-Control": "no-store" } });
}

export async function verifyDelivery(db: Db, org: string, delivery: Delivery, fields: Fields) {
  if (delivery.route) {
    if (delivery.url !== relayConfig().url || !UUID.test(delivery.route.period) ||
        !delivery.route.phoneSid || !/^PN[0-9a-f]{32}$/i.test(delivery.route.phoneSid) ||
        !/^\+[1-9]\d{6,14}$/.test(fields.To)) return false;
    const { data, error } = await db.from("phone_numbers")
      .select("organization_id,twilio_sid,status").in("phone_number",buildPhoneCandidates(fields.To)).maybeSingle();
    if (error || !data || data.organization_id !== org || data.twilio_sid !== delivery.route.phoneSid ||
        !["active","Active"].includes(data.status)) return false;
  }
  const scoped = await inboundCredential(db, org, fields, !!delivery.route);
  let token = scoped ?? Deno.env.get("TWILIO_AUTH_TOKEN");
  if (!scoped && Deno.env.get("SMS_INBOUND_RETENTION") === "v1") {
    // A legacy line still requires an explicit platform account binding before
    // retention. Do not accept a different account on a retry or after a move.
    const platform = loadOutboundTwilioCreds();
    if (platform.ok && fields.AccountSid === platform.creds.accountSid) {
      token = platform.creds.authToken;
    } else if (!fields.AccountSid || fields.AccountSid !== Deno.env.get("TWILIO_ACCOUNT_SID")) {
      return false;
    }
  }
  return !!token && await validateTwilioSignature(delivery.url, delivery.signature, token, fields);
}

// Both settings absent means the pre-activation release. A partial or malformed
// activation must never fall back to the old path. Confirm every instance in the
// release manifest and keep the settings intact across a rollback.
export function retentionEnabled() {
  const mode = Deno.env.get("SMS_INBOUND_RETENTION");
  if (mode === undefined && Deno.env.get("SMS_INBOUND_RETENTION_KEY") === undefined) return false;
  if (mode !== "v1") throw new Error("Retention configuration incomplete");
  return true;
}

const utf8 = new TextEncoder();
function decode64(text: string) {
  const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
  if (bytesToBase64(bytes) !== text) throw new Error("Invalid encoding");
  return bytes;
}
async function encryptionKey() {
  const raw = decode64(Deno.env.get("SMS_INBOUND_RETENTION_KEY") ?? "");
  if (raw.length !== 32) throw new Error("Retention key unavailable");
  return await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
function binding(org: string, sid: string, fingerprint: string) {
  return utf8.encode(JSON.stringify(["agentflow-inbound-v1", org, sid, fingerprint]));
}
export function fingerprintOf(org: string, d: Delivery, fields: Fields) {
  // Bind all signed fields, including unrecognized future ones. Delivery attempt
  // headers and form ordering may vary across otherwise identical retries.
  const sorted = Object.keys(fields).sort().map(k => [k, fields[k]]);
  return digest(JSON.stringify([1, org, d.url, d.signature, sorted]));
}
async function seal(key: CryptoKey, delivery: Delivery, additionalData: Uint8Array<ArrayBuffer>) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData },
    key, utf8.encode(JSON.stringify(delivery)),
  );
  return ["v1", bytesToBase64(iv), bytesToBase64(new Uint8Array(sealed))].join(".");
}
async function openDelivery(key: CryptoKey, claim: Lease): Promise<Delivery> {
  const parts = claim.envelope.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") throw new Error("Unknown envelope");
  const iv = decode64(parts[1]);
  if (iv.length !== 12) throw new Error("Invalid envelope");
  const additionalData = binding(claim.org, claim.sid, claim.fingerprint);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData }, key, decode64(parts[2]));
  const d = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plain));
  if (typeof d?.raw !== "string" || typeof d?.signature !== "string" || typeof d?.url !== "string") {
    throw new Error("Unexpected delivery context");
  }
  if (d.url !== edgeFunctionAbsoluteUrl(new Request(d.url))) {
    if (d.url !== relayConfig().url) throw new Error("Unexpected delivery context");
    checkEnvelope(d);
  }
  return d;
}

export async function captureAndProcess(
  db: Db, org: string, delivery: Delivery, fields: Fields, stopConfirmed: boolean,
): Promise<Result> {
  const sid = fields.MessageSid;
  if (!UUID.test(org) || !/^SM[0-9a-f]{32}$/i.test(sid ?? "") ||
      !/^AC[0-9a-f]{32}$/i.test(fields.AccountSid ?? "") || !fields.From || !fields.To) {
    throw new Error("Incomplete inbound identity");
  }
  const fingerprint = await fingerprintOf(org, delivery, fields);
  const key = await encryptionKey();
  const envelope = await seal(key, delivery, binding(org, sid, fingerprint));
  const capture = await db.rpc("capture_inbound_sms", {
    p_org: org, p_sid: sid, p_fingerprint: fingerprint, p_envelope: envelope,
  });
  if (capture.error || !stopConfirmed) return "held";
  if (capture.data === "committed") return "replay";
  if (capture.data !== "pending") return "review";
  return await processOne(db, org, sid);
}

// One operation per invocation. Never take a payload, destination or receipt
// from an operator. Decrypt only the row leased by the database for this agency.
export async function processOne(db: Db, org: string, sid: string | null = null): Promise<Result> {
  if (!UUID.test(org) || !retentionEnabled()) throw new Error("Recovery unavailable");
  const key = await encryptionKey();
  const { data: row, error } = await db.rpc("claim_inbound_sms", { p_org: org, p_sid: sid });
  if (error) throw new SmsError("CLAIM", "Recovery unavailable.", error.code === "42501" ? 403 : 503);
  if (row === null) return "held";
  const claim = row as Lease;
  if (claim.org !== org || (sid !== null && claim.sid !== sid) ||
      !/^SM[0-9a-f]{32}$/i.test(claim.sid) || !UUID.test(claim.lease) ||
      !/^[0-9a-f]{64}$/.test(claim.fingerprint)) throw new Error("Invalid claim");
  const identity = { p_org: org, p_sid: claim.sid, p_lease: claim.lease };
  async function hold(): Promise<Result> {
    const result = await db.rpc("hold_inbound_sms", identity);
    if (result.error || result.data !== true) throw new Error("Hold not confirmed");
    return "review";
  }
  let delivery: Delivery;
  let fields: Fields;
  try {
    delivery = await openDelivery(key, claim);
    fields = parseFormBody(delivery.raw);
    if (fields.MessageSid !== claim.sid || !fields.From || !fields.To ||
        !/^AC[0-9a-f]{32}$/i.test(fields.AccountSid ?? "") ||
        await fingerprintOf(org, delivery, fields) !== claim.fingerprint) {
      throw new Error("Invalid retained context");
    }
  } catch {
    // An unavailable or rotated key must not destroy retained ciphertext.
    return await hold();
  }
  if (await resolveOrgFromToNumber(db, fields.To) !== org) return await hold();
  let verified: boolean;
  try {
    verified = await verifyDelivery(db, org, delivery, fields);
  } catch (e) {
    if (e instanceof SmsError && e.status === 403) return await hold();
    throw e;
  }
  if (!verified) return await hold();
  // The independently committed original suppression may have failed. This
  // RPC is idempotent on source ID. A failed suppression leaves the lease open.
  await recordInboundStop(db, org, fields);
  const finished = await db.rpc("finish_inbound_sms", {
    ...identity, p_fingerprint: claim.fingerprint, p_from: fields.From, p_to: fields.To,
    p_account: fields.AccountSid, p_body: fields.Body ?? "",
  });
  if (finished.error || !["stored", "replay", "review", "held"].includes(finished.data)) {
    throw new Error("Finish unconfirmed");
  }
  return finished.data;
}
