import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

const answer = z.object({
  id: z.string().uuid(),
  type: z.enum(["lead", "client", "recruit"]),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
}).transform(row => ({
  id: row.id,
  type: row.type,
  first_name: row.first_name?.trim() || "",
  last_name: row.last_name?.trim() || "",
}));

/** Display only. Never feed this agent-specific match back into call ownership or disposition. */
export function useAnsweredCallContact(
  callId: string | null,
  organizationId: string | null,
  agentId: string | null,
) {
  // A new visit owns its own result, even when returning to the same call after an identity switch.
  const visit = useMemo(() => callId && organizationId && agentId
    ? { p_call_row_id: callId, p_organization_id: organizationId, p_expected_agent: agentId }
    : null, [callId, organizationId, agentId]);
  const [match, setMatch] = useState<{ visit: typeof visit; contact: z.infer<typeof answer> } | null>(null);

  useEffect(() => {
    setMatch(null);
    if (!visit) return;
    let current = true;
    async function read() {
      try {
        const { data, error } = await supabase.rpc("get_answered_call_contact", visit);
        if (!current || error || !data) return;
        const parsed = answer.safeParse(data);
        if (parsed.success) setMatch({ visit, contact: parsed.data });
      } catch {
        // A lookup outage must leave the ordinary caller display and all call controls usable.
      }
    }
    void read();
    return () => { current = false; };
  }, [visit]);

  return visit && match?.visit === visit ? match.contact : null;
}
