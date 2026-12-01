import React, { useMemo, useState } from "react";
import { normalizeFieldName } from "@/lib/import-field-matching";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { FieldCatalog } from "@/lib/google-sheets/fieldCatalog";
import { SKIP, STANDARD_FIELDS, type SheetsContext, type SourceDraft } from "@/lib/google-sheets/schema";

interface Props {
  headers: string[];
  draft: SourceDraft;
  onChange: (d: SourceDraft) => void;
  context: SheetsContext | null;
  catalog: FieldCatalog;
  errors: string[];
}

const NONE = "__none__";

/** Column → field mapping. Only supported standard fields and permitted active custom fields. */
const SheetMappingStep: React.FC<Props> = ({ headers, draft, onChange, context, catalog, errors }) => {
  const custom = catalog.options.filter((option) => option.value.startsWith("custom:") && !option.disabled);
  const sources = useMemo(() => Array.from(new Set(["Google Sheets", ...(context?.lead_sources ?? [])])), [context]);
  const [move, setMove] = useState<{ header: string; from: string; target: string } | null>(null);
  const targetOf = (h: string) => draft.columns.find((c) => normalizeFieldName(c.header) === normalizeFieldName(h))?.target ?? SKIP;
  const displayTarget = (target: string) => catalog.byValue.get(target)?.value ?? target;
  const displayLabel = (target: string) => {
    if (target === SKIP) return "Don't import";
    const option = catalog.byValue.get(target);
    if (option && !option.disabled) return option.label;
    return context ? "Field unavailable" : "Loading fields…";
  };
  const setTarget = (header: string, target: string, confirm = false) => {
    setMove(null);
    const value = displayTarget(target);
    if (displayTarget(targetOf(header)) === value) return;
    const occupant = draft.columns.find((c) => displayTarget(c.target) === value);
    if (occupant && !confirm) {
      setMove({ header, from: occupant.header, target: occupant.target });
      return;
    }
    if (confirm && (!occupant || occupant.header !== move?.from || occupant.target !== move.target ||
      !catalog.byValue.has(target) || catalog.byValue.get(target)?.disabled)) return;
    const rest = draft.columns.filter((c) => normalizeFieldName(c.header) !== normalizeFieldName(header) && c !== occupant);
    onChange({ ...draft, columns: target === SKIP ? rest : [...rest, { header, target }] });
  };
  const usable = headers.filter((h) => h.trim());

  const currentIdHeader = usable.find((h) => draft.idHeader && normalizeFieldName(h) === normalizeFieldName(draft.idHeader));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="gs-name" className="text-xs">Name</Label>
          <Input id="gs-name" value={draft.displayName} maxLength={120} onChange={(e) => onChange({ ...draft, displayName: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Lead Source (when not in the sheet)</Label>
          <Select value={draft.leadSourceDefault} onValueChange={(v) => onChange({ ...draft, leadSourceDefault: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{sources.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Lead ID column</Label>
        <Select value={currentIdHeader ?? draft.idHeader ?? NONE} onValueChange={(v) => onChange({
          ...draft, idHeader: v === NONE ? null : v, columns: draft.columns.filter((c) => v === NONE || normalizeFieldName(c.header) !== normalizeFieldName(v)) })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>None — use row order</SelectItem>
            {usable.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        {usable.filter((h) => !draft.idHeader || normalizeFieldName(h) !== normalizeFieldName(draft.idHeader)).map((h) => (
          <div key={h} className="grid grid-cols-2 items-center gap-2">
            <span className="text-sm truncate" title={h}>{h}</span>
            <Select value={displayTarget(targetOf(h))} onValueChange={(v) => setTarget(h, v)}>
              <SelectTrigger aria-label={`Field for ${h}`}>
                <SelectValue>{displayLabel(targetOf(h))}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SKIP}>Don't import</SelectItem>
                {STANDARD_FIELDS.map((f) => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}
                {custom.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label} <span className="text-muted-foreground">{f.scopeLabel === "Agency-wide" ? "Shared" : "Personal"}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {move?.header === h && (
              <div className="col-span-2 flex flex-wrap items-center gap-2 text-sm" role="alert">
                <span>Move {displayLabel(move.target)} from “{move.from}” to “{h}”?</span>
                <Button type="button" size="sm" variant="outline" onClick={() => setMove(null)}>Keep</Button>
                <Button type="button" size="sm" onClick={() => setTarget(h, move.target, true)}>Move</Button>
              </div>
            )}
          </div>
        ))}
      </div>
      {errors.length > 0 && <p className="text-xs text-destructive">{errors[0]}</p>}
    </div>
  );
};

export default SheetMappingStep;
