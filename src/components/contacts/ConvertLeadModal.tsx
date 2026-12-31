import { hasRequiredSalePremium } from "@/lib/requiredPolicyPremium";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Shield, Loader2, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lead } from "@/lib/types";
import {
  conversionSupabaseApi,
  type AdditionalPolicyPayload,
  type LeadConversionPayload,
} from "@/lib/supabase-conversion";
import { toast } from "sonner";
import { useOrganization } from "@/hooks/useOrganization";
import { useAuth } from "@/contexts/AuthContext";
import { PhoneInput } from "@/components/shared/PhoneInput";
import { DateInput } from "@/components/shared/DateInput";
import { normalizePhoneNumber } from "@/utils/phoneUtils";
import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "@/lib/activityLogger";
import { PolicyCommissionEstimate } from "@/components/commission/preview/PolicyCommissionEstimate";
import { commissionPayload, PRIMARY_SLOT, type CommissionSlotInputs } from "@/lib/commission/capture";
import { commissionNotice } from "@/lib/policySaleOutcome";
import { usePolicySaleSubmission } from "@/hooks/usePolicySaleSubmission";
import { SaleSubmissionNotice } from "./SaleSubmissionNotice";
import { ClosingAppointmentField } from "./ClosingAppointmentField";
import { SaleSourceCallChip } from "./SaleSourceCallChip";
import {
  PAYMENT_FREQUENCIES,
  PAYMENT_FREQUENCY_LABELS,
  DEFAULT_PAYMENT_FREQUENCY,
  paymentFrequencySchema,
  optionalIsoDateSchema,
  todayLocalIsoDate,
} from "@/lib/policyPaymentFields";

interface ConvertLeadModalProps {
  open: boolean;
  onClose: () => void;
  lead: Lead | null;
  onSuccess: (clientId: string) => void;
  /** Selected Dialer campaign — links the resulting `wins` row for campaign-scoped stats. */
  campaignId?: string | null;
  /** The producing call when the caller knows it (Reports V2 PKG-C), forwarded unchanged; otherwise the chip offers one. */
  sourceCallId?: string | null;
}

const POLICY_TYPES = ["Term", "Whole Life", "IUL", "Final Expense"] as const;
const policyTypeSchema = z.enum(POLICY_TYPES);

type PolicyRow = {
  key: string; // also an additional row's stored policy identity (its commission estimate binds to it)
  policyType: z.infer<typeof policyTypeSchema>;
  carrier: string;
  policyNumber: string;
  faceAmount: string;
  premiumAmount: string;
  soldDate: string;
  effectiveDate: string;
};

function newPolicyRow(): PolicyRow {
  return {
    key: crypto.randomUUID(),
    policyType: "Term",
    carrier: "",
    policyNumber: "",
    faceAmount: "",
    premiumAmount: "",
    // Sold Date defaults to the agent's LOCAL today (editable for prior-date sales).
    soldDate: todayLocalIsoDate(),
    // Effective Date stays blank unless entered/copied — it drives anniversaries, so it is
    // never fabricated from the Sold Date (approved decision D2).
    effectiveDate: "",
  };
}

// Zod validation (per policy row + shared schedule fields).
const policyRowSchema = z.object({
  carrier: z.string().trim().min(1, "Carrier is required"),
  premiumAmount: z.string().refine(hasRequiredSalePremium, "Enter a monthly premium greater than zero"),
  soldDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sold Date is required"),
  effectiveDate: optionalIsoDateSchema,
});
const scheduleSchema = z.object({
  draftDate: optionalIsoDateSchema,
  paymentFrequency: paymentFrequencySchema,
});

const ConvertLeadModal: React.FC<ConvertLeadModalProps> = ({ open, onClose, lead, onSuccess, campaignId = null, sourceCallId }) => {
  const { organizationId } = useOrganization();
  const { profile, user } = useAuth();
  const submission = usePolicySaleSubmission();
  const { reset: resetSubmission } = submission;
  const perOpen = useRef({ requestId: "", captures: new Map<string, CommissionSlotInputs>() }); // replaced on every open
  const [carrierNames, setCarrierNames] = useState<string[]>([]);
  const [carriersLoading, setCarriersLoading] = useState(false);
  const [policies, setPolicies] = useState<PolicyRow[]>([newPolicyRow()]);
  const [draftDate, setDraftDate] = useState("");
  const [paymentFrequency, setPaymentFrequency] = useState<string>(DEFAULT_PAYMENT_FREQUENCY);
  const [beneficiaryName, setBeneficiaryName] = useState("");
  const [beneficiaryRelationship, setBeneficiaryRelationship] = useState("");
  const [beneficiaryPhone, setBeneficiaryPhone] = useState("");
  const [notes, setNotes] = useState("");

  const resetForm = useCallback(() => {
    setPolicies([newPolicyRow()]);
    setDraftDate("");
    setPaymentFrequency(DEFAULT_PAYMENT_FREQUENCY);
    setBeneficiaryName("");
    setBeneficiaryRelationship("");
    setBeneficiaryPhone("");
    setNotes("");
  }, []);

  useEffect(() => {
    if (!open) return;
    resetForm();
    resetSubmission();
    perOpen.current = { requestId: crypto.randomUUID(), captures: new Map() };
  }, [open, resetForm, resetSubmission]);

  useEffect(() => {
    if (!open || !organizationId) return;
    let cancelled = false;
    (async () => {
      setCarriersLoading(true);
      try {
        const { data, error } = await supabase
          .from("carriers")
          .select("name")
          .eq("organization_id", organizationId)
          .order("name", { ascending: true });
        if (error) throw error;
        if (!cancelled) {
          const names = (data ?? []).map((r) => String(r.name ?? "").trim()).filter(Boolean);
          setCarrierNames(names);
        }
      } catch (e) {
        console.error("Error loading carriers for convert modal:", e);
        if (!cancelled) {
          setCarrierNames([]);
          toast.error("Could not load carriers from Settings. Add carriers under Settings → Carriers.");
        }
      } finally {
        if (!cancelled) setCarriersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, organizationId]);

  if (!lead) return null;

  const handleConvert = async () => {
    if (submission.locked && !submission.frozen) return;
    for (let i = 0; i < policies.length; i++) {
      const parsed = policyRowSchema.safeParse(policies[i]);
      if (!parsed.success) {
        const msg = parsed.error.errors[0].message;
        toast.error(policies.length > 1 ? `${msg} for policy ${i + 1}` : msg);
        return;
      }
    }
    const schedule = scheduleSchema.safeParse({ draftDate, paymentFrequency });
    if (!schedule.success) {
      toast.error(schedule.error.errors[0].message);
      return;
    }

    const [primary, ...rest] = policies;
    const additionalPolicies: AdditionalPolicyPayload[] | undefined =
      rest.length > 0
        ? rest.map((p) => ({
            policyId: p.key,
            policyType: p.policyType,
            carrier: p.carrier.trim(),
            policyNumber: p.policyNumber.trim(),
            faceAmount: p.faceAmount,
            premiumAmount: p.premiumAmount,
            soldDate: p.soldDate || null,
            effectiveDate: p.effectiveDate || null,
          }))
        : undefined;

    const payload: LeadConversionPayload = {
      policyType: primary.policyType,
      carrier: primary.carrier.trim(),
      policyNumber: primary.policyNumber,
      faceAmount: primary.faceAmount,
      premiumAmount: primary.premiumAmount,
      soldDate: primary.soldDate,
      effectiveDate: primary.effectiveDate,
      draftDate,
      paymentFrequency,
      beneficiaryName,
      beneficiaryRelationship,
      beneficiaryPhone,
      notes,
      additionalPolicies,
    };

    // Slots in row order: the first row is the primary policy, every other row is keyed by its own UUID.
    const commission = commissionPayload(policies.map((row, index) => ({
      slot: index === 0 ? PRIMARY_SLOT : row.key,
      inputs: perOpen.current.captures.get(row.key),
    })));
    // Every conversion goes through the sale companion; an unknown outcome locks the form and Retry replays it exactly.
    const outcome = await submission.submit((attempt) =>
      conversionSupabaseApi.convertLeadToClientHandoff(attempt, lead, payload, organizationId, campaignId, perOpen.current.requestId, commission, sourceCallId));
    if (!outcome.saved || !outcome.result) {
      if (outcome.phase === "editing" && outcome.message) toast.error(outcome.message);
      return;
    }
    const clientId = outcome.result.clientId;
    toast.success(`${lead.firstName} ${lead.lastName} converted to client!`);
    const notice = commissionNotice(outcome.result.commission, commission.slots.length);
    if (notice) toast.warning(notice);
    if (organizationId) {
      void logActivity({
        action: `Converted lead ${lead.firstName} ${lead.lastName} to client`,
        category: "contacts",
        organizationId,
        userId: user?.id,
        userName: profile ? `${profile.first_name} ${profile.last_name}` : undefined,
        metadata: { leadId: lead.id, clientId, policyType: primary.policyType },
      });
    }
    onSuccess(clientId);
    onClose();
  };

  const loading = submission.phase === "sending";

  const updatePolicy = (key: string, patch: Partial<Omit<PolicyRow, "key">>) => {
    setPolicies((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  };

  const addPolicy = () => setPolicies((prev) => [...prev, newPolicyRow()]);

  const removePolicy = (key: string) => {
    setPolicies((prev) => (prev.length <= 1 ? prev : prev.filter((p) => p.key !== key)));
  };

  const setCapture = (key: string, inputs: CommissionSlotInputs | null) => {
    if (inputs) perOpen.current.captures.set(key, inputs);
    else perOpen.current.captures.delete(key);
  };

  const inputCls = "h-9 text-xs shadow-sm bg-background border-border placeholder:text-muted-foreground/50";
  const labelCls = "text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block";
  const selectCls =
    "w-full h-9 px-3 rounded-md bg-background text-xs text-foreground border border-input shadow-sm focus:ring-1 focus:ring-green-500/30";

  return (
    <Dialog open={open} onOpenChange={(val) => !val && !loading && onClose()}>
      <DialogContent className="sm:max-w-[520px] w-[95vw] max-h-[90vh] flex flex-col p-0 overflow-hidden border-none shadow-2xl bg-card rounded-xl">
        <DialogHeader className="p-5 border-b border-green-500/10 bg-green-500/[0.03]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-green-500/10 flex items-center justify-center text-green-600">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold tracking-tight text-green-700">Convert to Client</DialogTitle>
              <DialogDescription className="text-muted-foreground text-[10px] -mt-0.5">
                Closing the sale for {lead?.firstName} {lead?.lastName}.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <fieldset
          disabled={submission.locked}
          className="m-0 min-w-0 border-0 p-5 space-y-5 flex-1 overflow-y-auto min-h-0 scrollbar-thin scrollbar-thumb-muted-foreground/20"
        >
          {policies.map((row, index) => (
            <div key={row.key} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-[11px] font-bold text-foreground/80 uppercase tracking-wider flex items-center gap-2 min-w-0">
                  <span className="w-1 h-3 bg-green-500 rounded-full shrink-0" />
                  <span className="truncate">
                    Policy {index + 1}
                    {policies.length > 1 ? ` of ${policies.length}` : ""}
                  </span>
                </h4>
                <div className="flex items-center gap-1 shrink-0">
                  {index === 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 border-green-500/30 text-green-700 hover:bg-green-500/10"
                      onClick={addPolicy}
                      disabled={loading}
                      title="Add another policy"
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  )}
                  {policies.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => removePolicy(row.key)}
                      disabled={loading}
                      title="Remove this policy"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Policy Type</label>
                  <select
                    value={row.policyType}
                    onChange={(e) => {
                      const result = policyTypeSchema.safeParse(e.target.value);
                      if (result.success) updatePolicy(row.key, { policyType: result.data });
                    }}
                    className={selectCls}
                  >
                    {POLICY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Carrier *</label>
                  <select
                    value={row.carrier}
                    onChange={(e) => updatePolicy(row.key, { carrier: e.target.value })}
                    className={selectCls}
                    disabled={carriersLoading}
                  >
                    <option value="">{carriersLoading ? "Loading carriers…" : "Select carrier…"}</option>
                    {carrierNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  {index === 0 && !carriersLoading && carrierNames.length === 0 && (
                    <p className="text-[10px] text-muted-foreground mt-1">Add carriers under Settings → Carriers.</p>
                  )}
                </div>
              </div>
              <div>
                <label className={labelCls}>Policy Number</label>
                <Input
                  value={row.policyNumber}
                  onChange={(e) => updatePolicy(row.key, { policyNumber: e.target.value })}
                  placeholder="P-12345678"
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Face Amount ($)</label>
                  <Input
                    value={row.faceAmount}
                    onChange={(e) => updatePolicy(row.key, { faceAmount: e.target.value })}
                    placeholder="500,000"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Monthly Premium ($)</label>
                  <Input
                    value={row.premiumAmount}
                    onChange={(e) => updatePolicy(row.key, { premiumAmount: e.target.value })}
                    placeholder="125.00"
                    className={inputCls}
                  />
                </div>
              </div>
              <div className="space-y-3">
                <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Dates</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Sold Date *</label>
                    <DateInput value={row.soldDate} onChange={(val) => updatePolicy(row.key, { soldDate: val })} />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Effective Date</label>
                      <button
                        type="button"
                        onClick={() => updatePolicy(row.key, { effectiveDate: row.soldDate })}
                        disabled={loading || !row.soldDate || row.effectiveDate === row.soldDate}
                        className="text-[10px] font-medium text-green-700 hover:underline disabled:opacity-40 disabled:no-underline shrink-0"
                        title="Copy the Sold Date into the Effective Date"
                      >
                        Same as sold
                      </button>
                    </div>
                    <DateInput value={row.effectiveDate} onChange={(val) => updatePolicy(row.key, { effectiveDate: val })} />
                  </div>
                </div>
              </div>
              <PolicyCommissionEstimate
                owner={{ kind: "lead", id: lead.id, hint: lead.assignedAgentId || null }}
                policyType={row.policyType}
                carrier={row.carrier}
                monthlyPremium={row.premiumAmount}
                agePrefill={{ dateOfBirth: lead.dateOfBirth, age: lead.age, onDate: row.soldDate }}
                onCaptureChange={(inputs) => setCapture(row.key, inputs)}
              />
              {index < policies.length - 1 && <div className="h-px bg-border/50" />}
            </div>
          ))}

          <ClosingAppointmentField saleRequestId={perOpen.current.requestId} contactIds={[lead.id]} soldDate={policies[0]?.soldDate} disabled={loading} />

          <div className="h-px bg-border/50" />

          <div className="space-y-3">
            <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Payment Schedule</h4>
            <p className="text-[10px] text-muted-foreground -mt-1">Saved on the client once. Draft Date is the next scheduled premium draft.</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Draft Date</label>
                <DateInput value={draftDate} onChange={setDraftDate} />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Payment Frequency</label>
                <select
                  value={paymentFrequency}
                  onChange={(e) => setPaymentFrequency(e.target.value)}
                  className={selectCls}
                >
                  {PAYMENT_FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {PAYMENT_FREQUENCY_LABELS[f]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="h-px bg-border/50" />

          <div className="space-y-3">
            <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Beneficiary</h4>
            <p className="text-[10px] text-muted-foreground -mt-1">Saved on the client once (covers all policies on this conversion).</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Name</label>
                <Input
                  value={beneficiaryName}
                  onChange={(e) => setBeneficiaryName(e.target.value)}
                  placeholder="Primary beneficiary"
                  className="h-9 text-xs bg-muted/20 border-border"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Relationship</label>
                <Input
                  value={beneficiaryRelationship}
                  onChange={(e) => setBeneficiaryRelationship(e.target.value)}
                  placeholder="e.g. Spouse"
                  className="h-9 text-xs bg-muted/20 border-border"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Beneficiary Phone</label>
              <PhoneInput
                value={beneficiaryPhone}
                onChange={(val) => setBeneficiaryPhone(normalizePhoneNumber(val))}
                placeholder="(555)555-5555"
                className="h-9 text-xs bg-muted/20 border-border"
              />
            </div>
          </div>

          <div className="h-px bg-border/50" />

          <div>
            <label className={labelCls}>Internal Conversion Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full min-h-[60px] px-3 py-2 rounded-md bg-background text-xs text-foreground border border-input shadow-sm focus:ring-1 focus:ring-green-500/30 resize-none"
              placeholder="Any details about the sale or next steps..."
            />
          </div>
        </fieldset>

        {open && sourceCallId === undefined && (
          <div className="px-5 pb-1"><SaleSourceCallChip requestId={perOpen.current.requestId} disabled={submission.locked} /></div>
        )}

        {submission.message && (
          <div className="px-5 pb-1">
            <SaleSubmissionNotice submission={submission} />
          </div>
        )}

        <DialogFooter className="p-5 border-t border-border bg-muted/5 flex items-center justify-end gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={loading}
            className="h-9 px-4 text-[10px] font-bold uppercase text-muted-foreground hover:bg-muted transition-colors"
          >
            {submission.phase === "conflict" ? "CLOSE" : "CANCEL"}
          </Button>
          <Button
            size="sm"
            onClick={handleConvert}
            disabled={loading || submission.phase === "conflict" || submission.phase === "saved"}
            className="h-9 px-6 text-[10px] font-bold uppercase tracking-widest bg-green-600 shadow-lg shadow-green-600/20 hover:shadow-xl hover:translate-y-[-1px] transition-all flex items-center gap-2"
          >
            {loading && <Loader2 className="w-3 h-3 animate-spin" />}
            CONVERT LEAD
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ConvertLeadModal;
