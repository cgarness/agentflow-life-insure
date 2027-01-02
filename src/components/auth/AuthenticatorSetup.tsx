import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthenticatorEnrollmentClosed, beginAuthenticator, cancelEnrollment } from "@/lib/accountVerification";
import { AuthenticatorChallenge } from "./AuthenticatorChallenge";

type Props = { actorId: string; onVerified: () => void; onCancel: () => void };
type Pending = Awaited<ReturnType<typeof beginAuthenticator>>;

export function AuthenticatorSetup({ actorId, onVerified, onCancel }: Props) {
  const id = useId();
  const [label, setLabel] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState("");
  const [enrollmentClosed, setEnrollmentClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useRef(true);
  const lock = useRef(false);
  const pendingId = useRef<string>();
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      const factor = pendingId.current;
      if (factor) void cancelEnrollment(actorId, factor).catch(() => undefined);
    };
  }, [actorId]);

  async function start(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    const parsed = z.string().trim().min(1).max(48).safeParse(label);
    if (!parsed.success) {
      setError("Use a device name with 1 to 48 characters.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const device = await beginAuthenticator(actorId, parsed.data);
      if (!active.current) {
        await cancelEnrollment(actorId, device.id);
        return;
      }
      pendingId.current = device.id;
      setPending(device);
    } catch (reason) {
      if (reason instanceof AuthenticatorEnrollmentClosed) setEnrollmentClosed(true);
      else setError("Setup couldn’t start. Try a different device name or retry.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function cancel() {
    if (!pending || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await cancelEnrollment(actorId, pending.id);
      pendingId.current = undefined;
      setPending(null);
      onCancel();
    } catch {
      setError("Couldn’t cancel setup. Try again.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  if (enrollmentClosed) return (
    <div className="space-y-4">
      <p role="alert" className="text-sm">
        Adding authenticators is currently turned off. Contact AgentFlow support to arrange setup.
      </p>
      <Button type="button" className="h-11 w-full" variant="outline" onClick={onCancel}>Cancel</Button>
    </div>
  );

  if (!pending) return (
    <form className="space-y-4" onSubmit={start} noValidate>
      <p className="text-sm text-muted-foreground">Give this authenticator a name you’ll recognize when signing in.</p>
      <div className="space-y-2">
        <Label htmlFor={id}>Device name</Label>
        <Input id={id} autoComplete="off" maxLength={48} placeholder="My phone" value={label}
          className="h-11 text-base sm:text-sm" disabled={busy} aria-invalid={!!error}
          aria-describedby={id + "-error"} onChange={e => { setLabel(e.target.value); setError(""); }} />
        <p id={id + "-error"} role="alert" className="text-sm text-badge-error-text empty:hidden">{error}</p>
      </div>
      <Button type="submit" className="h-11 w-full" disabled={busy}>{busy ? "Preparing…" : "Set up authenticator"}</Button>
      <Button type="button" className="h-11 w-full" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>
    </form>
  );

  const svg = pending.qr.replace(/^data:image\/svg\+xml;utf-8,/, "");
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Scan this QR code in your authenticator app, then enter the six-digit code it shows.</p>
      {svg.startsWith("<") && <img alt="Authenticator setup QR code" className="mx-auto size-48 rounded-lg bg-white p-2"
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />}
      <details className="text-sm">
        <summary className="cursor-pointer font-medium underline">Enter key manually</summary>
        <p className="mt-2 text-muted-foreground">Keep this setup key private.</p>
        <code className="mt-1 block select-all break-all rounded-md bg-muted p-3">{pending.secret}</code>
      </details>
      {error && <p role="alert" className="text-sm text-badge-error-text">{error}</p>}
      {busy ? <p role="status">Canceling…</p> : (
        <AuthenticatorChallenge actorId={actorId} devices={[{ id: pending.id, name: pending.name }]} enrolling
          onVerified={() => { pendingId.current = undefined; setPending(null); onVerified(); }}
          onCancel={() => void cancel()} />
      )}
    </div>
  );
}
