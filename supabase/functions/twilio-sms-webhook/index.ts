import { recordInboundStop } from "../_shared/sms/webhook.ts";
import {
  acceptRelay, captureAndProcess, edgeFunctionAbsoluteUrl, parseFormBody, relayReceipt, resolveOrgFromToNumber,
  retentionEnabled, verifyDelivery,
} from "../_shared/sms/inboundRetention.ts";
import { boundedBody, digest, SmsError } from "../_shared/sms/wire.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const FN = "[twilio-sms-webhook]";

const twimlHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-twilio-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "text/xml",
};

const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response/>';

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: twimlHeaders });
  }
  if (req.method !== "POST") {
    return new Response(EMPTY_TWIML, { status: 405, headers: twimlHeaders });
  }

  let phase = "request";
  let signedSid = "";
  try {
    const forwarded = req.headers.has("x-agentflow-intake") || req.headers.has("x-sms-signature");
    const relay = forwarded ? await acceptRelay(req, await boundedBody(req, 36000)) : null;
    const raw = relay?.delivery.raw ?? await boundedBody(req);
    const params = parseFormBody(raw);
    const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    phase = "destination";
    const organizationId = await resolveOrgFromToNumber(supabase, params.To ?? "");
    if (!organizationId) {
      return new Response(EMPTY_TWIML, { status: retentionEnabled() ? 503 : 200, headers: twimlHeaders });
    }
    phase = "authentication";
    if (relay && relay.org !== organizationId) throw new SmsError("SCOPE", "Invalid agency.", 403);
    const delivery = relay?.delivery ?? {
      url: edgeFunctionAbsoluteUrl(req),
      signature: req.headers.get("x-twilio-signature") ?? "",
      contentType: req.headers.get("content-type") ?? "",
      deliveryId: req.headers.get("i-twilio-idempotency-token") ?? null,
      raw,
    };
    if (!await verifyDelivery(supabase, organizationId, delivery, params)) {
      return new Response(EMPTY_TWIML, { status: 403, headers: twimlHeaders });
    }
    if (/^SM[0-9a-fA-F]{32}$/.test(params.MessageSid ?? "")) signedSid = params.MessageSid;
    // STOP has a separate commit. Retain the signed delivery even on a transient
    // suppression failure, but never write history or acknowledge that failure.
    phase = "suppression";
    let suppressed = true;
    try {
      await recordInboundStop(supabase, organizationId, params);
    } catch {
      suppressed = false;
    }
    if (retentionEnabled()) {
      phase = "retention";
      const state = await captureAndProcess(supabase, organizationId, delivery, params, suppressed);
      if (state !== "stored" && state !== "replay") throw new Error("Receipt pending");
      if (relay) return await relayReceipt(relay, state, params);
      return new Response(EMPTY_TWIML, { status: 200, headers: twimlHeaders });
    }
    if (relay) throw new Error("Intake requires retention");
    // Before activation, preserve the existing receipt-aware writer only.
    if (!suppressed) throw new Error("Opt-out not confirmed");
    const signed = {
      p_org: organizationId,
      p_from: params.From ?? "",
      p_to: params.To ?? "",
      p_sid: params.MessageSid ?? "",
      p_account: params.AccountSid ?? null,
      p_body: params.Body ?? "",
    };
    if (!signed.p_from || !signed.p_to) {
      return new Response(EMPTY_TWIML, { status: 200, headers: twimlHeaders });
    }

    // Observe before history. Either boolean is valid, including on a replay.
    phase = "observation";
    const observed = await supabase.rpc("observe_receipted_inbound_sms", signed);
    if (observed.error || typeof observed.data !== "boolean" ||
        !signedSid || !/^AC[0-9a-fA-F]{32}$/.test(signed.p_account ?? "")) {
      throw new Error("Inbound observation unavailable");
    }

    // Only the database can confirm a committed history, activity and alert set.
    phase = "write";
    const { data, error } = await supabase.rpc("store_inbound_sms", signed);
    if (error || (data !== "stored" && data !== "replay")) {
      if (!error && data === "review") phase = "review";
      throw new Error("Unconfirmed inbound receipt");
    }
    return new Response(EMPTY_TWIML, { status: 200, headers: twimlHeaders });
  } catch (err) {
    // Correlate failures without logging payloads, raw identifiers or database errors.
    const ref = signedSid ? (await digest(signedSid).catch(() => "")).slice(0, 16) : "";
    console.error(`${FN} ${phase} failed`, ref || "no-reference");
    return new Response(EMPTY_TWIML, { status: err instanceof SmsError ? err.status : 503, headers: twimlHeaders });
  }
});
