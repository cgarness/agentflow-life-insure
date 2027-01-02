import { useEffect, useId, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { KeyRound, ChevronDown, Loader2, Eye, EyeOff, Check, X } from "lucide-react";
import { AuthenticatorChallenge } from "@/components/auth/AuthenticatorChallenge";
import { readVerification, type Authenticator } from "@/lib/accountVerification";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const requirements = [
  [/.{8}/, "At least 8 characters"],
  [/[A-Z]/, "At least one uppercase letter"],
  [/[0-9]/, "At least one number"],
  [/[!@#$%^&*]/, "At least one special character (!@#$%^&*)"],
] as const;

const passwordFormSchema = z.object({
  currentPw: z.string().min(1),
  newPw: z.string().refine(value => requirements.every(([pattern]) => pattern.test(value))),
  confirmPw: z.string(),
}).refine(data => data.newPw === data.confirmPw);

export function ProfilePasswordCard() {
  const { user, realProfile, isImpersonating } = useAuth();
  if (!user?.email || realProfile?.id !== user.id || isImpersonating) return null;
  return <PasswordForm key={user.id} actorId={user.id} email={user.email} />;
}

// Confirm the current password without replacing the verified workspace session.
async function confirmPassword(actorId: string, email: string, password: string) {
  const check = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
      storageKey: `profile-reauth-${crypto.randomUUID()}`,
    },
  });
  const { data, error } = await check.auth.signInWithPassword({ email, password }).finally(async () => {
    const closed = await check.auth.signOut({ scope: "local" });
    if (closed.error) throw new Error("Could not close password confirmation.");
  });
  return !error && data.user?.id === actorId && data.session?.user.id === actorId;
}

function PasswordForm({ actorId, email }: { actorId: string; email: string }) {
  const active = useRef(true);
  const lock = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [saving, setSaving] = useState(false);
  const [challenge, setChallenge] = useState<Authenticator[] | null>(null);
  const valid = passwordFormSchema.safeParse({ currentPw, newPw, confirmPw }).success;
  const failed = (title: string) => toast({ title, variant: "destructive" });

  async function update(freshCode: boolean) {
    if (!active.current || lock.current || !valid || freshCode !== !!challenge) return;
    lock.current = true;
    setSaving(true);
    setChallenge(null);
    try {
      if (!freshCode) {
        const confirmed = await confirmPassword(actorId, email, currentPw);
        if (!active.current) return;
        if (!confirmed) return void failed("Check your current password and try again.");
      }
      const state = await readVerification(actorId);
      if (!active.current) return;
      if (state.step !== "ready" || (freshCode && !state.owner)) {
        return void failed("Verify your account before changing your password.");
      }
      if (state.owner && !freshCode) {
        setChallenge(state.devices);
        return;
      }
      const { data, error } = await supabase.auth.updateUser({ current_password: currentPw, password: newPw });
      if (!active.current) return;
      if (error || data.user?.id !== actorId) throw new Error("Password change unconfirmed.");
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
      toast({ title: "Password updated successfully.", className: "bg-success text-success-foreground" });
    } catch {
      if (active.current) failed("Could not confirm the password change. Check your connection and sign in again.");
    } finally {
      lock.current = false;
      if (active.current) setSaving(false);
    }
  }

  return (
    <Card className="bg-card border-border rounded-lg mb-6 overflow-hidden">
      <Collapsible defaultOpen={false} className="group">
        <CollapsibleTrigger asChild>
          <button type="button" disabled={saving || !!challenge}
            className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-2 bg-primary/10 rounded-lg shrink-0">
                <KeyRound className="w-5 h-5 text-primary" />
              </div>
              <CardTitle className="text-lg">Change Password</CardTitle>
            </div>
            <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180" />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="max-w-md border-t border-border/50 pt-6">
            {challenge ? (
              <div className="space-y-4">
                <p className="text-sm">Confirm your password change with a fresh Google Authenticator code.</p>
                <AuthenticatorChallenge purpose="settings" actorId={actorId} devices={challenge}
                  onVerified={() => void update(true)} onCancel={() => setChallenge(null)} />
              </div>
            ) : (
              <fieldset className="min-w-0 space-y-4" disabled={saving} aria-label="Change password">
                <PasswordField label="Current Password" value={currentPw} onChange={setCurrentPw} />
                <div>
                  <PasswordField label="New Password" value={newPw} onChange={setNewPw} />
                  <div className="mt-3 p-3 rounded-lg bg-accent/30 border border-border/50 space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Password Requirements</p>
                    <ul className="space-y-1.5 text-xs text-foreground/80">
                      {requirements.map(([pattern, label]) =>
                        <Requirement key={label} label={label} met={pattern.test(newPw)} />)}
                      <Requirement label="Passwords must match" met={!!newPw && newPw === confirmPw} />
                    </ul>
                  </div>
                </div>
                <PasswordField label="Confirm New Password" value={confirmPw} onChange={setConfirmPw} />
                <div className="flex justify-start pt-2 border-t border-border/50">
                  <Button type="button" onClick={() => void update(false)} disabled={!valid || saving}
                    className="px-6 rounded-lg font-medium">
                    {saving ? <><Loader2 className="w-4 h-4 animate-spin mr-1.5" /> Updating…</> : "Update Password"}
                  </Button>
                </div>
              </fieldset>
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

function Requirement({ label, met }: { label: string; met: boolean }) {
  return (
    <li className="flex items-center gap-2">
      {met ? <Check aria-hidden="true" className="w-3.5 h-3.5 text-success shrink-0" />
        : <X aria-hidden="true" className="w-3.5 h-3.5 text-destructive shrink-0" />}
      <span className="sr-only">{met ? "Met" : "Required"}</span>
      <span>{label}</span>
    </li>
  );
}

function PasswordField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-foreground block mb-1.5">{label}</label>
      <div className="relative">
        <Input id={id} type={show ? "text" : "password"}
          autoComplete={label === "Current Password" ? "current-password" : "new-password"}
          value={value} onChange={(e) => onChange(e.target.value)} className="pr-10" />
        <button type="button" aria-label={`${show ? "Hide" : "Show"} ${label}`} aria-pressed={show}
          onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
