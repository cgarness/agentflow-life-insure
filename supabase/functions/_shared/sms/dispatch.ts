import { affinityGuard, cancelPrepared, isGuarded } from "./affinity.ts";
import { authorizeSender } from "./readiness.ts";
import type { Db } from "../a2p/types.ts";
import { registeredSender } from "../a2p/sending.ts";
import { automationSmsIssue, checked, eligibility, policy, suppress } from "./consent.ts";
import { digest, phone, purpose, SmsError, UUID } from "./wire.ts";
export interface FirstContactSender {
  senderId: string;
  generation: number;
}
export interface Dispatch {
  /** Internal entry-point choice; never copied from a request body or workflow config. */
  manual?: boolean;
  /** Set only by the worker for steps authorized through the published agency SMS rules. */
  automationStep?: { runId: string; versionId: string; leaseToken: string; nodeId: string };
  /** Worker-only transaction authorizes the workflow, calls sms_start_dispatch and returns its signed callback URL. */
  authorizeHandoff?: (from: string) => Promise<string>;
  expectedSenderId?: string;
  overrideSenderId?: string;
  firstContact?: FirstContactSender;
  verifyRecipient?: () => Promise<void>;
  org: string;
  key: string;
  to: string;
  /** A versioned workflow can ask SQL to resolve the initial sender from its published step. */
  from: string | null;
  body: string;
  purpose?: unknown;
  actor?: string;
  contactId?: string;
  contactType?: string;
  confirmation?: { id: string; purposes: string[]; evidence: string[] };
}
export interface Receipt {
  success: true;
  message_id: string;
  provider_message_id: string;
  status: string;
  replayed: boolean;
}
function rejectRecordedFirstContact(row: Record<string, unknown>) {
  if (row.affinity_role !== "first_contact" || row.state !== "failed" || row.provider_sid !== null ||
      typeof row.error_code !== "string") return;
  const rejection = /^first_contact_4xx:(\d+)$/.exec(row.error_code);
  if (rejection) throw new SmsError("FIRST_CONTACT_REJECTED", rejection[1] === "21610"
    ? "This recipient has opted out of agency texts." : "The provider did not accept this message.", 409);
}
type AutomationBasis = "website" | "agency_attested" | "agency_written";
function isAutomationBasis(value: unknown): value is AutomationBasis {
  return value === "website" || value === "agency_attested" || value === "agency_written";
}

function reviewManual() {
  return new SmsError("SEND_REVIEW", "Check whether this send already has an attempt. Do not resend.");
}
function acceptedReview() {
  return new SmsError("SEND_ACCEPTED_REVIEW", "Provider accepted the message. Saving its history needs review. Do not resend.", 503);
}
function validSid(sid: unknown): sid is string {
  return typeof sid === "string" && /^SM[0-9a-f]{32}$/i.test(sid);
}
function validStatus(status: unknown): status is string {
  return typeof status === "string" && !!status.trim();
}
async function checkConversion(db: Db, input: Dispatch) {
  if (input.contactType !== "lead" || !input.contactId) return;
  const converted = checked(await db.from("clients").select("id")
    .eq("organization_id", input.org).eq("lead_id", input.contactId).limit(1).maybeSingle());
  if (converted) {
    throw new SmsError("CONTACT_CONVERTED", "Open the converted client and review the message before sending.");
  }
}

/** Returns null ONLY for agencies not enrolled in the independent SMS policy. */
export async function dispatch(
  db: Db,
  input: Dispatch,
  transport = fetch,
): Promise<Receipt | null> {
  const guard = await affinityGuard(db, input.org);
  const sticky = isGuarded(guard.sms);
  const p = await policy(db, input.org);
  const first = input.firstContact;
  if (!first && sticky && !p?.enforced) throw new SmsError("SMS_POLICY", "Agency texting needs review.", 503);
  if (!first && !p?.enforced) return null;
  const manual = input.manual === true;
  const step = input.automationStep;
  const historicalWorkflow = !!input.authorizeHandoff && !step;
  if (step && (manual || first || input.confirmation || input.actor || input.overrideSenderId ||
      input.key !== `automation:${step.runId}:${step.nodeId}` || !input.authorizeHandoff || !input.verifyRecipient)) {
    throw new SmsError("SEND_SCOPE", "The automation step could not be verified.", 403);
  }
  if (first && (!manual || input.overrideSenderId || input.authorizeHandoff || input.confirmation ||
      !UUID.test(first.senderId) || first.senderId !== input.expectedSenderId ||
      !Number.isSafeInteger(first.generation) || first.generation < 0)) {
    throw new SmsError("SMS_INPUT", "Review the selected sending number before sending.", 400);
  }
  if (
    manual && (
      !UUID.test(input.actor ?? "") || !UUID.test(input.contactId ?? "") ||
      !["lead", "client", "recruit"].includes(input.contactType ?? "") ||
      input.confirmation || input.authorizeHandoff || typeof input.verifyRecipient !== "function" ||
      !input.key.startsWith(`manual:${input.actor}:`) ||
      !UUID.test(input.key.slice(`manual:${input.actor}:`.length))
    )
  ) {
    throw new SmsError("SEND_SCOPE", "Reload the contact before sending.", 403);
  }
  const to = phone(input.to);
  let from = step && input.from === null ? null : phone(input.from);
  const requested = step && input.purpose === "campaign" ? "campaign" : manual ? "manual" : purpose(input.purpose);
  let category = requested;
  if (
    !input.key || input.key.length > 160 || !input.body.trim() ||
    input.body.length > 1600
  ) throw new SmsError("SMS_INPUT", "Message or request ID is invalid.", 400);
  const stepArgs = step && {
    p_org: input.org, p_run: step.runId, p_token: step.leaseToken, p_node: step.nodeId, p_recipient: to, p_purpose: requested,
  };
  const automationRoute = async () => {
    const { data, error } = await db.rpc("automation_sms_authorization", { ...stepArgs, p_from: from });
    if (error || !data) throw new SmsError("SMS_ROUTE", "The registered campaign’s permission rules could not be verified.");
    if (typeof data.issue === "string" && data.issue) throw new Error(data.issue);
    if (!step || data.organization_id !== input.org || data.run_id !== step.runId ||
        data.version_id !== step.versionId || data.node_id !== step.nodeId || data.contact_id !== input.contactId ||
        data.recipient !== to || !["informational", "marketing"].includes(data.purpose) ||
        (requested !== "campaign" && data.purpose !== requested)) {
      throw new SmsError("SMS_SCOPE", "The permission decision does not match this workflow step and recipient.");
    }
    if (data.basis === "website" && (!p?.uv_profile_id || !p.uv_project || data.uv_profile_id !== p.uv_profile_id || data.uv_project !== p.uv_project)) {
      throw new SmsError("CONSENT_MAPPING", "The registered campaign’s website permission source changed.");
    }
    if (!isAutomationBasis(data.basis) || !data.from_number ||
        (data.basis === "agency_written" && data.purpose !== "marketing")) {
      throw new SmsError("SMS_ROUTE", "The registered campaign’s permission rules do not authorize this purpose.");
    }
    return { basis: data.basis, purpose: data.purpose, from: phone(data.from_number), account: data.account_sid, service: data.service_sid };
  };
  const prepare = async (evidence: string[], basis?: AutomationBasis) => {
    // Hash the sender used for this reservation. A replay uses its recorded sender.
    const intent = [to, from, input.body, category, input.actor ?? null, input.contactId ?? null,
      input.contactType ?? null, input.confirmation?.id ?? null];
    const hash = await digest(JSON.stringify(first ? [...intent, "first_contact", first.senderId, first.generation] : intent));
    if (stepArgs) {
      const result = await db.rpc("automation_prepare_sms_dispatch", {
        ...stepArgs, p_purpose: category, p_from: from, p_body: input.body, p_hash: hash, p_evidence: evidence,
        p_basis: basis, p_bound: sticky,
      });
      const issue = automationSmsIssue(result.error?.message) ?? result.data?.issue;
      if (typeof issue === "string" && issue) throw new Error(issue);
      return checked(result);
    }
    const args = { p_org: input.org, p_key: input.key, p_phone: to, p_from: from, p_body: input.body, p_purpose: category,
      p_hash: hash, p_evidence: evidence, p_actor: input.actor ?? null, p_contact: input.contactId ?? null,
      p_type: input.contactType ?? null, p_confirmation: input.confirmation?.id ?? null };
    let row;
    if (first) {
      const result = await db.rpc("sms_prepare_first_contact_dispatch", { ...args, p_expected: first.senderId, p_generation: first.generation });
      if (result.error?.message === "affinity_first_contact_changed" || result.error?.message === "affinity_sender_unready") {
        throw new SmsError("SENDER_NOT_SELECTED", "This contact’s sending number changed. Refresh and review the From number.");
      }
      row = checked(result);
    } else {
      row = checked(sticky
        ? await db.rpc("sms_prepare_bound_dispatch", { ...args, p_expected: input.expectedSenderId ?? null, p_override: input.overrideSenderId ?? null })
        : await db.rpc("sms_prepare_dispatch", args));
    }
    // SQL matches the immutable intent. Never start, cancel or reveal a different reservation.
    if (manual && !row?.blocked && (row?.organization_id !== input.org || row.request_key !== input.key ||
        row.actor_id !== input.actor || row.contact_id !== input.contactId || row.contact_type !== input.contactType ||
        row.phone_e164 !== to || row.body !== input.body || row.purpose !== "manual")) throw reviewManual();
    return row;
  };
  const manualReplay = async (row: Record<string, string>): Promise<Receipt> => {
    // A refusal now cannot prove an earlier attempt did not send. Do not expose its receipt.
    try {
      await checkConversion(db, input);
      await input.verifyRecipient!();
    } catch {
      throw reviewManual();
    }
    if (first) rejectRecordedFirstContact(row);
    if (validSid(row.provider_sid) && validStatus(row.provider_status)) {
      if (row.state === "accepted" && typeof row.message_id === "string" && UUID.test(row.message_id)) {
        return { success: true, message_id: row.message_id, provider_message_id: row.provider_sid, status: row.provider_status, replayed: true };
      }
      if (row.state === "accepted" || (row.state === "uncertain" && row.error_code === "receipt_persistence")) {
        throw acceptedReview();
      }
    }
    throw reviewManual();
  };
  let priorManual = false;
  if (manual || sticky || first || input.authorizeHandoff) {
    // Inspect only an already-existing intent here. Never reserve a new automated
    // send before its consent checks, and never hide a receipt behind new readiness.
    const prior = checked(await db.from("sms_dispatches").select(step ? "request_key,automation_sms_basis,from_number,state,purpose" : "request_key,from_number,state")
      .eq("organization_id", input.org).eq("request_key", input.key).maybeSingle());
    // The original request may still own this reservation or have lost a cancellation response.
    priorManual = manual && !!prior;
    if (manual && (prior?.state === "prepared" || prior?.state === "attempting")) throw reviewManual();
    if (prior && (!manual || sticky || first) && !(input.authorizeHandoff && prior.state === "prepared")) {
      if (!manual) await input.verifyRecipient?.();
      if (input.actor) {
        const actor = checked(await db.from("profiles").select("status,organization_id").eq("id", input.actor).maybeSingle());
        if (actor?.status !== "Active" || actor.organization_id !== input.org) {
          if (manual) throw reviewManual();
          throw new SmsError("ACTOR", "Your account cannot access this message.", 403);
        }
      }
      if (step) {
        if (!isAutomationBasis(prior.automation_sms_basis)) throw new SmsError("SEND_REVIEW", "The original automation send needs review.");
        if (requested === "campaign") category = purpose(prior.purpose);
      }
      if (input.authorizeHandoff) from = phone(prior.from_number);
      const replay = await prepare(input.confirmation?.evidence ?? [], prior.automation_sms_basis);
      if (manual) return manualReplay(replay);
      if (replay.state === "accepted") return {success:true,message_id:replay.message_id,provider_message_id:replay.provider_sid,status:replay.provider_status,replayed:true};
      if (first) rejectRecordedFirstContact(replay);
      if (input.authorizeHandoff && (replay.state === "attempting" || replay.state === "uncertain")) {
        throw new SmsError("SEND_UNCERTAIN", "The original SMS handoff is awaiting confirmation.");
      }
      if (replay.state !== "prepared") throw new SmsError("SEND_REVIEW", "This send already has an attempt. Check its recorded status.");
    }
  }
  if (first && (guard.sms !== "enforced" || guard.voice === "guard_only" || !p?.enforced)) {
    throw new SmsError("SMS_POLICY", "Texting settings changed. Refresh the contact before sending.", 503);
  }
  if (!p?.enforced) return null;
  if (!p.send_enabled) {
    if (priorManual) throw reviewManual();
    throw new SmsError("SMS_PAUSED", "Agency texting is not activated.");
  }
  const route = step ? await automationRoute() : undefined;
  if (route) {
    from = route.from;
    category = route.purpose;
  }
  if (!from) throw new SmsError("SENDER_NOT_SELECTED", "The workflow texting number could not be verified.");
  const needsWebsite = !manual && (!route || route.basis === "website");
  const proofRequirement = route ? "website" : "legacy";
  if (!sticky) {
  const sender = checked(
    await db.from("phone_numbers").select("id,assignment_type").eq(
      "organization_id",
      input.org,
    )
      .eq("phone_number", from).maybeSingle(),
  );
  if (
    !sender || sender.assignment_type !== "agency" ||
    !p.selected_phone_ids.includes(sender.id)
  ) {
    if (priorManual) throw reviewManual();
    throw new SmsError(
      "SENDER_NOT_SELECTED",
      "Select one of the agency's approved texting numbers.",
    );
  }
  }
  // Keep sender eligibility checks on unbound replays. A later removal cannot disprove a prior send.
  let registered = sticky ? null : await registeredSender(db, input.org, from, input.actor).catch((error) => {
    throw priorManual ? reviewManual() : error;
  });
  if (!sticky && !registered) {
    if (priorManual) throw reviewManual();
    throw new SmsError(
      "A2P_NOT_READY",
      "Agency A2P registration is incomplete.",
    );
  }
  if (input.actor) {
    const actor = checked(
      await db.from("profiles").select("status,organization_id").eq(
        "id",
        input.actor,
      ).maybeSingle(),
    );
    if (actor?.status !== "Active" || actor.organization_id !== input.org) {
      if (priorManual) throw reviewManual();
      throw new SmsError(
        "ACTOR",
        "Your account cannot send this message.",
        403,
      );
    }
  }
  const currentWebsiteEvidence = async (recipientBeforeReservation: string | null) => {
    const evidence: string[] = [];
    if (!needsWebsite) return evidence;
    if (historicalWorkflow) {
      // Older workers pin the wording and purpose, but have no agency-acknowledgement reservation.
      const { data, error } = await db.rpc("automation_legacy_sms_website_route", {
        p_org: input.org, p_from: from, p_recipient: recipientBeforeReservation,
      });
      if (error || typeof data !== "boolean") {
        throw new SmsError("SMS_ROUTE", "The registered campaign’s website permission settings could not be verified.", 503);
      }
      if (!data) {
        throw new SmsError("WORKFLOW_REVIEW", "This older SMS step requires a website-authorized campaign. Publish a new SMS step to use your agency’s current texting setup.");
      }
    }
    for (const item of input.confirmation?.purposes ?? [category]) {
      const proof = await eligibility(p, to, item, transport, proofRequirement);
      evidence.push(...proof);
    }
    return evidence;
  };
  const evidence = await currentWebsiteEvidence(to);
  // Confirmation jobs retain their immutable enrollment references after the current decisions are checked.
  const row = await prepare(input.confirmation?.evidence ?? evidence, route?.basis);
  if (row.blocked) throw new SmsError("NUMBER_REVIEW", "Call evidence is still being reconciled. Refresh before sending.");
  if (manual && (priorManual || row.state !== "prepared")) return manualReplay(row);
  const receipt = (r: Record<string, string>, replayed: boolean): Receipt => ({
    success: true,
    message_id: r.message_id,
    provider_message_id: r.provider_sid,
    status: r.provider_status,
    replayed,
  });
  if (row.state === "accepted") return receipt(row, true);
  if (row.state !== "prepared") {
    if (first) rejectRecordedFirstContact(row);
    throw new SmsError(
      "SEND_REVIEW",
      "This send already has an attempt. Check its status before trying again.",
    );
  }
  let callbackUrl: string | undefined;
  try {
  if (first && (row.affinity_number_id !== first.senderId || phone(row.from_number) !== from ||
      row.affinity_override !== false)) throw new SmsError("SENDER_CHANGED", "Review the selected sending number.");
  if (route && (row.automation_sms_basis !== route.basis || phone(row.from_number) !== route.from)) {
    throw new SmsError("SMS_ROUTE_CHANGED", "The authorized texting route changed before this message was reserved.");
  }
  if (sticky) { from = phone(row.from_number); registered = await authorizeSender(db, input.org, input.key, row, input.actor); }
  // Automated consent stays purpose-specific. Manual sends make no consent claim.
  // Both paths retain the final serialized local suppression/DNC check.
  if (route) {
    const finalRoute = await automationRoute();
    if (!sticky) registered = await registeredSender(db, input.org, from, input.actor);
    if (!registered || finalRoute.basis !== route.basis || finalRoute.purpose !== category || finalRoute.from !== from ||
        finalRoute.account !== registered.accountSid || finalRoute.service !== registered.messagingServiceSid ||
        finalRoute.account !== route.account || finalRoute.service !== route.service) {
      throw new SmsError("SMS_ROUTE_CHANGED", "The authorized texting route changed before handoff.");
    }
  }
  await currentWebsiteEvidence(null);
  if (!manual) await input.verifyRecipient?.();
  await checkConversion(db, input);
  if (manual) await input.verifyRecipient!();
  if (input.authorizeHandoff) {
    callbackUrl = await input.authorizeHandoff(from);
  } else {
    const started = checked(await db.rpc(first ? "sms_start_first_contact_dispatch" : "sms_start_dispatch", {
      p_org: input.org, p_key: input.key,
    }));
    if (manual ? started !== true : !started) {
      throw new SmsError("SEND_IN_PROGRESS", "This send is already being processed.");
    }
  }
  } catch (error) {
    if (manual) {
      // Only the prepared -> failed CAS proves there was no competing handoff.
      const cancelled = await cancelPrepared(db, input.org, input.key).catch(() => false);
      if (cancelled !== true) throw new SmsError("SEND_UNCERTAIN", "This send could not be confirmed. Do not resend.", 503);
    } else if (sticky) await cancelPrepared(db, input.org, input.key);
    throw error;
  }
  if (!registered) throw new SmsError("A2P_NOT_READY", "Texting setup needs review.");
  const finish = async (
    state: string,
    sid: string | null,
    status: string | null,
    code: string | null = null,
  ) =>
    checked(
      await db.rpc("sms_finish_dispatch", {
        p_org: input.org,
        p_key: input.key,
        p_state: state,
        p_sid: sid,
        p_status: status,
        p_error: code,
      }),
    );
  let response: Response,
    payload: { sid?: string; status?: string; code?: number };
  const unresolved = async (reason: string, sid: string | null = null, status: string | null = null) => {
    await finish("uncertain", sid, status, reason).catch((error) => {
      if (!manual) throw error;
      // An unrecorded result still cannot authorize a repeat submission.
    });
    return new SmsError("SEND_UNCERTAIN", "Delivery could not be confirmed. This message will not be sent again automatically.", 503);
  };
  try {
    response = await transport(
      `https://api.twilio.com/2010-04-01/Accounts/${registered.accountSid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: "Basic " +
            btoa(`${registered.accountSid}:${registered.authToken}`),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          To: to,
          From: from,
          Body: input.body,
          MessagingServiceSid: registered.messagingServiceSid,
          ...(callbackUrl ? { StatusCallback: callbackUrl } : {}),
        }),
        signal: AbortSignal.timeout(10000),
      },
    );
    payload = await response.json();
    if (manual && (!payload || typeof payload !== "object" || Array.isArray(payload))) throw Error("invalid response");
  } catch {
    throw await unresolved("transport_unknown");
  }
  if (!response.ok) {
    if (payload.code === 21610) {
      await suppress(
        db,
        input.org,
        to,
        "provider_block",
        `dispatch:${input.key}`,
      );
    }
    // A conflicting SID or ambiguous error cannot prove a manual text was rejected.
    const rejected = response.status >= 400 && response.status < 500 &&
      payload.sid == null && typeof payload.code === "number" && Number.isSafeInteger(payload.code) && payload.code > 0;
    if (manual && !rejected) {
      throw await unresolved(String(typeof payload.code === "number" ? payload.code : response.status),
        validSid(payload.sid) ? payload.sid : null, validStatus(payload.status) ? payload.status : null);
    }
    const outcome = await finish(
      response.status >= 500 ? "uncertain" : "failed", null, null,
      first ? `first_contact_4xx:${payload.code}` : String(payload.code ?? response.status),
    );
    if (first) rejectRecordedFirstContact(outcome);
    throw new SmsError(
      payload.code === 21610 ? "SMS_SUPPRESSED" : "PROVIDER_REJECTED",
      payload.code === 21610
        ? "This recipient has opted out of agency texts."
        : "The provider did not accept this message.",
    );
  }
  if (manual && (!validSid(payload.sid) || !validStatus(payload.status))) throw await unresolved("invalid_provider_receipt");
  if (
    !payload.sid || !/^SM[0-9a-f]{32}$/i.test(payload.sid) || !payload.status
  ) {
    await finish("uncertain", null, null, "invalid_provider_receipt");
    throw new SmsError(
      "SEND_UNCERTAIN",
      "Provider result needs review; do not resend.",
      503,
    );
  }
  try {
    const saved = await finish("accepted", payload.sid, payload.status);
    if (manual && (saved?.provider_sid !== payload.sid || !validStatus(saved.provider_status) ||
        typeof saved.message_id !== "string" || !UUID.test(saved.message_id))) throw acceptedReview();
    if (saved.state !== "accepted" || !saved.message_id) throw new SmsError("SEND_ACCEPTED_REVIEW", "Provider accepted this text; its history needs review. Do not resend.", 503);
    return receipt(saved, false);
  } catch {
    // Preserve provider truth separately if message/history persistence failed. No automatic resend.
    try {
      await db.from("sms_dispatches").update({
        state: "uncertain",
        provider_sid: payload.sid,
        provider_status: payload.status,
        error_code: "receipt_persistence",
      }).eq("organization_id", input.org).eq("request_key", input.key).eq("state", "attempting");
    } catch (error) {
      if (!manual) throw error;
    }
    if (manual) throw acceptedReview();
    throw new SmsError(
      "SEND_ACCEPTED_REVIEW",
      "Provider accepted the message; saving its history needs review. Do not resend.",
      503,
    );
  }
}
