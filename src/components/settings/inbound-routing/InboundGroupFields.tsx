import { Users, Smartphone } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { INBOUND_GROUP_MAX, RING_SECONDS_MIN, RING_SECONDS_MAX, RETENTION_DAYS_MIN, RETENTION_DAYS_MAX } from "@/lib/inboundSettingsValidation";

export interface AgentOption {
  id: string;
  name: string;
  hasIdentity: boolean;
  connected: boolean;
  mobileConfigured: boolean;
}

export interface V2Settings {
  routing_engine: "legacy" | "v2";
  inbound_group_agent_ids: string[];
  browser_ring_seconds: number;
  mobile_ring_seconds: number;
  voicemail_retention_days: number;
}

export function InboundGroupFields({ settings, eligibleAgents, toggleAgent, changeRing }: {
  settings: V2Settings; eligibleAgents: AgentOption[]; toggleAgent: (id: string, checked: boolean) => void;
  changeRing: (change: Partial<Pick<V2Settings, "browser_ring_seconds" | "mobile_ring_seconds" | "voicemail_retention_days">>) => void;
}) {
  return <>
              <div className="space-y-2">
                <Label className="flex items-center gap-2 text-sm font-medium"><Users className="w-4 h-4 text-muted-foreground" /> Group members (up to {INBOUND_GROUP_MAX})</Label>
                {eligibleAgents.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No Active agents with a phone identity yet.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {eligibleAgents.map((a) => {
                      const checked = settings.inbound_group_agent_ids.includes(a.id);
                      return (
                        <label key={a.id} className={`flex items-center gap-3 rounded-lg border min-h-11 px-3 py-2 text-sm ${checked ? "border-primary/60 bg-primary/5" : "border-border/50"}`}>
                          <Checkbox checked={checked} onCheckedChange={(c) => toggleAgent(a.id, c === true)} aria-label={`Include ${a.name} in the inbound group`} />
                          <span className="flex-1 truncate">{a.name}</span>
                          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                            <span className={`h-2 w-2 rounded-full ${a.connected ? "bg-emerald-500" : "bg-muted-foreground/40"}`} title={a.connected ? "Phone connected" : "Phone not connected"} />
                            {a.mobileConfigured ? <Smartphone className="h-3 w-3" aria-label="Mobile forwarding configured" /> : null}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">{settings.inbound_group_agent_ids.length} selected. Only Available, connected, non-busy members ring; when none qualifies the caller reaches the group voicemail.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="v2-browser-ring">Browser ring (seconds)</Label>
                  <Input id="v2-browser-ring" type="number" min={RING_SECONDS_MIN} max={RING_SECONDS_MAX} value={settings.browser_ring_seconds} onChange={(e) => changeRing({ browser_ring_seconds: Number(e.target.value) })} />
                  <p className="text-[11px] text-muted-foreground">Twilio may hold the ring up to ~5 s longer.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="v2-mobile-ring">Mobile ring (seconds)</Label>
                  <Input id="v2-mobile-ring" type="number" min={RING_SECONDS_MIN} max={RING_SECONDS_MAX} value={settings.mobile_ring_seconds} onChange={(e) => changeRing({ mobile_ring_seconds: Number(e.target.value) })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="v2-retention">Voicemail retention (days, after listening)</Label>
                  <Input id="v2-retention" type="number" min={RETENTION_DAYS_MIN} max={RETENTION_DAYS_MAX} value={settings.voicemail_retention_days} onChange={(e) => changeRing({ voicemail_retention_days: Number(e.target.value) })} />
                  <p className="text-[11px] text-muted-foreground">Unheard voicemails are kept up to 90 days regardless.</p>
                </div>
              </div>

  </>;
}
