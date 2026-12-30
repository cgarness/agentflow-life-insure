// Local-only intake adapter. Supply the line inventory and key material from
// an independent trusted source. Never ask the primary DB to admit a callback.
import type { RouteInventory } from "./routeInventory.ts";
import { controlPath, routeResponse } from "../../supabase/functions/_shared/sms/numberProtection.ts";
import { verifyRequest } from "../../supabase/functions/_shared/sms/wire.ts";
import type { Evidence, IntakeEvent, IntakeJournal } from "./journal.ts";
import {
  checkEnvelope,
  fingerprintOf,
  intakeUrl,
  parseFormBody,
  relaySecret,
  validateTwilioSignature,
} from "../../supabase/functions/_shared/sms/inboundRetention.ts";
import { isStop } from "../../supabase/functions/_shared/sms/webhook.ts";
import { boundedBody, equal, json, SmsError, UUID } from "../../supabase/functions/_shared/sms/wire.ts";

export type Route = {
  organization_id: string;
  line: string;
  account: string;
  token: string;
  service: string | null;
};
type Settings = {
  callback: string;
  secret: string;
  // Static routes are reserved for the original, isolated regression fixture.
  routes?: readonly Route[];
  inventory?: RouteInventory;
  controlSecret?: string;
  // An absent or unreachable evidence source means all sending stays on hold.
  evidence?: (organization_id: string) => Promise<Evidence>;
  // Supply only after verifying the primary is ready. During maintenance
  // omit this hook. Any uncertain attempt is retained for reconciliation.
  archive?: (event: IntakeEvent) => Promise<void>;
  onCaptured?: (organization_id: string) => Promise<void>;
};
const phone = /^\+[1-9]\d{6,14}$/;
const reject = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });
const confirmed = () =>
  new Response("<Response/>", {
    headers: { "Content-Type": "text/xml", "Cache-Control": "no-store" },
  });

export function receiver(store: IntakeJournal, options: Settings) {
  const secret = relaySecret(options.secret);
  const callback = intakeUrl(options.callback);
  const gate = new URL(callback).origin + "/v1/admit";
  const controlUrl = new URL(callback).origin + controlPath;
  const { inventory, controlSecret } = options;
  if (inventory) {
    if (
      inventory.journal !== store || inventory.callback !== callback || options.routes ||
      !controlSecret || relaySecret(controlSecret) === secret
    ) throw Error("Invalid protection setup");
  } else if (
    controlSecret !== undefined || store.routes() || new URL(callback).hostname !== "127.0.0.1"
  ) {
    throw Error("Independent inventory required");
  }
  const routes = new Map<string, Route>();
  for (const r of options.routes ?? []) {
    if (
      !UUID.test(r.organization_id) || r.organization_id !== r.organization_id.toLowerCase() ||
      !phone.test(r.line) || !/^AC[a-f0-9]{32}$/i.test(r.account) ||
      typeof r.token !== "string" || r.token.length < 16 || secret === r.token ||
      (r.service !== null && !/^MG[a-f0-9]{32}$/i.test(r.service)) || routes.has(r.line)
    ) {
      throw Error("Unverified intake inventory");
    }
    routes.set(r.line, { ...r });
  }
  if (!inventory && routes.size === 0) throw Error("Empty intake inventory");
  let healthy = true;
  const checking = new Set<symbol>();
  const evidence = options.evidence;
  const onCaptured = options.onCaptured;
  async function change(req: Request) {
    if (
      !healthy || !inventory || !controlSecret || req.headers.get("content-type") !== "application/json"
    ) {
      return reject(403);
    }
    try {
      const raw = await boundedBody(req, 4096);
      const nonce = await verifyRequest(req, raw, controlSecret, controlPath);
      const data = JSON.parse(raw);
      if (data.callback !== callback || Object.keys(data).length !== 3) return reject(400);
      await inventory.control(data.action, data.change, nonce);
      return await routeResponse(controlSecret, nonce, raw);
    } catch (e) {
      return reject(e instanceof SmsError ? e.status : 503);
    }
  }
  async function admit(req: Request) {
    if (!equal(req.headers.get("authorization") ?? "", "Bearer " + secret)) return reject(403);
    const raw = await boundedBody(req, 512);
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      return reject(400);
    }
    const { organization_id: org, to, challenge, line, account, service } = input ?? {};
    if (
      !UUID.test(org) || !phone.test(to) || typeof to !== "string" || typeof line !== "string" ||
      typeof challenge !== "string" || !UUID.test(challenge) || Object.keys(input).length !== 6
    ) return reject(400);
    const permitted = () => {
      if (inventory) return inventory.permits(org, line, account, service);
      const r = routes.get(line);
      return !!r && r.organization_id === org && r.account === account && r.service === service;
    };
    if (!healthy || !evidence || checking.size > 0 || !permitted()) return reject(503);
    const proof = await evidence(org);
    const allowed = healthy && !checking.size && permitted() && store.reconcile(org, proof, to);
    return json({
      organization_id: org,
      to,
      challenge,
      line,
      account,
      service,
      allowed,
      checked_at: proof.checked_at,
    });
  }
  async function receive(req: Request) {
    const delivery = {
      url: callback,
      raw: await boundedBody(req),
      signature: req.headers.get("x-twilio-signature") ?? "",
      deliveryId: req.headers.get("i-twilio-idempotency-token"),
      contentType: req.headers.get("content-type") ?? "",
    };
    checkEnvelope(delivery);
    const fields = parseFormBody(delivery.raw);
    const selected = inventory?.capture(
      fields.To,
      fields.AccountSid,
      fields.MessagingServiceSid ?? null,
    );
    const route = selected
      ? {
        ...selected,
        account: fields.AccountSid,
        service: fields.MessagingServiceSid ?? null,
        token: inventory?.token(fields.AccountSid),
      }
      : routes.get(fields.To);
    if (
      !route?.token || route.token === secret || route.token === controlSecret ||
      route.account !== fields.AccountSid || !phone.test(fields.From) ||
      (fields.MessagingServiceSid ?? null) !== route.service ||
      !/^SM[0-9a-f]{32}$/i.test(fields.MessageSid) ||
      !await validateTwilioSignature(callback, delivery.signature, route.token, fields)
    ) return reject(403);
    const org = route.organization_id;
    const fingerprint = await fingerprintOf(org, delivery, fields);
    const retained = selected
      ? { ...delivery, route: { period: selected.period, phoneSid: selected.phoneSid } }
      : delivery;
    const event = {
      organization_id: org,
      fingerprint,
      delivery: retained,
      from: fields.From,
      sid: fields.MessageSid,
      stop: isStop(fields),
    };
    // A verified arrival must be durable independently of a failed first
    // disk. Keep local capture on a failed second write, without acknowledgement.
    let copied = false;
    try {
      await options.archive?.(event);
      copied = true;
    } catch { /* independent evidence stays incomplete */ }
    const result = store.capture(event, !copied);
    if (!copied) return reject(503);
    // Capture and acknowledgment are different. Preserve the existing rule
    // that a successful provider response requires a known committed receipt.
    if (inventory && !inventory.authorize(org, retained)) {
      return reject(result === "conflict" ? 409 : 503);
    }
    if (result === "new" && onCaptured) await onCaptured(org);
    if (
      (result === "confirmed" || (result === "new" && onCaptured)) &&
      evidence && store.stillCommitted(org, fingerprint, await evidence(org)) &&
      (!inventory || inventory.authorize(org, retained))
    ) {
      return confirmed();
    }
    return reject(result === "conflict" ? 409 : 503);
  }
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return reject(405);
    if (req.url === controlUrl) return await change(req);
    if (req.url !== callback && req.url !== gate) return reject(404);
    const id = Symbol();
    try {
      if (req.url === gate) return await admit(req);
      checking.add(id);
      return await receive(req);
    } catch (e) {
      if (e instanceof SmsError && e.status < 500) return reject(e.status);
      // An unconfirmed durable write must also close local admission.
      healthy = false;
      return reject(503);
    } finally {
      checking.delete(id);
    }
  };
}
