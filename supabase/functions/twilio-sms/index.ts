import { withCommunicationsAgreement } from "../_shared/communicationsAgreement.ts";
import { affinityGuard, isGuarded } from "../_shared/sms/affinity.ts";
import { describeSender } from "../_shared/sms/readiness.ts";
import { dispatch } from "../_shared/sms/dispatch.ts";
import { checkIntakeConfiguration } from "../_shared/sms/intakeGate.ts";
import type { FirstContactSender } from "../_shared/sms/dispatch.ts";
import { policy } from "../_shared/sms/consent.ts";
import {
  endpoint,
  manualTarget,
  requireManualSession,
  requireUnconverted,
  verifyManualContact,
} from "./manualScope.ts";
import { manualSender } from "../_shared/sms/manual.ts";
import { SmsError, UUID } from "../_shared/sms/wire.ts";
import { priorManual, refuseManual } from "../_shared/sms/manualHandoff.ts";
import { A2pError } from "../_shared/a2p/types.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const FN = "[twilio-sms]";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Legacy direct and shadow submissions have no durable request key. Even
// rewrapping their UUIDv4 in a new envelope cannot establish non-delivery.
function manualRequest(request: Record<string, unknown>): Record<string, unknown> {
  const payload = request.manual_v2;
  const id = request.request_id;
  const priorId = typeof id === "string" && UUID.test(id) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(id) &&
    (id[14] !== "8" || !/[89ab]/i.test(id[19]));
  if (
    priorId || "body" in request || "first_use" in request ||
    !payload || typeof payload !== "object" || Array.isArray(payload) ||
    Object.keys(payload).length !== 1 || !("body" in payload || "first_use" in payload)
  ) {
    throw new SmsError("SEND_REVIEW", "Review the original request. Do not resend.", 409);
  }
  // Only unwrap the text variant. Actor, scope and sender stay top-level.
  return "body" in payload ? { ...request, body: payload.body } : { ...request, first_use: payload.first_use };
}

function firstContactText(request: Record<string, unknown>): (FirstContactSender & { body: string }) | undefined {
  if (!("first_use" in request)) return;
  const value = request.first_use;
  if (
    value && typeof value === "object" && !Array.isArray(value) &&
    !("body" in request) && !("override_sender_id" in request) &&
    "sender_id" in value && typeof value.sender_id === "string" && UUID.test(value.sender_id) &&
    value.sender_id === request.expected_sender_id && typeof request.from === "string" && request.from.trim() &&
    "generation" in value && typeof value.generation === "number" && Number.isSafeInteger(value.generation) &&
    value.generation >= 0 && "body" in value && typeof value.body === "string" && value.body.trim()
  ) {
    return { senderId: value.sender_id, generation: value.generation, body: value.body };
  }
  throw new SmsError("SMS_INPUT", "Refresh the contact and review the selected sending number.", 400);
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(withCommunicationsAgreement(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ success: false, error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    if (!supabaseUrl || !serviceKey || !anonKey) {
      console.error(`${FN} Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or SUPABASE_ANON_KEY`);
      return jsonResponse({ success: false, error: "Server configuration error" }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ success: false, error: "Unauthorized" }, 401);
    }

    const jwt = authHeader.replace("Bearer ", "");
    const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
    const supabaseAuth = createClient(supabaseUrl, anonKey, { auth });
    const {
      data: { user },
      error: userError,
    } = await supabaseAuth.auth.getUser(jwt);

    if (userError || !user) {
      console.error(`${FN} Auth error`);
      return jsonResponse({ success: false, error: "Unauthorized" }, 401);
    }

    const supabase = createClient(supabaseUrl, serviceKey, { auth });
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("organization_id,status")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile?.organization_id) {
      console.error(`${FN} Profile / organization lookup failed`);
      return jsonResponse({ success: false, error: "Organization not found for user" }, 400);
    }

    const organizationId = profile.organization_id as string;

    let bodyJson: Record<string, unknown>;
    try {
      bodyJson = await req.json();
      if (!bodyJson || typeof bodyJson !== "object" || Array.isArray(bodyJson)) throw new TypeError();
    } catch {
      return jsonResponse({ success: false, error: "Invalid JSON body" }, 400);
    }

    const toRaw = typeof bodyJson.to === "string" ? bodyJson.to.trim() : "";
    const fromRaw = typeof bodyJson.from === "string" ? bodyJson.from.trim() : "";
    const caller = createClient(supabaseUrl, anonKey, { auth, global: { headers: { Authorization: authHeader } } });
    const preview = bodyJson.action === "preview";
    if (!preview) bodyJson = manualRequest(bodyJson);
    const refuse = (error: unknown): Promise<never> =>
      preview ? Promise.reject(error) : refuseManual(supabase, organizationId, user.id, bodyJson.request_id, error);
    const { target, to, claims } = await (async () => {
      const claims = requireManualSession(jwt, user.id, organizationId, profile.status);
      const target = manualTarget(bodyJson, user.id, organizationId);
      const to = endpoint(toRaw);
      await verifyManualContact(caller, organizationId, target, toRaw || undefined);
      await requireUnconverted(supabase, organizationId, target);
      return { target, to, claims };
    })().catch(refuse);
    const verifyRecipient = () => verifyManualContact(caller, organizationId, target, to || undefined);
    if (preview) {
      const result = await describeSender(supabase, {
        org: organizationId,
        actor: user.id,
        contactId: target.id,
        contactType: target.type,
      });
      await requireUnconverted(supabase, organizationId, target);
      await verifyRecipient();
      return jsonResponse(result, 200);
    }
    const request = bodyJson.request_id;
    if (typeof request !== "string" || !UUID.test(request) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(request)) {
      throw new SmsError("SMS_INPUT", "A request ID is required.", 400);
    }
    const first = await Promise.resolve().then(() => firstContactText(bodyJson)).catch(refuse);
    const body = first?.body ?? (typeof bodyJson.body === "string" ? bodyJson.body : "");
    const preferred = fromRaw ? endpoint(fromRaw) : null;
    if (
      !to || !body.trim() || body.length > 1600 || preferred === "" ||
      ("from" in bodyJson && !fromRaw) || ("action" in bodyJson && bodyJson.action !== "send") ||
      [bodyJson.expected_sender_id, bodyJson.override_sender_id].some((v) =>
        v !== undefined && (typeof v !== "string" || !UUID.test(v))
      )
    ) {
      return await refuse(new SmsError("SMS_INPUT", "Review message, destination and sender.", 400));
    }
    const expectedSenderId = (bodyJson.expected_sender_id as string | undefined)?.toLowerCase();
    const overrideSenderId = (bodyJson.override_sender_id as string | undefined)?.toLowerCase();
    const input = {
      org: organizationId,
      key: "manual:" + user.id + ":" + request.toLowerCase(),
      to,
      body,
      from: preferred,
      actor: user.id,
      contactId: target.id,
      contactType: target.type,
      manual: true,
      claims,
      verifyRecipient,
      preferred,
      explicitIdentity: bodyJson.actor_id === user.id && bodyJson.organization_id === organizationId,
      firstContact: first && { senderId: first.senderId.toLowerCase(), generation: first.generation },
      expectedSenderId,
      overrideSenderId,
    };
    const prior = await priorManual(supabase, input);
    if (prior) return jsonResponse({ ...prior }, 200);
    // Previews and existing receipts remain readable. All new submissions,
    // including direct and shadow, share the final check in manualHandoff.
    checkIntakeConfiguration();
    const guard = await affinityGuard(supabase, organizationId);
    const current = await policy(supabase, organizationId);
    const direct = !current?.enforced && !first;
    if (!direct && !input.explicitIdentity) {
      throw new SmsError("SEND_SCOPE", "Reload your own account before sending.", 403);
    }
    let from = preferred;
    if (!direct && !first && current) {
      const described = isGuarded(guard.sms)
        ? await describeSender(supabase, {
          org: organizationId,
          actor: user.id,
          contactId: target.id,
          contactType: target.type,
          overrideId: overrideSenderId,
        })
        : null;
      from = described?.sms?.number ?? await manualSender(supabase, current, fromRaw);
      if (!isGuarded(guard.sms) && preferred && from !== preferred) {
        throw new SmsError("SENDER_NOT_SELECTED", "Review the selected sending number.");
      }
    }
    if (!from) throw new SmsError("SMS_INPUT", "A sender number is required.", 400);
    const result = await dispatch(supabase, { ...input, direct, from });
    if (!result) throw new SmsError("SEND_REVIEW", "Review the original request. Do not resend.");
    return jsonResponse({ ...result }, 200);
  } catch (err) {
    if (err instanceof SmsError || err instanceof A2pError) {
      return jsonResponse({ success: false, code: err.code, error: err.message }, err.status);
    }
    console.error(`${FN} Unhandled SMS error`);
    return jsonResponse(
      {
        success: false,
        error: "Internal server error",
      },
      500,
    );
  }
}));
