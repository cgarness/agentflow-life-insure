import { inboundCredential, recordInboundStop } from "../_shared/sms/webhook.ts";
import { boundedBody, digest, SmsError } from "../_shared/sms/wire.ts";
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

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
// Twilio HMAC-SHA1 Signature Validation
// (Same pattern as twilio-voice-inbound / twilio-voice-webhook)
// ---------------------------------------------------------------------------

function supabasePublicOrigin(): string {
  return (Deno.env.get("SUPABASE_URL") ?? "").trim().replace(/\/+$/, "");
}

function edgeFunctionAbsoluteUrl(req: Request): string {
  const origin = supabasePublicOrigin();
  const search = new URL(req.url).search;
  return `${origin}/functions/v1/twilio-sms-webhook${search}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function validateTwilioSignature(
  req: Request,
  authToken: string,
  params: Record<string, string>,
): Promise<boolean> {
  const signature = req.headers.get("x-twilio-signature");
  if (!signature) return false;

  const fullUrl = edgeFunctionAbsoluteUrl(req);

  const sortedKeys = Object.keys(params).sort();
  let signingString = fullUrl;
  for (const k of sortedKeys) signingString += k + params[k];

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(authToken),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signingString),
  );
  const expected = bytesToBase64(new Uint8Array(sig));
  return timingSafeEqual(expected, signature);
}

async function parseFormBody(req: Request): Promise<Record<string, string>> {
  const raw = await boundedBody(req);
  const params: Record<string, string> = {};
  const search = new URLSearchParams(raw);
  for (const [k, v] of search.entries()) params[k] = v;
  return params;
}

// ---------------------------------------------------------------------------
// Receiving organization
// ---------------------------------------------------------------------------

function digitsOnly(raw: string): string {
  return (raw || "").replace(/\D/g, "");
}

function buildPhoneCandidates(raw: string): string[] {
  const out = new Set<string>();
  const trimmed = (raw || "").trim();
  if (!trimmed) return [];
  out.add(trimmed);
  const d = digitsOnly(trimmed);
  if (d.length === 10) {
    out.add(`+1${d}`);
    out.add(`1${d}`);
    out.add(d);
  } else if (d.length === 11 && d.startsWith("1")) {
    out.add(`+${d}`);
    out.add(d);
    out.add(d.slice(1));
    out.add(`+1${d.slice(1)}`);
  } else if (d.length > 0) {
    out.add(`+${d}`);
  }
  return [...out];
}

async function resolveOrgFromToNumber(
  supabase: SupabaseClient,
  toNumber: string,
): Promise<string | null> {
  for (const cand of buildPhoneCandidates(toNumber)) {
    const { data, error } = await supabase
      .from("phone_numbers")
      .select("organization_id")
      .eq("phone_number", cand)
      .maybeSingle();
    if (error) {
      throw new SmsError("WEBHOOK_LOOKUP", "Callback lookup unavailable.", 503);
    }
    if (data?.organization_id) return data.organization_id as string;
  }
  return null;
}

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
    const params = await parseFormBody(req);
    const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    phase = "destination";
    const organizationId = await resolveOrgFromToNumber(supabase, params.To ?? "");
    if (!organizationId) return new Response(EMPTY_TWIML, {status:200,headers:twimlHeaders});
    phase = "authentication";
    const scopedToken = await inboundCredential(supabase, organizationId, params);
    const authToken = scopedToken ?? Deno.env.get("TWILIO_AUTH_TOKEN");
    if (!authToken || !await validateTwilioSignature(req, authToken, params)) return new Response(EMPTY_TWIML, {status:403,headers:twimlHeaders});
    // The opt-out commits independently, even if a later step needs a retry.
    phase = "suppression";
    if (/^SM[0-9a-fA-F]{32}$/.test(params.MessageSid ?? "")) signedSid = params.MessageSid;
    await recordInboundStop(supabase, organizationId, params);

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
