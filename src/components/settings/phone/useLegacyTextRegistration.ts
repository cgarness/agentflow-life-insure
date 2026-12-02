import { useEffect, useReducer } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { isTollFreeNumber, type PurchaseScope } from "@/lib/phone-number-purchase";
import { toE164Plus } from "@/utils/phoneUtils";
import { campaignApproved } from "./a2p/types";
import type { PhoneNumberRow } from "./NumberManagementSection";
import type { NumberSetupRow } from "./useNumberSetupStatus";

type Line = Pick<PhoneNumberRow, "id" | "phone_number" | "status" | "assignment_type" | "inbounds_only">;
type Candidate = { id: string; phone: string };
const day = 24 * 60 * 60 * 1000;
const overviewSchema = z.object({
  account_enabled: z.boolean(),
  sms_enforced: z.boolean(),
  registration: z.object({
    brand_status: z.string(), identity_status: z.string().nullable(), campaign_status: z.string(), is_test: z.boolean(),
    last_synced_at: z.string().nullable(), sync_error: z.string().nullable(), operation_pending: z.boolean(),
  }).nullable(),
  phones: z.array(z.object({ id: z.string(), phone_number: z.string(), status: z.string(), assignment_type: z.string().nullable() })),
  numbers: z.array(z.object({
    phone_number_id: z.string(), status: z.string(), pool_member: z.boolean(), checked_at: z.string().nullable(),
    event_at: z.string().nullable(), failure_reason: z.string().nullable(),
  })),
});

// A provider registration event may be old. Both the agency and the individual sender
// must have been checked within the same freshness window used by number setup.
export function confirmedLegacyRegistrations(raw: unknown, candidates: Candidate[], now: number) {
  const data = overviewSchema.parse(raw);
  const reg = data.registration;
  const evidence: { id: string; expires: number }[] = [];
  if (!reg || !campaignApproved(reg) || reg.sync_error !== null || reg.operation_pending ||
      !data.account_enabled || !data.sms_enforced) return evidence;
  const synced = Date.parse(reg.last_synced_at ?? "");
  if (!(synced <= now && synced + day > now)) return evidence;

  const phones = new Map(data.phones.map(phone => [phone.id, phone]));
  const registrations = new Map(data.numbers.map(row => [row.phone_number_id, row]));
  if (phones.size !== data.phones.length || registrations.size !== data.numbers.length) return evidence;
  for (const candidate of candidates) {
    const phone = phones.get(candidate.id), row = registrations.get(candidate.id);
    if (!phone || phone.status.toLowerCase() !== "active" || phone.assignment_type !== "agency" ||
        toE164Plus(phone.phone_number) !== candidate.phone || row?.status !== "registered" ||
        !row.pool_member || row.failure_reason) continue;
    const event = Date.parse(row.event_at ?? ""), checked = Date.parse(row.checked_at ?? "");
    const expires = Math.min(synced, checked) + day;
    if (event <= now && checked <= now && expires > now) evidence.push({ id: candidate.id, expires });
  }
  return evidence;
}

export function useLegacyTextRegistration(scope: PurchaseScope | null, numbers: readonly Line[], setupRows?: ReadonlyMap<string, NumberSetupRow>) {
  const candidates = setupRows ? numbers.flatMap(number => {
    const phone = toE164Plus(number.phone_number);
    if (setupRows.has(number.id) || number.status?.toLowerCase() !== "active" || number.assignment_type !== "agency" ||
        number.inbounds_only || !/^\+1\d{10}$/.test(phone) || isTollFreeNumber(phone)) return [];
    return [{ id: number.id, phone }];
  }).sort((a, b) => a.id.localeCompare(b.id)) : [];
  const enabled = !!scope && candidates.length > 0;
  const query = useQuery({
    queryKey: ["legacy-text-registration", scope?.actor_id, scope?.organization_id, candidates],
    enabled, gcTime: 0, retry: false, refetchInterval: 60_000,
    queryFn: async ({ signal }) => {
      if (!scope || !candidates.length) throw new Error("Agency access required.");
      // Overview only reads the agency's existing evidence. The separate refresh action contacts the provider.
      const result = await supabase.functions.invoke("a2p-registration", { body: { action: "overview", ...scope }, signal });
      if (result.error) throw result.error;
      return confirmedLegacyRegistrations(result.data, candidates, Date.now());
    },
  });
  const [, updateClock] = useReducer((tick: number) => tick + 1, 0);
  const now = Date.now();
  const current = enabled && !query.isError ? query.data?.filter(entry => entry.expires > now) ?? [] : [];
  const nextExpiry = current.reduce((first, entry) => Math.min(first, entry.expires), Infinity);
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timer = window.setTimeout(updateClock, Math.max(0, nextExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [nextExpiry]);
  return new Set(current.map(entry => entry.id));
}
