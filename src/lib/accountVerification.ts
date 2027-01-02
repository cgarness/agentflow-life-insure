import { z } from "zod";
import { sessionKey } from "@/hooks/useAutomationSession";
import { supabase } from "@/integrations/supabase/client";

const decision = z.object({
  actor_id: z.string().min(1),
  active: z.literal(true),
  owner: z.boolean(),
  step: z.enum(["ready", "setup", "challenge", "blocked"]),
}).strict();

export type Authenticator = { id: string; name: string };
export type Verification = {
  owner: boolean;
  devices: Authenticator[];
  step: z.infer<typeof decision>["step"];
};

const auth = supabase.auth;
const deviceName = z.string().trim().min(1).max(48);
const verificationCode = z.string().trim().regex(/^\d{6}$/);
const unavailable = () => new Error("Account verification is unavailable.");

export class VerificationTemporarilyUnavailable extends Error {}
export class AuthenticatorEnrollmentClosed extends Error {}

function checkTransport(status?: number) {
  if (status !== undefined && [0, 429, 502, 503, 504].includes(status)) {
    throw new VerificationTemporarilyUnavailable();
  }
}

// The session key binds asynchronous results across token rotation. The database
// authenticates the actor and session on every request, including this self-check.
async function snapshot(actorId: string, expectedToken?: string) {
  const start = await auth.getSession();
  const token = start.data.session?.access_token;
  const login = sessionKey(token);
  if (start.error || !actorId || start.data.session?.user.id !== actorId || !login || login === token ||
      (expectedToken && expectedToken !== token)) throw unavailable();

  // A user's first agreement can still be pending. Never query profiles here.
  const [account, response] = await Promise.all([
    auth.getUser(),
    supabase.rpc("get_my_account_verification"),
  ]);
  if (account.error) checkTransport(account.error.status);
  if (response.error) checkTransport(response.status);
  const user = account.data.user;
  const parsed = decision.safeParse(response.data);
  if (account.error || response.error || user?.id !== actorId || !user.email_confirmed_at ||
      !parsed.success || parsed.data.actor_id !== actorId) throw unavailable();
  const { owner, step } = parsed.data;
  if (!owner && (user.app_metadata.is_super_admin === true || !["ready", "blocked"].includes(step))) {
    throw unavailable();
  }

  const factors = owner ? user.factors ?? [] : [];
  const devices = factors.filter(f => f.status === "verified" && f.factor_type === "totp")
    .map((factor, index) => ({ id: factor.id, name: factor.friendly_name || `Authenticator ${index + 1}` }));
  if (owner) {
    const { data, error } = await auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data || !["aal1", "aal2"].includes(data.currentLevel ?? "")) throw unavailable();
    if (step === "ready" && (data.currentLevel !== "aal2" || !devices.length)) throw unavailable();
    if (step === "challenge" && !devices.length) throw unavailable();
    if (step === "setup") {
      const passwordLogin = data.currentAuthenticationMethods.some(entry =>
        (typeof entry === "string" ? entry : entry.method) === "password");
      if (!passwordLogin || data.currentLevel !== "aal1" || data.nextLevel !== "aal1" ||
          factors.some(f => f.status === "verified")) throw unavailable();
    }
  }
  const end = await auth.getSession();
  if (end.error || end.data.session?.access_token !== token || end.data.session?.user.id !== actorId) {
    throw unavailable();
  }
  return { login, factors, state: { owner, devices, step } };
}

export async function readVerification(actorId: string, expectedToken?: string): Promise<Verification> {
  return (await snapshot(actorId, expectedToken)).state;
}

export async function beginAuthenticator(actorId: string, label: string) {
  const friendlyName = deviceName.parse(label);
  const state = await readVerification(actorId);
  if (!state.owner || (state.step !== "ready" && state.step !== "setup")) throw unavailable();
  const { data, error } = await auth.mfa.enroll({ factorType: "totp", friendlyName, issuer: "AgentFlow" });
  if (error?.code === "mfa_totp_enroll_not_enabled") throw new AuthenticatorEnrollmentClosed();
  if (error || !data?.totp.secret) throw unavailable();
  return { id: data.id, name: friendlyName, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyAuthenticator(actorId: string, factorId: string, input: string, enrolling = false) {
  const code = verificationCode.parse(input);
  const { login, state, factors } = await snapshot(actorId);
  const status = enrolling ? "unverified" : "verified";
  if (!state.owner || state.step === "blocked" || (enrolling && state.step === "challenge") ||
      !factors.some(f => f.id === factorId && f.factor_type === "totp" && f.status === status)) throw unavailable();
  const { data, error } = await auth.mfa.challengeAndVerify({ factorId, code });
  if (error || data.user.id !== actorId) throw unavailable();
  const after = await snapshot(actorId);
  if (after.login !== login || !after.state.owner || after.state.step !== "ready" ||
      !after.state.devices.some(f => f.id === factorId)) throw unavailable();
}

export async function cancelEnrollment(actorId: string, id: string) {
  const { factors, state } = await snapshot(actorId);
  if (!state.owner || !["setup", "ready"].includes(state.step) ||
      !factors.some(f => f.id === id && f.status === "unverified" && f.factor_type === "totp")) return;
  const { error } = await auth.mfa.unenroll({ factorId: id });
  if (error) throw unavailable();
}

export async function removeAuthenticator(actorId: string, id: string) {
  const { state, login } = await snapshot(actorId);
  if (!state.owner || state.step !== "ready" || !state.devices.some(f => f.id === id) ||
      state.devices.length < 2) throw unavailable();
  const { error } = await auth.mfa.unenroll({ factorId: id });
  if (error) throw unavailable();
  const updated = await snapshot(actorId);
  if (login !== updated.login || !updated.state.owner || updated.state.step !== "ready" ||
      updated.state.devices.some(f => f.id === id)) throw unavailable();
}
