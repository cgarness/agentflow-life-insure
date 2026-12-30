// Local-only intake adapter. Supply the line inventory and key material from
// an independent trusted source. Never ask the primary DB to admit a callback.
import type { Evidence, IntakeJournal } from "./journal.ts";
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
  routes: readonly Route[];
  // An absent or unreachable evidence source means all sending stays on hold.
  evidence?: (organization_id: string) => Promise<Evidence>;
  // Supply only after verifying the primary is ready. During maintenance
  // omit this hook. Any uncertain attempt is retained for reconciliation.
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
  const routes = new Map<string, Route>();
  const organizations = new Set<string>();
  for (const r of options.routes) {
    if (
      !UUID.test(r.organization_id) || r.organization_id !== r.organization_id.toLowerCase() ||
      !phone.test(r.line) || !/^AC[a-f0-9]{32}$/i.test(r.account) ||
      typeof r.token !== "string" || r.token.length < 16 || secret === r.token ||
      (r.service !== null && !/^MG[a-f0-9]{32}$/i.test(r.service)) || routes.has(r.line)
    ) {
      throw Error("Unverified intake inventory");
    }
    routes.set(r.line, { ...r });
    organizations.add(r.organization_id);
  }
  if (routes.size === 0) throw Error("Empty intake inventory");
  let healthy = true;
  const checking = new Set<symbol>();
  const evidence = options.evidence;
  const onCaptured = options.onCaptured;
  async function admit(req: Request) {
    if (!equal(req.headers.get("authorization") ?? "", "Bearer " + secret)) return reject(403);
    const raw = await boundedBody(req, 512);
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      return reject(400);
    }
    const { organization_id: org, to, challenge } = input ?? {};
    if (
      !organizations.has(org) || !phone.test(to) || typeof to !== "string" ||
      typeof challenge !== "string" || !UUID.test(challenge) || Object.keys(input).length !== 3
    ) return reject(400);
    if (!healthy || !evidence || checking.size > 0) return reject(503);
    const proof = await evidence(org);
    const allowed = healthy && !checking.size && store.reconcile(org, proof, to);
    return json({ organization_id: org, to, challenge, allowed, checked_at: proof.checked_at });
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
    const route = routes.get(fields.To);
    if (
      !route || route.account !== fields.AccountSid || !phone.test(fields.From) ||
      (fields.MessagingServiceSid ?? null) !== route.service ||
      !/^SM[0-9a-f]{32}$/i.test(fields.MessageSid) ||
      !await validateTwilioSignature(callback, delivery.signature, route.token, fields)
    ) return reject(403);
    const org = route.organization_id;
    const fingerprint = await fingerprintOf(org, delivery, fields);
    const result = store.capture({
      organization_id: org,
      fingerprint,
      delivery,
      from: fields.From,
      sid: fields.MessageSid,
      stop: isStop(fields),
    });
    // Capture and acknowledgment are different. Preserve the existing rule
    // that a successful provider response requires a known committed receipt.
    if (result === "new" && onCaptured) await onCaptured(org);
    if (
      (result === "confirmed" || (result === "new" && onCaptured)) &&
      evidence && store.stillCommitted(org, fingerprint, await evidence(org))
    ) {
      return confirmed();
    }
    return reject(result === "conflict" ? 409 : 503);
  }
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return reject(405);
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
