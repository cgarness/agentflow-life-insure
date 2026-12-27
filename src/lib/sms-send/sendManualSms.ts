import {
  classifySmsResponse,
  FIRST_CONTACT_REJECTED,
  matchCanonicalRow,
  noResponse,
  notStarted,
  type SmsSendOutcome,
} from "./smsSendResult";
import {
  SLOW_AFTER_MS,
  type BeginInput,
  type BeginRefusal,
  type PendingSmsRecord,
  type PendingSmsStore,
  type SmsIdentityScope,
  type SmsSnapshot,
} from "./pendingSmsStore";

/**
 * The one manual-SMS send path shared by Conversations, the contact record and the dialer.
 *
 * `submit` is synchronous: it creates the pending record, clears the originating composer and
 * returns before anything is awaited, so the bubble paints on the next frame. The request then runs
 * in the background: session → authority re-check → exactly one POST (never retried) → exact
 * classification → targeted read of the saved row.
 */

export type ManualSmsRequestBody = {
  request_id: string;
  actor_id: string;
  organization_id: string;
  view_as: false;
  to: string;
  from?: string;
  expected_sender_id?: string;
  contact_id: string;
  contact_type: string;
  lead_id?: string;
} & (
  | { manual_v2: { body: string; first_use?: never }; override_sender_id?: string }
  | { manual_v2: { body?: never; first_use: { sender_id: string; generation: number; body: string } }; override_sender_id?: never }
);

export interface SmsDraftOrigin {
  /** The composer's draft sink; without one the text is never restored automatically. */
  sinkId: string | null;
  /** Clears the composer for this send; returns its draft revision after clearing. */
  clear: () => number;
}

export interface SubmitInput extends BeginInput {
  origin?: SmsDraftOrigin | null;
}

export type SubmitRefusal = BeginRefusal | "offline";
export type SubmitResult = { ok: true; localId: string } | { ok: false; refusal: SubmitRefusal };

export interface ManualSmsSenderDeps {
  store: PendingSmsStore;
  getSession: () => Promise<{ accessToken: string; userId: string } | null>;
  checkAccess: (scope: SmsIdentityScope) => Promise<boolean>;
  post: (body: ManualSmsRequestBody, accessToken: string, signal: AbortSignal) => Promise<{ status: number; text: string }>;
  /** One `messages` row by id within the organization, or null; throws on a failed read. */
  readRow: (messageId: string, organizationId: string) => Promise<unknown>;
  notify: { error: (message: string) => void; warning: (message: string) => void };
  now?: () => number;
  schedule?: (run: () => void, ms: number) => () => void;
  isOnline?: () => boolean;
  /** Optional timing marks; never receives a body, phone number or token. */
  mark?: (localId: string, phase: string) => void;
  /** Offsets from acceptance at which the saved row is read. */
  reconcileAtMs?: readonly number[];
}

export const REFUSAL_MESSAGES: Readonly<Record<Exclude<SubmitRefusal, "in_flight">, string>> = Object.freeze({
  offline: "You're offline. The text was not sent.",
  authority: "Couldn't confirm your account. The text was not sent.",
  view_as: "View As is read-only — you can't send messages as another user.",
  duplicate_unresolved: "This text has an earlier attempt. Check its history before sending anything else.",
  capacity: "Too many unresolved texts in this tab. The text was not sent.",
});

const DEFAULT_RECONCILE_AT_MS = [0, 2_000, 10_000] as const;

function defaultSchedule(run: () => void, ms: number) {
  const handle = setTimeout(run, ms);
  return () => clearTimeout(handle);
}

export function manualSmsRequestBody(s: SmsSnapshot): ManualSmsRequestBody {
  // Do not upgrade a pending legacy attempt. Its provider outcome may be unknown.
  if (s.requestId[14] !== "8") throw new Error("Review the original text before sending.");
  const common = {
    request_id: s.requestId,
    actor_id: s.actorId,
    organization_id: s.organizationId,
    view_as: false as const,
    to: s.to,
    ...(s.senderPreference ? { from: s.senderPreference } : {}),
    ...(s.expectedSenderId ? { expected_sender_id: s.expectedSenderId } : {}),
    contact_id: s.contactId,
    contact_type: s.contactType,
    ...(s.contactType === "lead" ? { lead_id: s.contactId } : {}),
  };
  // A prior endpoint must see neither top-level form of the message.
  if (s.firstUse) {
    const first_use = { sender_id: s.firstUse.senderId, generation: s.firstUse.generation, body: s.body };
    return { ...common, manual_v2: { first_use } };
  }
  return { ...common, manual_v2: { body: s.body }, ...(s.overrideSenderId ? { override_sender_id: s.overrideSenderId } : {}) };
}

export function createManualSmsSender(deps: ManualSmsSenderDeps) {
  const { store, notify } = deps;
  const now = deps.now ?? (() => Date.now());
  const schedule = deps.schedule ?? defaultSchedule;
  const isOnline = deps.isOnline ?? (() => typeof navigator === "undefined" || navigator.onLine !== false);
  const mark = deps.mark ?? (() => {});
  const reconcileAt = deps.reconcileAtMs ?? DEFAULT_RECONCILE_AT_MS;
  const sleep = (ms: number) => new Promise<void>((resolve) => schedule(resolve, ms));

  /** Off-screen outcomes name the contact so they are never read as the open contact's. */
  const describe = (r: PendingSmsRecord, verdict: string) => {
    const message = r.message ?? verdict;
    const label = r.snapshot.contactLabel;
    return store.isScopeMounted(r.scopeKey) || !label ? message : `Text to ${label} ${verdict}: ${message}`;
  };

  /** Pass only scope fields. An outdated check can neither grant access nor revoke a later attempt. */
  async function check(record: PendingSmsRecord): Promise<boolean> {
    if (!store.isAuthorityCurrent(record)) return false;
    const { organizationId, actorId, viewerId, contactType, contactId } = record.snapshot;
    try {
      return await deps.checkAccess({ organizationId, actorId, viewerId, contactType, contactId }) === true;
    } catch {
      return false;
    }
  }

  function permitted(record: PendingSmsRecord, allowed: boolean | "deadline", outcome?: SmsSendOutcome) {
    if (!store.isAuthorityCurrent(record)) return false;
    if (allowed === true) return true;
    store.invalidateScope(record.scopeKey, allowed === "deadline" ? "deadline" : "authority",
      outcome && { attemptId: record.attemptId, state: outcome.state });
    return false;
  }

  // A POST can consume the whole 60 seconds. Any later disclosure still needs a fresh
  // permission check. Bound that separate read so a failed check cannot strand an attempt.
  async function verify(record: PendingSmsRecord) {
    let cancel!: () => void;
    const limit = new Promise<false>((resolve) => {
      cancel = schedule(() => resolve(false), SLOW_AFTER_MS);
    });
    try {
      return await Promise.race([check(record), limit]);
    } finally {
      cancel();
    }
  }

  async function reconcile(localId: string) {
    const acceptedAt = now();
    for (const at of reconcileAt) {
      const wait = acceptedAt + at - now();
      if (wait > 0) await sleep(wait);
      const r = store.get(localId);
      // Observing a saved ID on one screen does not reconcile the other two.
      if (!r || r.state !== "accepted" || !r.receipt || r.canonical || !permitted(r, await verify(r))) return;
      const seq = store.nextReadSeq();
      let raw: unknown;
      try {
        raw = await deps.readRow(r.receipt.messageId, r.snapshot.organizationId);
      } catch {
        // A failed read never turns an accepted send into a failure; the next offset retries it.
      }
      if (!permitted(r, await verify(r))) return;
      if (raw == null) continue;
      const row = matchCanonicalRow(raw, {
        messageId: r.receipt.messageId,
        providerMessageId: r.receipt.providerMessageId,
        organizationId: r.snapshot.organizationId,
        contactType: r.snapshot.contactType,
        contactId: r.snapshot.contactId,
        actorId: r.snapshot.actorId,
      });
      if (row) {
        store.attachCanonical(localId, row, seq);
        mark(localId, "canonical");
      } else {
        store.markReconcile(localId, "mismatch");
        store.emitScope(r.scopeKey, "recovery");
      }
      return;
    }
    const r = store.get(localId);
    if (r && store.isAuthorityCurrent(r) && r.state === "accepted" && !r.canonical) {
      store.markReconcile(localId, "unavailable");
      store.emitScope(r.scopeKey, "recovery");
    }
  }

  function finish(localId: string, attemptId: string, outcome: SmsSendOutcome) {
    const r = store.get(localId);
    if (!r || r.attemptId !== attemptId) return;
    if (r.invalidated) {
      store.settle(localId, attemptId, outcome);
      return;
    }
    if (r.state !== "sending") return;
    if (!store.isAuthorityCurrent(r)) {
      // No receipt, reason from the server, restoration or event survives an authority switch.
      store.settle(localId, attemptId, r.dispatched && outcome.state !== "not_sent"
        ? noResponse("transport") : notStarted("authority"));
      return;
    }
    const next = store.settle(localId, attemptId, outcome);
    if (!next || !store.isAuthorityCurrent(next)) return;
    mark(localId, "settled");
    if (next.state === "accepted") {
      store.emitScope(next.scopeKey, "accepted");
      void reconcile(localId);
      return;
    }
    if (next.state === "not_sent") {
      store.tryRestore(localId);
      if (next.snapshot.firstUse && next.code === FIRST_CONTACT_REJECTED) store.emitScope(next.scopeKey, "recovery");
      notify.error(describe(next, "not sent"));
    } else if (next.state === "uncertain") {
      notify.error(describe(next, "not confirmed"));
      store.emitScope(next.scopeKey, "recovery");
    } else {
      notify.warning(describe(next, "accepted, history not saved"));
      store.emitScope(next.scopeKey, "recovery");
    }
  }

  async function run(localId: string, attemptId: string) {
    const record = store.get(localId);
    if (!record) return;
    const controller = new AbortController();
    let deadlineReached = false;
    let reachDeadline!: () => void;
    const deadline = new Promise<"deadline">((resolve) => {
      reachDeadline = () => resolve("deadline");
    });
    const cancelSlow = schedule(() => store.markSlow(localId, attemptId), SLOW_AFTER_MS);
    const cancelDeadline = schedule(() => {
      deadlineReached = true;
      controller.abort();
      reachDeadline();
    }, Math.max(0, record.deadlineAt - now()));

    try {
      const session = await Promise.race([
        Promise.resolve().then(deps.getSession).catch(() => null),
        deadline,
      ]);
      if (!store.isAuthorityCurrent(record)) return finish(localId, attemptId, notStarted("authority"));
      if (session === "deadline" || !session || session.userId !== record.snapshot.actorId) {
        store.invalidateScope(record.scopeKey, session === "deadline" ? "deadline" : session ? "authority" : "session");
        return;
      }
      const allowed = await Promise.race([check(record), deadline]);
      if (!permitted(record, allowed)) return finish(localId, attemptId, notStarted("authority"));
      // The permission read can take time. Recheck all dispatch conditions after it.
      const block = store.dispatchBlock(localId, attemptId, session.userId);
      if (block === "stale") return;
      if (block) return finish(localId, attemptId, notStarted(block));

      store.markDispatched(localId, attemptId);
      mark(localId, "dispatch");
      if (!store.isAuthorityCurrent(record)) return finish(localId, attemptId, notStarted("authority"));
      let outcome: SmsSendOutcome;
      try {
        const response = await Promise.race([
          deps.post(manualSmsRequestBody(record.snapshot), session.accessToken, controller.signal), deadline,
        ]);
        if (response === "deadline" || deadlineReached) outcome = noResponse("deadline");
        else {
          mark(localId, "response");
          outcome = classifySmsResponse(response.status, response.text, !!record.snapshot.firstUse);
        }
      } catch {
        // Aborting the browser request does not prove the server stopped: never "not sent".
        outcome = noResponse(deadlineReached ? "deadline" : "transport");
      }
      cancelDeadline();
      if (store.isAuthorityCurrent(record)) {
        // A changed destination or conversion still requires a fresh check for the original
        // contact. Only explicit authorization refusals invalidate without consulting it.
        const denied = outcome.state === "not_sent" && ((outcome.code === null && outcome.message === "Unauthorized") ||
          ["ACTOR", "CONTACT_SCOPE", "SEND_SCOPE"].includes(outcome.code ?? ""));
        permitted(record, !denied && await verify(record), outcome);
      }
      finish(localId, attemptId, outcome);
    } finally {
      cancelSlow();
      cancelDeadline();
    }
  }

  return {
    async editIntoComposer(localId: string, sinkId: string | null): Promise<boolean> {
      const r = store.get(localId);
      if (!sinkId || !r || r.hidden || r.state !== "not_sent" || r.uncertainty) return false;
      if (!permitted(r, await verify(r)) || store.get(localId)?.hidden) return false;
      return store.editIntoComposer(localId, sinkId);
    },

    submit(input: SubmitInput): SubmitResult {
      if (!isOnline()) {
        notify.error(REFUSAL_MESSAGES.offline);
        return { ok: false, refusal: "offline" };
      }
      const begun = store.begin(input);
      // `in`, not `!begun.ok`: this project compiles without strict mode, which cannot narrow on it.
      if ("refusal" in begun) {
        // A second click while this contact's text is in flight is answered by the pending bubble.
        if (begun.refusal !== "in_flight") notify.error(REFUSAL_MESSAGES[begun.refusal]);
        return { ok: false, refusal: begun.refusal };
      }
      const { localId, attemptId } = begun.record;
      mark(localId, "pending");
      if (input.origin) {
        const revision = input.origin.clear();
        if (input.origin.sinkId) store.setOrigin(localId, input.origin.sinkId, revision);
      }
      void run(localId, attemptId);
      return { ok: true, localId };
    },
  };
}

export type ManualSmsSender = ReturnType<typeof createManualSmsSender>;
