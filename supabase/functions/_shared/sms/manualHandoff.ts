import { A2pError, type Db } from "../a2p/types.ts";
import { registeredSender } from "../a2p/sending.ts";
import type { Dispatch, Receipt } from "./dispatch.ts";
import { affinityGuard, isGuarded } from "./affinity.ts";
import { checked, policy } from "./consent.ts";
import { requireIntakeAdmission } from "./intakeGate.ts";
import { phone, SmsError, UUID } from "./wire.ts";

type Fields = Record<string, unknown>;
type Stage = "resolve" | "prepare" | "begin" | "cancel" | "finish";
const review = () =>
  new SmsError("SEND_REVIEW", "This send may already have an attempt. Check its status. Do not resend.");
const uncertain = () => new SmsError("SEND_UNCERTAIN", "This text could not be confirmed. Do not resend.", 503);
const denied = () => new SmsError("SEND_SCOPE", "Review your account, contact and texting permissions.", 403);
const acceptedReview = () =>
  new SmsError(
    "SEND_ACCEPTED_REVIEW",
    "The provider accepted this message. Its history needs review. Do not resend.",
    503,
  );
const validSid = (s: unknown): s is string => typeof s === "string" && /^SM[0-9a-f]{32}$/i.test(s);
const validStatus = (s: unknown): s is string => typeof s === "string" && s.length <= 40 && !!s.trim();
function proof(row: Fields) {
  if (typeof row.proof !== "string" || !UUID.test(row.proof)) throw uncertain();
  return row.proof;
}

// Scalar jsonb only. A transport error, array or malformed result never confers a grant.
async function call(db: Db, stage: Stage, p: Fields): Promise<Fields> {
  try {
    const { data, error } = await db.rpc("manual_sms_" + stage, { p });
    if (!error && data && typeof data === "object" && !Array.isArray(data) && typeof data.result === "string") {
      return data;
    }
  } catch { /* The commit outcome is unknown. */ }
  throw uncertain();
}

export async function refuseManual(
  db: Db,
  org: string,
  actor: string,
  request: unknown,
  cause: unknown,
): Promise<never> {
  if (typeof request === "string" && UUID.test(request)) {
    const row = await call(db, "resolve", { org, actor, request: request.toLowerCase() });
    if (row.result !== "new") throw review();
  }
  throw cause;
}

function intent(i: Dispatch) {
  const prefix = "manual:" + i.actor + ":";
  const request = i.key.slice(prefix.length).toLowerCase();
  if (
    !i.manual || !i.actor || !UUID.test(i.actor) || !UUID.test(i.org) || !i.contactId || !UUID.test(i.contactId) ||
    !["lead", "client", "recruit"].includes(i.contactType ?? "") || !i.key.startsWith(prefix) ||
    !UUID.test(request) ||
    !i.verifyRecipient || i.confirmation || i.authorizeHandoff || i.automationStep || !i.claims ||
    i.claims.sub !== i.actor || i.claims.role !== "authenticated"
  ) throw denied();
  const first = i.firstContact;
  if (
    !i.body.trim() || i.body.length > 1600 || (first && (first.senderId !== i.expectedSenderId ||
      i.overrideSenderId || !Number.isSafeInteger(first.generation) || first.generation < 0))
  ) {
    throw new SmsError("SMS_INPUT", "Review the message and sender.", 400);
  }
  return {
    org: i.org,
    actor: i.actor,
    request,
    contact: i.contactId,
    type: i.contactType,
    claims: i.claims,
    explicit_identity: i.explicitIdentity,
    to: i.to,
    body: i.body,
    preferred: i.preferred ?? null,
    expected: i.expectedSenderId ?? null,
    override: i.overrideSenderId ?? null,
    first: !!first,
    generation: first?.generation ?? null,
  };
}

async function verify(db: Db, i: Dispatch) {
  if (
    i.contactType === "lead" && checked(
      await db.from("clients").select("id").eq("organization_id", i.org)
        .eq("lead_id", i.contactId).limit(1).maybeSingle(),
    )
  ) {
    throw new SmsError("CONTACT_CONVERTED", "Open the converted client and review the message.");
  }
  await i.verifyRecipient!();
}

function receipt(row: Fields, replayed: boolean, first: boolean, sid?: string): Receipt {
  if (
    row.result === "failed" && first && !row.provider_sid && typeof row.error_code === "string" &&
    /^first_contact_4xx:\d+$/.test(row.error_code)
  ) {
    throw new SmsError(
      "FIRST_CONTACT_REJECTED",
      row.error_code === "first_contact_4xx:21610"
        ? "This recipient has opted out of agency texts."
        : "The provider did not accept this message.",
      409,
    );
  }
  if (sid && row.provider_sid !== sid) throw uncertain();
  if (validSid(row.provider_sid) && validStatus(row.provider_status)) {
    if (row.result === "accepted" && typeof row.message_id === "string" && UUID.test(row.message_id)) {
      return {
        success: true,
        message_id: row.message_id,
        provider_message_id: row.provider_sid,
        status: row.provider_status,
        replayed,
      };
    }
    if (row.result === "accepted" || (row.result === "uncertain" && row.error_code === "receipt_persistence")) {
      throw acceptedReview();
    }
  }
  throw review();
}

// Resolve while the sender preference is still the browser's original selection.
// A changed default or enforcement switch cannot create a new send path.
export async function priorManual(db: Db, i: Dispatch): Promise<Receipt | null> {
  const row = await call(db, "resolve", intent(i));
  if (row.result === "new") return null;
  try {
    await verify(db, i);
  } catch {
    throw review();
  }
  return receipt(row, true, !!i.firstContact);
}

async function binding(db: Db, i: Dispatch) {
  const direct = !!i.direct;
  const mode = (await affinityGuard(db, i.org)).sms;
  const sticky = isGuarded(mode);
  const agency = await policy(db, i.org);
  if (direct ? sticky || agency?.enforced : !agency?.enforced || !agency.send_enabled) {
    throw new SmsError("SMS_PAUSED", "Agency texting is unavailable.");
  }
  const from = direct ? i.from : phone(i.from);
  if (!from || !/^\+[1-9]\d{6,14}$/.test(from)) throw denied();
  if (!direct) phone(i.to);
  const n = checked(
    await db.from("phone_numbers").select("id,assignment_type,twilio_sid")
      .eq("organization_id", i.org).eq("phone_number", from).maybeSingle(),
  );
  if (!n || typeof n.id !== "string" || !UUID.test(n.id)) {
    throw new SmsError("SENDER_NOT_SELECTED", "Review the selected sending number.");
  }
  const selected = { number_id: n.id as string, phone_sid: n.twilio_sid ?? null };
  if (!sticky && !direct) {
    if (n.assignment_type !== "agency" || !agency?.selected_phone_ids.includes(n.id)) {
      throw new SmsError("SENDER_NOT_SELECTED", "Review the selected sending number.");
    }
  }
  const registered = await registeredSender(db, i.org, from, i.actor, direct ? "legacy-direct" : undefined);
  if (registered) return { from, mode, sticky, ...selected, ...registered };
  if (!direct) throw new SmsError("A2P_NOT_READY", "Agency A2P registration is incomplete.");
  const settings = checked(
    await db.from("phone_settings").select("account_sid,auth_token").eq("organization_id", i.org).maybeSingle(),
  );
  if (!settings?.account_sid?.trim() || !settings.auth_token?.trim()) throw denied();
  return {
    from,
    mode,
    sticky,
    ...selected,
    accountSid: settings.account_sid.trim() as string,
    authToken: settings.auth_token.trim() as string,
    messagingServiceSid: null,
  };
}

export async function manualHandoff(db: Db, i: Dispatch, transport: typeof fetch): Promise<Receipt> {
  // Keep the existing voice-only refusal before any attempt to claim a text.
  if (/^(?:\+?1)?(?:800|833|844|855|866|877|888)\d{7}$/.test((i.from ?? "").replace(/[\s().-]/g, ""))) {
    throw new A2pError("TOLL_FREE_SMS_DISABLED", "Texting is unavailable for toll-free numbers.", 409);
  }
  const prior = await priorManual(db, i);
  if (prior) return prior;
  const action = intent(i);
  const sender = await binding(db, i);
  const { accountSid, authToken, messagingServiceSid, from, sticky, mode } = sender;
  const intakeSender = { line: from, account: accountSid, service: messagingServiceSid };
  const p = {
    ...action,
    from,
    sticky,
    mode,
    number_id: sender.number_id,
    phone_sid: sender.phone_sid,
    account: accountSid,
    service: messagingServiceSid,
    route: i.direct ? "direct" : "managed",
  };
  let owner: string | undefined;
  if (!i.direct) {
    const row = await call(db, "prepare", p);
    if (row.result === "denied") throw denied();
    if (row.result !== "prepared") throw review();
    owner = proof(row);
  }
  try {
    await verify(db, i);
    await requireIntakeAdmission(p.org, p.to, intakeSender);
    const grant = await call(db, "begin", { ...p, proof: owner });
    if (grant.result === "denied") throw denied();
    if (grant.result !== "granted") throw review();
    if (i.direct) owner = proof(grant);
  } catch (error) {
    if (owner && !i.direct) {
      const cancel = await call(db, "cancel", { ...p, proof: owner });
      if (cancel.result !== "cancelled") throw uncertain();
    }
    throw error;
  }

  // The only submission site. Never follow a redirect or resubmit on timeout.
  let state = "uncertain", sid: string | null = null, status: string | null = null;
  let error: string | null = "intake_hold";
  try {
    // A STOP may arrive while begin waits. After a committed grant there
    // is no cancellable reservation. Retain it for review if admission fails.
    await requireIntakeAdmission(p.org, p.to, intakeSender);
    error = "transport_unknown";
    const response = await transport(
      "https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(accountSid) + "/Messages.json",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: "Basic " + btoa(accountSid + ":" + authToken),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          To: p.to,
          From: from,
          Body: p.body,
          ...(messagingServiceSid ? { MessagingServiceSid: messagingServiceSid } : {}),
        }),
      },
    );
    const data = await response.json();
    sid = validSid(data?.sid) ? data.sid : null;
    status = validStatus(data?.status) ? data.status : null;
    const code = data?.code === "21610"
      ? "21610"
      : Number.isSafeInteger(data?.code) && data.code > 0
      ? String(data.code)
      : null;
    if (response.ok && sid && status && !code) {
      state = "accepted";
      error = null;
    } else if (response.status >= 400 && response.status < 500 && data?.sid == null && code) {
      state = "failed";
      error = code;
    } else error = code ?? "invalid_provider_receipt";
  } catch { /* An interrupted transport cannot prove non-delivery. */ }
  let recorded = false;
  try {
    recorded = (await call(db, "finish", { ...p, proof: owner, state, sid, status, error })).result === "recorded";
  } catch { /* Reconcile without another submission. */ }
  let row: Fields;
  try {
    await verify(db, i);
    row = await call(db, "resolve", action);
  } catch {
    throw review();
  }
  if (row.result === "review") throw review();
  if (state === "uncertain") throw uncertain();
  if (state === "failed") {
    if (!recorded || row.result !== "failed" || row.provider_sid != null) throw uncertain();
    if (i.firstContact) return receipt(row, false, true);
    throw new SmsError(
      error === "21610" ? "SMS_SUPPRESSED" : "PROVIDER_REJECTED",
      error === "21610"
        ? "This recipient has opted out of agency texts."
        : "The provider did not accept this message.",
      409,
    );
  }
  if (!recorded && row.result === "attempting") throw acceptedReview();
  return receipt(row, false, !!i.firstContact, sid!);
}
