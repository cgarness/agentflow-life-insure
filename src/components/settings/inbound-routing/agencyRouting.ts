import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  FALLBACK_TIER_KEYS, fallbackActionSchema, routingModeSchema,
  type InboundRoutingSettingsParsed,
} from "./inboundRoutingSchema";

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export type HoursDay = { id: string; day_of_week: number; is_open: boolean; open_time: string; close_time: string };
export type AgencyRouting = InboundRoutingSettingsParsed;
export const legacyModes = { assigned: "Assigned agent", "all-ring": "Ring all", round_robin: "Round robin" } as const;

export const defaultRouting: AgencyRouting = {
  routing_mode: "assigned", auto_create_lead: false, after_hours_sms_enabled: false,
  after_hours_sms: "Thank you for calling. We are currently closed. We will return your call during business hours.",
  voicemail_enabled: true, fallback_action: "voicemail",
  voicemail_greeting_text: "Thank you for calling. No one is available to take your call right now. Please leave a message after the tone.",
  voicemail_greeting_url: "", forwarding_number: "", inbound_fallback_chain: ["last_agent", "campaign_agents", "all_available"],
};

const legacyKeys = new Set(["routing_mode", "fallback_action", "forwarding_number", "inbound_fallback_chain"]);

function readRouting(row: Tables<"inbound_routing_settings"> | null): AgencyRouting {
  if (!row) return defaultRouting;
  const chain = row.inbound_fallback_chain;
  return {
    routing_mode: routingModeSchema.safeParse(row.routing_mode).data ?? "assigned",
    auto_create_lead: !!row.auto_create_lead, after_hours_sms_enabled: !!row.after_hours_sms_enabled,
    after_hours_sms: row.after_hours_sms?.trim() || defaultRouting.after_hours_sms,
    voicemail_enabled: row.voicemail_enabled ?? true, fallback_action: fallbackActionSchema.safeParse(row.fallback_action).data ?? "voicemail",
    voicemail_greeting_text: row.voicemail_greeting_text?.trim() || defaultRouting.voicemail_greeting_text,
    voicemail_greeting_url: row.voicemail_greeting_url ?? "", forwarding_number: row.forwarding_number ?? "",
    inbound_fallback_chain: Array.isArray(chain)
      ? [...new Set(chain.filter((key): key is typeof FALLBACK_TIER_KEYS[number] => FALLBACK_TIER_KEYS.some(tier => tier === key)))]
      : defaultRouting.inbound_fallback_chain,
  };
}

export async function loadAgencyRouting(org: string) {
  const [week, config, licenses] = await Promise.all([
    supabase.from("business_hours").select("id, day_of_week, is_open, open_time, close_time").eq("organization_id", org).order("day_of_week"),
    supabase.from("inbound_routing_settings").select("*").eq("organization_id", org).maybeSingle(),
    supabase.from("agent_state_licenses").select("id", { count: "exact", head: true }).eq("organization_id", org),
  ]);
  if (week.error || config.error) throw week.error || config.error;
  const byDay = new Map(week.data.map(row => [row.day_of_week, row]));
  if (byDay.size !== week.data.length) throw new Error("The agency has conflicting business hours.");
  const hours = DAYS.map((_, day) => {
    const row = byDay.get(day);
    if (row) return { id: row.id, day_of_week: day, is_open: row.is_open === true, open_time: row.open_time?.slice(0, 5) ?? "00:00", close_time: row.close_time?.slice(0, 5) ?? "23:59" };
    // The inbound handler treats a missing day as closed. Only a new, wholly unset schedule starts with suggested office hours.
    return { id: "new-" + day, day_of_week: day, is_open: !week.data.length && day > 0 && day < 6, open_time: "09:00", close_time: "17:00" };
  });
  return { hours, hasHours: week.data.length > 0, routing: readRouting(config.data), hasRouting: !!config.data,
    activeV2: config.data?.routing_engine === "v2", hasLicenses: licenses.error ? undefined : !!licenses.count };
}

export async function saveHours(org: string, days: HoursDay[]) {
  const writes = await Promise.all(days.map(async day => {
    if (!day.id.startsWith("new-")) return { ...day, organization_id: org };
    // A given agency/day gets the same new ID across browser sessions and ambiguous save retries.
    const input = new TextEncoder().encode("agentflow:business_hours:" + org + ":" + day.day_of_week);
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", input)).slice(0, 16);
    bytes[6] = (bytes[6] & 15) | 128; // UUIDv8 application-defined payload
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    const id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
    return { ...day, id, organization_id: org };
  }));
  const { data, error } = await supabase.from("business_hours").upsert(writes, { onConflict: "id" }).select("id");
  if (error) throw error;
  const savedIds = new Set(data?.map(row => row.id));
  if (writes.some(day => !savedIds.has(day.id))) throw new Error("The agency’s saved hours could not be confirmed.");
  return writes;
}

export async function saveHandling(org: string, next: AgencyRouting, saved: AgencyRouting, v2: boolean, exists: boolean) {
  const editable = Object.entries(next).filter(([key]) => !(v2 && legacyKeys.has(key)));
  const changes = Object.fromEntries(editable.filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(saved[key as keyof AgencyRouting])));
  const updated_at = new Date().toISOString();
  if (!exists) {
    const result = await supabase.from("inbound_routing_settings")
      .insert({ ...Object.fromEntries(editable), organization_id: org, updated_at }).select("*").maybeSingle();
    if (result.error?.code !== "23505") {
      if (result.error) throw result.error;
      if (!result.data) throw new Error("The new agency settings could not be confirmed.");
      return { routing: readRouting(result.data), activeV2: result.data.routing_engine === "v2" };
    }
    // Group provisioning or a concurrent editor can create the row while this form is open.
  }
  const { data, error } = await supabase.from("inbound_routing_settings")
    .update({ ...changes, updated_at }).eq("organization_id", org).eq("routing_engine", v2 ? "v2" : "legacy")
    .select("*").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("The agency routing configuration changed. Reopen routing to review it.");
  return { routing: readRouting(data), activeV2: data.routing_engine === "v2" };
}
