import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useOrganization } from "@/hooks/useOrganization";
import { INBOUNDS_ENABLED } from "@/lib/inbounds/contracts";
import { useUnsavedChanges } from "@/contexts/UnsavedChangesContext";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { InboundV2Section } from "./inbound-routing/InboundV2Section";
import { BusinessHoursFields } from "./inbound-routing/BusinessHoursFields";
import { LegacyRoutingFields } from "./inbound-routing/LegacyRoutingFields";
import { defaultRouting, legacyModes, loadAgencyRouting, saveHandling, saveHours, type AgencyRouting, type HoursDay } from "./inbound-routing/agencyRouting";
import { businessHoursWeekSchema, firstZodIssueMessage, inboundRoutingSettingsSchema } from "./inbound-routing/inboundRoutingSchema";

type Snapshot = Awaited<ReturnType<typeof loadAgencyRouting>>;
const summaryClass = "cursor-pointer rounded-md px-4 py-3 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const sectionClass = "min-w-0 rounded-lg border bg-card text-card-foreground";
const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

function AgencyRoutingEditor({ organizationId }: { organizationId: string }) {
  const [saved, setSaved] = useState<Snapshot | null>(null);
  const [hours, setHours] = useState<HoursDay[]>([]);
  const [routing, setRouting] = useState<AgencyRouting>(defaultRouting);
  const [v2Active, setV2Active] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busyHours, setBusyHours] = useState(false);
  const [busyHandling, setBusyHandling] = useState(false);
  const mounted = useRef(false);
  const { registerDirty } = useUnsavedChanges();
  const hoursDirty = !!saved && changed(hours, saved.hours);
  const handlingDirty = !!saved && changed(routing, saved.routing);

  useEffect(() => {
    let current = true;
    mounted.current = true;
    loadAgencyRouting(organizationId).then(data => {
      if (!current) return;
      setSaved(data); setRouting(data.routing); setHours(data.hours); setV2Active(data.activeV2);
    }).catch(() => { if (current) setLoadFailed(true); });
    return () => { current = false; mounted.current = false; };
  }, [organizationId, attempt]);

  useEffect(() => {
    const key = "agency-routing:" + organizationId;
    registerDirty(key, hoursDirty || handlingDirty);
    return () => registerDirty(key, false);
  }, [registerDirty, organizationId, hoursDirty, handlingDirty]);

  async function handleHours() {
    if (!saved || busyHours || (!hoursDirty && saved.hasHours)) return;
    const valid = businessHoursWeekSchema.safeParse(hours);
    if (!valid.success) { toast.error(firstZodIssueMessage(valid.error, "Review the business hours.")); return; }
    setBusyHours(true);
    try {
      const days = saved.hasHours ? hours.filter((day, index) => changed(day, saved.hours[index])) : hours;
      const written = await saveHours(organizationId, days);
      if (!mounted.current) return;
      const ids = new Map(written.map(day => [day.day_of_week, day.id]));
      const next = hours.map(day => ({ ...day, id: ids.get(day.day_of_week) ?? day.id }));
      setHours(next); setSaved(prev => prev && ({ ...prev, hours: next, hasHours: true }));
      toast.success("Business hours saved.");
    } catch { if (mounted.current) toast.error("Couldn’t save business hours. Your edits are still here."); }
    finally { if (mounted.current) setBusyHours(false); }
  }

  async function handleRouting() {
    if (!saved || !handlingDirty || busyHandling) return;
    // Retired legacy fields cannot block a save for the active engine.
    const valid = inboundRoutingSettingsSchema.safeParse(v2Active ? { ...routing, fallback_action: "voicemail", forwarding_number: "" } : routing);
    if (!valid.success) { toast.error(firstZodIssueMessage(valid.error, "Review the call handling settings.")); return; }
    setBusyHandling(true);
    try {
      const next = await saveHandling(organizationId, valid.data, saved.routing, v2Active, saved.hasRouting);
      if (!mounted.current) return;
      setV2Active(next.activeV2); setRouting(next.routing);
      setSaved(prev => prev && ({ ...prev, routing: next.routing, hasRouting: true }));
      toast.success("Call handling saved.");
    } catch { if (mounted.current) toast.error("Couldn’t save call handling. Your edits are still here."); }
    finally { if (mounted.current) setBusyHandling(false); }
  }

  if (loadFailed) return <div role="alert" className="space-y-3 rounded-lg border p-4">
    <p>Couldn’t load the agency’s routing settings.</p>
    <Button variant="outline" onClick={() => { setLoadFailed(false); setAttempt(n => n + 1); }}>Retry</Button>
  </div>;
  if (!saved) return <Skeleton aria-label="Loading call routing" className="h-40 rounded-lg" />;

  const update = (value: Partial<AgencyRouting>) => setRouting(prev => ({ ...prev, ...value }));
  const legacyFields = <LegacyRoutingFields routing={routing} update={update} inactive={v2Active} hasLicenses={saved.hasLicenses} />;
  return (
    <div className="space-y-4">
      <section aria-labelledby="who-rings" className={sectionClass + " p-4"}>
        <h3 id="who-rings" className="mb-3 text-lg font-semibold">Who rings?</h3>
        {v2Active ? <dl className="space-y-2 text-sm">
          <div><dt className="font-medium">Direct lines and assigned contacts</dt><dd className="text-muted-foreground">Direct lines take precedence. Other assigned callers ring their agent, then follow that agent’s forwarding and voicemail settings.</dd></div>
          <div><dt className="font-medium">Unassigned callers</dt><dd className="text-muted-foreground">Available inbound group members ring together. If nobody answers, the caller reaches group voicemail.</dd></div>
        </dl> : <p className="text-sm text-muted-foreground">Agency strategy · <span className="font-medium text-foreground">{legacyModes[saved.routing.routing_mode]}</span>. Number-specific routing can override this setting.</p>}
        {INBOUNDS_ENABLED && <p className="mt-3 text-sm text-muted-foreground">Inbounds-only numbers route to the Inbounds room.</p>}
      </section>

      <InboundV2Section organizationId={organizationId} onEngineChange={engine => setV2Active(engine === "v2")}
        otherEditsPending={handlingDirty || busyHandling || busyHours}
        legacyDetails={v2Active ? <><p data-testid="legacy-controls-retired" className="text-sm text-muted-foreground">These saved legacy settings are inactive.</p>{legacyFields}</> : undefined}>

      <details className={sectionClass}>
        <summary className={summaryClass}>Business hours{hoursDirty && <span className="ml-2 text-xs font-normal text-muted-foreground">Unsaved changes</span>}</summary>
        <fieldset disabled={busyHours} className="min-w-0 space-y-3 border-t p-4">
          {!saved.hasHours && <p className="text-sm text-muted-foreground">Suggested office hours. Save this schedule to apply it to your agency.</p>}
          <BusinessHoursFields hours={hours} update={(id, fields) => setHours(prev => prev.map(day => day.id === id ? { ...day, ...fields } : day))} />
          <Button disabled={!hoursDirty && saved.hasHours} onClick={() => void handleHours()}>{busyHours ? "Saving…" : "Save business hours"}</Button>
        </fieldset>
      </details>
      <details className={sectionClass}>
        <summary className={summaryClass}>Call handling &amp; voicemail{handlingDirty && <span className="ml-2 text-xs font-normal text-muted-foreground">Unsaved changes</span>}</summary>
        <fieldset disabled={busyHandling} className="min-w-0 space-y-4 border-t p-4">
          {v2Active ? <div data-testid="v2-org-greeting-card" className="space-y-2">
            <Label htmlFor="agency-greeting">Agency voicemail greeting</Label>
            <Textarea id="agency-greeting" data-testid="v2-org-greeting" value={routing.voicemail_greeting_text} onChange={e => update({ voicemail_greeting_text: e.target.value })} />
            <p className="text-xs text-muted-foreground">Used for group voicemail and agents without a personal greeting.</p>
          </div> : legacyFields}
          <Label className="flex min-h-11 items-center justify-between gap-3">Create a lead for unmatched callers
            <Switch checked={routing.auto_create_lead} onCheckedChange={value => update({ auto_create_lead: value })} />
          </Label>
          <Label className="flex min-h-11 items-center justify-between gap-3">Send an after-hours text
            <Switch checked={routing.after_hours_sms_enabled} onCheckedChange={value => update({ after_hours_sms_enabled: value })} />
          </Label>
          {routing.after_hours_sms_enabled && <div className="space-y-2">
            <Label htmlFor="after-hours-text">After-hours message</Label>
            <Textarea id="after-hours-text" value={routing.after_hours_sms} onChange={e => update({ after_hours_sms: e.target.value })} />
          </div>}
          <Button disabled={!handlingDirty} onClick={() => void handleRouting()}>{busyHandling ? "Saving…" : "Save call handling"}</Button>
        </fieldset>
      </details>
      </InboundV2Section>
    </div>
  );
}

export function InboundRoutingManager() {
  const { organizationId } = useOrganization();
  return organizationId ? <AgencyRoutingEditor key={organizationId} organizationId={organizationId} /> : <p className="text-sm text-muted-foreground">Select an agency to view call routing.</p>;
}
export default InboundRoutingManager;
