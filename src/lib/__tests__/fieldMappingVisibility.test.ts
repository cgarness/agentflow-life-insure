import { describe, expect, it } from "vitest";
import { buildContactDetailFields } from "../contact-detail-fields";
import { autoMap, autoMapV2 } from "../google-sheets/autoMap";
import { buildFieldCatalog, mappedFieldIssue, unmappedRequiredFields } from "../google-sheets/fieldCatalog";
import { reconcileIgnored } from "../google-sheets/headerState";
import { previewRequest } from "../google-sheets/previewGate";
import { toPayload, toPayloadV2, type CatalogField } from "../google-sheets/schema";
import { buildImportFieldOptions, matchCsvHeaderToField, resolveMappingToCanonicalName } from "../import-field-matching";
import type { CustomField } from "../types";
import {
  buildLeadDetailed, previewValues, resolveColumns, resolveCustomFieldNames,
  resolveCustomFieldTypes, validateMapping,
} from "../../../supabase/functions/_shared/googleSheets/mapping";

const proposed = [
  "Ad", "Beneficiary", "Favorite Hobby", "Gender", "Have Life Insurance",
  "History of Heart Attack Stroke Cancer", "Interested In", "Platform", "Status",
];

function definition(index: number, name: string, changes: Partial<CustomField> = {}): CustomField {
  return {
    id: `00000000-0000-4000-b000-${String(index).padStart(12, "0")}`, name, type: "Text",
    createdBy: "agent-a", createdAt: "2025-01-01T00:00:00Z", appliesTo: ["Leads"],
    required: false, active: true, usageCount: 0, ...changes,
  };
}

const candidates = proposed.map((name, index) => definition(index, name));
const alias = definition(20, "Beneficiary", { createdBy: "agent-b", required: true });
const personal = definition(21, "Private question");
const clientOnly = definition(22, "Client-only question", { createdBy: null, appliesTo: ["Clients"] });
const beneficiaryName = definition(23, "Beneficiary Name", { createdBy: null });
const mixed = definition(24, "Legacy amount", { type: "Number", createdBy: null });
const mixedAlias = definition(25, "Legacy amount", { createdBy: "agent-b" });
const target = (field: CustomField) => `custom:${field.id}`;

// The two APIs hand their consumers already scoped rows. Supply each caller's own response shape.
function surfaces(viewer: string, shared: boolean) {
  const definitions = [
    ...candidates.map(f => shared ? { ...f, createdBy: null } : f),
    alias, personal, clientOnly, beneficiaryName, mixed, mixedAlias,
  ].filter(f => viewer === "admin" || f.createdBy === viewer || f.createdBy === null);
  const eligible = definitions.filter(f => f.active && f.appliesTo.includes("Leads"));
  const fields: CatalogField[] = eligible.map(f => ({
    id: f.id, name: f.name, created_by: f.createdBy ?? null, created_at: f.createdAt ?? null,
    type: f.type, required: f.required,
  }));
  return {
    definitions, fields, csv: buildImportFieldOptions(eligible),
    catalog: buildFieldCatalog({ custom_fields: fields }, viewer),
  };
}

describe("field visibility across Sheets, CSV and contact details", () => {
  it.each(["agent-a", "agent-b", "admin"])("rebuilds the visible Lead choices for %s after sharing", viewer => {
    for (const shared of [false, true]) {
      const { fields, definitions, csv, catalog } = surfaces(viewer, shared);
      const details = buildContactDetailFields({ type: "lead", order: [], definitions });
      for (const f of [...candidates, personal, clientOnly]) {
        const idVisible = f !== clientOnly && (viewer !== "agent-b" || (shared && f !== personal));
        // Agent B already has a separate required definition with exactly the same name.
        const nameVisible = idVisible || (viewer === "agent-b" && f.name === alias.name);
        expect(catalog.byValue.has(target(f)), f.name).toBe(idVisible);
        expect(resolveMappingToCanonicalName(target(f), csv)).toBe(idVisible ? f.name : null);
        expect(details.some(d => d.id === `custom:${f.name}`)).toBe(nameVisible);
        expect(catalog.options.filter(o => o.label === f.name)).toHaveLength(nameVisible ? 1 : 0);
      }
      const client = buildContactDetailFields({ type: "client", order: [], definitions });
      expect(client.some(d => d.key === clientOnly.name)).toBe(true);
      expect(catalog.byValue.has(target(alias))).toBe(viewer !== "agent-a");
      expect(resolveCustomFieldNames([alias.id], fields).unresolved).toEqual(viewer === "agent-a" ? [alias.id] : []);
      expect(unmappedRequiredFields({ custom_fields: fields }, [])).toEqual(viewer === "agent-a" ? [] : ["Beneficiary"]);
      if (shared) {
        const rep = candidates.find(f => f.name === "Beneficiary")!;
        expect(unmappedRequiredFields({ custom_fields: fields }, [target(rep)])).toEqual([]);
        expect(details.find(d => d.key === "Beneficiary")?.required).toBe(viewer !== "agent-a");
      }
    }
  });

  it("maps an exact Beneficiary Name header separately from Full Name in either import", () => {
    const { fields, csv, catalog } = surfaces("agent-b", true);
    const headers = ["Beneficiary Name", "Full Name", "First Name", "Last Name"];
    const expected = [target(beneficiaryName), "full_name", "first_name", "last_name"];
    expect(matchCsvHeaderToField(headers[0], csv)?.value).toBe(target(beneficiaryName));
    expect(autoMap(headers, fields).columns.map(c => c.target)).toEqual(expected);
    expect(autoMapV2(headers, catalog, fields).columns.map(c => c.target)).toEqual(expected);

    const unavailable = fields.filter(f => f.id !== beneficiaryName.id);
    const withoutBeneficiary = buildFieldCatalog({ custom_fields: unavailable }, "agent-b");
    const csvWithout = buildImportFieldOptions([]);
    expect(matchCsvHeaderToField("Beneficiary Name", csvWithout)).toBeNull();
    expect(matchCsvHeaderToField("Contact Name", csvWithout)?.value).toBe("Full Name");
    expect(autoMap(headers, unavailable).columns.map(c => c.header)).toEqual(headers.slice(1));
    expect(autoMapV2(headers, withoutBeneficiary, unavailable).columns.map(c => c.header)).toEqual(headers.slice(1));
  });

  it.each([1, 2] as const)("round-trips a saved v%i alias and builds the same exact-key values shown in preview", version => {
    const { catalog, fields, csv, definitions } = surfaces("agent-b", true);
    // An existing mapping points at this agent's personal UUID, even after a different row becomes shared.
    const mappedFields = candidates.map(f => f.name === alias.name ? alias : f);
    const allCustom = [...mappedFields, beneficiaryName, mixedAlias];
    const columns = [
      { header: "Full", target: "full_name" }, { header: "First", target: "first_name" },
      { header: "Last", target: "last_name" }, { header: "Phone", target: "phone" },
      ...allCustom.map(f => ({ header: f.name === "Platform" ? "My channel" : f.name, target: target(f) })),
    ];
    const ignored = ["Platform"];
    const headers = [...columns.map(c => c.header), ...ignored, "Row ID"];
    const saved = version === 1 ? { v: 1, columns } : { v: 2, columns, ignored };
    const expectedMapping = structuredClone(saved);
    const pick = { spreadsheetId: "test-sheet", sheetId: 1, spreadsheetName: "Synthetic", sheetTitle: "Leads" };
    const draft = { displayName: "Edited title", leadSourceDefault: "Fixture", includeExisting: false,
      idHeader: "Row ID", columns, ignored, acknowledged: true };
    expect(mappedFieldIssue(columns, catalog)).toBeNull();
    expect(catalog.byValue.get(target(alias))?.value).toBe(target(candidates.find(f => f.name === alias.name)!));
    const refreshed = reconcileIgnored(draft, headers);
    const payload = version === 1 ? toPayload(refreshed, pick) : toPayloadV2(refreshed, pick);
    if (version === 2) expect(previewRequest(refreshed, pick).mapping).toEqual(expectedMapping);
    expect(payload.mapping).toEqual(expectedMapping);
    expect(payload.id_header).toBe("Row ID");

    const validated = validateMapping(payload.mapping);
    if (validated.ok === false) throw new Error(validated.reason);
    const resolved = resolveColumns(headers, validated.mapping, payload.id_header);
    expect(resolved.problems).toEqual([]);
    expect(resolved.idIdx).toBe(headers.indexOf("Row ID"));
    const ids = allCustom.map(f => f.id);
    const { names, unresolved } = resolveCustomFieldNames(ids, fields);
    expect(unresolved).toEqual([]);
    const types = resolveCustomFieldTypes(ids, fields);
    expect(types.get(mixedAlias.id)?.type).toBeNull();
    expect(catalog.byValue.get(target(mixedAlias))).toMatchObject({ type: null, conflictingTypes: true });
    const values = [...mappedFields.map(f => `fixture-${f.name}`), "Pat Example", "00042"];
    const row = ["Different Name", "Alex", "Example", "2025550100", ...values, "untouched", "r1"];
    const { built, custom } = buildLeadDetailed(row, resolved, names, version === 2 ? { version, types, locale: null } : undefined);
    expect(built.valid).toBe(true);
    const lead = built.lead!;
    expect(lead).toMatchObject({ first_name: "Alex", last_name: "Example" });
    expect(lead).not.toHaveProperty("status");
    const fullOnly = [...row];
    fullOnly[1] = "";
    fullOnly[2] = "";
    expect(buildLeadDetailed(fullOnly, resolved, names).built.lead)
      .toMatchObject({ first_name: "Different", last_name: "Name" });
    const csvValues = Object.fromEntries(allCustom.map((f, i) => [resolveMappingToCanonicalName(target(f), csv)!, values[i]]));
    expect(lead.custom_fields).toEqual({ "Full Name": "Different Name", ...csvValues });
    const preview = previewValues(lead, resolved, custom, draft.leadSourceDefault);
    for (const [index, f] of allCustom.entries()) {
      expect(names.get(f.id)).toBe(f.name);
      expect(preview).toContainEqual({ target: target(f), value: values[index] });
    }

    const existing = { ...lead.custom_fields, beneficiary: false, additional_policies: [{ age: 0 }] };
    const before = structuredClone(existing);
    const details = buildContactDetailFields({ type: "lead", order: [], definitions, values: existing });
    expect(details.map(f => f.id)).toEqual(expect.arrayContaining(["custom:beneficiary", "custom:Beneficiary", "custom:Status"]));
    expect(details.find(f => f.id === "custom:Legacy amount")?.editor).toBe("text");
    expect(details.some(f => f.key === "additional_policies")).toBe(false);
    expect(existing).toEqual(before);
    expect(saved).toEqual(expectedMapping);
  });
});
