import { buildImportFieldOptions, isReservedImportCustomFieldName, normalizeFieldName } from "@/lib/import-field-matching";
import { STANDARD_LEAD_FIELDS, standardFieldForName, type StandardLeadFieldKey } from "@/lib/standard-lead-fields";
import { STANDARD_FIELDS, type CatalogField, type CustomFieldType, type SheetsContext, type MappingColumn } from "./schema";

/**
 * Mapping v2 field catalog: every field the owner may map, grouped and searchable. Nothing is dropped silently — a
 * field that cannot be mapped is listed as unavailable with its reason. Visibility is the server's (the catalog is
 * google_sheets_context: agency-wide, own personal, all for an Admin); this module only organises it.
 */
export type CatalogGroup = "required" | "contact" | "details" | "address" | "agency" | "mine" | "others" | "unavailable";
export const GROUP_LABELS: Record<CatalogGroup, string> = {
  required: "Required", contact: "Contact", details: "Details", address: "Address", agency: "Agency fields",
  mine: "My fields", others: "Other users' personal fields", unavailable: "Unavailable",
};
export interface CatalogOption {
  value: string;               // mapping target: standard key or custom:<uuid>
  label: string;
  group: CatalogGroup;
  type?: CustomFieldType | null;
  scopeLabel?: "Agency-wide" | "My personal field" | "Another user's personal field";
  conflictingTypes?: boolean;
  disabled?: boolean;
  reason?: string;
  keywords: string[];
  /** Address group: the standard field this option stands for. */
  standardKey?: StandardLeadFieldKey;
}
/** An Address-group standard field the agency does not have as a visible field yet. */
export interface MissingStandardField { key: StandardLeadFieldKey; name: string }
export interface FieldCatalog { options: CatalogOption[]; missingStandard: MissingStandardField[]; byValue: Map<string, CatalogOption> }

const STANDARD_GROUP: Record<string, CatalogGroup> = {
  first_name: "required", last_name: "required", full_name: "required", phone: "required",
  email: "contact", state: "contact", best_time_to_call: "contact",
  age: "details", date_of_birth: "details", lead_source: "details", notes: "details",
};

const toMappable = (f: CatalogField) => ({ id: f.id, name: f.name, createdBy: f.created_by, createdAt: f.created_at });

export function buildFieldCatalog(context: Pick<SheetsContext, "custom_fields">, viewerId: string | null): FieldCatalog {
  const fields = context.custom_fields ?? [];
  const options: CatalogOption[] = STANDARD_FIELDS.map((f) => ({
    value: f.key, label: f.label, group: STANDARD_GROUP[f.key], keywords: [f.label.toLowerCase(), f.key.replace(/_/g, " ")],
  }));
  const logical = buildImportFieldOptions(fields.map(toMappable)).filter((o) => o.kind === "custom" && o.customFieldId);
  const byValue = new Map(options.map((o) => [o.value, o]));
  const rowsById = new Map(fields.map((f) => [f.id, f]));
  const covered = new Set<StandardLeadFieldKey>();
  for (const o of logical) {
    const rep = rowsById.get(o.customFieldId!)!;
    const memberIds = o.memberIds ?? [rep.id];
    const definitions = memberIds.map((id) => rowsById.get(id)!);
    const signatures = new Set(definitions.map((f) => JSON.stringify([f.type ?? null, f.type === "Dropdown" ? f.dropdown_options ?? [] : []])));
    const conflictingTypes = signatures.size > 1;
    const std = standardFieldForName(o.canonicalName);
    const reserved = isReservedImportCustomFieldName(o.canonicalName);
    const agency = rep.scope ? rep.scope === "agency" : rep.created_by === null;
    const own = rep.own ?? (viewerId !== null && rep.created_by === viewerId);
    const group = agency ? "agency" : own ? "mine" : "others";
    const option: CatalogOption = {
      value: `custom:${rep.id}`, label: o.canonicalName, keywords: [o.canonicalName.toLowerCase()], group,
      scopeLabel: agency ? "Agency-wide" : own ? "My personal field" : "Another user's personal field",
      type: conflictingTypes ? null : rep.type ?? null, conflictingTypes,
    };
    if (o.ambiguous || reserved) {
      option.group = "unavailable";
      option.disabled = true;
      option.reason = reserved ? "Reserved by AgentFlow" : "Same name as a built-in field";
    } else if (std && !covered.has(std.key)) {
      covered.add(std.key);
      option.group = "address";
      option.standardKey = std.key;
      if (!agency) option.reason = own ? "Your personal field. An authorized Admin can review sharing in Contact Management."
        : "Another user's personal field";
    }
    options.push(option);
    // Older sources may target any visible member. Keep the physical ID in the draft.
    for (const id of memberIds) byValue.set(`custom:${id}`, option);
  }
  const missingStandard = STANDARD_LEAD_FIELDS.filter((f) => !covered.has(f.key)).map((f) => ({ key: f.key, name: f.name }));
  return { options, missingStandard, byValue };
}

/** A saved member stays valid while visible. Multiple columns cannot write the same logical custom field. */
export function mappedFieldIssue(columns: readonly MappingColumn[], catalog: FieldCatalog): string | null {
  const usedBy = new Map<string, string>();
  for (const { header, target } of columns) {
    if (!target.startsWith("custom:")) continue;
    const option = catalog.byValue.get(target);
    if (!option || option.disabled) return `The field mapped to “${header}” is unavailable. Review this column.`;
    const previous = usedBy.get(option.value);
    if (previous !== undefined) return `“${previous}” and “${header}” both use “${option.label}”. Choose which column should use this field.`;
    usedBy.set(option.value, header);
  }
  return null;
}

/** Case-insensitive search over labels and keywords (spaces and punctuation ignored). */
export function searchCatalog(options: readonly CatalogOption[], query: string): CatalogOption[] {
  const q = query.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!q) return [...options];
  return options.filter((o) => [o.label, ...o.keywords].some((k) => k.toLowerCase().replace(/[^a-z0-9]/g, "").includes(q)));
}

/** Required custom fields the mapping leaves out (a non-blocking warning; Sheets never blocks a source for them). */
export function unmappedRequiredFields(context: Pick<SheetsContext, "custom_fields">, targets: readonly string[]): string[] {
  const mapped = new Set(targets.filter((t) => t.startsWith("custom:")).map((t) => t.slice(7)));
  const mappedNames = new Set((context.custom_fields ?? []).filter((f) => mapped.has(f.id)).map((f) => normalizeFieldName(f.name)));
  return [...new Set((context.custom_fields ?? []).filter((f) => f.required && !mappedNames.has(normalizeFieldName(f.name))).map((f) => f.name))];
}
