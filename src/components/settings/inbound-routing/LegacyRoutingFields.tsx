import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FallbackChainSection } from "./FallbackChainSection";
import { FALLBACK_TIER_KEYS, type InboundRoutingSettingsParsed } from "./inboundRoutingSchema";

import { legacyModes } from "./agencyRouting";

type Settings = InboundRoutingSettingsParsed;

export function LegacyRoutingFields({ routing, update, inactive, hasLicenses }: {
  routing: Settings; update: (change: Partial<Settings>) => void; inactive: boolean; hasLicenses?: boolean;
}) {
  return (
    <fieldset disabled={inactive} className="min-w-0 space-y-4" data-testid="legacy-routing-controls">
      <legend className="mb-2 text-sm font-medium">Routing strategy</legend>
      <RadioGroup aria-label="Routing strategy" value={routing.routing_mode} disabled={inactive}
        onValueChange={value => update({ routing_mode: value as Settings["routing_mode"] })}
        className="flex flex-wrap gap-x-4" data-testid="routing-strategy-group">
        {Object.entries(legacyModes).map(([mode, label]) => (
          <Label key={mode} className="flex min-h-11 items-center gap-2">
            <RadioGroupItem value={mode} />{label}
          </Label>
        ))}
      </RadioGroup>
      <FallbackChainSection value={routing.inbound_fallback_chain}
        onChange={keys => update({ inbound_fallback_chain: keys.filter((k): k is typeof FALLBACK_TIER_KEYS[number] => FALLBACK_TIER_KEYS.some(t => t === k)) })}
        hasStateLicenses={hasLicenses} />
      <div className="space-y-2">
        <Label htmlFor="unanswered-action">Unanswered calls</Label>
        <Select disabled={inactive} value={routing.fallback_action} onValueChange={value => update({ fallback_action: value as Settings["fallback_action"] })}>
          <SelectTrigger id="unanswered-action" className="max-w-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="voicemail">Send to voicemail</SelectItem>
            <SelectItem value="forward">Forward to an external number</SelectItem>
            <SelectItem value="hangup">Play greeting and hang up</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {routing.fallback_action === "forward" ? (
        <div className="space-y-2">
          <Label htmlFor="forwarding-number">External forwarding number</Label>
          <Input id="forwarding-number" type="tel" value={routing.forwarding_number} className="max-w-sm"
            onChange={e => update({ forwarding_number: e.target.value })} />
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="legacy-greeting">{routing.fallback_action === "hangup" ? "Goodbye greeting" : "Voicemail greeting"}</Label>
          <Textarea id="legacy-greeting" value={routing.voicemail_greeting_text} onChange={e => update({ voicemail_greeting_text: e.target.value })} />
        </div>
      )}
    </fieldset>
  );
}
