// Invitation-only. The database binds each attempt to a fresh Auth ID and
// consumes the invitation in the Auth insert transaction. The browser supplies
// names and credentials only. Never compensate by reopening an Accepted row.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resend } from "https://esm.sh/resend@3.2.0";
import { renderConfirmationEmail } from "../_shared/systemEmailTemplates.ts";
import { resolveSiteUrl, SYSTEM_EMAIL_FROM } from "../_shared/systemEmail.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const invalid = "This invitation link is not valid. Ask your admin to send a new one.";
const uncertain = "We could not verify your signup. Check your email or contact your agency administrator.";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function reply(result: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(result), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
const refuse = () => reply({ success: false, error: invalid }, 400);
const unknown = () => reply({ success: false, outcome: "unknown", error: uncertain });
const trimmed = (value: unknown) => typeof value === "string" ? value.trim() : "";

function adminClient() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
type Admin = ReturnType<typeof adminClient>;
type Grant = { user_id: string; attempt_id: string };

function validGrant(value: unknown): value is Grant {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 2) return false;
  const { user_id, attempt_id } = value as Partial<Grant>;
  return typeof user_id === "string" && uuid.test(user_id) && typeof attempt_id === "string" &&
    uuid.test(attempt_id) && user_id.toLowerCase() !== attempt_id.toLowerCase();
}

// Only the first resolution of a committed attempt can reach this step.
// A provider acknowledgment means accepted for sending, not inbox delivery.
async function sendConfirmation(
  client: Admin,
  id: string,
  email: string,
  password: string,
  firstName: string,
): Promise<boolean> {
  try {
    const key = Deno.env.get("RESEND_API_KEY");
    if (!key?.trim()) return false;
    const { data, error } = await client.auth.admin.generateLink({
      type: "signup",
      email,
      password,
      options: { redirectTo: resolveSiteUrl() + "/dashboard" },
    });
    if (error || data?.user?.id !== id || !data.properties?.action_link) return false;
    const rendered = renderConfirmationEmail({
      firstName: firstName || "there",
      actionLink: data.properties.action_link,
    });
    const sent = await new Resend(key).emails.send({
      from: SYSTEM_EMAIL_FROM,
      to: [email],
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
    return sent?.error === null && trimmed(sent.data?.id).length > 0;
  } catch {
    // Never disclose provider errors or the confirmation link.
    return false;
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ success: false, error: "Method not allowed." }, 405);

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return refuse();
    body = parsed;
  } catch {
    return refuse();
  }
  const email = trimmed(body.email).toLowerCase();
  const password = body.password;
  if (!email || typeof password !== "string" || !password) {
    return reply({ success: false, error: "Email and password are required" });
  }
  const token = trimmed(body.invite_token);
  if (body.signup_source !== "invite" && !token) {
    return reply({
      success: false,
      error: "Self-service signup is temporarily disabled. Please use a valid invitation link.",
    }, 403);
  }
  if (!uuid.test(token)) return refuse();

  let client: Admin;
  let grant: Grant;
  try {
    client = adminClient();
    const { data, error } = await client.rpc("begin_invitation_signup", { p_token: token, p_email: email });
    if (error) return refuse();
    if (data?.busy === true && Object.keys(data).length === 1) {
      return reply({ success: false, error: "This invitation is already in use." }, 409);
    }
    if (!validGrant(data)) return refuse();
    grant = data;
  } catch {
    return refuse();
  }

  const firstName = trimmed(body.first_name);
  let returnedId: string | undefined;
  try {
    const { data } = await client.auth.admin.createUser({
      id: grant.user_id,
      email,
      password,
      email_confirm: false,
      user_metadata: {
        first_name: firstName,
        last_name: trimmed(body.last_name),
        needs_app_wizard: true,
        signup_source: "invite",
      },
    });
    returnedId = data?.user?.id;
  } catch {
    // A timeout might follow a successful commit. Resolve it exactly once.
  }

  try {
    const { data, error } = await client.rpc("resolve_invitation_signup", { p_attempt_id: grant.attempt_id });
    if (error || (returnedId !== undefined && returnedId !== grant.user_id)) return unknown();
    if (data === "invalid" && returnedId === undefined) return refuse();
    if (data === "not_created" && returnedId === undefined) {
      return reply({
        success: false,
        outcome: "not_created",
        error: "Could not complete signup. Please try again.",
      });
    }
    if (data !== "created") return unknown();
  } catch {
    return unknown();
  }

  const sent = await sendConfirmation(client, grant.user_id, email, password, firstName);
  return reply({ success: true, user_id: grant.user_id, email_sent: sent });
});
