import React, { useState, useRef, useCallback, useMemo, useEffect } from "react";
import {
  X, Upload, CloudUpload, ArrowLeft, ArrowRight, Check, AlertTriangle,
  FileText, Loader2, CheckCircle2, Download, RefreshCw, Plus, Megaphone, Settings, Users,
} from "lucide-react";
import { Lead, LeadStatus, CustomField, PipelineStage, LeadSource } from "@/lib/types";
import { TagInput } from "@/components/shared/TagInput";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { normalizeUsState } from "@/utils/stateUtils";
import { useDOBImportValidation } from "@/hooks/useDOBImportValidation";
import { supabase } from "@/integrations/supabase/client";
import { addLeadsToCampaignBatched } from "@/lib/supabase-campaign-leads";
import { dedupeValidImportIds, type ImportCompletionStatus } from "@/lib/supabase-import-undo";
import {
  AGENTFLOW_FIELDS,
  CREATE_NEW_FIELD,
  DO_NOT_IMPORT,
  buildImportFieldOptions,
  classifyRequestedFieldName,
  customFieldOptionValue,
  findOptionByFieldName,
  isCustomFieldMapping,
  isReservedImportCustomFieldName,
  matchCsvHeaderToField,
  normalizeFieldName,
  resolveMappingToCanonicalName,
  type ImportFieldOption,
} from "@/lib/import-field-matching";
import {
  campaignTypesForStrategy,
  filterCampaignsForImport,
  participantIdsForImport,
  resolveCampaignOwnerId,
  validateImportCampaignSelection,
  type ImportAssignStrategy,
  type ImportCampaignType,
} from "@/lib/import-campaign-compatibility";
import {
  describeImportCompletion,
  retryImportCampaignAttachment,
  type CreateImportCampaignArgs,
} from "@/lib/supabase-import-campaign";
import { customFieldSchema } from "@/components/settings/contact-flow/contactFlowSchemas";
import { importCustomFieldsPayloadSchema } from "@/lib/import-campaign-schemas";
import { cn } from "@/lib/utils";
import { CUSTOM_FIELD_MESSAGES, isOrganizationWideCustomFieldConflict } from "@/lib/custom-field-errors";
import { mappingV2FlagOn } from "@/lib/google-sheets/mappingGate";
import { provisionStandardLeadFields, STANDARD_LEAD_FIELD_NAMES } from "@/lib/standard-lead-fields";
import { useAuth } from "@/contexts/AuthContext";
import {
  customFieldsSupabaseApi as customFieldsApi,
  pipelineSupabaseApi,
  leadSourcesSupabaseApi,
  contactManagementSettingsSupabaseApi,
} from "@/lib/supabase-settings";
import type { ContactManagementSettings } from "@/lib/types";

// ---- Types ----
interface ImportHistoryEntry {
  id: string;
  fileName: string;
  date: string;
  totalRecords: number;
  imported: number;
  duplicates: number;
  errors: number;
  importedLeadIds: string[];
  /** DB-derived completion status (Contacts Build 3). Null for legacy rows. */
  importCompletionStatus?: string | null;
  /** 'undone' once an import has been rolled back; null otherwise. */
  undoStatus?: string | null;
  campaignId?: string | null;
}

/** What the modal hands the parent to persist as an `import_history` row; parent returns the new row id. */
export interface ImportHistoryDraft {
  fileName: string;
  totalRecords: number;
  imported: number;
  duplicates: number;
  errors: number;
  /** Distinct, valid-UUID inserted lead ids (provenance / rollback source of truth). */
  importedLeadIds: string[];
  campaignId: string | null;
}

/** Server-computed completion outcome returned by the parent's finalize wrapper. */
export interface ImportFinalizeOutcome {
  status?: string | null;
  imported_count?: number;
  tagged_count?: number;
  /**
   * Truthful, server-derived attachment counts (from actual campaign_leads membership).
   * All FOUR categories of the partition must be declared — `applyAttachCounts` requires every
   * one to be a number before it records anything, so omitting `already_present` here made the
   * partition unreadable at the type level while the server always sends it.
   */
  attached_count?: number;
  already_present?: number;
  remaining_count?: number;
  ineligible_count?: number;
}

interface Conflict {
  imported_row: any;
  existing_db_row: any;
}

// AGENTFLOW_FIELDS / FIELD_VARIATIONS / the header matcher now live in
// `@/lib/import-field-matching` so custom fields participate in auto-detection and so
// the canonical name, the stable option id and the rendered label stay distinct.

const TEMPLATE_HEADERS = [
  "First Name", "Last Name", "Phone", "Email", "State", "Lead Source",
  "Age", "Date of Birth", "Best Time to Call", "Notes",
];

const TEMPLATE_ROWS = [
  ["John", "Smith", "(555) 111-2222", "john.smith@email.com", "FL", "Facebook Ads", "42", "05/12/1983", "Morning", "Interested in term life"],
  ["Jane", "Doe", "(555) 333-4444", "jane.doe@email.com", "TX", "Referral", "35", "08/23/1990", "Afternoon", "Referred by Mike T."],
];

// Redundant LEAD_STATUSES removed

function parseCSV(text: string): { headers: string[]; rows: string[][] } {
  // Strip a UTF-8 BOM if present — Excel and other spreadsheet tools routinely
  // emit CSVs that begin with a BOM (U+FEFF), which otherwise becomes an invisible
  // prefix on the first header and breaks the fuzzy-match against "First Name".
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

  const lines = text.split(/\r\n|\r|\n/).filter(l => l.trim());
  if (lines.length === 0) return { headers: [], rows: [] };

  const parseLine = (line: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        // Handle escaped double-quote ("") inside a quoted field.
        if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        result.push(current.trim()); current = "";
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };
  const headers = parseLine(lines[0]);
  const rows = lines.slice(1).map(parseLine).filter(r => r.some(cell => cell.length > 0));
  return { headers, rows };
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const trimmed = fullName.trim();
  if (!trimmed) return { firstName: "", lastName: "" };
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const uid = () => "l" + Math.random().toString(36).slice(2, 10);

// Campaign type for local use
interface CampaignOption {
  id: string;
  name: string;
  type: string;
  status: string;
  user_id?: string | null;
  assigned_agent_ids?: unknown;
}

type ImportAssignChoice = ImportAssignStrategy;

// ---- Component ----
interface ImportLeadsModalProps {
  open: boolean;
  onClose: () => void;
  existingLeads: Lead[];
  /** Persist an import_history row (real inserted IDs + campaign + auth/org) and return its id. Null = persistence failed (recoverable). */
  onPersistImportHistory: (draft: ImportHistoryDraft) => Promise<{ id: string } | null>;
  /** Compute + persist the import's completion status server-side; returns the DB-derived outcome. */
  onFinalizeImport: (importId: string) => Promise<ImportFinalizeOutcome | null>;
  campaigns?: CampaignOption[];
  /** Create a real campaign row and return its id (used when user chooses "Create new campaign" before import). */
  /**
   * Creates a real campaign row and returns its id. The owner/participant/strategy context
   * is part of the contract: an authorized Admin importing for a Specific Agent must create
   * a campaign OWNED BY that agent, which a browser INSERT structurally cannot do
   * (RLS campaigns_insert requires user_id = auth.uid()).
   */
  onCampaignCreated?: (campaign: CreateImportCampaignArgs) => Promise<{ id: string } | null>;
  organizationId?: string | null;
  currentUserId?: string;
  /** Shown next to "Assign to me" instead of the raw user id. */
  currentUserDisplayName?: string;
  agentProfiles?: { id: string; firstName: string; lastName: string }[];
  viewerRole?: string;
  viewerIsSuperAdmin?: boolean;
  /** IDs this user may assign imports to / include in rotation (Agents: self only). */
  assignableAgentIds?: string[];
  /** Render as a full-page view — no overlay, no backdrop, no fixed-width modal chrome. */
  renderAsPage?: boolean;
  /** Pre-select this campaign ID in the campaign picker (page mode entry point). */
  defaultCampaignId?: string;
  /** Called by "View Leads" in step 5 page mode; falls back to onClose() when unset. */
  onViewLeads?: () => void;
}

// A new viewer starts with their own settings and mapping state, including on a same-agency switch.
const ImportLeadsModal: React.FC<ImportLeadsModalProps> = props => {
  const { user, realProfile, isImpersonating } = useAuth();
  const scope = JSON.stringify([props.organizationId, props.currentUserId, user?.id, realProfile?.id,
    realProfile?.role, realProfile?.is_super_admin, props.viewerRole, props.viewerIsSuperAdmin, isImpersonating]);
  return <ScopedImportLeadsModal key={scope} {...props} />;
};

async function getLeadMappingFields(organizationId: string | null) {
  const fields = await customFieldsApi.getAll(organizationId);
  return fields.filter(f => f.active && f.appliesTo?.includes("Leads") && !isReservedImportCustomFieldName(f.name));
}

function fieldScopeLabel(field: CustomField, viewerId: string | undefined) {
  if (field.scope === "agency" || field.createdBy === null) return "Agency-wide";
  return field.createdBy && field.createdBy !== viewerId ? "Another user’s personal field" : "My personal field";
}

const ScopedImportLeadsModal: React.FC<ImportLeadsModalProps> = ({
  open,
  onClose,
  existingLeads,
  onPersistImportHistory,
  onFinalizeImport,
  campaigns = [],
  onCampaignCreated,
  organizationId = null,
  currentUserId,
  currentUserDisplayName = "",
  agentProfiles = [],
  viewerRole = "Agent",
  viewerIsSuperAdmin = false,
  assignableAgentIds,
  renderAsPage = false,
  defaultCampaignId,
  onViewLeads,
}) => {
  // "View As" is a read-only preview (AGENT_RULES #31): writes made here would run as the REAL operator.
  const { isImpersonating, realProfile } = useAuth();
  const [step, setStep] = useState(1);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  // Step 1
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);

  // Step 2
  /**
   * CSV column index -> STABLE option value (`Do Not Import`, a built-in field name, or
   * `custom:<uuid>`). Never the rendered label: the `(Custom)` suffix is UI decoration and
   * must never become canonical identity. Resolved back to the canonical field NAME at
   * submit time, because `leads.custom_fields` is keyed by name.
   */
  const [mappings, setMappings] = useState<Record<number, string>>({});
  const [activeLeadCustomFields, setActiveLeadCustomFields] = useState<CustomField[]>([]);
  // Columns whose custom-field creation was refused by the organization-wide name guard
  // for a definition this account cannot see. Keyed by column index; rendered beside the
  // column's select so the explanation outlives the toast.
  const [blockedFieldNotices, setBlockedFieldNotices] = useState<Record<number, string>>({});
  const [fieldBusy, setFieldBusy] = useState(false);
  const [fieldLoadError, setFieldLoadError] = useState(false);
  const fieldSession = useRef(0);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  /** Guards auto-detection so it runs once per uploaded file, never on every rerender. */
  const autoDetectedKeyRef = useRef<string | null>(null);
  const [cmsSettings, setCmsSettings] = useState<ContactManagementSettings | null>(null);
  const [creatingFieldForCol, setCreatingFieldForCol] = useState<number | null>(null);
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<CustomField["type"]>("Text");
  const [newFieldDropdownOpts, setNewFieldDropdownOpts] = useState("");
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [newFieldError, setNewFieldError] = useState("");

  // Step 3
  const [importAssignChoice, setImportAssignChoice] = useState<ImportAssignChoice>("myself");
  const [targetAgentId, setTargetAgentId] = useState<string>("");
  const [targetAgentIds, setTargetAgentIds] = useState<string[]>([]);

  const resolvedAssignableIds = useMemo(() => {
    const base = assignableAgentIds ?? agentProfiles.map((p) => p.id);
    return new Set(base.filter(Boolean));
  }, [assignableAgentIds, agentProfiles]);

  const agentAssignmentLocked = viewerRole === "Agent" && !viewerIsSuperAdmin;

  useEffect(() => {
    if (agentAssignmentLocked && importAssignChoice !== "myself") {
      setImportAssignChoice("myself");
    }
  }, [agentAssignmentLocked, importAssignChoice]);

  const effectiveImportAssign = agentAssignmentLocked ? "myself" : importAssignChoice;
  const [campaignMode, setCampaignMode] = useState<"existing" | "new" | "none">("none");
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const [campaignSearch, setCampaignSearch] = useState("");
  const [newCampaignName, setNewCampaignName] = useState("");
  const [newCampaignType, setNewCampaignType] = useState<ImportCampaignType>("Personal");
  const [newCampaignDesc, setNewCampaignDesc] = useState("");
  const [importStatus, setImportStatus] = useState<string>("New");
  const [pipelineStages, setPipelineStages] = useState<PipelineStage[]>([]);
  const [leadSources, setLeadSources] = useState<LeadSource[]>([]);
  const [selectedSource, setSelectedSource] = useState<string>("");
  const [tags, setTags] = useState<string[]>([]);
  const [sourceDropdownKey, setSourceDropdownKey] = useState(0);
  const [addingLeadSource, setAddingLeadSource] = useState(false);
  const [newLeadSourceDraft, setNewLeadSourceDraft] = useState("");
  const [savingLeadSource, setSavingLeadSource] = useState(false);

  // Step 4-5
  const [importProgress, setImportProgress] = useState(0);
  const [importResult, setImportResult] = useState<{ imported: number; duplicates: number; errors: number; conflicts?: Conflict[] } | null>(null);
  const [resolvingIndex, setResolvingIndex] = useState(0);
  // Provenance / finalization (Contacts Build 3)
  const [finalizeStatus, setFinalizeStatus] = useState<ImportCompletionStatus | null>(null);
  const [campaignAttachNote, setCampaignAttachNote] = useState<string | null>(null);
  const [provenanceError, setProvenanceError] = useState(false);
  const [savingProvenance, setSavingProvenance] = useState(false);
  /**
   * Server-reported attachment partition. Mutually exclusive and exhaustive:
   *   imported = attached + alreadyPresent + ineligible + remaining
   * `null` when the import targeted NO campaign — there is no attachment dimension at all, so no
   * attachment wording, counts or retry may be shown.
   */
  const [attachCounts, setAttachCounts] = useState<{
    attached: number; alreadyPresent: number; ineligible: number; remaining: number;
  } | null>(null);
  /** True only when this import actually targeted a campaign. */
  const [hadCampaignTarget, setHadCampaignTarget] = useState(false);
  /** The import_history id, kept so "Retry Campaign Attachment" can call the server. */
  const [finalizedImportId, setFinalizedImportId] = useState<string | null>(null);
  const [retryingAttach, setRetryingAttach] = useState(false);
  // Holds the inputs needed to retry provenance persistence WITHOUT re-running the lead import.
  const pendingProvenanceRef = useRef<{ draft: ImportHistoryDraft; resolvedCampaignId?: string } | null>(null);

  const reset = () => {
    setStep(1); setFile(null); setParsing(false); setCsvHeaders([]); setCsvRows([]);
    setMappings({}); setCreatingFieldForCol(null); setBlockedFieldNotices({});
    // `activeLeadCustomFields` is deliberately NOT cleared: it is still valid for this org and
    // session, and `loadSettings` only re-runs on an `open`/org change — clearing it here (as an
    // earlier revision did) left "Import Another File" with an empty field list and no reload.
    // `settingsLoaded` is likewise NOT cleared here for the same reason; the reopen path below
    // resets it so a new opening waits for THAT opening's authoritative result.
    autoDetectedKeyRef.current = null;
    setImportProgress(0); setImportResult(null); setResolvingIndex(0);
    setFinalizeStatus(null); setCampaignAttachNote(null); setProvenanceError(false); setSavingProvenance(false);
    setAttachCounts(null); setFinalizedImportId(null); setRetryingAttach(false);
    setHadCampaignTarget(false);
    pendingProvenanceRef.current = null;
    setImportAssignChoice("myself"); setTargetAgentId(""); setTargetAgentIds([]);
    setCampaignMode("none"); setSelectedCampaignId(""); setNewCampaignName("");
    setNewCampaignType("Personal"); setNewCampaignDesc("");
    setImportStatus(pipelineStages.find(s => s.isDefault)?.name || "New");
    setSelectedSource("");
    setTags([]);
    setSourceDropdownKey(0);
    setAddingLeadSource(false);
    setNewLeadSourceDraft("");
    setSavingLeadSource(false);
  };

  // ---- Fetch Settings ----
  useEffect(() => {
    // Each opening starts a fresh load; auto-detection waits for THIS opening's authoritative
    // custom-field result before it runs.
    const session = ++fieldSession.current;
    setActiveLeadCustomFields([]);
    setBlockedFieldNotices({});
    setFieldLoadError(false);
    setFieldBusy(false);
    setSettingsLoaded(false);

    async function loadSettings() {
      try {
        const [stages, sources, fields, settings] = await Promise.all([
          pipelineSupabaseApi.getLeadStages(organizationId),
          leadSourcesSupabaseApi.getAll(organizationId),
          getLeadMappingFields(organizationId).catch(() => {
            if (fieldSession.current === session) setFieldLoadError(true);
            return [];
          }),
          contactManagementSettingsSupabaseApi.getSettings(organizationId),
        ]);
        if (fieldSession.current !== session) return;
        setPipelineStages(stages);
        setLeadSources(sources);
        setActiveLeadCustomFields(fields);
        setCmsSettings(settings ?? null);
        if (stages.length > 0) {
          const defaultStage = stages.find(s => s.isDefault) || stages[0];
          setImportStatus(defaultStage.name);
        }
      } catch (err) {
        if (fieldSession.current !== session) return;
        console.error("Error loading settings in ImportLeadsModal:", err);
      } finally {
        // Unblocks auto-detection either way — a failed settings load must not leave the
        // mapper permanently unmapped.
        if (fieldSession.current === session) setSettingsLoaded(true);
      }
    }
    if (open) void loadSettings();
    return () => { fieldSession.current = session + 1; };
  }, [open, organizationId]);

  // Keep Lead Status select valid when pipeline stages load or change (avoids blank <select>).
  useEffect(() => {
    if (pipelineStages.length === 0) return;
    const names = pipelineStages.map(s => s.name);
    setImportStatus(prev => {
      if (names.includes(prev)) return prev;
      return (pipelineStages.find(s => s.isDefault) || pipelineStages[0]).name;
    });
  }, [pipelineStages]);

  // Pre-select a campaign when entering via page route with ?campaignId=xxx
  useEffect(() => {
    if (!defaultCampaignId) return;
    setSelectedCampaignId(defaultCampaignId);
    setCampaignMode("existing");
  }, [defaultCampaignId]);

  // ---- CSV Parsing ----
  const handleFile = useCallback((f: File) => {
    const isCsv = f.name.toLowerCase().endsWith(".csv") || f.type === "text/csv";
    if (!isCsv) {
      toast.error("Unsupported file — please upload a .csv file");
      return;
    }
    if (f.size > 50 * 1024 * 1024) {
      toast.error("File is too large — max size is 50MB");
      return;
    }
    if (f.size === 0) {
      toast.error("That CSV file is empty");
      return;
    }
    setFile(f);
    setParsing(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = (e.target?.result as string) || "";
        const { headers, rows } = parseCSV(text);
        if (headers.length === 0) {
          toast.error("No columns found in CSV. Check that it has a header row.");
          setFile(null);
          setParsing(false);
          return;
        }
        if (rows.length === 0) {
          toast.error("No data rows found in CSV — only a header is present.");
          setFile(null);
          setParsing(false);
          return;
        }
        setBlockedFieldNotices({});
        setCsvHeaders(headers);
        setCsvRows(rows);
        // Auto-detection deliberately does NOT run here: it must see the loaded custom
        // fields, which arrive asynchronously. The effect below runs it exactly once per
        // uploaded file, after the field list is available.
        setMappings({});
        autoDetectedKeyRef.current = null;
        setCreatingFieldForCol(null);
      } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
        toast.error(`Failed to parse CSV: ${err?.message || "unknown error"}`);
        setFile(null);
      } finally {
        setParsing(false);
      }
    };
    reader.onerror = () => {
      toast.error("Could not read the file — please try again");
      setFile(null);
      setParsing(false);
    };
    reader.readAsText(f);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }, [handleFile]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
  }, [handleFile]);

  // ---- Template Download ----
  const downloadTemplate = () => {
    const csvContent = [TEMPLATE_HEADERS.join(","), ...TEMPLATE_ROWS.map(r => r.map(v => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "agentflow_leads_template.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  // ---- Mapping options: stable value / canonical name / display label / kind ----
  // Physical rows sharing one normalized name collapse to ONE logical option here. The
  // scope/createdBy/createdAt fields feed the deterministic representative rule; they are
  // never used as identity.
  const fieldOptions = useMemo(() => buildImportFieldOptions(activeLeadCustomFields), [activeLeadCustomFields]);
  const customOptions = useMemo(() => fieldOptions.filter(o => o.kind === "custom"), [fieldOptions]);
  const fieldsByValue = useMemo(() => new Map(activeLeadCustomFields.map(f => [customFieldOptionValue(f.id), f])), [activeLeadCustomFields]);
  const optionLabels = useMemo(() => {
    const labels = new Map<string, string>();
    for (const option of customOptions) {
      const field = fieldsByValue.get(option.value)!;
      const members = (option.memberIds ?? []).map(id => fieldsByValue.get(customFieldOptionValue(id))!);
      const signatures = new Set(members.map(f => JSON.stringify([f.type, f.type === "Dropdown" ? f.dropdownOptions : null])));
      const typeLabel = signatures.size > 1 ? "Conflicting types or choices" : field.type;
      labels.set(option.value, `${option.canonicalName} · ${fieldScopeLabel(field, currentUserId)} · ${typeLabel}`);
    }
    return labels;
  }, [customOptions, fieldsByValue, currentUserId]);
  const optionsByValue = useMemo(() => {
    const byValue = new Map(fieldOptions.map(option => [option.value, option]));
    for (const option of customOptions) {
      for (const id of option.memberIds ?? []) byValue.set(customFieldOptionValue(id), option);
    }
    return byValue;
  }, [fieldOptions, customOptions]);

  const runAutoDetect = useCallback(
    (headers: string[], options: readonly ImportFieldOption[]) => {
      const autoMap: Record<number, string> = {};
      headers.forEach((h, i) => {
        autoMap[i] = matchCsvHeaderToField(h, options)?.value ?? DO_NOT_IMPORT;
      });
      setMappings(autoMap);
    },
    [],
  );

  // Runs auto-detection exactly ONCE per uploaded file, and only after the custom-field
  // list has loaded — so a header matching a custom field is selected on a later upload,
  // and so manual selections are never clobbered by a rerender or a list refresh.
  useEffect(() => {
    if (csvHeaders.length === 0 || !settingsLoaded) return;
    const key = `${csvHeaders.length}::${csvHeaders.join("\u0000")}`;
    if (autoDetectedKeyRef.current === key) return;
    autoDetectedKeyRef.current = key;
    runAutoDetect(csvHeaders, fieldOptions);
  }, [csvHeaders, settingsLoaded, fieldOptions, runAutoDetect]);

  // ---- Step 2 Validation ----
  const autoMatchedCount = useMemo(() => {
    return Object.values(mappings).filter(v => v !== DO_NOT_IMPORT).length;
  }, [mappings]);

  const phoneIsMapped = useMemo(() => Object.values(mappings).includes("Phone"), [mappings]);
  const nameIsMapped = useMemo(() => 
    Object.values(mappings).includes("First Name") || 
    Object.values(mappings).includes("Last Name") ||
    Object.values(mappings).includes("Full Name"), 
    [mappings]
  );

  const duplicateMappings = useMemo(() => {
    const vals = Object.entries(mappings).filter(([, v]) => v !== DO_NOT_IMPORT);
    const counts: Record<string, number[]> = {};
    vals.forEach(([i, v]) => { (counts[optionsByValue.get(v)?.value ?? v] ??= []).push(Number(i)); });
    return Object.entries(counts).filter(([, indices]) => indices.length > 1).flatMap(([, indices]) => indices);
  }, [mappings, optionsByValue]);

  const unmappedRequiredCustomFields = useMemo(() => {
    // Matched by CANONICAL NAME, not by physical id. A required field with several
    // physical rows exposes only its logical representative as an option, so an id-based
    // check could never be satisfied for the other rows and Continue would stay disabled
    // forever. The name is also what `leads.custom_fields` is actually keyed by.
    const mappedNames = new Set(
      Object.values(mappings)
        .map((v) => resolveMappingToCanonicalName(v, fieldOptions))
        .filter((n): n is string => Boolean(n))
        .map(normalizeFieldName),
    );
    const seen = new Set<string>();
    return activeLeadCustomFields
      .filter((f) => {
        if (!f.required) return false;
        const key = normalizeFieldName(f.name);
        if (mappedNames.has(key) || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((f) => f.name);
  }, [mappings, activeLeadCustomFields, fieldOptions]);

  const unmappedRequiredStandardFields = useMemo(() => {
    const setting = cmsSettings?.requiredFieldsLead ?? {};
    const mapped = new Set(Object.values(mappings));
    // Phone/Last Name already covered by phoneIsMapped/nameIsMapped.
    const labels = ["Email", "State", "Lead Source", "Date of Birth", "Age", "Best Time to Call"];
    return labels.filter((l) => setting[l] && !mapped.has(l));
  }, [mappings, cmsSettings]);

  const canContinueStep2 =
    settingsLoaded && !fieldBusy && !fieldLoadError &&
    !Object.values(mappings).some(v => isCustomFieldMapping(v) && !fieldsByValue.has(v)) &&
    phoneIsMapped &&
    nameIsMapped &&
    duplicateMappings.length === 0 &&
    unmappedRequiredCustomFields.length === 0 &&
    unmappedRequiredStandardFields.length === 0;

  const setMapping = (colIdx: number, value: string) => {
    if (value === CREATE_NEW_FIELD) {
      setCreatingFieldForCol(colIdx);
      setNewFieldLabel(csvHeaders[colIdx] || "");
      setNewFieldType("Text");
      setNewFieldDropdownOpts("");
      setNewFieldRequired(false);
      setNewFieldError("");
      return;
    }
    setBlockedFieldNotices(prev => {
      if (!(colIdx in prev)) return prev;
      const next = { ...prev };
      delete next[colIdx];
      return next;
    });
    setMappings(prev => ({ ...prev, [colIdx]: value }));
  };

  const refreshFields = async (session: number) => {
    const fields = await getLeadMappingFields(organizationId);
    if (session !== fieldSession.current) return null;
    setActiveLeadCustomFields(fields);
    setFieldLoadError(false);
    return fields;
  };

  const refreshMappingFields = async () => {
    const session = fieldSession.current;
    setFieldBusy(true);
    try {
      if (await refreshFields(session)) setBlockedFieldNotices({});
    } catch {
      if (fieldSession.current === session) setFieldLoadError(true);
    } finally {
      if (fieldSession.current === session) setFieldBusy(false);
    }
  };

  const handleCreateCustomField = async () => {
    const session = fieldSession.current;
    if (!newFieldLabel.trim() || creatingFieldForCol === null) return;
    // The INSERT stamps created_by = auth.uid() — the REAL operator — so under "View As" the field would
    // belong to the operator, not to the user being viewed. Refuse before classification or any network
    // call and keep the original column mapping.
    if (isImpersonating) {
      setNewFieldError(CUSTOM_FIELD_MESSAGES.viewAs);
      toast.error(CUSTOM_FIELD_MESSAGES.viewAs);
      return;
    }
    const trimmedName = newFieldLabel.trim();
    const targetCol = creatingFieldForCol;

    if (isReservedImportCustomFieldName(trimmedName) && normalizeFieldName(trimmedName) !== "full name") {
      setNewFieldError("AgentFlow uses this name for import metadata. Choose a different name.");
      return;
    }

    // The canonical name is never decorated: "(Custom)" is UI-only and must not be typed
    // into or persisted as part of a field name.
    if (/\(\s*custom\s*\)/i.test(trimmedName)) {
      setNewFieldError('Leave "(Custom)" out of the name — it is added automatically in the list.');
      return;
    }

    const dropdownOptions =
      newFieldType === "Dropdown"
        ? newFieldDropdownOpts.split(",").map((o) => o.trim()).filter(Boolean)
        : [];

    // Shape validation uses the SHARED customFieldSchema — the same contract the Settings
    // form validates against. Previously this path bypassed Zod entirely, so a 200-character
    // CSV header became a 200-character field name via import while Settings rejected it.
    const parsed = customFieldSchema.safeParse({
      name: trimmedName,
      type: newFieldType,
      appliesTo: ["Leads"],
      required: newFieldRequired,
      active: true,
      defaultValue: "",
      dropdownOptions,
      orgWide: false,
    });
    if (!parsed.success) {
      setNewFieldError(parsed.error.issues[0]?.message ?? "That field is not valid.");
      return;
    }

    // REUSE BEFORE CREATE. Uniqueness uses the SAME normalization as the matcher, so the
    // guard and auto-detection can never disagree. (Business rule, deliberately not
    // encoded in Zod.) Within an organization a normalized name is ONE logical field, so
    // an existing one is selected rather than duplicated.

    // The SAME classifier Settings > Contact Management uses, so the two ingresses can
    // never disagree with each other or with auto-detection.
    // Standard fields (Address, City, ZIP Code) are agency-wide; behind the mapping v2 build flag they are added for the
    // agency by an Admin and never created as a personal copy. Flag off: exactly the previous classification.
    const verdict = classifyRequestedFieldName(trimmedName, activeLeadCustomFields,
      mappingV2FlagOn() ? { standardNames: STANDARD_LEAD_FIELD_NAMES } : undefined);

    const showNotice = (notice: string) => {
      setBlockedFieldNotices(prev => ({ ...prev, [targetCol]: notice }));
      setCreatingFieldForCol(null);
      setNewFieldError("");
      toast.error(notice);
    };
    const reuse = (option: ImportFieldOption, rows: CustomField[]) => {
      const members = rows.filter(f => option.memberIds?.includes(f.id));
      const differentType = members.some(f => f.type !== parsed.data.type ||
        (f.type === "Dropdown" && JSON.stringify(f.dropdownOptions ?? []) !== JSON.stringify(dropdownOptions)));
      if (differentType) {
        const types = [...new Set(members.map(f => f.type))].join(" and ");
        showNotice(`${option.canonicalName} already exists (${types}). Its type or choices differ from this request. Select the existing field from the list to use it.`);
        return;
      }
      setMapping(targetCol, option.value);
      setCreatingFieldForCol(null);
      setNewFieldError("");
      toast.success(`${option.canonicalName} already exists and was selected.`);
    };
    const refreshAfterOperation = async (failure: string) => {
      try {
        return await refreshFields(session);
      } catch {
        if (fieldSession.current === session) {
          setFieldLoadError(true);
          showNotice(failure);
        }
        return null;
      }
    };
    if (verdict.kind === "standard") {
      const canAdd = realProfile?.role === "Admin" || realProfile?.is_super_admin === true;
      if (!canAdd) { showNotice(`${verdict.name} is a standard field shared by your agency. Ask an Admin to add it, then refresh fields.`); return; }
      setFieldBusy(true);
      try {
        await provisionStandardLeadFields(false);
        if (session !== fieldSession.current) return;
        const refreshed = await refreshAfterOperation("Standard field setup finished. Refresh fields to see which definitions are available.");
        if (!refreshed) return;
        const option = findOptionByFieldName(verdict.name, buildImportFieldOptions(refreshed), "custom");
        if (!option) { showNotice(CUSTOM_FIELD_MESSAGES.mappingUnavailable); return; }
        reuse(option, refreshed);
      } catch (err) {
        if (session === fieldSession.current) setNewFieldError(err instanceof Error ? err.message : "Standard field setup failed.");
      } finally {
        if (session === fieldSession.current) setFieldBusy(false);
      }
      return;
    }

    // 1. An AgentFlow built-in wins: map the column to it instead of shadowing it.
    if (verdict.kind === "builtin") {
      const builtIn = findOptionByFieldName(verdict.builtInName, fieldOptions, "standard");
      if (builtIn) {
        setMapping(targetCol, builtIn.value);
        setCreatingFieldForCol(null);
        setNewFieldError("");
        toast.success(`'${builtIn.canonicalName}' is a built-in AgentFlow field — this column was mapped to it.`);
        return;
      }
    }

    // 2. An existing LOGICAL custom field the caller can see: select it, insert nothing.
    if (verdict.kind === "existing") {
      const existingCustom = fieldOptions.find(
        (o) => o.kind === "custom" && o.memberIds?.includes(verdict.field.id),
      );
      if (existingCustom) {
        reuse(existingCustom, activeLeadCustomFields);
        return;
      }
    }

    setNewFieldError("");
    setFieldBusy(true);
    try {
      // Use the RETURNED row: its id is the stable mapping identity and its name is the
      // canonical server-side value (never the local input string).
      const created = await customFieldsApi.create({
        name: parsed.data.name,
        type: parsed.data.type,
        appliesTo: ["Leads"],
        required: parsed.data.required,
        active: true,
        defaultValue: "",
        dropdownOptions,
      }, organizationId);

      if (fieldSession.current !== session) return;
      if (!created?.id) {
        // No authoritative row => no mapping. Never leave a false selection behind.
        setNewFieldError("The field was not created. Try again.");
        return;
      }

      // Add to the option list and map the originating column in the SAME commit, so no
      // render can observe the field without its mapping.
      setActiveLeadCustomFields(prev => [...prev, created]);
      setMapping(targetCol, customFieldOptionValue(created.id));
      setCreatingFieldForCol(null);
      toast.success(`Custom field '${created.name}' created`);
    } catch (err) {
      if (session !== fieldSession.current) return;
      if (isOrganizationWideCustomFieldConflict(err)) {
        const refreshed = await refreshAfterOperation("This name already exists. Refresh fields to check whether it is available for Lead mapping.");
        if (!refreshed) return;
        const option = findOptionByFieldName(trimmedName, buildImportFieldOptions(refreshed), "custom");
        if (option) reuse(option, refreshed);
        else showNotice(CUSTOM_FIELD_MESSAGES.mappingUnavailable);
        return;
      }
      // Creation failed: the column keeps whatever it had. No false mapping.
      const message = err instanceof Error ? err.message : "Failed to create custom field";
      toast.error(message);
      setNewFieldError(message);
    } finally {
      if (session === fieldSession.current) setFieldBusy(false);
    }
  };

  const cancelCreateField = () => {
    setCreatingFieldForCol(null);
    setNewFieldError("");
  };

  const autoDetectAgain = () => runAutoDetect(csvHeaders, fieldOptions);

  const {
    analysisResult,
    dobMapped,
    fieldToColIdx: importFieldToColIdx,
    formatPreviewDOB,
    parseDOBForImport,
  } = useDOBImportValidation(csvRows, mappings, existingLeads);

  const readyCount = analysisResult.filter(r => r.status === "ready").length;
  const dupCount = analysisResult.filter(r => r.status === "duplicate").length;
  const errorCount = analysisResult.filter(r => r.status === "error").length;
  const importableCount = readyCount + dupCount; // Duplicates evaluated by Edge logic!

  // ---- Tags ----
  const addTag = (tag: string) => {
    const t = tag.trim();
    if (t && !tags.includes(t)) setTags(prev => [...prev, t]);
  };

  const saveNewLeadSourceInline = async () => {
    const name = newLeadSourceDraft.trim();
    if (!name) return;
    if (!organizationId) {
      toast.error("Organization is not loaded yet. Please try again in a moment.");
      return;
    }
    setSavingLeadSource(true);
    try {
      const nextOrder = leadSources.length === 0 ? 0 : Math.max(...leadSources.map(s => s.order), 0) + 1;
      const created = await leadSourcesSupabaseApi.create(
        { name, color: "#3B82F6", active: true, order: nextOrder },
        organizationId
      );
      setLeadSources(prev => [...prev, created].sort((a, b) => a.order - b.order));
      setSelectedSource(created.name);
      setAddingLeadSource(false);
      setNewLeadSourceDraft("");
      setSourceDropdownKey(k => k + 1);
      toast.success(`Lead source "${created.name}" saved`);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Could not save lead source";
      toast.error(msg);
    } finally {
      setSavingLeadSource(false);
    }
  };

  const importMyselfCaption = useMemo(() => {
    const fromProp = currentUserDisplayName?.trim();
    if (fromProp) return fromProp;
    const r = agentProfiles.find((p) => p.id === currentUserId);
    const n = r ? `${r.firstName} ${r.lastName}`.trim() : "";
    return n || "";
  }, [currentUserDisplayName, agentProfiles, currentUserId]);

  // ---- Import ↔ campaign compatibility ----
  // The agents this import will actually assign leads to. The server re-derives and
  // re-authorizes all of this; the frontend filter is UX only, never authorization.
  const importAgentIds = useMemo(() => {
    if (effectiveImportAssign === "specific_agent") return targetAgentId ? [targetAgentId] : [];
    if (effectiveImportAssign === "round_robin") return targetAgentIds;
    return [];
  }, [effectiveImportAssign, targetAgentId, targetAgentIds]);

  const importCtx = useMemo(
    () => ({
      strategy: effectiveImportAssign as ImportAssignStrategy,
      currentUserId: currentUserId ?? "",
      agentIds: importAgentIds,
    }),
    [effectiveImportAssign, currentUserId, importAgentIds],
  );

  /** Campaign types that may be created NEW for this strategy (Personal is withheld for
   *  Round Robin and Unassigned — those leads can never satisfy a single-owner campaign). */
  const allowedNewCampaignTypes = useMemo(
    () => campaignTypesForStrategy(importCtx.strategy),
    [importCtx.strategy],
  );

  // Filter for ALL strategies now, not just "unassigned": a predictable attachment
  // failure must not be offered in the picker.
  const campaignPoolForPicker = useMemo(
    () => filterCampaignsForImport(campaigns, importCtx),
    [campaigns, importCtx],
  );

  const filteredCampaigns = useMemo(() => {
    if (!campaignSearch) return campaignPoolForPicker;
    const q = campaignSearch.toLowerCase();
    return campaignPoolForPicker.filter(c => c.name.toLowerCase().includes(q));
  }, [campaignPoolForPicker, campaignSearch]);

  // Keep the new-campaign type and the selected existing campaign valid as the strategy changes.
  useEffect(() => {
    setNewCampaignType((t) => (allowedNewCampaignTypes.includes(t) ? t : allowedNewCampaignTypes[0]));
  }, [allowedNewCampaignTypes]);

  useEffect(() => {
    if (effectiveImportAssign === "unassigned" && campaignMode === "none") {
      setCampaignMode("existing");
      return;
    }
    if (
      campaignMode === "existing" &&
      selectedCampaignId &&
      !campaignPoolForPicker.some((c) => c.id === selectedCampaignId)
    ) {
      setSelectedCampaignId("");
    }
  }, [effectiveImportAssign, campaignMode, selectedCampaignId, campaignPoolForPicker]);

  const assignmentSelectionValid = useMemo(() => {
    if (effectiveImportAssign === "specific_agent") {
      if (!targetAgentId || !resolvedAssignableIds.has(targetAgentId)) return false;
    }
    if (effectiveImportAssign === "round_robin") {
      if (targetAgentIds.length === 0) return false;
      if (!targetAgentIds.every((id) => resolvedAssignableIds.has(id))) return false;
    }
    return (
      validateImportCampaignSelection({
        ctx: importCtx,
        mode: campaignMode,
        existingCampaign: campaigns.find((c) => c.id === selectedCampaignId) ?? null,
        newType: newCampaignType,
        newName: newCampaignName,
      }) === null
    );
  }, [
    effectiveImportAssign,
    targetAgentId,
    targetAgentIds,
    resolvedAssignableIds,
    importCtx,
    campaignMode,
    selectedCampaignId,
    campaigns,
    newCampaignName,
    newCampaignType,
  ]);

  const optionalCampaignBlockValid = useMemo(() => {
    if (effectiveImportAssign === "unassigned") return true;
    if (campaignMode === "none") return true;
    if (campaignMode === "existing") return !!selectedCampaignId;
    return !!newCampaignName.trim();
  }, [effectiveImportAssign, campaignMode, selectedCampaignId, newCampaignName]);

  const canStartImportStep3 =
    canContinueStep2 && importableCount > 0 && assignmentSelectionValid && optionalCampaignBlockValid;

  // ---- Provenance + finalize (Contacts Build 3) ----
  // Persists the import_history row (real inserted IDs), tags campaign queue rows with that history id,
  // then finalizes the DB-derived completion status. Reusable so a failed provenance persist can be
  // retried WITHOUT re-running the lead import.
  const runProvenanceAndFinalize = async (draft: ImportHistoryDraft, resolvedCampaignId?: string) => {
    setSavingProvenance(true);
    try {
      let importId: string | null = null;
      try {
        const res = await onPersistImportHistory(draft);
        importId = res?.id ?? null;
      } catch {
        importId = null;
      }

      if (!importId) {
        // Leads were created, but provenance failed to save — recoverable (no re-import).
        pendingProvenanceRef.current = { draft, resolvedCampaignId };
        setProvenanceError(true);
        return;
      }
      setProvenanceError(false);
      pendingProvenanceRef.current = null;
      setFinalizedImportId(importId);
      setHadCampaignTarget(Boolean(resolvedCampaignId));

      // Tag-at-insert: stamp every queue row this import creates with the history id. Best-effort —
      // a failed/partial attach must NOT delete imported leads; finalize records the true DB state.
      if (resolvedCampaignId && draft.importedLeadIds.length > 0) {
        try {
          const { added, skipped } = await addLeadsToCampaignBatched(
            resolvedCampaignId,
            draft.importedLeadIds,
            importId,
          );
          if (skipped > 0) {
            setCampaignAttachNote(`${added} added to campaign · ${skipped} not added.`);
          }
        } catch (campErr: unknown) {
          const msg = campErr instanceof Error ? campErr.message : "Unknown error";
          setCampaignAttachNote(`Leads imported, but adding them to the campaign failed: ${msg}`);
        }
      }

      // Always finalize — even after an attach throw/partial — so the audit row reflects true DB state.
      // The server derives the status from ACTUAL campaign_leads membership, so a 0/N attach
      // now finalizes as `campaign_failed` rather than the old false `completed_with_skips`.
      try {
        const outcome = await onFinalizeImport(importId);
        setFinalizeStatus((outcome?.status ?? null) as ImportCompletionStatus | null);
        applyAttachCounts(outcome);
      } catch {
        setFinalizeStatus(null);
      }
    } finally {
      setSavingProvenance(false);
    }
  };

  /**
   * Records the server's truthful partition. Never computed client-side, and never invented:
   * when any category is absent (a no-campaign import returns them all as null) NOTHING is set,
   * so the UI shows no attachment counts at all rather than a misleading zero.
   */
  const applyAttachCounts = (o: ImportFinalizeOutcome | null | undefined) => {
    if (!o) return;
    const attached = o.attached_count;
    const already = o.already_present;
    const ineligible = o.ineligible_count;
    const remaining = o.remaining_count;
    if (
      typeof attached !== "number" || typeof already !== "number" ||
      typeof ineligible !== "number" || typeof remaining !== "number"
    ) {
      setAttachCounts(null);
      return;
    }
    setAttachCounts({ attached, alreadyPresent: already, ineligible, remaining });
  };

  /**
   * Retries ONLY the campaign attachment. Server-authorized, idempotent, concurrency-safe,
   * and bounded to `import_history.imported_lead_ids` — the client sends just the import id
   * and can neither re-run the lead import nor attach unrelated leads.
   */
  const handleRetryAttachment = async () => {
    if (!finalizedImportId || retryingAttach) return;
    setRetryingAttach(true);
    try {
      const res = await retryImportCampaignAttachment(finalizedImportId);
      // Explicit `=== false`, not `!res.ok`: without strictNullChecks the inferred literal
      // discriminants are optional, so only an explicit comparison narrows the refusal branch.
      if (res.ok === false) {
        toast.error(`Retry not possible: ${res.reason ?? "unknown reason"}`);
        return;
      }
      setFinalizeStatus((res.status ?? null) as ImportCompletionStatus | null);
      applyAttachCounts(res as ImportFinalizeOutcome);
      setCampaignAttachNote(null);
      if ((res.newly_attached ?? 0) > 0) {
        toast.success(`${res.newly_attached} more lead(s) attached to the campaign.`);
      } else {
        toast.info("Nothing further could be attached.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Retry failed");
    } finally {
      setRetryingAttach(false);
    }
  };

  const retryProvenance = async () => {
    const pending = pendingProvenanceRef.current;
    if (!pending) return;
    await runProvenanceAndFinalize(pending.draft, pending.resolvedCampaignId);
  };

  // ---- Step 4-5: Import ----
  const doImport = async () => {
    if (!organizationId || !currentUserId) {
      toast.error("Your account context isn't loaded yet. Refresh the page and try again.");
      return;
    }

    if (!canContinueStep2) {
      setStep(2);
      toast.error("Review your field mappings before importing.");
      return;
    }

    let resolvedCampaignId: string | undefined;

    // Submit-time re-validation. The picker already filters, but a stale UI (or a client
    // whose state was manipulated) must not get past this — and the server re-enforces
    // every rule again in create_import_campaign / add_leads_to_campaign.
    const selectionError = validateImportCampaignSelection({
      ctx: importCtx,
      mode: campaignMode,
      existingCampaign: campaigns.find((c) => c.id === selectedCampaignId) ?? null,
      newType: newCampaignType,
      newName: newCampaignName,
    });
    if (selectionError) {
      toast.error(selectionError);
      return;
    }

    if (campaignMode === "existing") {
      resolvedCampaignId = selectedCampaignId;
    } else if (campaignMode === "new") {
      if (!onCampaignCreated) {
        toast.error("Campaign creation is not available. Try again or contact support.");
        return;
      }
      const created = await onCampaignCreated({
        name: newCampaignName.trim(),
        type: newCampaignType,
        description: newCampaignDesc.trim(),
        // The selected agent becomes the operational owner of a new Personal campaign;
        // created_by stays the authenticated importer (written server-side).
        ownerId: resolveCampaignOwnerId(newCampaignType, importCtx),
        participantIds: participantIdsForImport(newCampaignType, importCtx),
        strategy: importCtx.strategy,
      });
      if (!created?.id) {
        toast.error("Could not create the campaign — import was not started.");
        return;
      }
      resolvedCampaignId = created.id;
    }

    setStep(4);
    setImportProgress(20);

    const getVal = (row: string[], field: string) => {
      const idx = importFieldToColIdx[field];
      return idx !== undefined ? row[idx]?.trim() || "" : "";
    };

    const contactData = analysisResult
      .filter(r => r.status === "ready" || r.status === "duplicate")
      .map(r => {
        const rawFullName = getVal(r.row, "Full Name");
        let firstName = getVal(r.row, "First Name");
        let lastName = getVal(r.row, "Last Name");

        if (!firstName && !lastName && rawFullName) {
          const split = splitFullName(rawFullName);
          firstName = split.firstName;
          lastName = split.lastName;
        }

        const customFieldsData: Record<string, any> = {
          ...(tags.length > 0 ? { tags } : {}),
          ...(rawFullName ? { "Full Name": rawFullName } : {}),
        };

        // Mappings hold STABLE option values; the payload is keyed by the CANONICAL NAME
        // because `leads.custom_fields` is a flat JSONB object keyed by field name and no
        // rename propagation exists. A decorated label can never reach this object.
        Object.entries(mappings).forEach(([idx, value]) => {
          if (value === DO_NOT_IMPORT) return;
          if ((AGENTFLOW_FIELDS as readonly string[]).includes(value)) return;
          const canonical = fieldsByValue.get(value)?.name;
          if (!canonical || canonical === "Full Name") return;
          const val = r.row[Number(idx)]?.trim();
          if (val) customFieldsData[canonical] = val;
        });

        return {
          firstName, lastName, 
          phone: getVal(r.row, "Phone"), 
          email: getVal(r.row, "Email"),
          state: normalizeUsState(getVal(r.row, "State")),
          status: importStatus,
          leadSource: selectedSource || getVal(r.row, "Lead Source"), 
          leadScore: 5,
          age: parseInt(getVal(r.row, "Age")) || undefined,
          dateOfBirth: parseDOBForImport(getVal(r.row, "Date of Birth")),
          bestTimeToCall: getVal(r.row, "Best Time to Call") || undefined,
          notes: getVal(r.row, "Notes") || undefined,
          customFields: customFieldsData
        };
      });

    // BOUNDARY GUARD — the import-contacts Edge Function is UNCHANGED and stores this object
    // verbatim into `leads.custom_fields`, which is keyed by CANONICAL FIELD NAME. Assert that
    // no stable option value (`custom:<uuid>`), bare database UUID, or "(Custom)" label ever
    // becomes a payload key. A failure here is a programming error, not user input, so it
    // aborts the import rather than persisting a corrupted shape.
    for (const row of contactData) {
      const check = importCustomFieldsPayloadSchema.safeParse(row.customFields);
      if (!check.success) {
        console.error("Custom-field payload contract violation:", check.error.issues);
        toast.error("Import aborted: the custom-field mapping produced an invalid payload.");
        setStep(3);
        return;
      }
    }

    setImportProgress(60);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error("Your session has expired. Please refresh the page and try again.");
        setStep(3);
        return;
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/import-contacts`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${session.access_token}`,
            "apikey": import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({
            type: "leads",
            contactData,
            assignment:
              effectiveImportAssign === "myself"
                ? { strategy: "self" }
                : effectiveImportAssign === "specific_agent"
                  ? { strategy: "specific_agent", targetAgentId }
                  : effectiveImportAssign === "round_robin"
                    ? {
                        strategy: "round_robin",
                        targetAgentIds: targetAgentIds.filter((id) =>
                          resolvedAssignableIds.has(id),
                        ),
                      }
                    : { strategy: "unassigned" },
            duplicateDetectionRule: cmsSettings?.duplicateDetectionRule ?? "phone_or_email",
            duplicateDetectionScope: cmsSettings?.duplicateDetectionScope ?? "all_agents",
            csvAction: cmsSettings?.csvAction ?? "flag",
          }),
        }
      );

      let data: any;
      try {
        data = await response.json();
      } catch {
        throw new Error(`Import failed (${response.status}) — non-JSON response from server`);
      }

      setImportProgress(100);

      if (!response.ok || !data?.success) {
        const detail = data?.stage ? ` [${data.stage}]` : "";
        throw new Error((data?.error || `Import failed (${response.status})`) + detail);
      }

      // Provenance source of truth = the actual inserted lead ids (newly created only; updated
      // duplicates are NOT returned here, so they are never rollback candidates). Keep only distinct,
      // valid UUIDs and reconcile against the reported imported count.
      const insertedLeadIds: string[] = dedupeValidImportIds(data.inserted_lead_ids);

      if (insertedLeadIds.length !== (data.imported ?? 0)) {
        toast.message(
          `Note: ${insertedLeadIds.length} lead ID(s) recorded vs ${data.imported} reported imported. Undo uses the recorded IDs.`,
          { duration: 6000 },
        );
      }

      setImportResult({
        imported: data.imported,
        duplicates: data.conflicts_count,
        errors: errorCount,
        conflicts: data.conflicts,
      });

      setStep(5);

      if (insertedLeadIds.length > 0) {
        const draft: ImportHistoryDraft = {
          fileName: file?.name || "unknown.csv",
          totalRecords: csvRows.length,
          imported: data.imported,
          duplicates: data.conflicts_count,
          errors: errorCount,
          importedLeadIds: insertedLeadIds,
          campaignId: resolvedCampaignId ?? null,
        };
        await runProvenanceAndFinalize(draft, resolvedCampaignId);
      }

    } catch (err: any) {
      toast.error(`Import failed: ${err.message}`);
      setStep(3); // Go back on error
    }
  };

  if (!open && !renderAsPage) return null;

  // ---- Step 1 UI: Upload ----
  const renderStep1 = () => (
    <div className={cn("flex flex-col items-center w-full", !renderAsPage && "justify-center h-full")}>
      {!file ? (
        <div
          className={`border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors duration-150 w-full ${
            dragOver ? "border-primary bg-primary/5" : "border-border bg-muted/30 hover:border-primary/50 hover:bg-muted/50"
          }`}
          onClick={() => fileRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <CloudUpload className="w-8 h-8 text-primary mx-auto mb-3" />
          <p className="text-foreground text-base font-medium">Drop your CSV file here</p>
          <p className="text-muted-foreground text-sm mt-1">or click to browse files</p>
          <p className="text-muted-foreground/60 text-xs mt-3">Accepts .csv files only — max 50MB</p>
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFileInput} />
        </div>
      ) : parsing ? (
        <div className="border rounded-lg p-8 bg-muted/30 space-y-3 w-full">
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-primary" />
            <span className="text-foreground font-medium">{file.name}</span>
            <span className="text-muted-foreground text-sm">{formatFileSize(file.size)}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" /> Processing...
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-primary/50 rounded-full animate-pulse w-2/3" />
          </div>
        </div>
      ) : (
        <div className="border rounded-lg p-6 bg-muted/30 w-full">
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-primary" />
            <div className="flex-1">
              <p className="text-foreground font-medium">{file.name}</p>
              <p className="text-muted-foreground text-sm">{formatFileSize(file.size)} · {csvRows.length} rows detected</p>
            </div>
            <CheckCircle2 className="w-5 h-5 text-green-500" />
            <button onClick={() => { setFile(null); setCsvHeaders([]); setCsvRows([]); }} className="text-muted-foreground hover:text-foreground transition-colors duration-150">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <button onClick={downloadTemplate} className="flex items-center gap-2 text-sm text-primary hover:underline mt-3">
        <Download className="w-4 h-4" /> Need a template?
      </button>
    </div>
  );

  // ---- Step 2 UI: Field Mapping ----
  const renderStep2 = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          <span className={autoMatchedCount === csvHeaders.length ? "text-green-500" : "text-yellow-500"}>
            {autoMatchedCount} of {csvHeaders.length} columns auto-matched
          </span>
        </p>
        <button type="button" onClick={refreshMappingFields} disabled={fieldBusy || !settingsLoaded}
          className="text-sm text-primary hover:underline disabled:opacity-50">Refresh fields</button>
        <button disabled={fieldBusy || !settingsLoaded} onClick={autoDetectAgain} className="text-sm text-primary hover:underline flex items-center gap-1">
          <RefreshCw className="w-3 h-3" /> Auto-detect again
        </button>
      </div>

      {fieldLoadError && <p role="status" className="text-sm text-destructive">Fields could not be loaded. Select Refresh fields to retry.</p>}

      {!phoneIsMapped && (
        <div className="flex items-center gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-sm text-destructive">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Phone is required to import leads. Please map a column to Phone before continuing.
        </div>
      )}
      {!nameIsMapped && phoneIsMapped && (
        <div className="flex items-center gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-sm text-destructive">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Either First Name or Last Name must be mapped.
        </div>
      )}
      {unmappedRequiredStandardFields.length > 0 && (
        <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-sm text-destructive">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            Required fields not mapped: {unmappedRequiredStandardFields.join(", ")}.
          </div>
        </div>
      )}
      {unmappedRequiredCustomFields.length > 0 && (
        <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-sm text-destructive">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            Required custom fields not mapped: {unmappedRequiredCustomFields.join(", ")}.
          </div>
        </div>
      )}

      {/* Create Custom Field inline form */}
      {creatingFieldForCol !== null && (
        <div className="border border-primary/30 bg-muted/50 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-foreground">Create Custom Field</h4>
            <button onClick={cancelCreateField} disabled={fieldBusy} className="text-muted-foreground hover:text-foreground transition-colors duration-150">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-muted-foreground">New custom fields are personal. {mappingV2FlagOn() && "An Admin can add standard fields for the agency. "}An Admin can share their own personal field, and a Super Admin can share another owner’s field in this agency.</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Field Label *</label>
              <input
                value={newFieldLabel}
                onChange={e => { setNewFieldLabel(e.target.value); setNewFieldError(""); }}
                className={`w-full h-8 px-2 rounded-md bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none border ${newFieldError ? "border-destructive" : "border-border"}`}
                placeholder="Field name"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Field Type</label>
              <select
                value={newFieldType}
                onChange={e => setNewFieldType(e.target.value as CustomField["type"])}
                className="w-full h-8 px-2 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none"
              >
                <option value="Text">Text</option>
                <option value="Number">Number</option>
                <option value="Date">Date</option>
                <option value="Email">Email</option>
                <option value="Phone">Phone number</option>
                <option value="Dropdown">Dropdown</option>
              </select>
            </div>
          </div>
          {newFieldType === "Dropdown" && (
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Options (comma-separated)</label>
              <input
                value={newFieldDropdownOpts}
                onChange={e => setNewFieldDropdownOpts(e.target.value)}
                className="w-full h-8 px-2 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none"
                placeholder="Hot, Warm, Cold"
              />
            </div>
          )}
          {newFieldError && (
            <p className="text-xs text-destructive">{newFieldError}</p>
          )}
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input type="checkbox" checked={newFieldRequired} onChange={e => setNewFieldRequired(e.target.checked)} className="rounded" />
              Required Field
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={cancelCreateField} disabled={fieldBusy} className="h-8 px-3 rounded-md border border-border bg-background text-muted-foreground text-sm hover:bg-accent transition-colors duration-150">
              Cancel
            </button>
            <button
              onClick={handleCreateCustomField}
              disabled={!newFieldLabel.trim() || fieldBusy || !settingsLoaded || fieldLoadError}
              className="h-8 px-3 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors duration-150 disabled:opacity-40"
            >
              Create & Map Field
            </button>
          </div>
        </div>
      )}

      <div className={cn("overflow-auto border rounded-lg scrollbar-thin scrollbar-thumb-muted-foreground/20", creatingFieldForCol !== null ? "max-h-[250px]" : "max-h-[450px]")}>
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card z-10">
            <tr className="border-b">
              <th className="text-left p-3 text-xs uppercase text-muted-foreground font-medium">Your CSV Columns</th>
              <th className="w-8"></th>
              <th className="text-left p-3 text-xs uppercase text-muted-foreground font-medium">AgentFlow Field</th>
              <th className="text-left p-3 text-xs uppercase text-muted-foreground font-medium">Preview</th>
            </tr>
          </thead>
          <tbody>
            {csvHeaders.map((header, i) => {
              const mapped = mappings[i];
              const mappedOption = optionsByValue.get(mapped);
              const selectedField = fieldsByValue.get(mapped);
              const unavailable = mapped && isCustomFieldMapping(mapped) && !selectedField;
              const historicalMember = !!selectedField && mappedOption?.value !== mapped;
              // Auto-matched applies to custom fields too now that they participate in detection.
              const isAutoMatched =
                mapped !== DO_NOT_IMPORT &&
                !!mappedOption &&
                matchCsvHeaderToField(header, fieldOptions)?.value === mapped;
              const isDuplicate = duplicateMappings.includes(i);
              const rawPreview = csvRows.find(r => r[i]?.trim())?.[i]?.trim() || "";
              const previewVal =
                mapped === "Date of Birth" && rawPreview
                  ? formatPreviewDOB(rawPreview)
                  : rawPreview;

              return (
                <tr key={i} className="border-b last:border-0 hover:bg-muted/30 transition-colors duration-150">
                  <td className="p-3">
                    <span className="inline-block px-2.5 py-1 bg-muted rounded-md text-foreground text-xs font-medium">{header}</span>
                  </td>
                  <td className="text-center text-muted-foreground"><ArrowRight className="w-3.5 h-3.5 mx-auto" /></td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Map ${header}`}
                        disabled={fieldBusy || !settingsLoaded}
                        value={mapped ?? DO_NOT_IMPORT}
                        onChange={e => setMapping(i, e.target.value)}
                        className={`h-8 px-2 rounded-md bg-muted text-foreground text-sm border focus:ring-2 focus:ring-primary/50 focus:outline-none transition-colors duration-150 ${
                          isDuplicate ? "border-destructive" : "border-border"
                        }`}
                      >
                        <option value={DO_NOT_IMPORT}>{DO_NOT_IMPORT}</option>
                        {historicalMember && <option value={mapped} hidden>{selectedField.name} · {fieldScopeLabel(selectedField, currentUserId)} · {selectedField.type}</option>}
                        {unavailable && <option value={mapped} disabled>Unavailable field — choose a mapping</option>}
                        {/* value = stable identity, rendered text = display only. Custom
                            options are ONE PER LOGICAL NAME: several physical rows that
                            normalize identically are collapsed upstream, so the same field
                            can never appear twice. Inside the Custom Fields group the
                            "(Custom)" suffix is dropped — the group heading already says
                            it — while `option.label` keeps carrying it for any consumer
                            that renders ungrouped. */}
                        <optgroup label="AgentFlow Fields">
                          {fieldOptions.filter(o => o.kind === "standard").map(o => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </optgroup>
                        {customOptions.length > 0 && (
                          <optgroup label="Custom Fields">
                            {customOptions.map(o => <option key={o.value} value={o.value}>{optionLabels.get(o.value)}</option>)}
                          </optgroup>
                        )}
                        <option value={CREATE_NEW_FIELD} className="text-primary">➕ Create as new custom field...</option>
                      </select>
                      {isAutoMatched && (
                        <span className="text-xs px-1.5 py-0.5 bg-green-500/10 text-green-500 rounded-full whitespace-nowrap">Auto-matched</span>
                      )}
                      {!isAutoMatched && mapped === DO_NOT_IMPORT && (
                        <span className="text-xs px-1.5 py-0.5 bg-yellow-500/10 text-yellow-500 rounded-full whitespace-nowrap">Review needed</span>
                      )}
                      {isDuplicate && (
                        <span className="text-xs px-1.5 py-0.5 bg-destructive/10 text-destructive rounded-full whitespace-nowrap">Already mapped</span>
                      )}
                    </div>
                    {blockedFieldNotices[i] && (
                      // Outlives the toast: the column stays unmapped until the user acts.
                      <p
                        role="alert"
                        className="mt-1.5 text-xs text-badge-warning-text max-w-[420px] leading-relaxed"
                      >
                        {blockedFieldNotices[i]}
                      </p>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground text-xs max-w-[120px] truncate">{previewVal.slice(0, 30)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  // ---- Step 3 UI: Review ----
  const renderStep3 = () => {
    const preview = analysisResult.slice(0, 10);
    const getVal = (row: string[], field: string) => {
      const idx = importFieldToColIdx[field];
      return idx !== undefined ? row[idx]?.trim() || "—" : "—";
    };
    const getDisplayDOB = (row: string[]) => {
      const raw = getVal(row, "Date of Birth");
      if (raw === "—" || !raw) return "—";
      return formatPreviewDOB(raw) || raw;
    };

    return (
      <div className="space-y-4">
        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Total Records", value: csvRows.length, color: "text-foreground" },
            { label: "Ready to Import", value: readyCount, color: "text-green-500" },
            { label: "Duplicates Found", value: dupCount, color: "text-yellow-500" },
            { label: "Rows with Errors", value: errorCount, color: "text-destructive" },
          ].map(c => (
            <div key={c.label} className="bg-muted/30 border rounded-lg p-3 text-center">
              <p className={`text-xl font-bold ${c.color}`}>{c.value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{c.label}</p>
            </div>
          ))}
        </div>

        {/* Assign To (import ownership) */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Users className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-medium uppercase text-muted-foreground tracking-wider">Assign To</span>
          </div>
          <div className="border rounded-lg p-4 bg-muted/20 space-y-3">
            <label className="text-xs font-medium text-muted-foreground block">Who owns these imported leads?</label>
            <select
              value={importAssignChoice}
              onChange={(e) => setImportAssignChoice(e.target.value as ImportAssignChoice)}
              disabled={agentAssignmentLocked}
              className="w-full max-w-md h-9 px-2 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="myself">
                {`Myself${importMyselfCaption ? ` (${importMyselfCaption})` : ""}`}
              </option>
              {!agentAssignmentLocked && (
                <>
                  <option value="specific_agent">Specific Agent</option>
                  <option value="round_robin">Round Robin</option>
                  <option value="unassigned">Unassigned</option>
                </>
              )}
            </select>

            {!agentAssignmentLocked && effectiveImportAssign === "specific_agent" && (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Agent</label>
                <select
                  value={targetAgentId}
                  onChange={(e) => setTargetAgentId(e.target.value)}
                  className="w-full max-w-sm h-8 px-2 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none"
                >
                  <option value="">Choose an agent…</option>
                  {agentProfiles
                    .filter((p) => resolvedAssignableIds.has(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.firstName} {p.lastName}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {!agentAssignmentLocked && effectiveImportAssign === "round_robin" && (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Include in rotation</p>
                <div className="max-h-32 overflow-y-auto border border-border rounded-md bg-background p-2 grid gap-1">
                  {agentProfiles
                    .filter((p) => resolvedAssignableIds.has(p.id))
                    .map((p) => (
                      <label key={p.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={targetAgentIds.includes(p.id)}
                          onChange={(e) => {
                            if (e.target.checked) setTargetAgentIds((prev) => [...prev, p.id]);
                            else setTargetAgentIds((prev) => prev.filter((id) => id !== p.id));
                          }}
                        />
                        {p.firstName} {p.lastName}
                      </label>
                    ))}
                </div>
              </div>
            )}

            {effectiveImportAssign === "unassigned" && (
              <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-md px-2 py-1.5">
                Unassigned leads must join a Team or Open Pool campaign (choose below). Personal campaigns are not valid.
              </p>
            )}
          </div>
        </div>

        {/* Campaign Assignment */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Megaphone className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-medium uppercase text-muted-foreground tracking-wider">Campaign Assignment</span>
          </div>
          <div className="border rounded-lg p-4 bg-muted/20 space-y-3">
            {/* Radio options */}
            {(effectiveImportAssign === "unassigned"
              ? [
                  { value: "existing" as const, label: "Add to existing campaign" },
                  { value: "new" as const, label: "Create new campaign" },
                ]
              : [
                  { value: "existing" as const, label: "Add to existing campaign" },
                  { value: "new" as const, label: "Create new campaign" },
                  { value: "none" as const, label: "Don't assign to a campaign" },
                ]
            ).map((opt) => (
              <div key={opt.value}>
                <label className="flex items-center gap-2 cursor-pointer text-sm text-foreground">
                  <input
                    type="radio"
                    name="campaignMode"
                    checked={campaignMode === opt.value}
                    onChange={() => setCampaignMode(opt.value)}
                    className="accent-primary"
                  />
                  {opt.label}
                </label>

                {/* Existing campaign dropdown */}
                {opt.value === "existing" && campaignMode === "existing" && (
                  <div className="ml-6 mt-2">
                    <input
                      value={campaignSearch}
                      onChange={e => setCampaignSearch(e.target.value)}
                      className="w-full h-8 px-2 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none mb-1"
                      placeholder="Search or select a campaign..."
                    />
                    <div className="max-h-48 overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 rounded-md bg-background border border-border">
                      {filteredCampaigns.length === 0 ? (
                        <p className="text-xs text-muted-foreground p-2">No campaigns yet</p>
                      ) : filteredCampaigns.map(c => (
                        <button
                          key={c.id}
                          onClick={() => setSelectedCampaignId(c.id)}
                          className={`w-full text-left px-3 py-2 text-sm flex items-center gap-2 transition-colors duration-150 ${
                            selectedCampaignId === c.id ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"
                          }`}
                        >
                          <span className="flex-1">{c.name}</span>
                          <span className="text-xs px-1.5 py-0.5 bg-muted rounded text-muted-foreground">{c.type}</span>
                          <span className={`text-xs px-1.5 py-0.5 rounded ${
                            c.status === "Active" ? "bg-green-500/10 text-green-500" : "bg-muted text-muted-foreground"
                          }`}>{c.status}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* New campaign form */}
                {opt.value === "new" && campaignMode === "new" && (
                  <div className="ml-6 mt-2 space-y-2">
                    <input
                      value={newCampaignName}
                      onChange={e => setNewCampaignName(e.target.value)}
                      className="w-full h-8 px-2 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none"
                      placeholder="Campaign Name *"
                    />
                    <select
                      value={newCampaignType}
                      onChange={e => setNewCampaignType(e.target.value as ImportCampaignType)}
                      className="w-full h-8 px-2 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none"
                    >
                      {/* Personal is withheld for Round Robin and Unassigned — those leads
                          can never satisfy a single-owner campaign. Re-enforced server-side. */}
                      {allowedNewCampaignTypes.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    {newCampaignType === "Team" && effectiveImportAssign === "unassigned" && (
                      <p className="text-xs text-muted-foreground">
                        You'll be the only participant. An authorized manager must add the intended
                        agents before they can use this campaign.
                      </p>
                    )}
                    <textarea
                      value={newCampaignDesc}
                      onChange={e => setNewCampaignDesc(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none resize-none"
                      placeholder="Description (optional)"
                      rows={2}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Lead Settings */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Settings className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-medium uppercase text-muted-foreground tracking-wider">Lead Settings</span>
          </div>
          <div className="border rounded-lg p-4 bg-muted/20 space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">Lead status for imported leads</label>
              <select
                value={importStatus}
                onChange={e => setImportStatus(e.target.value)}
                className="w-full max-w-md h-9 px-2 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none"
              >
                {pipelineStages.map(s => (
                  <option key={s.id} value={s.name}>{s.name}</option>
                ))}
                {pipelineStages.length === 0 && (
                  <>
                    <option value="New">New</option>
                    <option value="Contacted">Contacted</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">Source</label>
              <select
                key={sourceDropdownKey}
                value={selectedSource}
                onChange={e => {
                  const v = e.target.value;
                  if (v === "__add_new__") {
                    setSourceDropdownKey(k => k + 1);
                    setAddingLeadSource(true);
                    setNewLeadSourceDraft("");
                    return;
                  }
                  setSelectedSource(v);
                }}
                className="w-full max-w-md h-8 px-2 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none"
              >
                <option value="">{`Use CSV source (or "CSV Import")`}</option>
                {leadSources.map(s => (
                  <option key={s.id} value={s.name}>{s.name}</option>
                ))}
                <option value="__divider__" disabled>──────────</option>
                <option value="__add_new__">+ Add new lead source…</option>
              </select>
              {addingLeadSource && (
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-[200px]">
                    <label className="text-xs text-muted-foreground mb-1 block">New lead source name</label>
                    <input
                      value={newLeadSourceDraft}
                      onChange={e => setNewLeadSourceDraft(e.target.value)}
                      className="w-full h-8 px-2 rounded-md bg-background border border-border text-foreground text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none"
                      placeholder="e.g., Direct mail — term"
                      maxLength={80}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void saveNewLeadSourceInline()}
                    disabled={!newLeadSourceDraft.trim() || savingLeadSource}
                    className="h-8 px-3 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-40"
                  >
                    {savingLeadSource ? "Saving…" : "Save source"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAddingLeadSource(false); setNewLeadSourceDraft(""); }}
                    className="h-8 px-3 rounded-md border border-border bg-background text-muted-foreground text-sm hover:bg-accent"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {/* Tags */}
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">Add tags to all imported leads</label>
              <TagInput tags={tags} onChange={setTags} max={10} />
            </div>
          </div>
        </div>

        {/* Preview Table */}
        <div className="overflow-auto max-h-[180px] border rounded-lg">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card z-10">
              <tr className="border-b">
                <th className="text-left p-2 text-xs text-muted-foreground font-medium">#</th>
                <th className="text-left p-2 text-xs text-muted-foreground font-medium">First Name</th>
                <th className="text-left p-2 text-xs text-muted-foreground font-medium">Last Name</th>
                <th className="text-left p-2 text-xs text-muted-foreground font-medium">Phone</th>
                <th className="text-left p-2 text-xs text-muted-foreground font-medium">State</th>
                {dobMapped && (
                  <th className="text-left p-2 text-xs text-muted-foreground font-medium">DOB</th>
                )}
                <th className="text-left p-2 text-xs text-muted-foreground font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {preview.map(r => (
                <tr key={r.rowNum} className="border-b last:border-0 hover:bg-muted/30 transition-colors duration-150">
                  <td className="p-2 text-muted-foreground">{r.rowNum}</td>
                  <td className="p-2 text-foreground">{getVal(r.row, "First Name")}</td>
                  <td className="p-2 text-foreground">{getVal(r.row, "Last Name")}</td>
                  <td className="p-2 text-foreground font-mono text-xs">{getVal(r.row, "Phone")}</td>
                  <td className="p-2 text-foreground">{getVal(r.row, "State")}</td>
                  {dobMapped && (
                    <td className="p-2 text-foreground text-xs">{getDisplayDOB(r.row)}</td>
                  )}
                  <td className="p-2">
                    {r.status === "ready" && <span className="text-xs px-2 py-0.5 rounded-full bg-green-500/10 text-green-500 font-medium">Ready</span>}
                    {r.status === "duplicate" && <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-500 font-medium">Duplicate</span>}
                    {r.status === "error" && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-destructive/10 text-destructive font-medium flex items-center gap-1 w-fit">
                        <AlertTriangle className="w-3 h-3" /> Error
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {csvRows.length > 10 && (
          <p className="text-xs text-muted-foreground text-center">Showing 10 of {csvRows.length} rows</p>
        )}

        {errorCount > 0 && (
          <div className="flex items-center gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-sm text-destructive">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {errorCount} rows have errors and will be skipped. Fix your CSV and re-import to include them.
          </div>
        )}
      </div>
    );
  };

  // ---- Step 4 UI: Progress ----
  const renderStep4 = () => (
    <div className="flex flex-col items-center justify-center h-full space-y-4">
      <Loader2 className="w-10 h-10 text-primary animate-spin" />
      <p className="text-muted-foreground text-sm">Please don't close this window</p>
      <div className="w-64">
        <Progress value={importProgress} className="h-2" />
      </div>
      <p className="text-xs text-muted-foreground">{importProgress}%</p>
    </div>
  );

  // ---- Step 5 UI: Result (or Duplicate Resolution) ----
  const renderStep5 = () => {
    if (!importResult) return <div />;

    const hasConflicts = (importResult.conflicts?.length || 0) > 0;
    const isResolving = hasConflicts && resolvingIndex < importResult.conflicts!.length;

    if (isResolving) {
      const conflict = importResult.conflicts![resolvingIndex];
      const existing = conflict.existing_db_row;
      const imported = conflict.imported_row;

      const handleResolve = async (action: "update" | "keep" | "skip") => {
        try {
          if (action === "update") {
            // Secure update merging new data into old lead
            await supabase.from("leads").update(imported).eq("id", existing.id);
          } else if (action === "keep") {
            // Force insert 
            await supabase.from("leads").insert([imported]);
          }
          // if skip, do nothing
          
          setResolvingIndex(prev => prev + 1);
        } catch (e: any) {
          toast.error("Resolution failed: " + e.message);
        }
      };

      return (
        <div className="space-y-6 pt-4">
          <div className="text-center">
            <AlertTriangle className="w-10 h-10 text-yellow-500 mx-auto mb-3" />
            <h3 className="text-xl font-bold text-foreground">Duplicate Detected</h3>
            <p className="text-sm text-muted-foreground">Conflict {resolvingIndex + 1} of {importResult.conflicts!.length}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="border rounded-lg bg-card overflow-hidden">
              <div className="bg-muted p-2 font-semibold text-center text-sm border-b">Existing Record</div>
              <div className="p-4 space-y-2 text-sm text-foreground">
                <p><span className="text-muted-foreground w-20 inline-block font-medium">Name:</span> {existing.first_name} {existing.last_name}</p>
                <p><span className="text-muted-foreground w-20 inline-block font-medium">Phone:</span> {existing.phone}</p>
                <p><span className="text-muted-foreground w-20 inline-block font-medium">Email:</span> {existing.email}</p>
                <p><span className="text-muted-foreground w-20 inline-block font-medium">Agent:</span> {existing.assigned_agent_id?.slice(0, 8) || "Unassigned"}</p>
              </div>
            </div>
            <div className="border rounded-lg overflow-hidden shadow-[0_0_15px_rgba(59,130,246,0.1)] border-primary/30 relative">
              <div className="absolute top-2 right-2 flex gap-1">
                 <span className="flex w-2 h-2 bg-primary rounded-full animate-pulse"></span>
              </div>
              <div className="bg-primary/10 text-primary p-2 font-semibold text-center text-sm border-b border-primary/20">Imported Row</div>
              <div className="p-4 space-y-2 text-sm text-foreground">
                <p><span className="text-muted-foreground w-20 inline-block font-medium">Name:</span> {imported.first_name} {imported.last_name}</p>
                <p><span className="text-muted-foreground w-20 inline-block font-medium">Phone:</span> {imported.phone}</p>
                <p><span className="text-muted-foreground w-20 inline-block font-medium">Email:</span> {imported.email}</p>
                <p><span className="text-muted-foreground w-20 inline-block font-medium">Agent:</span> {imported.assigned_agent_id?.slice(0, 8) || "Unassigned"}</p>
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-6 justify-center">
             <button onClick={() => handleResolve("update")} className="px-4 py-2 border border-primary bg-primary/10 text-primary rounded-lg hover:bg-primary hover:text-white text-sm font-semibold sidebar-transition">
               Update Existing
             </button>
             <button onClick={() => handleResolve("keep")} className="px-4 py-2 border rounded-lg hover:bg-accent text-sm font-medium sidebar-transition text-foreground">
               Keep Both
             </button>
             <button onClick={() => handleResolve("skip")} className="px-4 py-2 border border-destructive/50 bg-destructive/5 text-destructive rounded-lg hover:bg-destructive hover:text-destructive-foreground text-sm font-medium sidebar-transition">
               Skip / Discard
             </button>
          </div>
        </div>
      );
    }

    // Recoverable provenance-failure screen: leads were created, but the audit row could not be saved.
    // The import is NOT reported as fully successful; offer a retry that never re-runs the import.
    if (provenanceError) {
      return (
        <div className="flex flex-col items-center justify-center h-full space-y-4">
          <div className="w-12 h-12 rounded-full bg-yellow-500/10 flex items-center justify-center">
            <AlertTriangle className="w-8 h-8 text-yellow-500" />
          </div>
          <h3 className="text-foreground text-xl font-semibold">Leads imported — provenance not saved</h3>
          <div className="space-y-1 text-center max-w-sm">
            <p className="text-sm text-green-500">{importResult?.imported} leads were created.</p>
            <p className="text-sm text-muted-foreground">
              We couldn't save the import history record, so this import can't be undone yet. Your leads are safe — retry below to save provenance (this does <span className="font-medium">not</span> re-import).
            </p>
          </div>
          <div className="w-full max-w-xs space-y-2 pt-4">
            <button
              onClick={() => void retryProvenance()}
              disabled={savingProvenance}
              className="w-full h-10 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors duration-150 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {savingProvenance && <Loader2 className="w-4 h-4 animate-spin" />}
              Retry saving provenance
            </button>
            <button onClick={() => { reset(); if (onViewLeads) { onViewLeads(); } else { onClose(); } }} className="w-full h-10 rounded-lg border border-border bg-background text-foreground text-sm font-medium hover:bg-accent transition-colors duration-150">
              View Leads anyway
            </button>
          </div>
        </div>
      );
    }

    // Result screen — the icon, the headline and the tone are ALL derived from the
    // server's completion status. An incomplete campaign attachment must never render a
    // green check or the words "Import Complete!".
    // An import with NO campaign has no attachment dimension: no attachment wording, no counts,
    // no retry. Previously such an import rendered "All imported leads were added to the
    // campaign" and "0 attached to the campaign", both untrue.
    const desc = hadCampaignTarget
      ? describeImportCompletion(finalizeStatus)
      : {
          tone: "success" as const,
          title: "Import Complete!",
          detail: "Your leads were imported.",
          retryable: false,
        };
    const isSuccess = desc.tone === "success";
    const showRetry =
      !savingProvenance && hadCampaignTarget && desc.retryable && !!finalizedImportId;
    const showCounts = hadCampaignTarget && attachCounts !== null;

    const iconWrapCls =
      isSuccess ? "bg-green-500/10"
        : desc.tone === "error" ? "bg-destructive/10"
        : desc.tone === "warning" ? "bg-yellow-500/10"
        : "bg-muted";
    const iconCls =
      isSuccess ? "text-green-500"
        : desc.tone === "error" ? "text-destructive"
        : desc.tone === "warning" ? "text-yellow-500"
        : "text-muted-foreground";
    const detailCls =
      isSuccess ? "text-green-500"
        : desc.tone === "error" ? "text-destructive"
        : desc.tone === "warning" ? "text-yellow-500"
        : "text-muted-foreground";

    return (
      <div className="flex flex-col items-center justify-center h-full space-y-4">
        <div className={cn("w-12 h-12 rounded-full flex items-center justify-center", iconWrapCls)}>
          {savingProvenance
            ? <Loader2 className={cn("w-8 h-8 animate-spin", iconCls)} />
            : isSuccess
              ? <CheckCircle2 className="w-8 h-8 text-green-500" />
              : <AlertTriangle className={cn("w-8 h-8", iconCls)} />}
        </div>
        <h3 className="text-foreground text-xl font-semibold">
          {savingProvenance ? "Finishing up…" : desc.title}
        </h3>
        <div className="space-y-1 text-center max-w-sm">
          <p className="text-sm text-green-500">{importResult?.imported} leads imported and kept</p>
          {!savingProvenance && <p className={`text-sm ${detailCls}`}>{desc.detail}</p>}
          {showCounts && attachCounts && (
            <div className="pt-1 space-y-0.5">
              {/* Non-overlapping partition: attached + already present + ineligible + remaining
                  === imported. "Remaining" is ONLY the retryable remainder — ineligible leads
                  are reported separately and are never labelled "still to attach". */}
              <p className="text-sm text-muted-foreground">{attachCounts.attached} attached by this import</p>
              {attachCounts.alreadyPresent > 0 && (
                <p className="text-sm text-muted-foreground">{attachCounts.alreadyPresent} already in the campaign</p>
              )}
              {attachCounts.ineligible > 0 && (
                <p className="text-sm text-muted-foreground">{attachCounts.ineligible} not eligible for this campaign</p>
              )}
              {attachCounts.remaining > 0 && (
                <p className="text-sm text-yellow-500">{attachCounts.remaining} still to attach</p>
              )}
            </div>
          )}
          {hadCampaignTarget && campaignAttachNote && (
            <p className="text-sm text-muted-foreground">{campaignAttachNote}</p>
          )}
          {(importResult?.duplicates || 0) > 0 && (
            <p className="text-sm text-yellow-500">{importResult?.duplicates} conflicts resolved</p>
          )}
          {(importResult?.errors || 0) > 0 && (
            <p className="text-sm text-destructive">{importResult?.errors} rows had errors and were skipped</p>
          )}
        </div>
        <div className="w-full max-w-xs space-y-2 pt-4">
          {showRetry && (
            <button
              onClick={() => void handleRetryAttachment()}
              disabled={retryingAttach}
              className="w-full h-10 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors duration-150 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {retryingAttach && <Loader2 className="w-4 h-4 animate-spin" />}
              Retry Campaign Attachment
            </button>
          )}
          <button
            disabled={savingProvenance}
            onClick={() => { reset(); if (onViewLeads) { onViewLeads(); } else { onClose(); } }}
            className={cn(
              "w-full h-10 rounded-lg text-sm font-medium transition-colors duration-150 disabled:opacity-50",
              showRetry
                ? "border border-border bg-background text-foreground hover:bg-accent"
                : "bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            View Leads
          </button>
          <button disabled={savingProvenance} onClick={reset} className="w-full h-10 rounded-lg border border-border bg-background text-foreground text-sm font-medium hover:bg-accent transition-colors duration-150 disabled:opacity-50">
            Import Another File
          </button>
        </div>
      </div>
    );
  };

  // ---- Progress Bar ----
  const renderProgressBar = () => {
    if (step >= 4) return null;
    const steps = [
      { num: 1, label: "Upload" },
      { num: 2, label: "Map Fields" },
      { num: 3, label: "Review" },
    ];
    return (
      <div className={cn("flex items-center justify-center gap-2", renderAsPage ? "py-2" : "py-3")}>
        {steps.map((s, i) => (
          <React.Fragment key={s.num}>
            <div className="flex items-center gap-1.5">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors duration-150 ${
                step >= s.num ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              }`}>{s.num}</div>
              <span className={`text-xs font-medium ${step >= s.num ? "text-foreground" : "text-muted-foreground"}`}>{s.label}</span>
            </div>
            {i < steps.length - 1 && <div className={`w-12 h-px ${step > s.num ? "bg-primary" : "bg-border"}`} />}
          </React.Fragment>
        ))}
      </div>
    );
  };

  const stepTitles: Record<number, { title: string }> = {
    1: { title: "Import Leads" },
    2: { title: "Map Your Fields" },
    3: { title: "Review Your Import" },
    4: { title: "Importing..." },
    5: { title: "" },
  };

  // Shared inner content — identical between modal and page modes.
  const innerContent = (
    <div className={renderAsPage
      ? "flex flex-col w-full bg-card border border-border rounded-xl shadow-sm"
      : "relative bg-card border border-border rounded-xl shadow-2xl animate-in zoom-in-95 duration-150 flex flex-col w-[860px] max-w-[95vw] max-h-[90vh] max-sm:w-screen max-sm:h-screen max-sm:min-w-0 max-sm:max-w-none max-sm:rounded-none"
    }>
      {/* Header */}
      {step < 5 && stepTitles[step].title && (
        <div className={cn(
          "flex items-start justify-between shrink-0",
          renderAsPage ? "px-6 pt-4 pb-0" : "p-6 pb-0",
        )}>
          <div className="flex items-center gap-3">
            {step > 1 && step < 4 && (
              <button onClick={() => setStep(step - 1)} disabled={fieldBusy} className="text-muted-foreground hover:text-foreground transition-colors duration-150">
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h2 className="text-xl font-semibold text-foreground">{stepTitles[step].title}</h2>
            </div>
          </div>
          {step < 4 && (
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors duration-150">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      )}

      <div className={cn("px-6 shrink-0", renderAsPage && "pb-1")}>{renderProgressBar()}</div>

      {/* Content Area — scrollable in modal, natural flow on page */}
      <div className={renderAsPage ? "px-6 py-3" : "flex-1 overflow-y-auto px-6 min-h-0"}>
        {step === 1 && renderStep1()}
        {step === 2 && renderStep2()}
        {step === 3 && renderStep3()}
        {step === 4 && renderStep4()}
        {step === 5 && renderStep5()}
      </div>

      {/* Footer */}
      {step >= 1 && step <= 3 && (
        <div className={cn(
          "flex items-center justify-between border-t border-border shrink-0",
          renderAsPage ? "px-6 py-4" : "p-6 pt-4",
        )}>
          <button onClick={onClose} className="h-9 px-4 rounded-lg border border-border bg-background text-muted-foreground text-sm font-medium hover:bg-accent hover:text-foreground transition-colors duration-150">
            Cancel
          </button>
          {step === 1 && (
            <button
              onClick={() => setStep(2)}
              disabled={!file || parsing || csvRows.length === 0}
              className="h-9 px-5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors duration-150 disabled:opacity-40 disabled:pointer-events-none"
            >
              Continue
            </button>
          )}
          {step === 2 && (
            <button
              onClick={() => setStep(3)}
              disabled={!canContinueStep2}
              className="h-9 px-5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors duration-150 disabled:opacity-40 disabled:pointer-events-none"
            >
              Continue to Review
            </button>
          )}
          {step === 3 && (
            <button
              onClick={doImport}
              disabled={!canStartImportStep3}
              className="h-9 px-5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors duration-150 disabled:opacity-40 disabled:pointer-events-none"
            >
              Import {importableCount} Leads
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (renderAsPage) {
    return (
      <div className="max-w-4xl mx-auto w-full">
        {innerContent}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="fixed inset-0 bg-foreground/80 backdrop-blur-sm" onClick={step < 4 ? onClose : undefined} />
      {innerContent}
    </div>
  );
};

export default ImportLeadsModal;
export type { ImportHistoryEntry };
