# Dialer ring-timeout redial repair

## Scope and baseline

Chris reported that agents cannot redial the same lead after its ring timeout. This bug report authorizes isolated diagnosis, implementation and verification. Production release remains a separate decision after a concrete candidate is ready.

Verified base and primary production frontend: `ecfca49f153db7a47b848a33f804145da44bc09c`. Primary Vercel deployment: `dpl_2CqQRqWohtkewXNXTBjpNCCUR3T7`. Review branch: `fix/dialer-ring-timeout-redial`. Read AGENTS.md, the applicable AGENT_RULES.md contracts, VISION.md, latest WORK_LOG.md and the design standard. The older open Automations and communications-agreement PRs are not bases for this fix.

## Diagnosis to verify

The provider's ordinary timeout path releases its execution guard. DialerPage, however, unconditionally sends unanswered calls through the automatic save-and-advance flow. That releases shared-campaign locks and leaves the lead even when Auto Dial is off. The failed-save path retains a system-selected No Answer outcome and blocks new calls until it is saved. Reproduce the successful timeout path before changing application code; preserve the latter pending/error protection.

## Intended behavior

- With Auto Dial off or paused, an unanswered timeout records its canonical No Answer outcome once and retains the selected lead and its confirmed shared-campaign lock. After the save completes, a deliberate click starts a fresh attempt to that lead.
- Active Auto Dial continues its existing confirmed-save/advance behavior. An explicit No Answer disposition continues to mean save and advance.
- Block calls while the previous save is pending or unconfirmed; retain failed outcomes for retry. Keep draft contents, DNC/contact eligibility, call readiness and confirmed queue ownership checks.
- A delayed timer from a finished attempt must not dispose or move a newer attempt or another campaign visit. Answered and inbound calls retain their existing paths.
- Do not change Twilio/provider configuration, backend functions, migrations, live settings or production records.

## Exact intended files before edits

1. `src/pages/DialerPage.tsx` — distinguish automatic queue advance from timeout completion that retains the current lead; preserve canonical persistence and action ownership.
2. `src/pages/__tests__/dialerRingTimeout.test.tsx` — mounted real-page timeout and redial regressions, with synthetic service/voice boundaries.
3. `vercel.json` — exclude this exact review branch from automatic deployment.
4. `implementation_plan.md` — point to this bounded plan.
5. `WORK_LOG.md` — newest-first implementation and verification evidence.
6. `AGENT_RULES.md` — only the newly established post-timeout manual-call invariant.
7. This plan and adjacent `verification.md` — actual findings, command results and release state.

### Verification-driven amendment

The exact same-lead disabled-Call sequence is reproduced when Save Only commits an outcome before a deferred No Answer timer fires: the late timer attempts to overwrite the immutable receipt, then marks its automatic outcome as an unsaved draft. Guard completed receipts as well as call/visit ownership. Closed scheduler fields from a previous lead must not count as active user drafts.

Add `src/components/dialer/DialerActions.tsx` before editing: disable the existing outcome editor during canonical persistence, preserving its layout, so users cannot create a newer draft for a call whose immutable receipt is being committed. Guard keyboard outcome selection while that save is pending. This is a frontend interaction correction; no receipt or backend rules change.

Amend this list before any additional file becomes necessary. Preserve unrelated source and pending work.

## Verification

First prove the manual timeout regression on unchanged base application code. Mount the actual DialerPage and drive an outgoing ringing call through the configured timeout, confirmed canonical persistence and a second click for the same contact. Cover Personal and Team/Open, a pending save, failed save and retry, active Auto Dial progression, explicit No Answer, drafts, delayed callbacks and answered-call protection as applicable to changed code. Use fresh attempt IDs and verify one dispatch per click.

Run the existing dialer/provider/queue/disposition/Quick Call regression selection, root `npx tsc --noEmit`, actual application TypeScript compared with exact base, changed-file lint, production build and `git diff --check`. Record inherited test/type findings separately. No real customer calls or production writes are part of verification. Prepare a reviewable draft PR, inspect its required checks and record the exact head before requesting production release approval.

## Status

Implementation and local verification complete. The mounted regressions prove the successful manual-timeout correction and the deferred-timeout-after-Save-Only disabled-button repair. See verification.md for results and limits. Preparing draft review; production approval pending.
