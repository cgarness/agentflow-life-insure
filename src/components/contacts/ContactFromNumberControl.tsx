import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatPhoneNumber, normalizePhoneNumber } from "@/utils/phoneUtils";
import { readinessLabels } from "@/lib/number-affinity";
import { contactAssignment, LOCAL_PRESENCE_OPTION } from "@/lib/contact-from-number";
import type { useContactFromNumber } from "@/hooks/useContactFromNumber";

type Model = ReturnType<typeof useContactFromNumber>;
export type FromNumberLabel = { agencyNumberId?: string; number: string; label: string };
type Props = { model: Model; legacyNumber: string; onLegacyChange: (number: string) => void;
  legacyOptions: FromNumberLabel[] };

function NumberConfirmation({ model, onClosed }: { model: Model; onClosed: () => void }) {
  const [assign, setAssign] = useState(false);
  const pending = model.pending!;
  const assignment = contactAssignment(model.preview);
  const canAssign = pending.sender.readiness === "ready" && pending.sender.voice_readiness === "ready";
  return <Dialog open onOpenChange={open => { if (!open) model.cancel(); }}>
    <DialogContent className="w-[calc(100vw-2rem)] max-w-sm grid-cols-1"
      onCloseAutoFocus={event => { event.preventDefault(); onClosed(); }}>
      <DialogHeader>
        <DialogTitle>{assignment.number || assignment.split ? "Use a different number?" : "Use this number?"}</DialogTitle>
        <DialogDescription>
          {assignment.split ? "This contact has different assigned numbers for calls and texts." :
            assignment.number ? `This contact is assigned to ${formatPhoneNumber(assignment.number)}.` :
              "This contact does not have a shared assigned number."}
          {` Use ${formatPhoneNumber(pending.sender.number ?? "")} ${model.canAssign ? "instead" : "for this visit"}?`}
        </DialogDescription>
      </DialogHeader>
      {model.canAssign && <div className="space-y-1.5">
        <label className="flex cursor-pointer items-start gap-2 text-sm">
          <Checkbox aria-label="Make this the assigned number" checked={assign}
            onCheckedChange={value => setAssign(value === true)} disabled={model.busy || !canAssign} />
          <span>Make this the assigned number</span>
        </label>
        {!canAssign && <p className="text-xs text-muted-foreground">This number must be ready for calls and texts to become assigned.</p>}
      </div>}
      {model.error && <p role="alert" className="text-sm text-destructive">{model.error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" disabled={model.busy} onClick={model.cancel}>Cancel</Button>
        <Button disabled={model.busy} onClick={() => void model.confirm(assign)}>{model.busy ? "Saving…" : "Use number"}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}

export function ContactFromNumberControl({ model, legacyNumber, legacyOptions, onLegacyChange }: Props) {
  const trigger = useRef<HTMLSelectElement>(null);
  const selectedId = model.sender?.id ?? "";
  const choices = model.enabled ? model.options : [];
  const missing = !model.automatic && !!selectedId && !choices.some(row => row.id === selectedId);
  const inventoryById = useMemo(() => new Map(legacyOptions.map(row => [row.agencyNumberId, row])), [legacyOptions]);
  function stickyLabel(id: string, number: string) {
    const row = inventoryById.get(id);
    return row && normalizePhoneNumber(row.number) === normalizePhoneNumber(number)
      ? row.label : formatPhoneNumber(number);
  }
  return <div className="min-w-0">
    <label className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-accent/30 px-2 py-1">
      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">From:</span>
      <select ref={trigger} aria-label="From number" disabled={model.disabled || model.campaignFallback}
        value={model.campaignFallback ? "" : model.enabled ? (model.automatic ? LOCAL_PRESENCE_OPTION : model.voiceOnlyAutomatic ? "" : selectedId) : legacyNumber}
        onChange={event => model.enabled ? model.select(event.target.value) : onLegacyChange(event.target.value)}
        className="min-w-0 max-w-64 cursor-pointer border-none bg-transparent text-xs font-semibold text-foreground outline-none focus:ring-0">
        {model.campaignFallback ? <option value="">{model.fallbackLabel}</option> : model.enabled ? <>
          {model.unassigned && <option value={LOCAL_PRESENCE_OPTION}>{model.automaticLabel}</option>}
          {model.hasSplitAssignment && <option value="">Saved numbers</option>}
          {model.voiceOnlyDefault && <option value="">Campaign calling number</option>}
          {!model.hasSplitAssignment && !model.voiceOnlyDefault && !model.unassigned && !selectedId && <option value="">{model.sender?.number ? `${formatPhoneNumber(model.sender.number)} · Unavailable` : "Choose a number"}</option>}
          {missing && <option value={selectedId}>{stickyLabel(selectedId, model.sender?.number ?? "")}</option>}
          {choices.filter(row => row.id).map(row => <option key={row.id!} value={row.id!}>{stickyLabel(row.id!, row.number ?? "")}</option>)}
        </> : legacyOptions.length ? legacyOptions.map(row => <option key={row.number} value={row.number}>{row.label}</option>) :
          <option value="">{model.disabled ? "Checking numbers…" : "No numbers available"}</option>}
      </select>
    </label>
    {model.enabled && !model.campaignFallback && !model.pending && (model.ordinaryCall || model.ordinaryText) &&
      <p className="mt-1 text-xs text-muted-foreground">
        {model.ordinaryCall ? "Calls use the existing caller selection." : "Texts use the agency’s SMS settings."}
      </p>}
    {model.nextText && <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      <span>Next text: {formatPhoneNumber(model.nextText.number ?? "")}</span>
      <Button size="sm" variant="link" className="h-auto p-0 text-xs" onClick={model.clearReplyOnce}>Cancel</Button>
    </div>}
    {(model.enabled || model.campaignFallback) && !model.pending && <>
      {model.error ? <div role="alert" className="mt-1 flex items-center gap-1 text-xs text-destructive">
        <span>{model.error}</span><Button size="sm" variant="link" className="h-auto p-0 text-xs" onClick={model.retry}>Retry</Button>
      </div> : (model.automatic ? !model.disabled : model.sender || model.hasSplitAssignment || model.voiceOnlyAutomatic || model.ordinaryCall || model.ordinaryText) && <div className="mt-1 text-xs text-muted-foreground">
        {model.readiness.call !== "ready" && model.readiness.call !== "checking" && <p>Calls: {readinessLabels[model.readiness.call] ?? "Number unavailable"}</p>}
        {model.smsAccess && model.readiness.sms !== "ready" && <p>{readinessLabels[model.readiness.sms] ?? "Texting unavailable"}</p>}
      </div>}
    </>}
    {model.pending && <NumberConfirmation key={`${model.pending.visit}:${model.pending.sender.id}:${model.canAssign}`}
      model={model} onClosed={() => trigger.current?.focus()} />}
  </div>;
}
