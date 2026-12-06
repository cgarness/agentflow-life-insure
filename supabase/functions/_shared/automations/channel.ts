import type { Db } from "../a2p/types.ts";
import { dispatch } from "../sms/dispatch.ts";
import { automationSmsIssue, policy } from "../sms/consent.ts";
import { contactScope, selectedSender } from "../sms/scope.ts";
import { phone, SmsError, UUID } from "../sms/wire.ts";
import { type EmailRoute, gmailMessage, googleAccess, validMailbox } from "./gmail.ts";
import { fieldValues, renderFields, usesAppointmentField } from "./fields.ts";

interface Claim {
  organization_id: string;
  workflow_id: string;
  version_id: string;
  run_id: string;
  node_id: string;
  lease_token: string;
  contact_type: string | null;
  contact_id: string | null;
  stop_on_reply: boolean;
  context?: { appointment_start?: string | null; sms_purpose?: string | null } | null;
}
interface Node {
  type: "send_sms" | "send_email";
  /** The run uses the version and purpose pinned at publication. */
  version?: number;
  config: Record<string, unknown>;
}
interface Outcome {
  status: "accepted" | "held" | "failed" | "unknown" | "skipped";
  reason?: string;
}
/** The final send check's answer that finishes the step as skipped (the reminder record, a stop for this time). */
const SKIP = "skip:";
/** The final send check's answer for a text owed its one retry: it is sent as any first attempt is. */
const RETRY = "retry:";
/** A retry the consent service definitively refuses is not sent, and the run goes on. Other refusals hold it. */
const OPTED_OUT = new Set(["SMS_SUPPRESSED", "NO_CONSENT"]);
// SQL handoff failures outside the published messages can contain internal row details.
const SMS_HANDOFF_REASONS = new Set([
  "A contact state or known recipient timezone is needed to determine sending hours.",
  "Agency sending limits and local sending hours require verification.",
  "Agency sending limit reached.", "Outside the recipient local sending window.",
  "Contact destination changed.", "Converted contact needs review.", "Published message step changed.",
  "Publisher no longer has authority over this audience.", "Required reply feed is stale.",
  "SMS sender is unavailable.", "The workflow owner must accept the communications agreement.",
  "The contact has no usable destination.", "Run no longer permits a provider handoff.",
  "SMS dispatch is already in progress or no longer eligible.",
  "The appointment time of this message could not be recorded.",
  "A receipt for the first attempt of this text is being recorded.",
  "The first attempt of this text was delivered.", "This message was already given for this appointment time.",
]);
interface Handoff {
  id: string;
  from_email: string;
  reply_to: string;
  unsubscribe_token: string;
  transport?: EmailRoute["transport"] | "twilio";
  connection_id?: string;
  owner_id?: string;
  sender_id?: string;
}
interface Dependencies {
  fetch: typeof fetch;
  env(name: string): string | undefined;
}

export async function dispatchChannel(
  db: Db,
  claim: Claim,
  node: Node,
  contact: Record<string, unknown>,
  dependencies: Dependencies = { fetch, env: (name) => Deno.env.get(name) },
): Promise<Outcome> {
  const channel = node.type === "send_email" ? "email" : "sms";
  const config = node.config;
  if (!claim.contact_id || claim.contact_type !== "lead") {
    return { status: "held", reason: "Automated messages are available for leads only." };
  }
  const contactId: string = claim.contact_id;
  const contactType: string = claim.contact_type;
  const rawBody = String(config.body ?? config.body_override ?? "");
  const rawSubject = String(config.subject ?? config.subject_override ?? "");
  // A version published under the current rules carries a pinned purpose. Earlier versions keep their stored one.
  const purpose = claim.context?.sms_purpose ?? ((node.version ?? 1) === 1 ? config.purpose : undefined);
  const agencySms = node.version === 3 || node.version === 4;
  if (channel === "sms" && purpose !== "informational" && purpose !== "marketing" && !(agencySms && purpose === "campaign")) {
    return { status: "held", reason: "SMS purpose could not be established. Republish this automation." };
  }
  // Asked before a provider request is reserved: an appointment moved or cancelled since the lease holds the
  // message without spending that request. The handoff checks the same again under lock. A step the reminder record
  // shows was already given for this appointment time (or a stop holds) is skipped, and the run goes on.
  const check = await db.rpc("automation_message_check", {
    p_run: claim.run_id, p_token: claim.lease_token, p_node: claim.node_id,
  });
  if (check.error) return { status: "held", reason: "Message eligibility could not be verified." };
  let retry = false;
  if (check.data !== null) {
    const answer = typeof check.data === "string" ? check.data : "";
    if (answer.startsWith(SKIP)) return { status: "skipped", reason: answer.slice(SKIP.length) };
    if (answer !== RETRY) {
      return { status: "held", reason: answer || "Message eligibility could not be verified." };
    }
    retry = true;
  }
  let timezone: string | null = null;
  if (usesAppointmentField(rawBody) || usesAppointmentField(rawSubject)) {
    // Appointment wording is written in the recipient's verified time zone, the same evidence the send window uses.
    const recipient = channel === "email" ? String(contact.email ?? "").trim().toLowerCase() : String(contact.phone ?? "");
    const { data, error } = await db.rpc("automation_message_timezone", {
      p_run: claim.run_id, p_channel: channel, p_recipient: recipient,
    });
    if (error || typeof data !== "string" || !data) {
      return { status: "held", reason: "Verified timezone for the appointment message is unavailable." };
    }
    timezone = data;
  }
  const values = fieldValues({ contact, appointment_start: claim.context?.appointment_start, timezone });
  const renderedBody = renderFields(rawBody, values);
  const renderedSubject = renderFields(rawSubject, values);
  const missing = [...new Set([...renderedSubject.missing, ...renderedBody.missing])];
  if (missing.length) return { status: "held", reason: missing.join(" and ") + " could not be filled in for this appointment." };
  const body = renderedBody.text;
  const subject = renderedSubject.text;
  const origin = dependencies.env("SUPABASE_URL")?.replace(/\/+$/, "");
  if (!origin || !body.trim()) return { status: "held", reason: "Message configuration is incomplete." };
  let handedOff = false;
  let messageId: string | undefined;

  async function begin(recipient: string, from?: string): Promise<Handoff> {
    const { data, error } = await db.rpc("automation_begin_message", {
      p_run: claim.run_id,
      p_token: claim.lease_token,
      p_node: claim.node_id,
      p_channel: channel,
      p_recipient: recipient,
      p_subject: channel === "email" ? subject : null,
      p_body: body,
      p_sender_id: config.sender_id ?? null,
      p_sms_from: from ?? null,
    });
    if (error || !data?.id) {
      const message = error?.message;
      if (channel === "sms") {
        const safe = automationSmsIssue(message) ??
          (message?.startsWith(SKIP) || SMS_HANDOFF_REASONS.has(message) ? message : undefined);
        throw new Error(safe ?? "The final SMS eligibility check did not authorize handoff.");
      }
      throw new Error(message ?? "Provider handoff was held.");
    }
    handedOff = true;
    messageId = data.id;
    return data;
  }
  async function accepted(id: string): Promise<Outcome> {
    const { error } = await db.rpc("automation_record_receipt", {
      p_message: messageId,
      p_channel: channel,
      p_provider: id,
      p_state: "accepted",
      p_at: new Date().toISOString(),
      p_org: claim.organization_id,
    });
    return error
      ? { status: "unknown", reason: "Provider accepted. Receipt reconciliation is pending." }
      : { status: "accepted" };
  }
  try {
    if (channel === "sms") {
      const smsPolicy = await policy(db, claim.organization_id);
      if (!smsPolicy?.enforced) {
        return { status: "held", reason: "Agency automated texting policy is unavailable." };
      }
      // A text refused before its handoff on an earlier lease tries again: the reservation that refusal cancelled is
      // released, since no provider has seen it, and this attempt reserves afresh.
      const released = await db.rpc("automation_release_refused_dispatch", {
        p_run: claim.run_id, p_token: claim.lease_token, p_node: claim.node_id,
      });
      if (released.error || released.data !== true) {
        return { status: "held", reason: "Message eligibility could not be verified." };
      }
      const destination = phone(contact.phone);
      const result = await dispatch(db, {
        org: claim.organization_id,
        key: `automation:${claim.run_id}:${claim.node_id}`,
        to: destination,
        // The versioned sender is resolved with the published step, recipient and lease in SQL.
        from: node.version === 4 ? null : await selectedSender(db, smsPolicy),
        body,
        purpose,
        contactId: contactId,
        contactType: contactType,
        automationStep: agencySms ? {
          runId: claim.run_id, versionId: claim.version_id, leaseToken: claim.lease_token, nodeId: claim.node_id,
        } : undefined,
        verifyRecipient: async () => {
          await contactScope(
            db,
            claim.organization_id,
            contactId,
            contactType,
            destination,
          );
        },
        authorizeHandoff: async (from) => {
          const authorization = await begin(destination, from);
          return `${origin}/functions/v1/automation-provider-receipt?sms=${authorization.id}`;
        },
      }, dependencies.fetch);
      if (!result) return { status: "held", reason: "Agency texting policy changed." };
      return messageId ? await accepted(result.provider_message_id) : { status: "accepted" };
    }
    const to = String(contact.email ?? "").trim().toLowerCase();
    if (!validMailbox(to) || !subject.trim() || /[\r\n]/.test(subject)) {
      return { status: "held", reason: "A valid email destination and single-line subject are required." };
    }
    const routeResult = await db.rpc("automation_email_route", {
      p_run: claim.run_id, p_token: claim.lease_token, p_node: claim.node_id,
    });
    const route: EmailRoute | null = routeResult.data;
    if (routeResult.error || !route || !["google", "resend"].includes(route.transport) ||
      !route.connection_id || !route.owner_id || route.id !== config.sender_id ||
      !validMailbox(route.from_email) || !validMailbox(route.reply_to)) {
      return { status: "held", reason: "The email sender selected for this workflow is unavailable." };
    }
    const key = route.transport === "resend" ? dependencies.env("RESEND_API_KEY") : undefined;
    if (route.transport === "resend" && (!key || !dependencies.env("AUTOMATION_RESEND_WEBHOOK_SECRET"))) {
      return { status: "held", reason: "Verified email transport and receipt feed are required." };
    }
    const googleToken = route.transport === "google"
      ? await googleAccess(db, claim.organization_id, route, dependencies)
      : undefined;
    const sender = await begin(to);
    if (sender.transport !== route.transport || sender.sender_id !== route.id ||
      sender.owner_id !== route.owner_id || sender.connection_id !== route.connection_id ||
      sender.from_email !== route.from_email || sender.reply_to !== route.reply_to ||
      !UUID.test(sender.id) || !UUID.test(sender.unsubscribe_token)) {
      throw Error("The mailbox changed while authorizing the message. Review its history.");
    }
    const unsubscribe =
      `${origin}/functions/v1/automation-provider-receipt?unsubscribe=${sender.unsubscribe_token}`;
    if (route.transport === "google") {
      const response = await dependencies.fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST", redirect: "error",
        signal: AbortSignal.timeout(10_000),
        headers: { Authorization: `Bearer ${googleToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ raw: gmailMessage(sender.id, route, to, subject, body, unsubscribe) }),
      });
      if (!response.ok) {
        return {
          status: response.status >= 500 || [408, 409, 429].includes(response.status) ? "unknown" : "failed",
          reason: `Google returned HTTP ${response.status}.`,
        };
      }
      const gmail = await response.json();
      if (typeof gmail.id !== "string" || !/^[a-zA-Z0-9_-]{1,256}$/.test(gmail.id)) {
        throw Error("Google did not confirm a message ID. Review its history.");
      }
      return await accepted(`gmail:${route.connection_id}:${gmail.id}`);
    }
    const response = await dependencies.fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": sender.id,
      },
      body: JSON.stringify({
        from: sender.from_email,
        reply_to: sender.reply_to,
        to: [to],
        subject,
        text: body + "\n\nUnsubscribe: " + unsubscribe,
        headers: {
          "Message-ID": `<${sender.id}@${sender.from_email.split("@")[1]}>`,
          "List-Unsubscribe": `<${unsubscribe}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
        tags: [{ name: "automation_message", value: sender.id }],
      }),
    });
    if (!response.ok) {
      return {
        status: response.status >= 500 || [408, 409, 429].includes(response.status)
          ? "unknown"
          : "failed",
        reason: `Email provider returned HTTP ${response.status}.`,
      };
    }
    const payload = await response.json();
    if (typeof payload.id !== "string" || !UUID.test(payload.id)) {
      throw new Error("Unrecognized provider receipt.");
    }
    return await accepted(payload.id);
  } catch (error) {
    if (channel === "sms" && !handedOff) {
      // A reservation this attempt left unsent is cancelled in every texting mode (only while it is still unsent), so
      // the next lease releases it and reserves the text as it is written then, for a new time included.
      try {
        await db.rpc("sms_cancel_prepared_dispatch", {
          p_org: claim.organization_id, p_key: `automation:${claim.run_id}:${claim.node_id}`,
        });
      } catch {
        // The hold below stands either way; the next attempt finds the reservation as it is.
      }
    }
    if (!handedOff) {
      if (error instanceof SmsError && error.code === "SEND_UNCERTAIN") {
        return { status: "unknown", reason: error.message };
      }
      // A retry the consent service refuses for good (an opt-out, or no permission) is not sent, and the run goes on.
      if (retry && error instanceof SmsError && OPTED_OUT.has(error.code)) {
        return { status: "skipped", reason: error.message };
      }
      if (error instanceof SmsError && error.code === "SMS_SUPPRESSED") {
        return { status: "skipped", reason: error.message };
      }
      if (error instanceof Error && error.message.startsWith(SKIP)) {
        return { status: "skipped", reason: error.message.slice(SKIP.length) };
      }
      // Refused before its handoff: asked again, a step another run gave meanwhile (the handoff the race was lost to),
      // a stop committed meanwhile or a confirmed opt-out is skipped. Anything else holds, as before.
      try {
        const again = await db.rpc("automation_message_check", {
          p_run: claim.run_id, p_token: claim.lease_token, p_node: claim.node_id,
        });
        if (!again.error && typeof again.data === "string" && again.data.startsWith(SKIP)) {
          return { status: "skipped", reason: again.data.slice(SKIP.length) };
        }
      } catch {
        // The hold below stands.
      }
    }
    if (channel === "sms" && handedOff) {
      const stored = await db.from("sms_dispatches").select("state").eq(
        "organization_id",
        claim.organization_id,
      )
        .eq("request_key", `automation:${claim.run_id}:${claim.node_id}`).maybeSingle();
      if (!stored.error && stored.data?.state === "failed") {
        return {
          status: "failed",
          reason: error instanceof Error ? error.message : "The SMS provider rejected the message.",
        };
      }
    }
    return {
      status: handedOff ? "unknown" : "held",
      reason: error instanceof Error ? error.message : "Message eligibility could not be verified.",
    };
  }
}
