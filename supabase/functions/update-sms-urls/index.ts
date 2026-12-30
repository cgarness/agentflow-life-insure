import { withCommunicationsAgreement } from "../_shared/communicationsAgreement.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { loadSubaccountCreds, type SubaccountCreds } from "../_shared/twilioSubaccountCreds.ts";
import { loadOutboundTwilioCreds } from "../_shared/twilioOutboundCreds.ts";
import { canonicalNumberConfig } from "../_shared/twilioNumberConfig.ts";
import {
  loadActiveNumbers,
  reconcileSmsCallbacks,
  type SmsClient,
} from "../repair-twilio-number-ownership/reconcile.ts";

const FN = "[update-sms-urls]";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function smsClient({ accountSid, authToken }: SubaccountCreds): SmsClient {
  async function request(sid: string, form?: URLSearchParams) {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/IncomingPhoneNumbers/${encodeURIComponent(sid)}.json`;
    const response = await fetch(url, {
      method: form ? "POST" : "GET",
      headers: { Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}` },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      body: form,
    });
    if (!response.ok || form) {
      await response.body?.cancel();
      return { ok: response.ok, status: response.status, payload: null };
    }
    return { ok: true, status: response.status, payload: await response.json() };
  }
  return { accountSid, lookup: (sid) => request(sid), configure: request };
}

Deno.serve(withCommunicationsAgreement(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    if (!supabaseUrl || !serviceKey || !anonKey) {
      console.error(`${FN} Missing env vars`);
      return jsonResponse({ error: "Server configuration error" }, 500);
    }

    // ── Auth: Super Admin only ──
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const jwt = authHeader.replace("Bearer ", "");
    const supabaseAuth = createClient(supabaseUrl, anonKey);
    const {
      data: { user },
      error: userError,
    } = await supabaseAuth.auth.getUser(jwt);

    if (userError || !user) {
      console.error(`${FN} Auth error:`, userError?.message);
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabase = createClient(supabaseUrl, serviceKey);

    // Only the current server-side profile can establish this role.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("is_super_admin, organization_id")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error(`${FN} Profile lookup failed:`, profileError?.message);
      return jsonResponse({ error: "Profile not found" }, 400);
    }

    if (profile.is_super_admin !== true) {
      console.warn(`${FN} Non-super-admin attempt by ${user.id}`);
      return jsonResponse({ error: "Forbidden — Super Admin only" }, 403);
    }

    const config = canonicalNumberConfig(supabaseUrl, true);
    const rows = await loadActiveNumbers(async (offset, limit) =>
      await supabase.from("phone_numbers")
        .select("id, phone_number, twilio_sid, organization_id, status", { count: "exact" })
        .in("status", ["active", "Active"])
        .order("id").range(offset, offset + limit - 1)
    );

    const report = await reconcileSmsCallbacks({
      rows, config,
      clientFor: async (orgId) => {
        const credentials = await loadSubaccountCreds(supabase, orgId);
        const clients: SmsClient[] = [];
        if (credentials.ok) {
          // Protected purchases are master-owned. Only an active, verified
          // agency can use this lookup. A provider 404 permits the org lookup.
          if (config.protected) {
            const master = loadOutboundTwilioCreds();
            if (!master.ok) return [];
            if (master.creds.accountSid !== credentials.creds.accountSid) clients.push(smsClient(master.creds));
          }
          clients.push(smsClient(credentials.creds));
        } else if (credentials.code === "TELEPHONY_MISCONFIGURED") {
          // Old installations can have explicit settings and no subaccount.
          // Never fall back around a suspension, lookup failure or missing token.
          const { data, error } = await supabase.from("phone_settings")
            .select("account_sid, auth_token").eq("organization_id", orgId).maybeSingle();
          if (!error && data?.account_sid?.trim() && data?.auth_token?.trim()) {
            clients.push(smsClient({ accountSid: data.account_sid.trim(), authToken: data.auth_token.trim() }));
          }
        }
        return clients;
      },
    });
    console.log(`${FN} total=${report.total} updated=${report.updated} errors=${report.errors} skipped=${report.skipped}`);
    return jsonResponse(report, report.success ? 200 : 409);
  } catch {
    console.error(`${FN} Could not verify SMS routing`);
    return jsonResponse({ success: false, error: "Could not verify SMS routing" }, 503);
  }
}));
