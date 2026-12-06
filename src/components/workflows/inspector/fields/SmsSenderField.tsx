import { useId } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { selectStyle } from "../../lib/fieldStyles";
import { SMS_SENDER_LABELS, smsNumberLabel, smsSenderValue } from "../../lib/smsSenderLabel";
import { useSmsSenderOptions } from "../../useAutomationOptions";
import Field from "../Field";
import OptionsAlert from "../OptionsAlert";
import { currentSms, describedBy, fieldIssues, patchConfig, type EditorProps } from "../stepConfig";

export default function SmsSenderField({scope, node, issues, onChange}: Pick<EditorProps, "scope" | "node" | "issues" | "onChange">) {
  const id = useId();
  const value = smsSenderValue(node);
  const selectedId = node.version >= 4 && node.config.sender_mode === "specific" ? value : "";
  const options = useSmsSenderOptions(scope, selectedId);
  const listed = options.items.some(number => number.id === selectedId);
  const errors = fieldIssues(issues, "From number");
  const hint = value === "local_presence"
    ? "Keeps an established number. For new leads, matches by area code, then state, then uses the agency default."
    : value === "automatic" ? "Uses the contact’s established number or the agency default."
    : "Uses the selected number for this step only.";
  function choose(choice: string) {
    const mode = choice === "automatic" || choice === "local_presence" ? choice : "specific";
    const updated = patchConfig({...currentSms(node), version: 4}, {
      sender_mode: mode, sender_number_id: mode === "specific" ? choice : undefined,
    });
    onChange(updated);
  }
  return <Field id={id} label="From number" hint={hint} errors={errors}>
    <select id={id} className={cn(selectStyle, "h-11 md:h-10")} value={value} aria-invalid={!!errors.length}
      aria-describedby={describedBy(id, hint, errors)} onChange={event => choose(event.target.value)}>
      {!value && <option value="" disabled>Choose a sender</option>}
      <option value="automatic">{SMS_SENDER_LABELS.automatic}</option>
      <option value="local_presence">{SMS_SENDER_LABELS.local_presence}</option>
      <optgroup label="Agency numbers">
        {selectedId && !listed && <option value={selectedId} disabled>
          {options.isSuccess && !options.isPlaceholderData ? "Selected number unavailable" : "Selected number"}
        </option>}
        {options.items.map(number => <option key={number.id} value={number.id}>{smsNumberLabel(number)}</option>)}
      </optgroup>
    </select>
    {options.isPending && <p className="text-xs text-muted-foreground" role="status">Loading agency numbers…</p>}
    {options.isSuccess && !options.hasNextPage && !options.items.length && <p className="text-xs text-muted-foreground">No text-ready agency numbers are available.</p>}
    {options.hasNextPage && <Button type="button" variant="link" className="h-11 px-0 md:h-9"
      disabled={options.isFetchingNextPage} onClick={() => { void options.fetchNextPage(); }}>Load more numbers</Button>}
    {options.isError && <OptionsAlert what="Agency numbers" onRetry={() => { void options.refetch(); }}/>}
  </Field>;
}
