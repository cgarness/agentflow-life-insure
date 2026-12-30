import type { IntakeJournal, Ticket } from "./journal.ts";
import {
  checkEnvelope,
  fingerprintOf,
  intakeUrl,
  parseFormBody,
  receiptPath,
  relayPath,
  relaySecret,
} from "../../supabase/functions/_shared/sms/inboundRetention.ts";
import { boundedBody, signedHeaders, verifyRequest } from "../../supabase/functions/_shared/sms/wire.ts";

import type { RouteInventory } from "./routeInventory.ts";

type Handoff = {
  inventory?: RouteInventory;
  target: string;
  callback: string;
  secret: string;
  fence?: (org: string, fingerprint: string) => Promise<void>;
  transport?: (request: Request) => Promise<Response>;
};

async function deliver(t: Ticket, link: Handoff): Promise<boolean> {
  const secret = relaySecret(link.secret);
  const edge = new URL(link.target);
  if (
    link.target !== edge.origin + relayPath ||
    !(edge.protocol === "https:" ||
      (edge.protocol === "http:" && edge.hostname === "127.0.0.1" && edge.port)) ||
    t.delivery.url !== intakeUrl(link.callback)
  ) return false;
  checkEnvelope(t.delivery);
  const fields = parseFormBody(t.delivery.raw);
  if (await fingerprintOf(t.organization_id, t.delivery, fields) !== t.fingerprint) return false;
  const body = JSON.stringify({ organization_id: t.organization_id, delivery: t.delivery });
  const headers = await signedHeaders(secret, relayPath, body);
  await link.fence?.(t.organization_id, t.fingerprint);
  // Revalidate after signing in case the number changed during the await.
  if (t.delivery.route && !link.inventory?.authorize(t.organization_id, t.delivery)) return false;
  const signal = AbortSignal.timeout(8000);
  const response = await (link.transport ?? fetch)(
    new Request(link.target, {
      method: "POST",
      body,
      signal,
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      headers: { ...headers, "x-agentflow-intake": "v1" },
    }),
  );
  if (
    signal.aborted || response.status !== 200 || response.redirected ||
    (response.url && response.url !== link.target) || !response.body ||
    response.headers.get("content-type")?.split(";")[0] !== "application/json"
  ) {
    await response.body?.cancel();
    return false;
  }
  // A successful direct webhook, the wrong attempt or a single-claim worker
  // response is not a receipt for this event.
  const receipt = new Request(edge.origin + receiptPath, {
    method: "POST",
    headers: response.headers,
    body: response.body,
  });
  const raw = await boundedBody(receipt, 1024);
  await verifyRequest(receipt, raw, secret, receiptPath);
  const result = JSON.parse(raw);
  return !signal.aborted && result.nonce === headers["x-sms-nonce"] &&
    result.organization_id === t.organization_id && result.fingerprint === t.fingerprint &&
    (result.result === "stored" || result.result === "replay");
}

// The operator must first verify both primary availability and the inventory
// of a restored instance. A transport failure never schedules another attempt.
export async function reconcileOne(store: IntakeJournal, organization_id: string, link: Handoff) {
  const ticket = store.claim(
    organization_id,
    (delivery) => link.inventory?.disposition(organization_id, delivery) ?? false,
  );
  if (!ticket) return "no_claim";
  let matched = false;
  try {
    matched = await deliver(ticket, link);
  } catch { /* uncertain, keep it */ }
  return store.finish(ticket, matched) ? "confirmed" : "review";
}
