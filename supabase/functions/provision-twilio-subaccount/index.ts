const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

const json = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: corsHeaders });

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const sidPattern = /^AC[0-9a-f]{32}$/i;
type Failure = "provider_uncertain" | "invalid_response" | "receipt_failed" | "activation_failed";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Server configuration error" }, 500);

  // Both the automatic dispatcher and verified Super Admin retry must use
  // the runtime service credential. A database dispatch proof cannot pass.
  if (req.headers.get("Authorization") !== `Bearer ${serviceRoleKey}`) {
    return json({ error: "Unauthorized" }, 401);
  }

  const masterSid = Deno.env.get("TWILIO_MASTER_ACCOUNT_SID");
  const masterToken = Deno.env.get("TWILIO_MASTER_AUTH_TOKEN");
  if (!masterSid || !sidPattern.test(masterSid) || !masterToken) {
    return json({ error: "Server configuration error" }, 500);
  }
  const body = await req.json().catch(() => null);
  const org = body?.organization_id;
  if (typeof org !== "string" || !uuid.test(org)) return json({ error: "Invalid organization" }, 400);

  // Separate committed transactions. No redirect, automatic HTTP retry,
  // database error text, raw provider response or token leaves this boundary.
  async function rpc(name: string, params: Record<string, string>): Promise<unknown> {
    try {
      const res = await fetch(new URL("/rest/v1/rpc/" + name, supabaseUrl), {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(3500),
        headers: {
          apikey: serviceRoleKey!,
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ p_org_id: org, ...params }),
      });
      if (res.ok) return await res.json();
      await res.body?.cancel();
    } catch {
      // Unknown outcome. The next handler must read the durable receipt.
    }
    return null;
  }

  const claim = await rpc("claim_twilio_provisioning", {}) as {
    status?: string;
    name?: string;
    attempt_id?: string;
    subaccount_sid?: string;
  } | null;
  if (claim?.status === "already_provisioned") {
    return json({ status: claim.status, organization_id: org, subaccount_sid: claim.subaccount_sid });
  }
  if (claim?.status === "missing") return json({ error: "Organization not found" }, 404);
  if (claim?.status === "needs_review") {
    return json({ status: "needs_review", error: "Reconcile provisioning before proceeding" }, 409);
  }
  if (claim?.status !== "claimed" || !claim.attempt_id || !uuid.test(claim.attempt_id)) {
    return json({ error: "Provisioning unavailable" }, 503);
  }

  const attempt = { p_attempt_id: claim.attempt_id };
  async function hold(failure: Failure) {
    // Even if this write fails, the original claim permanently blocks another POST.
    const held = await rpc("hold_twilio_provisioning", { ...attempt, p_failure: failure });
    if (held !== true) return json({ status: "unconfirmed", error: "Verify provisioning outcome" }, 503);
    return json({ status: "pending_manual", error: "Provisioning requires reconciliation" }, 502);
  }

  const friendlyName = (claim.name?.trim() || `AgentFlow Org ${org}`).slice(0, 64);
  let payload: Record<string, unknown> | null;
  try {
    const result = await fetch("https://api.twilio.com/2010-04-01/Accounts.json", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Basic " + btoa(`${masterSid}:${masterToken}`),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({ FriendlyName: friendlyName }).toString(),
    });
    if (!result.ok) {
      await result.body?.cancel();
      return hold("provider_uncertain");
    }
    payload = await result.json();
  } catch {
    return hold("provider_uncertain");
  }

  const sid = payload?.sid;
  if (
    typeof sid !== "string" || !sidPattern.test(sid) || sid.toLowerCase() === masterSid.toLowerCase() ||
    payload?.owner_account_sid !== masterSid
  ) return hold("invalid_response");

  // Preserve the SID even when the token is missing or settlement subsequently fails.
  const receipt = { ...attempt, p_sid: sid };
  if (await rpc("record_twilio_provisioning_sid", receipt) !== true) return hold("receipt_failed");
  const token = payload.auth_token;
  if (
    typeof token !== "string" || !token || /\s/.test(token) ||
    payload.status !== "active" || payload.friendly_name !== friendlyName
  ) {
    return hold("invalid_response");
  }
  if (await rpc("finish_twilio_provisioning", { ...receipt, p_token: token }) !== true) {
    return hold("activation_failed");
  }
  return json({ status: "active", organization_id: org, subaccount_sid: sid, attempts: 1 });
});
