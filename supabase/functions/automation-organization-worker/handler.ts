import type { sweepAutomationWork } from "../_shared/automations/runtime.ts";

// Only this organization has opted into the minute schedule.
export const pilotOrganizationId = "a0000000-0000-0000-0000-000000000001";
const audience = "automation-organization-worker";
const encoder = new TextEncoder();

type Sweep = (organizationId: string) => ReturnType<typeof sweepAutomationWork>;

export async function handleOrganizationTick(req: Request, secret: string, sweep: Sweep, now = Date.now()) {
  if (req.method !== "POST") return Response.json({ success: false }, { status: 405 });
  if (!secret) return Response.json({ success: false }, { status: 503 });

  const timestamp = req.headers.get("X-Automation-Timestamp") ?? "";
  const signed = req.headers.get("X-Automation-Signature") ?? "";
  const age = Math.floor(now / 1000) - Number(timestamp);
  if (!/^\d{10}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signed) || age < -10 || age > 90) {
    return Response.json({ success: false }, { status: 401 });
  }
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const signature = Uint8Array.from(signed.match(/../g)!, byte => parseInt(byte, 16));
  const verified = await crypto.subtle.verify("HMAC", key, signature, encoder.encode([audience, pilotOrganizationId, timestamp].join("\n")));
  if (!verified) return Response.json({ success: false }, { status: 401 });

  const payload = await req.json().catch(() => null);
  if (payload?.organization_id !== pilotOrganizationId) return Response.json({ success: false }, { status: 403 });
  try {
    const automation = await sweep(pilotOrganizationId);
    const success = automation.failed_claims === 0 && automation.failed_stages.length === 0;
    return Response.json({ success, organization_id: pilotOrganizationId, automation }, { status: success ? 200 : 503 });
  } catch {
    console.error("Automation organization sweep failed");
    return Response.json({ success: false }, { status: 503 });
  }
}
