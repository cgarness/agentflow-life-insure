import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InboundsNumberSettings } from "@/components/inbounds/InboundsNumberSettings";
import { formatPhoneNumber } from "@/utils/phoneUtils";
import { NumberSetupStatus } from "./NumberSetupStatus";
import type { DirectoryAgent } from "./NumberDirectory";
import type { PhoneNumberRow } from "./NumberManagementSection";
import type { useNumberSetupStatus } from "./useNumberSetupStatus";

export type DirectoryTool = "number-groups" | "number-reputation" | "a2p-registration" | "inbound-routing";
const nameSchema = z.string().trim();
type Props = {
  number: PhoneNumberRow;
  organizationId: string | null;
  agents: DirectoryAgent[];
  assignee: string;
  groupNames: string[];
  manage: boolean;
  canOpenRegistration: boolean;
  legacyRegistered: boolean;
  busyDefault: boolean;
  busyName: boolean;
  setup: ReturnType<typeof useNumberSetupStatus>;
  onRefresh: () => Promise<void>;
  onSaveName: (value: string) => Promise<boolean>;
  onAssign: (id: string | null) => void;
  onSetDefault: () => void;
  onDirect: (value: boolean) => void;
  onRole: () => void;
  onRouting: () => void;
  onRelease: () => void;
  onRemove: () => void;
  onOpenTool?: (tool: DirectoryTool) => void;
};

export function NumberDirectoryDetails({ number, organizationId, agents, assignee, groupNames, manage, canOpenRegistration, busyDefault, busyName,
  setup, legacyRegistered, onRefresh, onSaveName, onAssign, onSetDefault, onDirect, onRole, onRouting, onRelease, onRemove, onOpenTool }: Props) {
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const isActive = number.status === "active";
  const isPersonal = number.assignment_type === "personal";
  const setupRow = setup.rows?.get(number.id);
  return (
    <div className="space-y-4">
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Number name</p>
            {nameDraft === null ? (
              <div className="flex flex-wrap items-center gap-x-3">
                <span className="break-words text-sm font-medium">{number.friendly_name || "Unnamed number"}</span>
                {manage && <Button type="button" variant="link" size="sm" className="min-h-11 px-0" onClick={() => setNameDraft(number.friendly_name || "")}>Rename</Button>}
              </div>
            ) : (
              <form className="flex flex-wrap gap-2" onSubmit={async event => {
                event.preventDefault();
                if (await onSaveName(nameSchema.parse(nameDraft))) setNameDraft(null);
              }}>
                <Input aria-label="Number name" autoFocus value={nameDraft} className="min-w-0 flex-[1_1_9rem] text-base md:text-sm"
                  onChange={event => setNameDraft(event.target.value)} disabled={busyName} />
                <Button size="sm" type="submit" disabled={busyName}>{busyName ? "Saving…" : "Save name"}</Button>
                <Button size="sm" type="button" variant="ghost" disabled={busyName} onClick={() => setNameDraft(null)}>Cancel</Button>
              </form>
            )}
          </div>
          {isActive && (
            <>
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Ownership</p>
                <div className="flex flex-wrap items-center gap-x-3 text-sm">
                  <span>{isPersonal ? "Personal · Owner-only" : number.inbounds_only ? "Agency · Inbounds room" : "Agency · Shared pool"}</span>
                  {manage && <Button type="button" variant="link" size="sm" className="min-h-11 px-0" onClick={onRole}>Change outbound role</Button>}
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Assigned agent</p>
                {manage ? (
                  <Select value={number.assigned_to || "unassigned"} onValueChange={id => onAssign(id === "unassigned" ? null : id)}>
                    <SelectTrigger aria-label="Assigned agent" className="h-11 max-w-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned" disabled={isPersonal}>Unassigned</SelectItem>
                      {number.assigned_to && !agents.some(a => a.id === number.assigned_to) &&
                        <SelectItem disabled value={number.assigned_to}>Assigned agent</SelectItem>}
                      {agents.map(agent => <SelectItem key={agent.id} value={agent.id}>{agent.first_name} {agent.last_name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                ) : <p className="text-sm">{assignee}</p>}
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Default caller ID</p>
                {manage && !number.is_default && !isPersonal && !number.inbounds_only
                  ? <Button type="button" variant="outline" size="sm" disabled={busyDefault} onClick={onSetDefault}>Set as default</Button>
                  : <p className="text-sm">{number.is_default ? "Default" : "No"}</p>}
              </div>
            </>
          )}
        </div>
        <div className="min-w-0 space-y-4">
          {isActive && (
            <>
              <div className="space-y-1">
                <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium">Direct line
                  <Switch aria-label="Direct line" checked={!!number.is_direct_line} disabled={!manage || (!number.is_direct_line && (!number.assigned_to || number.inbounds_only))}
                    onCheckedChange={onDirect} />
                </label>
                <p className="text-xs text-muted-foreground">{number.assigned_to
                  ? "Direct lines ring their assigned agent and are excluded from number groups."
                  : "Assign an agent to enable a direct line."}</p>
              </div>
              <InboundsNumberSettings org={organizationId} number={number} onRefresh={onRefresh} />
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Number groups</p>
                <p className="break-words text-sm">{groupNames.length ? groupNames.join(", ") : "No groups"}</p>
                {onOpenTool && <Button type="button" variant="link" size="sm" className="px-0" onClick={() => onOpenTool("number-groups")}>Manage number groups</Button>}
              </div>
            </>
          )}
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Registration details</p>
            {setupRow ? <NumberSetupStatus row={setupRow} phone={formatPhoneNumber(number.phone_number)}
              onRetry={() => setup.retry(number.id)} retrying={setup.retrying === number.id}
              retryError={setup.retryError === number.id} retryQueued={setup.retryQueued === number.id} />
              : <p className="text-sm">{number.trust_hub_status ? `Agency link: ${number.trust_hub_status.replace(/_/g, " ")}` : "Agency link unknown"}</p>}
            {!setupRow && legacyRegistered && <p className="text-xs text-muted-foreground">Carrier registration is confirmed. Sending also depends on agency policy and contact eligibility.</p>}
            {canOpenRegistration && onOpenTool && <Button type="button" variant="link" size="sm" className="px-0" onClick={() => onOpenTool("a2p-registration")}>Texting registration</Button>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {isActive && <Button type="button" variant="outline" onClick={onRouting}>Inbound routing</Button>}
        {isActive && onOpenTool && <Button type="button" variant="outline" onClick={() => onOpenTool("number-reputation")}>Number reputation</Button>}
        {manage && isActive && <Button type="button" variant="ghost" className="text-destructive" onClick={onRelease}>Release number</Button>}
        {manage && number.status === "released" && <Button type="button" variant="ghost" className="text-destructive" onClick={onRemove}>Remove number</Button>}
        {number.status === "released" && <p className="w-full text-xs text-muted-foreground">Released from AgentFlow. Twilio account release is managed separately.</p>}
      </div>
    </div>
  );
}
