// Ordinary resend uses the typed invite-user operation. The separate first-Admin
// send requires its original provision request, current operator, revision and attempt.
import { withCommunicationsAgreement } from "../_shared/communicationsAgreement.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resend } from "https://esm.sh/resend@3.2.0";
import { resolveSiteUrl, SYSTEM_EMAIL_FROM } from "../_shared/systemEmail.ts";
import { renderTeamInvitationEmail } from "../_shared/systemEmailTemplates.ts";
import {
  authenticateRequest,
  isOrgAdmin,
  SystemEmailAuthClient,
} from "../_shared/systemEmailAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

// Auth has already verified this exact bearer token. The database independently
// matches its session, actor, home agency and revision against current rows.
function senderContext(req: Request) {
  try {
    const token = req.headers.get("Authorization")!.split(" ")[1];
    const claims = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    const home = claims.app_metadata?.organization_id ?? null;
    return { session: claims.session_id ?? null, expires: claims.exp ?? null, home: claims.is_super_admin !== true || (claims.org_id && claims.org_id !== home) ? null : home };
  } catch {
    return { session: null, expires: null, home: null };
  }
}

serve(withCommunicationsAgreement(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(405, { success: false, error: "Method not allowed" });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // The supabase-js builder is a thenable rather than a Promise, so it is
    // not structurally assignable to the minimal SystemEmailAuthClient
    // interface; the shapes are await-compatible.
    const auth = await authenticateRequest(
      adminClient as unknown as SystemEmailAuthClient,
      req,
    );
    if (!auth.ok) {
      return jsonResponse(auth.status, { success: false, error: auth.error });
    }
    const isTeamLeader = auth.profile?.role === "Team Leader" && !auth.profile.is_super_admin;
    if (!isOrgAdmin(auth.profile) && !isTeamLeader) {
      return jsonResponse(403, {
        success: false,
        error: "Only Admins and Team Leaders can resend invitations",
      });
    }

    let body: unknown = null;
    try {
      body = await req.json();
    } catch {
      body = null;
    }
    const invitationId =
      body && typeof body === "object"
        ? (body as Record<string, unknown>).invitation_id
        : undefined;
    if (typeof invitationId !== "string" || invitationId.trim() === "") {
      return jsonResponse(400, {
        success: false,
        error: "invitation_id is required",
      });
    }

    const input = body as Record<string, unknown>;
    // Ordinary invitations share the issue handler's audited delivery operation.
    // Forward only the caller bearer and an explicit operation. Older ID-only
    // clients must refresh before they can initiate a new handoff.
    if (input.request_id == null) {
      if (typeof input.operation_id !== "string" || !Number.isSafeInteger(input.revision) ||
          !Number.isSafeInteger(input.expected)) {
        return jsonResponse(409, { success: false, error: "Refresh the invitation screen" });
      }
      const forwarded = await fetch(new URL("/functions/v1/invite-user", supabaseUrl), {
        method: "POST", redirect: "error", headers: { "Content-Type": "application/json",
          "Authorization": req.headers.get("Authorization")!, "apikey": Deno.env.get("SUPABASE_ANON_KEY")! },
        body: JSON.stringify({ action: "resend", invitation_id: invitationId, operation_id: input.operation_id,
          revision: input.revision, details: { expected: input.expected } }),
      });
      const result = await forwarded.json();
      if (!forwarded.ok || result.email_sent !== true || result.delivery !== "accepted") {
        return jsonResponse(forwarded.ok ? 409 : forwarded.status, { success: false, error: "Check the current invitation status" });
      }
      return jsonResponse(200, { success: true, email_sent: true });
    }

    // Only the first-Admin receipt can authorize this path, including on a stale browser.
    if (!auth.profile?.is_super_admin) return jsonResponse(403, { success: false, error: "Delivery authorization unavailable" });
    const context = senderContext(req);
    const { data: claim, error: claimError } = await adminClient.rpc("claim_first_agency_mail", {
      p_invitation: invitationId, p_actor: auth.user.id, p_session: context.session, p_home: context.home, p_exp: context.expires,
      p_revision: input.revision ?? null, p_request: input.request_id,
      p_expected_attempt: input.expected_attempt ?? null, p_retry: input.retry === true,
    });
    if (claimError || claim?.mode !== "claimed" || typeof claim.lease !== "string" || !claim.lease) {
      return jsonResponse(claimError?.code === "42501" ? 403 : 409, { success: false, error: "Check the current invitation status" });
    }
    type Delivery = "accepted" | "declined" | "unknown";
    const finish = async (delivery: Delivery) => {
      const result = await adminClient.rpc("finish_first_agency_mail", {
        p_invitation: invitationId, p_lease: claim.lease, p_delivery: delivery,
      });
      if (result.error || result.data !== true) return jsonResponse(503, { success: false, error: "Check the current invitation status" });
      if (delivery === "accepted") return jsonResponse(200, { success: true, email_sent: true });
      return jsonResponse(502, { success: false, email_sent: false, error: delivery === "declined"
        ? "Invitation email was declined" : "Invitation email acceptance could not be confirmed" });
    };

    const { data: invitation, error: readError } = await adminClient.from("invitations")
      .select("email,first_name,role,organization_id,status,token,expires_at")
      .eq("id", invitationId).maybeSingle();
    if (readError || !invitation?.email || !invitation.token || invitation.role !== "Admin" ||
        invitation.status !== "Pending" || !(Date.parse(invitation.expires_at ?? "") > Date.now())) {
      return await finish("declined");
    }
    const { data: orgData } = await adminClient.from("organizations").select("name")
      .eq("id", invitation.organization_id).maybeSingle();
    const organizationName = orgData?.name ?? null;
    const key = Deno.env.get("RESEND_API_KEY");
    if (!key) return await finish("declined");
    const inviteUrl = `${resolveSiteUrl()}/accept-invite?token=${encodeURIComponent(invitation.token)}`;
    const rendered = renderTeamInvitationEmail({
      firstName: invitation.first_name ?? "", role: invitation.role!, organizationName, inviteUrl,
    });
    let outcome: Delivery = "unknown";
    try {
      const { data, error } = await new Resend(key).emails.send({
        from: SYSTEM_EMAIL_FROM, to: [invitation.email], subject: rendered.subject, html: rendered.html, text: rendered.text,
      });
      if (error === null && typeof data?.id === "string" && data.id.trim()) outcome = "accepted";
      // Provider transport errors and malformed acknowledgments may follow an actual send.
      if (data === null && error && ["validation_error", "missing_required_field", "invalid_api_key", "restricted_api_key",
        "rate_limit_exceeded", "invalid_from_address", "missing_api_key"].includes("name" in error && typeof error.name === "string" ? error.name : "")) outcome = "declined";
    } catch {
      outcome = "unknown";
    }
    return await finish(outcome);
  } catch {
    return jsonResponse(503, { success: false, error: "Invitation email status unavailable" });
  }
}));
