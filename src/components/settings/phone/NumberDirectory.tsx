import { Fragment, useId, useState, type ReactNode } from "react";
import { ChevronDown, ListFilter, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPhoneNumber } from "@/utils/phoneUtils";
import { isTollFreeNumber } from "@/lib/phone-number-purchase";
import type { PhoneNumberRow } from "./NumberManagementSection";
import { NumberSmsBadge } from "./NumberSetupStatus";
import type { NumberSetupRow } from "./useNumberSetupStatus";

export interface DirectoryAgent { id: string; first_name: string; last_name: string }
interface Props {
  numbers: PhoneNumberRow[];
  agents: DirectoryAgent[];
  setupRows?: Map<string, NumberSetupRow>;
  registeredLegacyIds: ReadonlySet<string>;
  setupChecking: boolean;
  setupFailed: boolean;
  refreshStatus: () => void;
  buyNumber?: () => void;
  details: (number: PhoneNumberRow, assignee: string) => ReactNode;
}

function assignedAgent(number: PhoneNumberRow, agents: DirectoryAgent[]) {
  const agent = agents.find(person => person.id === number.assigned_to);
  if (agent) return [agent.first_name, agent.last_name].filter(Boolean).join(" ") || "Assigned agent";
  return number.assigned_to ? "Assigned agent" : "Unassigned";
}

function needsAttention(number: PhoneNumberRow, setup?: NumberSetupRow) {
  if (number.status === "spam") return true;
  if (number.status !== "active") return false;
  if (!setup) return isTollFreeNumber(number.phone_number);
  return setup.can_retry || setup.sms_state === "review" || setup.sms_state === "toll_free" || setup.trust_state === "review";
}

function VoiceStatus({ number }: { number: PhoneNumberRow }) {
  const status = number.status;
  if (status === "active") return <Badge variant="success">Voice active</Badge>;
  if (status === "spam") return <Badge variant="warning">Spam flagged</Badge>;
  if (status === "released") return <Badge variant="neutral">Released</Badge>;
  return <Badge variant="neutral">{status ? `Voice: ${status}` : "Voice unknown"}</Badge>;
}

function TextStatus({ number, setup, checking, legacyRegistered }: { number: PhoneNumberRow; setup?: NumberSetupRow; checking: boolean; legacyRegistered: boolean }) {
  if (setup) return <NumberSmsBadge row={setup} />;
  if (number.status === "released") return <Badge variant="neutral">SMS inactive</Badge>;
  if (isTollFreeNumber(number.phone_number)) return <Badge variant="neutral">Toll-free verification required</Badge>;
  if (legacyRegistered) return <Badge variant="info">SMS registered</Badge>;
  return <Badge variant="neutral">{checking ? "Checking texting…" : "Texting unknown"}</Badge>;
}

export function NumberDirectory({ numbers, agents, setupRows, registeredLegacyIds, setupChecking, setupFailed, refreshStatus, buyNumber, details }: Props) {
  const [query, setQuery] = useState("");
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const regionPrefix = useId();
  const term = query.trim().toLowerCase();
  const phoneDigits = /^[+\d()\s.-]+$/.test(term) ? term.replace(/\D/g, "") : "";
  const visible = numbers.filter(number => {
    if (attentionOnly && !needsAttention(number, setupRows?.get(number.id))) return false;
    const label = [number.friendly_name, number.phone_number, formatPhoneNumber(number.phone_number), assignedAgent(number, agents)].join(" ").toLowerCase();
    return label.includes(term) || (!!phoneDigits && number.phone_number.replace(/\D/g, "").includes(phoneDigits));
  });
  const cell = "min-w-0 align-middle md:px-3 md:py-3";
  return (
    <section aria-label="Number directory" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">Number directory</h2>
        {buyNumber && <Button type="button" onClick={buyNumber} className="min-h-11 md:min-h-10"><Plus aria-hidden="true" />Buy number</Button>}
      </div>
      {setupFailed && (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 rounded-md border border-border p-3 text-sm">
          Number setup status is unavailable.
          <Button type="button" size="sm" variant="link" onClick={refreshStatus}>Refresh status</Button>
        </div>
      )}
      {numbers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-[1_1_12rem]">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" aria-label="Search numbers" placeholder="Search by city, number or agent" value={query}
              onChange={event => setQuery(event.target.value)} className="h-11 w-full pl-9 text-base md:h-10 md:text-sm" />
          </div>
          <Button type="button" variant={attentionOnly ? "secondary" : "outline"} aria-pressed={attentionOnly}
            onClick={() => setAttentionOnly(value => !value)} className="min-h-11 md:min-h-10">
            <ListFilter aria-hidden="true" />Needs attention
          </Button>
        </div>
      )}
      {visible.length > 0 ? (
        <table role="table" aria-label="Phone numbers" className="block w-full text-left text-sm md:table">
          <thead role="rowgroup" className="sr-only bg-muted/40 text-xs text-muted-foreground md:not-sr-only md:table-header-group">
            <tr role="row">{["Number", "Ownership / assignee", "Voice", "Texting", "Details"].map(heading => (
              <th key={heading} scope="col" role="columnheader" className="px-3 py-2 font-medium">{heading === "Details" ? <span className="sr-only">Details</span> : heading}</th>
            ))}</tr>
          </thead>
          <tbody role="rowgroup" className="block divide-y divide-border md:table-row-group">
            {visible.map(number => {
              const phone = formatPhoneNumber(number.phone_number);
              const name = number.friendly_name?.trim() || phone;
              const assignee = assignedAgent(number, agents);
              const expanded = expandedId === number.id;
              const setup = setupRows?.get(number.id);
              const detailsId = `${regionPrefix}-${number.id}`;
              return (
                <Fragment key={number.id}>
                  {/* Native button activations bubble here too. A stretched button can cover the viewport in WebKit. */}
                  <tr role="row" aria-expanded={expanded}
                    onClick={() => setExpandedId(current => current === number.id ? null : number.id)}
                    className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 p-3 transition-colors hover:bg-muted/40 focus-within:bg-muted/40 aria-expanded:bg-muted/30 md:table-row">
                    <td role="cell" className={`${cell} col-span-2 col-start-1 row-start-1`}>
                      <span className="block break-words font-medium text-foreground">{name}</span>
                      {number.friendly_name?.trim() && <span className="block text-xs tabular-nums text-muted-foreground">{phone}</span>}
                      {number.is_default && <span className="block text-xs text-muted-foreground">Default caller ID</span>}
                      {number.inbounds_only && <span className="block text-xs text-muted-foreground">Inbounds room only</span>}
                    </td>
                    <td role="cell" className={`${cell} col-span-2 col-start-1 row-start-2 text-xs text-muted-foreground`}>
                      <span className="text-foreground md:block">{number.assignment_type === "personal" ? "Personal" : "Agency"}</span>
                      <span className="md:hidden"> · </span>{assignee}
                    </td>
                    <td role="cell" className={`${cell} col-start-1 row-start-3`}><VoiceStatus number={number} /></td>
                    <td role="cell" className={`${cell} col-span-2 col-start-2 row-start-3`}>
                      <TextStatus number={number} setup={setup} checking={setupChecking} legacyRegistered={registeredLegacyIds.has(number.id)} />
                      {setup && setup.trust_state === "review" && <span className="block text-xs text-muted-foreground">Agency link needs attention</span>}
                    </td>
                    <td role="cell" className="col-start-3 row-span-2 row-start-1 px-1 md:w-12 md:px-2">
                      <button type="button" aria-label={`Details for ${name}`} aria-expanded={expanded} aria-controls={expanded ? detailsId : undefined}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <ChevronDown size={17} aria-hidden="true" className={expanded ? "rotate-180" : ""} />
                      </button>
                    </td>
                  </tr>
                  {expanded && (
                    <tr role="row" className="block md:table-row"><td role="cell" colSpan={5} className="block p-0 md:table-cell">
                      <section id={detailsId} role="region" aria-label={`Number details for ${name}`} className="border-l-2 border-primary/60 bg-muted/20 p-4 md:p-5">
                        {details(number, assignee)}
                      </section>
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div role="status" className="rounded-lg border border-dashed border-border px-4 py-10 text-center">
          <p className="font-medium">{numbers.length ? "No matching numbers" : "No phone numbers yet"}</p>
          {numbers.length > 0 && <Button type="button" variant="link" onClick={() => { setQuery(""); setAttentionOnly(false); }}>Clear filters</Button>}
        </div>
      )}
    </section>
  );
}
