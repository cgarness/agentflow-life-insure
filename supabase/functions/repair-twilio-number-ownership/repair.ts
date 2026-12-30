import type { TwilioNumberConfig } from "../_shared/twilioNumberConfig.ts";
import { type Change, protectNumber } from "../_shared/sms/numberProtection.ts";
import { numberConfigMatches } from "./ownership.ts";

export type TwilioResponse = {
  ok: boolean;
  status: number;
  payload: unknown;
};

export type RepairStep =
  | "master_lookup"
  | "subaccount_lookup"
  | "transfer"
  | "protection"
  | "configure"
  | "verify"
  | "database_update";

export class RepairStepError extends Error {
  constructor(
    public readonly step: RepairStep,
    public readonly httpStatus: number,
    public readonly payload: unknown,
  ) {
    super(`Number repair failed during ${step}`);
    this.name = "RepairStepError";
  }
}

export type RepairTwilioClient = {
  lookup: (
    resourceAccountSid: string,
    phoneNumberSid: string,
  ) => Promise<TwilioResponse>;
  transfer: (
    sourceAccountSid: string,
    phoneNumberSid: string,
    targetAccountSid: string,
  ) => Promise<TwilioResponse>;
  configure: (
    resourceAccountSid: string,
    phoneNumberSid: string,
    config: TwilioNumberConfig,
    includeSms?: boolean,
  ) => Promise<TwilioResponse>;
};

type RepairNumberInput = {
  masterAccountSid: string;
  subaccountSid: string;
  phoneNumberSid: string;
  binding?: { organization_id: string; line: string };
  config: TwilioNumberConfig;
  client: RepairTwilioClient;
  markTrustHubPending: () => Promise<void>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// A provider account can legitimately serve multiple agencies. Never infer a
// tenant from that account, a phone string alone or an accepted update.
export function matchesLine(
  value: unknown, account: string, sid: string, line: string,
): value is Record<string, unknown> {
  return isRecord(value) && value.account_sid === account && value.sid === sid &&
    /^PN[0-9a-f]{32}$/i.test(sid) && /^\+[1-9]\d{6,14}$/.test(line) && value.phone_number === line;
}

export function voiceOnly(value: Record<string, unknown>): boolean {
  return isRecord(value.capabilities) && value.capabilities.sms === false;
}

export function callbacksMatch(
  value: Record<string, unknown>, account: string, config: TwilioNumberConfig, includeSms: boolean,
): boolean {
  if (voiceOnly(value) === includeSms) return false;
  if (includeSms) return numberConfigMatches(value, account, config);
  return value.account_sid === account && value.voice_url === config.voiceUrl &&
    value.voice_method === config.voiceMethod && value.status_callback === config.statusCallback &&
    value.status_callback_method === config.statusCallbackMethod;
}

async function callTwilio(
  step: RepairStep,
  request: () => Promise<TwilioResponse>,
): Promise<TwilioResponse> {
  try {
    return await request();
  } catch {
    throw new RepairStepError(step, 502, "Twilio network request failed");
  }
}

function requireOk(step: RepairStep, response: TwilioResponse): void {
  if (!response.ok) {
    throw new RepairStepError(step, response.status, response.payload);
  }
}

export async function repairNumberOwnership(
  input: RepairNumberInput,
): Promise<{ status: "repaired" | "already_repaired" }> {
  const masterLookup = await callTwilio(
    "master_lookup",
    () => input.client.lookup(input.masterAccountSid, input.phoneNumberSid),
  );

  let status: "repaired" | "already_repaired" = "already_repaired";
  let source = masterLookup.payload;
  if (!masterLookup.ok) {
    if (masterLookup.status !== 404) {
      throw new RepairStepError(
        "master_lookup",
        masterLookup.status,
        masterLookup.payload,
      );
    }

    const subaccountLookup = await callTwilio(
      "subaccount_lookup",
      () => input.client.lookup(input.subaccountSid, input.phoneNumberSid),
    );
    requireOk("subaccount_lookup", subaccountLookup);
    source = subaccountLookup.payload;
  }
  const account = masterLookup.ok ? input.masterAccountSid : input.subaccountSid;
  if (!isRecord(source) || source.account_sid !== account ||
      (input.config.protected && !input.binding) ||
      (input.binding && !matchesLine(source, account, input.phoneNumberSid, input.binding.line))) {
    throw new RepairStepError(masterLookup.ok ? "master_lookup" : "subaccount_lookup",
      502, "Unexpected source account or number");
  }
  const includeSms = !voiceOnly(source);
  const change: Change | null = includeSms && input.binding && input.config.protected ? {
    ...input.binding, kind: "repair", account: input.masterAccountSid, service: null,
    phoneSid: input.phoneNumberSid, operation: input.phoneNumberSid,
  } : null;
  const protect = async (action: "prepare" | "confirm") => {
    if (!change) return;
    try {
      await protectNumber(action, change);
    } catch {
      throw new RepairStepError("protection", 503, "Incoming route needs review");
    }
  };
  // Capture must be prepared before the ownership change, not just before
  // callback configuration. A lost response leaves the reservation on hold.
  await protect("prepare");

  if (!masterLookup.ok) {
    const transfer = await callTwilio(
      "transfer",
      () =>
        input.client.transfer(
          input.subaccountSid,
          input.phoneNumberSid,
          input.masterAccountSid,
        ),
    );
    requireOk("transfer", transfer);
    status = "repaired";
  }

  const configured = await callTwilio(
    "configure",
    () =>
      input.client.configure(
        input.masterAccountSid,
        input.phoneNumberSid,
        input.config,
        includeSms,
      ),
  );
  requireOk("configure", configured);

  const verification = await callTwilio(
    "verify",
    () => input.client.lookup(input.masterAccountSid, input.phoneNumberSid),
  );
  requireOk("verify", verification);
  if (
    !isRecord(verification.payload) ||
    (input.binding && !matchesLine(verification.payload, input.masterAccountSid, input.phoneNumberSid, input.binding.line)) ||
    !callbacksMatch(
      verification.payload,
      input.masterAccountSid,
      input.config,
      includeSms,
    )
  ) {
    throw new RepairStepError(
      "verify",
      502,
      "Twilio did not retain master ownership and callback configuration",
    );
  }

  try {
    await input.markTrustHubPending();
  } catch {
    throw new RepairStepError(
      "database_update",
      500,
      "Database status update failed",
    );
  }

  await protect("confirm");
  return { status };
}
