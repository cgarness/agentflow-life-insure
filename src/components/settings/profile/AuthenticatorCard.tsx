import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { AuthenticatorSetup } from "@/components/auth/AuthenticatorSetup";
import { AuthenticatorChallenge } from "@/components/auth/AuthenticatorChallenge";
import { readVerification, removeAuthenticator, type Authenticator, type Verification } from "@/lib/accountVerification";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function AuthenticatorCard() {
  const { user, realProfile, isImpersonating } = useAuth();
  if (!user || realProfile?.id !== user.id || realProfile.is_super_admin !== true || isImpersonating) return null;
  return <DeviceSettings key={user.id} actorId={user.id} />;
}

type Action = { kind: "add" | "setup" } | { kind: "remove"; device: Authenticator };

function DeviceSettings({ actorId }: { actorId: string }) {
  const [status, setStatus] = useState<Verification | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [removing, setRemoving] = useState(false);
  const [notice, setNotice] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const active = useRef(true);
  const busy = useRef(false);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (restoreFocus.current && addButton.current && !addButton.current.disabled) {
      addButton.current.focus();
      restoreFocus.current = false;
    }
  }, [action, status, removing]);

  useEffect(() => {
    active.current = true;
    let current = true;
    readVerification(actorId).then(result => {
      if (!current) return;
      if (result.owner && result.step === "ready" && result.devices.length > 0) setStatus(result);
      else setError("Sign in again to verify your account before managing authenticators.");
    }).catch(() => {
      if (current) setError("Could not load your authenticators. Try again.");
    });
    return () => { current = false; active.current = false; };
  }, [actorId, refresh]);

  const cancel = () => {
    restoreFocus.current = true;
    setAction(null);
  };

  const reload = (message = "") => {
    cancel();
    setError("");
    setStatus(null);
    setNotice(message);
    setRefresh(n => n + 1);
  };

  const remove = async (id: string) => {
    if (!active.current || !status || busy.current || status.devices.length < 2) return;
    busy.current = true;
    setRemoving(true);
    setAction(null);
    try {
      await removeAuthenticator(actorId, id);
      reload("Authenticator removed.");
    } catch {
      setStatus(null);
      setError("Could not confirm the removal. Reload the device list before trying again.");
    } finally {
      setRemoving(false);
      busy.current = false;
    }
  };

  const lastDevice = status?.devices.length === 1;
  const retiring = action?.kind === "remove" ? action.device : null;

  return (
    <Card className="rounded-lg">
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 p-4 sm:p-6">
        <CardTitle className="flex items-center gap-2 text-lg">
          <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
          Two-factor authentication
        </CardTitle>
        {status && <Badge variant="success">On</Badge>}
      </CardHeader>
      <CardContent className="space-y-4 px-4 text-sm sm:px-6" aria-busy={removing}>
        {error ? (
          <div className="space-y-3">
            <p role="alert" className="text-badge-error-text">{error}</p>
            <Button type="button" variant="outline" onClick={() => reload()}>Reload devices</Button>
          </div>
        ) : !status ? (
          <p role="status">Checking your authenticators…</p>
        ) : (
          <>
            <p className="text-muted-foreground">
              Your Super Admin account requires two-factor authentication. Keep a backup on a separate device.
            </p>
            {notice && <p role="status">{notice}</p>}
            <ul className="divide-y rounded-lg border px-3" aria-label="Verified authenticators">
              {status.devices.map(device => (
                <li key={device.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0 break-words font-medium">{device.name}</span>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button type="button" variant="outline" aria-label={`Remove ${device.name}`}
                        disabled={lastDevice || !!action || removing} className="h-11 shrink-0 sm:h-10">
                        Remove
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="w-[calc(100%-2rem)] rounded-lg">
                      <AlertDialogHeader>
                        <AlertDialogTitle className="break-words">Remove {device.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          {status.devices.length === 2 && (
                            <span className="mb-2 block font-medium text-foreground">
                              You’ll have only one authenticator left. Losing access to it could lock you out.
                            </span>
                          )}
                          Verify another authenticator to finish removing this device.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={() => { setNotice(""); setAction({ kind: "remove", device }); }}>
                          Confirm removal
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </li>
              ))}
            </ul>
            {lastDevice && <p className="text-muted-foreground">Verify another device before removing this one.</p>}
            {removing ? <p role="status">Removing authenticator…</p> : action?.kind === "setup" ? (
              <AuthenticatorSetup actorId={actorId} onCancel={cancel}
                onVerified={() => reload("Authenticator verified.")} />
            ) : action ? (
              <>
                <p>{retiring ? `Verify with another device to remove ${retiring.name}.` : "Verify before adding a device."}</p>
                <AuthenticatorChallenge purpose="settings" actorId={actorId} onCancel={cancel}
                  devices={status.devices.filter(device => device.id !== retiring?.id)}
                  onVerified={() => {
                    if (retiring) void remove(retiring.id);
                    else setAction({ kind: "setup" });
                  }} />
              </>
            ) : (
              <Button type="button" ref={addButton} className="h-11 sm:h-10"
                onClick={() => { setAction({ kind: "add" }); setNotice(""); }}>
                Add authenticator
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
