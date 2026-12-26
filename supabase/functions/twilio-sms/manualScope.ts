import type { Db } from "../_shared/a2p/types.ts";
import { checked } from "../_shared/sms/consent.ts";
import { contactScope } from "../_shared/sms/scope.ts";
import { SmsError, UUID } from "../_shared/sms/wire.ts";

type Target = { id: string; type: "lead" | "client" | "recruit" };

function deny(): never {
  throw new SmsError("CONTACT_SCOPE", "Select an accessible contact.", 403);
}

// Call only AFTER getUser(jwt) validates this exact bearer. Current Auth profile
// metadata cannot establish what tenant the presented PostgREST token carries.
export function requireManualSession(jwt: string, actor: string, org: string, status: unknown) {
  const parts = jwt.split(".");
  if (status === "Active" && UUID.test(org) && parts.length === 3 && parts[0] && parts[2]) {
    try {
      const raw = atob(parts[1].replaceAll("-", "+").replaceAll("_", "/"));
      const claims = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from(raw, c => c.charCodeAt(0)),
      ));
      if (claims?.role === "authenticated" && claims.sub === actor &&
        claims.app_metadata?.organization_id === org && Number.isSafeInteger(claims.exp) &&
        claims.exp > Date.now()/1000 && (claims.app_metadata.role == null || typeof claims.app_metadata.role === "string")) {
        return { sub:actor, role:"authenticated", exp:claims.exp, is_super_admin:claims.is_super_admin === true,
          app_metadata:{organization_id:org, role:claims.app_metadata.role ?? null} };
      }
    } catch {
      // Do not log the token, including parser errors containing its contents.
    }
  }
  throw new SmsError("SEND_SCOPE", "Reload your own account before sending.", 403);
}

export function manualTarget(body: Record<string, unknown>, actor: string, org: string): Target {
  if (("actor_id" in body && body.actor_id !== actor) ||
    ("organization_id" in body && body.organization_id !== org) ||
    ("view_as" in body && body.view_as !== false)) {
    throw new SmsError("SEND_SCOPE", "Use your own account before sending.", 403);
  }
  const { contact_id: id, contact_type: type, lead_id: lead } = body;
  if (id != null) {
    if (typeof id !== "string" || !UUID.test(id) ||
      (type !== "lead" && type !== "client" && type !== "recruit")) deny();
    return { id: id.toLowerCase(), type }; // Old clients also send lead_id for clients and recruits.
  }
  if (typeof lead === "string" && UUID.test(lead) && (type == null || type === "lead")) {
    return { id: lead.toLowerCase(), type: "lead" };
  }
  return deny();
}

// Keep international legacy numbers intact. Do not compare just a national suffix.
export function endpoint(value: unknown) {
  if (typeof value !== "string") return "";
  const digits = value.trim().replace(/[\s().-]/g, "");
  if (/^\+[1-9]\d{6,14}$/.test(digits)) return digits;
  if (!/^[1-9]\d{6,14}$/.test(digits)) return "";
  return digits.length === 10 ? "+1" + digits : "+" + digits;
}

export async function verifyManualContact(caller: Db, org: string, target: Target, to?: string) {
  const allowed = checked(await caller.rpc("manual_sms_contact_access", {
    p_org: org, p_id: target.id, p_type: target.type,
  }));
  if (allowed !== true) deny();
  const contact = await contactScope(caller, org, target.id, target.type);
  const phone = endpoint(contact.phone);
  if (!phone || (to !== undefined && phone !== endpoint(to))) {
    throw new SmsError("CONTACT_CHANGED", "Contact phone changed. Reload before sending.", 403);
  }
}

// Conversion can hide the new client from the old lead's owner. Only test
// existence within the verified agency, after the initial caller scope check.
export async function requireUnconverted(db: Db, org: string, target: Target) {
  if (target.type !== "lead") return;
  const client = checked(await db.from("clients").select("id").eq("organization_id", org)
    .eq("lead_id", target.id).limit(1).maybeSingle());
  if (client) throw new SmsError("CONTACT_CONVERTED", "Open the converted client and review the message before sending.");
}
