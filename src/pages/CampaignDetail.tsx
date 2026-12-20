import { AutomationAccessGate } from "@/components/workflows/AutomationAccessGate";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft, Plus, Upload, Search, X, Loader2, MoreHorizontal,
  Lock, Trash2, AlertTriangle, Users, Phone, BarChart3, Mail,
  MessageSquare, Tag, UserPlus, GripVertical, CalendarIcon, FileText,
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganization } from "@/hooks/useOrganization";
import { filterCampaignLeadsForRole, isCampaignTeamLeaderRole, useCampaignTeamScope } from "@/hooks/useCampaignTeamScope";
import { PermissionGate } from "@/components/PermissionGate";
import {
  canDialCampaign,
  describeImportCompletion,
  isRetryableImportStatus,
  retryImportCampaignAttachment,
} from "@/lib/supabase-import-campaign";
import type { ImportCompletionStatus } from "@/lib/supabase-import-undo";
import { useBranding } from "@/contexts/BrandingContext";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip as UITooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { TagInput } from "@/components/shared/TagInput";
import { CampaignHeatmap } from "@/components/campaigns/CampaignHeatmap";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from "recharts";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

interface Campaign {
  id: string;
  name: string;
  type: string;
  status: string;
  description: string;
  assigned_agent_ids: string[];
  tags: string[];
  total_leads: number;
  leads_contacted: number;
  leads_converted: number;
  created_by: string | null;
  user_id: string | null;
  created_at: string;
}

interface CampaignLead {
  id: string;
  campaign_id: string;
  lead_id: string | null;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  state: string;
  age: number | null;
  status: string;
  call_attempts: number;
  last_called_at: string | null;
  disposition: string | null;
  locked_by: string | null;
  locked_at: string | null;
  claimed_by: string | null;
  claimed_at: string | null;
  source: string | null;
  sort_order: number;
}

interface AgentProfile {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
}

interface LeadRow {
  id: string;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  state: string;
  age: number | null;
  status: string;
}

interface ImportHistoryRecord {
  id: string;
  file_name: string;
  total_records: number;
  imported: number;
  duplicates: number;
  errors: number;
  agent_id: string | null;
  created_at: string | null;
  import_completion_status: string | null;
  undo_status: string | null;
  /**
   * Selected by the query below (nullable uuid in the database — imports without a campaign
   * carry NULL). Under this page's `.eq("campaign_id", id)` filter every returned row's value
   * equals the route campaign id; `canRetry` still compares identity explicitly rather than
   * trusting that.
   */
  campaign_id: string | null;
}

/** Short, human label for an import's completion/undo status (Contacts Build 3). */
const IMPORT_STATUS_LABEL: Record<string, string> = {
  pending_campaign: "Finalizing",
  completed: "Complete",
  completed_with_skips: "Complete (skips)",
  campaign_partial: "Partial",
  campaign_failed: "Attach failed",
};

const TYPE_COLORS: Record<string, string> = {
  "Open Pool": "bg-orange-500/10 text-orange-500",
  Personal: "bg-primary/10 text-primary",
  Team: "bg-purple-500/10 text-purple-500",
};

const STATUS_COLORS: Record<string, string> = {
  Draft: "bg-muted text-muted-foreground",
  Active: "bg-success/10 text-success",
  Paused: "bg-warning/10 text-warning",
  Completed: "bg-primary/10 text-primary",
  Archived: "bg-muted text-muted-foreground/60",
};

const LEAD_STATUS_COLORS: Record<string, string> = {
  Queued: "bg-muted text-muted-foreground",
  Locked: "bg-warning/10 text-warning",
  Claimed: "bg-primary/10 text-primary",
  Called: "bg-info/10 text-info",
  Skipped: "bg-muted text-muted-foreground",
  Completed: "bg-success/10 text-success",
  Failed: "bg-destructive/10 text-destructive",
};


function getAgentDisplayName(a: AgentProfile): string {
  const full = `${a.first_name} ${a.last_name}`.trim();
  return full || a.email || "Unknown";
}




// ---- Delete Confirm Dialog ----
const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}> = ({ open, title, message, confirmLabel = "Delete", onConfirm, onClose }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-foreground/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-card border rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4 animate-in fade-in zoom-in-95">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center"><AlertTriangle className="w-5 h-5 text-destructive" /></div>
          <div>
            <h3 className="font-semibold text-foreground">{title}</h3>
            <p className="text-sm text-muted-foreground">{message}</p>
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 h-9 rounded-lg border border-border bg-background text-foreground text-sm font-medium hover:bg-accent transition-colors">Cancel</button>
          <button onClick={() => { onConfirm(); onClose(); }} className="flex-1 h-9 rounded-lg bg-destructive text-destructive-foreground text-sm font-medium hover:bg-destructive/90 transition-colors">{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
};

// ---- Add Leads Modal ----
const AddLeadsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  campaignId: string;
  existingLeadIds: Set<string>;
  onAdded: () => void;
}> = ({ open, onClose, campaignId, existingLeadIds, onAdded }) => {
  const { organizationId } = useOrganization();
  const [search, setSearch] = useState("");
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!open) { setSearch(""); setLeads([]); setSelected(new Set()); return; }
    fetchLeads();
  }, [open]);

  const fetchLeads = async (q = "") => {
    setLoading(true);
    let query = supabase.from("leads").select("id, first_name, last_name, phone, email, state, age, status").limit(100);
    if (q) { query = query.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,phone.ilike.%${q}%`); }
    const { data } = await query;
    setLeads((data as LeadRow[]) || []);
    setLoading(false);
  };

  const handleSearch = () => fetchLeads(search);
  const toggleLead = (id: string) => {
    setSelected(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  };

  const handleAdd = async () => {
    const toAdd = leads.filter(l => selected.has(l.id) && !existingLeadIds.has(l.id));
    if (toAdd.length === 0) return;
    setAdding(true);
    const leadIds = toAdd.map(l => l.id);
    const { data, error } = await (supabase.rpc as any)("add_leads_to_campaign", {
      p_campaign_id: campaignId,
      p_lead_ids: leadIds,
    });
    if (error) { toast.error("Failed to add leads: " + error.message, { duration: 3000, position: "bottom-right" }); }
    else {
      const result = data as unknown as { added: number; skipped: number; skipped_ids: string[] };
      if (result.skipped > 0) {
        toast.success(`${result.added} leads added, ${result.skipped} skipped`, { duration: 4000, position: "bottom-right" });
      } else {
        toast.success(`${result.added} leads added to campaign`, { duration: 3000, position: "bottom-right" });
      }
      onAdded(); onClose();
    }
    setAdding(false);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-foreground/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-card border rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4 animate-in fade-in zoom-in-95 max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">Add Leads to Campaign</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && handleSearch()} placeholder="Search by name or phone..." className="w-full h-9 pl-9 pr-3 rounded-lg bg-muted text-sm text-foreground border border-border focus:ring-2 focus:ring-primary/50 focus:outline-none" />
          </div>
          <button onClick={handleSearch} className="h-9 px-3 rounded-lg bg-primary text-primary-foreground text-sm hover:bg-primary/90 transition-colors">Search</button>
        </div>
        <div className="flex-1 overflow-y-auto border rounded-lg">
          {loading ? (
            <div className="p-4 space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : leads.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground text-center">No leads found</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="border-b bg-accent/50 text-muted-foreground">
                <th className="w-10 py-2 px-3"></th>
                <th className="text-left py-2 font-medium">Name</th>
                <th className="text-left py-2 font-medium">Phone</th>
                <th className="text-left py-2 font-medium">State</th>
                <th className="text-left py-2 font-medium">Status</th>
              </tr></thead>
              <tbody>
                {leads.map(l => {
                  const already = existingLeadIds.has(l.id);
                  return (
                    <tr key={l.id} className="border-b last:border-0 hover:bg-accent/30 transition-colors">
                      <td className="py-2 px-3"><input type="checkbox" disabled={already} checked={selected.has(l.id)} onChange={() => toggleLead(l.id)} className="rounded accent-[hsl(var(--primary))]" /></td>
                      <td className="py-2 text-foreground">{l.first_name} {l.last_name}</td>
                      <td className="py-2 text-foreground">{l.phone}</td>
                      <td className="py-2 text-foreground">{l.state}</td>
                      <td className="py-2">{already ? <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">Already added</span> : <span className="text-xs text-muted-foreground">{l.status}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <button onClick={handleAdd} disabled={adding || selected.size === 0} className="w-full h-9 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
          {adding && <Loader2 className="w-4 h-4 animate-spin" />}
          Add Selected ({selected.size})
        </button>
      </div>
    </div>
  );
};

// ---- Sortable Lead Row ----
const SortableLeadRow: React.FC<{
  lead: CampaignLead;
  index: number;
  isAdmin: boolean;
  isOpenPool: boolean;
  isDragEnabled: boolean;
  user: any;
  agents: AgentProfile[];
  selectedLeadIds: Set<string>;
  actionMenuId: string | null;
  onToggleSelect: (id: string) => void;
  onQuickCall: (lead: CampaignLead) => void;
  canDial: boolean;
  onActionMenu: (id: string) => void;
  onRemoveLead: (id: string) => void;
  onForceRelease: (id: string) => void;
}> = ({ lead: l, isAdmin, isOpenPool, isDragEnabled, user, agents, selectedLeadIds, actionMenuId, onToggleSelect, onQuickCall, onActionMenu, onRemoveLead, onForceRelease, canDial }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: l.id, disabled: !isDragEnabled });
  const { formatDate } = useBranding();
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: isDragging ? "relative" as const : undefined,
    zIndex: isDragging ? 50 : undefined,
  };

  const hidePhone = isOpenPool && !isAdmin && l.status !== "Claimed" && l.claimed_by !== user?.id;
  const ownerAgent = l.locked_by ? agents.find(a => a.id === l.locked_by) : l.claimed_by ? agents.find(a => a.id === l.claimed_by) : null;

  return (
    <tr ref={setNodeRef} style={style} className={`border-b last:border-0 hover:bg-accent/30 transition-colors ${isDragging ? "bg-accent" : ""}`}>
      {isDragEnabled && (
        <td className="py-3 px-1">
          <button {...attributes} {...listeners} className="text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing p-1">
            <GripVertical className="w-4 h-4" />
          </button>
        </td>
      )}
      <td className="py-3 px-3">
        <input type="checkbox" aria-label={`Select ${l.first_name} ${l.last_name}`} checked={selectedLeadIds.has(l.id)} onChange={() => onToggleSelect(l.id)} className="rounded accent-[hsl(var(--primary))]" />
      </td>
      <td className="py-3 px-1">
        <TooltipProvider>
          <UITooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => onQuickCall(l)}
                disabled={!l.phone || hidePhone || !canDial}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                  l.phone && !hidePhone && canDial
                    ? "bg-success/10 text-success hover:bg-success/20"
                    : "bg-muted text-muted-foreground cursor-not-allowed"
                }`}
              >
                <Phone className="w-3.5 h-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              <p className="text-xs">{!l.phone ? "No phone number on file" : hidePhone ? "Phone hidden in Open Pool" : "Quick call"}</p>
            </TooltipContent>
          </UITooltip>
        </TooltipProvider>
      </td>
      <td className="py-3 px-3 font-medium text-foreground">{l.first_name} {l.last_name}</td>
      <td className="py-3 px-3 text-foreground">
        {hidePhone ? <span className="flex items-center gap-1 text-muted-foreground"><Lock className="w-3 h-3" /> Hidden</span> : l.phone}
      </td>
      <td className="py-3 px-3 text-foreground">{l.email}</td>
      <td className="py-3 px-3 text-foreground">{l.state}</td>
      <td className="py-3 px-3">
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${LEAD_STATUS_COLORS[l.status] || "bg-muted text-muted-foreground"}`}>{l.status}</span>
      </td>
      {isOpenPool && isAdmin && (
        <td className="py-3 px-3 text-sm text-muted-foreground">
          {ownerAgent ? getAgentDisplayName(ownerAgent) : "—"}
        </td>
      )}
      <td className="py-3 px-3 text-center text-foreground">{l.call_attempts}</td>
      <td className="py-3 px-3 text-muted-foreground">{l.last_called_at ? formatDate(l.last_called_at) : "Never"}</td>
      <td className="py-3 px-3">
        {l.disposition ? <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{l.disposition}</span> : "—"}
      </td>
      <td className="py-3 px-3 relative">
        <button onClick={() => onActionMenu(l.id)} className="text-muted-foreground hover:text-foreground">
          <MoreHorizontal className="w-4 h-4" />
        </button>
        {actionMenuId === l.id && (
          <div className="absolute right-0 top-full z-10 bg-card border rounded-lg shadow-lg py-1 w-48">
            {isOpenPool && isAdmin && l.status === "Locked" && (
              <button onClick={() => onForceRelease(l.id)} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-warning hover:bg-accent transition-colors">
                <AlertTriangle className="w-4 h-4" /> Force Release
              </button>
            )}
            <button onClick={() => onRemoveLead(l.id)} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-destructive hover:bg-accent transition-colors">
              <Trash2 className="w-4 h-4" /> Remove from Campaign
            </button>
          </div>
        )}
      </td>
    </tr>
  );
};

// ---- MAIN COMPONENT ----
const CampaignDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user, profile } = useAuth();
  const { organizationId } = useOrganization();
  // Never carry a confirmation or fetched rows across campaign or viewer changes.
  return <CampaignWorkspace key={JSON.stringify([organizationId, user?.id, profile?.role, id])} />;
};

const CampaignWorkspace: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile } = useAuth();
  const { organizationId } = useOrganization();
  const { formatDate, formatDateTime } = useBranding();

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [leads, setLeads] = useState<CampaignLead[]>([]);
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [leadsLoading, setLeadsLoading] = useState(true);
  const [tab, setTab] = useState("Leads");
  const [leadFilter, setLeadFilter] = useState("All");
  const [addLeadsOpen, setAddLeadsOpen] = useState(false);
  const [statsDateFrom, setStatsDateFrom] = useState<Date | undefined>(undefined);
  const [statsDateTo, setStatsDateTo] = useState<Date | undefined>(undefined);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState(false);
  const actionPending = React.useRef(false);
  const mounted = React.useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [removeLeadId, setRemoveLeadId] = useState<string | null>(null);
  const [actionMenuId, setActionMenuId] = useState<string | null>(null);

  // Bulk selection
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [bulkRemoveConfirm, setBulkRemoveConfirm] = useState(false);

  // Settings form
  const [settingsForm, setSettingsForm] = useState<Partial<Campaign>>({});
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [agentDropdownOpen, setAgentDropdownOpen] = useState(false);

  // Import history
  const [importHistory, setImportHistory] = useState<ImportHistoryRecord[]>([]);
  const [importHistoryLoading, setImportHistoryLoading] = useState(false);
  const [importHistoryError, setImportHistoryError] = useState(false);
  const [importHistoryProfiles, setImportHistoryProfiles] = useState<Record<string, string>>({});
  /**
   * SERVER-AUTHORITATIVE Dialer authorization for this campaign (public.can_dial_campaign).
   * Personal campaigns are owner-only; an Admin's management access does NOT grant dialing.
   * Starts `null` (unknown) and is treated as NOT dialable until the server answers.
   */
  const [dialAuth, setDialAuth] = useState<{ campaignId: string; allowed: boolean } | null>(null);
  const [retryingImportId, setRetryingImportId] = useState<string | null>(null);

  const isAdmin = profile?.role?.toLowerCase() === "admin";
  // Team Leader display filter only (no query for other roles); fails narrow to own + unclaimed.
  const teamScopeIds = useCampaignTeamScope({ viewerId: user?.id, organizationId, enabled: isCampaignTeamLeaderRole(profile?.role) });

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const fetchCampaign = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase.from("campaigns").select("*").eq("id", id).maybeSingle();
    if (data) {
      const c = { ...data, assigned_agent_ids: data.assigned_agent_ids || [], tags: data.tags || [] } as Campaign;
      setCampaign(c);
      setSettingsForm(c);
    }
    setLoading(false);
  }, [id]);

  /**
   * The authorization answer is stored WITH the campaign id it was resolved for, and read back
   * only when that id still matches the current route. Storing a bare boolean left a window
   * after a route change where the PREVIOUS campaign's answer temporarily authorized the newly
   * navigated campaign — for one render, before the effect could reset it. Deriving it during
   * render closes that window: an id change is fail-closed immediately.
   */
  useEffect(() => {
    let cancelled = false;
    if (!id) return;
    const forId = id;
    void canDialCampaign(forId).then((ok) => {
      if (!cancelled) setDialAuth({ campaignId: forId, allowed: ok });
    });
    return () => { cancelled = true; };
  }, [id]);

  /** null = not yet resolved for THIS campaign (treated as not allowed). */
  const dialAllowed: boolean | null =
    id && dialAuth?.campaignId === id ? dialAuth.allowed : null;

  const fetchLeads = useCallback(async (silent = false) => {
    if (!id) return;
    if (!silent) setLeadsLoading(true);
    const { data } = await supabase.from("campaign_leads").select("*, lead:leads(*)").eq("campaign_id", id).order("sort_order", { ascending: true }).order("created_at", { ascending: false });
    const mapped = (data || []).map((row: any) => {
      const { lead, ...cl } = row;
      return {
        ...lead,
        ...cl,
        state: cl.state || lead?.state || "",
        id: cl.id,
        lead_id: lead?.id || cl.lead_id
      };
    });
    setLeads(mapped as CampaignLead[]);
    if (!silent) setLeadsLoading(false);
  }, [id]);

  // Active roster of THIS organization (explicit filter on top of profiles_select_org); no org, no query.
  const fetchAgents = useCallback(async () => {
    setAgentsLoading(true);
    const { data } = organizationId
      ? await supabase.from("profiles").select("id, first_name, last_name, email, role, avatar_url").eq("organization_id", organizationId).eq("status", "Active")
      : { data: [] };
    if (data) { setAgents(data as AgentProfile[]); }
    setAgentsLoading(false);
  }, [organizationId]);

  const fetchImportHistory = useCallback(async () => {
    if (!id) return;
    setImportHistoryLoading(true);
    setImportHistoryError(false);

    const { data, error } = await supabase
      .from("import_history")
      .select("id, file_name, total_records, imported, duplicates, errors, agent_id, created_at, import_completion_status, undo_status, campaign_id")
      .eq("campaign_id", id)
      .order("created_at", { ascending: false });

    if (error) {
      setImportHistoryError(true);
      setImportHistoryLoading(false);
      return;
    }

    const records = (data as ImportHistoryRecord[]) || [];
    setImportHistory(records);

    // Batch-fetch profiles for "Imported by" display
    const agentIds = [...new Set(records.map(r => r.agent_id).filter(Boolean) as string[])];
    if (agentIds.length > 0) {
      const { data: profileData } = await supabase
        .from("profiles")
        .select("id, first_name, last_name, email")
        .in("id", agentIds);
      if (profileData) {
        const map: Record<string, string> = {};
        (profileData as { id: string; first_name: string; last_name: string; email: string }[]).forEach(p => {
          const name = `${p.first_name} ${p.last_name}`.trim();
          map[p.id] = name || p.email || "Unknown";
        });
        setImportHistoryProfiles(map);
      }
    }

    setImportHistoryLoading(false);
  }, [id]);

  useEffect(() => { fetchCampaign(); fetchLeads(); }, [fetchCampaign, fetchLeads]);
  useEffect(() => { fetchAgents(); }, [fetchAgents]);
  useEffect(() => { if (tab === "Import History") fetchImportHistory(); }, [tab, fetchImportHistory]);

  const existingLeadIds = useMemo(() => new Set(leads.map(l => l.lead_id).filter(Boolean) as string[]), [leads]);

  // A DISPLAY filter over rows RLS already returned (campaign_leads_select), not authorization:
  // Admin → all; Agent → own claims; Team Leader → own, unclaimed and downline-claimed rows.
  const filteredLeads = useMemo(() => {
    const visibleLeads = filterCampaignLeadsForRole(leads, { role: profile?.role, viewerId: user?.id, teamIds: teamScopeIds });
    return leadFilter !== "All" ? visibleLeads.filter(l => l.status === leadFilter) : visibleLeads;
  }, [leads, leadFilter, profile?.role, user?.id, teamScopeIds]);

  const selectedLeadIds = useMemo(() => new Set(
    filteredLeads.filter(row => selection.has(row.id)).map(row => row.id)
  ), [filteredLeads, selection]);
  const clearSelection = useCallback(() => {
    setSelection(new Set());
    setBulkRemoveConfirm(false);
    setBulkAssignOpen(false);
  }, []);

  // If a refresh or a narrower team scope changes the target set, require a fresh selection.
  const selectionChanged = selectedLeadIds.size !== selection.size;
  useEffect(() => {
    if (selectionChanged) clearSelection();
  }, [selectionChanged, clearSelection]);

  // Status actions
  const updateStatus = async (newStatus: string) => {
    if (!id) return;
    const { error } = await supabase.from("campaigns").update({ status: newStatus } as any).eq("id", id);
    if (error) { toast.error("Failed to update status", { duration: 3000, position: "bottom-right" }); return; }
    toast.success(`Campaign ${newStatus.toLowerCase()}`, { duration: 3000, position: "bottom-right" });
    fetchCampaign();
  };

  const handleDelete = async () => {
    if (actionPending.current || !id || !organizationId || !user ||
        campaign?.id !== id || !deleteConfirm || deleteConfirm !== campaign.status) return;
    actionPending.current = true;
    setSavingAction(true);
    try {
      // The membership FK cascades in the same transaction. Never remove members first.
      const { data, error } = await supabase.from("campaigns").delete()
        .eq("id", id).eq("organization_id", organizationId).eq("status", deleteConfirm)
        .select("id").maybeSingle();
      if (!mounted.current) return;
      if (error || data?.id !== id) {
        toast.error("Campaign deletion was not confirmed. Refresh before trying again.");
        return;
      }
      toast.success("Campaign deleted.", { duration: 3000, position: "bottom-right" });
      navigate("/campaigns");
    } catch {
      if (mounted.current) toast.error("Campaign deletion was not confirmed. Refresh before trying again.");
    } finally {
      actionPending.current = false;
      if (mounted.current) setSavingAction(false);
    }
  };

  const handleRemoveLead = async () => {
    if (!removeLeadId) return;
    const { error } = await supabase.from("campaign_leads").delete().eq("id", removeLeadId);
    if (error) { toast.error("Failed to remove lead", { duration: 3000, position: "bottom-right" }); return; }
    toast.success("Lead removed from campaign", { duration: 3000, position: "bottom-right" });
    setRemoveLeadId(null);
    fetchLeads();
    if (id) {
      fetchCampaign();
    }
  };

  const applyBulkAction = async (action: { type: "remove" } | { type: "assign"; agentId: string }) => {
    if (actionPending.current || !id || !organizationId || !user || campaign?.id !== id ||
        tab !== "Leads" || selectionChanged || !selectedLeadIds.size) return;
    const target = action.type === "assign" ? agents.find(a => a.id === action.agentId) : null;
    if (action.type === "assign" && !target?.id) return;
    const ids = Array.from(selectedLeadIds);
    actionPending.current = true;
    setSavingAction(true);
    try {
      const memberships = supabase.from("campaign_leads");
      const write = action.type === "assign"
        ? memberships.update({ claimed_by: action.agentId }, { count: "exact" })
        : memberships.delete({ count: "exact" });
      const scoped = write.eq("organization_id", organizationId).eq("campaign_id", id).in("id", ids);
      // A membership can leave the selected status between the last read and the write.
      const { error, count } = await (leadFilter === "All" ? scoped : scoped.eq("status", leadFilter));
      if (!mounted.current) return;
      if (error || count == null) {
        toast.error("The update was not confirmed. Check the refreshed list before retrying.");
      } else if (count !== ids.length) {
        toast.error(`Only ${count} of ${ids.length} memberships changed. Review the refreshed list.`);
      } else {
        const result = target ? `assigned to ${getAgentDisplayName(target)}` : "removed from campaign";
        toast.success(`${count} ${count === 1 ? "lead" : "leads"} ${result}`, { duration: 3000, position: "bottom-right" });
      }
    } catch {
      if (mounted.current) toast.error("The update was not confirmed. Check the refreshed list before retrying.");
    } finally {
      actionPending.current = false;
      if (mounted.current) {
        setSavingAction(false);
        clearSelection();
        void fetchLeads();
        if (action.type === "remove") void fetchCampaign();
      }
    }
  };

  // Quick call — auth-guarded AND campaign-scope guarded.
  //
  // `dialAllowed` is the SERVER's answer (public.can_dial_campaign). When it is false the
  // button is not rendered at all; this second check is the belt-and-braces guard so no
  // code path can dispatch the quick-call event — and therefore TwilioContext.makeCall() is
  // never reached — for a campaign this user may manage but not dial.
  //
  // LIMITATION (documented): this path does NOT go through start_dialer_session, so it is
  // not blocked at the database layer. Hard-blocking it requires tightening
  // campaign_leads_select, which is a separate approved security task. An Admin retains
  // their legitimate org-wide access to the same lead through Contacts; what is blocked
  // here is using another agent's Personal campaign as the dialing context.
  const handleQuickCall = (lead: CampaignLead) => {
    if (!user) { toast.error("You must be logged in to make calls"); return; }
    if (dialAllowed !== true) {
      toast.error("You can manage this campaign, but only its owner can dial it.");
      return;
    }
    if (!lead.phone) return;
    window.dispatchEvent(new CustomEvent("quick-call", {
      detail: { name: `${lead.first_name} ${lead.last_name}`.trim(), phone: lead.phone, contactId: lead.lead_id || lead.id }
    }));
  };

  /**
   * Retries ONLY the campaign attachment for an import. Server-authorized and idempotent;
   * the client sends just the import id and can neither re-run the import nor attach
   * unrelated leads. Safe to click twice.
   */
  const handleRetryImportAttachment = async (importId: string) => {
    if (retryingImportId) return;
    setRetryingImportId(importId);
    try {
      const res = await retryImportCampaignAttachment(importId);
      // Explicit `=== false`, not `!res.ok`: without strictNullChecks the inferred literal
      // discriminants are optional, so only an explicit comparison narrows the refusal branch.
      if (res.ok === false) {
        toast.error(`Retry not possible: ${res.reason ?? "unknown reason"}`);
        return;
      }
      if ((res.newly_attached ?? 0) > 0) {
        toast.success(`${res.newly_attached} more lead(s) attached.`);
      } else {
        toast.info("Nothing further could be attached.");
      }
      await fetchImportHistory();
      await fetchLeads(true);
      await fetchCampaign();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Retry failed");
    } finally {
      setRetryingImportId(null);
    }
  };

  // Toggle selection
  const toggleLeadSelection = (id: string) => {
    setBulkAssignOpen(false);
    setBulkRemoveConfirm(false);
    setSelection(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setBulkAssignOpen(false);
    setBulkRemoveConfirm(false);
    if (selectedLeadIds.size === filteredLeads.length) {
      clearSelection();
    } else {
      setSelection(new Set(filteredLeads.map(l => l.id)));
    }
  };
  // Drag and drop reorder (admin only)
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !isAdmin || leadFilter !== "All") return;
    const oldIndex = leads.findIndex(l => l.id === active.id);
    const newIndex = leads.findIndex(l => l.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(leads, oldIndex, newIndex);
    setLeads(reordered);
    // Persist sort_order
    const updates = reordered.map((l, i) => ({ id: l.id, sort_order: i }));
    // Batch update in chunks
    for (let i = 0; i < updates.length; i += 50) {
      const chunk = updates.slice(i, i + 50);
      await Promise.all(
        chunk.map(u =>
          supabase.from("campaign_leads").update({ sort_order: u.sort_order } as any).eq("id", u.id)
        )
      );
    }
    toast.success("Queue order updated", { duration: 3000, position: "bottom-right" });
  };


  const handleSettingsChange = (key: string, value: any) => { setSettingsForm(prev => ({ ...prev, [key]: value })); setSettingsDirty(true); };
  const toggleSettingsAgent = (agentId: string) => {
    const current = (settingsForm.assigned_agent_ids || []) as string[];
    if (settingsForm.type === "Personal") { handleSettingsChange("assigned_agent_ids", [agentId]); }
    else { handleSettingsChange("assigned_agent_ids", current.includes(agentId) ? current.filter(a => a !== agentId) : [...current, agentId]); }
  };

  const saveSettings = async () => {
    if (!id) return;
    setSettingsSaving(true);
    const ownerId = campaign?.user_id ?? user?.id ?? null;
    const assignedIds =
      settingsForm.type === "Personal" && ownerId
        ? [ownerId]
        : (settingsForm.assigned_agent_ids as string[] | undefined);
    const { error } = await supabase.from("campaigns").update({
      name: settingsForm.name,
      description: settingsForm.description,
      assigned_agent_ids: assignedIds,
      tags: settingsForm.tags,
    } as any).eq("id", id);
    setSettingsSaving(false);
    if (error) { toast.error("Failed to save: " + error.message, { duration: 3000, position: "bottom-right" }); return; }
    toast.success("Campaign settings saved", { duration: 3000, position: "bottom-right" });
    setSettingsDirty(false);
    fetchCampaign();
  };

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    leads.forEach(l => { counts[l.status] = (counts[l.status] || 0) + 1; });
    return counts;
  }, [leads]);

  const callsCount = useMemo(() => leads.filter(l => l.call_attempts > 0).length, [leads]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-12 w-full" />
        <div className="grid grid-cols-4 gap-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">Campaign not found</p>
        <button onClick={() => navigate("/campaigns")} className="mt-4 text-sm text-primary hover:underline">Back to Campaigns</button>
      </div>
    );
  }

  const contactRate = campaign.total_leads > 0 ? Math.round((campaign.leads_contacted / campaign.total_leads) * 100) : 0;
  const isOpenPool = campaign.type === "Open Pool";

  return (
    <div className="space-y-4">
      {/* Header */}
      <button onClick={() => navigate("/campaigns")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back to Campaigns
      </button>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold text-foreground">{campaign.name}</h1>
          <AutomationAccessGate author><button className="text-sm text-primary hover:underline" onClick={() => navigate("/automations?campaign=" + encodeURIComponent(id!))}>View automations</button></AutomationAccessGate>
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TYPE_COLORS[campaign.type] || ""}`}>{campaign.type}</span>
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[campaign.status] || ""}`}>{campaign.status}</span>
        </div>
        <div className="flex gap-2 flex-wrap">
          {campaign.status === "Draft" && (
            <>
              <button onClick={() => updateStatus("Active")} className="px-3 py-2 rounded-lg bg-success/10 text-success text-sm font-medium hover:bg-success/20 transition-colors">Activate</button>
              <PermissionGate feature="Delete Campaigns"><button disabled={savingAction} onClick={() => setDeleteConfirm(campaign.status)} className="px-3 py-2 rounded-lg border border-destructive text-destructive text-sm font-medium hover:bg-destructive/10 transition-colors">Delete</button></PermissionGate>
            </>
          )}
          {campaign.status === "Active" && (
            <>
              <button onClick={() => updateStatus("Paused")} className="px-3 py-2 rounded-lg bg-warning/10 text-warning text-sm font-medium hover:bg-warning/20 transition-colors">Pause</button>
              <button onClick={() => updateStatus("Completed")} className="px-3 py-2 rounded-lg border border-primary text-primary text-sm font-medium hover:bg-primary/10 transition-colors">Complete</button>
            </>
          )}
          {campaign.status === "Paused" && (
            <>
              <button onClick={() => updateStatus("Active")} className="px-3 py-2 rounded-lg bg-success/10 text-success text-sm font-medium hover:bg-success/20 transition-colors">Resume</button>
              <button onClick={() => updateStatus("Completed")} className="px-3 py-2 rounded-lg border border-primary text-primary text-sm font-medium hover:bg-primary/10 transition-colors">Complete</button>
            </>
          )}
          {campaign.status === "Completed" && (
            <button onClick={() => updateStatus("Archived")} className="px-3 py-2 rounded-lg bg-muted text-muted-foreground text-sm font-medium hover:bg-accent transition-colors">Archive</button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border">
        {["Leads", "Stats", "Settings", "Import History"].map(t => (
          <button key={t} onClick={() => { if (t !== tab) clearSelection(); setTab(t); }} className={`px-4 py-2.5 text-sm font-medium transition-colors ${tab === t ? "text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground"}`}>{t}</button>
        ))}
      </div>

      {/* LEADS TAB */}
      {tab === "Leads" && (
        <div className="space-y-4">
          {/* Top bar */}
          <div className="flex items-center gap-3 flex-wrap">
            <PermissionGate feature="Upload Campaign Leads">
              <button onClick={() => setAddLeadsOpen(true)} className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium flex items-center gap-2 hover:bg-primary/90 transition-colors">
                <Plus className="w-4 h-4" /> Add Leads
              </button>
              <button onClick={() => navigate(`/contacts/import?campaignId=${id}`)} className="px-3 py-2 rounded-lg border border-border text-foreground text-sm font-medium flex items-center gap-2 hover:bg-accent transition-colors">
                <Upload className="w-4 h-4" /> Import CSV
              </button>
            </PermissionGate>
            <span className="text-xs px-2 py-1 rounded-full bg-muted text-muted-foreground">{leads.length} leads</span>
            <select aria-label="Lead status" value={leadFilter} onChange={e => { clearSelection(); setLeadFilter(e.target.value); }} className="h-8 px-2 rounded-lg bg-muted text-sm text-foreground border border-border">
              <option value="All">All</option>
              {["Queued", "Locked", "Claimed", "Called", "Skipped", "Completed", "Failed"].map(s => <option key={s}>{s}</option>)}
            </select>
          </div>

          {/* Bulk action bar */}
          {!selectionChanged && selectedLeadIds.size > 0 && (
            <div className="flex items-center gap-3 flex-wrap bg-accent/50 border border-border rounded-lg px-4 py-2.5">
              <span className="text-sm font-medium text-foreground">{selectedLeadIds.size} selected</span>
              <TooltipProvider>
                <UITooltip>
                  <TooltipTrigger asChild>
                    <button disabled className="px-3 py-1.5 rounded-lg border border-border text-muted-foreground text-sm font-medium flex items-center gap-2 opacity-50 cursor-not-allowed">
                      <MessageSquare className="w-4 h-4" /> SMS Blast
                    </button>
                  </TooltipTrigger>
                  <TooltipContent><p className="text-xs">Coming soon — configure SMS in Settings first</p></TooltipContent>
                </UITooltip>
              </TooltipProvider>
              <TooltipProvider>
                <UITooltip>
                  <TooltipTrigger asChild>
                    <button disabled className="px-3 py-1.5 rounded-lg border border-border text-muted-foreground text-sm font-medium flex items-center gap-2 opacity-50 cursor-not-allowed">
                      <Mail className="w-4 h-4" /> Email Blast
                    </button>
                  </TooltipTrigger>
                  <TooltipContent><p className="text-xs">Coming soon — configure Email in Settings first</p></TooltipContent>
                </UITooltip>
              </TooltipProvider>
              <div className="relative">
                <button disabled={savingAction} onClick={() => setBulkAssignOpen(!bulkAssignOpen)} className="px-3 py-1.5 rounded-lg border border-border text-foreground text-sm font-medium flex items-center gap-2 hover:bg-accent transition-colors">
                  <UserPlus className="w-4 h-4" /> Assign Agent
                </button>
                {bulkAssignOpen && (
                  <div className="absolute z-10 mt-1 bg-card border rounded-lg shadow-lg max-h-48 overflow-y-auto w-48">
                    {agents.map(a => (
                      <button key={a.id} disabled={savingAction} onClick={() => applyBulkAction({ type: "assign", agentId: a.id })} className="w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors text-foreground">
                        {getAgentDisplayName(a)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button disabled={savingAction} onClick={() => setBulkRemoveConfirm(true)} className="px-3 py-1.5 rounded-lg border border-destructive text-destructive text-sm font-medium flex items-center gap-2 hover:bg-destructive/10 transition-colors">
                <Trash2 className="w-4 h-4" /> Remove Selected
              </button>
              <button onClick={clearSelection} className="text-xs text-muted-foreground hover:text-foreground ml-auto">Deselect All</button>
            </div>
          )}

          {/* Table */}
          {leadsLoading ? (
            <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : filteredLeads.length === 0 ? (
            <div className="bg-card rounded-xl border p-8 text-center">
              <Users className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-muted-foreground text-sm">
                {leadFilter !== "All"
                  ? "No leads match this filter."
                  : profile?.role?.toLowerCase() === "agent"
                  ? "You haven't claimed any leads in this campaign yet."
                  : (profile?.role?.toLowerCase() === "team leader" || profile?.role?.toLowerCase() === "team_leader")
                  ? "No leads have been claimed in this campaign by you or your team yet."
                  : "This campaign has no leads yet."}
              </p>
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <div className="bg-card rounded-xl border overflow-hidden overflow-x-auto scrollbar-x-hover">
                {isAdmin && leadFilter === "All" && (
                  <div className="px-4 py-2 bg-accent/30 border-b border-border flex items-center gap-2">
                    <GripVertical className="w-4 h-4 text-muted-foreground" />
                    <p className="text-xs text-muted-foreground">Drag rows to reorder the call queue priority</p>
                  </div>
                )}
                <table className="w-full text-sm">
                  <thead><tr className="border-b bg-accent/50 text-muted-foreground">
                    {isAdmin && leadFilter === "All" && <th className="w-10 py-3 px-1"></th>}
                    <th className="w-10 py-3 px-3">
                      <input type="checkbox" aria-label="Select all visible leads" checked={selectedLeadIds.size === filteredLeads.length && filteredLeads.length > 0} onChange={toggleSelectAll} className="rounded accent-[hsl(var(--primary))]" />
                    </th>
                    <th className="w-10 py-3 px-1"></th>
                    <th className="text-left py-3 px-3 font-medium">Name</th>
                    <th className="text-left py-3 px-3 font-medium">Phone</th>
                    <th className="text-left py-3 px-3 font-medium">Email</th>
                    <th className="text-left py-3 px-3 font-medium">State</th>
                    <th className="text-left py-3 px-3 font-medium">Status</th>
                    {isOpenPool && isAdmin && <th className="text-left py-3 px-3 font-medium">Locked/Claimed By</th>}
                    <th className="text-center py-3 px-3 font-medium">Attempts</th>
                    <th className="text-left py-3 px-3 font-medium">Last Called</th>
                    <th className="text-left py-3 px-3 font-medium">Disposition</th>
                    <th className="w-12 py-3"></th>
                  </tr></thead>
                  <SortableContext items={filteredLeads.map(l => l.id)} strategy={verticalListSortingStrategy}>
                    <tbody>
                      {filteredLeads.map((l, idx) => (
                        <SortableLeadRow
                          key={l.id}
                          lead={l}
                          index={idx}
                          isAdmin={isAdmin}
                          isOpenPool={isOpenPool}
                          isDragEnabled={isAdmin && leadFilter === "All"}
                          user={user}
                          agents={agents}
                          selectedLeadIds={selectedLeadIds}
                          actionMenuId={actionMenuId}
                          onToggleSelect={toggleLeadSelection}
                          onQuickCall={handleQuickCall}
                          canDial={dialAllowed === true}
                          onActionMenu={(id) => setActionMenuId(actionMenuId === id ? null : id)}
                          onRemoveLead={(id) => { setRemoveLeadId(id); setActionMenuId(null); }}
                          onForceRelease={async (id) => {
                            const { error } = await (supabase as any).rpc("force_release_campaign_lead_lock", { p_campaign_lead_id: id });
                            if (error) { toast.error(error.message); return; }
                            toast.success("Lead force-released to pool", { duration: 3000, position: "bottom-right" });
                            setActionMenuId(null);
                            fetchLeads(true);
                          }}
                        />
                      ))}
                    </tbody>
                  </SortableContext>
                </table>
              </div>
            </DndContext>
          )}
        </div>
      )}

      {/* STATS TAB */}
      {tab === "Stats" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Total Leads", value: campaign.total_leads },
              { label: "Contacted", value: campaign.leads_contacted },
              { label: "Converted", value: campaign.leads_converted },
              { label: "Contact Rate", value: `${contactRate}%` },
            ].map(s => (
              <div key={s.label} className="bg-card rounded-xl border p-4 text-center">
                <p className="text-xs text-muted-foreground mb-1">{s.label}</p>
                <p className="text-2xl font-bold text-foreground">{s.value}</p>
              </div>
            ))}
          </div>

          {/* Channel Activity */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-card rounded-xl border p-4 text-center">
              <Phone className="w-5 h-5 text-primary mx-auto mb-2" />
              <p className="text-xs text-muted-foreground mb-1">Leads Called</p>
              <p className="text-2xl font-bold text-foreground">{callsCount}</p>
            </div>
            <div className="bg-card rounded-xl border p-4 text-center opacity-60">
              <MessageSquare className="w-5 h-5 text-muted-foreground mx-auto mb-2" />
              <p className="text-xs text-muted-foreground mb-1">SMS Sent</p>
              <p className="text-sm font-medium text-muted-foreground">Coming Soon</p>
            </div>
            <div className="bg-card rounded-xl border p-4 text-center opacity-60">
              <Mail className="w-5 h-5 text-muted-foreground mx-auto mb-2" />
              <p className="text-xs text-muted-foreground mb-1">Emails Sent</p>
              <p className="text-sm font-medium text-muted-foreground">Coming Soon</p>
            </div>
          </div>

          {/* Call Heatmaps */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <CampaignHeatmap title="Calls Made" campaignId={id!} filter="all" />
            <CampaignHeatmap title="Calls Answered" campaignId={id!} filter="answered" />
          </div>

          {/* Date Range Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-muted-foreground">Date Range:</span>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("w-[150px] justify-start text-left font-normal", !statsDateFrom && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                  {statsDateFrom ? format(statsDateFrom, "MMM d, yyyy") : "From"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={statsDateFrom} onSelect={setStatsDateFrom} initialFocus className="p-3 pointer-events-auto" />
              </PopoverContent>
            </Popover>
            <span className="text-muted-foreground">—</span>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("w-[150px] justify-start text-left font-normal", !statsDateTo && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-3.5 w-3.5" />
                  {statsDateTo ? format(statsDateTo, "MMM d, yyyy") : "To"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={statsDateTo} onSelect={setStatsDateTo} initialFocus className="p-3 pointer-events-auto" />
              </PopoverContent>
            </Popover>
            {(statsDateFrom || statsDateTo) && (
              <Button variant="ghost" size="sm" onClick={() => { setStatsDateFrom(undefined); setStatsDateTo(undefined); }}>
                <X className="h-3.5 w-3.5 mr-1" /> Clear
              </Button>
            )}
          </div>

          {/* Analytics Charts */}
          {leads.length > 0 && (() => {
            // Filter leads by date range
            const filteredLeads = leads.filter(l => {
              if (!l.last_called_at) return !statsDateFrom && !statsDateTo;
              const d = new Date(l.last_called_at);
              if (statsDateFrom && d < statsDateFrom) return false;
              if (statsDateTo) {
                const endOfDay = new Date(statsDateTo);
                endOfDay.setHours(23, 59, 59, 999);
                if (d > endOfDay) return false;
              }
              return true;
            });

            // Leads contacted over time (line chart)
            const contactedByDate: Record<string, number> = {};
            filteredLeads.forEach(l => {
              if (l.last_called_at) {
                const day = format(new Date(l.last_called_at), "MMM d");
                contactedByDate[day] = (contactedByDate[day] || 0) + 1;
              }
            });
            const lineData = Object.entries(contactedByDate)
              .sort((a, b) => new Date(a[0]).getTime() - new Date(b[0]).getTime())
              .map(([date, count]) => ({ date, contacted: count }));

            // Disposition breakdown (pie chart)
            const dispCounts: Record<string, number> = {};
            filteredLeads.forEach(l => {
              const d = l.disposition || "No Disposition";
              dispCounts[d] = (dispCounts[d] || 0) + 1;
            });
            const pieData = Object.entries(dispCounts).map(([name, value]) => ({ name, value }));
            const PIE_COLORS = [
              "hsl(var(--primary))", "hsl(var(--success))", "hsl(var(--warning))",
              "hsl(var(--destructive))", "hsl(var(--info))", "hsl(var(--accent))",
              "hsl(var(--muted-foreground))", "hsl(210 60% 50%)", "hsl(280 60% 50%)",
            ];

            return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Line Chart — Leads Called Over Time (each lead on its last-called date) */}
                <div className="bg-card rounded-xl border p-6">
                  <h3 className="text-sm font-semibold text-foreground mb-4">Leads Called Over Time</h3>
                  {lineData.length === 0 ? (
                    <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">No contact activity yet</div>
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={lineData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                        <RechartsTooltip
                          contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                          labelStyle={{ color: "hsl(var(--foreground))" }}
                        />
                        <Line type="monotone" dataKey="contacted" name="Leads Called" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3, fill: "hsl(var(--primary))" }} />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>

                {/* Pie Chart — Disposition Breakdown */}
                <div className="bg-card rounded-xl border p-6">
                  <h3 className="text-sm font-semibold text-foreground mb-4">Disposition Breakdown</h3>
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={2}
                        dataKey="value"
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        style={{ fontSize: 10 }}
                      >
                        {pieData.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            );
          })()}

          {leads.length === 0 ? (
            <div className="bg-card rounded-xl border p-8 text-center">
              <BarChart3 className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-muted-foreground text-sm">No leads in this campaign yet.</p>
            </div>
          ) : (
            <div className="bg-card rounded-xl border p-6 space-y-3">
              <h3 className="text-sm font-semibold text-foreground mb-2">Status Breakdown</h3>
              {["Queued", "Locked", "Claimed", "Called", "Skipped", "Completed", "Failed"].map(status => {
                const count = statusCounts[status] || 0;
                const pct = leads.length > 0 ? Math.round((count / leads.length) * 100) : 0;
                return (
                  <div key={status} className="flex items-center gap-3">
                    <span className="text-xs w-20 text-muted-foreground">{status}</span>
                    <div className="flex-1 h-3 bg-muted rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${status === "Completed" ? "bg-success" : status === "Failed" ? "bg-destructive" : status === "Called" ? "bg-info" : status === "Locked" || status === "Claimed" ? "bg-warning" : "bg-primary/40"}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs text-foreground w-16 text-right">{count} ({pct}%)</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SETTINGS TAB */}
      {tab === "Settings" && (
        <PermissionGate feature="Edit Campaigns" fallback={<div className="bg-card rounded-xl border p-6 text-center text-sm text-muted-foreground">You don't have permission to edit campaign settings.</div>}>
        <div className="bg-card rounded-xl border p-6 space-y-4 max-w-2xl">
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Campaign Name</label>
            <input value={settingsForm.name || ""} onChange={e => handleSettingsChange("name", e.target.value)} className="w-full h-9 px-3 rounded-lg bg-muted text-sm text-foreground border border-border focus:ring-2 focus:ring-primary/50 focus:outline-none" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Description</label>
            <textarea value={settingsForm.description || ""} onChange={e => handleSettingsChange("description", e.target.value.slice(0, 500))} className="w-full h-20 px-3 py-2 rounded-lg bg-muted text-sm text-foreground border border-border focus:ring-2 focus:ring-primary/50 focus:outline-none resize-none" />
            <p className="text-xs text-muted-foreground text-right">{(settingsForm.description || "").length}/500</p>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Type</label>
            <p className="text-sm text-foreground bg-muted/50 rounded-lg px-3 py-2 border border-border">{campaign.type} <span className="text-xs text-muted-foreground">(cannot be changed)</span></p>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">
              {campaign.type === "Personal" ? "Assigned Agent" : "Assigned Agents"}
            </label>
            {campaign.type === "Personal" ? (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/20">
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                  <Users className="w-4 h-4" />
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-semibold text-foreground">
                    {(() => {
                      const ownerId = campaign.user_id ?? user?.id;
                      const owner = ownerId ? agents.find((a) => a.id === ownerId) : null;
                      return owner ? getAgentDisplayName(owner) : "Campaign owner";
                    })()}
                  </span>
                  <span className="text-[10px] text-primary font-bold uppercase tracking-wider">
                    Personal campaigns are assigned to the owner only
                  </span>
                </div>
              </div>
            ) : (
            <div className="relative">
              <button type="button" onClick={() => setAgentDropdownOpen(!agentDropdownOpen)} className="w-full h-9 px-3 rounded-lg bg-muted text-sm text-left border border-border flex items-center justify-between">
                <span className={(settingsForm.assigned_agent_ids as string[] || []).length ? "text-foreground" : "text-muted-foreground"}>
                  {(settingsForm.assigned_agent_ids as string[] || []).length === 0 ? "Select agent(s)..." : agents.filter(a => (settingsForm.assigned_agent_ids as string[] || []).includes(a.id)).map(a => getAgentDisplayName(a)).join(", ")}
                </span>
                <Users className="w-4 h-4 text-muted-foreground" />
              </button>
              {agentDropdownOpen && (
                <div className="absolute z-10 mt-1 w-full bg-card border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {agentsLoading ? (
                    <div className="flex items-center justify-center gap-2 px-3 py-4">
                      <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">Loading agents...</span>
                    </div>
                  ) : agents.length === 0 ? (
                    <p className="px-3 py-3 text-sm text-muted-foreground">No agents available — add agents in User Management first</p>
                  ) : (
                    agents.map(a => (
                      <button key={a.id} type="button" onClick={() => toggleSettingsAgent(a.id)} className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-accent transition-colors text-left">
                        <div className={`w-4 h-4 rounded border flex items-center justify-center ${(settingsForm.assigned_agent_ids as string[] || []).includes(a.id) ? "bg-primary border-primary" : "border-border"}`}>
                          {(settingsForm.assigned_agent_ids as string[] || []).includes(a.id) && <span className="text-primary-foreground text-[10px]">✓</span>}
                        </div>
                        <span className="text-foreground">{getAgentDisplayName(a)}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            )}
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Tags</label>
            <TagInput tags={(settingsForm.tags || []) as string[]} onChange={t => handleSettingsChange("tags", t)} max={10} />
          </div>
          <button onClick={saveSettings} disabled={!settingsDirty || settingsSaving} className="h-9 px-6 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-2">
            {settingsSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Changes
          </button>

          <PermissionGate feature="Delete Campaigns">
            <div className="pt-6 mt-6 border-t border-border">
              <h4 className="text-sm font-semibold text-foreground mb-1">Danger Zone</h4>
              <p className="text-xs text-muted-foreground mb-3">Permanently delete this campaign and all its data. This cannot be undone.</p>
              <button
                disabled={savingAction} onClick={() => setDeleteConfirm(campaign.status)}
                className="h-9 px-4 rounded-lg border border-destructive text-destructive text-sm font-medium hover:bg-destructive/10 transition-colors flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                Delete Campaign
              </button>
            </div>
          </PermissionGate>
        </div>
        </PermissionGate>
      )}

      {/* IMPORT HISTORY TAB */}
      {tab === "Import History" && (
        <PermissionGate feature="View Campaign Import History" fallback={<div className="bg-card rounded-xl border p-6 text-center text-sm text-muted-foreground">You don't have permission to view import history.</div>}>
        <div className="bg-card rounded-xl border p-6 space-y-4">
          {importHistoryLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : importHistoryError ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
              <p className="text-sm">Could not load import history.</p>
              <button
                onClick={fetchImportHistory}
                className="text-sm px-4 py-2 rounded-lg border border-border text-foreground hover:bg-accent transition-colors"
              >
                Retry
              </button>
            </div>
          ) : importHistory.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <FileText className="w-10 h-10 mb-3 opacity-50" />
              <p className="text-sm font-medium">No imports yet for this campaign.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-accent/50 text-muted-foreground">
                    <th className="text-left py-3 px-3 font-medium">Date &amp; Time</th>
                    <th className="text-left py-3 px-3 font-medium">File Name</th>
                    <th className="text-left py-3 px-3 font-medium">Records Imported</th>
                    <th className="text-left py-3 px-3 font-medium">Duplicates Skipped</th>
                    <th className="text-left py-3 px-3 font-medium">Errors</th>
                    <th className="text-left py-3 px-3 font-medium">Imported By</th>
                  </tr>
                </thead>
                <tbody>
                  {importHistory.map(row => (
                    <tr key={row.id} className="border-b last:border-0 hover:bg-accent/30 transition-colors">
                      <td className="py-3 px-3 text-foreground whitespace-nowrap">
                        {row.created_at
                          ? format(new Date(row.created_at), "MMM d, yyyy 'at' h:mm a")
                          : "—"}
                      </td>
                      <td className="py-3 px-3 text-foreground">
                        {(() => {
                          const undone = row.undo_status === "undone";
                          const status = (row.import_completion_status ?? null) as ImportCompletionStatus | null;
                          const desc = describeImportCompletion(status);
                          // Retry only for a non-undone import whose attachment is genuinely
                          // incomplete. The server re-validates and no-ops when nothing is left.
                          // Exact identity, not truthiness: a NULL campaign_id (no attachment
                          // dimension) and a row from any other campaign both stay retry-less
                          // even if the query filter above ever drifts.
                          const canRetry = !undone && row.campaign_id === id && isRetryableImportStatus(status);
                          const pillCls = undone
                            ? "bg-muted text-muted-foreground"
                            : desc.tone === "success"
                              ? "bg-success/10 text-success"
                              : desc.tone === "error"
                                ? "bg-destructive/10 text-destructive"
                                : desc.tone === "warning"
                                  ? "bg-warning/10 text-warning"
                                  : "bg-muted text-muted-foreground";
                          return (
                            <span className="inline-flex items-center gap-2 flex-wrap">
                              <span>{row.file_name || "—"}</span>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${pillCls}`}>
                                {undone
                                  ? "Undone"
                                  : status && IMPORT_STATUS_LABEL[status]
                                    ? IMPORT_STATUS_LABEL[status]
                                    : "Attachment not confirmed"}
                              </span>
                              {canRetry && (
                                <button
                                  onClick={() => void handleRetryImportAttachment(row.id)}
                                  disabled={retryingImportId === row.id}
                                  className="text-[10px] px-2 py-0.5 rounded-full border border-border text-foreground hover:bg-accent transition-colors disabled:opacity-50"
                                >
                                  {retryingImportId === row.id ? "Retrying\u2026" : "Retry attachment"}
                                </button>
                              )}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-3 text-foreground">{row.imported}</td>
                      <td className="py-3 px-3 text-foreground">{row.duplicates}</td>
                      <td className="py-3 px-3 text-foreground">{row.errors}</td>
                      <td className="py-3 px-3 text-foreground">
                        {row.agent_id ? (importHistoryProfiles[row.agent_id] || "—") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        </PermissionGate>
      )}

      {/* Modals */}
      <AddLeadsModal open={addLeadsOpen} onClose={() => setAddLeadsOpen(false)} campaignId={id!} existingLeadIds={existingLeadIds} onAdded={() => { fetchLeads(); fetchCampaign(); }} />
      <ConfirmDialog
        open={!!deleteConfirm && campaign.status === deleteConfirm}
        title="Delete Campaign"
        message={
          campaign.leads_contacted > 0
            ? "This campaign has activity. Deleting it will permanently remove all campaign data and cannot be undone."
            : `This will permanently delete ${campaign.name}. This cannot be undone.`
        }
        confirmLabel="Delete Campaign"
        onConfirm={handleDelete}
        onClose={() => setDeleteConfirm(null)}
      />
      <ConfirmDialog open={!!removeLeadId} title="Remove Lead?" message="Remove this lead from the campaign? The lead itself won't be deleted." confirmLabel="Remove" onConfirm={handleRemoveLead} onClose={() => setRemoveLeadId(null)} />
      <ConfirmDialog open={bulkRemoveConfirm && !selectionChanged && selectedLeadIds.size > 0} title="Remove Selected Leads?" message={`Remove ${selectedLeadIds.size} leads from this campaign?`} confirmLabel="Remove" onConfirm={() => applyBulkAction({ type: "remove" })} onClose={() => setBulkRemoveConfirm(false)} />
    </div>
  );
};

export default CampaignDetail;
