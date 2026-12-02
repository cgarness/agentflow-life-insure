import React, { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TrustHubRegisteredProfile } from "./TrustHubRegisteredProfile";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Zap, Phone } from "lucide-react";
import { toE164Plus } from "@/utils/phoneUtils";
import {
  trustHubRegistrationSchema,
  TRUST_HUB_BUSINESS_TYPES,
  TRUST_HUB_BUSINESS_INDUSTRIES,
  type TrustHubRegistrationFormInput,
} from "./trustHubRegistrationSchema";
import type { TrustNumberRow } from "./trustHubTypes";

type TwilioTrustHubResponse = {
  error?: string;
};

type Props = {
  canManageTrustHub: boolean;
  trustHubProfileSid: string | null;
  numbers: TrustNumberRow[];
  onRefresh: () => Promise<void>;
};

const emptyForm: TrustHubRegistrationFormInput = {
  business_name: "",
  business_type: "llc",
  business_industry: "INSURANCE",
  business_registration_number: "",
  ein: "",
  website: "",
  address_street: "",
  address_city: "",
  address_state: "",
  address_zip: "",
  contact_first_name: "",
  contact_last_name: "",
  contact_email: "",
  contact_phone: "",
  contact_title: "",
  cnam_display_name: "",
  enroll_shaken_stir: true,
  enroll_voice_integrity: true,
  enroll_cnam: false,
};

function FieldError({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="text-xs text-destructive mt-1">{msg}</p>;
}

function SectionCard({
  icon,
  title,
  description,
  badge,
  children,
  enrolled,
  onToggleEnroll,
  enrollLabel,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  badge?: React.ReactNode;
  children?: React.ReactNode;
  enrolled?: boolean;
  onToggleEnroll?: (v: boolean) => void;
  enrollLabel?: string;
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-start justify-between gap-3 p-4 border-b border-border/40 bg-muted/20">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-primary/10 shrink-0 mt-0.5">{icon}</div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-semibold text-foreground">{title}</h4>
              {badge}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{description}</p>
          </div>
        </div>
        {onToggleEnroll !== undefined && (
          <div className="flex items-center gap-2 shrink-0">
            <Checkbox
              id={`enroll-${title}`}
              checked={enrolled}
              onCheckedChange={(v) => onToggleEnroll(!!v)}
            />
            <label htmlFor={`enroll-${title}`} className="text-xs text-muted-foreground cursor-pointer select-none">
              {enrollLabel ?? "Enroll"}
            </label>
          </div>
        )}
      </div>
      {children && <div className="p-4">{children}</div>}
    </div>
  );
}

export const TrustHubRegistrationPanel: React.FC<Props> = ({
  canManageTrustHub,
  trustHubProfileSid,
  numbers,
  onRefresh,
}) => {
  const [form, setForm] = useState<TrustHubRegistrationFormInput>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [registering, setRegistering] = useState(false);

  const set = <K extends keyof TrustHubRegistrationFormInput>(key: K, val: TrustHubRegistrationFormInput[K]) =>
    setForm((f) => ({ ...f, [key]: val }));

  const handleRegister = async () => {
    setFieldErrors({});
    const parsed = trustHubRegistrationSchema.safeParse(form);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !next[key]) next[key] = issue.message;
      }
      setFieldErrors(next);
      toast.error("Please fix the highlighted fields.");
      return;
    }
    if (!parsed.data.enroll_shaken_stir && !parsed.data.enroll_voice_integrity && !parsed.data.enroll_cnam) {
      toast.error("Select at least one program to enroll in.");
      return;
    }
    const v = parsed.data;
    setRegistering(true);
    try {
      const { data, error } = await supabase.functions.invoke<TwilioTrustHubResponse>("twilio-trust-hub", {
        body: {
          action: "register",
          business_name: v.business_name,
          business_type: v.business_type,
          business_industry: v.business_industry,
          ein: v.ein,
          address_street: v.address_street,
          address_city: v.address_city,
          address_state: v.address_state,
          address_zip: v.address_zip,
          contact_first_name: v.contact_first_name,
          contact_last_name: v.contact_last_name,
          contact_title: v.contact_title || undefined,
          contact_email: v.contact_email,
          contact_phone: toE164Plus(v.contact_phone),
          website: v.website || undefined,
          cnam_display_name: v.enroll_cnam && v.cnam_display_name ? v.cnam_display_name : undefined,
          enroll_shaken_stir: v.enroll_shaken_stir,
          enroll_voice_integrity: v.enroll_voice_integrity,
          enroll_cnam: v.enroll_cnam,
        },
      });
      if (error) throw error;
      if (data?.error) { toast.error(data.error); return; }
      toast.success("Submitted to Trust Hub — status is pending review.");
      await onRefresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Registration failed");
    } finally {
      setRegistering(false);
    }
  };

  if (trustHubProfileSid) {
    return (
      <TrustHubRegisteredProfile key={trustHubProfileSid} profileSid={trustHubProfileSid}
        numbers={numbers} canManage={canManageTrustHub} onRefresh={onRefresh} />
    );
  }

  // ── Registration form ──────────────────────────────────────────────────────
  if (!canManageTrustHub) {
    return (
      <div className="rounded-lg border border-border/50 bg-muted/15 p-4">
        <p className="text-sm font-medium text-foreground">Admin access required</p>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          Only an agency Admin can submit your business to Trust Hub. Ask your administrator to complete registration from Phone System settings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Program Selection */}
      <div className="space-y-3">
        <p className="text-sm font-semibold text-foreground">Select Programs</p>

        <SectionCard
          icon={<ShieldCheck className="h-4 w-4 text-primary" />}
          title="SHAKEN/STIR"
          description="Signs your calls so networks can verify caller identity. US phone numbers only."
          enrolled={form.enroll_shaken_stir}
          onToggleEnroll={(v) => set("enroll_shaken_stir", v)}
          enrollLabel="Enroll"
        />

        <SectionCard
          icon={<Zap className="h-4 w-4 text-primary" />}
          title="Voice Integrity"
          description="Registers your numbers with analytics engines at select US telecom networks to help remediate spam labels."
          enrolled={form.enroll_voice_integrity}
          onToggleEnroll={(v) => set("enroll_voice_integrity", v)}
          enrollLabel="Enroll"
        />

        <SectionCard
          icon={<Phone className="h-4 w-4 text-primary" />}
          title="CNAM (Caller ID Name)"
          description="Displays your business name on outbound calls to US landlines."
          enrolled={form.enroll_cnam}
          onToggleEnroll={(v) => set("enroll_cnam", v)}
          enrollLabel="Enroll"
        >
          {form.enroll_cnam && (
            <div className="space-y-1.5">
              <Label htmlFor="th-cnam">Display name (max 15 chars)</Label>
              <Input
                id="th-cnam"
                maxLength={15}
                placeholder="APEX INSURANCE"
                value={form.cnam_display_name ?? ""}
                onChange={(e) => set("cnam_display_name", e.target.value.toUpperCase())}
              />
              <p className="text-[11px] text-muted-foreground">{(form.cnam_display_name ?? "").length}/15 characters — use ALL CAPS, no special characters</p>
              <FieldError msg={fieldErrors.cnam_display_name} />
            </div>
          )}
        </SectionCard>
      </div>

      {/* Business Information */}
      <div className="rounded-xl border border-border/60 p-4 space-y-4">
        <p className="text-sm font-semibold text-foreground">Business Information</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="th-business-name">Legal business name *</Label>
            <Input
              id="th-business-name"
              value={form.business_name}
              onChange={(e) => set("business_name", e.target.value)}
              placeholder="Apex Life Insurance LLC"
            />
            <FieldError msg={fieldErrors.business_name} />
          </div>

          <div className="space-y-1.5">
            <Label>Business type *</Label>
            <Select
              value={form.business_type}
              onValueChange={(v) => set("business_type", v as TrustHubRegistrationFormInput["business_type"])}
            >
              <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
              <SelectContent>
                {TRUST_HUB_BUSINESS_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>{t.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError msg={fieldErrors.business_type} />
          </div>

          <div className="space-y-1.5">
            <Label>Industry *</Label>
            <Select
              value={form.business_industry ?? "INSURANCE"}
              onValueChange={(v) => set("business_industry", v as TrustHubRegistrationFormInput["business_industry"])}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TRUST_HUB_BUSINESS_INDUSTRIES.map((ind) => (
                  <SelectItem key={ind} value={ind}>{ind.replace(/_/g, " ")}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="th-ein">EIN (Federal Tax ID) *</Label>
            <Input
              id="th-ein"
              inputMode="numeric"
              autoComplete="off"
              placeholder="12-3456789"
              value={form.ein}
              onChange={(e) => set("ein", e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">9 digits — dashes OK</p>
            <FieldError msg={fieldErrors.ein} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="th-web">Business website</Label>
            <Input
              id="th-web"
              placeholder="https://www.youragency.com"
              value={form.website ?? ""}
              onChange={(e) => set("website", e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Business Address */}
      <div className="rounded-xl border border-border/60 p-4 space-y-4">
        <p className="text-sm font-semibold text-foreground">Business Address</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="th-street">Street address *</Label>
            <Input
              id="th-street"
              value={form.address_street}
              onChange={(e) => set("address_street", e.target.value)}
              placeholder="123 Main St"
            />
            <FieldError msg={fieldErrors.address_street} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="th-city">City *</Label>
            <Input id="th-city" value={form.address_city} onChange={(e) => set("address_city", e.target.value)} placeholder="Dallas" />
            <FieldError msg={fieldErrors.address_city} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="th-state">State *</Label>
              <Input
                id="th-state"
                maxLength={2}
                placeholder="TX"
                value={form.address_state}
                onChange={(e) => set("address_state", e.target.value.toUpperCase())}
              />
              <FieldError msg={fieldErrors.address_state} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="th-zip">ZIP *</Label>
              <Input id="th-zip" value={form.address_zip} onChange={(e) => set("address_zip", e.target.value)} placeholder="75201" />
              <FieldError msg={fieldErrors.address_zip} />
            </div>
          </div>
        </div>
      </div>

      {/* Authorized Representative */}
      <div className="rounded-xl border border-border/60 p-4 space-y-4">
        <div>
          <p className="text-sm font-semibold text-foreground">Authorized Representative</p>
          <p className="text-xs text-muted-foreground mt-0.5">The person legally authorized to represent your business for telecom network registration.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="th-fn">First name *</Label>
            <Input id="th-fn" value={form.contact_first_name} onChange={(e) => set("contact_first_name", e.target.value)} />
            <FieldError msg={fieldErrors.contact_first_name} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="th-ln">Last name *</Label>
            <Input id="th-ln" value={form.contact_last_name} onChange={(e) => set("contact_last_name", e.target.value)} />
            <FieldError msg={fieldErrors.contact_last_name} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="th-title">Job title</Label>
            <Input id="th-title" value={form.contact_title ?? ""} onChange={(e) => set("contact_title", e.target.value)} placeholder="Owner, CEO, Principal Agent" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="th-phone">Business phone *</Label>
            <Input
              id="th-phone"
              placeholder="+15551234567"
              value={form.contact_phone}
              onChange={(e) => set("contact_phone", e.target.value)}
            />
            <FieldError msg={fieldErrors.contact_phone} />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="th-email">Business email *</Label>
            <Input
              id="th-email"
              type="email"
              value={form.contact_email}
              onChange={(e) => set("contact_email", e.target.value)}
              placeholder="you@youragency.com"
            />
            <FieldError msg={fieldErrors.contact_email} />
          </div>
        </div>
      </div>

      {/* Submit */}
      <div className="flex items-center gap-3 pt-1">
        <Button type="button" disabled={registering} onClick={() => void handleRegister()} className="px-6">
          {registering ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Submitting…</> : "Submit to Trust Hub"}
        </Button>
        <p className="text-xs text-muted-foreground">The telecom network reviews submissions within 1–5 business days.</p>
      </div>
    </div>
  );
};
