import type { Db } from "../a2p/types.ts";
import { decodeToken, encodeToken, refreshGoogleAccessToken } from "../google-token.ts";

export interface EmailRoute {
  id: string;
  transport: "google" | "resend";
  connection_id: string;
  owner_id: string;
  from_email: string;
  reply_to: string;
}

interface Credentials {
  fetch: typeof fetch;
  env(name: string): string | undefined;
}

const addr = /^[^\s@,;:<>"()\\\[\]\x00-\x1f\x7f]+@[^\s@,;:<>"()\\\[\]\x00-\x1f\x7f]+$/;
export function validMailbox(value: string): boolean {
  return typeof value === "string" && /^[\x21-\x7e]+$/.test(value) && addr.test(value);
}

function permittedScopes(scope: string | null): boolean {
  const granted = new Set((scope || "").split(/\s+/));
  const prefix = "https://www.googleapis.com/auth/gmail.";
  return granted.has("https://mail.google.com/") || granted.has(prefix + "modify") ||
    (granted.has(prefix + "send") && granted.has(prefix + "readonly"));
}

/** Resolve credentials before the irreversible handoff. A concurrent reconnect wins. */
export async function googleAccess(
  db: Db, org: string, route: EmailRoute, deps: Credentials,
): Promise<string> {
  const scoped = (query: Db) => query.eq("organization_id", org).eq("user_id", route.owner_id)
    .eq("id", route.connection_id).eq("provider", "google").eq("status", "connected");
  const { data: row, error } = await scoped(db.from("user_email_connections").select(
    "provider_account_email,scope,updated_at,access_token_encrypted,refresh_token_encrypted,access_token_expires_at",
  )).maybeSingle();
  if (error || !row || String(row.provider_account_email).toLowerCase() !== route.from_email.toLowerCase() ||
    route.id !== route.connection_id || route.reply_to.toLowerCase() !== route.from_email.toLowerCase() ||
    !permittedScopes(row.scope)) {
    throw Error("Reconnect the selected Google inbox with permission to send and read replies.");
  }
  const access = decodeToken(row.access_token_encrypted);
  if (access && Date.parse(row.access_token_expires_at) > Date.now() + 60_000) return access;
  const refreshToken = decodeToken(row.refresh_token_encrypted);
  const clientId = deps.env("GOOGLE_CLIENT_ID");
  const clientSecret = deps.env("GOOGLE_CLIENT_SECRET");
  if (!refreshToken || !clientId || !clientSecret) throw Error("Google inbox authorization is unavailable.");
  try {
    const refreshed = await refreshGoogleAccessToken({
      refreshToken, clientId, clientSecret, signal: AbortSignal.timeout(8_000),
    }, deps.fetch);
    const saved = await scoped(db.from("user_email_connections").update({
      access_token_encrypted: encodeToken(refreshed.accessToken), access_token_expires_at: refreshed.expiresAt,
    })).eq("updated_at", row.updated_at).eq("provider_account_email", row.provider_account_email)
      .select("id").maybeSingle();
    if (saved.error || saved.data?.id !== route.connection_id) throw Error();
    return refreshed.accessToken;
  } catch {
    throw Error("Google inbox authorization could not be refreshed. Check the connected inbox.");
  }
}

function base64(text: string): string {
  let bytes = "";
  for (const value of new TextEncoder().encode(text)) bytes += String.fromCharCode(value);
  return btoa(bytes);
}

// Fold encoded words independently so UTF-8 characters never straddle MIME words.
function encodedSubject(subject: string): string {
  const encoder = new TextEncoder();
  const words: string[] = [];
  let chunk = "";
  let length = 0;
  for (const char of subject) {
    const size = encoder.encode(char).length;
    if (length + size > 42) {
      words.push(`=?UTF-8?B?${base64(chunk)}?=`);
      chunk = ""; length = 0;
    }
    chunk += char; length += size;
  }
  if (chunk) words.push(`=?UTF-8?B?${base64(chunk)}?=`);
  return words.join("\r\n ");
}

export function gmailMessage(
  id: string, route: Pick<EmailRoute, "from_email" | "reply_to">, to: string, subject: string, body: string, unsubscribe: string,
): string {
  const text = body.replace(/\r\n|\r|\n/g, "\r\n") + "\r\n\r\nUnsubscribe: " + unsubscribe;
  const mime = [
    `From: ${route.from_email}`, `To: ${to}`, `Reply-To: ${route.reply_to}`,
    `Subject: ${encodedSubject(subject)}`, `Message-ID: <${id}@${route.from_email.split("@")[1]}>`,
    `Date: ${new Date().toUTCString()}`, "MIME-Version: 1.0",
    `List-Unsubscribe: <${unsubscribe}>`, "List-Unsubscribe-Post: List-Unsubscribe=One-Click",
    "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "",
    (base64(text).match(/.{1,76}/g) ?? []).join("\r\n"), "",
  ].join("\r\n");
  return base64(mime).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
