import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { toE164Plus } from "@/utils/phoneUtils";

const contacts = z.array(z.object({
  id: z.string().uuid(),
  type: z.enum(["lead", "client", "recruit"]),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  phone: z.string().min(1),
}).transform(row => ({
  id: row.id,
  type: row.type,
  first_name: row.first_name ?? "",
  last_name: row.last_name ?? "",
  phone: row.phone,
})));

async function readVisibleContacts(args: {
  p_organization_id: string;
  p_phone: string;
  p_search?: string;
}) {
  const { data, error } = await supabase.rpc("quick_call_visible_phone_matches", args);
  if (error) throw error;
  // A scalar JSON array is one complete response, independent of PostgREST's row cap.
  // Only a successfully validated [] authorizes trying the unsaved-number path.
  return contacts.parse(data);
}

export async function lookupQuickCallContacts({ phone, organizationId }: {
  phone: string;
  organizationId: string;
}) {
  const destination = toE164Plus(phone);
  const rows = await readVisibleContacts({ p_phone: destination, p_organization_id: organizationId });
  if (rows.some(row => toE164Plus(row.phone) !== destination)) {
    throw new Error("The matching contact's number changed. Try again.");
  }
  return rows;
}

export function searchQuickCallContacts({ term, organizationId }: {
  term: string;
  organizationId: string;
}) {
  return readVisibleContacts({ p_search: term.trim(), p_phone: "", p_organization_id: organizationId });
}
