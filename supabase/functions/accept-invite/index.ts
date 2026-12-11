import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // This endpoint is lookup-only. The website completes signup through create-user.
  const headers = { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" };

  try {
    let bodyToken: string | null = null;
    if (req.method === "POST") {
      // Empty or malformed bodies can still be query-token lookups, as in v68.
      const body: unknown = await req.json().catch(() => null);
      if (body && typeof body === "object") {
        if ("action" in body && body.action === "accept") {
          return new Response(
            JSON.stringify({ success: false, error: "Please open the original invitation link to sign up." }),
            { status: 410, headers }
          );
        }
        if ("token" in body && typeof body.token === "string") bodyToken = body.token;
      }
    }

    const token = new URL(req.url).searchParams.get("token") || bodyToken;
    if (!token) {
      return new Response(
        JSON.stringify({ success: false, error: "Missing token parameter" }),
        { status: 400, headers }
      );
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const { data: invitation, error: queryError } = await supabaseAdmin
      .from("invitations")
      .select("id, email, role, first_name, last_name, organization_id")
      .eq("token", token)
      .eq("status", "Pending")
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (queryError || !invitation) {
      return new Response(
        JSON.stringify({ success: false, error: "Invitation not found or expired" }),
        { status: 404, headers }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        email: invitation.email,
        role: invitation.role,
        first_name: invitation.first_name,
        last_name: invitation.last_name,
        organization_id: invitation.organization_id,
        invitation_id: invitation.id,
      }),
      { status: 200, headers }
    );
  } catch {
    return new Response(
      JSON.stringify({ success: false, error: "Could not verify invitation" }),
      { status: 500, headers }
    );
  }
});
