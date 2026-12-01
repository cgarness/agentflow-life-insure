import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sweepAutomationWork } from "../_shared/automations/runtime.ts";
import { dispatchChannel } from "../_shared/automations/channel.ts";
import { handleOrganizationTick } from "./handler.ts";

Deno.serve(req => handleOrganizationTick(req, Deno.env.get("WORKFLOW_INTERNAL_SECRET") ?? "", organizationId => {
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
  return sweepAutomationWork(db, dispatchChannel, organizationId);
}));
