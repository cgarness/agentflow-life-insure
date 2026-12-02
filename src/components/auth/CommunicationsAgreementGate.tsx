import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { sessionKey } from "@/hooks/useAutomationSession";
import { acceptAgreement, getAgreement, AgreementTemporarilyUnavailable, InactiveCommunicationsAccount, type CommunicationsAgreement } from "@/lib/communicationsAgreement";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import Logo from "@/components/shared/Logo";
import OnboardingLoadingState from "@/components/onboarding/OnboardingLoadingState";

const confirmation = z.object({ agreed: z.literal(true) });
type Content = { children: (status: CommunicationsAgreement) => ReactNode };

export function CommunicationsAgreementGate({ children }: Content) {
  const { session, user, isLoading } = useAuth();
  if (isLoading) return <OnboardingLoadingState />;
  if (!session || !user || user.id !== session.user.id) return <Navigate to="/login" replace />;
  // A rotated token in the same session must not tear down a live call. A new login or
  // organization immediately discards the entire previous gate and its protected query cache.
  const key = JSON.stringify([user.id, sessionKey(session.access_token), user.app_metadata?.organization_id]);
  return <AgreementForSession key={key} actor={user.id} token={session.access_token}>{children}</AgreementForSession>;
}

function AgreementForSession({ actor, token, children }: Content & { actor: string; token: string }) {
  const { logout, session } = useAuth();
  const [status, setStatus] = useState<CommunicationsAgreement | null>(null);
  const [error, setError] = useState("");
  const [checkingAgreement, setCheckingAgreement] = useState(false);
  const [checkedOrganization, setCheckedOrganization] = useState<string | null>(null);
  const checked = !!status && checkedOrganization === status.organization_id;
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const request = useRef(0);

  const check = useCallback(async () => {
    if (busy.current) return;
    const id = ++request.current;
    setCheckingAgreement(true);
    try {
      const row = await getAgreement(actor);
      if (id !== request.current) return;
      setStatus(row);
      setCheckedOrganization(previous => previous === row.organization_id ? previous : null);
      setError("");
    } catch (reason) {
      if (id !== request.current) return;
      if (reason instanceof InactiveCommunicationsAccount) {
        await logout().catch(() => undefined);
        return;
      }
      // Preserve an already-verified live call on a temporary background transport failure.
      // First entry, changed identity, explicit denial and incompatible receipts stay closed.
      setStatus(previous => reason instanceof AgreementTemporarilyUnavailable && previous?.accepted ? previous : null);
      setCheckedOrganization(null);
      setError("We couldn’t verify your agreement. Check your connection and try again.");
    } finally {
      if (id === request.current) setCheckingAgreement(false);
    }
  }, [actor, logout]);

  useEffect(() => {
    void check();
    const recheck = () => { if (!document.hidden) void check(); };
    window.addEventListener("focus", recheck);
    window.addEventListener("pageshow", recheck);
    return () => {
      window.removeEventListener("focus", recheck);
      window.removeEventListener("pageshow", recheck);
    };
  }, [token, check]);

  useLayoutEffect(() => () => { request.current++; }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!status || busy.current || !confirmation.safeParse({ agreed: checked }).success) return;
    const id = ++request.current;
    busy.current = true;
    setCheckingAgreement(false);
    setSubmitting(true);
    setError("");
    try {
      const saved = await acceptAgreement(status);
      if (id === request.current) setStatus(saved);
    } catch {
      if (id === request.current) {
        // A stale version or a reassignment requires a fresh read and an unchecked form.
        setStatus(null);
        setCheckedOrganization(null);
        setError("We couldn’t confirm your acceptance. Check the current agreement and try again.");
      }
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  if (status?.accepted) {
    const claimedOrganization = session?.user.app_metadata?.organization_id;
    if (status.refresh_required || (claimedOrganization && claimedOrganization !== status.organization_id)) {
      return <RefreshAgencySession key={status.organization_id} recheck={check} checkingAgreement={checkingAgreement} />;
    }
    return <>{children(status)}</>;
  }
  if (!status && (!error || checkingAgreement)) return <OnboardingLoadingState onSignOut={logout} />;
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-8 text-foreground">
      <section aria-labelledby="agreement-heading" className="w-full max-w-xl space-y-6 rounded-lg border bg-card p-5 text-card-foreground sm:p-8">
        <Logo />
        <h1 id="agreement-heading" className="text-2xl font-semibold tracking-tight">Communications agreement</h1>
        {error && <p role="alert" className="text-sm text-badge-error-text">{error}</p>}
        {status && (
          <form onSubmit={submit} className="space-y-5">
            <div className="flex items-start gap-3">
              <Checkbox id="communications-agreement" checked={checked} disabled={submitting}
                className="mt-1 h-5 w-5" onCheckedChange={(value) => setCheckedOrganization(value === true ? status.organization_id : null)} />
              <label htmlFor="communications-agreement" className="cursor-pointer text-sm leading-6">{status.terms_text}</label>
            </div>
            <a href="/communications-terms" target="_blank" rel="noopener noreferrer"
              className="inline-block rounded-sm text-sm font-medium underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring">
              Read the full communications terms<span className="sr-only"> (opens in a new tab)</span>
            </a>
            <div><Button type="submit" disabled={!checked || submitting} className="min-h-11 w-full bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700 sm:w-auto">
              {submitting ? "Saving…" : "Continue"}
            </Button></div>
          </form>
        )}
        {!status && <Button type="button" onClick={() => void check()}>Try again</Button>}
        <div className="border-t pt-3">
          <Button variant="ghost" type="button" className="min-h-11" onClick={() => void logout().catch(() => setError("Sign-out could not be confirmed. Please try again."))}>
            Sign out
          </Button>
        </div>
      </section>
    </main>
  );
}


// The agreement RPC uses the real profile even when a new or reassigned user's JWT still
// carries an old agency. Refresh before any CRM provider can query with that stale token.
function RefreshAgencySession({ recheck, checkingAgreement }: { recheck: () => Promise<void>; checkingAgreement: boolean }) {
  const { logout } = useAuth();
  const [refreshing, setRefreshing] = useState(true);
  const attempt = useRef<symbol | null>(null);
  const refresh = useCallback(async () => {
    const id = Symbol();
    attempt.current = id;
    setRefreshing(true);
    try {
      const { error } = await supabase.auth.refreshSession();
      if (!error && id === attempt.current) await recheck();
    } finally {
      if (id === attempt.current) setRefreshing(false);
    }
  }, [recheck]);
  useEffect(() => {
    void refresh().catch(() => undefined);
    return () => { attempt.current = null; };
  }, [refresh]);

  // Focus or token rotation can supersede the read started by refresh().
  if (refreshing || checkingAgreement) return <OnboardingLoadingState onSignOut={logout} />;
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6 text-foreground">
      <div className="space-y-4">
        <p role="status">We couldn’t verify this session for your current agency.</p>
        <Button onClick={() => void refresh().catch(() => undefined)}>Try again</Button>
        <Button variant="ghost" onClick={() => void logout().catch(() => undefined)}>Sign out</Button>
      </div>
    </main>
  );
}
