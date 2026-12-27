import { useLayoutEffect, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import type { useContactFromNumber } from "@/hooks/useContactFromNumber";
import type { useContactNumberAffinity } from "@/hooks/useContactNumberAffinity";
import { useComposerDraftSink, usePendingSmsRecords, useSmsScopeEvents } from "@/hooks/usePendingSms";
import { manualSmsSender } from "@/lib/sms-send/manualSmsSender";
import { pendingSmsStore, smsScopeKey, type SmsIdentityScope } from "@/lib/sms-send/pendingSmsStore";
import { pendingView } from "@/lib/sms-send/smsDisplayMerge";
import { PendingSmsStatus } from "@/components/messaging/PendingSmsStatus";
import { MessageComposePanel } from "@/components/messaging/MessageComposePanel";

type Props = {
  numbers: ReturnType<typeof useContactNumberAffinity>;
  from: ReturnType<typeof useContactFromNumber>;
  contactId?: string;
  phone?: string;
  name: string;
  text: string;
  blockReason: string | null;
  onChannelChange: (channel: "sms" | "email") => void;
  onChange: (text: string) => void;
  onTemplates: () => void;
  onRefresh: () => void;
};

export function DialerSmsComposer({ numbers, from, contactId, phone, name, text, blockReason,
  onChannelChange, onChange, onTemplates, onRefresh }: Props) {
  const { user, profile, isImpersonating } = useAuth();
  const scope = useMemo<SmsIdentityScope | null>(() => contactId && user?.id && profile?.id === user.id &&
    profile.organization_id && !isImpersonating ? {
      organizationId: profile.organization_id, actorId: user.id, viewerId: profile.id, contactId, contactType: "lead",
    } : null, [contactId, user?.id, profile?.id, profile?.organization_id, isImpersonating]);
  const allowed = !!scope && numbers.smsAccess && numbers.contactId === contactId && numbers.type === "lead";
  useLayoutEffect(() => {
    if (!allowed && text && !numbers.isPending) onChange("");
  }, [allowed, numbers.isPending, text, onChange]);
  const key = allowed && scope ? smsScopeKey(scope) : null;
  const pending = usePendingSmsRecords(key);
  const draft = useComposerDraftSink(key, "sms", text, onChange);
  const sending = pending.some(record => record.state === "sending");
  // Only the sender's exact messages.id read can reconcile a receipt. Activities have their own IDs.
  useSmsScopeEvents(key, event => {
    if (event !== "access_lost") { onRefresh(); void numbers.refresh(); }
  });
  const send = () => {
    if (!allowed || !numbers.isSmsCurrent() || !scope || !phone || blockReason || !from.canText || !text.trim() || sending || numbers.contactId !== contactId) return;
    const result = manualSmsSender.submit({
      ...scope, to: phone, body: text.trim(), ...from.smsSelection, contactLabel: name,
      origin: { sinkId: draft.sinkId, clear: () => {
        const revision = draft.clearForSend();
        onChange("");
        return revision;
      } },
    });
    if (result.ok) from.clearReplyOnce();
  };
  if (isImpersonating) return <p className="p-3 text-xs text-muted-foreground">Read-only while viewing as another user.</p>;
  if (!contactId) return <p className="p-3 text-xs text-muted-foreground">Save or open the contact before texting.</p>;
  return <div className="mt-3 grid gap-2">
    {pending.filter(record => !record.hidden).map(record => <div key={record.localId}
      className="ml-auto max-w-full rounded-lg bg-primary/10 p-2 text-sm">
      {!record.canonical && <p className="whitespace-pre-wrap break-words">{record.snapshot.body}</p>}
      <PendingSmsStatus view={pendingView(record)} canEdit={!text}
        onEdit={id => void draft.edit(id)} onDismiss={pendingSmsStore.dismiss} />
    </div>)}
    <MessageComposePanel blockedReason={allowed ? blockReason : "Texting unavailable."} channel="sms" onChannelChange={onChannelChange}
      messageText={allowed ? text : ""} onMessageChange={allowed ? onChange : () => {}} subjectText="" onSubjectChange={() => {}}
      onOpenTemplates={allowed ? onTemplates : () => {}} onSendMessage={send}
      sendDisabled={!allowed || !!blockReason || !scope || !phone || !text.trim() || sending || !from.canText || numbers.contactId !== contactId}
      sendLoading={sending} />
  </div>;
}
