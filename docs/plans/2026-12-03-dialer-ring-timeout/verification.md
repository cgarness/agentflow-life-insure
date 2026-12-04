# Dialer ring-timeout redial verification

## Result

The frontend candidate repairs two reproduced timeout paths and preserves authoritative save/admission safeguards. Production has not been changed.

Base: `ecfca49f153db7a47b848a33f804145da44bc09c`. Branch: `fix/dialer-ring-timeout-redial`.

## Reproduction and correction

1. **Auto Dial off, ordinary unanswered timeout.** Mounted the real DialerPage with synthetic external boundaries. Before the fix, Personal moved to the second contact; Team and Open Pool requested lock release. All three regression cases failed. The corrected path records No Answer once, updates the membership from the confirmed response, keeps the same contact and shared lock, and permits a fresh deliberate call.
2. **Same lead, disabled Call after a saved outcome.** End a call early, save a nonterminal outcome with Save Only, then allow the original deferred timeout to fire. Both the empty-note and saved-note cases submitted a second, different disposition before the fix. The canonical boundary refused the overwrite with `Disposition already saved with different data`; Call became disabled after it had been enabled. Both regressions failed before adding the completed-receipt guard and pass afterward.
3. **Hidden scheduler state.** A saved appointment followed by Save & Next left inactive scheduler values in page state. The new test completes that transition, calls the next contact, triggers timeout, and successfully redials the same next contact. Only an active outcome/editor counts as an unsaved draft.

The agent's exact production browser session was not captured. These are deterministic reproductions of the affected code paths, including the reported same-lead/disabled-button state, rather than a claim of full historical incident correlation.

## Automated verification

| Check | Result |
| --- | --- |
| New mounted timeout/redial suite | 21 passed |
| New suite plus existing call-gate and appointment-save suites | 77 passed across 3 files |
| Existing dialer/provider/queue/disposition/Quick Call selection, including the new suite | 660 passed across 50 files; exit 0 |
| Root `npx tsc --noEmit` | Passed |
| Actual application TypeScript, compared by diagnostic identity with exact base | 73 on base, 73 on candidate; zero added or removed diagnostics |
| Changed-file ESLint | Zero errors; six existing unused-disable warnings in DialerPage |
| Vite production build | Passed; existing large-chunk notice |
| `git diff --check` | Passed |
| Independent source review | No remaining blocking findings |

The 77 focused cases are included in the broader selection; do not add the counts together. Existing React `act` warnings remain in the wider suites. No unhandled test error or failed assertion remained in the successful broad run. The application is not globally TypeScript-clean.

Commands:

```sh
VITE_SUPABASE_URL=http://127.0.0.1:9 VITE_SUPABASE_ANON_KEY=synthetic_test_only \
  npx --no-install vitest run dialer twilio teamOpen teamCampaign dncCheck \
  useTeamOpen caller-id-selection convertLeadModalPolicyFields leadDisposition \
  outboundPathPinned src/components/layout/__tests__/floatingDialerManualQuickCall.test.tsx \
  --maxWorkers=2 --reporter=dot
npx --no-install vitest run src/pages/__tests__/dialerRingTimeout.test.tsx \
  src/pages/__tests__/dialerCallGate.test.ts src/pages/__tests__/dialerAppointmentSave.test.tsx
npx --no-install tsc --noEmit
npx --no-install tsc -p tsconfig.app.json --noEmit
npx --no-install eslint src/pages/DialerPage.tsx src/components/dialer/DialerActions.tsx \
  src/pages/__tests__/dialerRingTimeout.test.tsx
VITE_SUPABASE_URL=http://127.0.0.1:9 VITE_SUPABASE_ANON_KEY=synthetic_test_only npm run build
git diff --check
```

## Preserved behavior

- Pending, failed and unconfirmed canonical saves cannot start another call. Unknown/refused provider admission does not become No Answer. Once a retry Save is confirmed, deliberate calling resumes.
- Active Auto Dial still advances. The current toggle/pause state is read when a deferred timeout fires.
- Explicit No Answer still saves and advances. A later old timer cannot save it again.
- An answered call is not disconnected by the ring timer.
- Actual notes/outcome drafts survive timeout. The outcome editor and keyboard selection are disabled while persistence is pending; time-picker portals are guarded too.
- Terminal or DNC membership results cannot be redialed. Retry timing still governs automatic queue eligibility, without becoming a lockout for a deliberate permitted repeat.
- Existing provider reentrancy, Voice.js dispatch, caller-ID rules, shared lock authority and webhook-owned duration remain intact.

## Read-only production inspection

The primary deployment served the exact base SHA during inspection. The recent RPC and receipt review found successful saves overall and one conflicting disposition request after a successful manual disposition by the same actor. Its timing is consistent with the reproduced delayed-timeout race, but the failed request log has no call UUID, so exact identity is unproven. A bounded home-agency receipt audit found no malformed required fields or mismatched call/membership IDs. Sensitive operational identifiers remain outside the public repository.

## Release boundary and limitations

This is a frontend-only candidate: no migration, Edge Function, Twilio configuration, live setting or data mutation is required. The review branch is excluded from automatic Vercel deployment. No customer calls were placed. Verification uses the actual mounted page with simulated auth, database and voice boundaries; no authenticated production media or browser walkthrough is claimed.

Production approval is pending. The primary rollback baseline observed was `dpl_2CqQRqWohtkewXNXTBjpNCCUR3T7` on project `agentflow`, serving `www.fflagent.com`, `fflagent.com` and `agentflow-eta.vercel.app`. Refresh current production and PR/check identities before any approved release. Existing sessions should adopt a new frontend only after their calls finish.
