import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export const agreementVersion = "2026-11-28.1";
export const agreementText = "I agree to the AgentFlow Communications Terms. For every lead I contact through AgentFlow, personally or through automations, I confirm that I have the permission required for the channel and purpose of that contact, including written consent when required. I will keep proof of permission, provide it on request, honor opt-outs and Do Not Call requests, and follow applicable laws and provider rules for email, text messages, and phone calls.";

const statusSchema = z.object({
  actor_id: z.string().uuid(),
  organization_id: z.string().uuid().nullable(),
  version: z.literal(agreementVersion),
  terms_text: z.literal(agreementText),
  inactive: z.boolean(),
  refresh_required: z.boolean(),
  accepted: z.boolean(),
  accepted_at: z.string().datetime({ offset: true }).nullable(),
}).refine((row) => row.accepted === (row.accepted_at !== null));

export type CommunicationsAgreement = z.infer<typeof statusSchema> & { organization_id: string };

export class InactiveCommunicationsAccount extends Error {}
export class AgreementTemporarilyUnavailable extends Error {}

function readStatus(data: unknown, actor: string): CommunicationsAgreement {
  const parsed = statusSchema.safeParse(data);
  if (!parsed.success || parsed.data.actor_id !== actor) {
    throw new Error("Agreement unavailable for this account.");
  }
  if (parsed.data.inactive) throw new InactiveCommunicationsAccount();
  if (!parsed.data.organization_id) throw new Error("Your agency is unavailable.");
  return { ...parsed.data, organization_id: parsed.data.organization_id };
}

export async function getAgreement(actor: string) {
  const { data, error, status } = await supabase.rpc("get_my_communications_agreement");
  if (error) {
    if ([0, 429, 502, 503, 504].includes(status)) throw new AgreementTemporarilyUnavailable();
    throw error;
  }
  return readStatus(data, actor);
}

export async function acceptAgreement(shown: CommunicationsAgreement) {
  const { data, error } = await supabase.rpc("accept_communications_agreement", {
    p_version: shown.version,
    p_expected_actor: shown.actor_id,
    p_expected_organization: shown.organization_id,
  });
  if (error) throw error;
  const saved = readStatus(data, shown.actor_id);
  if (saved.organization_id !== shown.organization_id || !saved.accepted) {
    throw new Error("Agreement confirmation is unavailable.");
  }
  return saved;
}
