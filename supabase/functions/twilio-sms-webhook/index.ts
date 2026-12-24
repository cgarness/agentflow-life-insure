import { inboundCredential, recordInboundStop } from "../_shared/sms/webhook.ts";
import { boundedBody, SmsError, UUID } from "../_shared/sms/wire.ts";
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { inboundSmsEventKey } from "../_shared/notification-recipients.ts";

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
// Phone-number & contact resolution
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
      console.warn(`${FN} phone_numbers lookup error:`, error.code);
      throw new SmsError("WEBHOOK_LOOKUP", "Callback lookup unavailable.", 503);
    }
    if (data?.organization_id) return data.organization_id as string;
  }
  return null;
}

type SmsContact = {
  id: string;
  type: "lead" | "client" | "recruit";
  endpoint: string;
};

// Match private.phone_digits_e164ish. Only a bare national number implies +1.
function endpointDigits(raw: string): string {
  const digits = digitsOnly(raw);
  return digits.length === 10 && !raw.trim().startsWith("+") ? `1${digits}` : digits;
}

async function resolveContactByPhone(
  supabase: SupabaseClient,
  fromRaw: string,
  organizationId: string,
): Promise<SmsContact | null> {
  // The canonical resolver counts across all three contact types, including
  // formatted numbers. A unique last-ten candidate still needs a full match.
  const { data: match, error } = await supabase.rpc("resolve_inbound_contact", {
    p_org_id: organizationId,
    p_phone: fromRaw,
  });
  if (error) throw error;
  if (match?.resolution !== "unique" || match.match_count !== 1) return null;

  const { contact_id: id, contact_type: type } = match;
  if (typeof id !== "string" || !UUID.test(id)) return null;
  if (type !== "lead" && type !== "client" && type !== "recruit") return null;

  const { data: contact, error: lookupError } = await supabase
    .from(`${type}s`)
    .select("phone")
    .eq("organization_id", organizationId)
    .eq("id", id)
    .maybeSingle();
  if (lookupError) throw lookupError;
  const endpoint = endpointDigits(fromRaw);
  if (!contact?.phone || endpointDigits(contact.phone) !== endpoint) return null;
  return { id, type, endpoint };
}

async function insertInboundSmsNotifications(
  supabase: SupabaseClient,
  args: {
    organizationId: string;
    contact: SmsContact;
    messageSid: string | null;
    messageRowId: string;
  },
): Promise<void> {
  const { organizationId, contact, messageSid, messageRowId } = args;
  // A transfer or phone change can happen while the message is being saved.
  const { data: current, error: lookupError } = await supabase
    .from(`${contact.type}s`)
    .select(contact.type === "lead" ? "phone, user_id" : "phone, assigned_agent_id")
    .eq("organization_id", organizationId)
    .eq("id", contact.id)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (!current?.phone || endpointDigits(current.phone) !== contact.endpoint) return;

  // Only an explicit null on a verified contact means unassigned. A missing
  // or inactive owner, foreign profile or failed query never expands the audience.
  const ownerId = contact.type === "lead"
    ? ("user_id" in current ? current.user_id : undefined)
    : ("assigned_agent_id" in current ? current.assigned_agent_id : undefined);
  if (ownerId !== null && (typeof ownerId !== "string" || !UUID.test(ownerId))) return;
  const profiles = supabase
    .from("profiles")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("status", "Active");
  const { data: recipients, error: profileError } = await (ownerId === null
    ? profiles.eq("role", "Admin")
    : profiles.eq("id", ownerId));
  if (profileError) throw profileError;
  if (!recipients?.length) return;

  // UNIQUE (user_id, event_key) and ignoreDuplicates preserve retry and dismissal semantics.
  const eventKey = inboundSmsEventKey(messageSid, messageRowId);
  if (!eventKey) return;
  const rows = recipients.map(({ id }) => ({
    user_id: id,
    type: "inbound_sms",
    title: "New Text Message",
    body: "Open the conversation to read the message.",
    action_url: `/${contact.type}s/${contact.id}`,
    action_label: "View Contact",
    organization_id: organizationId,
    metadata: { contact_id: contact.id, contact_type: contact.type },
    read: false,
    event_key: eventKey,
  }));

  const { error } = await supabase
    .from("notifications")
    .upsert(rows, { onConflict: "user_id,event_key", ignoreDuplicates: true });
  if (error) {
    console.error(`${FN} notifications upsert failed:`, error.message);
  }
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

  try {
    const params = await parseFormBody(req);
    const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const organizationId = await resolveOrgFromToNumber(supabase, params.To ?? "");
    if (!organizationId) return new Response(EMPTY_TWIML, {status:200,headers:twimlHeaders});
    const scopedToken = await inboundCredential(supabase, organizationId, params);
    const authToken = scopedToken ?? Deno.env.get("TWILIO_AUTH_TOKEN");
    if (!authToken || !await validateTwilioSignature(req, authToken, params)) return new Response(EMPTY_TWIML, {status:403,headers:twimlHeaders});
    // Critical durable opt-out occurs before contact lookup/history and must be retryable on failure.
    await recordInboundStop(supabase, organizationId, params);

    // ── Extract fields ──
    const fromNumber = params["From"] ?? "";
    const toNumber = params["To"] ?? "";
    const body = params["Body"] ?? "";
    const messageSid = params["MessageSid"] ?? "";

    console.log(`${FN} inbound`, {
      messageSid,
      bodyLen: body.length,
    });

    if (!fromNumber || !toNumber) {
      console.warn(`${FN} Missing From or To`);
      return new Response(EMPTY_TWIML, { status: 200, headers: twimlHeaders });
    }

    // Signature and account resolution have already succeeded. Observe before inserting
    // history so the first ordinary inbound text is not mistaken for unreconciled history.
    const observed = await supabase.rpc("observe_contact_inbound_sms", {
      p_org: organizationId, p_from: fromNumber, p_to: toNumber,
      p_sid: messageSid, p_account: params.AccountSid, p_body: body,
    });
    if (observed.error) throw new Error("Inbound number observation requires retry");

    // Preserve the signed message unlinked if the current contact is uncertain.
    const contact = await resolveContactByPhone(supabase, fromNumber, organizationId)
      .catch(() => {
        console.warn(`${FN} Contact lookup failed, storing unlinked history`);
        return null;
      });

    // ── Insert message row ──
    const messageRow: Record<string, unknown> = {
      direction: "inbound",
      body: body || "(empty)",
      from_number: fromNumber,
      to_number: toNumber,
      status: "received",
      provider_message_id: messageSid || null,
      organization_id: organizationId,
      created_by: null, // System-inserted, not a user action
      sent_at: new Date().toISOString(),
    };

    if (contact) {
      messageRow.contact_id = contact.id;
      messageRow.contact_type = contact.type;
      if (contact.type === "lead") messageRow.lead_id = contact.id;
    }

    const { data: insertedMessage, error: insertError } = await supabase
      .from("messages")
      .insert(messageRow)
      .select("id")
      .maybeSingle();

    if (insertError || !insertedMessage?.id) {
      console.error(`${FN} messages insert failed:`, insertError?.code);
    } else {
      console.log(`${FN} message stored`, {
        org: organizationId,
        contact: contact?.id ?? "(unmatched)",
        contactType: contact?.type ?? "unknown",
      });
    }

    // Only a saved, unambiguously linked message can produce an alert or activity.
    if (!insertError && insertedMessage?.id && contact) {
      try {
        await insertInboundSmsNotifications(supabase, {
          organizationId,
          contact,
          messageSid: messageSid || null,
          messageRowId: insertedMessage.id,
        });
      } catch {
        console.error(`${FN} inbound_sms notification failed`);
      }

      const { error: actError } = await supabase
        .from("contact_activities")
        .insert({
          activity_type: "sms",
          description: "Received SMS",
          contact_id: contact.id,
          contact_type: contact.type,
          organization_id: organizationId,
        });
      if (actError) {
        console.warn(`${FN} contact_activities insert:`, actError.message);
      }
    }

    // ── Return empty TwiML — no auto-reply ──
    return new Response(EMPTY_TWIML, { status: 200, headers: twimlHeaders });
  } catch (err) {
    console.error(`${FN} Fatal:`, err);
    return new Response(EMPTY_TWIML, { status: err instanceof SmsError ? err.status : 503, headers: twimlHeaders });
  }
});
