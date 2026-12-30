// Rev 7 C10 — fleet-wide canonical-callback reconciliation.
//
// Why this exists: canonicalNumberConfig() only reaches a number when it is purchased or repaired,
// so every number already provisioned keeps whatever callback URL it was created with. After
// rev 6 C7 the status callback carries the connection-override retry fragment
// (#rc=3&rp=5xx,ct,rt) WITHOUT which twilio-voice-status' new 5xx responses are never redelivered
// and the terminal write + missed-call notification are lost. This reconciliation brings the
// existing fleet up to the canonical configuration, and is the deployment gate for that behavior.
//
// Contract (reusing the repair function's proven shape): per number — look up, skip when already
// canonical (idempotent, zero writes), otherwise configure, then READ BACK and verify the persisted
// Twilio configuration. Cross-account numbers are never configured. Any failure marks the whole run
// not-ok (fail closed on partial completion); every number is reported by phone-number SID AND
// database row id so an operator can act on the exact rows that did not converge.

import type { TwilioNumberConfig } from "../_shared/twilioNumberConfig.ts";
import { type Change, protectNumber } from "../_shared/sms/numberProtection.ts";
import { sanitizeTwilioFailure } from "./ownership.ts";
import { callbacksMatch, matchesLine, type TwilioResponse, voiceOnly } from "./repair.ts";

export type FleetNumberRow = {
  id: string;
  organization_id: string;
  phone_number: string;
  twilio_sid: string | null;
  status: string | null;
};

export type ReconcileTwilioClient = {
  lookup: (accountSid: string, phoneNumberSid: string) => Promise<TwilioResponse>;
  configure: (
    accountSid: string,
    phoneNumberSid: string,
    config: TwilioNumberConfig,
    includeSms?: boolean,
  ) => Promise<TwilioResponse>;
};

export type ReconcileStep =
  | "missing_sid"
  | "lookup"
  | "cross_account"
  | "protection"
  | "configure"
  | "verify";

export type ReconcileNumberStatus = "reconciled" | "already_current" | "failed";

export type ReconcileNumberResult = {
  rowId: string;
  organizationId: string;
  phoneNumber: string;
  phoneNumberSid: string | null;
  status: ReconcileNumberStatus;
  step?: ReconcileStep;
  reason?: string;
  httpStatus?: number;
};

export type ReconcileReport = {
  ok: boolean;
  total: number;
  reconciled: number;
  alreadyCurrent: number;
  results: ReconcileNumberResult[];
  failures: ReconcileNumberResult[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failure(
  row: FleetNumberRow,
  step: ReconcileStep,
  reason: string,
  httpStatus?: number,
): ReconcileNumberResult {
  return {
    rowId: row.id,
    organizationId: row.organization_id,
    phoneNumber: row.phone_number,
    phoneNumberSid: row.twilio_sid,
    status: "failed",
    step,
    reason,
    ...(httpStatus === undefined ? {} : { httpStatus }),
  };
}

async function reconcileOne(
  row: FleetNumberRow,
  masterAccountSid: string,
  config: TwilioNumberConfig,
  client: ReconcileTwilioClient,
): Promise<ReconcileNumberResult> {
  const sid = (row.twilio_sid || "").trim();
  if (!sid) {
    // Never guessed at from the phone number — an operator resolves it explicitly.
    return failure(row, "missing_sid", "Row has no twilio_sid");
  }

  let current: TwilioResponse;
  try {
    current = await client.lookup(masterAccountSid, sid);
  } catch {
    return failure(row, "lookup", "Twilio network request failed", 502);
  }
  if (!current.ok) {
    const s = sanitizeTwilioFailure(current.status, current.payload);
    return failure(row, "lookup", s.message, s.httpStatus);
  }
  if (!isRecord(current.payload)) {
    return failure(row, "lookup", "Twilio returned an unexpected payload", 502);
  }

  // Cross-account protection: this reconciliation only ever writes to numbers that already live in
  // the master account. A number owned elsewhere is reported for a targeted ownership repair.
  if (current.payload.account_sid !== masterAccountSid) {
    return failure(
      row,
      "cross_account",
      "Number is not owned by the master Twilio account — run the ownership repair first",
    );
  }

  if (config.protected && !matchesLine(current.payload, masterAccountSid, sid, row.phone_number)) {
    return failure(row, "lookup", "Unexpected provider number", 409);
  }
  const includeSms = !voiceOnly(current.payload);
  const change: Change = {
    kind: "fleet", organization_id: row.organization_id, line: row.phone_number,
    phoneSid: sid, account: masterAccountSid, service: null, operation: sid,
  };
  const protect = async (action: "prepare" | "confirm") => {
    if (!config.protected || !includeSms) return true;
    try {
      await protectNumber(action, change);
      return true;
    } catch {
      return false;
    }
  };
  const hold = () => failure(row, "protection", "Incoming route needs review", 503);
  if (!await protect("prepare")) return hold();
  // An existing URL is no substitute for a matching, verified route in the receiver.
  if (callbacksMatch(current.payload, masterAccountSid, config, includeSms)) {
    if (!await protect("confirm")) return hold();
    return {
      rowId: row.id,
      organizationId: row.organization_id,
      phoneNumber: row.phone_number,
      phoneNumberSid: sid,
      status: "already_current",
    };
  }

  let configured: TwilioResponse;
  try {
    configured = await client.configure(masterAccountSid, sid, config, includeSms);
  } catch {
    return failure(row, "configure", "Twilio network request failed", 502);
  }
  if (!configured.ok) {
    const s = sanitizeTwilioFailure(configured.status, configured.payload);
    return failure(row, "configure", s.message, s.httpStatus);
  }

  // READ BACK: Twilio accepting the write is not proof it persisted the exact URLs (a normalized or
  // stripped fragment would silently leave the number without its retry policy).
  let verification: TwilioResponse;
  try {
    verification = await client.lookup(masterAccountSid, sid);
  } catch {
    return failure(row, "verify", "Twilio network request failed", 502);
  }
  if (!verification.ok) {
    const s = sanitizeTwilioFailure(verification.status, verification.payload);
    return failure(row, "verify", s.message, s.httpStatus);
  }
  if (
    !isRecord(verification.payload) ||
    (config.protected && !matchesLine(verification.payload, masterAccountSid, sid, row.phone_number)) ||
    !callbacksMatch(verification.payload, masterAccountSid, config, includeSms)
  ) {
    return failure(
      row,
      "verify",
      "Twilio did not retain the canonical voice/SMS/status callback configuration",
      502,
    );
  }

  if (!await protect("confirm")) return hold();
  return {
    rowId: row.id,
    organizationId: row.organization_id,
    phoneNumber: row.phone_number,
    phoneNumberSid: sid,
    status: "reconciled",
  };
}

/**
 * Reconcile every supplied number to the canonical configuration, sequentially (bounded Twilio API
 * pressure and deterministic reporting order). FAILS CLOSED: `ok` is true only when every number
 * ends the run verified-canonical.
 */
export async function reconcileNumberCallbacks(input: {
  rows: FleetNumberRow[];
  masterAccountSid: string;
  config: TwilioNumberConfig;
  client: ReconcileTwilioClient;
}): Promise<ReconcileReport> {
  const results: ReconcileNumberResult[] = [];
  for (const row of input.rows) {
    results.push(
      await reconcileOne(row, input.masterAccountSid, input.config, input.client),
    );
  }
  const failures = results.filter((r) => r.status === "failed");
  return {
    ok: failures.length === 0,
    total: results.length,
    reconciled: results.filter((r) => r.status === "reconciled").length,
    alreadyCurrent: results.filter((r) => r.status === "already_current").length,
    results,
    failures,
  };
}

// Both administrative entry points must see a complete, stable enumeration
// before any writes. Reject partial pages, repeated rows and changing totals.
export async function loadActiveNumbers(
  page: (offset: number, limit: number) => Promise<{ count: number | null; data: FleetNumberRow[] | null; error: unknown }>,
): Promise<FleetNumberRow[]> {
  const rows: FleetNumberRow[] = [];
  const ids = new Set<string>();
  let total: number | undefined;
  do {
    const { data, count, error } = await page(rows.length, 250);
    if (error || !data || count === null || !Number.isSafeInteger(count) || count < 0 ||
        (total !== undefined && count !== total) || (rows.length < count && !data.length) ||
        rows.length + data.length > count) throw Error("Incomplete number inventory");
    total = count;
    for (const row of data) {
      if (!row.id || ids.has(row.id)) throw Error("Inconsistent number inventory");
      ids.add(row.id);
      rows.push(row);
    }
  } while (rows.length < total);
  return rows;
}

export type SmsClient = {
  accountSid: string;
  lookup: (sid: string) => Promise<TwilioResponse>;
  configure: (sid: string, form: URLSearchParams) => Promise<TwilioResponse>;
};

type SmsStatus = "updated" | "already_current" | "voice_only" | "skipped" | "error";

async function updateSms(
  row: FleetNumberRow, clients: SmsClient[], config: TwilioNumberConfig,
): Promise<SmsStatus> {
  const sid = row.twilio_sid;
  if (!sid || !/^PN[0-9a-f]{32}$/i.test(sid) || !clients.length) return "skipped";
  for (const client of clients) {
    const account = client.accountSid;
    if (!/^AC[0-9a-f]{32}$/i.test(account)) return "error";
    const result = await client.lookup(sid);
    // Only a definitive "not here" permits lookup in the other eligible account.
    if (!result.ok && result.status === 404) continue;
    if (!result.ok || !matchesLine(result.payload, account, sid, row.phone_number)) return "error";
    const before = result.payload;
    if (voiceOnly(before)) return "voice_only";

    const change: Change = {
      kind: "update", organization_id: row.organization_id, line: row.phone_number,
      phoneSid: sid, account, service: null, operation: sid,
    };
    if (config.protected) await protectNumber("prepare", change);
    const current = before.sms_url === config.smsUrl && before.sms_method === config.smsMethod;
    if (!current) {
      // Routine SMS maintenance has no authority to configure voice, call status
      // callbacks or ownership. The write response alone is never proof.
      const form = new URLSearchParams({ SmsUrl: config.smsUrl, SmsMethod: config.smsMethod });
      if (!(await client.configure(sid, form)).ok) return "error";
      const verified = await client.lookup(sid);
      const after = verified.payload;
      if (!verified.ok || !matchesLine(after, account, sid, row.phone_number) || voiceOnly(after) ||
          after.sms_url !== config.smsUrl || after.sms_method !== config.smsMethod ||
          ["voice_url", "voice_method", "status_callback", "status_callback_method"]
            .some((key) => before[key] !== after[key])) return "error";
    }
    if (config.protected) await protectNumber("confirm", change);
    return current ? "already_current" : "updated";
  }
  return "error";
}

export async function reconcileSmsCallbacks(input: {
  rows: FleetNumberRow[];
  config: TwilioNumberConfig;
  clientFor: (organizationId: string) => Promise<SmsClient[]>;
}) {
  const results: Array<{ phone: string; twilio_sid: string | null; status: SmsStatus }> = [];
  const clients = new Map<string, SmsClient[]>();
  for (const row of input.rows) {
    const org = row.organization_id;
    let status: SmsStatus = "skipped";
    if (org && row.twilio_sid && row.status?.toLowerCase() === "active") {
      try {
        if (!clients.has(org)) clients.set(org, await input.clientFor(org));
        status = await updateSms(row, clients.get(org)!, input.config);
      } catch {
        // Never return a provider response, a credential, or the private callback.
        status = "error";
      }
    }
    results.push({ phone: row.phone_number, twilio_sid: row.twilio_sid, status });
  }
  const count = (status: SmsStatus) => results.filter((r) => r.status === status).length;
  const skipped = count("skipped");
  const errors = count("error");
  return {
    success: !skipped && !errors, total: results.length, updated: count("updated"),
    alreadyCurrent: count("already_current"), voiceOnly: count("voice_only"), skipped, errors, results,
  };
}
