import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { pendingSmsStore, type SmsIdentityScope } from "./pendingSmsStore";
import { createManualSmsSender } from "./sendManualSms";
import { CANONICAL_SMS_COLUMNS } from "./smsSendResult";

/** Set `localStorage['af:debug:sms-timing'] = '1'` to record `af-sms:<localId>:<phase>` marks. */
const TIMING_FLAG = "af:debug:sms-timing";

function timingEnabled(): boolean {
  try {
    return localStorage.getItem(TIMING_FLAG) === "1";
  } catch {
    return false;
  }
}

/** Recheck the signed-in user's access to this contact before sending or showing a late result. */
export async function checkManualSmsAccess(scope: SmsIdentityScope): Promise<boolean> {
  if (!scope.contactId || !pendingSmsStore.isScopeCurrent(scope)) return false;
  const generation = pendingSmsStore.generation;
  try {
    const { data: auth, error: authError } = await supabase.auth.getSession();
    if (authError || !auth.session?.access_token || auth.session.user?.id !== scope.actorId ||
      pendingSmsStore.generation !== generation) return false;
    const { data, error } = await supabase.rpc("manual_sms_contact_access", {
      p_org: scope.organizationId, p_id: scope.contactId, p_type: scope.contactType,
    });
    return !error && data === true && pendingSmsStore.generation === generation && pendingSmsStore.isScopeCurrent(scope);
  } catch {
    return false;
  }
}

/** One sender for Conversations, the contact record and the dialer. */
export const manualSmsSender = createManualSmsSender({
  store: pendingSmsStore,
  checkAccess: checkManualSmsAccess,
  getSession: async () => {
    const { data, error } = await supabase.auth.getSession();
    const session = data.session;
    return !error && session?.access_token && session.user?.id
      ? { accessToken: session.access_token, userId: session.user.id }
      : null;
  },
  post: async (body, accessToken, signal) => {
    const base = import.meta.env.VITE_SUPABASE_URL as string;
    const res = await fetch(`${base}/functions/v1/twilio-sms`, {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(body),
      signal,
    });
    return { status: res.status, text: await res.text() };
  },
  readRow: async (messageId, organizationId) => {
    const { data, error } = await supabase
      .from("messages")
      .select(CANONICAL_SMS_COLUMNS)
      .eq("id", messageId)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (error) throw new Error("Saved message unavailable");
    return data;
  },
  notify: {
    error: (message) => toast.error(message),
    warning: (message) => toast.warning(message),
  },
  mark: (localId, phase) => {
    if (timingEnabled()) performance.mark(`af-sms:${localId}:${phase}`);
  },
});
