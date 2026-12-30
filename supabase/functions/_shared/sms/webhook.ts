import type { Db } from "../a2p/types.ts";
import { account, registration } from "../a2p/store.ts";
import { credentials } from "../a2p/auth.ts";
import { loadOutboundTwilioCreds } from "../twilioOutboundCreds.ts";
import { checked, policy, suppress } from "./consent.ts";
import { SmsError } from "./wire.ts";
export function isStop(params: Record<string, string>) {
  return params.OptOutType?.toUpperCase() === "STOP" ||
    /^(STOP|STOPALL|UNSUBSCRIBE|CANCEL|END|QUIT|REVOKE|OPTOUT)$/i.test(
      (params.Body ?? "").trim(),
    );
}
/** Untrusted destination only selects a candidate credential. Signature + account/service bind it. */
export async function inboundCredential(
  db: Db,
  org: string,
  params: Record<string, string>,
  protectedRelay = false,
) {
  if (!(await policy(db, org))?.enforced) {
    // Only the authenticated relay with a verified phone SID can resolve an
    // already configured agency's ordinary replies before consent enrollment.
    if (!isStop(params) && !protectedRelay) return null;
    if (!/^SM[0-9a-f]{32}$/i.test(params.MessageSid ?? "") || !/^AC[0-9a-f]{32}$/i.test(params.AccountSid ?? "")) {
      throw new SmsError("WEBHOOK_SCOPE", "Invalid SMS callback.", 403);
    }
    // A configured agency can use its own account even before enrollment in the consent bridge.
    const configured = await account(db, org);
    if (configured?.account_sid === params.AccountSid) return (await credentials(db, configured)).authToken;
    const settings = checked(await db.from("phone_settings").select("account_sid,auth_token").eq("organization_id", org).maybeSingle());
    if (settings?.account_sid === params.AccountSid && settings.auth_token) return settings.auth_token;
    const platform = loadOutboundTwilioCreds();
    if (platform.ok && params.AccountSid === platform.creds.accountSid) return platform.creds.authToken;
    if (params.AccountSid === Deno.env.get("TWILIO_ACCOUNT_SID")) return null;
    if (configured || settings?.account_sid || platform.ok || Deno.env.get("TWILIO_ACCOUNT_SID")) {
      throw new SmsError("WEBHOOK_SCOPE", "Invalid SMS callback.", 403);
    }
    return null; // The legacy platform token authenticates the complete provider-signed request.
  }
  const a = await account(db, org), r = await registration(db, org);
  if (
    !a || !r?.messaging_service_sid || params.AccountSid !== a.account_sid ||
    r.account_sid !== a.account_sid ||
    params.MessagingServiceSid !== r.messaging_service_sid ||
    !/^SM[0-9a-f]{32}$/i.test(params.MessageSid ?? "")
  ) throw new SmsError("WEBHOOK_SCOPE", "Invalid SMS callback.", 403);
  return (await credentials(db, a)).authToken;
}
export async function recordInboundStop(
  db: Db,
  org: string,
  params: Record<string, string>,
) {
  if (isStop(params)) {
    await suppress(
      db,
      org,
      params.From,
      "stop",
      `inbound:${params.MessageSid}`,
    );
  }
  // HELP and START never change consent/suppression. Twilio handles its own opt-out reply.
}
