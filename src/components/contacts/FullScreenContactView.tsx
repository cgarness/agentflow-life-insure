import { useContactNumberAffinity } from "@/hooks/useContactNumberAffinity";
import { ContactNumberControl } from "./ContactNumberControl";
import { useContactFromNumber } from "@/hooks/useContactFromNumber";
import { ContactFromNumberControl, type FromNumberLabel } from "./ContactFromNumberControl";
import { useScopedDraft } from "@/hooks/useScopedDraft";
import { useIsMobile } from "@/hooks/use-mobile";
import { useComposerDraftSink, useMarkObserved, usePendingSmsRecords, useSmsScopeEvents } from "@/hooks/usePendingSms";
import { manualSmsSender } from "@/lib/sms-send/manualSmsSender";
import { pendingSmsStore, smsScopeKey, type SmsIdentityScope } from "@/lib/sms-send/pendingSmsStore";
import { REFUSAL_MESSAGES } from "@/lib/sms-send/sendManualSms";
import { mergeTimelineItems } from "@/lib/sms-send/smsDisplayMerge";
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from "react";
import { X, Phone, Calendar, Pencil, Trash2, ArrowLeft, Clock, Pin, FileText, ChevronDown, Save, Clipboard, AlertTriangle, Plus } from "lucide-react";
import { ContactLocalTime } from "@/components/shared/ContactLocalTime";
import { LeadStatus, ContactNote, PipelineStage } from "@/lib/types";
import { notesSupabaseApi } from "@/lib/supabase-notes";
import { useContactHistory } from "@/hooks/useContactHistory";
import { AutomationAccessGate } from "@/components/workflows/AutomationAccessGate";
import { AutomationActivity } from "@/components/workflows/AutomationActivity";
import { ContactActivityTimeline } from "./activity/ContactActivityTimeline";
import { pipelineSupabaseApi, customFieldsSupabaseApi, leadSourcesSupabaseApi } from "@/lib/supabase-settings";
import { computeMissingRequired, type RequiredContactType } from "@/lib/contactRequiredFields";
import { buildContactDetailFields, formatDetailValue, isPopulatedDetailValue, missingRequiredCustomDetails, type ContactDetailField } from "@/lib/contact-detail-fields";
import { isContactSaveRefusedError } from "@/lib/contactSavePolicy";
import { LeadSource, CustomField } from "@/lib/types";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import AppointmentModal from "@/components/calendar/AppointmentModal";
import ConvertLeadModal from "@/components/contacts/ConvertLeadModal";
import RecordPolicyModal from "@/components/contacts/RecordPolicyModal";
import { ClientPolicies } from "@/components/contacts/ClientPolicies";
import { ClientLeadHistory } from "@/components/contacts/ClientLeadHistory";
import { clientDobEditor, formatSpouseInfo, isEditableSpouseInfo, omitUnchangedPersonFields, optionsWithCurrent, validateChangedClientPersonFields } from "@/lib/clientLeadDetails";
import { hasClientPolicyEvidence } from "@/lib/policyIdentity";
import { useCalendar } from "@/contexts/CalendarContext";
import { supabase } from "@/integrations/supabase/client";
import { useSidebarContext } from "@/contexts/SidebarContext";
import { cn, getStatusColorStyle } from "@/lib/utils";
import { useOrganization } from "@/hooks/useOrganization";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/contexts/AuthContext";
import { usePolicyIssuanceAvailable } from "@/hooks/usePolicyIssuanceAvailable";
import { useEffectiveViewer } from "@/hooks/useEffectiveViewer";
import { useContactAssigneeOptions } from "@/hooks/useContactAssigneeOptions";
import AddToCampaignModal from "@/components/contacts/AddToCampaignModal";
import { formatPhoneNumber, normalizePhoneNumber, toE164Plus } from "@/utils/phoneUtils";
import { PhoneInput } from "@/components/shared/PhoneInput";
import { DateInput } from "@/components/shared/DateInput";
import { calculateAge } from "@/utils/dateUtils";
import { formatDOB } from "@/utils/dobUtils";
import { useBranding } from "@/contexts/BrandingContext";
import { formatStateToAbbreviation } from "@/utils/stateUtils";
import { emailSupabaseApi, type UserEmailConnection } from "@/lib/supabase-email";
import { dispositionsSupabaseApi } from "@/lib/supabase-dispositions";
import { normalizeDispositionValue } from "@/lib/supabase-contacts";
import { useContactCommunicationChannels } from "@/hooks/useContactCommunicationChannels";
import { ContactOptOutControl } from "@/components/contacts/ContactOptOutControl";
import { MessageComposePanel } from "@/components/messaging/MessageComposePanel";
import { PendingSmsStatus } from "@/components/messaging/PendingSmsStatus";
import {
  CONTACT_FIELD_LAYOUT_KEY,
  getDefaultFieldOrder,
  resolveFieldOrder,
  type ContactType,
} from "@/lib/contactFieldLayout";
import { MessageTemplatesPickerModal } from "@/components/messaging/MessageTemplatesPickerModal";
import type { MessageTemplateMergeInput } from "@/lib/messageTemplateMerge";
import { dispatchQuickCall } from "@/lib/quick-call";
import { contactDisplayName } from "@/lib/contact-name";
import { PAYMENT_FREQUENCIES, PAYMENT_FREQUENCY_LABELS, formatPaymentFrequency } from "@/lib/policyPaymentFields";
import { TasksPanel } from "./TasksPanel";
import { ContactFollowUpsCard } from "@/components/contacts/followups/ContactFollowUpsCard";
import { ConversationTimeline } from "./conversation-history/ConversationTimeline";
import {
  type ConversationFilter,
} from "./conversation-history/conversationTypes";

function parseUserContactFieldOrder(contactLayoutBlob: unknown, t: ContactType): string[] | undefined {
  if (!contactLayoutBlob || typeof contactLayoutBlob !== "object" || Array.isArray(contactLayoutBlob)) {
    return undefined;
  }
  const arr = (contactLayoutBlob as Record<string, unknown>)[t];
  if (!Array.isArray(arr) || arr.length === 0 || !arr.every((x) => typeof x === "string")) return undefined;
  return arr as string[];
}

const US_STATES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD",
  "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC",
  "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
];

const allStatuses: LeadStatus[] = ["New", "Contacted", "Interested", "Follow Up", "Hot", "Not Interested", "Closed Won", "Closed Lost"];
// Fallbacks will be replaced by database data
const initialLeadSources = ["Facebook Ads", "Google Ads", "Direct Mail", "Referral", "Webinar", "Cold Call", "TV Ad", "Radio Ad", "Other"];
const bestTimes = ["Morning 8am-12pm", "Afternoon 12pm-5pm", "Evening 5pm-8pm", "Anytime"];
const recruitStatuses = ["Prospect", "Contacted", "Interview", "Licensed", "Active"];
const policyTypes = ["Term", "Whole Life", "IUL", "Final Expense"];

const fallbackStatusStyles: Record<string, string> = {
  New: "#3B82F6",
  "New Lead": "#3B82F6",
  "Attempted Contact": "#F97316",
  Contacted: "#EAB308",
  Interested: "#16A34A",
  "Follow Up": "#9333EA",
  Hot: "#EA580C",
  "Not Interested": "#DC2626",
  "Closed Won": "#22C55E",
  "Closed Lost": "#EF4444",
  "Appointment Set": "#8B5CF6",
  "APPPINTMENT SET": "#8B5CF6",
  Prospect: "#6B7280",
  "New Recruit": "#3B82F6",
  "In Training": "#F97316",
  Interview: "#CA8A04",
  Licensed: "#9333EA",
  "Licensed & Onboarding": "#22C55E",
  Active: "#16A34A",
  Inactive: "#6B7280",
  "Call Back": "#CA8A04",
  "No Answer": "#6B7280",
  "Left Voicemail": "#6B7280",
  "Not Available": "#6B7280",
  DNC: "#DC2626",
};

const normalizeStatusDisplay = (status: string) => {
  if (!status) return "";
  // Fix the common typo APPPINTMENT -> Appointment
  return status.replace(/AP+PINTMENT/i, "Appointment");
};

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs > 1 ? "s" : ""} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

const activityDotColor = (type: string) => {
  switch (type) {
    case "call": return "bg-blue-500";
    case "note": return "bg-gray-500";
    case "status": return "bg-blue-500";
    case "appointment": return "bg-purple-500";
    case "import": return "bg-gray-500";
    case "convert": return "bg-green-500";
    case "delete": return "bg-red-500";
    case "pin": return "bg-yellow-500";
    case "merge": return "bg-gray-500";
    default: return "bg-blue-500";
  }
};

const formatName = (name: string) => {
  if (!name) return '';
  return name.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
};

const CopyField: React.FC<{ value?: unknown }> = ({ value }) => {
  if (!isPopulatedDetailValue(value)) return <span className="text-muted-foreground italic text-xs">—</span>;
  const display = formatDetailValue(value);
  return (
    <div className="flex items-center justify-between group w-full min-w-0">
      <span className="text-foreground font-semibold text-xs leading-snug break-all mr-1" title={display}>{display}</span>
      <button
        onClick={() => { navigator.clipboard.writeText(display); toast.success("Copied to clipboard"); }}
        className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground shrink-0"
      >
        <Clipboard className="w-3 h-3" />
      </button>
    </div>
  );
};

interface FullScreenContactViewProps {
  contact: any; // Allow lead/client/recruit polymorphic type
  type: ContactType;
  onClose: () => void;
  onUpdate: (id: string, data: any) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onConvert?: (clientId: string) => void;
}

const FullScreenContactView: React.FC<FullScreenContactViewProps> = ({
  contact,
  type,
  onClose,
  onUpdate,
  onDelete,
  onConvert,
}) => {
  const { collapsed } = useSidebarContext();
  const { organizationId } = useOrganization();
  const { addAppointment } = useCalendar();
  const { profile, user, isImpersonating } = useAuth();
  const phonePan = usePolicyIssuanceAvailable(profile?.organization_id);
  const isMobile = useIsMobile();
  const { viewer } = useEffectiveViewer();
  const { formatDate, formatDateTime, branding } = useBranding();
  // Contacts Build 5: gate edit/delete by the Contacts catalog. Conversion stays ungated.
  const { hasContactsPermission } = usePermissions();
  const contactPermBase = type === "client" ? "clients" : type === "recruit" ? "recruits" : "leads";
  const canEditContact = hasContactsPermission(`contacts.${contactPermBase}.edit`);
  const canDeleteContact = hasContactsPermission(`contacts.${contactPermBase}.delete`);
  const [showAppt, setShowAppt] = useState(false);
  // Bumped after this page's own appointment write so the Follow-ups card refetches.
  const [followUpsRefreshKey, setFollowUpsRefreshKey] = useState(0);
  const [showConvert, setShowConvert] = useState(false);
  const [showRecordPolicy, setShowRecordPolicy] = useState(false);
  const [rightTab, setRightTab] = useState<"Activity" | "Notes" | "Campaigns" | "Tasks">("Activity");
  
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [hasChanges, setHasChanges] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  
  const [localNotes, setLocalNotes] = useState<ContactNote[]>([]);
  const [newNote, setNewNote] = useState("");
  const [pinNewNote, setPinNewNote] = useState(false);
  const [noteError, setNoteError] = useState("");
  const [deleteNoteId, setDeleteNoteId] = useState<string | null>(null);
  
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [addToCampaignOpen, setAddToCampaignOpen] = useState(false);
  
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [localStatus, setLocalStatus] = useState<string>(contact?.status || "");
  const statusDropdownRef = useRef<HTMLDivElement>(null);
  
  const [pipelineStages, setPipelineStages] = useState<PipelineStage[]>([]);
  const [leadSources, setLeadSources] = useState<string[]>(initialLeadSources);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [requiredFieldsSetting, setRequiredFieldsSetting] = useState<Record<string, boolean> | null>(null);
  const [fieldOrder, setFieldOrder] = useState<string[]>(() => getDefaultFieldOrder(type));
  const fieldScope = JSON.stringify([organizationId, user?.id, profile?.id, type, contact?.id]);
  const [loadedFieldScope, setLoadedFieldScope] = useState<string | null>(null);
  const fieldScopeRef = useRef(fieldScope);
  fieldScopeRef.current = fieldScope;
  const fieldsReady = !!organizationId && loadedFieldScope === fieldScope;
  const detailFields = useMemo(() => buildContactDetailFields({
    type, order: fieldsReady ? fieldOrder : getDefaultFieldOrder(type),
    definitions: fieldsReady ? customFields : [], values: editForm.customFields, entity: editForm,
  }), [type, fieldsReady, fieldOrder, customFields, editForm]);

  const { agents, rosterLoaded, assigneeOptions } = useContactAssigneeOptions({
    contactId: contact?.id, currentAssigneeId: contact?.assignedAgentId, organizationId, viewer, selfId: profile?.id,
  });
  const [coreLoading, setCoreLoading] = useState(true);
  const [numberInventory, setNumberInventory] = useState<{ scope: string; options: FromNumberLabel[] } | null>(null);
  const [fromNumber, setFromNumber] = useState<string>("");
  const AGENT_NAME = profile ? `${profile.first_name} ${profile.last_name}`.trim() : "";
  // No "u1" fallback: when the profile isn't loaded, agent id is null and mutating actions are blocked.
  const AGENT_ID = profile?.id ?? null;
  const [lastUpdated, setLastUpdated] = useState<string>(new Date().toISOString());

  // Conversations — typed timeline items + canonical filter ids (never display labels).

  const [convoFilter, setConvoFilter] = useState<ConversationFilter>("all");
  const history = useContactHistory(
    contact?.id && organizationId && user?.id && !isImpersonating
      ? { contactId: contact.id, contactType: type, organizationId, viewerId: user.id } : null,
    convoFilter, rightTab === "Activity",
  );
  const convoItems = useMemo(() => [...history.conversation.items].reverse(), [history.conversation.items]);
  const convoLoading = history.conversation.loading;
  const convoLoadError = !!history.conversation.error;
  // Agency disposition colors (normalized name → hex) for call badges; org-scoped, refreshed per load.
  const [dispositionColors, setDispositionColors] = useState<Record<string, string>>({});
  const [composeTab, setComposeTab] = useState<"SMS" | "Email">("SMS");
  const [draftText, setComposeText] = useScopedDraft(fieldScope);
  const [mobilePane, setMobilePane] = useState<{ scope: string; pane: "Details" | "Messages" | "Follow-ups" }>();
  const activePane = mobilePane?.scope === fieldScope ? mobilePane.pane : "Messages";

  const [emailSubject, setEmailSubject] = useScopedDraft(fieldScope);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [emailConnections, setEmailConnections] = useState<UserEmailConnection[]>([]);
  const [selectedEmailConnectionId, setSelectedEmailConnectionId] = useState("");
  // EMAIL only. A manual SMS is single-flight per contact, in the shared pending-SMS store (D1).
  const [messageSending, setMessageSending] = useState(false);
  const messageSendingRef = useRef(false);

  // Manual SMS: this tab's pending sends for the REAL actor on this contact (none under View As).
  const smsScope = useMemo<SmsIdentityScope | null>(() => (
    contact?.id && user?.id && profile?.id === user.id && profile.organization_id && !isImpersonating
      ? { organizationId: profile.organization_id, actorId: user.id, viewerId: profile.id, contactType: type, contactId: contact.id }
      : null
  ), [contact?.id, user?.id, profile?.id, profile?.organization_id, isImpersonating, type]);
  const channels = useContactCommunicationChannels(isImpersonating ? undefined : user?.id, organizationId, type, contact?.id, contact?.phone, contact?.email);
  const composeBlocked = channels[composeTab === "SMS" ? "sms" : "email"];
  const contactNumbers = useContactNumberAffinity(contact?.id, type, undefined, contact?.phone);
  const contactFrom = useContactFromNumber({ model: contactNumbers, phone: contact?.phone,
    canAssign: canEditContact, legacyNumber: fromNumber });
  const smsHidden = !!isImpersonating || !contactNumbers.smsAccess;
  const hideDraft = composeTab === "SMS" && smsHidden;
  const composeText = hideDraft ? "" : draftText;
  useLayoutEffect(() => {
    if (hideDraft && draftText) setComposeText("");
    if (hideDraft) setShowTemplatesModal(false);
  }, [hideDraft, draftText, setComposeText]);
  const smsKey = contactNumbers.smsAccess && smsScope ? smsScopeKey(smsScope) : null;
  const smsRecords = usePendingSmsRecords(smsKey);
  const smsInFlight = smsRecords.some((r) => r.state === "sending");
  const smsDraft = useComposerDraftSink(smsKey, composeTab === "SMS" ? "sms" : "email", composeText, setComposeText);
  const timeline = useMemo(() => mergeTimelineItems(smsHidden ? convoItems.filter(row => row.kind !== "sms") : convoItems, smsRecords), [convoItems, smsRecords, smsHidden]);
  useMarkObserved(timeline.observed);
  // The saved row already shows in the conversation, so an accepted send refreshes history only
  // while Activity is open; an uncertain outcome refreshes once to show whatever was saved.
  useSmsScopeEvents(smsKey, (event) => {
    if (event === "access_lost") return;
    const preview = contactFrom.preview;
    if (preview?.sms_mode === "enforced" && (contactFrom.unassigned || preview.sms.state === "reserved")) {
      void contactNumbers.refetch();
    }
    if (event === "recovery" || rightTab === "Activity") history.refresh();
  });
  const latestContactIdRef = useRef<string | null>(null);
  latestContactIdRef.current = contact?.id ?? null;

  const messageTemplateMergeInput = useMemo((): MessageTemplateMergeInput => {
    const cUnknown = contact as Record<string, unknown> | undefined;
    return {
      contact: cUnknown ?? null,
      agentFirstName: profile?.first_name,
      agentLastName: profile?.last_name,
      agentPhone: profile?.phone,
      agentEmail: profile?.email,
      agencyName: branding.companyName,
    };
  }, [contact, profile, branding.companyName]);

  const handleOpenComposeTemplates = useCallback(() => setShowTemplatesModal(true), []);

  const handleComposeChannelChange = useCallback((ch: "sms" | "email") => {
    setComposeTab(ch === "sms" ? "SMS" : "Email");
    setComposeText("");
    setEmailSubject("");
  }, [setComposeText,setEmailSubject]);

  // Sync form + clear per-contact UI before paint when switching contact or type (avoids wrong lead's notes/fields flashing).
  useLayoutEffect(() => {
    if (!contact?.id) return;
    setEditForm({ ...contact });
    setLocalStatus(contact.status || contact.policyType || "New");
    setLocalNotes([]);

    setCampaigns([]);


    setPipelineStages([]);
    setFieldOrder(getDefaultFieldOrder(type));
    setCoreLoading(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the contact/type switch only (see below)
  }, [contact?.id, type]);

  // Same contact refreshed from parent (e.g. after save + list refetch). Compare snapshot so Dialer/Calendar inline `contact` objects do not re-sync every parent render.
  const prevContactSnapshotRef = useRef<string>("");
  useEffect(() => {
    if (!contact?.id) return;
    if (editMode || hasUnsavedChanges) return;
    let snap = "";
    try {
      snap = JSON.stringify(contact);
    } catch {
      snap = contact.id;
    }
    if (prevContactSnapshotRef.current === snap) return;
    prevContactSnapshotRef.current = snap;
    setEditForm({ ...contact });
    setLocalStatus(contact.status || contact.policyType || "New");
  }, [contact, editMode, hasUnsavedChanges]);

  useEffect(() => {
    if (!contact?.id) return;
    const myId = contact.id;
    const myType = type;
    let cancelled = false;
    const isCurrent = () => !cancelled && latestContactIdRef.current === myId && fieldScopeRef.current === fieldScope;

    async function loadData() {
      const pipelineP =
        myType === "lead" || myType === "recruit"
          ? myType === "recruit"
            ? pipelineSupabaseApi.getRecruitStages(organizationId)
            : pipelineSupabaseApi.getLeadStages(organizationId)
          : Promise.resolve([] as PipelineStage[]);

      const settingsP = (async () => {
        try {
          const prefsProm =
            profile?.id != null
              ? supabase.from("user_preferences").select("settings").eq("user_id", profile.id).maybeSingle()
              : Promise.resolve({ data: null });

          const [sources, fields, prefsResult] = await Promise.all([
            leadSourcesSupabaseApi.getAll(organizationId),
            customFieldsSupabaseApi.getAll(organizationId),
            prefsProm,
          ]);

          let settings: Record<string, unknown> | null = null;
          if (organizationId) {
            const { data } = await (supabase as any)
              .from("contact_management_settings")
              .select("*")
              .eq("organization_id", organizationId)
              .maybeSingle();
            settings = data;
          }

          const prefsSettings = prefsResult?.data?.settings as Record<string, unknown> | undefined;
          const contactLayoutBlob = prefsSettings?.[CONTACT_FIELD_LAYOUT_KEY];

          return { sources, fields, settings, contactLayoutBlob };
        } catch (err) {
          console.error("Error fetching dynamic settings:", err);
          return {
            sources: [] as LeadSource[],
            fields: [] as CustomField[],
            settings: null,
            contactLayoutBlob: undefined,
          };
        }
      })();

      const campaignP =
        myType === "lead"
          ? supabase
              .from("campaign_leads")
              .select("campaign_id, campaigns(id, name, type, status)")
              .eq("lead_id", myId)
          : Promise.resolve({ data: null });

      const phoneP = organizationId
        ? supabase
            .from("phone_numbers")
            .select("id, organization_id, phone_number, friendly_name, is_default")
            .or(`organization_id.eq.${organizationId},organization_id.is.null`)
            .in("status", ["active", "Active"])
        : Promise.resolve({ data: null });

      const lastCallP = supabase
        .from("calls")
        .select("caller_id_used")
        .eq("contact_id", myId)
        .not("caller_id_used", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const notesActsP = notesSupabaseApi.getByContact(myId);

      // Badge colors are cosmetic: soft-fail to [] so this can never reject the load
      // (getAll throws on error). One org-scoped fetch — never per timeline item.
      const dispositionsP = organizationId
        ? dispositionsSupabaseApi.getAll(organizationId).catch((err) => {
            console.error("Failed to load disposition colors:", err);
            return [];
          })
        : Promise.resolve([]);

      const [
        fetchedNotes,
        fetchedStages,
        settingsPack,
        campaignRes,
        phoneRes,
        lastCallRes,
        dispositionRows,
      ] = await Promise.all([notesActsP, pipelineP, settingsP, campaignP, phoneP, lastCallP, dispositionsP]);

      if (!isCurrent()) return;

      const colorMap: Record<string, string> = {};
      for (const d of dispositionRows) {
        const key = normalizeDispositionValue(d.name);
        if (key && d.color) colorMap[key] = d.color;
      }
      setDispositionColors(colorMap);

      setLocalNotes(fetchedNotes);

      if (myType === "lead" || myType === "recruit") {
        setPipelineStages(fetchedStages);
      }

      const { sources, fields, settings, contactLayoutBlob } = settingsPack;
      if (sources.length > 0) setLeadSources(sources.map((s) => s.name));
      const relevantFields = fields.filter(
        (f) => f.active && f.appliesTo.includes(myType === "lead" ? "Leads" : myType === "client" ? "Clients" : "Recruits")
      );
      setCustomFields(relevantFields);
      setLoadedFieldScope(fieldScope);

      let orgOrderRaw: unknown;
      if (settings) {
        orgOrderRaw =
          myType === "lead"
            ? (settings as any).field_order_lead
            : myType === "client"
              ? (settings as any).field_order_client
              : (settings as any).field_order_recruit;
      } else {
        orgOrderRaw = undefined;
      }
      const orgOrder =
        Array.isArray(orgOrderRaw) && orgOrderRaw.length > 0 && orgOrderRaw.every((x: unknown) => typeof x === "string")
          ? (orgOrderRaw as string[])
          : undefined;

      const userOrder = parseUserContactFieldOrder(contactLayoutBlob, myType);
      setFieldOrder(resolveFieldOrder(myType, userOrder, orgOrder));

      if (settings) {
        const reqField =
          myType === "lead"
            ? (settings as any).required_fields_lead
            : myType === "client"
              ? (settings as any).required_fields_client
              : (settings as any).required_fields_recruit;
        setRequiredFieldsSetting(reqField && typeof reqField === "object" ? reqField as Record<string, boolean> : {});
      } else {
        setRequiredFieldsSetting({});
      }

      if (myType === "lead" && campaignRes.data) {
        setCampaigns(campaignRes.data.map((cl: any) => cl.campaigns).filter(Boolean));
      } else if (myType !== "lead") {
        setCampaigns([]);
      }

      const phoneData = phoneRes.data ?? [];
      setNumberInventory({
        scope: fieldScope,
        options: phoneData.map(row => {
          const number = formatPhoneNumber(row.phone_number);
          const name = row.friendly_name?.trim();
          return {
            agencyNumberId: row.organization_id === organizationId ? row.id : undefined,
            number: row.phone_number,
            label: name ? `${name} - ${number}` : number,
          };
        }),
      });
      if (phoneData.length) {
        const lastCall = lastCallRes.data;
        if (lastCall?.caller_id_used) setFromNumber(lastCall.caller_id_used);
        else setFromNumber(phoneData.find((p) => p.is_default)?.phone_number || phoneData[0]?.phone_number || "");
      }

      setCoreLoading(false);

      setEditMode(false);
      setHasChanges(false);
      setHasUnsavedChanges(false);
      setErrors({});
      setNewNote("");
      setNoteError("");
      setPinNewNote(false);
      setStatusDropdownOpen(false);
      setShowAppt(false);
      setEmailSubject("");
      const userConnections = await emailSupabaseApi.getMyConnections();
      const connectedConnections = userConnections.filter((connection) => connection.status === "connected");
      setEmailConnections(connectedConnections);
      setSelectedEmailConnectionId(connectedConnections[0]?.id || "");

      if (!isCurrent()) return;

    }

    loadData();
    return () => {
      cancelled = true;
    };
  }, [contact?.id, contact?.assignedAgentId, type, organizationId, profile?.id, user?.id, fieldScope, setEmailSubject]);

  useEffect(() => {
    const handler = (e: MouseEvent) => { if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target as Node)) setStatusDropdownOpen(false); };
    if (statusDropdownOpen) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [statusDropdownOpen]);

  // Filtering, scroll-to-bottom, and item rendering live in ConversationTimeline now.
  // Hooks must run unconditionally (react-hooks/rules-of-hooks): keep this early return
  // BELOW every hook above — never move it up.
  if (!contact) return null;
  const getAgentDisplayName = (agentId: string) => {
    if (!agentId?.trim()) return "";
    const id = agentId.trim();
    if (id === profile?.id) {
      const n = `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim();
      if (n) return n;
    }
    const a = agents.find((ag) => ag.id === id);
    if (a) {
      const n = `${a.firstName} ${a.lastName}`.trim();
      if (n) return n;
    }
    const looksUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (looksUuid) return rosterLoaded ? "Unavailable" : "Loading…";
    return id;
  };
  const getStatusColor = (status: string) => {
    if (!status) return "#6B7280";
    const stage = pipelineStages.find(s => s.name === status);
    if (stage?.color) return stage.color;
    const normalized = status.replace(/AP+PINTMENT/i, "Appointment");
    return fallbackStatusStyles[status] || fallbackStatusStyles[normalized] || "#6B7280";
  };

  /**
   * Change the record's status.
   *
   * The new status is committed to the local UI ONLY after the authoritative save succeeds. This
   * used to paint `localStatus` and `editForm.status` BEFORE awaiting `onUpdate`, with no error
   * handling at all — so a rejected save left a status on screen that was never written, escaped as
   * an unhandled promise rejection, and told the user nothing. Same posture as `handleSave`
   * (PR #376): a save that did not happen is never reported as one.
   */
  const handleStatusChange = async (newStatus: string) => {
    setStatusDropdownOpen(false);

    try {
      await onUpdate(contact.id, { status: newStatus });
    } catch (e) {
      // A REFUSED save (agency policy, or the user cancelling a prompt) has usually already been
      // reported by the surface that refused it; a failure has not. Either way nothing was written,
      // so the previous status stays on screen and in the form and no activity row is created.
      if (isContactSaveRefusedError(e)) {
        if (!e.reported && e.message.trim()) toast.error(e.message);
        return;
      }
      toast.error(e instanceof Error && e.message.trim() ? e.message : "Failed to update status");
      return;
    }

    void channels.refresh();
    setLocalStatus(newStatus);
    setEditForm((f: any) => ({ ...f, status: newStatus }));
    history.refresh();
    toast.success(`Status updated to ${newStatus}`);
  };

  const handleFieldChange = (key: string, value: any) => {
    setEditForm((f: any) => {
      const next = { ...f, [key]: value };
      if (key === "dateOfBirth" && value) {
        const age = calculateAge(value);
        if (age !== undefined) next.age = age;
      }
      return next;
    });
    setHasChanges(true);
    setHasUnsavedChanges(true);
    if (errors[key]) setErrors(e => { const n = { ...e }; delete n[key]; return n; });
  };

  const handleSave = async () => {
    if (!canEditContact) return;
    if (!organizationId) { toast.error("Could not determine organization."); return; }
    if (!fieldsReady) { toast.error("Field settings are loading. Please try again."); return; }
    const errs: Record<string, string> = {};
    if (!editForm.firstName?.trim()) errs.firstName = "First name is required";
    if (!editForm.lastName?.trim()) errs.lastName = "Last name is required";
    if (!editForm.phone?.trim()) errs.phone = "Phone number is required";
    if (Object.keys(errs).length) { setErrors(errs); return; }

    const missing = computeMissingRequired({
      contactType: type as RequiredContactType,
      entity: editForm as Record<string, unknown>,
      customFields: (editForm as any).customFields as Record<string, unknown> | undefined,
      requiredFieldsSetting: requiredFieldsSetting ?? {},
      // Standard required validation stays canonical; custom constraints follow the same logical
      // identities as the editor, without manufacturing alias keys in the stored bag.
      enforceCustomFields: false,
    });
    missing.push(...missingRequiredCustomDetails(detailFields, editForm.customFields ?? {}));
    if (missing.length > 0) {
      toast.error(`Missing required fields: ${missing.join(", ")}`);
      return;
    }
    // Person fields preserved from the lead: only values the agent changed are validated (a legacy value never blocks).
    const personErrors = type === "client" ? validateChangedClientPersonFields(contact, editForm) : [];
    if (personErrors.length > 0) {
      toast.error(personErrors.join(" "));
      return;
    }

    // A save can be REFUSED rather than merely fail: the client write boundary throws on a corrupted
    // reserved key (U3, src/lib/reservedCustomFields.ts) and writes nothing, and a PostgREST/RLS
    // error lands here too. Either way nothing reached the database, so leave the user exactly where
    // they were — edit mode open, their typed values and dirty flags intact, no "details updated"
    // activity, no success toast — and tell them why. A save that did not happen must never be
    // reported as one, and must never surface only as an unhandled rejection.
    //
    // A save can also be REFUSED rather than fail: the agency's duplicate-detection settings can
    // block it, or the user can cancel the duplicate warning. That is not an error and the refusing
    // surface has normally already shown the reason (`ContactSaveRefusedError.reported`), so it
    // must not be reported a second time — but it must be treated exactly like a failure here,
    // because nothing was written either way.
    try {
      // Clients: preserved person fields the agent did not touch are left out, so they are never rewritten.
      await onUpdate(contact.id, type === "client" ? omitUnchangedPersonFields(contact, editForm) : editForm);
    } catch (e) {
      if (isContactSaveRefusedError(e)) {
        if (!e.reported && e.message.trim()) toast.error(e.message);
        return;
      }
      const message = e instanceof Error && e.message.trim() ? e.message : "Failed to save contact";
      toast.error(message);
      return;
    }

    setEditMode(false); setHasChanges(false); setHasUnsavedChanges(false);
    history.refresh();
    toast.success(`${type.charAt(0).toUpperCase() + type.slice(1)} updated successfully`);
  };

  const handleCancel = () => { setEditForm({ ...contact }); setEditMode(false); setHasChanges(false); setHasUnsavedChanges(false); setErrors({}); };

  const tryClose = () => {
    if (hasUnsavedChanges) setConfirmDiscard(true);
    else onClose();
  };

  const handleAddNote = async () => {
    if (!newNote.trim()) { setNoteError("Note cannot be empty"); return; }
    if (!AGENT_ID || !organizationId) { toast.error("Your account context isn't loaded — refresh and try again."); return; }
    setNoteError("");
    try {
      const addedNote = await notesSupabaseApi.add(contact.id, type, newNote.trim(), AGENT_ID, organizationId, pinNewNote);
      setLocalNotes(prev => [addedNote, ...prev].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)));
      setNewNote(""); setPinNewNote(false);
      history.refresh();
      toast.success("Note added");
    } catch (e: any) { toast.error(e.message); }
  };

  const handleTogglePin = async (note: ContactNote) => {
    try {
      const updatedNote = await notesSupabaseApi.togglePin(note.id, note.pinned);
      setLocalNotes(prev => prev.map(n => n.id === note.id ? updatedNote : n).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)));
      toast.success(updatedNote.pinned ? "Note pinned" : "Note unpinned");
    } catch (e: any) { toast.error(e.message); }
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await notesSupabaseApi.deleteNote(noteId);
      setLocalNotes(prev => prev.filter(n => n.id !== noteId));
      setDeleteNoteId(null);
      history.refresh();
      toast.success("Note deleted");
    } catch (e: any) { toast.error(e.message); }
  };

  /** Start a manual SMS. Nothing is awaited: the pending item renders from this click. */
  const submitSms = () => {
    if (!contact.phone) {
      toast.error("This contact has no phone number.");
      return;
    }
    if (!smsScope || !contactNumbers.isSmsCurrent()) {
      toast.error(REFUSAL_MESSAGES.authority);
      return;
    }
    if (!contactFrom.canText) { toast.error("Review the FROM number before sending."); return; }
    manualSmsSender.submit({
      ...smsScope,
      to: toE164Plus(contact.phone),
      body: composeText.trim(),
      ...contactFrom.smsSelection,
      contactLabel: contactDisplayName(contact) || null,
      origin: {
        sinkId: smsDraft.sinkId,
        clear: () => {
          const revision = smsDraft.clearForSend();
          setComposeText("");
          return revision;
        },
      },
    });
  };

  const handleSendMessage = async () => {
    if (!composeText.trim() || isImpersonating || composeBlocked) return;
    if (composeTab === "SMS") return submitSms();
    if (messageSendingRef.current) return;
    messageSendingRef.current = true;
    setMessageSending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) { toast.error("You must be logged in to send messages"); setMessageSending(false); return; }
      if (composeTab === "Email") {
        if (!contact.email) {
          toast.error("This contact has no email address.");
          setMessageSending(false);
          return;
        }
        if (!selectedEmailConnectionId) {
          toast.error("No connected inbox found. Connect one in Settings > Email Setup.");
          setMessageSending(false);
          return;
        }
        const selectedConnection = emailConnections.find((connection) => connection.id === selectedEmailConnectionId);
        // Capture the exact values sent so the optimistic timeline item matches the real record
        // (previously the subject was dropped, so the timeline showed "(No subject)").
        const subjectToSend = emailSubject.trim() || `Message from ${AGENT_NAME}`;
        const bodyToSend = composeText.trim();
        const result = await emailSupabaseApi.sendContactEmail({
          contact_id: contact.id,
          to_email: contact.email,
          subject: subjectToSend,
          body_text: bodyToSend,
          connection_id: selectedEmailConnectionId,
          from_email: selectedConnection?.provider_account_email,
          contact_type: type,
        });
        if (!result.success) {
          toast.error(result.error || "Failed to send email");
          setMessageSending(false);
          return;
        }
        toast.success("Email queued");
        setComposeText("");
        setEmailSubject("");
        history.refresh();
      }
    } catch (err: any) { toast.error(err.message || "Failed to send message"); } finally { messageSendingRef.current = false; setMessageSending(false); }
  };

  const inputCls = "w-full h-8 px-2.5 rounded-md bg-background text-xs text-foreground border border-border focus:ring-2 focus:ring-ring focus:outline-none transition-all duration-150";

  const renderField = (label: string, key: string, fieldType: "text" | "email" | "number" | "select" | "textarea" | "date" = "text", options?: string[], custom?: ContactDetailField) => {
    const val = custom ? editForm.customFields?.[custom.key] ?? "" : editForm[key] ?? "";
    const inputValue = formatDetailValue(val);
    const handleChange = (newVal: unknown) => {
      if (custom) {
        const nextValue = typeof val === "boolean" && newVal !== "" ? newVal === "true" : newVal;
        setEditForm((previous: typeof editForm) => ({ ...previous, customFields: { ...previous.customFields, [custom.key]: nextValue } }));
        setHasChanges(true); setHasUnsavedChanges(true);
      } else handleFieldChange(key, newVal);
    };

    return (
      <div key={custom?.id ?? key} className="min-w-0 flex flex-col">
        <label className="text-[10px] text-muted-foreground uppercase tracking-wide leading-tight block mb-0.5">{label}</label>
        {editMode && !custom?.readOnly ? (
          <>
            {fieldType === "select" ? (
              <select aria-label={label} value={inputValue} onChange={e => handleChange(e.target.value)} className={inputCls}>
                <option value="">—</option>
                {options?.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : fieldType === "textarea" ? (
              <textarea aria-label={label} value={inputValue} onChange={e => handleChange(e.target.value)} rows={2} className={`${inputCls} min-h-[56px] py-1.5 h-auto`} />
            ) : fieldType === "date" ? (
              <DateInput value={inputValue} onChange={handleChange} />
            ) : !custom && key === "phone" ? (
              <PhoneInput 
                value={val} 
                onChange={v => handleChange(normalizePhoneNumber(v))} 
                className={inputCls} 
                placeholder="(555)123-4567"
              />
            ) : (
              <input aria-label={label} type={fieldType} value={inputValue} onChange={e => handleChange(fieldType === "number" && e.target.value !== "" ? Number(e.target.value) : e.target.value)} className={inputCls} />
            )}
            {!custom && errors[key] && <p className="text-[10px] text-red-500 mt-0.5">{errors[key]}</p>}
          </>
        ) : ( <CopyField value={custom ? val : key === "phone" ? formatPhoneNumber(val) : key === "state" ? formatStateToAbbreviation(val) : key === "dateOfBirth" ? formatDOB(val) || (type === "client" ? val : "") : fieldType === "date" ? formatDate(val) : val} /> )}
      </div>
    );
  };

  const availableStatuses = pipelineStages.length > 0
    ? pipelineStages.map(s => s.name)
    : type === "recruit"
      ? recruitStatuses
      : allStatuses as string[];

  return (
    <div data-phone-pan={phonePan || undefined} className={cn(
      "fixed top-16 right-0 bottom-0 bg-background z-40 flex flex-col animate-in slide-in-from-right-2 duration-300 h-[calc(100vh-4rem)]",
      // Automations pilot agencies only: below 768 px the desktop layout becomes one surface that pans sideways. It opens
      // on the same right-hand view as before (Call, Schedule, follow-ups) and pans left to the details and policies, so
      // Confirm issuance can be reached on a phone. Other agencies use one pane at a time below md.
      phonePan
        ? "left-0 overflow-x-auto overflow-y-hidden overscroll-x-contain [direction:rtl] md:overflow-hidden md:[direction:ltr]"
        : "overflow-hidden max-md:left-0 max-md:h-[calc(100dvh-4rem)]",
      // Anchor the bottom of Messages when a phone keyboard shortens the viewport.
      // The header remains reachable by scrolling up. Keep the DOM and tab order unchanged.
      !phonePan && activePane === "Messages" && "max-md:flex-col-reverse max-md:overflow-y-auto",
      collapsed ? "md:left-16" : "md:left-60"
    )}>
      {/* HEADER */}
      <div className={cn("h-16 border-b border-border bg-card flex items-center shrink-0 z-20 shadow-sm relative px-6",
        phonePan ? "w-[66rem] md:w-auto [direction:ltr]" : "max-md:h-auto max-md:flex-col max-md:gap-1 max-md:px-2 max-md:pb-1",
        !phonePan && activePane === "Messages" && "max-md:order-last")}>
        {/* LEFT SECTION - aligned with Left Column */}
        <div className={cn("w-[340px] xl:w-[380px] 2xl:w-[420px] flex items-center gap-4 shrink-0 px-2",
          !phonePan && "max-md:w-full max-md:gap-2 max-md:px-0")}>
          <button aria-label="Close contact" onClick={tryClose} className={cn("p-2 hover:bg-accent rounded-full text-muted-foreground hover:text-foreground transition-colors shrink-0",
            !phonePan && "max-md:p-3")}>
            <ArrowLeft className="w-5 h-5" />
          </button>
          {isMobile && !phonePan && activePane !== "Details" && (
            <span className="min-w-0 flex-1 truncate text-sm font-semibold md:hidden">{contactDisplayName(contact)}</span>
          )}
          
          <div className={cn("flex items-center gap-2", !phonePan && "max-md:min-w-0 max-md:flex-wrap")}>
            {/* CONTACT TYPE BADGE */}
            <span className={cn(
              "h-8 px-2.5 flex items-center justify-center text-[10px] uppercase tracking-wider font-bold rounded-lg shadow-sm border whitespace-nowrap",
              type === 'lead' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
              type === 'client' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
              'bg-orange-500/10 text-orange-500 border-orange-500/20'
            )}>
              {type}
            </span>

            {/* LOCAL TIME */}
            {contact.state && (
              <div className="h-8 px-2.5 flex items-center gap-1.5 bg-green-500/10 text-green-600 dark:text-green-400 rounded-lg border border-green-500/20 shadow-sm whitespace-nowrap">
                <Clock className="w-3.5 h-3.5" />
                <span className="text-xs font-bold uppercase tracking-widest"><ContactLocalTime state={contact.state} /></span>
              </div>
            )}

            {/* STATUS DROPDOWN */}
            {type !== "client" ? (
              <div className={cn("relative shrink-0", !phonePan && activePane !== "Details" && "max-md:hidden")} ref={statusDropdownRef}>
                <button 
                  onClick={() => setStatusDropdownOpen(!statusDropdownOpen)} 
                  className="h-8 px-2.5 rounded-lg font-bold text-[10px] uppercase tracking-wider inline-flex items-center gap-1.5 transition-all shadow-sm border whitespace-nowrap min-w-fit" 
                  style={getStatusColorStyle(getStatusColor(localStatus))}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getStatusColor(localStatus) }} />
                  {normalizeStatusDisplay(localStatus)} <ChevronDown className="w-3 h-3 opacity-50" />
                </button>
                {statusDropdownOpen && (
                  <div className={cn("absolute top-full left-0 mt-2 z-[120] bg-popover border border-border rounded-xl shadow-xl py-2 min-w-[180px] animate-in fade-in zoom-in-95 duration-150",
                    !phonePan && "max-md:left-auto max-md:right-0 max-md:max-h-[50dvh] max-md:overflow-y-auto")}>
                    <div className="px-3 py-1.5 text-[10px] font-bold text-muted-foreground uppercase">Change Status</div>
                    {availableStatuses.map((s: string) => (
                      <button key={s} onClick={() => handleStatusChange(s)} className={cn(
                        "w-full text-left px-4 py-2 text-sm text-foreground hover:bg-accent flex items-center gap-3 transition-colors",
                        localStatus === s ? "bg-accent/50 font-semibold" : ""
                      )}>
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: getStatusColor(s) }} /> {normalizeStatusDisplay(s)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <span className={cn("h-8 px-2.5 flex items-center justify-center text-[10px] font-bold bg-green-500 text-white shadow-sm uppercase tracking-wider border-green-600/20 border rounded-lg whitespace-nowrap",
                !phonePan && activePane !== "Details" && "max-md:hidden")}>{contact.policyType || 'Client'}</span>
            )}
          </div>
        </div>

        {/* MIDDLE SECTION - Phone Selector */}
        <div className={cn("flex-1 flex justify-end px-4 overflow-hidden",
          !phonePan && "max-md:w-full max-md:flex-none max-md:px-1 max-md:[&>div]:w-full max-md:[&_select]:h-9 max-md:[&_select]:flex-1")}>
          <ContactFromNumberControl model={contactFrom} legacyNumber={fromNumber}
            legacyOptions={numberInventory?.scope === fieldScope ? numberInventory.options : []} onLegacyChange={setFromNumber} />
        </div>

        {/* RIGHT SECTION - aligned with Right Column */}
        <div className={cn("w-[340px] flex items-center justify-end gap-3 shrink-0 pl-6",
          !phonePan && "max-md:w-full max-md:gap-2 max-md:px-1 max-md:[&>button]:h-11 max-md:[&>button]:flex-1 max-md:[&>button]:px-2")}>
          <TooltipProvider disableHoverableContent={false}>
            <Tooltip delayDuration={0}>
              <TooltipTrigger asChild>
                <Button 
                  className="h-10 px-4 flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground shadow-md hover:shadow-lg transition-all font-semibold"
                  disabled={!contactFrom.canCall || !!channels.call}
                  title={channels.call ?? undefined}
                  onClick={() => {
                    // Canonical dispatcher + canonical name resolution. The old inline
                    // CustomEvent interpolated `contact.firstName`/`lastName` directly, so a
                    // raw (unmapped) row produced the literal "undefined undefined" that was
                    // snapshotted into calls.contact_name.
                    //
                    const selection = contactFrom.captureCallSelection();
                    if (!selection) { toast.error("Review the FROM number before calling."); return; }
                    dispatchQuickCall({
                      contactId: contact.id,
                      name: contactDisplayName(contact),
                      phone: contact.phone,
                      type,
                      ...selection,
                    });
                  }}
                >
                  <Phone className="w-4 h-4 fill-current" /> Call
                </Button>
              </TooltipTrigger>
              <TooltipContent className="z-[200]" side="bottom" sideOffset={8}>{channels.call ?? "Start call via dialer"}</TooltipContent>
            </Tooltip>

            <Tooltip delayDuration={0}>
              <TooltipTrigger asChild>
                <Button 
                  className="h-10 px-4 flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white shadow-md hover:shadow-lg transition-all font-semibold"
                  onClick={(e) => { e.stopPropagation(); setShowAppt(true); }}
                >
                  <Calendar className="w-4 h-4" /> Schedule
                </Button>
              </TooltipTrigger>
              <TooltipContent className="z-[200]" side="bottom" sideOffset={8}>Schedule an appointment</TooltipContent>
            </Tooltip>

            {type === "lead" && onConvert && (
              <Tooltip delayDuration={0}>
                <TooltipTrigger asChild>
                  <Button
                    className="h-10 px-4 flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white shadow-md hover:shadow-lg transition-all font-semibold"
                    onClick={() => {
                      if (!profile?.id || !organizationId) { toast.error("Your account context isn't loaded — refresh and try again."); return; }
                      setShowConvert(true);
                    }}
                  >
                    <ArrowLeft className="w-4 h-4 rotate-180" /> Convert
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="z-[200]" side="bottom" sideOffset={8}>Convert lead to client</TooltipContent>
              </Tooltip>
            )}
          </TooltipProvider>
        </div>
      </div>

      {/* 3 COLUMN LAYOUT - "Island" Style matching Dialer */}
      {isMobile && !phonePan && (
        <div role="group" aria-label="Contact sections" className={cn("mx-3 mt-2 grid shrink-0 grid-cols-3 rounded-lg bg-muted p-0.5 md:hidden",
          activePane === "Messages" && "order-1")}>
          {(["Details", "Messages", "Follow-ups"] as const).map(pane => (
            <Button key={pane} variant="ghost" aria-pressed={activePane === pane}
              className={cn("h-11 px-1 text-xs", activePane === pane ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}
              onClick={() => setMobilePane({ scope: fieldScope, pane })}>{pane}</Button>
          ))}
        </div>
      )}
      <div className={cn("flex flex-1 overflow-hidden min-w-0 p-3 gap-3 bg-accent/5",
        phonePan ? "w-[66rem] md:w-full [direction:ltr]" : "w-full max-md:pt-2",
        !phonePan && (activePane === "Messages" ? "max-md:min-h-[24rem]" : "max-md:min-h-0"))}>

        {/* LEFT DOCK - Contacts Overview */}
        <div className={cn("w-[340px] xl:w-[380px] 2xl:w-[420px] bg-card border border-border rounded-xl flex flex-col min-h-0 overflow-hidden shrink-0 shadow-sm",
          !phonePan && (activePane === "Details" ? "max-md:w-full" : "max-md:hidden"))}>
          <div className="px-4 h-14 border-b border-border flex items-center justify-between shrink-0 bg-muted/10">
            <div className="flex items-center gap-3">
              <div className={cn(
                "w-8 h-8 rounded-full text-white flex items-center justify-center text-xs font-bold shadow-sm",
                type === 'client' ? 'bg-green-500' : type === 'recruit' ? 'bg-orange-500' : 'bg-primary'
              )}>
                {contact.firstName?.[0]}{contact.lastName?.[0]}
              </div>
              <h3 className="font-bold text-sm text-foreground truncate max-w-[180px]">{formatName(`${contact.firstName || ''} ${contact.lastName || ''}`.trim())}</h3>
            </div>
            {!editMode ? (
              canEditContact && <div className="flex items-center gap-2">
                {type === "client" && <button onClick={() => setShowRecordPolicy(true)} className="text-xs font-bold text-primary hover:underline">Record Policy</button>}
                <button onClick={() => setEditMode(true)} className="flex items-center gap-1.5 text-xs font-bold text-primary hover:underline transition-colors"><Pencil className="w-3 h-3" /> EDIT</button>
              </div>
            ) : (
               <div className="flex items-center gap-3">
                <button onClick={handleCancel} className="text-xs font-bold text-muted-foreground hover:text-foreground uppercase italic tracking-tight underline-offset-4 hover:underline">Cancel</button>
                <button onClick={handleSave} className="flex items-center gap-1.5 text-xs font-bold text-primary hover:text-primary/80 uppercase tracking-tight bg-primary/10 px-2 py-1 rounded-md"><Save className="w-3.5 h-3.5" /> SAVE</button>
               </div>
            )}
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {!editMode && !isImpersonating && canEditContact && (
              <ContactOptOutControl key={fieldScope} {...channels} />
            )}
            {editMode && hasUnsavedChanges && (
              <div className="flex items-center gap-2 bg-yellow-500/10 border border-yellow-500/30 rounded-lg px-3 py-2 text-xs text-yellow-600 dark:text-yellow-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> <span>You have unsaved changes.</span>
              </div>
            )}
            
              {coreLoading ? (
                <div className="grid grid-cols-2 gap-x-3 gap-y-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-8 rounded-md bg-muted animate-pulse" />
                  ))}
                </div>
              ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-x-3 gap-y-3">
                    {detailFields.map(field => {
                      const fieldId = field.id;
                      const value = field.kind === "custom" ? editForm.customFields?.[field.key] : editForm[field.key];
                      if (!editMode && fieldId !== "assignedAgentId" && fieldId !== "status" && !isPopulatedDetailValue(value)) return null;
                      if (field.kind === "custom") return renderField(field.label, field.key, field.editor, field.options, field);

                      // Standard Fields mapping
                      switch (fieldId) {
                        case 'firstName': return renderField("First Name", "firstName");
                        case 'lastName': return renderField("Last Name", "lastName");
                        case 'phone': return renderField("Phone", "phone");
                        case 'email': return renderField("Email", "email", "email");
                        case 'state': return renderField("State", "state", "select", US_STATES);
                        case 'leadSource': return type === "lead" ? renderField("Source", "leadSource", "select", leadSources) : null;
                        // No 'leadScore' case: lead score is internal queue metadata and is
                        // rendered in neither read nor edit mode. Stale saved layouts are
                        // sanitized by resolveFieldOrder; the stored value is untouched.
                        // Clients keep these from the source lead (20261021200000); legacy values stay visible and editable.
                        case 'age': return type === "lead" || type === "client" ? renderField("Age", "age", "number") : null;
                        case 'dateOfBirth':
                          return type === "lead" ? renderField("DOB", "dateOfBirth", "date")
                            : type === "client" ? renderField("DOB", "dateOfBirth", clientDobEditor(contact.dateOfBirth)) : null;
                        case 'bestTimeToCall':
                          return type === "lead" ? renderField("Best Time to Call", "bestTimeToCall", "select", bestTimes)
                            : type === "client" ? renderField("Best Time to Call", "bestTimeToCall", "select", optionsWithCurrent(bestTimes, contact.bestTimeToCall)) : null;
                        case 'beneficiaryName': return type === "client" ? renderField("Beneficiary Name", "beneficiaryName") : null;
                        case 'spouseInfo':
                          if (type === "lead" || (type === "client" && isEditableSpouseInfo(editForm.spouseInfo))) return renderField("Spouse Info", "spouseInfo");
                          // A structured stored value is never bound to a text box (it would be replaced by a string).
                          return type === "client" ? (
                            <div key="spouseInfo" className="min-w-0 flex flex-col">
                              <label className="text-[10px] text-muted-foreground uppercase tracking-wide leading-tight block mb-0.5">Spouse Info</label>
                              <CopyField value={formatSpouseInfo(editForm.spouseInfo)} />
                            </div>
                          ) : null;
                        case 'policyType': return type === "client" ? renderField("Policy Type", "policyType", "select", policyTypes) : null;
                        case 'carrier': return type === "client" ? renderField("Carrier", "carrier") : null;
                        case 'policyNumber': return type === "client" ? renderField("Policy #", "policyNumber") : null;
                        case 'premiumAmount': return type === "client" ? renderField("Premium", "premiumAmount") : null;
                        case 'faceAmount': return type === "client" ? renderField("Face Amount", "faceAmount") : null;
                        // 'issueDate' is retired from the DEFAULT layout (replaced by soldDate) but the
                        // case stays so saved user/org layouts containing it still render legacy data.
                        case 'issueDate': return type === "client" ? renderField("Issue Date", "issueDate", "date") : null;
                        case 'soldDate': return type === "client" ? renderField("Sold Date", "soldDate", "date") : null;
                        case 'effectiveDate': return type === "client" ? renderField("Effective Date", "effectiveDate", "date") : null;
                        case 'draftDate': return type === "client" ? renderField("Draft Date", "draftDate", "date") : null;
                        case 'paymentFrequency':
                          return type === "client" ? (
                            <div key="paymentFrequency" className="min-w-0 flex flex-col">
                              <label className="text-[10px] text-muted-foreground uppercase tracking-wide leading-tight block mb-0.5">Payment Frequency</label>
                              {editMode ? (
                                <select value={editForm.paymentFrequency || ""} onChange={e => handleFieldChange("paymentFrequency", e.target.value)} className={inputCls}>
                                  <option value="">—</option>
                                  {PAYMENT_FREQUENCIES.map(f => <option key={f} value={f}>{PAYMENT_FREQUENCY_LABELS[f]}</option>)}
                                </select>
                              ) : (
                                <CopyField value={formatPaymentFrequency(editForm.paymentFrequency)} />
                              )}
                            </div>
                          ) : null;
                        case 'status': return type === "recruit" ? renderField("Status", "status", "select", recruitStatuses) : null;
                        case 'assignedAgentId':
                          return (
                            <div key="assignedAgentId" className="bg-muted/40 rounded-md px-2.5 py-2 col-span-2">
                              <label className="text-[10px] text-muted-foreground uppercase tracking-wide leading-tight block mb-0.5">Assigned Agent</label>
                              {editMode ? (
                                <select value={editForm.assignedAgentId || ""} onChange={e => handleFieldChange("assignedAgentId", e.target.value)} className={inputCls}>
                                  <option value="">—</option>
                                  {assigneeOptions.map(a => (
                                    <option key={a.id} value={a.id}>
                                      {`${a.firstName} ${a.lastName}`.trim() || getAgentDisplayName(a.id)}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${contact.assignedAgentId ? 'bg-green-500' : 'bg-gray-400'}`} />
                                  <CopyField value={getAgentDisplayName(contact.assignedAgentId)} />
                                </div>
                              )}
                            </div>
                          );
                        case 'notes': return <div key="notes" className="col-span-2">{renderField("System Notes", "notes", "textarea")}</div>;
                        default: return null;
                      }
                    })}

                </div>
                <ContactNumberControl variant="details" model={contactNumbers} assignedPreview={contactFrom.preview} />
              </div>
              )}
              
              {!coreLoading && !editMode && type === "client" && (
                <ClientPolicies key={`${organizationId}|${contact.id}`} client={contact} formatDate={formatDate}
                  onPolicyRecordChanged={() => void onUpdate(contact.id, {}).catch(() => toast.error("Sale corrected. Reopen this contact to refresh its details."))} />
              )}

              {!coreLoading && !editMode && type === "client" && (
                <ClientLeadHistory history={contact.leadConversion} resolveAgentName={getAgentDisplayName} formatDate={formatDate} />
              )}

              {canDeleteContact && (
                <div className="mt-auto pt-3 border-t border-border">
                  <button onClick={() => setConfirmDelete(true)} className="flex items-center gap-1.5 text-xs text-destructive hover:underline">
                    <Trash2 className="w-3 h-3" /> Delete {type.charAt(0).toUpperCase() + type.slice(1)}
                  </button>
                </div>
              )}
          </div>
        </div>

        {/* CENTER COLUMN — Conversation History (extracted to ./conversation-history) */}
        <div className={cn("flex-1 min-w-0 flex flex-col overflow-hidden", !phonePan && activePane !== "Messages" && "max-md:hidden")}>
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <ConversationTimeline
              key={contact.id}
              items={timeline.items}
              loading={convoLoading}
              loadError={convoLoadError}
              filter={convoFilter}
              onFilterChange={setConvoFilter}
              dispositionColors={dispositionColors}
              hasMore={history.conversation.hasMore}
              onLoadEarlier={history.loadConversation}
              onRefresh={history.refresh}
              enrichmentUnavailable={history.conversation.enrichmentUnavailable}
              renderSmsStatus={(item) => item.pending ? (
                <PendingSmsStatus
                  view={item.pending}
                  canEdit={composeTab === "SMS" && !composeText}
                  onEdit={(localId) => void smsDraft.edit(localId)}
                  onDismiss={pendingSmsStore.dismiss}
                />
              ) : null}
            />

            <MessageComposePanel
              className="mt-3 shrink-0"
              channel={composeTab === "SMS" ? "sms" : "email"}
              onChannelChange={handleComposeChannelChange}
              messageText={composeText}
              onMessageChange={hideDraft ? () => {} : setComposeText}
              subjectText={emailSubject}
              onSubjectChange={setEmailSubject}
              onOpenTemplates={hideDraft ? () => {} : handleOpenComposeTemplates}
              onSendMessage={handleSendMessage}
              blockedReason={isImpersonating ? null : hideDraft ? "Texting unavailable." : composeBlocked}
              sendDisabled={
                isImpersonating || !composeText.trim() ||
                (composeTab === "SMS" && (smsInFlight || !contact.phone || !contactFrom.canText)) ||
                (composeTab === "Email" && (messageSending || !contact.email || !selectedEmailConnectionId))
              }
              sendLoading={composeTab === "SMS" ? smsInFlight : messageSending}
            />
          </div>
        </div>

        {/* RIGHT COLUMN - compact Follow-ups card above the existing Activity/Notes/Campaigns card */}
        <div className={cn("w-[320px] xl:w-[350px] 2xl:w-[380px] flex flex-col gap-3 min-h-0 shrink-0",
          !phonePan && (activePane === "Follow-ups" ? "max-md:w-full" : "max-md:hidden"))}>
        <ContactFollowUpsCard
          contactId={contact.id}
          contactType={type}
          organizationId={organizationId}
          agents={agents}
          resolveAgentName={getAgentDisplayName}
          refreshKey={followUpsRefreshKey}
          onAddAppointment={() => setShowAppt(true)}
        />
        <div className={cn("w-[320px] xl:w-[350px] 2xl:w-[380px] flex-1 bg-card border border-border rounded-xl flex flex-col min-h-0 overflow-hidden shrink-0 shadow-sm",
          !phonePan && "max-md:w-full")}>
          <div className="px-4 h-14 border-b border-border shrink-0 bg-muted/10 flex items-center justify-center">
            <div className="flex bg-muted rounded-lg p-0.5 w-full">
              <button onClick={() => setRightTab("Activity")} className={cn(
                "flex-1 px-3 py-1.5 rounded-md text-[10px] font-bold transition-all uppercase tracking-tight",
                rightTab === "Activity" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}>Activity</button>
              <button onClick={() => setRightTab("Notes")} className={cn(
                "flex-1 px-3 py-1.5 rounded-md text-[10px] font-bold transition-all uppercase tracking-tight",
                rightTab === "Notes" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}>Notes</button>
              <button onClick={() => setRightTab("Tasks")} className={cn(
                "flex-1 px-3 py-1.5 rounded-md text-[10px] font-bold transition-all uppercase tracking-tight",
                rightTab === "Tasks" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}>Tasks</button>
               {type === "lead" && (
                  <button onClick={() => setRightTab("Campaigns")} className={cn(
                    "flex-1 px-3 py-1.5 rounded-md text-[10px] font-bold transition-all uppercase tracking-tight",
                    rightTab === "Campaigns" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  )}>Campaigns</button>
               )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto w-full">
            {/* ACTIVITY TAB */}
            {rightTab === "Activity" && (
              <>
                <ContactActivityTimeline {...history.activity} onLoadEarlier={history.loadActivity} onRefresh={history.refresh} />
                <AutomationAccessGate><AutomationActivity contactId={contact.id} contactType={type} /></AutomationAccessGate>
              </>
            )}
            
            {/* NOTES TAB */}
            {rightTab === "Notes" && (
              <div className="px-5 py-5 flex flex-col h-full">
                <div className="space-y-3 shrink-0 mb-6">
                  <textarea 
                     value={newNote} 
                     onChange={e => { setNewNote(e.target.value); if (noteError) setNoteError(""); }} 
                     placeholder="Type a new note..." 
                     rows={3} 
                     className="w-full h-auto px-3 py-2.5 rounded-xl bg-accent/50 text-sm text-foreground border border-border focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all resize-none" 
                  />
                  {noteError && <p className="text-xs text-red-500">{noteError}</p>}
                  <div className="flex items-center justify-between">
                     <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                       <input type="checkbox" checked={pinNewNote} onChange={e => setPinNewNote(e.target.checked)} className="rounded" />
                       Pin to top
                     </label>
                     <Button size="sm" onClick={handleAddNote} className="h-8 text-xs px-4">Add Note</Button>
                  </div>
                </div>
                
                <div className="flex-1 overflow-y-auto px-4 pb-4">
                   {localNotes.length === 0 ? (
                     <div className="flex flex-col items-center justify-center py-12 text-center">
                        <FileText className="w-8 h-8 text-muted-foreground/50 mb-3" />
                        <p className="text-sm text-foreground font-medium">No Notes Yet</p>
                     </div>
                   ) : (
                      <div className="space-y-4 pt-1">
                        {localNotes.map(n => (
                          <div key={n.id} className={`rounded-xl border border-border p-3.5 bg-card shadow-sm relative transition-all ${n.pinned ? "ring-2 ring-yellow-500/30 bg-yellow-500/[0.03] border-yellow-500/20" : ""}`}>
                            <div className="flex items-start justify-between gap-3">
                               <p className="text-[13px] text-foreground leading-relaxed whitespace-pre-wrap flex-1">{n.note}</p>
                               <div className="flex items-center gap-1 shrink-0 -mt-1 -mr-1">
                                 <button onClick={() => handleTogglePin(n)} className="p-1.5 rounded hover:bg-accent transition-colors" title={n.pinned ? "Unpin note" : "Pin note"}>
                                     <Pin className={`w-3.5 h-3.5 ${n.pinned ? "text-yellow-500 fill-yellow-500 rotate-45" : "text-muted-foreground hover:text-foreground"}`} />
                                 </button>
                                 <button onClick={() => setDeleteNoteId(n.id)} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors">
                                    <Trash2 className="w-3.5 h-3.5" />
                                 </button>
                               </div>
                            </div>
                            <div className="flex items-center justify-between mt-3 text-[10px] text-muted-foreground font-medium">
                               <span>{n.agentName}</span>
                               <span>{new Date(n.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                            </div>
                         </div>
                       ))}
                     </div>
                   )}
                </div>
              </div>
            )}
            
            {/* TASKS TAB */}
            {rightTab === "Tasks" && organizationId && (
               <div className="h-full overflow-hidden">
                 <TasksPanel contactId={contact.id} contactType={type} organizationId={organizationId} agents={agents} />
               </div>
            )}
            
            {/* CAMPAIGNS TAB */}
            {rightTab === "Campaigns" && type === "lead" && (
               <div className="px-5 py-5 flex flex-col h-full">
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Dialer Campaigns</p>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      className="h-7 text-[10px] font-bold uppercase tracking-wider gap-1.5"
                      onClick={() => setAddToCampaignOpen(true)}
                    >
                      <Plus className="w-3 h-3" /> Add to Campaign
                    </Button>
                  </div>

                  {campaigns.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                       <p className="text-sm text-foreground font-medium">Not in any campaigns</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                       {campaigns.map(c => (
                         <div key={c.id} className="border border-border rounded-xl p-4 bg-card shadow-sm">
                            <div className="flex items-center justify-between mb-2">
                               <h4 className="font-semibold text-sm text-foreground truncate">{c.name}</h4>
                               <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${c.status === 'Active' ? 'bg-green-500/10 text-green-500' : 'bg-muted text-muted-foreground'}`}>{c.status}</span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                               <span className="capitalize">{c.type || 'Personal'}</span>
                            </div>
                         </div>
                       ))}
                    </div>
                  )}
               </div>
            )}
          </div>
        </div>
        </div>
        
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {type}</DialogTitle>
            <DialogDescription>Delete {formatName(`${contact.firstName || ''} ${contact.lastName || ''}`.trim())}? This permanently removes all associated data.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button variant="destructive" onClick={async () => { await onDelete(contact.id); setConfirmDelete(false); onClose(); }}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard Changes?</DialogTitle>
            <DialogDescription>You have unsaved edits in the contact profile. Leave without saving?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDiscard(false)}>Keep Editing</Button>
            <Button onClick={() => { setConfirmDiscard(false); onClose(); }}>Leave</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <Dialog open={!!deleteNoteId} onOpenChange={() => setDeleteNoteId(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Delete Note</DialogTitle>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteNoteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteNoteId && handleDeleteNote(deleteNoteId)}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MessageTemplatesPickerModal
        open={showTemplatesModal}
        onOpenChange={setShowTemplatesModal}
        channel={composeTab === "Email" ? "email" : "sms"}
        mergeInput={messageTemplateMergeInput}
        hasDraft={!!composeText.trim() || (composeTab === "Email" && !!emailSubject.trim())}
        onApply={({ body, subject }) => {
          setComposeText(body);
          if (subject !== null) setEmailSubject(subject);
        }}
      />

      <AppointmentModal
        open={showAppt}
        onClose={() => setShowAppt(false)}
        onSave={async (data) => {
          if (!organizationId || !user?.id) {
            toast.error("Cannot schedule appointment: missing organization or user context");
            return false;
          }

          const startDate = new Date(data.date);
          const tp = data.startTime.match(/(\d+):(\d+)\s*(AM|PM)/i);
          if (tp) { let h = parseInt(tp[1]); const m = parseInt(tp[2]); const ap = tp[3].toUpperCase(); if (ap === "PM" && h !== 12) h += 12; if (ap === "AM" && h === 12) h = 0; startDate.setHours(h, m, 0, 0); }
          const endDate = new Date(data.date);
          const ep = data.endTime.match(/(\d+):(\d+)\s*(AM|PM)/i);
          if (ep) { let h = parseInt(ep[1]); const m = parseInt(ep[2]); const ap = ep[3].toUpperCase(); if (ap === "PM" && h !== 12) h += 12; if (ap === "AM" && h === 12) h = 0; endDate.setHours(h, m, 0, 0); }

          // One write, through CalendarContext: keeps the modal's assignee as user_id, stamps
          // created_by = the scheduler and the organization, and updates calendar/reminder state.
          // contact_id comes from this contact — the modal emits an empty contactId here.
          try {
            await addAppointment({
              booking_request_id: data.booking_request_id,
              title: data.title,
              contact_name: data.contactName,
              contact_id: contact?.id ?? null,
              type: data.type,
              status: data.status,
              start_time: startDate.toISOString(),
              end_time: endDate.toISOString(),
              notes: data.notes,
              sync_source: "internal",
              user_id: data.user_id,
            });
          } catch {
            toast.error("Failed to schedule appointment");
            return false;
          }
          history.refresh();
          setShowAppt(false);
          setFollowUpsRefreshKey((k) => k + 1);
          toast.success("Appointment scheduled");
          return true;
        }}
        prefillContactName={contactDisplayName(contact) || undefined}
      />

      {type === "client" && canEditContact && <RecordPolicyModal key={`${organizationId}|${contact.id}`}
        open={showRecordPolicy} clientId={contact.id} primary={!contact.primaryPolicyId && !hasClientPolicyEvidence(contact)}
        onClose={() => setShowRecordPolicy(false)} onSaved={() => {
          history.refresh();
          toast.success("Policy and sale recorded");
          void onUpdate(contact.id, {}).catch(() => toast.error("Policy saved. Reopen this contact to refresh its details."));
        }} />}
      <ConvertLeadModal 
        open={showConvert}
        onClose={() => setShowConvert(false)}
        lead={type === 'lead' ? contact : null}
        onSuccess={(clientId) => {
          onConvert?.(clientId);
        }}
      />

      {type === "lead" && (
        <AddToCampaignModal
          open={addToCampaignOpen}
          onClose={() => setAddToCampaignOpen(false)}
          selectedContacts={[contact]}
          onSuccess={async () => {
            history.refresh();
            // Re-fetch campaigns local to this component
            const { data: campaignLinks } = await supabase
              .from("campaign_leads")
              .select("campaign_id, campaigns(id, name, type, status)")
              .eq("lead_id", contact.id);
            
            if (campaignLinks) {
              setCampaigns(campaignLinks.map((cl: any) => cl.campaigns).filter(Boolean));
            }
          }}
        />
      )}
    </div>
  );
};

export default FullScreenContactView;
