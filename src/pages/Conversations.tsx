import { useContactCommunicationChannels } from "@/hooks/useContactCommunicationChannels";
import { useContactNumberAffinity } from "@/hooks/useContactNumberAffinity";
import { ContactNumberControl } from "@/components/contacts/ContactNumberControl";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useIsMobile } from "@/hooks/use-mobile";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useTwilio } from "@/contexts/TwilioContext";
import { useBranding } from "@/contexts/BrandingContext";
import { useConversationAccess } from "@/hooks/useConversationAccess";
import { useEffectiveViewer } from "@/hooks/useEffectiveViewer";
import { useAuth } from "@/contexts/AuthContext";
import { usersSupabaseApi as usersApi } from "@/lib/supabase-users";
import { emailSupabaseApi } from "@/lib/supabase-email";
import { toE164Plus } from "@/utils/phoneUtils";
import ConversationsSidebar from "@/components/conversations/ConversationsSidebar";
import ConversationThread from "@/components/conversations/ConversationThread";
import ContactBriefView from "@/components/conversations/ContactBriefView";
import { messagesSupabaseApi, ConversationPreview, ScopedContact } from "@/lib/supabase-messages";
import {
  isValidContactId,
  resolveConversationScope,
  type ConversationScope,
} from "@/lib/conversationScope";
import { isOrganizationWideViewer, AGENT_ROLE } from "@/lib/effectiveViewer";
import { manualSmsSender } from "@/lib/sms-send/manualSmsSender";
import type { SmsIdentityScope } from "@/lib/sms-send/pendingSmsStore";
import { REFUSAL_MESSAGES, type SmsDraftOrigin } from "@/lib/sms-send/sendManualSms";

const VIEW_AS_READ_ONLY = "View As is read-only — you can't send messages as another user.";

const ConversationsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const [mobilePane, setMobilePane] = useState<"list" | "thread" | "details">("thread");
  const rawContactId = searchParams.get("contactId") || undefined;
  // A `?contactId=` is only honoured once it is (a) a real UUID and (b) proven to be inside the
  // effective viewer's scope. `?contactType=` from the URL is deliberately IGNORED — the previous
  // code cast it and defaulted to 'lead', which made an unresolved client render (and be acted on)
  // as a lead, and made ContactBriefView query the wrong table entirely.
  const deepLinkContactId = isValidContactId(rawContactId) ? rawContactId : undefined;

  // The open contact is stored WITH the viewer identity it was resolved for and matched at RENDER
  // time. Clearing it in an effect is one commit too late: on the render where "View As" swaps the
  // effective profile, the previous viewer's thread and contact pane are still mounted and get
  // painted before the effect runs.
  const [selected, setSelected] = useState<{ key: string; contact: ConversationPreview | ScopedContact } | null>(null);
  const [deepLink, setDeepLink] = useState<{ key: string; state: "idle" | "resolving" | "denied" }>({ key: "", state: "idle" });
  // EMAIL only. A manual SMS is single-flight per contact, in the shared pending-SMS store (D1).
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const { selectedCallerNumber } = useTwilio();
  const { branding } = useBranding();

  // ---- Effective viewer + scope ------------------------------------------------------------
  // Identity comes from useAuth().profile via useEffectiveViewer — NEVER useAuth().user, which is
  // always the real Super Admin while "View As" is active.
  const effective = useEffectiveViewer();
  // READS are effective-viewer scoped and stay available under "View As"; WRITES do not.
  const { isImpersonating, profile, user } = useAuth();
  const access = useConversationAccess(user?.id, effective.viewer, selected);
  const viewerKey = access.key;
  const viewer = viewerKey ? effective.viewer : null;
  const [agentScope, setAgentScope] = useState<{ key: string; ids: string[] } | null>(null);
  const [scopeError, setScopeError] = useState<string | null>(null);
  const [scopeReloadToken, setScopeReloadToken] = useState(0);
  const scopeSeqRef = useRef(0);

  const scopeKey = access.listKey ? `${access.listKey}::${scopeReloadToken}` : null;
  const orgWide = isOrganizationWideViewer(viewer);

  // Render-time identity match — nothing loaded for a previous viewer can survive into this render.
  const selectedContact = viewerKey && selected?.key === viewerKey ? selected.contact : null;
  const deepLinkState = viewerKey && deepLink.key === viewerKey ? deepLink.state : "idle";

  useEffect(() => {
    // Identity changed: invalidate the resolved id set on the SAME render, not one commit later.
    scopeSeqRef.current += 1;
    setAgentScope(null);
    setScopeError(null);
  }, [scopeKey]);

  useEffect(() => {
    if (!viewer || !scopeKey || orgWide) return;
    const seq = (scopeSeqRef.current += 1);

    // The requirement is "Agent: own contacts/conversations", so an Agent is pinned to themselves
    // rather than inheriting getAgentScopeIds' self-plus-descendants contract. For an Agent with
    // no downline the two are identical; this only bites a mis-configured hierarchy.
    if (viewer.role === AGENT_ROLE) {
      setAgentScope({ key: scopeKey, ids: [viewer.viewerId] });
      return;
    }

    usersApi
      .getAgentScopeIds({ viewerId: viewer.viewerId, organizationId: viewer.organizationId })
      .then((ids) => {
        if (scopeSeqRef.current !== seq) return;
        setAgentScope({ key: scopeKey, ids });
      })
      .catch((e) => {
        if (scopeSeqRef.current !== seq) return;
        console.error("[Conversations] agent scope traversal failed:", e);
        // Fail closed: zero rows, surfaced as a recoverable error. NEVER an org-wide fallback.
        setAgentScope({ key: scopeKey, ids: [] });
        setScopeError("Couldn't determine which conversations you can see. Please retry.");
      });
  }, [viewer, scopeKey, orgWide]);

  const resolvedAgentIds = scopeKey && agentScope?.key === scopeKey ? agentScope.ids : null;

  // MEMOIZED deliberately. `resolveConversationScope` builds a fresh object, and `scope` is a
  // dependency of the sidebar's load callback and of its realtime-subscription effect, so an
  // unstable identity re-fetches the whole list and tears down/rebuilds the realtime channel on
  // every page re-render — opening a conversation, resolving a deep link, and so on.
  //
  // To be precise: this is BOUNDED redundant work, not an infinite loop. Sidebar-internal state
  // re-renders the sidebar, not this page, so it cannot feed itself; only page-level state changes
  // rebuild `scope`. Still real churn on every click, hence the memo.
  const scope: ConversationScope | null = React.useMemo(
    () => resolveConversationScope(viewer, orgWide ? null : resolvedAgentIds),
    [viewer, orgWide, resolvedAgentIds],
  );

  const retryScope = useCallback(() => setScopeReloadToken((t) => t + 1), []);

  // The SMS identity: the REAL actor sending as themselves, never under View As.
  const smsScope = React.useMemo<SmsIdentityScope | null>(() => {
    if (!selectedContact || isImpersonating || !user?.id || profile?.id !== user.id || !profile.organization_id) return null;
    return {
      organizationId: profile.organization_id,
      actorId: user.id,
      viewerId: profile.id,
      contactType: selectedContact.contact_type,
      contactId: selectedContact.contact_id,
    };
  }, [selectedContact, isImpersonating, user?.id, profile?.id, profile?.organization_id]);

  const channels = useContactCommunicationChannels(smsScope?.actorId, smsScope?.organizationId,
    selectedContact?.contact_type, selectedContact?.contact_id, selectedContact?.contact_phone, selectedContact?.contact_email);
  const contactNumbers = useContactNumberAffinity(selectedContact?.contact_id, selectedContact?.contact_type, undefined, selectedContact?.contact_phone);

  // ---- Deep link validation ----------------------------------------------------------------
  // A viewer change needs no clearing effect: `selectedContact` and `deepLinkState` above stop
  // matching the new `viewerKey` on the very render the identity changes.
  useEffect(() => {
    if (!deepLinkContactId || !scope || !viewerKey) return;
    // Already resolved for THIS viewer from a sidebar click — nothing to validate.
    if (selectedContact?.contact_id === deepLinkContactId) return;

    let cancelled = false;
    const keyAtStart = viewerKey;
    setMobilePane("thread");
    setDeepLink({ key: keyAtStart, state: "resolving" });
    messagesSupabaseApi
      .resolveScopedContact(deepLinkContactId, scope)
      .then((hit) => {
        if (cancelled) return;
        if (!hit) {
          // Out of scope, or gone. Show nothing rather than guessing a type.
          setSelected(null);
          setDeepLink({ key: keyAtStart, state: "denied" });
          return;
        }
        setSelected({ key: keyAtStart, contact: hit });
        setDeepLink({ key: keyAtStart, state: "idle" });
      })
      .catch((e) => {
        if (cancelled) return;
        console.error("[Conversations] deep-link resolution failed:", e);
        setSelected(null);
        setDeepLink({ key: keyAtStart, state: "denied" });
      });
    return () => { cancelled = true; };
  }, [deepLinkContactId, scope, viewerKey, selectedContact?.contact_id]);

  const handleSelectContact = (convo: ConversationPreview) => {
    if (!viewerKey) return;
    setMobilePane("thread");
    setSelected({ key: viewerKey, contact: convo });
    setDeepLink({ key: viewerKey, state: "idle" });
    setSearchParams({
      contactId: convo.contact_id,
      contactType: convo.contact_type,
    });
  };

  /**
   * Start one manual SMS. Synchronous: no credential is read here, so the pending bubble renders
   * from the same click. "View As" is refused FIRST, for the reason given in `handleSendMessage`.
   * `true` means the send started (the composer was cleared through `origin`), not that it was sent.
   */
  const handleSubmitSms = (text: string, origin: SmsDraftOrigin): boolean => {
    if (!selectedContact || !text.trim()) return false;
    if (isImpersonating) {
      toast.error(VIEW_AS_READ_ONLY);
      return false;
    }
    if (!selectedContact.contact_phone) {
      toast.error("This contact has no phone number.");
      return false;
    }
    if (!smsScope || smsScope.contactId !== selectedContact.contact_id || smsScope.contactType !== selectedContact.contact_type || !contactNumbers.isSmsCurrent()) {
      toast.error(REFUSAL_MESSAGES.authority);
      return false;
    }
    if (!contactNumbers.canText) { toast.error("Review the contact’s texting number before sending."); return false; }
    const started = manualSmsSender.submit({
      ...smsScope,
      to: toE164Plus(selectedContact.contact_phone),
      body: text,
      senderPreference: contactNumbers.sender?.number ?? (selectedCallerNumber ? toE164Plus(selectedCallerNumber) : null),
      expectedSenderId: contactNumbers.sender?.id ?? null,
      overrideSenderId: contactNumbers.override?.id ?? null,
      contactLabel: selectedContact.contact_name || null,
      origin,
    });
    if (started.ok) contactNumbers.chooseOneText(null);
    return "localId" in started;
  };

  /**
   * Send one EMAIL and report whether it actually went out.
   *
   * The boolean is the contract, not a convenience. Every failure below used to `return` or be
   * swallowed by the `catch`, and the function resolved exactly as a success did — so
   * `ConversationThread` cleared the composer and the user's text was gone with nothing to retry.
   * `true` is returned ONLY after a confirmed provider success. SMS never comes through here.
   */
  const handleSendMessage = async (text: string, channel: "sms" | "email", subject?: string): Promise<boolean> => {
    if (!selectedContact || !text.trim() || sendingRef.current) return false;

    /**
     * "View As" IS READ-ONLY, and this refusal comes FIRST — before the session, the mailbox and
     * the caller ID are read.
     *
     * Every credential this function needs belongs to the REAL operator, not to the agent being
     * viewed: `supabase.auth.getSession()` returns the operator's token, `getMyConnections()`
     * returns the operator's mailboxes, and `selectedCallerNumber` is whatever number the operator
     * last picked in their own dialer. Sending would deliver a message from the operator's address
     * or phone number to a contact that belongs to the viewed agent — attributed to neither of
     * them coherently, invisible in the viewed agent's own history, and impossible for the
     * recipient to interpret.
     *
     * Placing this above the reads is the point. A guard after them would still have fetched the
     * operator's connected mailboxes while impersonating somebody else.
     */
    if (isImpersonating) {
      toast.error(VIEW_AS_READ_ONLY);
      return false;
    }
    if (channel !== "email") return false;

    sendingRef.current = true;
    setSending(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast.error("Session expired. Please log in again.");
        return false;
      }

      const contactEmail = selectedContact.contact_email;
      if (!contactEmail) {
        toast.error("This contact has no email address.");
        return false;
      }

      // Fetch first connected email if not already present
      const connections = await emailSupabaseApi.getMyConnections();
      const connection = connections.find(c => c.status === 'connected');

      if (!connection) {
        toast.error("No connected email found. Go to Settings > Email Setup.");
        return false;
      }

      const res = await emailSupabaseApi.sendContactEmail({
        contact_id: selectedContact.contact_id,
        to_email: contactEmail,
        subject: subject || `Message from AgentFlow`,
        body_text: text,
        connection_id: connection.id,
        from_email: connection.provider_account_email,
        contact_type: selectedContact.contact_type
      });

      if (!res.success) throw new Error(res.error || "Failed to send email");
      toast.success("Email sent");
      return true;
    } catch (err: unknown) {
      // A non-Error throw has no `.message`, and `toast.error(undefined)` tells the user nothing at
      // all — the one thing a failed send must not do now that it also keeps their draft.
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't send the message.");
      return false;
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  // Keep each pane mounted so switching between them preserves the draft and scroll position.
  const showList = mobilePane === "list" || (!selectedContact && deepLinkState !== "denied");
  return (
    <div className={cn("flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background md:flex-row", access.masked && "invisible")}>
      <div className={cn("md:contents", showList ? "contents" : "hidden")}>
        <ConversationsSidebar
          activityKey={access.activityKey}
          selectedContactId={selectedContact?.contact_id}
          onSelectContact={handleSelectContact}
          scope={scope}
          scopeKey={scopeKey}
          scopeError={access.error ?? scopeError}
          onRetryScope={access.error ? access.retry : retryScope}
        />
      </div>
      {isMobile && !showList && (
        <div className="flex shrink-0 items-center gap-2 border-b bg-card p-1 md:hidden">
          <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label="Back to conversations" onClick={() => setMobilePane("list")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          {selectedContact && <>
            <span className="flex-1 truncate text-sm font-semibold">{selectedContact.contact_name}</span>
            <Button variant="ghost" className="h-11" onClick={() => setMobilePane(mobilePane === "details" ? "thread" : "details")}>
              {mobilePane === "details" ? "Messages" : "Details"}
            </Button>
          </>}
        </div>
      )}

      {deepLinkState === "denied" ? (
        <div className={cn("flex-1 flex flex-col items-center justify-center text-center p-12 bg-accent/5", showList && "max-md:hidden")}>
          <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center text-muted-foreground/40 mb-6">
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Conversation not available</h2>
          <p className="text-muted-foreground max-w-sm mx-auto">
            This contact isn't in your conversations, or it no longer exists.
          </p>
        </div>
      ) : selectedContact ? (
        <>
          <div className={cn("md:contents", mobilePane === "thread" ? "contents" : "hidden")}>
            <ConversationThread
              accessKey={access.listKey}
              activityKey={access.activityKey}
              key={JSON.stringify([viewerKey, selectedContact.contact_type])}
              contactId={selectedContact.contact_id}
              contactName={selectedContact.contact_name}
              // The RESOLVED type, from the table the contact was actually found in — never the URL.
              contactType={selectedContact.contact_type}
              templateMergeInput={{
                contact: {
                  id: selectedContact.contact_id,
                  first_name: selectedContact.contact_first_name,
                  last_name: selectedContact.contact_last_name,
                  phone: selectedContact.contact_phone,
                  email: selectedContact.contact_email,
                },
                agentFirstName: profile?.first_name,
                agentLastName: profile?.last_name,
                agentPhone: profile?.phone,
                agentEmail: profile?.email,
                agencyName: branding.companyName,
              }}
              onSendMessage={handleSendMessage}
              numberControl={<ContactNumberControl model={contactNumbers} phone={selectedContact.contact_phone} name={selectedContact.contact_name} />}
              smsReady={contactNumbers.canText}
              onSubmitSms={handleSubmitSms}
              smsScope={contactNumbers.smsAccess ? smsScope : null}
              smsHidden={!!isImpersonating || !contactNumbers.smsAccess}
              channelBlocks={channels}
              sending={sending}
              readOnly={isImpersonating}
            />
          </div>
          <div className={cn("md:contents", mobilePane === "details" ? "flex min-h-0 flex-1 max-md:[&>div]:w-full" : "hidden")}>
            <ContactBriefView
              contactId={selectedContact.contact_id}
              contactType={selectedContact.contact_type}
            />
          </div>
        </>
      ) : (
        <div className="hidden flex-1 flex-col items-center justify-center text-center p-12 bg-accent/5 md:flex">
          <div className="w-20 h-20 rounded-full bg-primary/5 flex items-center justify-center text-primary/30 mb-6">
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-foreground">Select a conversation</h2>
        </div>
      )}
    </div>
  );
};

export default ConversationsPage;
