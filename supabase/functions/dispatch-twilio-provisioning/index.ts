// Only an unexpired, unconsumed proof from the insert transaction can authorize
// this one organization. Never forward an incoming credential, URL or extra field.
const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405);
  const proof = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.get("Authorization") ?? "")?.[1];
  if (!proof) return reply(401);
  const base = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!base || !serviceKey) return reply(503);
  try {
    const body = await req.json().catch(() => null);
    const org = body?.organization_id;
    if (typeof org !== "string" || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(org)) {
      return reply(401);
    }
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(proof));
    const digest = Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, "0")).join("");
    const headers = {
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    };
    const checked = await fetch(new URL("/rest/v1/rpc/consume_twilio_dispatch", base), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
      headers: { ...headers, apikey: serviceKey },
      body: JSON.stringify({ p_org_id: org, p_digest: digest }),
    });
    if (!checked.ok) {
      await checked.body?.cancel();
      return reply(503);
    }
    if (await checked.json() !== true) return reply(401);

    const result = await fetch(new URL("/functions/v1/provision-twilio-subaccount", base), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(24000),
      headers,
      body: JSON.stringify({ organization_id: org }),
    });
    // The queue needs only a result code. A lost reply never causes a replay.
    await result.body?.cancel();
    return reply(result.ok ? 204 : result.status);
  } catch {
    return reply(503);
  }
});
