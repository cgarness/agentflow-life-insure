import type { SmsSenderNumber } from "@/lib/automation-api";
import { formatPhoneNumber } from "@/utils/phoneUtils";
import type { AutomationNode } from "../../../../supabase/functions/_shared/automations/graph";

export const SMS_SENDER_LABELS = {automatic: "Automatic", local_presence: "AI Local Presence"} as const;

/** Older SMS blocks have always used the automatic sender policy. */
export function smsSenderValue(node: AutomationNode): string {
  if (node.version < 4) return "automatic";
  const {sender_mode: mode, sender_number_id: id} = node.config;
  if (mode === "automatic" || mode === "local_presence") return mode;
  return mode === "specific" && typeof id === "string" ? id : "";
}

export function smsNumberLabel(number: SmsSenderNumber): string {
  const formatted = formatPhoneNumber(number.phone_number);
  const name = number.friendly_name?.trim();
  if (!name || name === number.phone_number || name === formatted) return formatted;
  return name + " · " + formatted;
}

export function smsSenderSummary(node: AutomationNode, numberLabels: Record<string, string>): string {
  const value = smsSenderValue(node);
  if (value === "automatic" || value === "local_presence") return SMS_SENDER_LABELS[value];
  return numberLabels[value] ?? "Selected number unavailable";
}
