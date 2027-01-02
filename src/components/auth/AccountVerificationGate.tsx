import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { sessionKey } from "@/hooks/useAutomationSession";
import { readVerification, VerificationTemporarilyUnavailable, type Verification } from "@/lib/accountVerification";
import { Button } from "@/components/ui/button";
import AuthShell from "./AuthShell";
import AuthStatusState from "./AuthStatusState";
import { AuthenticatorChallenge } from "./AuthenticatorChallenge";
import { AuthenticatorSetup } from "./AuthenticatorSetup";

type Props = { children: ReactNode; recovery?: boolean };

function Waiting() {
  return <AuthShell><AuthStatusState title="Checking your account" icon={Loader2} spin live /></AuthShell>;
}

export function AccountVerificationGate({ children, recovery = false }: Props) {
  const { session, user, isLoading, logout } = useAuth();
  const bound = useRef<string>();
  if (isLoading) return <Waiting />;
  const key = sessionKey(session?.access_token);
  const usable = session && user && user.id === session.user.id && key && key !== session.access_token;
  const identity = usable ? JSON.stringify([user.id, key, user.app_metadata?.organization_id]) : undefined;
  // A reset belongs to the login that opened it, including through a successful challenge.
  if (recovery && !bound.current && identity) bound.current = identity;
  if (!usable || (recovery && identity !== bound.current)) {
    if (!recovery && !session) return <Navigate to="/login" replace />;
    return (
      <AuthShell>
        <AuthStatusState icon={ShieldCheck} title={recovery ? "Invalid reset link" : "Sign in again"}
          description={recovery ? "This link is invalid or has expired." : "We couldn’t verify this session."}>
          {recovery ? (
            <Link to="/forgot-password" state={{ requestNewReset: true }} className="underline">
              Request a new reset link
            </Link>
          ) : (
            <Button type="button" onClick={() => void logout().catch(() => undefined)}>Sign out</Button>
          )}
        </AuthStatusState>
      </AuthShell>
    );
  }
  return <CheckAccount key={identity} actorId={user.id} recovery={recovery}>{children}</CheckAccount>;
}

function CheckAccount({ actorId, children, recovery }: Props & { actorId: string }) {
  const { logout, session } = useAuth();
  // A reset always needs a code in this flow, even on an already verified login.
  const [recoveryVerified, setRecoveryVerified] = useState(false);
  const [retry, setRetry] = useState(0);
  const [attempt, setAttempt] = useState<{ credential: string; retry: number; result: Verification | null; paused?: boolean }>();
  const token = session?.access_token;

  useEffect(() => {
    if (!token) return;
    let active = true;
    const finish = (result: Verification | null, temporary = false) => {
      if (!active) return;
      setAttempt(previous => {
        if (temporary && previous?.result?.step === "ready") {
          return { credential: token, retry, result: previous.result, paused: true };
        }
        return { credential: token, retry, result };
      });
    };
    readVerification(actorId, token).then(
      result => finish(result),
      reason => finish(null, reason instanceof VerificationTemporarilyUnavailable),
    );
    return () => { active = false; };
  }, [actorId, token, retry]);

  const recheck = () => setRetry(i => i + 1);
  const exit = () => void logout().catch(() => recheck());
  const result = attempt?.result;
  const pending = !attempt || attempt.credential !== token || retry !== attempt.retry;
  const freshRecoveryCode = recovery && result?.owner && !recoveryVerified && result.step === "ready";
  if (result?.step === "ready" && !freshRecoveryCode) {
    // Preserve the existing CRM tree (especially live calls) during token rotation for
    // this same actor and login. A new login gets an entirely new boundary above.
    const paused = pending || !!attempt.paused;
    return <>
      {pending ? <Waiting /> : attempt.paused && (
        <AuthShell>
          <AuthStatusState icon={ShieldCheck} title="Connection interrupted" live
            description="Try again to verify your account and return to your workspace.">
            <Button type="button" className="h-11 w-full" onClick={recheck}>Try again</Button>
            <Button type="button" className="h-11 w-full" variant="outline" onClick={exit}>Sign out</Button>
          </AuthStatusState>
        </AuthShell>
      )}
      <div className={paused ? "hidden" : "contents"} hidden={paused}>{children}</div>
    </>;
  }
  if (pending) return <Waiting />;
  const setup = result?.step === "setup" && !recovery;
  const challenge = freshRecoveryCode || result?.step === "challenge";
  return (
    <AuthShell>
      <div className="space-y-5">
        <ShieldCheck className="size-9 text-primary" aria-hidden />
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {setup ? "Protect your account" : challenge ? "Verify your identity" : "Verification needed"}
        </h1>
        {setup ? <>
          <p className="text-sm text-muted-foreground">
            Your Super Admin account needs an authenticator. After setup, add a backup device in My Profile.
          </p>
          <AuthenticatorSetup actorId={actorId} onVerified={recheck} onCancel={exit} />
        </> : challenge && result ? <>
          <p className="text-sm text-muted-foreground">
            {recovery ? "Verify before choosing a new password." : "Use Google Authenticator to finish signing in."}
          </p>
          <AuthenticatorChallenge actorId={actorId} devices={result.devices} purpose={recovery ? "recovery" : "sign-in"}
            onVerified={() => { if (recovery) setRecoveryVerified(true); recheck(); }} onCancel={exit} />
        </> : <>
          <p role="alert" className="text-sm text-muted-foreground">
            {result ? "No usable authenticator is available for this sign-in. Contact AgentFlow support for help verifying your identity."
              : "We couldn’t verify your account. Check your connection and try again."}
          </p>
          <Button type="button" className="h-11 w-full" onClick={recheck}>Try again</Button>
          <Button type="button" className="h-11 w-full" variant="outline" onClick={exit}>Sign out</Button>
        </>}
      </div>
    </AuthShell>
  );
}
