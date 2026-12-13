import { withCommunicationsAgreement } from "../_shared/communicationsAgreement.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resend } from "https://esm.sh/resend@3.2.0";
import { resolveSiteUrl, SYSTEM_EMAIL_FROM } from "../_shared/systemEmail.ts";
import { renderTeamInvitationEmail } from "../_shared/systemEmailTemplates.ts";

const headers = {
  "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json", "Cache-Control": "no-store",
};
const respond = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers });
const actions = new Set(["list", "issue-send", "issue-copy", "resend", "copy", "revoke", "delivery-status"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (v: unknown): v is string => typeof v === "string" && uuid.test(v);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const issueFields = new Set(["email", "firstName", "lastName", "role", "uplineId", "teamId", "licensedStates", "commissionLevel"]);
const dispositions = new Set(["accepted", "declined", "sending", "unknown", "held"]);

function command(input: unknown) {
  if (!isObject(input) || Object.keys(input).some(k => !["action","revision","invitation_id","operation_id","details"].includes(k))) return null;
  const { action, revision, invitation_id: id, operation_id: request, details = {} } = input;
  if (typeof action !== "string" || !actions.has(action) || typeof revision !== "number" ||
      !Number.isSafeInteger(revision) || revision < 0 || !isObject(details)) return null;
  const issue = action === "issue-copy" || action === "issue-send";
  if ((issue || action === "list") ? id != null : !isId(id)) return null;
  if ((issue || action === "resend") ? !isId(request) : request != null) return null;
  if (issue) {
    if (Object.keys(details).some(k => !issueFields.has(k)) ||
        ["email","firstName","lastName","role"].some(k => typeof details[k] !== "string") ||
        [details.uplineId, details.teamId].some(v => v != null && !isId(v))) return null;
  } else if (action === "resend") {
    if (Object.keys(details).length !== 1 || typeof details.expected !== "number" ||
        !Number.isSafeInteger(details.expected) || details.expected < 0) return null;
  } else if (Object.keys(details).length) return null;
  return { action, revision, id: id ?? null, request: request ?? null, details };
}

serve(withCommunicationsAgreement(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return respond(405, { success: false, error: "Method not allowed" });
  try {
    const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization") ?? "")?.[1];
    if (!bearer) return respond(401, { success: false, error: "Sign in again" });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } });
    const verified = await db.auth.getUser(bearer);
    if (verified.error || !verified.data.user) return respond(401, { success: false, error: "Sign in again" });
    const input = command(await req.json().catch(() => null));
    if (!input) return respond(400, { success: false, error: "Refresh the invitation screen and review the details" });
    // The database gets identity exclusively from the same bearer Auth just verified.
    const claims = JSON.parse(atob(bearer.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (claims.sub !== verified.data.user.id) return respond(401, { success: false, error: "Sign in again" });
    const context = { actor: verified.data.user.id, session: claims.session_id, exp: claims.exp,
      org: claims.org_id, home: claims.app_metadata?.organization_id, role: claims.user_role,
      app_role: claims.app_metadata?.role, platform: claims.is_super_admin };
    const { data, error } = await db.rpc("manage_team_invitations", {
      p_context: context, p_revision: input.revision, p_action: input.action, p_id: input.id,
      p_request: input.request, p_details: input.details,
    });
    if (error) {
      const messages: Record<string,[number,string]> = {
        "42501": [403,"Invitation access unavailable"], P0002: [404,"Invitation unavailable"],
        "23505": [409,"An invitation already exists or these details changed"],
        "22023": [409,"Invitation details or status changed"], "23514": [409,"Invitation details or status changed"],
      };
      const [status, message] = messages[error.code] ?? [503,"Check the invitation status"];
      return respond(status, { success: false, error: message });
    }
    if (input.action === "list" && Array.isArray(data?.rows)) return respond(200, { success: true, rows: data.rows });
    if (!isId(data?.id)) return respond(503, { success: false, error: "Check the invitation status" });
    const ident = { success: true, invitation_id: data.id };
    if (input.action === "delivery-status") return respond(200, { ...ident, send_version: data.send_version, delivery_held: data.delivery_held });
    if (input.action === "revoke") return respond(200, { ...ident, revoked: data.revoked === true });
    if (input.action === "copy" || input.action === "issue-copy") {
      if (!isId(data.token)) return respond(503, { success: false, error: "Link unavailable" });
      return respond(200, { ...ident, link: `${resolveSiteUrl()}/accept-invite?token=${encodeURIComponent(data.token)}` });
    }
    const delivery = (state: string) => respond(200, { ...ident, delivery: state, email_sent: state === "accepted" });
    if (dispositions.has(data.state)) return delivery(data.state);
    if (data.state !== "claimed" || !isId(data.lease) || !isId(data.token) ||
        typeof data.recipient !== "string" || !data.recipient || typeof data.role !== "string") {
      return respond(503, { success: false, error: "Check the invitation status" });
    }
    const key = Deno.env.get("RESEND_API_KEY");
    let outcome = key ? "unknown" : "declined";
    let providerId: string | null = null;
    if (key) {
      try {
        const inviteUrl = `${resolveSiteUrl()}/accept-invite?token=${encodeURIComponent(data.token)}`;
        const { subject, html, text } = renderTeamInvitationEmail({
          firstName: data.first_name ?? "", role: data.role, organizationName: data.organization_name, inviteUrl,
        });
        const ack = await new Resend(key).emails.send({ from: SYSTEM_EMAIL_FROM, to: [data.recipient], subject, html, text });
        if (ack.error === null && typeof ack.data?.id === "string" && ack.data.id.trim() && ack.data.id.trim().length <= 512) {
          outcome = "accepted"; providerId = ack.data.id.trim();
        } else if (ack.data === null && ack.error && ["validation_error","missing_required_field","invalid_api_key",
          "restricted_api_key","rate_limit_exceeded","invalid_from_address","missing_api_key"].includes("name" in ack.error && typeof ack.error.name === "string" ? ack.error.name : "")) {
          outcome = "declined";
        }
      } catch { outcome = "unknown"; }
    }
    const settled = await db.rpc("finish_team_invitation_mail", {
      p_id: data.id, p_lease: data.lease, p_delivery: outcome, p_provider_id: providerId,
    });
    return delivery(!settled.error && settled.data === true ? outcome : "unknown");
  } catch {
    return respond(503, { success: false, error: "Check the invitation status" });
  }
}));
