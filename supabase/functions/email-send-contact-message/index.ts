import { manualGmailMessage } from "./message.ts";
import { withCommunicationsAgreement } from "../_shared/communicationsAgreement.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { decodeToken, encodeToken, refreshGoogleAccessToken } from "../_shared/google-token.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(withCommunicationsAgreement(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const headers = { ...corsHeaders, "Content-Type": "application/json" };

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ success: false, error: "Missing authorization" }), { status: 401, headers });
    }

    const jwt = authHeader.replace("Bearer ", "");
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const {
      data: { user },
      error: authError,
    } = await admin.auth.getUser(jwt);

    if (authError || !user) {
      return new Response(JSON.stringify({ success: false, error: "Invalid token" }), { status: 401, headers });
    }

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("organization_id, first_name, last_name")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile?.organization_id) {
      return new Response(JSON.stringify({ success: false, error: "Profile organization not found" }), { status: 400, headers });
    }

    const payload = await req.json();
    const contactId = String(payload?.contact_id || "").trim();
    const toEmail = String(payload?.to_email || "").trim();
    const subject = String(payload?.subject || "").trim();
    const bodyText = String(payload?.body_text || "").trim();

    if (!contactId || !toEmail || !subject || !bodyText) {
      return new Response(JSON.stringify({ success: false, error: "contact_id, to_email, subject, and body_text are required" }), {
        status: 400,
        headers,
      });
    }

    // Only one envelope recipient is authorized. Headers must stay on a single line.
    if (!/^[^\s@<>,;:]+@[^\s@<>,;:]+$/.test(toEmail) || /[\r\n]/.test(subject) || payload?.view_as === true) {
      return new Response(JSON.stringify({ success: false, error: "Select a single contact email and valid subject." }), { status: 400, headers });
    }
    const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } }, auth: { persistSession: false },
    });
    let contactType = typeof payload?.contact_type === "string" ? payload.contact_type.trim() : "";
    if (!contactType) {
      // Older callers omit the contact type. Resolve their contact under the actual user's RLS.
      for (const [type, table] of [["lead", "leads"], ["client", "clients"], ["recruit", "recruits"]]) {
        const { data, error } = await caller.from(table).select("id").eq("id", contactId)
          .eq("organization_id", profile.organization_id).maybeSingle();
        if (error) throw new Error("Could not verify contact access.");
        if (data) { contactType = type; break; }
      }
    }
    if (!["lead", "client", "recruit"].includes(contactType)) {
      return new Response(JSON.stringify({ success: false, error: "Contact unavailable." }), { status: 403, headers });
    }

    const requestedConnectionId = typeof payload?.connection_id === "string" ? payload.connection_id.trim() : "";
    const requestedFromEmail = typeof payload?.from_email === "string" ? payload.from_email.trim().toLowerCase() : "";

    let connectionQuery = admin
      .from("user_email_connections")
      .select("id, provider, provider_account_email, status, access_token_encrypted, refresh_token_encrypted, access_token_expires_at")
      .eq("user_id", user.id)
      .eq("organization_id", profile.organization_id)
      .eq("status", "connected");

    if (requestedConnectionId) {
      connectionQuery = connectionQuery.eq("id", requestedConnectionId);
    } else {
      connectionQuery = connectionQuery.order("updated_at", { ascending: false }).limit(1);
    }

    const { data: connection } = await connectionQuery.maybeSingle();

    if (!connection) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Inbox not connected. Open Settings > Email Setup and connect Google or Microsoft first.",
        }),
        { status: 400, headers }
      );
    }

    const fromEmail = requestedFromEmail || String(connection.provider_account_email || "").toLowerCase();
    if (!fromEmail) {
      return new Response(JSON.stringify({ success: false, error: "No from address available for this connection." }), { status: 400, headers });
    }

    if (fromEmail !== String(connection.provider_account_email || "").toLowerCase()) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Selected from address is not available on the connected inbox.",
        }),
        { status: 400, headers }
      );
    }

    const externalMessageId = crypto.randomUUID();
    const now = new Date().toISOString();
    let deliveryStatus: "queued" | "sent" | "failed" = "queued";
    let providerError: string | null = null;
    let providerThreadId: string | null = null;
    let internetMessageId: string | null = null;

    if (connection.provider === "google") {
      try {
        let accessToken = decodeToken((connection as any).access_token_encrypted) ?? "";
        const refreshToken = decodeToken((connection as any).refresh_token_encrypted) ?? "";
        const expiresAt = (connection as any).access_token_expires_at as string | null;
        const isExpired = !expiresAt || new Date(expiresAt).getTime() < Date.now() + 60_000;

        if ((!accessToken || isExpired) && refreshToken) {
          const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
          const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
          if (!clientId || !clientSecret) throw new Error("Missing Google OAuth env vars");
          const refreshed = await refreshGoogleAccessToken({ refreshToken, clientId, clientSecret });
          accessToken = refreshed.accessToken;
          await admin.from("user_email_connections").update({
            access_token_encrypted: encodeToken(refreshed.accessToken),
            access_token_expires_at: refreshed.expiresAt,
            status: "connected",
            last_error: null,
          }).eq("id", connection.id);
        }

        if (!accessToken) throw new Error("No Google access token available");

        const permission = await caller.rpc("authorize_contact_email_send", {
          p_org: profile.organization_id, p_contact: contactId, p_type: contactType, p_destination: toEmail,
        });
        if (permission.error || permission.data !== true) {
          return new Response(JSON.stringify({ success: false, error: "Email is unavailable for this contact. Refresh their contact preferences." }), {
            status: permission.error ? 503 : 403, headers,
          });
        }

        const preference = await admin.rpc("prepare_manual_email_unsubscribe", {
          p_org: profile.organization_id, p_actor: user.id, p_contact: contactId,
          p_type: contactType, p_destination: toEmail,
        });
        if (preference.error || !preference.data) {
          return new Response(JSON.stringify({ success: false, error: "Email is unavailable for this contact. Refresh their contact preferences." }), {
            status: preference.error ? 503 : 403, headers,
          });
        }
        const raw = manualGmailMessage({
          id: externalMessageId, from: fromEmail, to: toEmail, subject, body: bodyText,
        }, Deno.env.get("SUPABASE_URL")!, preference.data);
        const sendRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ raw }),
        });
        const sendJson = await sendRes.json();
        if (!sendRes.ok) {
          const providerMessage = sendJson?.error?.message || "Gmail send failed";
          const providerCode = Number(sendJson?.error?.code || sendRes.status || 0);
          if (providerCode === 401 || providerCode === 403) {
            await admin.from("user_email_connections").update({
              status: "needs_reconnect",
              last_error: providerMessage,
            }).eq("id", connection.id);
          } else {
            await admin.from("user_email_connections").update({ last_error: providerMessage }).eq("id", connection.id);
          }
          throw new Error(providerMessage);
        }
        deliveryStatus = "sent";
        providerThreadId = sendJson?.threadId || null;
        internetMessageId = sendJson?.id || null;
        await admin.from("user_email_connections").update({
          status: "connected",
          last_error: null,
          last_sync_at: now,
        }).eq("id", connection.id);
      } catch (error) {
        deliveryStatus = "failed";
        providerError = error instanceof Error ? error.message : "Google send failed";
      }
    } else {
      deliveryStatus = "failed";
      providerError = "Microsoft send is not implemented yet in this environment.";
    }

    const { error: insertError } = await admin.from("contact_emails").insert({
      organization_id: profile.organization_id,
      contact_id: contactId,
      owner_user_id: user.id,
      connection_id: connection.id,
      provider: connection.provider,
      direction: "outbound",
      external_message_id: externalMessageId,
      thread_id: providerThreadId,
      internet_message_id: internetMessageId,
      from_email: fromEmail,
      to_emails: [toEmail],
      subject,
      body_text: bodyText,
      sent_at: now,
      delivery_status: deliveryStatus,
      provider_error: providerError,
    });

    if (insertError) {
      return new Response(JSON.stringify({ success: false, error: insertError.message }), { status: 500, headers });
    }

    try {
      const userName = profile
        ? `${profile.first_name || ""} ${profile.last_name || ""}`.trim()
        : "";

      const action = deliveryStatus === "sent" ? "email sent" : "email send failed";
      
      await admin.from("activity_logs").insert({
        action,
        category: "contacts",
        organization_id: profile.organization_id,
        user_id: user.id,
        user_name: userName || null,
        metadata: {
          provider: connection.provider,
          connection_id: connection.id,
          contact_id: contactId,
          organization_id: profile.organization_id,
          user_id: user.id,
          delivery_status: deliveryStatus,
          ...(providerError ? { error: providerError } : {}),
        },
      });
    } catch (logErr) {
      console.error("[ActivityLogger Send Error]", logErr);
    }

    return new Response(
      JSON.stringify({
        success: deliveryStatus === "sent",
        message_id: externalMessageId,
        note: deliveryStatus === "sent" ? "Email sent via provider and recorded in history." : "Email was recorded but provider send failed.",
      }),
      { status: deliveryStatus === "sent" ? 200 : 502, headers }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ success: false, error: message }), { status: 500, headers });
  }
}));
