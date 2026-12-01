import React, { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { customFieldSchema } from "@/components/settings/contact-flow/contactFlowSchemas";
import { CUSTOM_FIELD_MESSAGES, isOrganizationWideCustomFieldConflict } from "@/lib/custom-field-errors";
import { classifyRequestedFieldName, isReservedImportCustomFieldName, normalizeFieldName } from "@/lib/import-field-matching";
import { buildFieldCatalog } from "@/lib/google-sheets/fieldCatalog";
import { STANDARD_FIELDS, type CatalogField, type CustomFieldType } from "@/lib/google-sheets/schema";
import { customFieldsSupabaseApi } from "@/lib/supabase-settings";
import { provisionStandardLeadFields, STANDARD_LEAD_FIELD_NAMES, standardFieldForName } from "@/lib/standard-lead-fields";

const TYPES: CustomFieldType[] = ["Text", "Number", "Date", "Dropdown", "Email", "Phone"];
const BUILT_IN_KEY = new Map<string, string>(STANDARD_FIELDS.map((f) => [f.label, f.key]));

type FieldLookup =
  | { kind: "existing" | "standard"; name: string }
  | { kind: "created"; id: string; name: string };

export interface CreateFieldViewer { id: string | null; canManageAgency: boolean; isImpersonating: boolean; organizationId: string | null }
interface Props {
  suggestedName: string;
  fields: CatalogField[];
  viewer: CreateFieldViewer;
  catalogUnavailable?: boolean;
  /** Re-reads the server catalog; resolves to the fresh field list (null when it failed). */
  refreshCatalog: () => Promise<CatalogField[] | null>;
  onMapped: (target: string, message: string, refreshedFields?: CatalogField[]) => void;
  onCancel: () => void;
}

/**
 * Inline "Create custom field" for one sheet column, with the SAME rules as Settings and the CSV importer: shared Zod
 * schema, one logical name per agency (classifyRequestedFieldName, then the database guard), built-ins never shadowed.
 * Standard fields (Address, City, ZIP Code) are agency-wide: an Admin adds them for the agency; anyone else is told to
 * ask an Admin, so no personal copy blocks the name again. A name held by a field this user cannot see fails closed.
 */
const CreateCustomFieldForm: React.FC<Props> = ({ suggestedName, fields, viewer, catalogUnavailable = false, refreshCatalog, onMapped, onCancel }) => {
  const standard = standardFieldForName(suggestedName);
  const [name, setName] = useState(standard?.name ?? suggestedName.trim().slice(0, 40));
  const [type, setType] = useState<CustomFieldType>("Text");
  const [options, setOptions] = useState("");
  const [agencyWide, setAgencyWide] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isStandard = standardFieldForName(name) !== null;

  const [pending, setPending] = useState<FieldLookup | null>(null);
  const mapped = useRef(onMapped);
  const mounted = useRef(false);
  useLayoutEffect(() => { mapped.current = onMapped; }, [onMapped]);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // After a write (or a duplicate response), retries only read the authorized catalog.
  const resolveField = async (lookup: FieldLookup) => {
    if (!mounted.current) return;
    setPending(lookup);
    const fresh = await refreshCatalog();
    if (!mounted.current) return;
    if (!fresh) {
      const prefix = lookup.kind === "created" ? `“${lookup.name}” was created. ` : "";
      setError(`${prefix}Couldn't refresh your fields. Retry the field lookup.`);
      return;
    }
    const catalog = buildFieldCatalog({ custom_fields: fresh }, viewer.id);
    const option = lookup.kind === "created" ? catalog.byValue.get(`custom:${lookup.id}`)
      : catalog.options.find((o) => o.value.startsWith("custom:") && normalizeFieldName(o.label) === normalizeFieldName(lookup.name));
    const createdRow = lookup.kind === "created" ? fresh.find((f) => f.id === lookup.id) : null;
    if (!option || option.disabled || (lookup.kind === "created" && createdRow?.name !== lookup.name)) {
      setError(lookup.kind === "created"
        ? `“${lookup.name}” was created, but this field is unavailable for Lead mapping. Ask your agency Admin to review it, then refresh fields.`
        : lookup.kind === "standard" ? `“${lookup.name}” isn’t available for Lead mapping. Ask your agency Admin to review it, then refresh fields.`
        : CUSTOM_FIELD_MESSAGES.mappingUnavailable);
      return;
    }
    if (lookup.kind === "standard" && option.scopeLabel !== "Agency-wide") {
      setError(`“${option.label}” is a personal field. To use it with this source, cancel and select it in the field list. Your Admin can review sharing in Contact Management.`);
      return;
    }
    const rep = fresh.find((f) => `custom:${f.id}` === option.value);
    const requestedType = isStandard ? "Text" : type;
    const requestedOptions = options.split(",").map((o) => o.trim()).filter(Boolean);
    const differentOptions = requestedType === "Dropdown" && JSON.stringify(requestedOptions) !== JSON.stringify(rep?.dropdown_options ?? []);
    if (option.conflictingTypes || option.type !== requestedType || differentOptions) {
      const detail = option.conflictingTypes ? "has conflicting types or dropdown choices"
        : differentOptions && option.type === "Dropdown" ? "has different dropdown choices" : `has type ${option.type ?? "unknown"}`;
      setError(`“${option.label}” ${detail}. To use the existing definition, cancel and select it in the field list.`);
      return;
    }
    const action = lookup.kind === "created" ? "created" : "selected";
    const message = `“${option.label}” (${option.type}, ${option.scopeLabel}) ${action}.`;
    mapped.current(lookup.kind === "created" ? `custom:${lookup.id}` : option.value, message, fresh);
  };

  const submit = async () => {
    if (catalogUnavailable && !pending) return;
    if (viewer.isImpersonating) { setError(CUSTOM_FIELD_MESSAGES.viewAs); return; }
    if (!viewer.organizationId || !viewer.id) { setError(CUSTOM_FIELD_MESSAGES.orgUnverified); return; }
    const trimmed = name.trim();
    if (/\(\s*custom\s*\)/i.test(trimmed)) { setError('Leave "(Custom)" out of the name.'); return; }
    const dropdownOptions = type === "Dropdown" ? options.split(",").map((o) => o.trim()).filter(Boolean) : [];
    const parsed = customFieldSchema.safeParse({ name: trimmed, type: isStandard ? "Text" : type, appliesTo: ["Leads"], required: false,
      active: true, defaultValue: "", dropdownOptions, orgWide: agencyWide && viewer.canManageAgency });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "That field is not valid."); return; }
    const verdict = classifyRequestedFieldName(parsed.data.name,
      fields.map((f) => ({ id: f.id, name: f.name, createdBy: f.created_by, createdAt: f.created_at })), { standardNames: STANDARD_LEAD_FIELD_NAMES });
    if (verdict.kind === "builtin") {
      const key = BUILT_IN_KEY.get(verdict.builtInName);
      if (key) onMapped(key, `"${verdict.builtInName}" is a built-in field, so the column was mapped to it.`);
      else setError(`"${verdict.builtInName}" is a built-in field that Google Sheets doesn't import. Choose another name.`);
      return;
    }
    if (isReservedImportCustomFieldName(parsed.data.name)) {
      setError("This name is reserved by AgentFlow. Choose another field name.");
      return;
    }
    setBusy(true); setError(null);
    try {
      if (pending || verdict.kind === "existing") {
        await resolveField(pending ?? { kind: "existing", name: trimmed });
        return;
      }
      if (verdict.kind === "standard") {
        if (!viewer.canManageAgency) {
          setError(`${verdict.name} is a standard field your agency shares. Ask an Admin to add it (Settings → Contact Management), then refresh fields.`);
          setPending({ kind: "standard", name: verdict.name });
          return;
        }
        await provisionStandardLeadFields(false);
        await resolveField({ kind: "standard", name: verdict.name });
        return;
      }
      const created = await customFieldsSupabaseApi.create({ name: parsed.data.name, type: parsed.data.type, appliesTo: ["Leads"], required: false,
        active: true, defaultValue: "", dropdownOptions }, viewer.organizationId, { orgWide: Boolean(parsed.data.orgWide) });
      await resolveField({ kind: "created", id: created.id, name: created.name });
    } catch (e) {
      if (!mounted.current) return;
      if (isOrganizationWideCustomFieldConflict(e)) {
        await resolveField({ kind: "existing", name: trimmed });
      } else {
        setError(e instanceof Error ? e.message : "The field was not created. Try again.");
      }
    } finally { if (mounted.current) setBusy(false); }
  };

  return (
    <div className="space-y-3 rounded-lg border p-3" role="group" aria-label="Create custom field">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="gs-new-field" className="text-xs">Field name</Label>
          <Input id="gs-new-field" aria-describedby={error ? "gs-new-field-error" : undefined} value={name} disabled={busy || !!pending} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Type</Label>
          <Select value={isStandard ? "Text" : type} onValueChange={(v) => setType(v as CustomFieldType)} disabled={isStandard || busy || !!pending}>
            <SelectTrigger aria-label="Field type"><SelectValue /></SelectTrigger>
            <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      {!isStandard && type === "Dropdown" && (
        <div className="space-y-1">
          <Label htmlFor="gs-new-options" className="text-xs">Options (comma separated)</Label>
          <Input id="gs-new-options" disabled={busy || !!pending} value={options} onChange={(e) => setOptions(e.target.value)} />
        </div>
      )}
      {isStandard ? (
        <p className="text-xs text-muted-foreground">Standard fields are shared with your agency. ZIP codes use text to keep leading zeros.</p>
      ) : viewer.canManageAgency ? (
        <div className="flex items-center gap-2">
          <Switch id="gs-new-agency" disabled={busy || !!pending} checked={agencyWide} onCheckedChange={setAgencyWide} />
          <Label htmlFor="gs-new-agency" className="text-sm">Agency-wide (everyone in your agency can use it)</Label>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">You and your agency Admins can see personal fields.</p>
      )}
      <p className="text-xs text-muted-foreground">Existing names reuse the visible field. An Admin can share their own personal field. A Super Admin can share another owner’s field in this agency.</p>
      {error && <p id="gs-new-field-error" className="text-xs text-destructive" role="alert">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="button" size="sm" onClick={submit} disabled={busy || !name.trim() || (catalogUnavailable && !pending)}>{pending ? "Refresh fields" : isStandard ? "Add standard field" : "Create field"}</Button>
      </div>
    </div>
  );
};

export default CreateCustomFieldForm;
