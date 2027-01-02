import { useId, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "@/hooks/use-toast";
import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { verifyAuthenticator, type Authenticator } from "@/lib/accountVerification";

type Props = {
  actorId: string;
  devices: Authenticator[];
  onVerified: () => void;
  onCancel: () => void;
  enrolling?: boolean;
  purpose?: "sign-in" | "recovery" | "settings";
  // Omit unless a provider can issue and revoke a browser credential at full assurance.
  rememberBrowser?: () => Promise<void>;
};

export function AuthenticatorChallenge({
  actorId, devices, onVerified, onCancel, enrolling, purpose, rememberBrowser,
}: Props) {
  const [remember, setRemember] = useState(false);
  const mayRemember = purpose === "sign-in" && !enrolling && !!rememberBrowser;
  const cancel = enrolling || purpose === "settings";
  const id = useId();
  const [selected, setSelected] = useState(devices[0]?.id);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const chosen = devices.find(d => d.id === selected) ?? devices[0];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current || !chosen) return;
    const parsed = z.string().trim().regex(/^\d{6}$/).safeParse(code);
    if (!parsed.success) {
      setError("Enter all six digits.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await verifyAuthenticator(actorId, chosen.id, parsed.data, !!enrolling);
      setCode("");
      if (mayRemember && remember) {
        try {
          await rememberBrowser();
        } catch {
          toast({ title: "Signed in. This browser could not be remembered." });
        }
      }
      onVerified();
    } catch {
      setCode("");
      setError("We couldn’t verify that code. Check the device and try a new code.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      {devices.length > 1 ? (
        <div className="space-y-2">
          <Label htmlFor={id + "-device"}>Authenticator</Label>
          <select id={id + "-device"} value={chosen?.id} disabled={busy}
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            onChange={e => { setSelected(e.target.value); setCode(""); setError(""); }}>
            {devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <p className="text-sm text-muted-foreground">Lost your phone? Select your backup authenticator.</p>
        </div>
      ) : !enrolling && (
        <p className="break-words text-sm text-muted-foreground">Enter the code from <strong>{chosen?.name}</strong>.</p>
      )}
      <div className="space-y-2">
        <Label htmlFor={id}>Verification code</Label>
        <Input id={id} value={code} type="text" autoComplete="one-time-code" inputMode="numeric"
          maxLength={6} spellCheck={false} disabled={busy} placeholder="6 digits"
          className="h-12 text-center text-lg tabular-nums tracking-[0.25em] placeholder:tracking-normal"
          onChange={e => { setCode(e.target.value); setError(""); }}
          aria-invalid={!!error} aria-describedby={id + "-error"} />
        <p id={id + "-error"} role="alert" className="text-sm text-badge-error-text empty:hidden">{error}</p>
      </div>
      {mayRemember && (
        <div className="space-y-1">
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={remember} disabled={busy} aria-describedby={id + "-trust"}
              onChange={e => setRemember(e.currentTarget.checked)}
              className="size-4 accent-primary focus-visible:ring-2 focus-visible:ring-ring" />
            Trust this device for 30 days
          </label>
          <p id={id + "-trust"} className="text-sm text-muted-foreground">
            Only on your private browser. You’ll still need a code for account changes.
          </p>
        </div>
      )}
      <Button type="submit" className="h-11 w-full" disabled={busy || !chosen}>
        {busy ? <><Loader2 className="size-4 animate-spin" aria-hidden /> Verifying…</> :
          <>Verify code <ArrowRight className="size-4" aria-hidden /></>}
      </Button>
      {!cancel && <p className="text-sm text-muted-foreground">
        No device available? Contact AgentFlow support for help verifying your identity.
      </p>}
      <Button type="button" variant="outline" className="h-11 w-full" disabled={busy}
        onClick={onCancel}>{cancel ? "Cancel" : "Sign out"}</Button>
    </form>
  );
}
