import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  pipelineSupabaseApi as pipelineApi,
  customFieldsSupabaseApi as customFieldsApi,
  leadSourcesSupabaseApi as leadSourcesApi,
  contactManagementSettingsSupabaseApi,
} from "@/lib/supabase-settings";
import {
  pipelineStageSchema,
  leadSourceSchema,
  customFieldSchema,
} from "@/components/settings/contact-flow/contactFlowSchemas";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganization } from "@/hooks/useOrganization";
import { PipelineStage, CustomField, LeadSource, ContactManagementSettings } from "@/lib/types";
import { buildContactDetailFields } from "@/lib/contact-detail-fields";
import { classifyRequestedFieldName, normalizeFieldName } from "@/lib/import-field-matching";
import { mappingV2FlagOn } from "@/lib/google-sheets/mappingGate";
import { provisionStandardLeadFields, STANDARD_LEAD_FIELD_NAMES } from "@/lib/standard-lead-fields";
import StandardFieldsPanel from "@/components/settings/custom-fields/StandardFieldsPanel";
import MakeAgencyWideDialog from "@/components/settings/custom-fields/MakeAgencyWideDialog";
import { toast } from "@/hooks/use-toast";
import { toast as sonnerToast } from "sonner";
import {
  CONTACT_FIELD_LAYOUT_KEY,
  ContactFieldLayoutSchema,
  resolveFieldOrder,
  type ContactFieldLayout,
  type ContactType,
} from "@/lib/contactFieldLayout";
import {
  GripVertical, Plus, Pencil, Trash2, X, Check, Info,
  CheckCircle2, MinusCircle, Lock, AlertTriangle,
  Eye, EyeOff, ChevronDown, ChevronUp, Users,
} from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
const PRESET_COLORS = [
  { name: "Red", hex: "#EF4444" },
  { name: "Orange", hex: "#F97316" },
  { name: "Yellow", hex: "#EAB308" },
  { name: "Green", hex: "#22C55E" },
  { name: "Blue", hex: "#3B82F6" },
  { name: "Purple", hex: "#8B5CF6" },
  { name: "Pink", hex: "#EC4899" },
  { name: "Gray", hex: "#6B7280" },
  { name: "Teal", hex: "#14B8A6" },
];
const TABS = ["Pipeline Stages", "Custom Fields", "Lead Sources", "Duplicate Detection", "Required Fields", "Field Layout"];

function canManageContactFlow(profile: ReturnType<typeof useAuth>["profile"]): boolean {
  return profile?.is_super_admin === true || profile?.role?.toLowerCase() === "admin";
}

const ContactFlowReadOnlyBanner: React.FC = () => (
  <div className="bg-muted/50 border border-border rounded-lg px-4 py-3 text-sm text-muted-foreground">
    Contact Flow settings are managed by agency admins.
  </div>
);

const DUPLICATE_DETECTION_ACTIVE_NOTE =
  "Duplicate Detection is enforced on manual contact saves and CSV imports.";

const REQUIRED_FIELDS_ACTIVE_NOTE =
  "Enforced on the Add and Edit forms in Contacts and in the contact view. Lead CSV imports check only first name, last name and phone on each row.";

// ==================== PIPELINE STAGES TAB ====================

interface StageFormState {
  name: string;
  color: string;
  convertToClient: boolean;
}
const emptyStageForm: StageFormState = { name: "", color: "#3B82F6", convertToClient: false };

const StageList: React.FC<{
  title: string;
  description: string;
  pipelineType: "lead" | "recruit";
  stages: PipelineStage[];
  onReload: () => void;
  canManage: boolean;
  organizationId: string | null;
}> = ({ title, description, pipelineType, stages, onReload, canManage, organizationId }) => {
  const [items, setItems] = useState(stages);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<StageFormState>(emptyStageForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PipelineStage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [orderChanged, setOrderChanged] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);

  useEffect(() => { setItems(stages); setOrderChanged(false); }, [stages]);

  const openAdd = () => { setEditingId(null); setForm(emptyStageForm); setShowModal(true); };
  const openEdit = (s: PipelineStage) => {
    setEditingId(s.id);
    setForm({ name: s.name, color: s.color, convertToClient: s.convertToClient });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!canManage) return;
    if (!organizationId) {
      toast({ title: "Organization context is missing", variant: "destructive" });
      return;
    }
    const parsed = pipelineStageSchema.safeParse({
      name: form.name,
      color: form.color,
      convertToClient: pipelineType === "lead" ? form.convertToClient : false,
    });
    if (!parsed.success) {
      toast({ title: parsed.error.issues[0]?.message ?? "Invalid stage", variant: "destructive" });
      return;
    }
    const stageValues = parsed.data;
    setSaving(true);
    try {
      if (editingId) {
        if (pipelineType === "lead" && stageValues.convertToClient) {
          const matched = items.find(s => s.convertToClient && s.id !== editingId);
          if (matched) {
            await pipelineApi.updateStage(matched.id, pipelineType, { convertToClient: false }, organizationId);
          }
        }

        await pipelineApi.updateStage(editingId, pipelineType, {
          name: stageValues.name,
          color: stageValues.color,
          convertToClient: pipelineType === "lead" ? stageValues.convertToClient : false,
        }, organizationId);
        toast({ title: `${pipelineType === "lead" ? "Lead" : "Recruit"} stage updated` });
      } else {
        if (pipelineType === "lead" && stageValues.convertToClient) {
          const matched = items.find(s => s.convertToClient);
          if (matched) {
            await pipelineApi.updateStage(matched.id, pipelineType, { convertToClient: false }, organizationId);
          }
        }

        await pipelineApi.createStage({
          name: stageValues.name,
          color: stageValues.color,
          convertToClient: pipelineType === "lead" ? stageValues.convertToClient : false,
          isDefault: false,
          order: items.length + 1,
          pipelineType,
        }, organizationId);
        toast({ title: `${pipelineType === "lead" ? "Lead" : "Recruit"} stage created` });
      }
      setShowModal(false);
      onReload();
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      toast({ title: e.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !canManage) return;
    if (!organizationId) {
      toast({ title: "Organization context is missing", variant: "destructive" });
      return;
    }
    setDeleting(true);
    try {
      await pipelineApi.deleteStage(deleteTarget.id, pipelineType, organizationId);
      toast({ title: `${deleteTarget.name} deleted` });
      setDeleteTarget(null);
      onReload();
    } catch (e: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      toast({ title: e.message, variant: "destructive" });
    } finally { setDeleting(false); }
  };

  const handleDrop = (idx: number) => {
    if (dragIdx === null || dragIdx === idx) { setDragIdx(null); setOverIdx(null); return; }
    const reordered = [...items];
    const [moved] = reordered.splice(dragIdx, 1);
    reordered.splice(idx, 0, moved);
    setItems(reordered);
    setDragIdx(null);
    setOverIdx(null);
    setOrderChanged(true);
  };

  const saveOrder = async () => {
    if (!canManage || !organizationId) return;
    setSavingOrder(true);
    try {
      await pipelineApi.reorderStages(items.map(s => s.id), pipelineType, organizationId);
      toast({ title: "Stage order saved" });
      setOrderChanged(false);
      onReload();
    } catch { toast({ title: "Error saving order", variant: "destructive" }); }
    finally { setSavingOrder(false); }
  };

  const isEditingDefault = editingId ? items.find(s => s.id === editingId)?.isDefault : false;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-base font-semibold text-foreground">{title}</h4>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {canManage && (
          <Button onClick={openAdd} size="sm" className="gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Add {pipelineType === "lead" ? "Lead" : "Recruit"} Stage
          </Button>
        )}
      </div>

      {!canManage && <ContactFlowReadOnlyBanner />}

      <div className="bg-card rounded-xl border overflow-hidden">
        {items.map((s, idx) => (
          <div
            key={s.id}
            draggable={canManage}
            onDragStart={() => canManage && setDragIdx(idx)}
            onDragOver={(e) => { if (!canManage) return; e.preventDefault(); setOverIdx(idx); }}
            onDrop={() => canManage && handleDrop(idx)}
            onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
            className={`flex items-center gap-3 px-4 py-3 border-b last:border-b-0 transition-all ${overIdx === idx && dragIdx !== null ? "bg-primary/10 border-t-2 border-t-primary" : "hover:bg-accent/30"
              } ${dragIdx === idx ? "opacity-50" : ""}`}
          >
            {canManage ? (
              <GripVertical className="w-4 h-4 text-muted-foreground cursor-grab shrink-0" />
            ) : (
              <div className="w-4 h-4 shrink-0" />
            )}
            <span className="w-4 h-4 rounded-full shrink-0 border border-black/10" style={{ backgroundColor: s.color }} />
            <span className="flex-1 text-sm font-medium text-foreground">{s.name}</span>

            {pipelineType === "lead" && canManage && (
              <div className="flex items-center gap-1.5">
                <Switch
                  checked={s.convertToClient}
                  onCheckedChange={async (checked) => {
                    if (!organizationId) return;
                    if (checked) {
                      const matched = items.find(st => st.convertToClient && st.id !== s.id);
                      if (matched) {
                        await pipelineApi.updateStage(matched.id, pipelineType, { convertToClient: false }, organizationId);
                      }
                    }
                    await pipelineApi.updateStage(s.id, pipelineType, { convertToClient: checked }, organizationId);
                    onReload();
                  }}
                  className="data-[state=checked]:bg-blue-500 shrink-0"
                />
                <span className="text-[10px] text-muted-foreground whitespace-nowrap">Convert</span>
              </div>
            )}

            {pipelineType === "lead" && !canManage && s.convertToClient && (
              <span className="text-[10px] text-muted-foreground whitespace-nowrap">Convert</span>
            )}

            {s.isDefault && <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded font-medium">Default</span>}

            {canManage && (
              <>
                <button onClick={() => openEdit(s)} className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground transition-colors">
                  <Pencil className="w-3.5 h-3.5" />
                </button>

                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => !s.isDefault && setDeleteTarget(s)}
                        disabled={s.isDefault}
                        className={`p-1.5 rounded-md transition-colors ${s.isDefault ? "text-muted-foreground/30 cursor-not-allowed" : "hover:bg-destructive/10 text-muted-foreground hover:text-destructive"}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </TooltipTrigger>
                    {s.isDefault && <TooltipContent><p>Default stages cannot be deleted</p></TooltipContent>}
                  </Tooltip>
                </TooltipProvider>
              </>
            )}
          </div>
        ))}
      </div>

      {orderChanged && canManage && (
        <Button onClick={saveOrder} disabled={savingOrder} className="w-full">
          {savingOrder ? "Saving..." : "Save Order"}
        </Button>
      )}

      {/* Add/Edit Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Stage" : "Add Stage"}</DialogTitle>
            <DialogDescription>{editingId ? "Update stage settings." : "Create a new pipeline stage."}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground block mb-1.5">Stage Name *</label>
              <Input
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value.slice(0, 30) }))}
                placeholder="e.g., Qualified"
                disabled={!!isEditingDefault}
                maxLength={30}
              />
              <div className="flex justify-between mt-1">
                {isEditingDefault && <p className="text-xs text-muted-foreground">(Default — locked)</p>}
                <p className="text-xs text-muted-foreground ml-auto">{form.name.length}/30</p>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground block mb-1.5">Color *</label>
              <div className="flex flex-wrap gap-2 mb-2">
                {PRESET_COLORS.map(c => (
                  <button key={c.hex} onClick={() => setForm(f => ({ ...f, color: c.hex }))}
                    className={`w-8 h-8 rounded-lg border-2 transition-all ${form.color === c.hex ? "border-foreground scale-110" : "border-transparent hover:scale-105"}`}
                    style={{ backgroundColor: c.hex }} title={c.name} />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded border border-black/10" style={{ backgroundColor: form.color }} />
                <Input value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} placeholder="#hex" className="flex-1 font-mono text-sm" />
              </div>
            </div>
            {pipelineType === "lead" && (
              <div className="flex items-center justify-between border-t pt-4">
                <div>
                  <p className="text-sm font-medium text-foreground">Convert to Client</p>
                  <p className="text-xs text-muted-foreground">Automatically trigger the conversion form when this stage is reached</p>
                </div>
                <Switch
                  checked={form.convertToClient}
                  onCheckedChange={v => setForm(f => ({ ...f, convertToClient: v }))}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? "Saving..." : editingId ? "Save Changes" : "Save Stage"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.name}?</DialogTitle>
            <DialogDescription>
              Deleting a stage removes it from future selection. Existing contacts may retain their current stage value.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>{deleting ? "Deleting..." : "Delete Stage"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const PipelineStagesTab: React.FC<{ canManage: boolean; organizationId: string | null }> = ({ canManage, organizationId }) => {
  const [leadStages, setLeadStages] = useState<PipelineStage[]>([]);
  const [recruitStages, setRecruitStages] = useState<PipelineStage[]>([]);

  const loadLead = useCallback(async () => {
    setLeadStages(await pipelineApi.getLeadStages(organizationId));
  }, [organizationId]);
  const loadRecruit = useCallback(async () => {
    setRecruitStages(await pipelineApi.getRecruitStages(organizationId));
  }, [organizationId]);

  useEffect(() => { loadLead(); loadRecruit(); }, [loadLead, loadRecruit]);

  return (
    <div className="space-y-8">
      <StageList
        title="Lead Stages"
        description="Status options on lead records and the Kanban board."
        pipelineType="lead"
        stages={leadStages}
        onReload={loadLead}
        canManage={canManage}
        organizationId={organizationId}
      />
      <div className="border-t" />
      <StageList
        title="Recruit Stages"
        description="Stages on the recruit Kanban board."
        pipelineType="recruit"
        stages={recruitStages}
        onReload={loadRecruit}
        canManage={canManage}
        organizationId={organizationId}
      />
    </div>
  );
};

// ==================== CUSTOM FIELDS TAB ====================

interface FieldFormState {
  name: string;
  type: "Text" | "Number" | "Date" | "Dropdown" | "Email" | "Phone";
  appliesTo: ("Leads" | "Clients" | "Recruits")[];
  required: boolean;
  defaultValue: string;
  dropdownOptions: string[];
  /** Admin / Super Admin only: create as agency-wide field (created_by NULL). */
  orgWide: boolean;
}
const emptyFieldForm: FieldFormState = { name: "", type: "Text", appliesTo: [], required: false, defaultValue: "", dropdownOptions: ["", ""], orgWide: false };

const SCOPE_BADGE: Record<NonNullable<CustomField["scope"]>, { label: string; cls: string }> = {
  agency:   { label: "Agency-wide",     cls: "bg-blue-500/10 text-blue-500" },
  personal: { label: "Personal",        cls: "bg-emerald-500/10 text-emerald-600" },
  system:   { label: "System template", cls: "bg-muted text-muted-foreground" },
};

const TYPE_BADGE_COLORS: Record<string, string> = {
  Text: "bg-muted text-muted-foreground",
  Number: "bg-blue-500/10 text-blue-500",
  Date: "bg-purple-500/10 text-purple-500",
  Dropdown: "bg-teal-500/10 text-teal-500",
  Email: "bg-amber-500/10 text-amber-600",
  Phone: "bg-emerald-500/10 text-emerald-600",
};

const CustomFieldsTab: React.FC = () => {
  const { organizationId } = useOrganization();
  const { profile, isImpersonating } = useAuth();
  const [fields, setFields] = useState<CustomField[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FieldFormState>(emptyFieldForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomField | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<CustomField | null>(null);
  const [agencyWideTarget, setAgencyWideTarget] = useState<CustomField | null>(null);
  // Standard lead fields + "Make agency-wide" ship behind the mapping v2 build flag (off: this tab is unchanged).
  const standardOn = mappingV2FlagOn();
  const gridCols = standardOn ? "grid-cols-[1fr_80px_120px_110px_70px_60px_90px]" : "grid-cols-[1fr_80px_120px_110px_70px_60px_70px]";

  // Locked ownership model — see AGENT_RULES.md §5.
  const isAdmin = profile?.role === "Admin";
  const isSuperAdmin = profile?.is_super_admin === true;
  const canManageAgencyFields = isAdmin || isSuperAdmin;
  const canManagePersonalFields = !!profile && !!organizationId;
  const currentUserId = profile?.id ?? null;

  const canEditField = useCallback(
    (f: CustomField): boolean => {
      if (f.scope === "system") return false;
      if (f.scope === "agency") return canManageAgencyFields;
      // personal: only the creator can manage.
      return !!currentUserId && f.createdBy === currentUserId;
    },
    [canManageAgencyFields, currentUserId]
  );
  // Exactly today's RLS UPDATE authority: an Admin for their own personal field, a Super Admin for any in the agency.
  const canMakeAgencyWide = (f: CustomField): boolean => standardOn && !isImpersonating && f.scope === "personal" && f.active
    && ((isAdmin && !!currentUserId && f.createdBy === currentUserId) || isSuperAdmin);

  const load = useCallback(async () => {
    if (!organizationId) {
      setFields([]);
      return;
    }
    setFields(await customFieldsApi.getAll(organizationId));
  }, [organizationId]);
  useEffect(() => { load(); }, [load]);

  const openAdd = () => { setEditingId(null); setForm({ ...emptyFieldForm }); setShowModal(true); };
  const openEdit = (f: CustomField) => {
    setEditingId(f.id);
    setForm({
      name: f.name, type: f.type, appliesTo: [...f.appliesTo],
      required: f.required, defaultValue: f.defaultValue || "",
      dropdownOptions: f.dropdownOptions?.length ? [...f.dropdownOptions] : ["", ""],
      orgWide: f.scope === "agency",
    });
    setShowModal(true);
  };

  const toggleApplies = (val: "Leads" | "Clients" | "Recruits") => {
    setForm(f => ({
      ...f,
      appliesTo: f.appliesTo.includes(val) ? f.appliesTo.filter(v => v !== val) : [...f.appliesTo, val],
    }));
  };

  const handleSave = async () => {
    const parsed = customFieldSchema.safeParse({
      name: form.name,
      type: form.type,
      appliesTo: form.appliesTo,
      required: form.required,
      active: true,
      defaultValue: form.defaultValue,
      dropdownOptions: form.dropdownOptions,
      orgWide: form.orgWide,
    });
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      toast({ title: first?.message ?? "Invalid custom field", variant: "destructive" });
      return;
    }

    // ONE LOGICAL NAMESPACE PER ORGANIZATION. This tab previously inserted with no name
    // check at all and was the ingress that kept minting duplicate definitions. The same
    // canonical normalization the CSV mapper uses is applied here, so the two layers can
    // never disagree. `private.custom_fields_logical_name_guard()` is the authority —
    // this check only turns the common case into a precise message instead of a raw
    // database error, and it cannot see rows RLS withholds from this account.
    const original = editingId ? fields.find((f) => f.id === editingId) : undefined;
    const nameChanged = !original || normalizeFieldName(original.name) !== normalizeFieldName(parsed.data.name);
    const verdict = classifyRequestedFieldName(parsed.data.name, fields, {
      excludeId: editingId ?? undefined,
      isEligible: (f) => !("active" in f) || f.active !== false,
      // Standard fields are agency-wide: never minted as a personal copy (only when the name is new here).
      ...(standardOn && nameChanged ? { standardNames: STANDARD_LEAD_FIELD_NAMES } : {}),
    });

    if (verdict.kind === "standard") {
      if (!canManageAgencyFields || editingId) {
        toast({
          title: `'${verdict.name}' is a standard field`,
          description: canManageAgencyFields ? "Add it from Standard lead fields above instead of renaming a field."
            : "Standard fields are shared by your agency. Ask an Admin to add it.",
          variant: "destructive",
        });
        return;
      }
      try {
        await provisionStandardLeadFields(false);
        toast({ title: `${verdict.name} added for your agency` });
        setShowModal(false);
        load();
      } catch (e: any) { toast({ title: e.message, variant: "destructive" }); } // eslint-disable-line @typescript-eslint/no-explicit-any
      return;
    }

    if (verdict.kind === "builtin") {
      toast({
        title: `'${verdict.builtInName}' is a built-in AgentFlow field`,
        description: "Built-in fields already exist on every contact — a custom field cannot shadow one.",
        variant: "destructive",
      });
      return;
    }

    if (verdict.kind === "existing") {
      const existing = fields.find((f) => f.id === verdict.field.id);
      const where =
        existing?.scope === "agency"
          ? "It is an agency-wide field."
          : existing?.createdBy === currentUserId
            ? "It is one of your own fields."
            : "It belongs to another user in this agency.";
      toast({
        title: `A field named '${verdict.field.name}' already exists`,
        description: `${where} Within an agency a field name is one field — edit the existing one instead of creating another.`,
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      const cleanedDropdownOptions = parsed.data.type === "Dropdown"
        ? (parsed.data.dropdownOptions ?? []).map(o => o.trim()).filter(Boolean)
        : undefined;
      const data = {
        name: parsed.data.name,
        type: parsed.data.type,
        appliesTo: parsed.data.appliesTo,
        required: parsed.data.required,
        active: true,
        defaultValue: ["Text", "Number", "Email", "Phone"].includes(parsed.data.type) ? parsed.data.defaultValue : undefined,
        dropdownOptions: cleanedDropdownOptions,
      };
      if (editingId) {
        await customFieldsApi.update(editingId, data, organizationId);
        toast({ title: "Custom field updated" });
      } else {
        await customFieldsApi.create(data, organizationId, {
          orgWide: Boolean(parsed.data.orgWide && canManageAgencyFields),
        });
        toast({ title: "Custom field created" });
      }
      setShowModal(false);
      load();
    } catch (e: any) { toast({ title: e.message, variant: "destructive" }); } // eslint-disable-line @typescript-eslint/no-explicit-any
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await customFieldsApi.delete(deleteTarget.id, organizationId);
      toast({ title: `${deleteTarget.name} deleted` });
      setDeleteTarget(null);
      load();
    } catch (e: any) { toast({ title: e.message, variant: "destructive" }); } // eslint-disable-line @typescript-eslint/no-explicit-any
    finally { setDeleting(false); }
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    try {
      await customFieldsApi.update(deactivateTarget.id, { active: false }, organizationId);
      toast({ title: `${deactivateTarget.name} deactivated` });
      setDeactivateTarget(null);
      load();
    } catch (e: any) { toast({ title: e.message, variant: "destructive" }); } // eslint-disable-line @typescript-eslint/no-explicit-any
  };

  const handleToggleActive = async (f: CustomField) => {
    if (!canEditField(f)) return;
    if (f.active) {
      setDeactivateTarget(f);
    } else {
      try {
        await customFieldsApi.update(f.id, { active: true }, organizationId);
        toast({ title: `${f.name} activated` });
        load();
      } catch (e: any) { toast({ title: e.message, variant: "destructive" }); } // eslint-disable-line @typescript-eslint/no-explicit-any
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h4 className="text-base font-semibold text-foreground">Custom Fields</h4>
          <p className="text-sm text-muted-foreground">Admins can create agency-wide fields visible to everyone in the org. Anyone can create personal fields visible only to themselves.</p>
        </div>
        {canManagePersonalFields && (
          <Button onClick={openAdd} size="sm" className="gap-1.5"><Plus className="w-3.5 h-3.5" /> Add Custom Field</Button>
        )}
      </div>

      {standardOn && canManageAgencyFields && !isImpersonating && <StandardFieldsPanel onChanged={load} />}

      {fields.length === 0 ? (
        <div className="bg-accent/50 rounded-xl p-8 text-center">
          <Info className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <h4 className="font-medium text-foreground mb-4">No custom fields yet</h4>
          {canManagePersonalFields && (
            <Button onClick={openAdd} size="sm" className="gap-1.5"><Plus className="w-3.5 h-3.5" /> Add Custom Field</Button>
          )}
        </div>
      ) : (
        <div className="bg-card rounded-xl border overflow-hidden">
          <div className={`grid ${gridCols} gap-2 px-4 py-2 border-b text-[11px] font-medium text-muted-foreground uppercase tracking-wide`}>
            <span>Field Name</span><span>Type</span><span>Applies To</span><span>Scope</span><span>Required</span><span>Active</span><span></span>
          </div>
          {fields.map(f => {
            const editable = canEditField(f);
            const scopeBadge = f.scope ? SCOPE_BADGE[f.scope] : null;
            const lockTip = f.scope === "system"
              ? "System templates are read-only."
              : f.scope === "agency"
                ? "Only an Admin or Super Admin can manage agency-wide fields."
                : "Only the field's owner can manage a personal field.";
            return (
              <div key={f.id} className={`grid ${gridCols} gap-2 px-4 py-3 border-b last:border-b-0 items-center ${!f.active ? "opacity-50" : ""}`}>
                <span className="text-sm font-medium text-foreground truncate">{f.name}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium w-fit ${TYPE_BADGE_COLORS[f.type]}`}>{f.type}</span>
                <span className="text-xs text-muted-foreground">{f.appliesTo.join(", ")}</span>
                {scopeBadge ? (
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium w-fit ${scopeBadge.cls}`}>{scopeBadge.label}</span>
                ) : <span />}
                <span>{f.required ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <MinusCircle className="w-4 h-4 text-muted-foreground/30" />}</span>
                <Switch checked={f.active} disabled={!editable} onCheckedChange={() => handleToggleActive(f)} />
                <div className="flex gap-1">
                  {canMakeAgencyWide(f) && (
                    <button onClick={() => setAgencyWideTarget(f)} className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground" aria-label={`Make ${f.name} agency-wide`} title="Make agency-wide"><Users className="w-3.5 h-3.5" /></button>
                  )}
                  {editable ? (
                    <>
                      <button onClick={() => openEdit(f)} className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground" aria-label={`Edit ${f.name}`}><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setDeleteTarget(f)} className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive" aria-label={`Delete ${f.name}`}><Trash2 className="w-3.5 h-3.5" /></button>
                    </>
                  ) : (
                    <TooltipProvider><Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex items-center justify-center p-1 text-muted-foreground/50"><Lock className="w-3.5 h-3.5" /></span>
                      </TooltipTrigger>
                      <TooltipContent>{lockTip}</TooltipContent>
                    </Tooltip></TooltipProvider>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {agencyWideTarget && (
        <MakeAgencyWideDialog field={agencyWideTarget} currentUserId={currentUserId} onClose={() => setAgencyWideTarget(null)} onDone={load} />
      )}

      {/* Add/Edit Modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Custom Field" : "Add Custom Field"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground block mb-1.5">Field Name *</label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value.slice(0, 40) }))} placeholder="e.g., Policy Preference" maxLength={40} />
              <p className="text-xs text-muted-foreground mt-1 text-right">{form.name.length}/40</p>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground block mb-1.5">Field Type</label>
              <Select value={form.type} onValueChange={(v: FieldFormState["type"]) => setForm(f => ({ ...f, type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(["Text", "Number", "Date", "Email", "Phone", "Dropdown"] as const).map(t => (
                    <SelectItem key={t} value={t}>{t === "Phone" ? "Phone number" : t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground block mb-1.5">Applies To *</label>
              <div className="flex gap-4">
                {(["Leads", "Clients", "Recruits"] as const).map(v => (
                  <label key={v} className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                    <Checkbox checked={form.appliesTo.includes(v)} onCheckedChange={() => toggleApplies(v)} />
                    {v}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Required</p>
                <p className="text-xs text-muted-foreground">Enforced in the contact view. Lead CSV imports must map a column to it.</p>
              </div>
              <Switch checked={form.required} onCheckedChange={v => setForm(f => ({ ...f, required: v }))} />
            </div>
            {!editingId && canManageAgencyFields && (
              <div className="flex items-center justify-between rounded-lg border p-3 bg-muted/30">
                <div>
                  <p className="text-sm font-medium text-foreground">Agency-wide field</p>
                  <p className="text-xs text-muted-foreground">Visible to everyone in the org. Leave off to create a personal field only you can see and edit.</p>
                </div>
                <Switch checked={form.orgWide} onCheckedChange={v => setForm(f => ({ ...f, orgWide: v }))} />
              </div>
            )}
            {["Text", "Number"].includes(form.type) && (
              <div>
                <label className="text-sm font-medium text-foreground block mb-1.5">Default Value (optional)</label>
                <Input value={form.defaultValue} onChange={e => setForm(f => ({ ...f, defaultValue: e.target.value.slice(0, 200) }))} placeholder="Default value" maxLength={200} />
              </div>
            )}
            {form.type === "Dropdown" && (
              <div>
                <label className="text-sm font-medium text-foreground block mb-1.5">Dropdown Options (2–20, unique)</label>
                <div className="space-y-2">
                  {form.dropdownOptions.map((opt, i) => (
                    <div key={i} className="flex gap-2">
                      <Input value={opt} onChange={e => {
                        const opts = [...form.dropdownOptions];
                        opts[i] = e.target.value.slice(0, 50);
                        setForm(f => ({ ...f, dropdownOptions: opts }));
                      }} placeholder={`Option ${i + 1}`} maxLength={50} />
                      {form.dropdownOptions.length > 2 && (
                        <Button variant="ghost" size="icon" onClick={() => setForm(f => ({ ...f, dropdownOptions: f.dropdownOptions.filter((_, j) => j !== i) }))}>
                          <X className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                  {form.dropdownOptions.length < 20 && (
                    <Button variant="outline" size="sm" onClick={() => setForm(f => ({ ...f, dropdownOptions: [...f.dropdownOptions, ""] }))}>
                      <Plus className="w-3.5 h-3.5 mr-1" /> Add Option
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? "Saving..." : editingId ? "Save Changes" : "Save Field"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.name}?</DialogTitle>
            <DialogDescription>Existing contact data for this field is preserved on each contact record. Deleting only removes the field from new forms.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>{deleting ? "Deleting..." : "Delete Field"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deactivate confirm */}
      <Dialog open={!!deactivateTarget} onOpenChange={() => setDeactivateTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Deactivate {deactivateTarget?.name}?</DialogTitle>
            <DialogDescription>It will be hidden from new contacts but existing data is preserved.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeactivateTarget(null)}>Cancel</Button>
            <Button onClick={handleDeactivate}>Deactivate</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// ==================== LEAD SOURCES TAB ====================

const LeadSourcesTab: React.FC<{ canManage: boolean; organizationId: string | null }> = ({ canManage, organizationId }) => {
  const [sources, setSources] = useState<LeadSource[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", color: "#3B82F6" });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LeadSource | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [replacementId, setReplacementId] = useState<string>("");
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [orderChanged, setOrderChanged] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);

  const load = useCallback(async () => {
    setSources(await leadSourcesApi.getAll(organizationId));
    setOrderChanged(false);
  }, [organizationId]);
  useEffect(() => { load(); }, [load]);

  const openAdd = () => { setEditingId(null); setForm({ name: "", color: "#3B82F6" }); setShowModal(true); };
  const openEdit = (s: LeadSource) => { setEditingId(s.id); setForm({ name: s.name, color: s.color }); setShowModal(true); };

  const handleSave = async () => {
    if (!canManage) return;
    if (!organizationId) {
      toast({ title: "Organization context is missing", variant: "destructive" });
      return;
    }
    const editingSource = editingId ? sources.find(s => s.id === editingId) : null;
    const parsed = leadSourceSchema.safeParse({
      name: form.name,
      color: form.color,
      active: editingSource?.active ?? true,
    });
    if (!parsed.success) {
      toast({ title: parsed.error.issues[0]?.message ?? "Invalid lead source", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await leadSourcesApi.update(editingId, { name: parsed.data.name, color: parsed.data.color }, organizationId);
        toast({ title: "Lead source updated" });
      } else {
        await leadSourcesApi.create({
          name: parsed.data.name,
          color: parsed.data.color,
          active: true,
          order: sources.length + 1,
        }, organizationId);
        toast({ title: "Lead source created" });
      }
      setShowModal(false);
      load();
    } catch (e: any) { toast({ title: e.message, variant: "destructive" }); } // eslint-disable-line @typescript-eslint/no-explicit-any
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !canManage) return;
    if (!organizationId) {
      toast({ title: "Organization context is missing", variant: "destructive" });
      return;
    }
    const inUse = (deleteTarget.usageCount ?? 0) > 0;
    if (inUse && !replacementId) {
      toast({ title: "Choose a replacement source", variant: "destructive" });
      return;
    }
    setDeleting(true);
    try {
      if (inUse) {
        const { reassigned } = await leadSourcesApi.reassignAndDelete(
          deleteTarget.id,
          replacementId,
          organizationId,
        );
        const replacement = sources.find(s => s.id === replacementId);
        toast({
          title: `${deleteTarget.name} deleted`,
          description: `Reassigned ${reassigned} ${reassigned === 1 ? "lead" : "leads"}${replacement ? ` to ${replacement.name}` : ""}.`,
        });
      } else {
        await leadSourcesApi.delete(deleteTarget.id, organizationId);
        toast({ title: `${deleteTarget.name} deleted` });
      }
      setDeleteTarget(null);
      setReplacementId("");
      load();
    } catch (e: any) { toast({ title: e.message, variant: "destructive" }); } // eslint-disable-line @typescript-eslint/no-explicit-any
    finally { setDeleting(false); }
  };

  const handleDrop = (idx: number) => {
    if (!canManage) return;
    if (dragIdx === null || dragIdx === idx) { setDragIdx(null); setOverIdx(null); return; }
    const reordered = [...sources];
    const [moved] = reordered.splice(dragIdx, 1);
    reordered.splice(idx, 0, moved);
    setSources(reordered);
    setDragIdx(null);
    setOverIdx(null);
    setOrderChanged(true);
  };

  const saveOrder = async () => {
    if (!canManage || !organizationId) return;
    setSavingOrder(true);
    try {
      await leadSourcesApi.reorder(sources.map(s => s.id), organizationId);
      toast({ title: "Source order saved" });
      setOrderChanged(false);
      load();
    } catch { toast({ title: "Error saving order", variant: "destructive" }); }
    finally { setSavingOrder(false); }
  };

  const handleToggleActive = async (s: LeadSource) => {
    if (!canManage || !organizationId) return;
    await leadSourcesApi.update(s.id, { active: !s.active }, organizationId);
    toast({ title: `${s.name} ${s.active ? "deactivated" : "activated"}` });
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-base font-semibold text-foreground">Lead Sources</h4>
          <p className="text-sm text-muted-foreground">Options shown when adding or importing contacts.</p>
        </div>
        {canManage && (
          <Button onClick={openAdd} size="sm" className="gap-1.5"><Plus className="w-3.5 h-3.5" /> Add Lead Source</Button>
        )}
      </div>

      {!canManage && <ContactFlowReadOnlyBanner />}

      <div className="bg-card rounded-xl border overflow-hidden">
        {sources.map((s, idx) => (
          <div
            key={s.id}
            draggable={canManage}
            onDragStart={() => canManage && setDragIdx(idx)}
            onDragOver={(e) => { if (!canManage) return; e.preventDefault(); setOverIdx(idx); }}
            onDrop={() => canManage && handleDrop(idx)}
            onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
            className={`flex items-center gap-3 px-4 py-3 border-b last:border-b-0 transition-all ${overIdx === idx && dragIdx !== null ? "bg-primary/10 border-t-2 border-t-primary" : "hover:bg-accent/30"
              } ${dragIdx === idx ? "opacity-50" : ""} ${!s.active ? "opacity-50" : ""}`}
          >
            {canManage ? (
              <GripVertical className="w-4 h-4 text-muted-foreground cursor-grab shrink-0" />
            ) : (
              <div className="w-4 h-4 shrink-0" />
            )}
            <span className="w-4 h-4 rounded-full shrink-0 border border-black/10" style={{ backgroundColor: s.color }} />
            <span className="flex-1 text-sm font-medium text-foreground">{s.name}</span>
            <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full font-medium">{s.usageCount} leads</span>
            {canManage ? (
              <>
                <Switch checked={s.active} onCheckedChange={() => handleToggleActive(s)} />
                <button onClick={() => openEdit(s)} className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"><Pencil className="w-3.5 h-3.5" /></button>
                <button
                  onClick={() => { setDeleteTarget(s); setReplacementId(""); }}
                  className="p-1.5 rounded-md transition-colors hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                  title={(s.usageCount ?? 0) > 0 ? "Reassign leads and delete" : "Delete source"}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">{s.active ? "Active" : "Inactive"}</span>
            )}
          </div>
        ))}
      </div>

      {orderChanged && canManage && (
        <Button onClick={saveOrder} disabled={savingOrder} className="w-full">
          {savingOrder ? "Saving..." : "Save Order"}
        </Button>
      )}

      {/* Add/Edit */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editingId ? "Edit Lead Source" : "Add Lead Source"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            {(() => {
              const editingSource = editingId ? sources.find(s => s.id === editingId) : null;
              const usage = editingSource?.usageCount ?? 0;
              const renaming = !!editingSource && form.name.trim() !== editingSource.name;
              if (renaming && usage > 0) {
                return (
                  <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>Renaming this source will update {usage} existing {usage === 1 ? "lead" : "leads"}.</span>
                  </div>
                );
              }
              return null;
            })()}
            <div>
              <label className="text-sm font-medium text-foreground block mb-1.5">Source Name *</label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value.slice(0, 30) }))} placeholder="e.g., Webinar" maxLength={30} />
              <p className="text-xs text-muted-foreground mt-1 text-right">{form.name.length}/30</p>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground block mb-1.5">Color</label>
              <div className="flex flex-wrap gap-2 mb-2">
                {PRESET_COLORS.map(c => (
                  <button key={c.hex} onClick={() => setForm(f => ({ ...f, color: c.hex }))}
                    className={`w-8 h-8 rounded-lg border-2 transition-all ${form.color === c.hex ? "border-foreground scale-110" : "border-transparent hover:scale-105"}`}
                    style={{ backgroundColor: c.hex }} title={c.name} />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded border border-black/10" style={{ backgroundColor: form.color }} />
                <Input value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} placeholder="#hex" className="flex-1 font-mono text-sm" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? "Saving..." : editingId ? "Save Changes" : "Save Source"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete / Reassign and Delete */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) { setDeleteTarget(null); setReplacementId(""); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.name}?</DialogTitle>
            <DialogDescription>
              {(deleteTarget?.usageCount ?? 0) > 0
                ? `This source is assigned to ${deleteTarget?.usageCount} ${deleteTarget?.usageCount === 1 ? "lead" : "leads"}. Choose a replacement source — those leads will be reassigned before this source is deleted.`
                : "This action cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          {(deleteTarget?.usageCount ?? 0) > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Replacement source</label>
              <Select value={replacementId} onValueChange={setReplacementId}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Select a source…" /></SelectTrigger>
                <SelectContent>
                  {sources
                    .filter(s => s.active && s.id !== deleteTarget?.id)
                    .map(s => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {sources.filter(s => s.active && s.id !== deleteTarget?.id).length === 0 && (
                <p className="text-xs text-destructive">No other active sources available. Create one before deleting this source.</p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDeleteTarget(null); setReplacementId(""); }}>Cancel</Button>
            {(deleteTarget?.usageCount ?? 0) > 0 ? (
              <Button
                variant="destructive"
                onClick={handleDelete}
                disabled={deleting || !replacementId}
              >
                {deleting ? "Reassigning..." : "Reassign and Delete"}
              </Button>
            ) : (
              <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
                {deleting ? "Deleting..." : "Delete"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// ==================== DUPLICATE DETECTION TAB ====================

const DuplicateDetectionTab: React.FC<{
  settings: ContactManagementSettings | null;
  onReload: () => void;
  canManage: boolean;
}> = ({ settings, onReload, canManage }) => {
  const [detectionRule, setDetectionRule] = useState<string>(settings?.duplicateDetectionRule || "phone_or_email");
  const [detectionScope, setDetectionScope] = useState<string>(settings?.duplicateDetectionScope || "all_agents");
  const [manualAction, setManualAction] = useState<string>(settings?.manualAction || "warn");
  const [csvAction, setCsvAction] = useState<string>(settings?.csvAction || "flag");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (settings) {
      setDetectionRule(settings.duplicateDetectionRule);
      setDetectionScope(settings.duplicateDetectionScope);
      setManualAction(settings.manualAction);
      setCsvAction(settings.csvAction);
      setDirty(false);
    }
  }, [settings]);

  const markDirty = () => setDirty(true);

  const handleSave = async () => {
    if (!canManage || !settings?.organizationId) return;
    setSaving(true);
    try {
      await contactManagementSettingsSupabaseApi.updateSettings(settings.organizationId, {
        duplicateDetectionRule: detectionRule,
        duplicateDetectionScope: detectionScope,
        manualAction,
        csvAction,
      });

      toast({ title: "Duplicate detection settings saved" });
      onReload();
      setDirty(false);
    } catch (err) {
      console.error("Error saving duplicate settings:", err);
      toast({ title: "Failed to save settings", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const RadioOption = ({ name, value, current, onChange, label, desc }: { name: string; value: string; current: string; onChange: (v: string) => void; label: string; desc: string }) => (
    <label className={`flex items-start gap-3 py-2 ${canManage ? "cursor-pointer" : "cursor-default opacity-80"}`} onClick={() => { if (!canManage) return; onChange(value); markDirty(); }}>
      <div className={`mt-0.5 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center transition-colors ${current === value ? "border-[#3B82F6]" : "border-[#64748B]"}`}>
        {current === value && <div className="w-2 h-2 rounded-full bg-[#3B82F6]" />}
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
    </label>
  );

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-base font-semibold text-foreground">Duplicate Detection</h4>
      </div>

      {!canManage && <ContactFlowReadOnlyBanner />}

      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-4 py-3 text-xs text-emerald-300">
        {DUPLICATE_DETECTION_ACTIVE_NOTE}
      </div>

      {/* Card 1 — Detection Rule */}
      <div className="bg-card border border-border rounded-lg p-5 space-y-3">
        <div>
          <h5 className="text-sm font-bold text-foreground">Detection Rule</h5>
        </div>
        <div className="space-y-1">
          <RadioOption name="rule" value="phone_only" current={detectionRule} onChange={setDetectionRule} label="Match on Phone Only" desc="Flag as duplicate if phone number already exists" />
          <RadioOption name="rule" value="email_only" current={detectionRule} onChange={setDetectionRule} label="Match on Email Only" desc="Flag as duplicate if email address already exists" />
          <RadioOption name="rule" value="phone_or_email" current={detectionRule} onChange={setDetectionRule} label="Match on Phone OR Email" desc="Flag as duplicate if either field matches an existing contact" />
          <RadioOption name="rule" value="phone_and_email" current={detectionRule} onChange={setDetectionRule} label="Match on Phone AND Email" desc="Flag as duplicate if both fields match the same existing contact" />
        </div>
      </div>

      {/* Card 2 — Detection Scope */}
      <div className="bg-card border border-border rounded-lg p-5 space-y-3">
        <div>
          <h5 className="text-sm font-bold text-foreground">Detection Scope</h5>
        </div>
        <div className="space-y-1">
          <RadioOption name="scope" value="all_agents" current={detectionScope} onChange={setDetectionScope} label="Check Across All Agents" desc="A duplicate is flagged regardless of which agent owns the contact" />
          <RadioOption name="scope" value="assigned_only" current={detectionScope} onChange={setDetectionScope} label="Check Within Assigned Agent Only" desc="Only flag as duplicate if the same agent already has that contact" />
        </div>
      </div>

      {/* Card 3 — On Duplicate Found */}
      <div className="bg-card border border-border rounded-lg p-5 space-y-3">
        <div>
          <h5 className="text-sm font-bold text-foreground">On Duplicate Found</h5>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">When Adding Manually</p>
          <RadioOption name="manual" value="warn" current={manualAction} onChange={setManualAction} label="Show Warning and Let Agent Decide" desc="Agent sees a side-by-side comparison and can save anyway, merge, or cancel" />
          <RadioOption name="manual" value="block" current={manualAction} onChange={setManualAction} label="Block Save Entirely" desc="Agent cannot save the contact until the duplicate is resolved" />
        </div>
        <div className="border-t border-border" />
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">When Importing via CSV</p>
          <RadioOption name="csv" value="skip" current={csvAction} onChange={setCsvAction} label="Skip Duplicates Automatically" desc="Duplicate rows are ignored and not imported" />
          <RadioOption name="csv" value="flag" current={csvAction} onChange={setCsvAction} label="Flag for Review" desc="Import proceeds but duplicates are marked for admin review" />
          <RadioOption name="csv" value="import" current={csvAction} onChange={setCsvAction} label="Import Anyway" desc="All rows import regardless of duplicates, a Duplicate tag is applied" />
        </div>
      </div>

      {/* Card 4 — Merge Settings (deferred) */}
      <div className="bg-card border border-border rounded-lg p-5 space-y-2 opacity-60 pointer-events-none">
        <div className="flex items-center justify-between">
          <div>
            <h5 className="text-sm font-bold text-foreground">Merge Settings</h5>
            <p className="text-xs text-muted-foreground">Contact merging is not built yet — these preferences are not saved.</p>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wide bg-muted text-muted-foreground px-2 py-0.5 rounded border border-border">Not Active</span>
        </div>
      </div>

      {canManage && (
        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={saving}>{saving ? "Saving..." : "Save Settings"}</Button>
        </div>
      )}
    </div>
  );
};

// ==================== REQUIRED FIELDS TAB ====================

const LEAD_REQUIRED_LOCKED = ["First Name", "Last Name", "Phone"];
const LEAD_OPTIONAL = ["Email", "State", "Lead Source", "Date of Birth", "Age", "Best Time to Call", "Assigned Agent"];
const CLIENT_REQUIRED_LOCKED = ["First Name", "Last Name", "Phone"];
const CLIENT_OPTIONAL = ["Email", "State", "Policy Type", "Carrier", "Policy Number", "Face Amount", "Premium Amount", "Sold Date", "Effective Date", "Draft Date", "Payment Frequency", "Beneficiary Name"];
const RECRUIT_REQUIRED_LOCKED = ["First Name", "Last Name", "Phone"];
const RECRUIT_OPTIONAL = ["Email", "State", "Status", "Assigned Agent", "Notes"];

const RequiredFieldsTab: React.FC<{
  settings: ContactManagementSettings | null;
  onReload: () => void;
  canManage: boolean;
}> = ({ settings, onReload, canManage }) => {
  const [leadRequired, setLeadRequired] = useState<Record<string, boolean>>(() => {
    const r: Record<string, boolean> = {};
    LEAD_OPTIONAL.forEach(f => r[f] = settings?.requiredFieldsLead?.[f] || false);
    return r;
  });
  const [clientRequired, setClientRequired] = useState<Record<string, boolean>>(() => {
    const r: Record<string, boolean> = {};
    CLIENT_OPTIONAL.forEach(f => r[f] = settings?.requiredFieldsClient?.[f] || false);
    return r;
  });
  const [recruitRequired, setRecruitRequired] = useState<Record<string, boolean>>(() => {
    const r: Record<string, boolean> = {};
    RECRUIT_OPTIONAL.forEach(f => r[f] = settings?.requiredFieldsRecruit?.[f] || false);
    return r;
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      const lr: Record<string, boolean> = {};
      LEAD_OPTIONAL.forEach(f => lr[f] = settings.requiredFieldsLead?.[f] || false);
      setLeadRequired(lr);

      const cr: Record<string, boolean> = {};
      CLIENT_OPTIONAL.forEach(f => cr[f] = settings.requiredFieldsClient?.[f] || false);
      setClientRequired(cr);

      const rr: Record<string, boolean> = {};
      RECRUIT_OPTIONAL.forEach(f => rr[f] = settings.requiredFieldsRecruit?.[f] || false);
      setRecruitRequired(rr);
    }
  }, [settings]);

  const handleSave = async () => {
    if (!canManage || !settings?.organizationId) return;
    setSaving(true);
    try {
      await contactManagementSettingsSupabaseApi.updateSettings(settings.organizationId, {
        requiredFieldsLead: leadRequired,
        requiredFieldsClient: clientRequired,
        requiredFieldsRecruit: recruitRequired,
      });

      toast({ title: "Required field settings saved" });
      onReload();
    } catch (err) {
      console.error("Error saving required fields:", err);
      toast({ title: "Failed to save settings", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const FieldRow = ({ name, locked, checked, onChange }: { name: string; locked?: boolean; checked: boolean; onChange?: (v: boolean) => void }) => (
    <div className="flex items-center justify-between px-4 py-2.5 border-b border-border last:border-b-0">
      <span className="text-sm text-foreground">{name}</span>
      <div className="flex items-center gap-2">
        {locked && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild><Lock className="w-3.5 h-3.5 text-muted-foreground" /></TooltipTrigger>
              <TooltipContent><p>This field is always required and cannot be turned off</p></TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
        <Switch checked={checked} disabled={locked || !canManage} onCheckedChange={onChange} className={locked || !canManage ? "opacity-40" : ""} />
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-base font-semibold text-foreground">Required Fields</h4>
      </div>

      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-emerald-300 mt-0.5 shrink-0" />
        <p className="text-xs text-emerald-300">{REQUIRED_FIELDS_ACTIVE_NOTE}</p>
      </div>

      {!canManage && <ContactFlowReadOnlyBanner />}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Lead Fields */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <h5 className="text-sm font-semibold text-foreground">Lead Fields</h5>
            <span className="text-[10px] bg-[#3B82F6]/20 text-[#3B82F6] px-1.5 py-0.5 rounded font-medium">Leads</span>
          </div>
          <div className="bg-card border border-border rounded-lg overflow-hidden">
            {LEAD_REQUIRED_LOCKED.map(f => <FieldRow key={f} name={f} locked checked />)}
            {LEAD_OPTIONAL.map(f => (
              <FieldRow key={f} name={f} checked={leadRequired[f]} onChange={v => setLeadRequired(prev => ({ ...prev, [f]: v }))} />
            ))}
          </div>
        </div>

        {/* Client Fields */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <h5 className="text-sm font-semibold text-foreground">Client Fields</h5>
            <span className="text-[10px] bg-[#22C55E]/20 text-[#22C55E] px-1.5 py-0.5 rounded font-medium">Clients</span>
          </div>
          <div className="bg-card border border-border rounded-lg overflow-hidden">
            {CLIENT_REQUIRED_LOCKED.map(f => <FieldRow key={f} name={f} locked checked />)}
            {CLIENT_OPTIONAL.map(f => (
              <FieldRow key={f} name={f} checked={clientRequired[f]} onChange={v => setClientRequired(prev => ({ ...prev, [f]: v }))} />
            ))}
          </div>
        </div>

        {/* Recruit Fields */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <h5 className="text-sm font-semibold text-foreground">Recruit Fields</h5>
            <span className="text-[10px] bg-purple-500/20 text-purple-300 px-1.5 py-0.5 rounded font-medium">Recruits</span>
          </div>
          <div className="bg-card border border-border rounded-lg overflow-hidden">
            {RECRUIT_REQUIRED_LOCKED.map(f => <FieldRow key={f} name={f} locked checked />)}
            {RECRUIT_OPTIONAL.map(f => (
              <FieldRow key={f} name={f} checked={recruitRequired[f]} onChange={v => setRecruitRequired(prev => ({ ...prev, [f]: v }))} />
            ))}
          </div>
        </div>
      </div>

      {canManage && (
        <Button onClick={handleSave} disabled={saving} className="w-full">{saving ? "Saving..." : "Save Required Fields"}</Button>
      )}
    </div>
  );
};

// ==================== MAIN COMPONENT ====================

const ContactManagement: React.FC = () => {
  const { organizationId } = useOrganization();
  const { user, profile } = useAuth();
  // Remount the settings/draft lifetime on identity changes: another agency's fields never paint,
  // and a late read from the old instance cannot seed the new instance's layout.
  return <ContactManagementContent key={JSON.stringify([organizationId, user?.id, profile?.id])} />;
};

const ContactManagementContent: React.FC = () => {
  const { organizationId } = useOrganization();
  const { profile } = useAuth();
  const canManage = canManageContactFlow(profile);
  const [activeTab, setActiveTab] = useState(0);
  const [settings, setSettings] = useState<ContactManagementSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(true);

  const fetchSettings = useCallback(async () => {
    if (!organizationId) return;
    try {
      setLoadingSettings(true);
      const data = await contactManagementSettingsSupabaseApi.getSettings(organizationId);

      if (data) {
        setSettings({
          id: data.id,
          organizationId: data.organizationId,
          duplicateDetectionRule: data.duplicateDetectionRule,
          duplicateDetectionScope: data.duplicateDetectionScope,
          manualAction: data.manualAction,
          csvAction: data.csvAction,
          requiredFieldsLead: data.requiredFieldsLead as Record<string, boolean>,
          requiredFieldsClient: data.requiredFieldsClient as Record<string, boolean>,
          requiredFieldsRecruit: (data.requiredFieldsRecruit ?? {}) as Record<string, boolean>,
          fieldOrderLead: data.fieldOrderLead,
          fieldOrderClient: data.fieldOrderClient,
          fieldOrderRecruit: data.fieldOrderRecruit,
          assignmentMethod: data.assignmentMethod,
          assignmentSpecificAgentId: data.assignmentSpecificAgentId,
          assignmentRotation: data.assignmentRotation as string[],
          importOverride: data.importOverride,
          importMethod: data.importMethod,
          importSpecificAgentId: data.importSpecificAgentId,
          importRotation: data.importRotation as string[],
          updatedAt: data.updatedAt,
        });
      } else {
        setSettings(contactManagementSettingsSupabaseApi.getDefaultSettings(organizationId));
      }
    } catch (err: unknown) {
      console.error("Error fetching contact settings:", err);
      const code = typeof err === "object" && err && "code" in err ? String((err as { code?: string }).code) : "";
      if (code === "PGRST205") {
        toast({
          title: "Database setup required",
          description: "The settings table is missing. Please run the required SQL migrations in your Supabase dashboard.",
          variant: "destructive",
        });
      } else {
        toast({ title: "Error loading contact settings", variant: "destructive" });
      }
    } finally {
      setLoadingSettings(false);
    }
  }, [organizationId]);

  useEffect(() => {
    if (organizationId) {
      fetchSettings();
    }
  }, [organizationId, fetchSettings]);

  if (loadingSettings && organizationId) {
    return (
      <div className="flex items-center justify-center p-12 bg-card rounded-xl border border-border">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-foreground">Contact Management</h3>
      </div>

      {/* Tab bar */}
      <div className="border-b overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {TABS.map((tab, i) => (
            <button
              key={tab}
              onClick={() => setActiveTab(i)}
              className={`px-4 py-2.5 text-sm font-medium transition-colors relative whitespace-nowrap ${activeTab === i
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
                }`}
            >
              {tab}
              {activeTab === i && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-t" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      {activeTab === 0 && <PipelineStagesTab canManage={canManage} organizationId={organizationId} />}
      {activeTab === 1 && <CustomFieldsTab />}
      {activeTab === 2 && <LeadSourcesTab canManage={canManage} organizationId={organizationId} />}
      {activeTab === 3 && <DuplicateDetectionTab settings={settings} onReload={fetchSettings} canManage={canManage} />}
      {activeTab === 4 && <RequiredFieldsTab settings={settings} onReload={fetchSettings} canManage={canManage} />}
      {activeTab === 5 && <FieldLayoutTab settings={settings} onReload={fetchSettings} canManage={canManage} />}
    </div>
  );
};

// ==================== FIELD LAYOUT TAB ====================

function sanitizeContactFieldLayoutFromSettings(raw: unknown): ContactFieldLayout {
  const out: ContactFieldLayout = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const o = raw as Record<string, unknown>;
  for (const k of ["lead", "client", "recruit"] as ContactType[]) {
    const arr = o[k];
    if (Array.isArray(arr) && arr.every((x) => typeof x === "string")) {
      out[k] = arr as string[];
    }
  }
  return out;
}

type FieldLayoutMode = "user" | "agency";

const FieldLayoutTab: React.FC<{ settings: ContactManagementSettings | null; onReload: () => void; canManage: boolean }> = ({ settings, onReload, canManage }) => {
  const { user } = useAuth();
  const [activeType, setActiveType] = useState<ContactType>("lead");
  const [mode, setMode] = useState<FieldLayoutMode>("user");
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [items, setItems] = useState<{ id: string, name: string, isCustom: boolean }[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [userContactLayout, setUserContactLayout] = useState<ContactFieldLayout | undefined>(undefined);
  const [fieldVisibility, setFieldVisibility] = useState<Record<string, Record<string, boolean>>>({});
  const [showHidden, setShowHidden] = useState(false);
  const visibilitySaveTimer = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => () => {
    if (visibilitySaveTimer.current) clearTimeout(visibilitySaveTimer.current);
  }, []);


  // Non-admins are forced to user mode.
  useEffect(() => {
    if (!canManage && mode === "agency") setMode("user");
  }, [canManage, mode]);

  useEffect(() => {
    const currentVis = fieldVisibility[activeType] || {};
    const hasHidden = Object.values(currentVis).includes(false);
    setShowHidden(hasHidden);
  }, [activeType]);

  const fetchCustomFields = useCallback(async () => {
    const oid = settings?.organizationId;
    if (!oid) {
      setCustomFields([]);
      return;
    }
    try {
      const data = await customFieldsApi.getAll(oid);
      setCustomFields(data);
    } catch (e) {
      console.error(e);
    }
  }, [settings?.organizationId]);

  useEffect(() => {
    fetchCustomFields();
  }, [fetchCustomFields]);

  useEffect(() => {
    if (!user?.id) {
      setUserContactLayout(undefined);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("user_preferences")
          .select("settings")
          .eq("user_id", user.id)
          .maybeSingle();
        if (error) throw error;
        if (cancelled) return;
        const rawSettings = data?.settings as Record<string, unknown> | undefined;
        const blob = rawSettings?.[CONTACT_FIELD_LAYOUT_KEY];
        setUserContactLayout(sanitizeContactFieldLayoutFromSettings(blob));
        
        const fVis = (rawSettings?.fieldVisibility as Record<string, Record<string, boolean>>) || {};
        setFieldVisibility(fVis);
      } catch (e) {
        console.error(e);
        if (!cancelled) setUserContactLayout({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!settings) return;

    const userOrder = userContactLayout?.[activeType];
    const orgOrder = activeType === "lead"
      ? settings.fieldOrderLead
      : activeType === "client"
        ? settings.fieldOrderClient
        : settings.fieldOrderRecruit;
    // In agency mode we edit the agency default directly; user layout is ignored.
    const order = mode === "agency"
      ? resolveFieldOrder(activeType, orgOrder, undefined)
      : resolveFieldOrder(activeType, userOrder, orgOrder);

    setItems(buildContactDetailFields({ type: activeType, order, definitions: customFields })
      .map(field => ({ id: field.id, name: field.label, isCustom: field.kind === "custom" })));

  }, [settings, activeType, customFields, userContactLayout, mode]);

  const currentVis = fieldVisibility[activeType] || {};
  
  const isFieldVisible = (id: string) => {
    if (id === "firstName" || id === "phone") return true;
    if (typeof currentVis[id] === "boolean") return currentVis[id];
    // A hidden legacy alias remains hidden after representative selection. An explicit toggle on
    // the current identity takes precedence; opening settings never rewrites the preference bag.
    if (id.startsWith("custom:")) {
      const name = normalizeFieldName(id.slice(7));
      return !Object.keys(currentVis).some(alias => alias.startsWith("custom:")
        && normalizeFieldName(alias.slice(7)) === name && currentVis[alias] === false);
    }
    return true;
  };

  const visibleFields = items.filter(i => isFieldVisible(i.id));
  const hiddenFields = items.filter(i => !isFieldVisible(i.id));

  const handleDrop = (visibleIdx: number) => {
    if (dragIdx === null || dragIdx === visibleIdx) { setDragIdx(null); setOverIdx(null); return; }
    const reorderedVisible = [...visibleFields];
    const [moved] = reorderedVisible.splice(dragIdx, 1);
    reorderedVisible.splice(visibleIdx, 0, moved);
    
    setItems([...reorderedVisible, ...hiddenFields]);
    setDragIdx(null);
    setOverIdx(null);
  };

  const saveVisibilityToSupabase = async (newVis: Record<string, Record<string, boolean>>) => {
    if (!user?.id) return;
    try {
      const { data } = await supabase
        .from('user_preferences')
        .select('settings')
        .eq('user_id', user.id)
        .maybeSingle();
      const currentSettings = (data as any)?.settings || {};
      const newSettings = {
        ...currentSettings,
        fieldVisibility: newVis
      };
      await supabase.from('user_preferences').upsert(
        { user_id: user.id, settings: newSettings },
        { onConflict: 'user_id' }
      );
      sonnerToast.success("Field visibility saved");
    } catch (e) {
      console.error(e);
      toast({ title: "Error saving visibility", variant: "destructive" });
    }
  };

  const toggleVisibility = (id: string, isVisible: boolean) => {
    if (id === "firstName" || id === "phone") return;

    setFieldVisibility(prev => {
      const typeVis = { ...(prev[activeType] || {}) };
      typeVis[id] = isVisible;
      const next = { ...prev, [activeType]: typeVis };
      
      if (visibilitySaveTimer.current) clearTimeout(visibilitySaveTimer.current);
      visibilitySaveTimer.current = setTimeout(() => {
        saveVisibilityToSupabase(next);
      }, 1500);

      return next;
    });
  };

  const handleSave = async () => {
    const fieldIds = items
      .map((i) => i.id)
      .filter((id) => typeof id === "string" && id.length > 0);

    if (mode === "agency") {
      if (!canManage || !settings?.organizationId) {
        toast({ title: "Error saving layout", description: "Admin/Super Admin only.", variant: "destructive" });
        return;
      }
      setSaving(true);
      try {
        // Validate via the same schema used for user layout.
        const validated = ContactFieldLayoutSchema.parse({ [activeType]: fieldIds });
        const arr = validated[activeType] ?? [];
        const payload: Record<string, unknown> = {};
        if (activeType === "lead") payload.fieldOrderLead = arr;
        else if (activeType === "client") payload.fieldOrderClient = arr;
        else payload.fieldOrderRecruit = arr;
        await contactManagementSettingsSupabaseApi.updateSettings(settings.organizationId, payload);
        sonnerToast.success("Agency default layout saved");
        onReload();
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        toast({ title: "Error saving layout", description: message, variant: "destructive" });
      } finally {
        setSaving(false);
      }
      return;
    }

    // mode === "user"
    if (!user?.id) {
      toast({ title: "Error saving layout", description: "Not signed in.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const { data: current, error: curErr } = await supabase
        .from("user_preferences")
        .select("settings")
        .eq("user_id", user.id)
        .maybeSingle();
      if (curErr) throw curErr;

      const currentSettings = (current?.settings as Record<string, unknown> | undefined) ?? {};
      const prevSanitized = sanitizeContactFieldLayoutFromSettings(currentSettings[CONTACT_FIELD_LAYOUT_KEY]);

      const contact_field_layout = ContactFieldLayoutSchema.parse({
        ...prevSanitized,
        [activeType]: fieldIds,
      });

      const newSettings = {
        ...currentSettings,
        [CONTACT_FIELD_LAYOUT_KEY]: contact_field_layout,
      };

      const { error } = await supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, settings: newSettings }, { onConflict: "user_id" });

      if (error) throw error;
      setUserContactLayout(contact_field_layout);
      sonnerToast.success("Field layout saved");
      onReload();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toast({ title: "Error saving layout", description: message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  /** Clear the current user's personal layout for the active contact type (My Layout mode only). */
  const handleResetToAgencyDefault = async () => {
    if (!user?.id) return;
    setResetting(true);
    try {
      const { data: current, error: curErr } = await supabase
        .from("user_preferences")
        .select("settings")
        .eq("user_id", user.id)
        .maybeSingle();
      if (curErr) throw curErr;

      const currentSettings = (current?.settings as Record<string, unknown> | undefined) ?? {};
      const prev = sanitizeContactFieldLayoutFromSettings(currentSettings[CONTACT_FIELD_LAYOUT_KEY]);
      const next: ContactFieldLayout = { ...prev };
      delete next[activeType];
      const validated = ContactFieldLayoutSchema.parse(next);

      const newSettings = { ...currentSettings, [CONTACT_FIELD_LAYOUT_KEY]: validated };
      const { error } = await supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, settings: newSettings }, { onConflict: "user_id" });
      if (error) throw error;

      setUserContactLayout(validated);
      sonnerToast.success("Personal layout cleared — using agency default");
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toast({ title: "Error clearing layout", description: message, variant: "destructive" });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="space-y-1">
          <h4 className="text-base font-semibold text-foreground">Field Layout</h4>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Drag and drop fields to reorder how they appear on the contact view.
            {" "}<span className="text-foreground/80">My Layout</span> affects only your view.
            {" "}<span className="text-foreground/80">Agency Default</span> applies to users who have not customized their own layout.
          </p>
          <div className="flex items-center gap-2 mt-2">
            <div className="inline-flex bg-muted rounded-lg p-1">
              <button
                onClick={() => setMode("user")}
                className={`px-3 py-1 rounded-md text-xs font-medium ${mode === "user" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >My Layout</button>
              {canManage ? (
                <button
                  onClick={() => setMode("agency")}
                  className={`px-3 py-1 rounded-md text-xs font-medium ${mode === "agency" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                >Agency Default</button>
              ) : (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button disabled className="px-3 py-1 rounded-md text-xs font-medium text-muted-foreground/40 cursor-not-allowed">Agency Default</button>
                    </TooltipTrigger>
                    <TooltipContent><p>Admin or Super Admin only</p></TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
            {mode === "user" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={handleResetToAgencyDefault}
                disabled={resetting || !userContactLayout?.[activeType]}
              >
                {resetting ? "Resetting..." : "Reset to Agency Default"}
              </Button>
            )}
          </div>
        </div>
        <div className="flex bg-muted rounded-lg p-1">
          {(["lead", "client", "recruit"] as const).map(t => (
            <button
              key={t}
              onClick={() => setActiveType(t)}
              className={`px-4 py-1.5 rounded-md text-xs font-medium transition-all uppercase tracking-wide ${activeType === t ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              {t}s
            </button>
          ))}
        </div>
      </div>

      <div className="bg-card rounded-xl border border-border overflow-hidden">
        {visibleFields.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground italic">No fields configured for this type.</div>
        ) : (
          visibleFields.map((item, idx) => {
            const isProtected = item.id === "firstName" || item.id === "phone";
            return (
            <div
              key={item.id}
              draggable
              onDragStart={() => setDragIdx(idx)}
              onDragOver={e => { e.preventDefault(); setOverIdx(idx); }}
              onDrop={() => handleDrop(idx)}
              onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
              className={`flex items-center gap-3 px-4 py-3 border-b border-border last:border-b-0 transition-all ${overIdx === idx && dragIdx !== null ? "bg-primary/10 border-t-2 border-t-primary" : "hover:bg-accent/30"} ${dragIdx === idx ? "opacity-50" : ""}`}
            >
              <GripVertical className="w-4 h-4 text-muted-foreground cursor-grab shrink-0" />
              <div className="flex-1 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">{item.name}</span>
                  {item.isCustom ? (
                    <span className="text-[10px] font-bold bg-blue-500/10 text-blue-600 px-1.5 py-0.5 rounded border border-blue-500/20 uppercase tracking-tight">Custom</span>
                  ) : (
                    <span className="text-[10px] font-bold bg-muted text-muted-foreground px-1.5 py-0.5 rounded border border-border uppercase tracking-tight">Standard</span>
                  )}
                </div>
                {isProtected ? (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button disabled className="p-1.5 text-muted-foreground/40 cursor-not-allowed">
                          <Eye className="w-4 h-4" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent><p>This field cannot be hidden</p></TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : (
                  <button
                    onClick={() => toggleVisibility(item.id, false)}
                    className="p-1.5 text-muted-foreground hover:text-foreground rounded-md hover:bg-accent transition-colors"
                    title="Hide field"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )})
        )}
      </div>

      {/* Hidden Fields Section */}
      <div className="mt-6 border border-border rounded-xl bg-muted/20 overflow-hidden">
        <button
          onClick={() => setShowHidden(!showHidden)}
          className="w-full flex items-center justify-between px-4 py-3 bg-muted/40 hover:bg-muted/60 transition-colors"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-foreground">Hidden Fields</span>
            <span className="text-xs bg-card border border-border px-2 py-0.5 rounded-full font-medium text-muted-foreground">
              {hiddenFields.length}
            </span>
          </div>
          {showHidden ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </button>
        
        {showHidden && hiddenFields.length > 0 && (
          <div className="border-t border-border">
            {hiddenFields.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 px-4 py-3 border-b border-border last:border-b-0 hover:bg-accent/30 transition-all opacity-75"
              >
                <div className="w-4 h-4 shrink-0" /> {/* Spacer for grip */}
                <div className="flex-1 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground line-through">{item.name}</span>
                    {item.isCustom ? (
                      <span className="text-[10px] font-bold bg-blue-500/10 text-blue-600 px-1.5 py-0.5 rounded border border-blue-500/20 uppercase tracking-tight">Custom</span>
                    ) : (
                      <span className="text-[10px] font-bold bg-muted text-muted-foreground px-1.5 py-0.5 rounded border border-border uppercase tracking-tight">Standard</span>
                    )}
                  </div>
                  <button
                    onClick={() => toggleVisibility(item.id, true)}
                    className="p-1.5 text-muted-foreground hover:text-foreground rounded-md hover:bg-accent transition-colors"
                    title="Restore field"
                  >
                    <EyeOff className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <Button
          onClick={handleSave}
          disabled={saving || (mode === "agency" && !canManage)}
          className="min-w-[160px]"
        >
          {saving ? "Saving..." : mode === "agency" ? "Save Agency Default" : "Save My Layout"}
        </Button>
      </div>
    </div>
  );
};

export default ContactManagement;
