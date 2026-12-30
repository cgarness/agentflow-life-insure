// Internal, operator-driven recovery. PostgREST must authorize the *caller*
// for the service-only claim. Never elevate a user's request to service_role.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { processOne } from "../_shared/sms/inboundRetention.ts";
import { boundedBody, SmsError, UUID } from "../_shared/sms/wire.ts";

function reply(status: number, result: string) {
  return Response.json({ result }, { status, headers: { "Cache-Control": "no-store" } });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, "method");
  const authorization = req.headers.get("authorization");
  if (!authorization || !/^Bearer \S+$/i.test(authorization)) return reply(401, "unauthorized");
  try {
    const input = JSON.parse(await boundedBody(req, 256));
    if (typeof input?.organization_id !== "string" || !UUID.test(input.organization_id) ||
        Object.keys(input).length !== 1) return reply(400, "invalid");
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const outcome = await processOne(db, input.organization_id.toLowerCase());
    if (outcome === "held") return reply(409, "no_commit");
    if (outcome === "review") return reply(409, "review");
    // This result describes the single leased row only. An external intake
    // still needs an independently matched receipt before clearing its hold.
    if (outcome === "stored" || outcome === "replay") return reply(200, outcome);
    return reply(503, "unconfirmed");
  } catch (e) {
    if (e instanceof SyntaxError) return reply(400, "invalid");
    if (e instanceof SmsError && e.status < 500) return reply(e.status, "refused");
    return reply(503, "unconfirmed");
  }
});
