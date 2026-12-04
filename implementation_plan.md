## December 3, 2026 — Match the Power Dialer From control to Full Contact View

**Verified for review in PR #551.** The candidate is based on the merged ring-timeout fix. All 716 focused checks passed, as did 12 mounted browser scenarios and eight SMS browser checks. The production build and root TypeScript passed. The explicit application typecheck had the same 73 diagnostics as the base with no additions. See the December 3 From-number entry in WORK_LOG.md for the release scope.

Chris approved the shared header selector, the assigned-number field in lead details, and visit-scoped caller and SMS selection. Base ecfca49f. PR #550 independently changed ring-timeout and redial behavior. The final candidate is based on its verified merge 8309f67b. Preserve its lifecycle and adapt src/pages/__tests__/dialerRingTimeout.test.tsx to the real From contract, including a named-number redial case. Use the saved campaign setting and group, a canonical master lead ID where available, contact-channel readiness and ownership. Preserve unlinked campaign call behavior and staged Team/Open details. Validate with synthetic calls/SMS, including independently assigned channels, manual/automatic selections across queue visits and single-leg provider guards.

Planned files before implementation: src/pages/DialerPage.tsx, src/components/dialer/{LeadCard,ConversationHistory,DialerSmsComposer}.tsx, src/hooks/useContactFromNumber.ts, src/components/contacts/ContactFromNumberControl.tsx, src/contexts/{ContactCallerRoutingContext.ts,TwilioContext.tsx}, src/contexts/__tests__/twilioProviderLifecycle.test.tsx, src/pages/__tests__/dialerAppointmentSave.test.tsx and affected existing dialer browser fixtures. Document any discovered test or helper additions before editing. Update this plan, WORK_LOG.md and the review-branch Vercel exclusion. Run focused tests, npx tsc --noEmit, app TypeScript compared with base, changed-file lint, browser checks and Vite build. No production backend or deployment changes.

Add the campaign-specific From behavior alongside the Full Contact View rule in AGENT_RULES.md. The Reports V2 whole-provider digest in src/pages/__tests__/dialerPageReportsV2Exceptions.test.ts will track the reviewed campaign caller-ID extension. Verify the prior digest, run native provider tests and verify unchanged call lifecycle and telemetry source before updating it. Use src/hooks/useDialerSession.ts to distinguish locally cached campaign rows from the current operator's verified campaign settings before enabling From. Additional focused checks and integration: src/hooks/useContactNumberAffinity.ts, src/hooks/__tests__/useContactFromNumber.test.tsx, src/components/contacts/__tests__/dialerNumberManagement.test.tsx. Additional confirmed fixture/compatibility scope: scripts/sticky-numbers/{browser-entry.tsx,browser-tests.mjs,DialerNumberBrowserFixture.tsx} and src/components/contacts/{ContactNumberControl,ChangeNumberModal}.tsx for the existing channel-specific number actions.

## December 2, 2026 — Phone System directory and navigation redesign

Chris approved the December 2 design proposal. Start with the searchable Numbers directory, then organize the existing tools into Numbers, Call routing, Registration, and Calls & recordings. Preserve every existing destination URL and role/organization guard; make Back/refresh predictable. Use shared theme primitives, a compact mobile section selector and touch-friendly stacked rows. Keep existing purchase/pricing, personal/agency role rules, inbound-only eligibility, local presence, groups, reputation, number management and setup retry operations. Voice and confirmed per-number texting remain distinct. Lead routing with the active path, preserve pending edits when another section saves, and show neutral/unavailable registration states until confirmed. The call review should surface working actions.

Expected files: src/components/settings/PhoneSystem.tsx, src/config/settingsConfig.ts, src/components/settings/SettingsRenderer.tsx (if needed), src/pages/SettingsPage.tsx, src/components/settings/phone/{NumberManagementSection,NumberDirectory,NumberDirectoryDetails,NumberSetupStatus,TrustHubRegistrationPanel,PhoneSystemNavigation}.tsx, src/components/inbounds/InboundsNumberSettings.tsx, src/components/settings/{InboundRoutingManager,CallMonitoring,CallRecordingSettings,NumberReputation}.tsx, src/components/settings/inbound-routing/InboundV2Section.tsx, relevant settings/phone and settings-page regression tests, scripts/tests/phone-number-purchases browser fixture where the changed workflow requires it, vercel.json, implementation_plan.md and WORK_LOG.md. Keep any additional edits confined to immediately dependent tests and UI helpers. Check dirty-state save behavior, status loading, search and permissions, archived deep links, desktop and mobile layouts, root and app TypeScript, focused lint/tests and build. Use isolated fixtures; no live calls, purchases, SMS or backend writes. Add review branch feat/phone-system-directory to the existing branch exclusions before publishing the review commit. Production release is a separate action.

Keep the Phone System section in `docs/SETTINGS_LAYOUT.md` aligned with the new destinations. Verify the inventory refresh controller and the existing admin-only registration source for older lines. The triggered Sheets workflow reproduced the documented regional tslib checksum discrepancy twice. Update only `.github/workflows/google-sheets.yml` to reuse the existing locked npm module, integrity guard and Deno CI import map in its Edge and SQL-harness checks.

## December 2, 2026 — One loading screen through the agreement and agency checks

Follow up on the approved login correction from PR #547. Returning agents should see the existing workspace loader while the agreement, refreshed session or profile is pending. Only a settled current check can display recovery actions. Keep sign-out available and preserve agreement acceptance, inactive-account handling, identity changes and verified live calls. Update `src/components/auth/CommunicationsAgreementGate.tsx`, `src/components/onboarding/OnboardingLoadingState.tsx`, `src/components/auth/__tests__/communicationsAgreementGate.test.tsx`, this plan, `WORK_LOG.md` and the feature-branch deployment exclusion in `vercel.json`. Exercise overlapping token/focus responses and both successful and failed terminal checks, then run auth tests, TypeScript, lint, build and mobile WebKit.

The published frontend also reproduced the original profile error after a transient initial read followed by a Safari visibility event. Update `src/contexts/AuthContext.tsx` and `src/contexts/__tests__/sessionIdentityAuthority.test.tsx` to keep the loader through one bounded retry on a transient initial read. Genuine denial, missing or mismatched profiles retain their recovery actions.

## December 2, 2026 — Agency profile loading during login

Chris approved the frontend fix on a feature branch from `db956e7d`. A returning agent can see the agency verification error when a superseded session bootstrap finishes while the current profile request is still pending. Fresh sign-in can reach the same state before its deferred profile read. Use the existing workspace loader until the current read settles. Keep access tied to the accepted agreement and matching real actor and organization.

1. Track profile lookup completion independently of the session bootstrap in `src/contexts/AuthContext.tsx`. Invalidate stale reads on sign-out, account changes and teardown. Keep a verified workspace mounted during an ordinary same-session refresh.
2. Move the existing profile check from `src/App.tsx` to `src/components/auth/CrmProfileGate.tsx`, inside the agreement boundary and above all CRM providers. Preserve the existing loader, recovery actions and sign-out behavior.
3. Exercise the real gate and auth provider together in `src/contexts/__tests__/sessionIdentityAuthority.test.tsx`. Verify delayed success, empty/error/mismatched reads, identity changes and background refresh. Run the auth/agreement suites, root and application TypeScript, build and a mobile WebKit login with delayed local responses.
4. Correct the auth-listener and profile-read instructions in `AGENT_RULES.md` after checking them against the implementation. Record verification in `WORK_LOG.md` and add the exact branch to `vercel.json`'s automatic-deployment exclusions for draft review. The scope is frontend branch implementation and local verification.

**Verification.** Both delayed-login regressions reproduced the error on the original gate. The final mobile WebKit checks passed for fresh password login, restored Contacts, retry after a missing profile and sign-out after an agency mismatch. Profile results are bound to the granted actor and agency before they can start a claims refresh. Desktop Chromium also passed password sign-in. All 329 tests across the focused suites and the existing login, redirect and protected-route suites passed, as did root TypeScript, the Vite build and the whitespace check. Application TypeScript reported 77 existing diagnostics, one fewer than main. Changed-file lint reported the same three warnings as main.

## December 2, 2026 — Manual Quick Call contact resolution

Chris approved branch implementation, isolated verification and a draft PR based on main `3b7d8ce`. Resolve each manually entered destination against the authenticated agent's visible leads, clients and recruits before choosing a caller ID. Use one security-invoker read that compares normalized destinations and intersects organization, ownership, hierarchy and Contacts permissions with RLS. Reject incomplete responses and suspend contact reads in View As. Broader production grants require a separate decision.

Typing, paste, keypad and Call share a versioned lookup. The original click continues for one exact match and waits for a named, typed selection for shared numbers. Preserve a valid explicit choice. A verified empty list goes through existing manual authorization. Pin the destination, selected contact and caller choice through provider connection and disposition. Keep evidence and fixtures synthetic.

Verify the migration with authenticated agent JWTs through loopback PostgREST under repository grants. Exercise both immediate paste-and-call and keypad-and-call in a permanent PR test with the browser provider and isolated SDK device. Check caller ID, typed call row, status updates, same-client disposition, stale attempts, retry and blocked calls. Run existing dialer regressions, root and app TypeScript, and whitespace checks. Exclude the feature branch from automatic Vercel deployment before pushing. Production database changes, deployment and merge each require separate approval.

**Verification receipt.** All 17 manual Quick Call regressions passed within 673 dialer-related tests. The existing 38-case sticky manual suite and isolated campaign Chromium scenario passed. The authenticated PostgREST check exercised exact and partial search, RLS, role grants, hierarchy, agreement and page gates, shared numbers beyond the gateway row cap, and the client authorization-to-disposition path. Root TypeScript passed. App TypeScript produced the same 78 diagnostics as the exact base. PR verification adds a reproducible disposable database bootstrap and workflow wiring for these tests.

## December 1, 2026 — Field mapping draft review and separately approved agency conversions

**Draft CI follow-up.** On the first draft head, the repository-wide frontend comparison found one new failing suite. The exact-copy test for the custom field message catalog omitted the new unavailable-name message. The intended files for this follow-up are `src/lib/__tests__/customFieldErrors.test.ts`, this plan, and `WORK_LOG.md`. Add the missing expected text while preserving strict equality. Run root TypeScript, the message catalog suite, and the Sheets and CSV creation suites that use the message. Publish the test-only correction to the existing draft and check CI on the resulting head.

**Publication scope.** Publish the completed mapper branch to a draft PR against main. Preserve the verified application and test bytes. Before publication, the intended additional tracked edits are this plan, `WORK_LOG.md`, and one exact feature-branch `git.deploymentEnabled` exclusion in `vercel.json`. Keep detailed production manifests, snapshots, recovery rows and per-contact digests in the private operations evidence. Main retains its existing deployment settings.

**Mapper contract.** Sheets resolves any authorized historical field ID to its visible logical option. An unrelated save retains the original target. An explicit move requires confirmation and carries the original UUID. Opening the mapper or refreshing its catalog preserves ignored columns and manual selections. CSV uses the same name normalization and distinguishes record-level field values from available mapping destinations. Create flows reuse eligible visible fields, distinguish hidden-name conflicts from failed reads, and require an explicit decision for conflicting types. Fields and contact values keep their exact stored keys. Dedicated contact-name headers still map normally. The generic name alias can no longer turn a beneficiary-name header into the contact’s full name.

**Verification.** The local receipt covers 344 Vitest cases, 122 desktop/mobile Chromium assertions, 16 Deno mapping and v1 golden tests, PostgreSQL guard/RLS and conversion suites, and the native PostgREST permission, review/sync, and push checks. Root TypeScript and whitespace checks passed. The explicit app-project check matched the untouched base’s 78 diagnostics. Changed-file lint had zero errors and one inherited warning.

**Operational approval and recovery.** Scope is nine pre-existing definitions in one approved organization. Use the real home-agency Super Admin session in Contact Management. Verify the row UUID, organization, original owner, exact name, Text type, active Leads applicability, optional flag, empty default and current impact snapshot immediately before each apply. Require the dialog’s typed confirmation and record each audit receipt. Preserve the private full-row preimages and compare their checksums plus a bidirectional full-row readback with the database. Retain exact source mapping and ignored-list baselines and per-contact value hashes. Check visibility for affected agents and the source owner and verify both existing source mappings by physical ID. Stop on material drift. Any ownership reversal needs its own approved, locked and audited recovery after checking new dependencies.

**Deferred.** Separate approvals remain necessary for the tenth field, three source mapping changes, any historical record repair, and the two mixed-type names. Recurring import-template fields should be created explicitly as agency-wide by an authorized manager. Personal creation and the organization-wide duplicate-name guard stay in effect. The frontend release decision follows review of the exact draft head and CI.

**Execution receipt at publication.** The nine-field production action is approved and pending sign-in to the home-agency Super Admin account in the shared browser. At preflight, all nine UUIDs still matched their approved definition and scope snapshot. The 45-row, 13-column recovery artifact matched live rows in both directions. The audit baseline was three agency entries and zero for the nine candidates. Zero conversion RPCs have been applied. The expected increase from three to twelve available fields for the affected agents remains a projection. Recheck each live dry run on resumption. Detailed original planning, approval manifest and recovery evidence are held outside this public repository.

The publication includes a branch-only preview exclusion. A focused read-only matcher probe passed 54 comparisons across CSV and Sheets v1/v2, exercising every supported Full Name alias plus Beneficiary Name in both visible and hidden catalogs.

## November 28, 2026 — Reconcile the communications release with the production migration history

Record the six production database versions against the reviewed SQL from `cd02cefdf3c781487a6ef069bb282bd6713ecc50`. Rename the six forward files in `supabase/migrations/` for `automation_organization_sweep`, `automation_crm_messaging`, `communications_agreement`, `manual_contact_channels`, `communications_automation_channels` and `manual_email_unsubscribe`. Preserve their exact SQL and the reviewed rollback filenames. Update this plan, the forward-install paths in `scripts/tests/communications-agreement/README.md`, and the database receipt in `docs/plans/2026-11-28-communications-agreement/release.md`. Record the release outcome in `WORK_LOG.md` after verification.

Compare the six renamed files with the frozen Git objects, check each version and migration name is unique, verify the documented paths and rollback references, and run the repository TypeScript and whitespace checks.

## November 28, 2026 — Continue the approved communications build on draft PR #543

At `a420059`, Dashboard and Google Sheets browser fixtures do not return the signed-in user's communications agreement. The isolated SMS browser lacks the selected lead's channel decision, and the Gmail mailbox pattern triggers three lint errors. The real access and send checks must continue to fail closed.

**Intended files.** `scripts/tests/dashboard-ui/verify.mjs`, `scripts/tests/google-sheets-ui/verify.mjs`, `scripts/tests/communications-agreement/accepted-status.mjs`, `scripts/tests/sms-responsiveness/stubs/supabase.ts`, `supabase/functions/_shared/automations/gmail.ts`, this plan and `WORK_LOG.md`.

**Integrated release checks.** Extend `scripts/tests/communications-agreement/browser.py` and its `README.md` to verify that accepting on /automations unlocks creation, saving and reopening of a draft on real loopback PostgREST and PostgreSQL with zero workflow delivery. Reconcile the pending scheduler migration and live Edge source differences in `docs/plans/2026-11-28-communications-agreement/release.md`. Preserve hosted features when preparing the cutover.

**Verification.** Run changed-file ESLint, compare old and new mailbox decisions, run Gmail and agreement tests, the affected browser suites, root TypeScript and diff checks. Recheck GitHub Actions on the resulting draft commit. Check the hosted pilot and upcoming migration prerequisites read-only. Production cutover requires separate exact approval.

## November 28, 2026 — Communications agreement and contact controls (isolated build)

Implement the approved revision of Chris’s communications plan on a feature branch stacked on #534 at d7e4944. Each real user accepts the versioned agreement before CRM access. Leads from all sources require zero additional confirmations. Default channel availability respects actual destination restrictions and the provider’s mandatory authorizations. Preserve independent recipient events, agency-level DNC on phone and SMS, STOP, email unsubscribe and secure public webhook processing.

**Areas and intended files before editing**

- Access and terms: `src/App.tsx`, `src/components/auth/CommunicationsAgreementGate.tsx`, `src/lib/communicationsAgreement.ts`, the public communications terms route/content, `src/components/auth/__tests__/communicationsAgreementGate.test.tsx` and the existing messaging bridge mount test. The gate must precede CRM provider effects and protect old sessions, real users and direct API calls.
- Database: `supabase/migrations/20261129010000_communications_agreement.sql`, `20261129010200_manual_contact_channels.sql`, `20261129011000_communications_automation_channels.sql`, matching rollback files and focused tests. Preserve current authentication, active organization restrictions, optional rows, RLS and existing pre-request behavior. Server derives the actor, organization, agreement version and time.
- User-operated channels: `supabase/functions/email-send-contact-message/index.ts`, `supabase/functions/twilio-sms/index.ts`, existing outbound admission and SMS dispatch SQL; `src/hooks/useContactCommunicationChannels.ts`, `src/components/contacts/FullScreenContactView.tsx`, `src/components/conversations/ConversationThread.tsx`, `src/components/messaging/MessageComposePanel.tsx` and `src/pages/Conversations.tsx` as needed. Preserve Voice.js single-leg calling and telemetry.
- Automation: `supabase/functions/_shared/automations/channel.ts`, its focused tests, legacy workflow sender and shared SMS dispatch where needed. Evaluate a real accountable user and agency, opt-outs and provider eligibility at handoff. Classify a known opt-out as a skipped contact action; distinguish temporarily unavailable verification. No fabricated consent records or new per-import flows.
- Dialer: `src/pages/DialerPage.tsx`, `src/components/dialer/ConversationHistory.tsx` and `DialerSmsComposer.tsx` share one selected-contact check. Connect the existing dialer email composer to the standard authenticated inbox sender and retain the final call authorization and telemetry.
- Legacy email: `supabase/functions/workflow-executor/communications.ts`, the existing signed receipt handler and focused tests cover unsubscribe, bounce and complaint.
- Authenticated CRM Edge: inventory common authenticated helpers and independent user-facing service-role callers before patching. Keep signed inbound/provider events and public pre-access operations functional.
- Verification: disposable PostgreSQL/PostgREST and synthetic provider suites, focused UI and Edge tests, regression tests on the normal contact and import entry points, root TypeScript and production build. Record results, limitations, migrations and rollback, release scope, and a newest-first work log/context snapshot. A draft PR is in scope. Production changes require exact release approval.

**Build and verification.** The branch implements the account agreement, contact and import behavior, manual and workflow delivery checks, one-click unsubscribe, connected Google inbox route and the scoped Edge access guards above. The release packet gives the exact migration sequence, affected function names, rollback and rehearsal checks in [docs/plans/2026-11-28-communications-agreement/release.md](docs/plans/2026-11-28-communications-agreement/release.md). Each package and its read-only verification is recorded in the newest work log entry. No hosted mutation ran during the build.

## November 28, 2026 — Enable live workflow execution for Family First Life - Chris Garness

Chris approved live testing in his agency and asked for the normal agent experience. The builder and enrollment control are already live for this agency. Leave its draft unpublished. Check the existing workflow inventory before enabling the runtime and verify the real counts of active workflows, runs, tasks, callbacks and messages afterward.

1. Run a single once-per-minute tick for the pilot using the existing internal credential. Scope event admission, claims and repairs to the pilot so other agencies and the legacy worker retain their own behavior.
2. Exercise tasks, waits and callbacks on a disposable production-shaped database. Validate the empty production worker's response and actual scheduled responses after activation.
3. Deploy the reviewed provider receipt handler and verify the existing sending integrations for SMS and email. Record what agents can actually use in production along with any remaining provider configuration.

**CRM messaging.** Reuse the existing SMS protections, contact information, agency sending settings and connected Gmail account for workflow messages. Verify consent and opt-outs, dispatch history and inbound replies with `supabase/migrations/20261129003200_automation_crm_messaging.sql`, its matching `supabase/migrations/rollback/20261129003200_automation_crm_messaging.rollback.sql` and `supabase/tests/automation_crm_messaging.sql`.

**Gmail transport.** Send through `supabase/functions/_shared/automations/channel.ts` and `gmail.ts` and verify native outcomes in `gmail_test.ts` and the shared `channel_test.ts`.

**Normal email authoring.** Reuse the existing connected Gmail sender selection and draft editor. Update sender selection and the review summary in `src/components/workflows/inspector/fields/SenderField.tsx`, `src/components/workflows/review/ReviewSteps.tsx` and `src/components/workflows/lib/emailSenderLabel.ts` for a connected inbox. Verify with `src/components/workflows/__tests__/connectedEmailAuthoring.test.tsx` and, if needed, update any existing expectation in `src/components/workflows/__tests__/releaseStatus.test.tsx`.

**Inbound Gmail.** Fix reply capture and the initial cursor race in `supabase/functions/email-sync-incremental/index.ts` and cover actual processing in `src/lib/__tests__/gmailIncrementalCheckpoint.test.ts`. Preserve the deployed dependencies and existing authentication setting.

**Files for the schedule.** `supabase/migrations/20261129000100_automation_organization_sweep.sql`, `supabase/tests/automation_organization_sweep.sql`, `supabase/functions/_shared/automations/runtime.ts` and `runtime_test.ts`, `supabase/functions/automation-organization-worker/index.ts`, `handler.ts` and `deno.json`, `supabase/config.toml`, `supabase/ops/automation_organization_scheduler.sql`, and `e2e/automations-local/run.sh`. Operational records use `implementation_plan.md`, `WORK_LOG.md`, `docs/plans/automations-v2/release-plan.md` and `docs/plans/automations-v2/context-snapshot.md`.

## November 28, 2026 — Release the integrated Automations builder to the pilot

Chris approved clearing the two PR #534 whitespace checks, verifying CI on the exact resulting commit, and releasing the builder for Family First Life - Chris Garness with enrollment and message delivery off. The CI fix touches `.gitattributes`, this plan, and `WORK_LOG.md`. Preserve the bytes of the design PDF and the three saved patches, and keep ordinary source whitespace checks enabled. The rollout follows the [database-first release plan](docs/plans/automations-v2/release-plan.md), including its backup and outside-calling-hours checks. Verify the pilot and the disabled execution controls before and after deployment. No workflow or live delivery is approved.

## November 28, 2026 — Approved takeover of the two appointment stop fixes

Chris approved fixing cases 1c and 2a–2c on draft PR #536, starting from `7da848d`. Capture a verified reply that arrived during the period a replaced booking run followed a time even if verified after replacement. Recheck the qualifying stop at final provider authorization when a move back overlaps another worker. Preserve current-time and tenant boundaries, retry behavior, and eligible reminders.

**Intended files.** Unreleased migrations `20261124100100_automation_v2_events.sql` and `20261124100600_automation_v2_runtime.sql`, both `20261124100600` rollback scripts, `supabase/ops/automation_v2_dependency_check.sql`, `e2e/automations-local/{run.sh,install-stops.sh,README.md}`, `scripts/tests/automations/appointment-stops-{native.ts,fixture.sql,check.sql}`, and the current implementation plan, work log, rules, release plan, context snapshot and handoff. Use disposable synthetic data for before/after tests and supported rollback paths. Run TypeScript, check the changed SQL and execute the native worker scenarios. The full production-schema rehearsal is waived by Chris, not run. Do not modify production or enable workflows. The pilot is Family First Life - Chris Garness.

## November 28, 2026 (second request) — Automations V2: two stop checks with the real worker, the pilot's name, the rehearsal waived

Chris asked for this on November 28, after accepting the reminder record, including the nullable `automation_runs.replaced_stop_reason` and the 60-second backoff after a confirmed Twilio rate-limit rejection. It is for draft pull request cgarness/agentflow-life-insure#536 only, which stays a draft. A merge, a production migration, a deployment, enrollment, scheduling and live delivery each still need Chris's separate approval.

**Base.** `claude/cool-maxwell-15hyq7` at `1571c26`. The code last changed at `efb732d`.

**Chris's instructions**
1. **The pilot agency's name.** The pilot agency is "Family First Life - Chris Garness" (`a0000000-0000-0000-0000-000000000001`), and the pilot already points to it. The current pilot documentation, the pull request description and the final handoff use that exact name. This is a wording correction only: the production organization record and the pilot settings stay as they are.
2. **Scope.** The work is for the workflow builder and its supporting logic.
   - Create stays a blank canvas, with no starter workflows or templates.
   - No workflow is created, seeded, published, scheduled or activated in production, and the existing agency draft is left alone.
   - Enrollment and message delivery stay off.
3. **The rehearsal is waived.** The separate rehearsal against a copy of the complete production schema is waived for this candidate and recorded as "waived by Chris, not run".
   - **Verification basis:** the completed synthetic migration and rollback rehearsal, and the November 28 read-only production dependency comparison.
   - **Action items:** the Mac rehearsal and the schema bundle are removed from Chris's action items. No replacement cloud rehearsal, credentials or production access is requested.
   - **Migrations:** the waiver does not approve applying them.
4. **Two checks,** approved to run in an isolated test environment with the real worker and simulated sends, and to update the draft's tests and records.
   1. **An earlier qualifying reply.** The lead replies during the period when a reply should stop the reminders for Friday at 2 PM. A second reply comes after that period and becomes the latest reply on record. The appointment moves away and back to Friday at 2 PM. The earlier reply should still suppress the reminder.
   2. **A stop discovered during a move back.** Returning the appointment to Friday at 2 PM reveals a stop on an older run. Another worker is at the final send decision before the move-back event finishes processing. The question is whether a reminder can be handed to the simulated provider in that interval.

   **What to report for each check:**
   - the event order actually tested;
   - the expected send count, zero, and the observed send count;
   - "unverified" where the timing cannot be reproduced.

   **If a reminder goes out,** the smallest proposed fix, its affected files and any migration or rollback impact go to Chris for approval before any product code changes.
5. **The rollback summary is corrected** wherever it appears: three protected function fingerprints changed.
   - `automation_finish_node` and `automation_authorize_handoff` changed behavior.
   - `automation_admit_event` changed only in a comment.

   Both rollback files were read again for this:
   - of the 25 V2 bodies they check, exactly these three digests differ between `6f170c6` and `efb732d`;
   - the 17 first-release bodies they restore are unchanged;
   - `automation_admit_event` is identical once its comments are removed.
6. **A later fix.** If an approved fix later changes a migration, its checksum is refreshed and the affected synthetic migration and rollback checks are run again.

**Conflicting work.** None.
- **Base and main:** the base, `feat/self-service-automations`, is still at `d85434f`. `main` is at `83a0ed5` (November 20), with nothing since that touches these files.
- **Open pull requests:** cgarness/agentflow-life-insure#537 is already merged into this branch, and cgarness/agentflow-life-insure#534 is its base. No other open pull request touches Automations V2.

**What the code says today** (read before testing):
- **Check 1.** A verified reply stops a booking run at once while the run follows the appointment (`private.automation_cancel_reply`, from the first release). So an earlier reply recorded when it arrives is a recorded stop for that time.
  - **The gap the release plan lists** is a reply recorded late, after a move has already replaced the run. It is recorded late by the reply repair path, or when the mailbox sync records an email reply later.
  - **Why it is missed:** the move back then looks for a stop rule's end through the reply watermark, which keeps only the latest reply.
- **Check 2.** The move back's refresh (`private.automation_refresh_appointment_runs`) records a stop rule's end that it finds only then, on a run recorded as rescheduled.
  - **Until that pass commits,** the full stop check (`private.automation_time_stopped`) cannot see that end.
  - **Under the handoff lock,** the cross-run guard does not read it either.

**The checks.** One test automation reminds a day before and an hour before the appointment, by text, and stops on a reply and on a reached contact. T is Friday at 2 PM, a day ahead; T2 is another time. Each lead gets the day-before text for T first.
- **Check 1, an earlier reply (leads 121 to 123):**
  - **1a:** the first reply is recorded at once. The second reply comes after the run has ended, while the appointment is still at T. Then the appointment moves to T2 and back.
  - **1b:** the first reply is recorded at once. The appointment moves to T2, the second reply comes during the detour, and the appointment moves back.
  - **1c:** the first reply arrives while the run follows T but is recorded late, by the worker's reply repair (as when its recording failed and is retried). The appointment moves to T2, the repair records the first reply, the second reply comes during the detour, and the appointment moves back.

  **Expected for each:** at the hour before T, no hour-before text for T, and one day-before text in all.
- **Check 2, a stop found during a move back (leads 124 to 127).** The shared setup:
  1. A call with the lead starts.
  2. During the call the appointment moves to T2, and the worker processes the move: the first run is recorded as rescheduled, and a new run follows T2.
  3. The call ends after three minutes, a reached contact during the first run.
  4. The appointment moves back to T.
  5. Time passes for the T2 run, which follows T to its hour-before text.

  **The variants:**
  - **2a:** the move back is not yet processed when that run makes its send check and its final authorization.
  - **2b:** an event pass processes the move back and holds its transaction open while that run is at its final authorization. A test-only wrapper around `automation_process_events` holds it.
  - **2c:** the same, while that run makes its send check.
  - **2d, the control:** the event pass commits before the send check.

  **Expected for each:** no hour-before text for T.

**How the tests treat a send.** Where a check shows a send, the native script pins the count it observed as a known gap, prints the expected and observed counts, and passes. The fix waits for Chris's approval.

**Files**
- **New test files:**
  - `scripts/tests/automations/appointment-stops-fixture.sql`;
  - `scripts/tests/automations/appointment-stops-native.ts`;
  - `scripts/tests/automations/appointment-stops-check.sql`.

  The fixture's helpers are test-only (the service role, on the synthetic database), and the check drops them.
- **Harness:**
  - `e2e/automations-local/run.sh` runs the three files after the reminder-record demonstrations;
  - `e2e/automations-local/README.md` gets one line.
- **Records:**
  - this file and `WORK_LOG.md`;
  - `docs/plans/automations-v2/release-plan.md` and `docs/plans/automations-v2/context-snapshot.md`;
  - `docs/plans/automations-v2/complete-schema-handoff.md`, with a note at the top;
  - `AGENT_RULES.md` (its Automations V2 lines);
  - the pull request description.
- **The pilot's name** goes in the six places this branch wrote "CG Financial" for the pilot agency: `WORK_LOG.md` twice, the release plan twice, and the context snapshot and this file once each. The base's first-release records keep their wording.
- **No product code changes:** no migration, worker, frontend, rollback or dependency-check change.
- **Original proposal.** The baseline recorded extra reminders in 1c and 2a–2c. The scratch prototype mentioned in planning was never added to this branch. The approved implementation is recorded in the newer entry above.

**Verification**
- **The new checks** in the isolated harness.
- **`run.sh` builder at the final commit:** the SQL suites, the races, the browser checks and every native step, including the six sign-off demonstrations.
- **Type checks:** `npx tsc --noEmit`, and `deno check` on the new script.
- **Unchanged files:** no migration or rollback file changes, so their checksums stand and the rollback checks are not run again.

## November 28, 2026 — Automations V2: reminders remembered across runs for the same appointment time

Chris approved this on November 28, for draft pull request cgarness/agentflow-life-insure#536 only. It is one focused change: AgentFlow remembers which texts, emails and tasks it already gave for the same appointment, automation and appointment time, across runs. It is automatic, with no new builder setting.

The pull request stays a draft. A merge, deployment, production migration, enrollment, schedule, live workflow or message each still needs its own approval. Production is only read, by the two read-only checks below.

The Google Calendar cancellation overwrite stays separate, as cgarness/agentflow-life-insure#542. That issue includes the sync's save that also moves the appointment and resumes the reminders.

**Base.** `claude/cool-maxwell-15hyq7` at `6f170c6`. Automations V2 is unreleased: production has no `automation_v2_…` migration and, when last read, no automation events or runs.

**Chris's decisions**

1. **Stops for the same time.** A workflow stop rule or an agent's manual stop for Friday at 2 PM still holds if the same appointment moves away and back to Friday at 2 PM. The stop rules are a verified reply, a reached contact and another booking. A genuinely new appointment time follows the existing rules.
2. **One retry, SMS only.** There is at most one retry across all runs for that reminder and time. A retry is allowed only after one of these:
   - a confirmed Twilio request rejection of 20429 or HTTP 429, after a backoff of at least one minute from the rejection;
   - a verified failed or undelivered callback with 30001 or 30003.

   Nothing else is retried automatically: not 30008, not a missing code and not any unlisted code. The actual provider result is kept in history. A timeout, a pending result or a missing receipt never causes a second send.
3. **Retry window.** The window closes at the earlier of two times: when the next applicable reminder is due, or when the appointment starts. If the next reminder is already due, the older retry is skipped and the run goes on to the current reminder.
4. **Opt-out before a retry.** A confirmed SMS opt-out skips the retry:
   - a local suppression or do-not-call entry for the number;
   - the consent service's "opted out" or "no permission" answer.

   Later tasks continue, and an email continues if it is independently eligible. If consent cannot be verified for the moment, the step is held, as today.
5. **Carried-on runs.** For the pilot, a resumed run does not rewind to retry an earlier failed text, and a still-due later reminder stays reachable. The retry is described as "at most once on a qualifying new run".
6. **Production reads.** After local verification, two read-only production checks are approved:
   - that there are still no V2 migrations or runs;
   - the updated dependency check.

   Production migrations, deployments, enrollment, scheduling and live delivery remain separate approvals.
7. **Defaults.**
   - A reminder is its step id, which is stable across published versions.
   - Tasks are recorded once per appointment time and never retried.
   - Both SMS attempts are kept in history.
   - The builder is unchanged.

**What changes**

1. **A record of what was given.** A new private table, `private.automation_given_steps`, keeps one row for each text, email or task that a booking run gave. Its key is the agency, automation, appointment, appointment start time, step and attempt.
   - **Access:** row-level security is on, with no policy and no grant. Only the automation's own database functions read or write the table, and every lookup uses the `organization_id` of the run or message.
   - **Keeping rows:** rows are never deleted, and the full rollback keeps them.
   - **Writing rows:** a row is written when a message is handed to its provider (`automation_authorize_handoff`) and when a task is created (`automation_create_task`).
2. **Skip what was already given.** After every existing check, the final send check (`private.automation_message_issue`) skips a step already given for the current start time. The worker records the step as skipped, with its reason, and goes on.
   - **Reasons:** "Already sent for this appointment time" and, for tasks, "Already created for this appointment time".
   - **Unknown outcome:** a message whose delivery outcome is unknown counts as given.
3. **Reach the next reminder.** Under the default late rule ("Skip the remaining steps"), a new run whose 24-hour reminder time has passed ends there today, so the 1-hour reminder is lost.
   - **Passing the wait:** when another run of the automation already gave that reminder for the same start time, the run now passes the wait ("Already reached for this appointment time") and goes on.
   - **Never-given steps:** any step of that reminder that was never given is skipped as late.
   - **Moves in place:** this also applies to a run that follows a move in place.
4. **One retry across all runs.** A text whose delivery failed as in decision 2 gets one more attempt. It is sent at most once, by a qualifying new run that reaches that step for the same start time.
   - **Callback codes:** a new service-role function, `automation_record_provider_receipt`, stores the callback's status and error code, which are dropped today.
   - **Existing checks:** consent, suppression, sending hours and daily limits still apply.
   - **History:** both attempts keep their own run, step, message and dispatch history.
   - **Reasons shown:**
     - "Not sent again: delivery failed for this appointment time and cannot be retried";
     - "Not sent again: already retried once for this appointment time";
     - "Not retried: the next reminder for this appointment time is already due";
     - "Not retried: the lead can no longer receive this message".
5. **Stops for that time still hold.** A stop for an appointment time also holds that time for later runs, including after an ordinary move away and back. This covers a person's stop and a stop rule that ended a run at that start time.
   - **Reasons:** those steps are skipped as "Stopped by a person for this appointment time" or "Stopped by a stop rule for this appointment time".
   - **Where it is checked:** the full check runs before the handoff lock. A cheap check under the lock holds any message when another booking run of the automation for the appointment was stopped after this lease began, so a stop committed before the final handoff always wins.
6. **Two workers at once.** The worker that loses a duplicate-send race asks the send check again, records the step as skipped and advances. It sends nothing and does not use the retry.
7. **Held time.** A completed or failed run no longer holds a start time where a text is owed its retry and the retry window is open. The other held-time rules are unchanged.

**Acceptance case.** The lead got the 24-hour text for Friday at 2 PM. Then either the appointment moves away and back to Friday at 2 PM, or an agent corrects a mistaken No Show or Completed. If the 1-hour text is still due and the automation is eligible, it goes out once, and the 24-hour text stays suppressed. A person's stop, or an applicable stop rule, for that time still holds. A genuinely new time gets every reminder, as today.

**Sign-off demonstrations**, with the real worker:
- **Friday at 2 PM:** through a move away and back, and through a corrected No Show or Completed. Each gives one 24-hour text in total and one still-due 1-hour text.
- **Two workers:** the worker that loses the duplicate-send race advances past the step without sending or using the retry.
- **Stops:** a stop committed before the final handoff wins.
- **Receipts:** a late or duplicate receipt cannot authorize a third attempt.
- **Carried-on runs:** a resumed run still reaches a still-due later reminder.

**Known limitations kept**
- **Carried-on runs:** a reopening that carries a stopped run on, or a corrected outcome that releases a held run, continues that run from where it was. It sends no retry of an earlier reminder.
- **Earlier limitations:** two runs that the seven-day hold ended at one time still block each other (S16 961), and runs are still compared per automation across republished versions (N4 472).
- **Builder wording:** "Skip the remaining steps" is unchanged. The new pass-through is documented in AGENT_RULES.md and the release plan.

**Migrations and rollback**
- **Two unreleased files are edited in place.** There is no eighth file, because the install and rollback tooling expects exactly seven:
  - `20261124100600_automation_v2_runtime.sql`: the table, its helper functions, the receipt function, `automation_authorize_handoff` and `automation_finish_node` (both checked by the rollbacks), `automation_message_issue`, `automation_message_check` and `automation_create_task`;
  - `20261124100100_automation_v2_events.sql`: the held-time rule for a retry, the refresh's follow-in-place step, and comments, including the comment inside `automation_admit_event` (its logic is unchanged).
- **One first-release table gains one column.** `private.automation_runs`, which V2 already extends in file 2, gains the nullable `replaced_stop_reason` (see the scope change below). No other first-release table is altered.
- **Both rollback files are regenerated.**
  - Only the changed functions' V2 digests move. The seventeen first-release bodies they restore stay byte for byte.
  - The stopped-install back-out is unchanged in logic, because the table is created only in file 7. install-stops is run again.
- **The dependency check changes.** `supabase/ops/automation_v2_dependency_check.sql` lists the new names and the existing objects the change now uses, so its checksum and stored production reading change.

**Scope change after the independent review (November 28, recorded before the fix).**
- **What the review found:** the move-back carry-on, an existing step in `private.automation_refresh_appointment_runs`, loses a stop rule's end in two ways.
  - It rewrites the reason of a later booking run that a stop rule ended to 'Appointment was moved back'.
  - It ends a later live run that a stop rule applied only when work is leased would have ended (a reached contact, another booking) without recording that stop.
  - Either way, after the appointment came back to that run's time, its reminders went out again, against decision 1.
- **The fix:**
  - `private.automation_runs` gains one nullable column, `replaced_stop_reason`, in V2's existing `ALTER TABLE` in `20261124100100_automation_v2_events.sql`;
  - the move-back carry-on applies a later live run's stop rules before it replaces the run, and keeps a replaced stop rule's reason in that column;
  - `private.automation_time_stopped` reads it.
- **Effect on rollbacks:** no checked function changes for this. The rollback keeps the column, as it keeps every V2 column.
- **A second recheck found three older paths:** a stop rule that applies only when work is leased (a reached contact, another booking) was never recorded against the run that followed the time:
  - a cancellation was recorded first;
  - the run was replaced at a move before the call's length was written;
  - the run was waiting for its provider's answer when the appointment moved.

  At the move back, the carry-on now looks for such a stop. That is one dated between that run's stop basis and its end, by the automation's own stop settings. When it finds one, it keeps the stop's reason in the same column and does not carry the run on, so the time stays stopped. There are no new objects and no checked function changes.
  - **Known limitation:** a call still in progress through the move back is not attributed.
- **The other review fixes stay inside the approved scope:**
  - a late-step marker counts only for the time it was written at;
  - the first reported failure wins as a whole;
  - a reopening can retry a text another run passed as given before its failure arrived;
  - the late-step check moves before the handoff lock;
  - a plain message when a receipt holds the first attempt;
  - tests and comments.

**Existing runs.** No backfill.
- **Production:** no V2 migration and no V2 runs, so no database ever has V2 without the record.
- **Test and rehearsal databases:** rebuilt from the edited files.
- **First-release runs in flight at upgrade:** these are lead and campaign runs, not booking runs, so the record ignores them.
- **A run with no record rows:** treated as having given nothing, the same as a new time.

**Files**
- **Migrations:** the two files above.
- **Rollbacks, regenerated:** `supabase/migrations/rollback/20261124100600_automation_v2.rollback.sql` and `supabase/migrations/rollback/20261124100600_automation_v2_stopped_install.rollback.sql`.
- **Worker:** `supabase/functions/_shared/automations/channel.ts` and `receiptHandler.ts`.
- **Tests:**
  - `channel_test.ts`, `receiptHandler_test.ts` and `runtime_test.ts` in the same folder;
  - `supabase/tests/automation_v2_appointments.sql` and `supabase/tests/automation_v2_rollback.sql`;
  - `e2e/automations-local/concurrency_v2.py`;
  - the real-worker demonstration in `scripts/tests/automations/appointment-record-fixture.sql`, `appointment-record-native.ts` and `appointment-record-check.sql`, run by `e2e/automations-local/run.sh`.
- **Ops:** `supabase/ops/automation_v2_dependency_check.sql` and its stored production reading.
- **Docs:**
  - `AGENT_RULES.md`;
  - `docs/plans/automations-v2/release-plan.md`, including a correction: a text accepted and then reported undelivered fails its run only when the report arrives before the acceptance is recorded;
  - `docs/plans/automations-v2/context-snapshot.md`;
  - this file and `WORK_LOG.md`.
- **Frontend:** no file changes, so there is no form or styling work.

**Verification**
- **Type check and unit tests:** `npx tsc --noEmit`, and the Deno tests in `supabase/functions/_shared/automations/`.
- **Rollbacks:** regenerate both. Their diff must show only the changed digests.
- **Suites:** `bash e2e/automations-local/run.sh`, which runs every automation SQL suite, the rollback rehearsal, both race scripts and the native demonstrations. Then `install-stops`, `backend-first`, `release` and `release-full-synthetic.sh`.
- **New appointment checks:**
  - the acceptance case under both late rules: an ordinary move back, a move while cancelled followed by a reopening, and a corrected No Show or Completed;
  - a new time, and both kinds of stop;
  - a partly given reminder;
  - retries after 30003, 30001 and 20429 (with its backoff), a closed retry window, and a retry that itself fails;
  - 30008, permanent and missing error codes, and email failures;
  - repeated reopenings, duplicate and late receipts, and a failure followed by a delivery;
  - timeouts and unknown outcomes;
  - a confirmed opt-out, a temporary consent failure, and a lead who opts back in;
  - tasks, a carried-on run, and two agencies kept apart.
- **New race checks:** two handoffs of one reminder at once, a retry while a receipt holds the first message, two task creations for one step, and a stop committed just before the final handoff.
- **Rollback suite:** the record's rows survive the full rollback.
- **Suite pins:** only the listed pins may change on purpose: leads 262, 269, 273, 278 to 285, 289, 294 and 295, plus any that pin a repeat after a stop. The code change is first run against the unchanged suite to confirm that only those pins fail.
- **Checksums:** the SHA-256 of each changed migration, both rollbacks and the dependency check, recorded in the release plan.

**Boundaries.** No push to main, merge, deployment, production migration, release-control change, enrollment, schedule, live workflow or message. Any change of scope is recorded here before its files are edited.

**Delivered.** The code is in `efb732d`, tested on a clean checkout. The verification, the two read-only production checks and the checksums are in WORK_LOG.md (November 28). Three protected function fingerprints changed: `automation_finish_node` and `automation_authorize_handoff` changed behavior, and `automation_admit_event` changed only in a comment; the 17 first-release bodies the rollbacks restore are unchanged.

## November 24, 2026 (second approval) — Automations V2: verified complete-schema rehearsal, reopened bookings, retryable late answers, send-time appointment check

Chris approved, for draft PR #536 only, five items of isolated branch work and synthetic verification. Production actions, enrollment, scheduling and delivery stay under separate approval. Production was read only. The approval named each item, so this entry records that scope and what was delivered.

1. **Pilot scope and separate tracking.**
   - Issuance confirmation, the callback list and the phone contact pan stay on the builder flag. A read this round shows Family First Life - Chris Garness (`a0000000-0000-0000-0000-000000000001`) is production's only agency with it on.
   - The release preflight now stops when that changes.
   - The 768 to 1023 px clipping is cgarness/agentflow-life-insure#538.
   - The three teardown timers are cgarness/agentflow-life-insure#539, #540 and #541. Their reproduction and proposed patches are committed in `docs/plans/2026-11-24-test-teardown-timers/` (`6653b09`); none is applied.
2. **release-full verifies the real target.** `run.sh release-full ARCHIVE RECEIPTS`:
   - It takes receipts read through another channel within two hours of the dump. It refuses receipts that sit in, or copy, the bundle, the old format, and stale or mismatched readings.
   - The schema fingerprint is format 3. It defines 50 families; a reading lists those that hold objects (36 on production when read on November 26 at 03:04 UTC). They include managed schemas, catalog-object and parameter privileges, security labels, sequence ownership, partition keys, replica identity, casts created after initdb, disabled internal triggers, every object created in the system schemas after initdb, in `pg_toast` apart from its TOAST tables and the indexes on them, and any other schema named `pg_…` itself, by name and owner (`catalog_objects`), what initdb created there (`builtins`, by name: all of it but the collations initdb imports from the locales and the version of the built-in ICU collation, comments, initial privileges, the statistics settings of system columns and server settings), grants on `pg_toast`, and the session it was read under (`bytea_output` pinned). Each definition is recorded field by field (a JSON array), so a missing field never lets the next take its place.
   - A restored copy must match exactly in every family but the seven holding parsed expressions (columns, constraints, indexes, views, triggers, policies, rules), which may match on PostgreSQL's precedence-aware printing instead, because a restore flattens nested AND and OR chains.
   - Every receipt (schema, canonical and Auth) names its connection and must come through the Management API's (`mgmt-api`; `agentflow-receipt-channel` in the synthetic rehearsal). Three kinds of receipt are refused: one that names the bundle's connection or any connection other than `mgmt-api` (a default `psql` login included); a schema or canonical receipt taken at the moment of the bundle's matching reading; and a copy of a bundle file (reformatted included). The connection name is what the reading reports.
   - The installation base and every interrupted-install and rollback-rehearsal copy are faithful template copies (`faithful-copy.sh`), each checked against the receipt or its source before anything is applied. The cluster runs without the pg_cron and pg_net workers only while the primary database itself is copied.
   - The full rollback also runs on real V2 work on a verified copy.
   - The canonical reading gained per-kind digests. On a restored copy it compares counts and the kinds a restore stores identically exactly.
   - New scripts: `make-schema-bundle.sh` (operator), `capture-receipts.sh` (Management API receipts), `release-full-synthetic.sh` (stand-in source, eighteen refusals, full run) and `edit-archive.py` (the bundles edited after their readings: four archives, with a regrouped policy, a condition moved to WITH CHECK, a cast between built-in types and a `pg_catalog` function added and a table's foreign-key triggers disabled, and built-ins changed; and two extension ownership readings, one with pgcrypto's owner changed and one with its shared dependency left out). The operator scripts refuse bash older than 4.4 and use no GNU coreutils.
   - The operator handoff is `docs/plans/automations-v2/complete-schema-handoff.md`. Only Chris can make the bundle; he holds the database password.
3. **A booking first processed while cancelled.**
   - `automation_admit_event` paces a run from the latest reopening after the booking.
   - `automation_refresh_appointment_runs` admits the booking once, on each automation that followed the appointment (`private.automation_following_since`), when it stands again at a time still to come. Admission refuses while a run follows the appointment; a run that finished for an earlier time does not block. It takes the interval on at the slot's booking, else at the reopening, else the one that followed the appointment (deferred while paused).
   - A booking taken up because its appointment was reopened (`private.automation_stood_again`: a save after it, or the save that opened its slot, left the appointment open when it was cancelled after the save that last left it open, from Cancelled or from a status it was changed to since) counts its stop rules from `private.automation_stops_from`, stored on the run as `automation_runs.stops_from` and used by `automation_stop_check`: the latest booking the automation followed while the appointment stood (an ordinary move counts from itself), else the following start, never later than the booking. An ordinary move keeps counting from its own booking (a decision for Chris).
   - A restarted run keeps admission's pace from the recorded reopening, and a run carried on after a cancellation (a cancellation taken back, or a move back after one) counts from the recorded reopening, not from when the worker saw it.
4. **Retryable late-answer cleanup; one answer rule.**
   - The answered-call observer records a cleanup a busy row held up in `private.automation_answer_settlements` (`automation_note_answer_settlement`, 200 ms). It never holds up or aborts the call write.
   - `automation_retry_answer_settlements`, run at the end of each event pass, re-checks the answer and finishes the cleanup. It backs off from two minutes, doubling, to at most an hour, and keeps the record after seven days.
   - An accepted, bridged phone leg is an answer even while the call row is behind.
   - The callback list, its counts and claim use `automation_inbound_evidence`. Conflicting records stay listed and claimable.
5. **The last check before a provider.**
   - `automation_runs.leased_for` records the slot a lease describes.
   - `automation_authorize_handoff` (now the seventeenth first-release function V2 replaces, verified identical to production before replacing) share-locks the appointment with `FOR SHARE NOWAIT`, trying again every 20 ms for at most 500 ms in all. It refuses when `private.automation_message_issue` reports a stop or, for a run a booking started, a move, a cancellation the slot record missed (`automation_appointment_state` lets a final calendar status override a retracted outcome), a start by both the slot record and the calendar for a message timed before it or for an appointment now beginning at or before its booking (for a reopened booking, its reopening), or a calendar time not yet recorded. For a run an outcome started it reports only a stop.
   - The worker asks `automation_message_check` before it reserves an SMS request. It skips the question once a step's intent is past `prepared`, so a replay keeps its receipt.
   - The worker then calls `automation_release_refused_dispatch`, which clears only the step's own reservation, and only when it was cancelled before any handoff with no provider message and an intent still `prepared`. A refusal therefore no longer leaves the step unable to send in sticky mode.
   - `automation_claim_work` skips a reminder whose appointment moved when no restart is pending, and a message timed before an appointment that has started by its slot record and calendar alike (or any message for an appointment now beginning at or before its booking); the run goes on. It finishes a step whose provider result arrived while its run was stopped from that result. A move away and back carries the original run on (`automation_refresh_appointment_runs`), after any cancellation carry-on. `automation_finish_node` retries a hold before the appointment starts when the usual retry would come after it.

**Migrations.** The changes are in place in `20261124100100` (admission, refresh, the run column, the retry call), `20261124100400` (evidence order, the cleanup table and its functions, the observer, list and claim) and `20261124100600` (claim, the message check, authorization). Both rollbacks are regenerated: seventeen restored bodies, and a recorded cleanup counts as V2 work for the back-out.

**Files edited, besides the migrations and their rollbacks.**
- Tests: `supabase/tests/automation_v2_appointments.sql`, `automation_v2_inbound.sql`, `automation_v2_rollback.sql`.
- Worker: `supabase/functions/_shared/automations/channel.ts` and `channel_test.ts`.
- Native tests: `scripts/tests/automations/channel-transport.ts`, and new `appointment-handoff-fixture.sql`, `appointment-handoff-native.ts`, `appointment-handoff-check.sql`, `appointment-refusal.sql` and `appointment-refusal-native.ts`.
- Harness: `e2e/automations-local/run.sh`, `install-stops.sh`, `rollback-rehearsal.sh`, `restore-full.sh`, `verify-canonical.sh`, `restore-auth-state.sh`, `schema-fingerprint.sql`, `canonical-receipt.py`, `concurrency_v2.py`, `release-cutover.mjs` and `README.md`; new `receipts.py`, `faithful-copy.sh`, `make-schema-bundle.sh`, `capture-receipts.sh`, `auth-receipt.sql`, `auth-versions.sql` and `release-full-synthetic.sh`.
- Ops: `supabase/ops/automation_v2_dependency_check.sql`.
- Docs: `AGENT_RULES.md`, `WORK_LOG.md`, `docs/plans/automations-v2/release-plan.md`, `context-snapshot.md` and new `complete-schema-handoff.md`; `docs/plans/2026-11-21-automations/schema-only-rehearsal.md` and `auth-runtime-rehearsal.md`; new `docs/plans/2026-11-24-test-teardown-timers/`.

**Verification commands.** In addition to the earlier list: `bash e2e/automations-local/release-full-synthetic.sh`; `python3 e2e/automations-local/concurrency_v2.py` (inside `run.sh`); the native step of `run.sh` (builder) now includes `appointment-handoff-native.ts`.

**Review and fixes (round 6).** Five independent reviewers reported 23 findings, 3 high. Verifiers confirmed 10 of the 12 they checked; the release-full and packet verifiers were stopped by a usage limit, so those findings were reproduced here first. Every code fix has a check that fails on `ad0f293`.
- Reopened bookings judged from the following start.
- A refused text released on the next lease (`automation_release_refused_dispatch`).
- A 500 ms wait for an appointment save in progress.
- A message held past its appointment's start skipped.
- A move away and back kept.
- The exact and precedence-aware comparison, and receipts tied to their connection.
- bash 4.4 and no GNU coreutils for the operator scripts.
- Twelve synthetic refusals.
- The dependency check extended to `sms_dispatches`, `automation_messages` and `affinity_lock` (39 relations, 39 functions, 68 names) and read again on production.

The two refuted findings, stop rules across an ordinary reschedule, are kept as they were and listed for Chris's decision.

**Verified at `ac64770`.** Root and app TypeScript (78, as on the base), the build, full Vitest (7,473 passed, 40 skipped, 1 failed in the base's nine files), Deno (41), all SQL suites, `concurrency_v2.py` (11), all four harness modes, `release-full-synthetic.sh` and GitHub Actions (25 of 25).

**Review and fixes (round 7).** The round-6 fixes and then round 7's own were reviewed in two workflows: 29 findings, every one reproduced (the first workflow's 17 here, after a restart stopped its verifiers; the second's 12 by its own verifiers). Every code fix has a check that fails on an earlier version: fifteen appointment scenarios, a twelfth concurrency check and a two-save timing case, a channel test, and three synthetic `release-full` refusals.
- `automation_stood_again` (the one-save reopening, read again under the locks), `automation_stops_from` and `automation_runs.stops_from`, the paused-at-reopening interval only while the version published last still follows bookings, and index predicates on the appointment lookups.
- The move-back carry-on (`Appointment was moved back`), run after the cancellation carry-on, with the run's stop rules counted from the move back, and a run a reopening at another time replaced recorded as rescheduled.
- A final calendar status overrides a retracted outcome; the started skip needs the slot record and the calendar both passed; a provider result recorded while a run was stopped finishes its step; a hold minutes before the appointment is retried before it; the lock wait is bounded in all; an SMS attempt cancels its own unsent reservation in any mode.
- `release-full`: format 3 (field-by-field definitions, casts, catalog objects, disabled internal triggers), every receipt through `mgmt-api`, the rollbacks' refusal printed by install-stops, and fifteen synthetic refusals.
- The dependency check lists 70 names V2 creates and was read again on production (read-only, digests only; unchanged).

Decided this round, for Chris to confirm: a person's stop lasts for its own run, an appointment entered as cancelled is judged from that entry, and a message for a reopened booking counts from the reopening. Known and not fixed: a booking a paused automation kept and that is moved during the pause is not followed after the resume; a move away and back with a conversation or reply in between, all before the worker saw the move away, gives the first reminder again; a reply received after the booking and before a move back (between the moves, or before the move away) but verified only after the worker processed the move back ends the run the move back carried on.

**Review and fixes (round 7c).** A second review of round 7's fixes and of the packet reported 16 findings; its verifiers confirmed 15 and one in part. Two were high, both regressions in round 7: a move back made while the appointment was cancelled reset the stop basis, so a reply or conversation no longer ended the reminders once it was reopened; and a person's stop or a 7-day hold stop no longer held when a cancelled appointment was moved away and back and reopened at the same time. Fixed, each with a check that fails on round 7's second pass (seven new appointment checks, leads 136 to 150, and a sixteenth synthetic refusal), except the domain-key fix, which was checked on two scratch databases:
- The move back counts its stop rules from `automation_stops_from` (an ordinary move back from itself, one made while cancelled from the latest booking the automation followed while the appointment stood), and also carries the run on past a later run a cancellation stopped that nothing carried on.
- Reopened at the time a person's or 7-day hold stop followed, nothing starts, on that slot or another at the same time.
- Admission records the run a reopened booking replaced as rescheduled, so a paused automation's resume does too.
- A deletion the slot record missed ends the run ("Appointment was removed"); the final check no longer treats a missing calendar row as showing the slot's time.
- The started-skip rule counts a reopened booking from its reopening.
- The fingerprint reads what initdb created in the system schemas (`builtins`) and everything created there since (`catalog_objects`), and keys domain constraints by their domain; a sixteenth synthetic refusal changes built-ins. Production's three receipt queries, as they stood after this pass, were read on November 25 from 05:55 to 05:57 UTC: its `builtins` equals both images'.
- Documents: family and refusal counts, the final authorization's lock wording (AGENT_RULES and the function's comment), and the operator table's missing stops.
Kept, and listed for Chris: the late-verified reply across a move back above (the first release's reply cancellation decides it; replacing it would be an eighteenth replaced function).

**Review and fixes (round 7c, second pass).** Three reviewers and three verifiers tried to break the fixes above, and a fourth pair checked the packet: 11 findings (one found by two reviewers); the verifiers confirmed nine, one in part, and refuted one. One was high, the rest of round 7's same-time stop regression, which the first pass had fixed only in part (round 7's second pass failed the same cases): the run a move back carried on still looked replaced by a later run that a stop rule or a cancellation had already ended, so a person's or a 7-day hold stop did not hold at its time, and a cancellation taken back lost the second reminder (not a regression: earlier versions gave the first reminder twice there, or also lost the second). Fixed, each appointment fix with a check that fails on the first pass (leads 151 to 153 and 155 to 158):
- The move back records every later run it replaced as replaced ("Appointment was moved back"), one a stop rule or a cancellation had already ended included.
- A reopening at another time that a stop rule refuses still records the run the cancellation stopped as rescheduled, so a later ordinary move back carries that run on; the move back no longer needs a later run to exist.
- A deletion the slot record missed also ends a run started by an outcome, so a no-show follow-up is refused (found by two reviewers).
- `builtins` also reads the collations built into PostgreSQL, the rules on system views and an aggregate's parallel marking, and the fingerprint reads grants on `pg_toast` and any other schema named `pg_…`. Six edits that passed before now differ (checked on scratch databases; the committed refusals do not cover them): two built-in collations' names swapped, an aggregate's parallel marking changed, a system view's rule replaced or dropped, a `pg_toast` grant and a new `pg_` schema. Production read again on November 25 at 16:44 UTC: `builtins` (9,864 objects) equals both images'.
- Refuted, and pinned instead (leads 154, 159 and 160): a follow-up text for an appointment cancelled after its start and put back is skipped when the worker did not see the cancellation, and is not sent when the worker did either, because the cancellation ended the run and a run is not carried on after the start. Any recorded reopening counts, as for admission; sending it only when the worker missed the cancellation would make the answer depend on when the worker ran.
- Documents: the handoff's exact families, a local commit cited and a check claimed for the domain-key fix, the collation wording, the release plan's known limitations and three phrases.
Known, not fixed, found this pass: a no-show or held follow-up is still sent when a later outcome correction, or a move until the appointment's next save, was missed by the slot record (a capture gap); treating a calendar status that differs from the run's outcome as a change needs a decision on status saves made by background processes.

**Review and fixes (round 7d).** Four reviewers and four verifiers checked the revised packet against the code, the tests, the evidence and the readings: 24 findings (one high, five medium); the verifiers confirmed 22, one in part, and refuted one. The high one was the release plan's checksum table, still round 6's for five files; it is now filled from the committed files. Fixed in code, each with checks that fail on round 7c's code:
- `automation_refresh_appointment_runs`: when the appointment was cancelled and stood again after the run a move back carries on had ended, that run counts from the recorded reopening, as the cancellation carry-on does (a plain wait's `due_at` and the run's `paced_from` are raised to it), so the task after a plain wait, or a reminder sent late, is never paced from a moment while the appointment was cancelled. An ordinary move away and back changes nothing. Leads 161 to 166: two checks fail on round 7c's code; two controls and a guard pass on both. Its comment on a refused admission is corrected.
- `schema-fingerprint.sql`: `builtins` reads an aggregate's arguments, result and function attributes (volatility, strictness, security, leakproofness, cost, rows, support function, settings, language, source), the settings of range types (`pg_range`), each system relation's access method, tablespace and replica identity, and each system index's clustering, replica identity and validity; `catalog_objects` reads `pg_toast` apart from TOAST tables and their own indexes; the user-schema `aggregates` family reads the same function attributes apart from language and source. 23 edits of the system catalogs and four of a user aggregate that passed before now differ (scratch databases); a no-op, the built-in ICU collation's version and initial privileges still differ in nothing, as documented. Production read on November 25 at 19:39 UTC: `builtins` (9,870 objects) equals both images', and `catalog_objects` is empty.
- Documents: the final authorization's scope, the conditions of two known limitations, a task step after the start, the round accounts, times and counts.

**Review and fixes (round 7d, second pass).** Two reviewers and two verifiers tried to break those fixes: 11 findings (two high, three medium), nine confirmed and two in part. Fixed, each appointment fix with a check that fails on the reviewed code (leads 167 to 173; lead 174 guards the reopening's recorded time):
- `automation_admit_event`: a run started for a booking at another time records the run a cancellation stopped, whose reminders were for another time, as rescheduled in every case (it did so only for a reopened booking with no stop), so a reopening and a move the worker saw together, or a pause between them, no longer leaves that run "cancelled" for a later move back to start over and give the first reminder again (high, in earlier versions too). Both rollbacks were regenerated; only this function's pinned digest changed.
- `automation_refresh_appointment_runs`: the move-back floor compares the reopening with the earlier of the run's end and the recorded close of the slot it followed, so a late worker gets the same floor; and a retraction counts as a reopening only when it took back a cancellation (also one changed to another outcome first), so a No Show or Completed taken back moves nothing.
- `schema-fingerprint.sql`: every index on a TOAST table is left out of `catalog_objects`, so the copy an interrupted `REINDEX CONCURRENTLY` leaves cannot refuse a faithful restore (high, introduced in the first pass); an operator family member records its access method's name, not its number.
- `make-schema-bundle.sh`: stops before the dump when an index pg_dump would leave out exists, printing a count only; the handoff has a row for it.
- Documents: the aggregate and index wording, the plain wait's and the task's floor wording in AGENT_RULES, the handoff's note that `builtins` alone differing means a changed system catalog, and a cancellation the worker never saw, listed as a known limitation.
Production read on November 25 at 21:12 UTC with that text (`builtins` 9,870 objects, equal to both images'; `opfamilies`, `opclasses` and `operators` equal to a fresh database of either image with `ltree` 1.3 and `pg_trgm` 1.6, as on the stand-in; no `catalog_objects`), and at 21:14 UTC: no invalid index, and nothing in `pg_toast` but its TOAST tables and their indexes.

**Review and fixes (round 7d, third pass).** Two reviewers and two verifiers tried to break the second pass and checked the packet: nine findings (four medium, two the same regression), all confirmed. Fixed, each appointment fix with a check that fails on the reviewed code (leads 175, 176 and 178 to 180; lead 177 guards against counting too much):
- `private.automation_stood_again` is the one rule for a reopening, read from the appointment's change log: a save that leaves it open when it was cancelled after the save that last left it open (from Cancelled, or from No Show, Completed or a status the outcome record ignores, the cancellation on the same slot or carried to another by a move while cancelled, by a person or a calendar sync). `automation_refresh_appointment_runs` takes its latest reopening from it (the recursive walk of the slot's outcome record is gone), so a cancellation moved with the appointment and changed to No Show before it was taken back counts from that moment (medium, introduced in the second pass); a move back after such a detour counts from it; a booking first processed while cancelled and reopened that way starts its reminders; and a No Show taken back after a sync reopened the appointment no longer counts. `automation_capture_appointment_reopened` asks the same function for each save that opens the appointment, so a sync's reopening from No Show is seen. Both rollbacks were regenerated; only the observer's pinned digest changed.
- `schema-fingerprint.sql`: `relations` records a TOAST table's storage settings with the table that owns it, only where there are some, so readings without any are unchanged.
- `release-full` carries what a restore cannot: `extension-ownership.sql` (read by `make-schema-bundle.sh` between its two schema readings, through the same connection, into `extension-ownership.json`) records each extension's and member's owner and the initial privileges extension scripts recorded; `receipts.py` requires it, read in that window; `restore-full.sh` reproduces it with `extension-ownership-restore.sql` (`ALTER ... OWNER TO` for members, the extension's own owner and `pg_init_privs` directly) before the restored copy is compared with the receipt. Production's pgcrypto, uuid-ossp and pg_stat_statements belong to postgres, so without this a faithful copy of production would have been refused in acls, extensions, functions, relations and types. The synthetic source now has that ownership, and `edit-archive.py owner` makes the seventeenth refusal (a reading changed after it was taken).
- Documents: the plain wait's wording, a qualification of the task deadline rule, the TOAST and index wording, two fixes missing from the round's account, and `opfamilies` described against the stand-in.
Production read on November 25 at 23:43 UTC with the new fingerprint text (all 36 families equal the 21:12 reading), at 23:49 UTC (every extension's initial privileges; pg_net's grant postgres nothing), and on November 26 at 01:09 and 01:15 UTC (extension and member owners, member privileges), each confirmed by the server's digest of the text it received; counts and digests only.

**Review and fixes (round 7d, fourth pass).** Reviewers and verifiers tried to break the third pass and checked the packet: 14 findings (two high, three medium), 13 confirmed and one in part. Fixed, each appointment fix with a check that fails on the reviewed code (leads 181 to 191, 194 and 195):
- `private.automation_stops_from` reads the change log's window: a booking's opening save counts as standing only when it leaves the appointment open and no save since the one that last left it open has Cancelled as its previous or next status. One save that moves the appointment and opens it from No Show, Completed or an ignored status after a cancellation is judged as a save made while cancelled (medium).
- `private.automation_appointment_state`: the current slot's latest outcome reads as taken back only when it is a cancellation recorded with no signed-in person (`actor_kind` 'system') and `automation_stood_again` finds a reopening after it (medium; a decision for the inherited calendar-sync overwrite, release plan). A person's cancellation, No Show or Completed stands over a sync's save; the cross-slot case (moved while cancelled, then the sync's Scheduled on the new slot) still resumes. A status with no key reads as cancelled while the change log shows a cancellation since the appointment last stood.
- `release-full`: `restore-full.sh` restores in two passes (everything but ACL and DEFAULT ACL entries, the database's own ACL included in the first; then `extension-ownership-restore.sql`; then the held-back privileges in archive order) and takes the GraphQL bootstrap branch only when the archive has pg_graphql itself. The ownership step matches members by address, leaves owned sequences and multirange types to the objects they follow, uses `ALTER TYPE` for standalone composite types, checks every member's owner, refuses changes in schemas no fingerprint family reads, gives objects in no extension their initial privileges (production's GraphQL schemas), and rebuilds and checks the `pg_shdepend` rows for extension owners and initial privileges. `extension-ownership.sql` is format 2, with `shared_dependencies`; `receipts.py` requires it; `make-schema-bundle.sh` stops before the dump when a TOAST table has settings pg_dump would not carry. `run.sh synthetic-source` follows production's extension history (pg_graphql dropped; pgcrypto, uuid-ossp and pg_stat_statements created by postgres), and `release-full-synthetic.sh` makes eighteen refusals.
- Documented, not changed: an outcome change the slot record missed (a capture gap), and a booking first processed while No Show or Completed.
Production read on November 26 at 03:04 UTC (the current fingerprint, 36 families) and 04:41 UTC (shared dependencies: 14 rows, equal to what the restore rebuilds), each text confirmed by the server's digest; counts and digests only.

**Review and fixes (round 7d, fifth pass).** Two verifiers tried to break the fourth pass: eight findings (one medium). Fixed, each appointment fix with a check that fails on the checked code (leads 196 to 218):
- `automation_refresh_appointment_runs`' first-processed loop skips an automation whose booking run already followed the current slot, so a sync's cancel and reopen no longer repeats a finished follow-up of an automation with no appointment wait (medium), and the person's path no longer repeats it or starts a run after a person's stop.
- `automation_appointment_state` judges a retyped cancellation (source 'reclassified') by the outcome it restates, found by walking `supersedes_event_id` back past retypes, so a person's retype keeps a sync's cancellation the sync's.
- Comments: the change log records who saved (`actor_id`, empty for a sync); the cross-slot case is a policy choice left to the owner.
- `release-full` documents match what the scripts print; two gaps that stop the run (a privilege outside any extension granted and revoked by a role other than the owner; a member foreign-data wrapper owned by a role that is not a superuser) and the step's run-once rule are stated.

**Review and fixes (round 7d, sixth pass).** Three verifiers tried to break the fifth pass: 18 findings (four medium). Fixed, each appointment fix with a check that fails on the checked code (leads 219 to 250):
- `automation_refresh_appointment_runs`' first-processed guard counts only booking runs that ended after the appointment first stood at the current slot, read from the change log, and leaves runs a cancellation stopped to the carry-on and live runs to admission. The carry-on and the move back count only runs a booking started.
- `automation_admit_event`'s reopening path starts nothing at a time a booking run of the automation followed when that run finished or a person or the seven-day hold stopped it; a run with no appointment wait followed its booking's slot and the time the appointment last stood at before it ended. The ordinary path is unchanged, and the digest was regenerated in both rollback catalogs.
- The suite's booking helper reads the clock once, and lead 211 refreshes again as its label says.
- Documented: an Admin's stop during a carry-on must be retried, the `occurrence_id` index follow-up, the ordinary-move case of a finished run with no appointment wait, the retype walk's cost, a person's stop during the sync's rewrite (it holds the new slot), and a No Show or Completed taken back by a save that also moves the appointment.

**Review and fixes (round 7d, seventh pass).** Three verifiers tried to break the sixth pass: 20 findings (six medium, two introduced by the sixth pass). Fixed, each appointment fix with a check that fails on the checked code (leads 251 to 273):
- `private.automation_message_issue` holds a booking's message while the appointment is still ahead and its current slot holds an outcome other than a retraction ("The appointment has an outcome recorded"), as admission refuses such a slot (item 5).
- New private helpers `automation_stood_at`, `automation_run_holds` and `automation_time_held` state the times a booking run holds. Admission's reopening path, the cancellation carry-on (which no longer carries a run that never followed the current time on to a time another run holds) and the move back after a reopening (a later run that ended and does not hold the time no longer blocks it) all use them. Admission's digest was regenerated in both rollback catalogs; the helpers are V2-only and need no rollback change.
- `automation_refresh_appointment_runs`' first-processed guard also counts a live booking run that does not start over for the current time, so a paused automation keeps no booking while such a run follows the appointment.
- Documented: a time a finished run passed through and then left starts its sequence over on a reopening (rule (d) in the release plan); a finished run with no appointment wait holds its booking's time (a decision); runs are compared per automation across republished versions; a first reminder sent late goes out twice after an ordinary move back.

**Review and fixes (round 7d, eighth pass).** Three verifiers tried to break the seventh pass: 20 findings (four medium, all introduced by the seventh pass). Fixed, each with a check that fails on the checked code (leads 274 to 296):
- `private.automation_refresh_appointment_runs`: the carry-on records a passed-over run as rescheduled only when its reminders were for a slot; the move back lets a later run recorded as rescheduled for the current time block an earlier one, so exactly one run carries on; the lock loop and the carry-on also take up a run the seven-day hold ended for No Show or Completed, once the outcome is taken back before the start, at a time it followed.
- `private.automation_run_holds`: a failed run holds its time only once it gave something besides the message that failed; a given message is dated by `private.automation_messages.authorized_at`, else its intent's `created_at`; the hold stop's rule counts every later booking run; the run's end-time standing time is read once.
- Admission, the 25 pinned digests and both rollback files are unchanged.
- Documented: a person's stop made after an ordinary move was saved but before the worker processed it (a known limitation next to the Admin's stop during a carry-on).

**Review and fixes (round 7d, ninth pass).** Three verifiers tried to break the eighth pass: no regression, and one gap (medium, item 5). Fixed, with a check that fails on the checked code (leads 297 to 308; 21 checks, 793 in the suite):
- `private.automation_refresh_appointment_runs`: the carry-on also takes up a run the seven-day hold ended for No Show or Completed when the run had not reached an appointment wait and the appointment stood at the current slot's time when the hold ended it, once the outcome is taken back before the start, and only when no other booking run of the automation holds that time (`private.automation_time_held`).
- Admission, the 25 pinned digests and both rollback files are unchanged; of 120 automation and appointment functions only the refresh changed.
- `supabase/ops/automation_v2_dependency_check.sql` lists the seventh pass's three helpers (`automation_stood_at`, `automation_run_holds` and `automation_time_held`) among the 73 names V2 creates. Production, read again on November 27 at 06:33 UTC (read-only, digests only, the text confirmed by the server's digest), has none of them, and every digest is unchanged since November 24.
- Documented: the take-back repeats, as a reopening does, a step an earlier run gave at a time it passed through and then left, or that a stop rule ended (rule (d); a stricter take-back was tested); a run with no appointment wait that follows an ordinary move back gives that time's steps again where another run gave them or a person stopped it (a known limitation, as before this round); a time where the hold also ended an earlier run after it gave part of the sequence keeps only what that run gave; a message the provider accepted and then reported failed or undelivered is sent again at that time on another slot (a decision); an outcome the slot has no record of, taken back after the seven-day hold, resumes nothing (a known limitation).

**Verified at `0e589bd`.** Root and app TypeScript (78, as on the base), the build, full Vitest (7,473 passed, 40 skipped, 1 failed, in the nine files that fail on the base), Deno (42), all SQL suites (793 checks in the appointment suite), `concurrency_v2.py` (12), all four harness modes, `release-full-synthetic.sh` (eighteen refusals, 34 of 35 families exact) and GitHub Actions (all 25 jobs passed, the Dashboard browser check on its single re-run after the runner could not install its browser).

**Boundaries.** No push to main, merge, deployment, production migration, release-control change, enrollment, schedule or message. Production was read only: release controls, the replaced function's digest, the migration ledger, a format 2 schema fingerprint, the dependency check (November 24, 25 and 27, last on November 27 at 06:33 UTC with 73 names), casts, system-schema objects and internal triggers, the three receipt queries as they now stand (the Auth and canonical queries on November 25 at 05:56 and 05:57 UTC, the final fingerprint on November 26 at 03:04 UTC), an index check on November 25 at 21:14 UTC, and the extension readings on November 25 at 23:49 UTC and November 26 at 01:09, 01:15 and 04:41 UTC (counts and digests only). The complete-schema run itself needs Chris's bundle (handoff above).

## November 24, 2026 — Automations V2: production update, six approved fixes and the stopped-installation rehearsal

Chris approved on November 24, for draft PR #536 only: bringing the candidate up to date with production, the fixes in items 2 to 5, synthetic testing, and an isolated rehearsal against the complete current production schema (item 6). Production release, enrollment, scheduling and sending stay under separate approval. The approval named each fix, so this entry records that scope and what was delivered; the files are listed as edited. No existing table's row-level security policy changes.

**Base.** Production was rechecked read-only before integrating: both primary domains serve READY deployment `dpl_AZc2iNcS9XTY2nZ6p8hpqs3MeZ5Z`, built from `2128bb641afecae1bf45e6a3ce9b3e8b2e04b15b`, and the ledger holds 396 entries ending `20261123231917 contact_first_sms_sender`. The production branch through its release record `d4bf96e` is merged as `5faa6ac`. `src/contexts/TwilioContext.tsx` is byte-identical to `2128bb6`, and AI Local Presence, the From selector and the first agency text are as released. The only change this branch makes to the contact screen is item 5's pilot-only phone layout. The seven V2 files moved from `20261122100000`–`100600`, which would sort before production's tail, to `20261124100000`–`100600`.

1. **Production integration.** As above. The phone and dialer regressions run with the Automations suites (verification below).
2. **Event-time task deadlines.** `private.automation_runs.paced_from` holds the moment later steps count from: the event at admission, then the end each wait was given. `automation_create_task` makes a task due its offset after `paced_from`, so a 9:00 entry with a five-minute offset is due 9:05 however late the worker first reaches it, and a replay leaves it unchanged. A task after an explicit Wait counts from that wait's scheduled end. A run that carries on after its appointment stood again never counts from a moment while it was cancelled. The builder's Create task step says how the due time is counted.
3. **Only genuinely unanswered inbound calls.** `private.automation_inbound_evidence` reads the call row and its route attempt: answered, missed, ambiguous (still live, an accepted phone leg with no bridge result, or an unconfirmed bridge) or conflicting. Only missed creates a task or callback; ambiguous and conflicting hold with a plain reason and never time out into a missed call. An answer confirmed late (`automation_observe_answered_call` on `calls` and `inbound_route_attempts`) dismisses the shared callback (`closed_reason = 'answered'`) and closes the run's still-open automated task with a note; a share lock on the call row, taken by task creation before it reads the call, orders that against a task being made at the same moment. The callback list takes up to 100 from each group (the viewer's own claims, open callbacks due soonest first, other agents' claims), and its counts come from the server, so neither newer claims nor many open callbacks hide anything or make the header read "0 open".
4. **Cancel, move while cancelled, reopen.** `private.automation_capture_appointment_reopened` observes the appointment change log for a reopening the slot and outcome records cannot show. The latest run a cancellation stopped carries on exactly once; when its reminders were for the old time it starts over for the new time through the normal admission, as a move of an appointment that stood does, whatever order the worker sees the changes in. A verified reply in between keeps a stop-on-reply run ended. Live texts and emails stay lead-only: the worker skips them for a client or recruit, and the builder preview has a Test contact choice that shows the skip. Internal tasks run for every eligible contact.
5. **Confirm issuance on a phone, pilot scope, one save message.** For an agency in the pilot, the contact screen below 768 px pans sideways, opening on the same right-hand view as before (Call, Schedule, follow-ups); the agent pans to the policies, taps the policy row and Confirm issuance. Every other agency keeps the production layout. Issuance confirmation (control, list and server write) and the Inbounds callback surface are scoped to the pilot flag on the server and in the browser, and verified for a pilot and a non-pilot agency. The mobile builder reports a save once, in the toolbar's saved-state line.
6. **Installation rehearsal.** `e2e/automations-local/install-stops.sh` (`run.sh install-stops`) stops after each of 0 to 6 files and checks CRM saves, a failing next file, a repeated file, resuming to exactly the clean installation and its rollback, and backing out with `rollback/20261124100600_automation_v2_stopped_install.rollback.sql`. `supabase/ops/automation_v2_install_state.sql` reports which files are in, and a back-out or full rollback; the files refuse to install over either. The complete production schema was not available to this session; `supabase/ops/automation_v2_dependency_check.sql` compared every relation and function V2 depends on instead. What is missing is recorded in the release plan.

**Migrations.** The seven V2 files changed in place (none is applied anywhere): `paced_from`; the inbound evidence, settlement, observer, list and pilot checks; the reopening observer and resume logic; `policy_issuance_available()` and the pilot checks on issuance; and a guard at the top of each file. The full rollback and the new stopped-install back-out are generated from the same fingerprints.

**Files edited, besides the migrations and their rollbacks.** `supabase/ops/automation_v2_install_state.sql`, `supabase/ops/automation_v2_dependency_check.sql`; `supabase/tests/automation_v2_tasks.sql`, `automation_v2_inbound.sql`, `automation_v2_appointments.sql`, `automation_v2_policies.sql`, `automation_v2_rollback.sql`, `automation_upgrade.sql`, new `automation_install_stop.sql`; `supabase/functions/_shared/automations/blockRegistry.ts`, `blockHandlers.ts`, `graph_test.ts`; `src/integrations/supabase/types.ts`; `src/lib/inbounds/contracts.ts`, `src/hooks/useInboundCallbacks.ts`, `src/components/inbounds/RoomCallbacks.tsx`; `src/components/workflows/AutomationReview.tsx`, `AutomationEditor.tsx`, `editor/EditorToolbar.tsx`, `inspector/fields/TaskFields.tsx`, `review/PreviewForm.tsx`, `review/ReviewSteps.tsx`, `review/previewInput.ts`; `src/components/contacts/FullScreenContactView.tsx` (class changes and one hook call, the documented exception), new `src/hooks/usePolicyIssuanceAvailable.ts`; tests `roomCallbacks.test.tsx`, `editorIssues.test.tsx`, new `previewContacts.test.tsx`, `taskDue.test.tsx`, `usePolicyIssuanceAvailable.test.tsx`; harness `upgrade.sh`, `legacy-upgrade.sh`, `rollback-rehearsal.sh`, `run.sh`, `concurrency_v2.py`, `v2-editor.mjs`, `v2-crm.mjs`, `mobile-keyboard.mjs`, `release-cutover.mjs`, `README.md`, new `install-stops.sh` and `install-catalog.sql`; `vercel.json`; `scripts/verify_reports_frontend.py` (its runtime-error failure now names the error); `AGENT_RULES.md`, this file, `WORK_LOG.md`, `docs/plans/automations-v2/` (release plan, context snapshot, evidence gallery, production and fixture fingerprints).

**Verification commands.** `npx tsc --noEmit`; `A2P_BASE_SHA=d85434f635bbf2d4118781e6d254798eef699363 node scripts/verify-a2p-types.mjs`; `npm run build`; `npx vitest run`; Deno tests under `supabase/functions/_shared/automations/`; `bash e2e/automations-local/run.sh` (builder), `release`, `backend-first` and `install-stops`; every `supabase/tests/automation_*.sql` suite inside those runs.

**Independent review (November 24).** Five reviewers, one per area, tried to break the fixes on scratch databases and replica pages, and a verifier re-checked every finding: 17 findings (one found by two reviewers), all confirmed. The fixes are in `4dc3575`, `7a027ee` and `b9bcde6`, each code fix with a check that fails on the previous code; the 768 to 1023 px contact-screen clipping predates V2 and is left for a decision. The objects those fixes added are `private.automation_v2_backed_out()` (created only by the back-out) and the guard at the top of each V2 file; the hook, the new tests and the two two-connection checks in `concurrency_v2.py` are in the lists above.

**CI follow-up (November 24).** Tracing the Reports check's intermittent "New unhandled runtime error" found timers in the Dialer page and `TwilioContext.tsx` that outlive their tests; both predate this branch and are left for separate changes, TwilioContext because it stays as released. It also found one cause in this branch: `src/hooks/useInboundCallbacks.ts` now stops reading or updating the callback list once the Inbounds work area closes (`345d773`, with two tests in `roomCallbacks.test.tsx`). A rerun after 06:00 UTC showed that `e2e/automations-local/v2-crm.mjs` counted workflow E's confirmation on days when its Chicago date matched the browser's date; it now counts only the phone's own row (`a12f73a`).

**Boundaries.** No push to main, merge, deployment, production migration, release-control change, enrollment, schedule or message. Production was read only. Decisions left for Chris: opening issuance confirmation, the callback list or the phone contact pan to agencies outside the pilot; the 768 to 1023 px contact-screen clipping that predates V2; and whether to rehearse on the complete schema archive before the migrations.

## November 22, 2026 — Automations V2: refreshed builder, simpler message editor and five workflow capabilities

Chris approved this plan on November 22 for an isolated feature branch, local migrations, synthetic testing and a reviewable draft pull request. Production migrations, Edge or Vercel releases, enrollment, scheduling, delivery and any contact with real customers each need a separate exact approval. No existing table's row-level security policy is changed by this plan. Two new tables are created with row-level security on (one SELECT policy on `policy_issuance_confirmations`; none on `inbound_callbacks`, which is used only through functions) and are listed for review below.

**Base.** Work happens on `claude/cool-maxwell-15hyq7`. It starts from PR #534's head `d85434f635bbf2d4118781e6d254798eef699363`, which contains the deployed pilot frontend `666387b06236281a1e61b1d0fc765284bc63cd99`, the From-selector release `b1a1d31f4330c750af73b2817f40b5234ab96ad1`, PR #535's `21bc8709a24cc35bb0d472be4ca1facf0e76d98b` and the sticky-number prerequisite `f459ae72940a81fc9442cc163bfe71b5f23a1ee1`. Main's only newer commit, `83a0ed509be89274d18b229239a3112de0a5dbf6` (design standard), is merged in as `0e49940`. The draft pull request targets `feat/self-service-automations`. The branch is excluded from Vercel deployments in `vercel.json` before its first push. The production ledger was read on November 22 and ends at `20261122001044` with 395 entries, so every new migration version sorts after it.

**Findings that shape the build.** Main does not contain the builder. Tasks already store a timestamp but the interface treats every task as date-only. A saved disposition has one canonical receipt, `private.dialer_disposition_receipts`. Appointments have a canonical occurrence and outcome chain (`private.appointment_occurrences`, `private.appointment_outcome_events`). An inbound call is one parent `calls` row whose only answer proofs are `agent_id` and `outcome = 'forwarded_answered'`. A policy is a stable identity in `private.policy_identities` and a sale is one `wins` row; nothing records issuance today. The existing harness fixture loads 33 historical migrations and lacks several of these objects, so the fixture is widened to the 105 historical migrations that replay cleanly on a pristine database. The 17 that need production-only preimages, organization data or release gates stay out and are listed in the context snapshot. Both existing harness modes pass on the widened fixture before any feature edit.

1. **Shared graph and registry.** Add optional per-step `meta` (`name` up to 80 characters, `description` up to 500, plain text) beside `config`. Register `disposition_recorded`, `appointment_booked`, `appointment_outcome_recorded`, `inbound_call_missed`, `sale_recorded` and `policy_issuance_confirmed` triggers, the `create_task` action, `wait_until_before_appointment` timing and `send_sms` version 2, which has no author-supplied purpose. Each block declares its picker group, search keywords, a readable summary and the triggers it is valid after. One workflow field catalog serves validation, preview and execution, with appointment date and time offered only after an appointment trigger. Saved-message tokens from the manual catalog are mapped explicitly where an equivalent exists and reported by friendly name where none does. Graph settings gain optional stop rules for a booked appointment and a later successful contact, plus an `after_end` re-entry option; existing values keep their meaning. Format stays 1. Older clients parse strictly, so they open newer graphs for inspection and cannot overwrite them.
2. **Authoring SQL.** Replace the editability, validation, trigger-detection, overlap and publish routines in a forward migration so they understand step metadata, the new blocks and trigger-specific availability. Publishing resolves each version 2 SMS step's purpose on the server: an unchanged agency saved message with a recorded purpose keeps that purpose, anything else requires marketing consent. The result is pinned per published version in a private table. Version 1 steps and already published versions keep their stored purpose.
3. **Typed events and runs.** Events and runs gain a typed contact (lead, client or recruit), an optional contact for unidentified callers, event facts and a re-entry scope (the contact for lead, campaign and disposition events; the appointment, policy or call for the others). New events are captured by exception-safe observers on committed writes with a bounded lock wait: the disposition receipt, appointment occurrences and outcome events, the inbound parent call reaching a terminal state, the sale row and the new issuance record. Stop rules are evaluated when work is claimed, inside each action and when an unfinished run would block re-entry. No dialer, calendar, carrier or Twilio writer is edited and no browser emits events.
4. **Tasks.** `public.tasks` gains `all_day` (default true, so existing tasks behave as today) and a nullable `automation_run_id`; `created_by` becomes nullable only for automation-created rows, guarded by a trigger so browser roles cannot forge that provenance. A service-role function creates the task for the contact's current active assigned agent exactly once per run and step, holds visibly when there is no active owner, stops when the contact was converted or removed, and skips when the same workflow step already has an open task for the same contact, appointment, policy or call. It writes nothing to calls. Contact task and follow-up views show the real due time for timed tasks.
5. **Appointments.** `wait_until_before_appointment` anchors to the current open occurrence. Day offsets use the agency time zone when one is configured and exact 24-hour multiples otherwise. A reschedule re-anchors a waiting run, a cancellation or deletion stops it, and a reminder whose time already passed is skipped unless the author chose to continue. Explicit human Held and No-show outcomes are events. Existing agent reminders are untouched.
6. **Inbound callbacks.** A missed inbound event is captured once per parent call. When the caller is a known contact with an active responsible agent the task step creates an ordinary task. Otherwise it creates one `public.inbound_callbacks` row per call (new table, organization-scoped, read and claimed only through functions). Claiming is one conditional update. Incomplete bridge evidence holds the step; a confirmed answer stops it. The Inbounds work area lists callbacks with Claim, Release and Done. Calling back stays a user action through the existing dialer.
7. **Policy follow-through.** `sale_recorded` fires for a new sale with a policy identity and live provenance. `public.policy_issuance_confirmations` (new table) records one confirmation per policy with organization, actor, date and request key through `confirm_policy_issuance`, authorized like the sale writers. The individual policy shows a small Confirm issuance action. A sale, effective date or legacy issue date never triggers delivery. Historical and legacy policies are recorded without starting follow-up.
8. **Builder refresh.** One Create automation button opens a blank unsaved canvas. Desktop shows Canvas or List with the selected step's settings on the right and the workspace height filled. Phones show a compact timeline and open settings in a sheet. Cards carry a category icon, title and configuration summary. The add-step picker is searchable, grouped under Triggers, Actions, Timing and Conditions, and limited to valid choices. Persistence reads Save draft, Save & review, Publish version, with saved state and the actual enrollment and message delivery status, shown as Unknown when a lookup fails. Archive uses a dialog. Shared status badge variants are added once to the Badge primitive and the design standard.
9. **Message editor and step details.** SMS and email open on an editable Message box (plus Subject for email). The template selector, "Write my own" and the purpose question are removed. Use saved message fills the fields, keeps them editable and asks before replacing existing wording. Insert field sits beside every personalizable input, inserts at the caret or over the selection and returns focus. Every step has a collapsed Step details section with optional name and description.
10. **Verification and delivery.** Extend native SQL, Deno, Vitest and browser suites; run both harness modes; capture 1440 px and 375 px in both themes; write the work log entry, context snapshot, release and rollback plan and narrow AGENT_RULES additions; open the draft pull request.

**New migrations (forward files under `supabase/migrations/`, each with a guarded file under `supabase/migrations/rollback/`).**
`20261124100000_automation_v2_authoring.sql`, `20261124100100_automation_v2_events.sql`, `20261124100200_automation_v2_tasks.sql`, `20261124100300_automation_v2_appointment_timing.sql`, `20261124100400_automation_v2_inbound_callbacks.sql`, `20261124100500_automation_v2_policy_issuance.sql`, `20261124100600_automation_v2_runtime.sql`. The four applied pilot files are not edited. Rollbacks drop the new observers and restore the pilot function bodies while keeping every table, column, saved graph, version, execution, receipt and business record.

**Intended source and test files, listed before implementation.**
- Planning and closeout: `implementation_plan.md`, `WORK_LOG.md`, `AGENT_RULES.md` (narrow Automations V2 invariants), `docs/plans/automations-v2/context-snapshot.md`, `docs/plans/automations-v2/release-plan.md`, `docs/plans/automations-v2/evidence/`, `docs/design/AgentFlow_Design_Standard.md` (badge variants adopted), `vercel.json`.
- Shared runtime: `supabase/functions/_shared/automations/graph.ts`, `blockRegistry.ts`, `blockHandlers.ts`, `runtime.ts`, `channel.ts`, new `fields.ts`; tests `graph_test.ts`, `runtime_test.ts`, `channel_test.ts`, new `fields_test.ts`. `_shared/workflowMergeFields.ts` and its legacy callers keep their contract.
- Typed API: `src/lib/automation-api.ts`, `src/lib/automation-channels.ts`, `src/lib/automation-release.ts`, `src/integrations/supabase/types.ts`.
- Builder, under `src/components/workflows/`: `WorkflowList.tsx`, `AutomationEditor.tsx`, `AutomationBlockPicker.tsx`, `AutomationBlockPanel.tsx`, `WorkflowCanvas.tsx`, `OrderedWorkflowSteps.tsx`, `AutomationReview.tsx`, `AutomationReleaseStatus.tsx`, `AutomationActivity.tsx`, `useAutomationOptions.ts`, `lib/draftGraph.ts`; new `editor/` (`useAutomationDraft.ts`, `EditorHeader.tsx`, `EditorWorkspace.tsx`, `RunSettingsCard.tsx`, `ArchiveDialog.tsx`), `canvas/` (`StepNode.tsx`, `InsertEdge.tsx`), `steps/` (`StepRow.tsx`, `stepSummary.ts`, `blockMeta.ts`), `picker/BlockCommandList.tsx`, `inspector/` (`StepInspector.tsx`, `StepInspectorSheet.tsx`, `StepDetailsFields.tsx`, `InsertFieldMenu.tsx`, `useInsertAtCursor.ts`, `SavedMessageMenu.tsx`, `fields/TriggerFields.tsx`, `fields/EventTriggerFields.tsx`, `fields/TimingFields.tsx`, `fields/MessageFields.tsx`, `fields/TaskFields.tsx`), `review/` (`PreviewForm.tsx`, `ReviewSteps.tsx`), `list/AutomationListRow.tsx`. Shared: `src/components/settings/MergeFieldsPopover.tsx` (optional caller-provided catalog; its existing consumer is unchanged), `src/components/ui/badge.tsx`, `src/index.css`, `tailwind.config.ts`.
- Task, Inbounds and policy surfaces: `src/lib/taskDates.ts`, `src/lib/contactFollowUps.ts`, `src/lib/tasksApi.ts`, `src/components/contacts/TasksPanel.tsx`; `src/lib/inbounds/api.ts`, `src/lib/inbounds/contracts.ts`, new `src/hooks/useInboundCallbacks.ts`, new `src/components/inbounds/RoomCallbacks.tsx`, `src/components/inbounds/RoomWorkspace.tsx`; new `src/lib/policyIssuance.ts`, new `src/components/contacts/PolicyIssuance.tsx`, `src/components/contacts/ClientPolicies.tsx`. Read as contracts and left unedited: `src/contexts/TwilioContext.tsx`, `src/pages/DialerPage.tsx`, `src/lib/dialer-disposition.ts`, `src/lib/appointmentPersistence.ts`, `src/lib/appointmentOutcome.ts`, `src/lib/inbound-call-labels.ts`, `src/lib/policySaleRecording.ts`, `src/lib/profile/normalized-policy.ts`, `src/lib/dashboard-callbacks.ts`, `src/components/contacts/AddTaskModal.tsx`.
- Tests: `src/components/workflows/__tests__/` (updated and new suites for the editor, picker, inspector, message editor and summaries), `src/lib/__tests__/taskDates.test.ts`, `src/lib/__tests__/contactFollowUps.test.ts`, new suites for `TasksPanel`, `RoomCallbacks` and `PolicyIssuance`; `supabase/tests/automation_v2_authoring.sql`, `automation_v2_events.sql`, `automation_v2_tasks.sql`, `automation_v2_appointments.sql`, `automation_v2_inbound.sql`, `automation_v2_policies.sql`, `automation_v2_rollback.sql`, with the existing `automation_*.sql` suites kept passing; `supabase/tests/automation_upgrade.sql`.
- Harness: `e2e/automations-local/upgrade.sh`, `run.sh`, `legacy-upgrade.sh`, `builder.mjs`, `exercise.mjs`, `mobile-keyboard.mjs`, `release-controls.mjs`, `release-cutover.mjs`, `concurrency.py`, `README.md`, new `v2-workflows.mjs`, `v2-worker.ts`, `v2-editor.mjs`; `scripts/tests/automations/channel-transport.ts` only if the synthetic transport needs a new case.

**Verification commands.** `npx tsc --noEmit`; `npx tsc -p tsconfig.app.json --noEmit` compared with the 78 inherited diagnostics through `A2P_BASE_SHA=d85434f635bbf2d4118781e6d254798eef699363 node scripts/verify-a2p-types.mjs`; `npm run build`; focused Vitest on the changed workflow, contact, inbounds and library suites plus the phone and CRM regression suites that guard the dialer, dispositions, follow-ups and Conversations; Deno tests under `supabase/functions/_shared/automations/` and `_shared/sms/`; every `supabase/tests/automation_*.sql` suite on PostgreSQL 17.6 through the harness; `python3 e2e/automations-local/concurrency.py`; `bash e2e/automations-local/run.sh` and `bash e2e/automations-local/run.sh release` with synthetic contacts, events and transports and a loopback-only browser. The run checks blank Create then Back with zero writes, distinct Save draft, Save & review and Publish version outcomes, saved-message selection and replacement protection, caret insertion, email subject rendering, SMS purpose enforcement, old and new graph round trips, historical step names, tenant isolation, roles, concurrent edits and all five workflows from their normal entry points with duplicate events, reschedule and cancel races, concurrent inbound claims, two policies on one client and missing sender or consent evidence.

**Boundaries.** No push to main, merge, deployment, production Supabase or Vercel change, enrollment, delivery or real contact. No edit to `TwilioContext.tsx`, `DialerPage.tsx`, the disposition, booking or sale writers, or any applied migration. Scope changes are recorded here. The additions listed under Delivered against this plan were recorded after their files were edited.

**Delivered against this plan (recorded November 22, 2026).** The ten numbered items are built and verified locally. Nothing was released. Differences from the lists above:

- **Rollback.** One guarded file, `supabase/migrations/rollback/20261124100600_automation_v2.rollback.sql`, covers all seven migrations because they are released together. It restores the sixteen first-release function bodies, turns the six V2 observers into no-ops and leaves their triggers attached, stops and pauses only work that needs V2, and keeps every table, column and row. It also adds three guard triggers that keep work needing V2 from starting again until V2 is installed again.
- **Stale edits.** `save_automation_draft`, `publish_automation` and `automation_session_transition` now raise `PT409` instead of SQLSTATE 40001. PostgREST retries 40001 without limit, so a stale save never answered. This was found during browser verification and added to the authoring migration. The first-release suites `automation_authoring.sql`, `automation_runtime.sql` and `automation_sessions.sql` accept either code.
- **SQL suites.** Event coverage lives in the task, appointment, inbound and policy suites, so there is no separate `automation_v2_events.sql`. `automation_v2_rollback.sql` was added as planned.
- **Harness.** Added `concurrency_v2.py`, `rollback-rehearsal.sh`, `backend-first.mjs`, `inflight-before.sql`, `inflight-after.sql` and a `backend-first` mode in `run.sh`. The V2 workflow script uses the existing worker and synthetic transport, so `v2-worker.ts` was not needed. `fixture.mjs` and `work.mjs` changed by a few lines.
- **Builder files.** The editor was split slightly differently from the names listed: `editor/` holds `useAutomationDraft.ts`, `EditorToolbar.tsx`, `WorkflowWorkspace.tsx`, `RunRules.tsx`, `ConfirmDialog.tsx`, `EmptyWorkflow.tsx`, `IssueMark.tsx` and `StepGlyph.tsx`; `picker/` holds `BlockChoices.tsx`; `inspector/` adds `PersonalizedField.tsx`, `ReplaceMessageDialog.tsx`, `StepSettings.tsx`, `stepConfig.ts`, `savedMessages.ts` and `fields/SenderField.tsx`; `list/` holds `statusBadges.ts`. `AutomationBlockPanel.tsx` was removed. `MergeFieldsPopover.tsx` was left unchanged. `src/components/contacts/TaskRow.tsx` was added so `TasksPanel.tsx` stays small.
- **Independent review (November 22–23).** Eight of nine reviewers reported 42 findings (the ninth, requirement and documentation coverage, was stopped by a usage limit and finished in the second pass); the fixes and the few accepted limitations are listed in the context snapshot. Scope additions for those fixes: `src/components/settings/WorkflowBuilder.tsx` (a reopened draft waits for its current record, and a failed background read no longer replaces an open editor), `src/hooks/useContactFollowUps.ts` (exports its clock interval only), the new tests `src/components/workflows/__tests__/draftReopen.test.tsx` and `editorIssues.test.tsx`, an index on `private.appointment_occurrences(organization_id, contact_id) WHERE seq = 1`, a `held_since` column on `private.automation_runs`, an `available_at` column on `private.automation_intake_recovery`, and `private.automation_mode_unverified`. The `public.tasks` check is now added `NOT VALID`. No existing row-level security policy changed.
- **Second independent pass (November 23).** Four checkers tested the fixes and finished the requirement and documentation review; 15 of 18 findings were confirmed and are listed in the context snapshot. Scope additions: `private.automation_restarts_for_new_time` (replacing the passed-wait check), `private.automation_waiting_out`, an index on `private.automation_runs(organization_id, event_id)`, `private.automation_v2_loosened_text` in the rollback file, `e2e/automations-local/v2-crm.mjs` (the changed CRM screens in a real browser, with `run.sh` serving the app again with the Inbounds room option on for it), a touch scenario in `v2-editor.mjs`, and an optional context-settings argument on `session()` in `e2e/team-open-local/lib.mjs`.
- **Third independent pass (November 23).** Three checkers tested the second round of fixes; all 10 findings were confirmed and are listed in the context snapshot. Scope additions: a `reminded_for` column on `private.automation_runs`, `private.automation_awaits_restart` (the claim leaves a run alone while its new appointment time awaits admission), `private.automation_v2_steps_needed` in the rollback file, and `keepCharacters` in `src/components/workflows/inspector/stepConfig.ts`.
- **Fourth independent pass (November 23).** Two checkers tested the reschedule redesign and the rollback guards; 4 of 5 findings were confirmed. Scope additions: `private.automation_appointment_state` reads the appointment's own final status for a slot without an outcome, and the rollback file adds `private.automation_v2_refusal`, `private.automation_v2_publish_guard` and a guard trigger on `public.workflows`.
- **Verification.** Results, inherited failures and limits are in `docs/plans/automations-v2/context-snapshot.md`. The release order, rollback and live dependencies are in `docs/plans/automations-v2/release-plan.md`.

## November 21, 2026 — PR #534 primary builder-only agency pilot

Chris authorized branch corrections, synthetic verification and a draft PR update. First preserve the verified live client b1a1d31f4330c750af73b2817f40b5234ab96ad1 and its documentation-only closeout 21bc8709a24cc35bb0d472be4ca1facf0e76d98b by merging their history into the draft branch at 2b82ab1cacaacef145329b9d20a646c3685fa420. Keep named From, sticky voice and SMS, Quick Call, floating dialer, contact screen, Voice.js single-leg connect, re-entry guards and telemetry. Limit the contact integration to the existing organization- and contact-scoped Automations Activity. Verify these contracts against the live source and production design standard.

1. Use the actual live frontend as the old client in e2e/automations-local/release-builds.sh. Cover opening and abandoning an empty canvas via Back without Save draft or Review & publish in e2e/automations-local/builder.mjs. Start with both execution switches off. Run the signed-in View As, scoped database, channel, synthetic browser and rollback suites. Run root and application TypeScript, Vite, Vitest, the relevant phone and CRM regressions, and inspect hosted CI on the pushed draft. Compare failures to the live frontend.
2. Preserve the four migration files and operator visibility script byte for byte. Supplement the pinned audit with counts of active definitions and versioned steps. Use aggregate checks for legacy and versioned graphs, runs, steps, dispatch intents, logical messages, attributed SMS/email and all three agency controls before release, before visibility, after showing, and after the Back check. Record installation effects separately from any later author action.
3. Update docs/plans/2026-11-21-automations/builder-only-release.md, its context snapshot and WORK_LOG.md. The owner waived the complete-schema rehearsal only for this builder-only pilot. Keep the gap visible and retain the separate execution, scheduler, channel-eligibility and timezone requirements.
4. Request one exact production approval after isolated checks. Target only agency a0000000-0000-0000-0000-000000000001 on primary Vercel agentflow and Supabase jncvvsvckxhqgqvkppmj. Pin the immutable frontend SHA, Pacific window, known primary rollback deployment, four ordered migration checksums, hide operation and installation-wide grants/Settings impact. The approved sequence will recheck the alias/ledger/global counts, stage and promote the verified client, apply only the four named migrations, inspect ledger/grants/advisors, and then show the builder for the pilot with enrollment and dispatch off everywhere. Use a fresh authorized sign-in for Create → blank canvas → Back. Write actual deployment receipts after approval. Current authorization ends before any production mutation.

## November 21, 2026 — Contact From number names are live

Chris approved release of `b1a1d31f4330c750af73b2817f40b5234ab96ad1` to the primary frontend. Both AgentFlow production domains now point to Vercel deployment `dpl_4ep4y3sDxcb4kuUpEqgey9fX9ZNU`. A signed-in check verified the Denver, CO name beside its phone number, the matching number in the confirmation and the original selection after Cancel. All eight GitHub Actions workflows passed on the released source. The release and verification are complete. [Work log](WORK_LOG.md)

## November 21, 2026 — Restore names in the contact From dropdown

Chris approved the frontend correction. At the start of the fix, the primary site ran `553f89d`. The review branch started from `f459ae7`, its documentation-only successor on PR #531.

1. In `src/components/contacts/FullScreenContactView.tsx`, include each phone number's row ID and organization in the existing inventory read. Scope the display data to the current viewer and contact so an empty result or late response cannot show a previous agency's labels.
2. In `src/components/contacts/ContactFromNumberControl.tsx`, show the saved name and formatted number in each eligible option and the selected value. An unnamed or unmatched row uses the formatted sender number. Keep option membership, IDs, confirmation, assignment and sender behavior authoritative in the existing contact-number model.
3. Extend `src/components/contacts/__tests__/fullScreenContactViewFromNumber.test.tsx` to cover named and unnamed numbers, selection, eligibility and delayed data across agency changes. Verify the existing call and SMS paths with synthetic fixtures.
4. Run the scoped Vitest suite, `npx tsc --noEmit`, the application type-check against the base, scoped ESLint, and the Vite build. Record results newest first in `WORK_LOG.md` and submit the frontend change for review. These two documentation files and the three paths above are the intended changes. Production release requires separate approval.

Hosted verification of the first candidate exposed two expectations from before the approved contact-selector release. Update the synthetic inventory in `scripts/tests/sms-responsiveness/stubs/supabase.ts` and the ready-contact check in `scripts/tests/sms-responsiveness/verify-number-preview.mjs`. Verify the selected label, its ID, Send actionability and zero dispatch. Update only the expected released byte hash and its description in `src/pages/__tests__/dialerPageReportsV2Exceptions.test.ts` after comparing the live, base and candidate dialer source. Re-run the checks on the review branch. The two application files listed above contain all runtime edits.

## November 21, 2026 — Contact FROM dropdown simplification is live

Chris approved the exact primary-only frontend release of `553f89d3a647770a6c722e4ae4ba89b15b2a3b09`. It became READY at **10:53:12 AM Pacific** as `dpl_Ces2SKbmdQrjHJ3XyYwopGZebt7U`; both fflagent.com domains resolve to this source. Assigned Number is the saved default without a phone icon, channel caption or separate Change control. The header FROM controls calls and texts, with a compact alternate-number confirmation and optional permanent assignment checkbox. The signed-in live contact screen, confirmation and cancellation were verified without communication or assignment mutation. See [the focused plan](docs/plans/2026-11-21-contact-from-dropdown/implementation_plan.md) and [production release record](docs/plans/2026-11-21-contact-from-dropdown/production-release.md).

Implementation, isolated verification and the approved primary frontend release are complete: 235 focused tests and ten grouped browser scenarios pass, root TypeScript and Vite build pass, app TypeScript retains the same 78 inherited diagnostics, and scoped lint adds no errors or warnings. Independent review is clear. See [verification](docs/plans/2026-11-21-contact-from-dropdown/verification.md). Automatic number setup and unrelated work are preserved. No backend, mode, assignment, provider, main merge or secondary-project operation occurred. PR #531 remains draft and unmerged; release closeout is documentation only and does not alter the running pin. No further release approval is needed for this update.

## November 21, 2026 — Assigned Number in contact details is live

Chris approved the primary-only frontend release of `eaf83fa9fb946bec94a3f6c646ae8aaeb17fd68b`. It became READY at 9:35:23 AM Pacific as `dpl_5J1GgpEXDLdY1n4Pu3qQy2G2HNf4`; both fflagent.com domains resolve to this exact source. Assigned Number is in the left contact details and the Calls / Texts strip above the full-contact composer is removed. The authenticated production contact view was verified read-only. The shared sender model, temporary choices, send guards and automatic number setup are preserved. See [the focused plan](docs/plans/2026-11-21-assigned-number-ui/implementation_plan.md) and [production closeout](docs/plans/2026-11-21-assigned-number-ui/production-release.md). No backend, main merge or secondary-project operation was performed. This update needs no further release approval.

## November 21, 2026 — Automations release preparation · PR #534

Chris requested isolated release preparation on `624ea7cc4566e1a65fb48eac2ae10bd5dbeb7df6`. Report actual enrollment and dispatch controls in the authoring UI and verify all four combinations. Rehearse the exact four candidate migrations, populated workflow preservation, old signed-in sessions, zero installation side effects and a data-preserving visibility rollback. Compare the rehearsal baseline with the current production catalog and record any missing native source explicitly. Prepare separate builder-only and execution decisions. Trace the scheduler and verified channel inputs from intake to handoff, including expiry and refresh.

The builder remains blank. Visibility is targeted per agency while both execution controls are off. The release packet records the exact artifacts and prerequisites for a subsequent approval. All writes in this phase belong to the isolated fixture, feature branch and draft PR.

## November 21, 2026 — Self-service Automations builder

Chris approved isolated Milestones 1–4 on 1536db4d957f256b5706d948545409cac2e1cfe1, stacked on prereq/sticky-numbers-baseline-20261113. #APPROVE_RLS_CHANGE applies to isolated authoring and tests. Production migrations, permission changes, merges, deployments, scheduling, enrollment and live sends require separate approval.

1. Authoring — Promote the existing builder and retain Settings compatibility. One Create automation action opens an unsaved blank canvas. Register configurable lead-created and campaign-membership triggers, filters, SMS, email and positive waits. Offer Contact has email only after both exits and error holds pass. Reuse stable IDs and preserve unknown legacy graph content. Support insert, reorder, mobile, keyboard, draft revisions, synthetic preview, error links and publish review.
2. Execution — Publish immutable versions atomically. Use organization-scoped committed intake, typed contacts, author-selected re-entry and stop rules, dedupe, bounded indexed claims, durable waits, stable intents and independent release controls. Pause, resume, archive and manual stop retain history. Failures in dispatch permit the CRM write to commit.
3. Messaging — Share rendering across preview and handoff. Authorize audience, template, destination, purpose, consent, suppression, limits, send window and sender immediately before dispatch. Use protected sticky SMS, owned email identities, verified reply correlation and freshness. Reconcile uncertain receipts and repair Conversations history without a second provider request.
4. Verification — Use isolated synthetic contacts/providers and real signed-in paths for two different UI-authored graphs, including a single action without a wait. Exercise legacy upgrade, conditional paths, cross-tenant authorization, stale edits, independent and shared sessions, restart, retries, stop races, theme/mobile and CRM/dialer regressions. Deliver a stacked draft PR, exact candidate, evidence, limitations and rollback.

Server-owned View As uses the verified session and real actor. Serialize mode transitions and Automations mutations, require a revision and check authority inside the transaction. Close direct table, folder and RPC write paths. Worker history is private. Changes to write authority are limited to Automations.

Production reconciliation found zero definitions, runs and steps. Four workflow functions use internal secret auth with verify_jwt=false. The SMS webhook has mixed-source dependencies. Preserve deployed packages. Fourteen active cron jobs had no resolved workflow endpoint reference. External invocation remains unconfirmed. Establish one owner before a separately approved activation. Installation seeds zero workflows, enrollments and sends.

First edit is this prepend. Scope includes existing workflow UI and client files, AuthContext and tests, session-aware authoring, versioned graph registry, runtime, channel eligibility, receipts, scoped activity, migrations 20261121080000/080100/080200 and isolated SQL, Edge and browser verification. Check root and app TypeScript, build, focused regression suites and report actual results. Roll back visibility, enrollment and handoffs while retaining customer definitions, version pins, receipts and repair work.

Hosted verification on #534 identified one additional test configuration change. Pin the browser job in `.github/workflows/google-sheets.yml` to Ubuntu 24.04 so the repository’s Playwright 1.56.1 can install Chromium and exercise the Sheets intake path against the candidate. The first hosted run stopped during installation on Ubuntu 26.04. The phone and UV jobs already use this runner for the same browser.

## November 20, 2026 — Automatic agency phone number setup

Chris authorized planning and the isolated build. Inspected main `2129fa8b195cee77ad75f614abe655facfad2725`. The reviewable feature is stacked on the sticky-number branch at `99ca1eb0588b89870c65c8c2d348e239e876f59e` to preserve the active production architecture. The goal is one number purchase with server-side setup that survives closing the page. The production release, live purchases and messages require separate approval.

1. **Record work with the purchase.** Enqueue once on a committed, completed purchase receipt, pin its agency, Twilio account, number SID and number row. Track independent Trust Hub and SMS work with durable claims, bounded retries and scope checks. Keep the billing operation separate. Existing numbers stay on their current paths.
2. **Complete agency setup.** Attach to the agency's approved Trust Hub profile. Register eligible US local senders with the agency's verified campaign and Messaging Service. Respect identity, exact ownership, capacity, voice-only designations and pending agency approvals. Reconcile an uncertain provider result before retrying. Preserve the paid onboarding flow, signed number evidence and single-leg voice architecture.
3. **Use actual readiness.** Add eligible new senders to an active agency texting policy once confirmation and membership are verified. Preserve explicit later removals, consent, STOP/START, DNC, legacy senders and manual/workflow checks. Surface progress, waiting states and actionable issues in Phone Numbers, with scoped retry for recoverable cases. Require separate verification for toll-free SMS.
4. **Verify and publish for review.** Use isolated SQL with synthetic receipts and tenants, mocked Twilio responses, UI tests, existing purchase and dialer/consent regressions, TypeScript and build checks. Record exact results and release order here and in WORK_LOG.md. Review sticky contact number PR #531 and verified START PR #429 for overlap before release. A successful application build does not constitute approval to deploy.

**Intended source and test files, listed before implementation**

- `supabase/migrations/20261121040200_phone_number_setup.sql`, `supabase/tests/phone_number_setup.sql`, `scripts/tests/phone-number-purchases/{run,concurrency}.mjs`.
- `supabase/functions/a2p-reconcile/index.ts`, `supabase/functions/_shared/phoneNumbers/{setupTypes,setupWorker,setupTrust,setupSms,setupWorker_test,setupSms_test}.ts`.
- `supabase/functions/_shared/a2p/{types,registration,provider,store,numberAttachment,sending,managedSending_test,tollFreeSending_test,workflow_test}.ts` as required by existing callers.
- `supabase/functions/_shared/sms/{manual,scope,dispatch,manual_sender_test,sms_test}.ts` and `supabase/functions/workflow-executor/index.ts` where needed to enforce outbound-use rules.
- `src/components/settings/phone/{NumberManagementSection,NumberSetupStatus}.tsx`, `src/components/settings/phone/useNumberSetupStatus.ts`, `src/components/settings/phone/__tests__/numberSetupStatus.test.tsx`.
- `.github/workflows/phone-number-purchases.yml` for the relevant checks, `implementation_plan.md`, `WORK_LOG.md`. Document justified adjustments before editing extra files.

**Verification commands**

The existing manual Trust Hub route also needs to honor purchased-number setup. Add `supabase/functions/_shared/phoneNumbers/manualTrustScope.ts`, reuse the scoped worker test, and surface the per-number result in `src/components/settings/phone/TrustHubRegistrationPanel.tsx`.

Verified direct-dispatch compatibility also requires a targeted explicit legacy-mode argument in `supabase/functions/twilio-sms/index.ts` and `supabase/functions/workflow-executor/index.ts` to keep newly purchased numbers on the consent-checked dispatch path. Reconcile against the exact sticky branch entrypoints before publication.

A focused progress and release checklist lives in [the phone setup plan](docs/plans/2026-11-20-automatic-phone-number-setup/implementation_plan.md). The shared-master compatibility work also needs `supabase/migrations/20261121040202_phone_number_setup_sms_intent.sql`, its synthetic SQL test, the A2P test fixture `registrationTestDb.ts`, `src/pages/__tests__/settingsPageHeading.test.tsx`, and `scripts/tests/phone-number-purchases/browser/{check.mjs,client.ts,main.tsx}`.

Additional paths after inspecting live behavior: `supabase/migrations/pending/20261121040203_enable_phone_number_setup.sql` is a separate activation step after all sending gates are installed. `supabase/functions/twilio-trust-hub/index.ts` records provenance for profiles created by the server. The Phone System container and purchase review (`src/components/settings/PhoneSystem.tsx`, `src/components/settings/phone/NumberPurchaseReview.tsx`) keep the selected tab stable and distinguish a paid purchase from SMS readiness. `AGENT_RULES.md` will record the new receipt and sender invariant.

Use `npx tsc --noEmit`, the scoped `npx vitest run` for Phone Numbers/dialer regressions, `npm run build`, `deno test --frozen --lock deno.lock --import-map scripts/deno-ci-import-map.json --allow-env --allow-read` on affected Edge suites, and `node scripts/tests/phone-number-purchases/run.mjs` against a fresh synthetic database. Check native PostgreSQL contention when available. A signed provider-event fixture may stand in for real Twilio traffic in isolation. Preserve current voice call-record/status/disposition evidence through regression checks; do not dial leads.

## November 20, 2026 Pacific — pinned voice cap correction installed

Chris authorized: “Ok correct the cap behavior and then I will run tests.” The exact correction was applied to AGENTFLOW CRM (`jncvvsvckxhqgqvkppmj`) as migration `20261120193109_sticky_pinned_voice_cap` at **11:31:09 AM Pacific**. Both sticky channels remain enforced for Chris's agency; the other five organizations remain off. The primary frontend and Edge packages are unchanged.

An established voice pin, or established SMS pin when voice is unset, now remains usable at and above the operational daily call cap. The database preview, call authorization and final admission use one endpoint-scoped helper. Rotation, one-call overrides, reservations and review states retain their existing restrictions. Ownership, active-number status, Inbounds-only exclusion, campaign groups, DNC, contact access, binding generation and telemetry are preserved.

Verified: six old defects reproduced; **20/20** focused actual-role cap checks; **66/66** existing native regression groups; **5/5** guarded migration/rollback/replay checks preserving exact content across 21 populated tables. PostgreSQL17.6 used the actual managed NOSUPERUSER postgres role. Root TypeScript5.8.3 and test-script syntax pass. The application TypeScript/mobile limitations in earlier records are not newly certified by this database-only change.

Production: all nine expected function definitions/security metadata match; the recorded migration statement is byte-identical to the tested 13,897-byte SQL (SHA-256 `6e88a3472e554ff38c98daa254bea4744dac98a7be82c637b43b6182de2a1bd4`). History is 387 records/head `20261120193109`. Fresh before/after modes, assignments, audit and communication aggregates match. Advisors add no findings; existing 2 security ERROR findings remain, and one performance INFO resolved. No real call/text was initiated by this work. Chris owns the live call/text acceptance.

See [the cap correction closeout](docs/plans/2026-11-12-sticky-contact-numbers/cap-correction-2026-11-20.md) for exact scope, tests, rollback and handoff. Prior statements that pinned numbers still block at cap describe the earlier installation and activation checkpoints; this correction supersedes that limitation. No main merge, secondary-project change, provider/number change, reseeding or arbitrary reassignment occurred.

---

## November 20, 2026 Pacific — approved pinned voice cap correction

Chris authorized: “Ok correct the cap behavior and then I will run tests.” Implement and release only the correction that keeps an established sticky voice number usable at its operational daily cap. Production target: AGENTFLOW CRM jncvvsvckxhqgqvkppmj. Current source is PR #531 at 9c8926bd897aa6ddd8b6ea156b817df8aa7da419; main is 2129fa8. Preserve enabled modes and all relationship, audit, communication and provider data. Chris owns real calling/texting tests; this work sends none.

Exact intended paths: root implementation_plan.md; this focused implementation_plan.md; AGENT_RULES.md (one cap invariant); WORK_LOG.md; focused ACCEPTANCE_TRACKER.md, verification.md and release-approval.md; new focused cap-correction-2026-11-20.md; new scripts/sticky-numbers/cap-tests.mjs; one CLI-generated supabase/migrations/*_sticky_pinned_voice_cap.sql and its guarded rollback under supabase/migrations/rollback/. Record the exact generated names before implementation. No existing applied migration is edited.

Design: keep private.affinity_number and private.affinity_default unchanged for rotation and all SMS readiness. Add a private, unexposed, security-invoker STABLE voice readiness helper taking organization, endpoint, number and current actor/group/override context. It delegates ordinary readiness and changes only daily_limit to ready for the endpoint's actual established voice pin, or established SMS pin when voice is unassigned, while voice is enforced/guard_only and no historical/channel review is pending. No caller-supplied flag can invent a pin; a reservation, arbitrary candidate, one-call override, personal number, foreign/missing/deleted/inactive/Inbounds-only number or group conflict receives no exception. Call only this helper from private.affinity_view, public.authorize_contact_call and public.admit_twilio_outbound. Preserve signatures, owners, ACLs, security modes, search paths, original admission, DNC checks, bindings and telemetry. The final admission re-evaluates actual current assignment and existing binding checks after the number's usage may have changed.

Frontend trace: verify actual pool population and preview binding, not comments alone. Current campaign pool retains active group numbers regardless of count; its membership check and caller ownership validation can remain unchanged. No frontend or Edge deployment is planned unless a reproducible test shows an additional cap defect.

Verification: recreate the prior isolated PostgreSQL17 baseline from preserved exact inputs, run the installed five-migration release under the managed NOSUPERUSER postgres role, then reproduce the old failure using actual authenticated authorization and service-role admission. Apply the new migration only locally and prove pinned-at/above-cap, SMS-established fallback, cap crossing between authorize/admit, preview read-only, guard_only continuity, rotation and one-off refusal, group/ownership/inactive/DNC/review/stale binding rejection, no broader grants, unchanged original functions and data. Run the relevant existing native suite to cover telemetry and authorization; root npx tsc --noEmit and JavaScript syntax/scoped checks. Rehearse guarded rollback on a separate isolated database; never apply it to production in this task.

Release: after tests and independent exact-SQL review, capture fresh live definition/security fingerprints and workload, compare advisor baseline, then apply the single drift-guarded migration with bounded lock/statement time. Read back exact definitions/owners/grants, migration statement, unchanged rotation helper, modes/assignment/audit/communication counts and advisor delta. Publish the exact files to the existing draft branch using expected-head compare-and-set, preserving unrelated local changes and all historical document text. No main merge, secondary-project operation, broad schema push, number/provider change, historical reassignment, cap-setting change or real communication. Save the release receipt and give Chris a concise test handoff.

## November 20, 2026 Pacific — agency sticky behavior enabled and verified

Chris's “Let’s enable the sticky behavior” instruction was completed for Family First Life - Chris Garness only (`a0000000-0000-0000-0000-000000000001`). Both voice and SMS are enforced as of 11:01:17 AM Pacific. The other five organizations remain off, with no cross-organization affinity writes.

One guarded transaction used the installed native functions: exact fingerprint/configuration checks, six settled disposition classifications, two fixed existing ClearPath allowlist routes, seven bounded dry-run/apply pages, and native completion-gated enforcement. Final result: 3,183 reconciled endpoints; two established SMS identities; 44 review; 3,137 unassigned. No historical voice identity, provider evidence, binding or completion marker was invented. All 22 agency numbers passed database readiness; provider handoff checks remain mandatory. No idle shadow period is claimed.

Immediate and post-UI readbacks agree; messages/dispatches remain 76/18, call bindings/bound dispatches zero. Reloaded authenticated contact preview exposes Calls/Texts/Change/Ready; no Call/Send/Change/Save action was taken. Nineteen preview RPC POSTs returned HTTP 200. Advisors add no findings; one unused-index INFO resolved. Installed voice caps still block at cap; no current number was at cap. No live call/media/SMS-delivery or activation-turn console check is claimed.

Exact documentation/receipt paths: root and focused `implementation_plan.md`, `WORK_LOG.md`, focused `release-approval.md`, new `production-activation-2026-11-20.md`, and `supabase/ops/sticky_numbers_activate_cg_financial_20261120.sql`. The applied operation is 25,396 bytes/SHA-256 `ba41c860604f745cb5c8be07d33ed9cf7396aac87979e360c33bf6262f07a8a1`; do not replay it. Runtime deployments, main and 386-migration history remain unchanged.

Refresh browser tabs for normal use. Preserve unresolved histories for deliberate review and guard_only for protective rollback. No main merge, secondary project, number/provider change, real communication, schema edit, arbitrary sender reassignment, consent/suppression change or resend was performed. Earlier all-off installation sections below describe their historical checkpoint.

---

## Historical installation records

All older all-off checkpoints below are preserved as history and are superseded only for Chris's agency by its authorized November 20 activation. The other five organizations remain off. These older records do not authorize repeating completed installation or activation operations.

## November 20, 2026 Pacific — primary installation verified; all sticky modes off

Chris approved the managed-role amendment and continuation of the exact primary-only release. The corrected five-migration transaction succeeded on `jncvvsvckxhqgqvkppmj`; history is now 386 records/head `20261120060345`, with the prior 381-record history unchanged. All five recorded source hashes and 55 function/11 table/1 role postimages match. Supplemental role checks confirm the intended postgres membership, no retained private-schema CREATE, and no application-role scope membership or direct helper execution. All six organizations retain voice/SMS off; settings, assignments, enforcement, reconciliation, classifications and internal-alert allowlist remain empty.

The five complete Edge packages are deployed and read back: SMS 62, workflow 51, confirmation worker 27, SMS webhook 48, inbound voice 73; all ACTIVE and `verify_jwt=false`. Every executable local dependency matches the approved source. Inbound bundling omitted only one erased TypeScript type-only dependency, as independently checked. ClearPath remains unchanged at 25.

Primary `agentflow` production deployment `dpl_56mpNPZEL3gNBBAqbHga3Es5Gq7f` is READY at frontend pin `f49e55b770b97155fac46f3e5eeae949ad9f3047`; both `fflagent.com` and `www.fflagent.com` point to it, with the apex redirect preserved. Authenticated contact preview passed, with no application console error and no call/text. The six observed browser-extension metadata errors are unrelated to the app.

Production advisors show zero new ERROR. The six authenticated-definer warnings and eleven private-RLS informational findings match the approved design. Twelve performance warnings enumerate existing PUBLIC policy combinations for the new restricted role; no policy DDL changed. Ten feature indexes are newly unused while the feature is off. Existing findings remain disclosed. Full record: `docs/plans/2026-11-12-sticky-contact-numbers/production-installation-2026-11-20.md`.

Final production checkpoint passed at 18:38:51 UTC (10:38 AM Pacific): exact history/postimages remain intact, all six organizations remain off, all eleven private feature tables are empty, and classification/bound-dispatch counts are zero. Authenticated preview logs show 17 POST and one OPTIONS request to `preview_contact_numbers`, all HTTP 200; the installed client uses this read-only RPC directly, not an Edge preview request. Production verification is complete; publish this documentation and the durable closeout. Preserve all original exclusions: no main merge, secondary-project work, seeding, activation, number/provider changes, or real calls/texts. Do not reinstall or replay the successful transaction. Pilot preparation and activation remain separate work requiring exact approval.

## November 20, 2026 Pacific — approved managed-role installation resume

Chris explicitly approved the three-statement role correction and resumption of the previously approved primary-only installation. Use the frozen amended installer SHA-256 `1d2d1a4d0a7872f6bc1e5c37e940fd37e8f4758c1ced56cda8df24017a9175b9` (191,807 bytes), five complete Edge packages, and frontend pin `f49e55b770b97155fac46f3e5eeae949ad9f3047`. Supabase target is `jncvvsvckxhqgqvkppmj`; Vercel is only `agentflow` / `fflagent.com`.

Exact documentation files to touch: root `implementation_plan.md`; focused `docs/plans/2026-11-12-sticky-contact-numbers/implementation_plan.md`, `release-approval.md`, new `production-installation-2026-11-20.md`; `WORK_LOG.md`. Record raw receipts and parsed summaries in the current operation directory and a durable closeout. No runtime source edits are planned.

Execute the documented ordered release: verify frozen payload hashes and current main/PR/primary domains; compare six database function preimages and six complete Edge preimages; capture migration-history digest, workload and security/performance/health advisors; run the approved five-migration transaction once with its 3s lock and 60s statement guards; require exact five history records, 55 function/11 table/1 role postimages, supplemental role permission checks, all modes off and no seed rows; compare advisor deltas. Then deploy and re-fetch each of the five pinned complete Edge packages in packet order. Deploy the exact approved frontend commit only to the primary, verify READY/source/domains and read-only behavior, and document the outcome.

On ambiguous transport, inspect current state before retrying. Retain all original exclusions: no main merge, secondary inspection/change, seeding, activation, number/provider setting changes, or real calls/texts. Existing user authorization covers this entire sequence; do not ask again for a step already approved.


## November 19, 2026 Pacific — managed-production role correction after atomic rollback

Additional exact verification/documentation paths: `scripts/sticky-numbers/managed-role-rehearsal.mjs` (new reproducible local-only production-role test), and `AGENT_RULES.md` (one managed-role rehearsal invariant). The release source manifest will include this test helper; no existing frontend or Edge source changes.

The approved installation was attempted once and rolled back on SQLSTATE 42501 at the first migration's ownership transfer. Production `postgres` is NOSUPERUSER/CREATEROLE/BYPASSRLS; the earlier isolated rehearsal used a superuser and missed the role SET and target-schema CREATE prerequisites. Readback confirms 381 migrations, head `20261113152433`, no sticky objects or role, and zero deployments. Do not retry the previous installer.

Isolated correction scope: amend only the never-applied foundation migration `supabase/migrations/20261114003115_sticky_contact_numbers_foundation.sql`, adding the existing production-project pattern `GRANT agentflow_affinity_scope TO postgres` plus temporary `GRANT CREATE ON SCHEMA private TO agentflow_affinity_scope` immediately around the ownership transfer, then revoke schema CREATE. This grants no scope membership to an application role and preserves the restricted owner's NOLOGIN/NOBYPASSRLS and authenticated RLS inheritance. Persistent installer membership also permits the existing postgres-owned wrappers to invoke the sealed helper and future migrations to manage it; it matches the existing commission operator/writer migrations. Four later migration sources, all frontend/Edge runtime source and pinned frontend remain unchanged.

Before any revised production attempt: reproduce the old failure with actual non-superuser postgres in isolated PostgreSQL17; test the complete revised five-migration installer and 66 native groups under that role; assert exact owner/function/table ACL postimages, role membership direction/options, no client membership, no final schema CREATE, all modes off and atomic rollback. Save a reproducible managed-role rehearsal and the new manifest/installer hashes. Update only the root/focused plans, WORK_LOG, focused release-approval/verification/ACCEPTANCE_TRACKER/candidate-manifest and production-installation record; add the managed-role test helper to the focused verification tools if required. Preserve the original approved artifact and failed-attempt evidence.

The production grant and revised installer are not covered by the previous frozen-hash approval. Finish the concrete correction and verification, then request approval only for this amendment. Previously approved primary frontend/Edge targets, no main merge, no secondary project, no seeding/activation/communications remain unchanged.

## November 19, 2026 Pacific — approved primary production installation

Chris explicitly approved the exact November 19 release packet: five migrations on `jncvvsvckxhqgqvkppmj`, the five frozen complete Edge packages, and frontend source `f49e55b770b97155fac46f3e5eeae949ad9f3047` on primary `agentflow` / `fflagent.com`. All sticky modes stay off. Main merge, secondary project changes, seeding, activation, number/provider changes, and real communications remain outside approval.

Exact executable payload: `install.sql` SHA-256 `8fc2e2f9822829e55496570d0c1ade708a969e3937e4de73f153ad0bbcf35bfc`; corrected postimages SHA-256 `663c58170e02358f2dd82c8bd39460b2fc88674aad11961703e567528f504814`. Source and packages are frozen; no implementation edits or new migrations are planned.

Documentation files for this release: this root plan; focused `implementation_plan.md`, `release-approval.md`, new `production-installation-2026-11-19.md`; `WORK_LOG.md`. Scratch evidence and a durable installation closeout record the exact approval, preflight, API receipts, readbacks, advisor deltas, hashes and final source/domain identities.

Execution: fresh repository/primary/domain, six DB preimage, migration-history, six complete Edge package and activity checks; capture security/performance/health advisors; execute the approved five-migration transaction once with retained 3s lock/60s statement limits; read back exact history/source hashes and 55-function/11-table/1-role metadata with zero settings/identity seeds; compare production advisors; deploy and retrieve each of the five complete Edge packages in approved order; deploy pinned frontend only to primary; verify READY/source/domain and read-only behavior; retain modes off and write newest-first Work Log. On ambiguous transport, read state before any retry. Stop on material drift or unsuccessful guard without changing the approved payload.

## November 19, 2026 Pacific — primary-only release follow-up and permission correction

CLI-generated migration path: `supabase/migrations/20261120060345_sticky_contact_numbers_edit_permissions.sql` (Supabase CLI 3.2.0; local file creation only).

Chris instructed continuation of Sticky Contact Numbers on `agentflow` (`prj_vUIiwhdXPw4H9uxRZ1zTf28KIXbc`, `fflagent.com`) only. The secondary Vercel project is out of scope and is not a release gate. Existing isolated implementation and draft-PR publication authority covers this correction; production installation, deployment, merge, seeding and activation remain separately held.

Baseline: PR #531 `dd3c9c418360a5977cb481902c4ee1a2b3d24be5`, main `2129fa8b195cee77ad75f614abe655facfad2725`, all 11 hosted workflows green. Current production has no sticky migrations; the six function preimages and all five full live Edge preimages match. All 22 active agency numbers are registered and selected; retain that newer setup. The canonical served frontend contains only the expected Supabase host and its public anon credential.

Concrete defect: `change_contact_number` checks row visibility/ownership but omits `has_contacts_permission('contacts.<type>.edit')`. Its shared-endpoint helper discards contact type. A NULL reason also bypasses its SQL length predicate. Correct these server boundaries without changing ordinary sending, previews, telephony, contact RLS or number registration.

Exact planned files: this root plan; `docs/plans/2026-11-12-sticky-contact-numbers/implementation_plan.md`; new `docs/plans/2026-11-12-sticky-contact-numbers/permission-hardening.md`; `WORK_LOG.md`; one narrow invariant in `AGENT_RULES.md`; a new CLI-generated `supabase/migrations/*_sticky_contact_numbers_edit_permissions.sql` (record the generated path before writing SQL); `scripts/sticky-numbers/database-tests.mjs`; focused `release-approval.md`, `verification.md`, `ACCEPTANCE_TRACKER.md`, and `candidate-manifest.json`. Release installation/postimage artifacts will be regenerated outside the repository with a reproducible scoped generator if needed; any additional committed generator path must be recorded before editing. Preserve all existing four migration bytes and all Edge/frontend sources.

Steps: generate the empty migration with `supabase migration new`; require the exact type-specific edit permission on the addressed contact and every same-phone contact while preserving ownership/hierarchy, real-actor and org checks; reject NULL/blank/out-of-range reasons and invalid channels; add actual authenticated-role negative/positive cases for leads/clients/recruits, mixed-type shared endpoints, Team Leader downline and Admin; prove the old candidate fails the new cases and the correction passes; run the existing native sticky suite plus exact package installation/history/postimage rehearsal; run `npx tsc --noEmit`, syntax/scoped lint on touched tests and the actual app TypeScript comparison as applicable. No production mocks, grants widening or remote SQL writes.

Verification environment: disposable PostgreSQL 17 on loopback, synthetic fixtures, no provider traffic or production credentials; install repository dependencies with the existing lockfile. Retain original CI evidence and regenerate only affected release hashes. Update the existing draft PR with the tested correction and primary-only release scope, never main. A later approved frontend release can target the primary project directly by exact Git SHA, avoiding a main-merge event.


Validation complete: old-candidate regression checks fail on the two confirmed defects; corrected66/66native groups, seven atomic release cases and zero-new-error advisor delta pass. Only two function definition hashes change; all owners/grants/security metadata remain exact. Full details: `permission-hardening.md` and updated `release-approval.md`. Primary-only publication uses the existing draftPR531; production remains held.

## November 14, 2026 Pacific — approved review publication

Chris approved the three exact preview pauses and one draft PR. Saved and reloaded: Preview Branch Tracking OFF on both agentflow Vercel projects; Supabase Automatic branching OFF, Deploy to production remains OFF, Supabase changes-only ON and branch limit3 retained. No credentials, production mappings, existing branches or protection settings changed. Main remains2129fa8; all78 frozen source files match. Publish only prereq/sticky-numbers-baseline-20261113, open one draft PR, inspect isolated CI. Production installation/merge/deployment, preview restoration, activation and real communication remain held. Documentation changes only: root/focused plans, WORK_LOG and focused release approval/publication record; source and migrations remain frozen.

## November 14, 2026 UTC — release preflight (read-only production)

Authorization: Chris said Proceed to the read-only release checks. No publication, production mutation, configuration change, pilot or communication is authorized.

Exact editable paths: root implementation_plan.md; WORK_LOG.md; docs/plans/2026-11-12-sticky-contact-numbers/implementation_plan.md; release-approval.md and new release-preflight.md in that same folder; evidence/release-preflight/*; the existing delivered approval Markdown replacement and a separate recoverable preflight evidence archive. Executable source, migrations, frozen package and source candidate remain unchanged.

Commands/actions: git status --short; git fetch origin main; git rev-parse HEAD origin/main; read current docs/workflows; GitHub GET open PRs/files/check-runs/workflows; Supabase SELECT-only captured catalog queries, migration history, relation sizes/activity/cron metadata; retrieve six live Edge packages; Vercel GET project/deployment/environment metadata; permitted read-only authenticated browser fallback if connector lacks fields. Compare complete normalized captures and all frozen source hashes locally; git diff --check; local doc-only checkpoint and archive checksum/CRC checks. Do not rerun feature tests absent code changes.

Complete:85/45/381 catalog/history matches; six complete Edge matches;78 source hashes; dashboard publication settings identified. Exact results and proposed three-switch/draft-PR authorization are in release-preflight.md. No settings/publication or production execution occurred. Secondary runtime configuration, quiet window/security review and production/pilot approvals remain gates.

## November 14 — Sticky Contact Numbers candidate complete (publication/release held)

Chris authorized bounded prerequisite reconstruction and Phases 1–5 in this session. Current main/base is `2129fa8b195cee77ad75f614abe655facfad2725`. Production remains read-only and publication remains HELD (no push/PR/preview/merge/deploy/activation/provider changes or real communication). Exact files, commands, progress, evidence and remaining gates: [focused plan](docs/plans/2026-11-12-sticky-contact-numbers/implementation_plan.md). Preserve all prior task sections below. Claude's reported local `d070707` was not recovered; prerequisites were reconstructed and the verified feature source is `a57ea11168fff51156b8d624b4966c10869d8dcd`. Phases 1–5, native/Edge/browser/concurrency/scale verification and the exact release packet are complete locally; production remains unchanged.

## November 12 — approved bounded request budgets

Chris approved proceeding with the proposed 40-second cap after clarifying that the scale case represents one agency, not all agencies combined. The scope is exactly three new readers: `get_scoped_commission_overview`, `get_scoped_commission_installments`, and `get_scoped_commission_policy_list`. `get_scoped_commission_breakdown` remains at 20 seconds. Existing My APIs, helpers, role/database limits and security rules remain unchanged. Broader multi-agency concurrency work is deferred and has not been verified. This is implementation approval only; production release remains separately gated.

Exact intended files: the existing `20261112165503` migration and guarded rollback; release transaction packages/manifest and generator as needed; `measure_scoped_reads.sh`, `commission_scoped_scale_postgrest.mjs`, native harness/runner exact-setting assertions, `.github/workflows/policy-commission-tracking.yml` test wall-clock allowance, root/focused plans, verification/evidence, release document, narrow AGENT_RULES invariant and WORK_LOG. Preserve original failures and all financial/security assertions. Regenerate actual catalog pins and prove the 40/20-second caps and eight-second pooled default restoration, complete scale matrix and final-head CI before the production approval request.

Current prepared migration SHA-256 `0118728fde1d70d45c6595745a15109f997674e3801b608e037fd7f618debff1`; apply transaction `750d5c13a56d1a2b59e942d5fba2e7dcd68b4681535d107bbcd72a50c5ef8f5d`; rollback source `6c6a6cb2cc61d903624a91f1e65c5433dfeae0f887a164d5d530bf31b2cf34d0`; rollback transaction `6e4665af865fb5b70250ce3e3742c32a4ba46425bd008b3bc6bd55e96e1ebb2f`. Native catalog pins were refreshed from all 29 actual function postimages. Only the three approved new headers change; all function bodies and existing helper/legacy metadata remain unchanged. Full verification is pending.

Current status: approved budget changes and exact packages are prepared; full verification is running. No production changes. Historical entries and measurements below are retained; their earlier pending-budget language is superseded by this approval.

## Historical — November 12 candidate before budget approval

Current base `713aa48d2c71de7da595d74bee878324654e3255` includes released Carriers; its permission-hook bytes and histories are preserved. Refreshed hosted head `20261111192142` leaves all28 commission/auth preimages unchanged. New CLI source is `supabase/migrations/20261112165503_policy_commission_scoped_reads.sql`, with matching rollback; replaces only the older UNAPPLIED Team Commissions timestamp. Current migration SHA-256 `636b81d3f4ca4977f93fb728ec8dd5141b89debedf46822fa774d92be9d84366`. No production changes.

The first hosted run failed three largest-book timeout cases, despite earlier local passes; this remains blocking. Corrected browser readiness passed49checks in each of four runs (three cold, one4xCPU), without relaxing Escape/focus assertions. Current-base full checks and regenerated package rehearsal are being completed. Proposed40-second budgets for three affected new readers are detailed in release.md and are not implemented. No repeated feature-plan approval is required; only this measured performance tradeoff remains a decision. Exact current-head evidence supersedes historical results below where stated.

# Team Commissions — approved implementation, production not authorized

November 10, 2026 Pacific. Chris explicitly approved this complete implementation in the task prompt, including isolated tests, branch publication and a reviewable PR. Do not request the same implementation approval again. No production mutation, merge or deployment is authorized. Exact production actions will be consolidated after the candidate passes verification.

Baseline: main `e07d28bdef1d8a9a21f0eee408b181b625389527`, branch `feat/team-commissions-20261110`. Read authoritative rules, vision, latest work log and root plan plus the complete saved 51-scenario reference. Draft PR #486 remains separate at `2de28c320547983f68bed5f77d8ec9684ea3643d`; no optional-age/backfill import. Hosted history head `20261110205228` (Fidelity alias), preceding `20261110191037` (Reports cleanup). Both are already applied; pending files are immutable evidence, never replay actions. Current reader/authz function definitions, metadata, grants, RLS, index and profile column inventories captured read-only before editing. Refresh preimages before release.

Supabase CLI 2.84.5 generated `20261111015438_policy_commission_scoped_reads.sql`, which sorts after hosted history. Matching rollback restores fresh captured legacy definitions and removes new objects in explicit dependency order without CASCADE or business data changes.

## Historical — November 10 local candidate, production not authorized

Implementation, all 51 acceptance scenarios, final full native runner (exit 0), 36 repeated scale cases, exact SQL apply/history/rollback/reapply proofs, 48 browser checks, 163 focused frontend tests and production build are complete. Full frontend: 7,110 passed; unchanged one baseline failure/ten pending. Application TypeScript and global lint retain byte-equivalent base findings (79 diagnostics; 11 errors/145 warnings); scoped lint/root TypeScript pass. The only prepared budget extension is20 seconds on the three new public aggregate RPCs, verified through real PostgREST with 8-second role defaults/restoration. No RLS/auth/writer/role/database setting change.

Migration SHA-256 `553cf6d61c93cbe12de16e0c080b1cd58256b5d6ae659fc32dbd1d4fed346917`; exact source/security pins, full measurements, screenshots and rollback are in the focused release/evidence documents. Current main remains `e07d28bdef1d8a9a21f0eee408b181b625389527`, hosted head `20261110205228`; no production changes. Next: publish/inspect exact-head CI and deliver the single concrete production release request. Do not repeat implementation approval.

## November 12 resumption and baseline refresh

Implementation approval persists. Integrate current main `713aa48d` and preserve the released Carriers feature, its permission-hook bytes and work-log history. Refresh production metadata and regenerate a CLI-ordered migration/release package after hosted head `20261111192142`; never replay the carrier migration. Complete the browser readiness correction and resolve hosted 50,000-policy budget failures without relaxing assertions. Intended follow-up paths are the existing Team Commissions migration/rollback/packages/generator, native tests/runners/workflow, browser runner, root/focused plans, evidence, release document, narrow invariant and work log. Exact new migration filename will be recorded when generated. Production remains unauthorized.

## Execution and ownership

One integration owner coordinates database migration, frontend scope/cache, reporting UI, native authorization/reconciliation and frontend/browser verification workstreams. Independent read-only review covers auth and publication automation. Existing shared plans/history are preserved by prepending this task. Tests use isolated synthetic fixtures only. No production impersonation or customer commission write.

Implement shared set-based invoker reads in `policy_commission_scoped`; seven new public readers; eight compatible self-only public My readers and two existing fact wrappers. Preserve saved integer cents, receipt aggregation, current hierarchy authorization, actual-caller client RLS, tenant predicates on every financial table, timezone fail-closed behavior, historical seller attribution and existing writer/recovery contracts. No new RLS, SECURITY DEFINER, private actor grant, table write grant, permission setting, index without measurement, or financial engine.

Discovery contract: `get_commission_agent_scope(p_search text default null,p_limit integer default 50,p_offset integer default 0,p_agent_scope text default null,p_agent_ids uuid[] default null)`; authorized paged agents and resolved selected_agents, available_count/total_count, can_view_own/can_select_others, default_scope/scope_revision. Each reporting API prepends `p_agent_scope text`, `p_agent_ids uuid[]` to its corresponding existing defaulted read arguments; full signatures will be recorded with the migration before release. Scoped responses retain existing fields plus meta.agent_scope {mode,agent_ids,revision}; team rows add credited_agent_id/agent_name. Selected self remains read-only on the server; UI may commit explicit Me.

URL commits agents/agent_ids independently of Scheduled date scope. Draft Apply/Cancel selector; full authorized All resolution; no protected View As requests; own-or-team navigation; keyed reporting subtree with Calculator/Hide amounts outside; scope-aware keys and cancellation; no unauthorized cached rows after detected revocation. Backend revalidates every request; no claim of instantaneous remote revocation.

## Exact intended file manifest

The following paths are authorized for this task and listed before implementation. Three focused helper modules keep boundaries under 200 lines; dedicated parity, measurement and synthetic browser harness files are justified verification additions to the reference. Root owns documentation and evidence. No package/lock, usePermissions, telephony, Reports implementation or writer edits.

- `implementation_plan.md`
- `AGENT_RULES.md`
- `WORK_LOG.md`
- `docs/plans/2026-11-08-team-commissions/implementation_plan.md`
- `docs/plans/2026-11-08-team-commissions/verification.md`
- `src/lib/commission/centerScope.ts`
- `src/components/commissions/CommissionScopeProvider.tsx`
- `src/components/commissions/commissionScopeContext.ts`
- `src/components/commissions/CommissionAgentSelector.tsx`
- `src/pages/CommissionsPage.tsx`
- `src/components/layout/CommissionsNavItem.tsx`
- `src/hooks/useCommissionsCenter.ts`
- `src/lib/commission/centerApi.ts`
- `src/lib/commission/centerFilters.ts`
- `src/lib/commission/centerSchemas.ts`
- `src/components/commissions/CommissionsTabs.tsx`
- `src/components/commissions/CommissionDrawer.tsx`
- `src/components/commissions/overview/OverviewTab.tsx`
- `src/components/commissions/overview/SummaryCards.tsx`
- `src/components/commissions/overview/CommissionTimeline.tsx`
- `src/components/commissions/overview/CarrierBreakdown.tsx`
- `src/components/commissions/overview/ProductBreakdown.tsx`
- `src/components/commissions/overview/BreakdownDetails.tsx`
- `src/components/commissions/overview/MonthsTenToTwelve.tsx`
- `src/components/commissions/overview/NeedsReview.tsx`
- `src/components/commissions/overview/UpcomingList.tsx`
- `src/components/commissions/payments/ScheduledTable.tsx`
- `src/components/commissions/payments/HistoryView.tsx`
- `src/components/commissions/policies/PoliciesTab.tsx`
- `src/components/commissions/policies/PoliciesTable.tsx`
- `src/components/commissions/shared/Bits.tsx`
- `src/lib/commission/__tests__/centerScope.test.ts`
- `src/components/commissions/__tests__/agentScope.test.tsx`
- `src/hooks/__tests__/useCommissionsAccess.test.tsx`
- `src/hooks/__tests__/useCommissionsCenter.test.tsx`
- `src/pages/__tests__/commissionsPage.test.tsx`
- `src/pages/__tests__/commissionsHideAmounts.test.tsx`
- `src/components/commissions/__tests__/centerFixtures.ts`
- `src/components/commissions/__tests__/filterConsistency.test.tsx`
- `src/components/commissions/__tests__/drawer.test.tsx`
- `src/components/commissions/__tests__/lists.test.tsx`
- `src/components/commissions/__tests__/overview.test.tsx`
- `src/components/commissions/__tests__/breakdowns.test.tsx`
- `src/components/commissions/__tests__/goal.test.tsx`
- `src/lib/commission/__tests__/centerFilters.test.ts`
- `src/lib/commission/__tests__/centerSchemas.test.ts`
- `src/lib/commission/__tests__/centerInsights.test.ts`
- `scripts/policy_commission_scope_fixture.py`
- `supabase/tests/policy_commission_scoped_harness.sql`
- `supabase/tests/fixtures/policy_commission/scoped_hierarchy.json`
- `supabase/tests/policy_commission_scoped.sql`
- `scripts/tests/policy_commission/commission_scoped_postgrest.mjs`
- `scripts/run_policy_commission_tests.sh`
- `.github/workflows/policy-commission-tracking.yml`
- `src/hooks/useCommissionAgentRoster.ts`
- `src/hooks/commissionCenterQuery.ts`
- `src/components/commissions/CommissionScopeBoundary.tsx`
- `supabase/migrations/20261111015438_policy_commission_scoped_reads.sql`
- `supabase/migrations/rollback/20261111015438_policy_commission_scoped_reads.sql`
- `scripts/tests/policy_commission/measure_scoped_reads.sh`
- `supabase/tests/policy_commission_scoped_parity.sql`
- `scripts/tests/policy_commission/commission_scoped_browser.mjs`
- `scripts/tests/policy_commission/browser/index.html`
- `scripts/tests/policy_commission/browser/main.tsx`
- `scripts/tests/policy_commission/browser/vite.config.ts`
- `scripts/tests/policy_commission/browser/fixtures.ts`
- `docs/plans/2026-11-08-team-commissions/release.md`
- `docs/plans/2026-11-08-team-commissions/evidence/baseline.json`
- `docs/plans/2026-11-08-team-commissions/evidence/verification-summary.json`
- `docs/plans/2026-11-08-team-commissions/evidence/desktop.png`
- `docs/plans/2026-11-08-team-commissions/evidence/mobile.png`

## Manifest amendment — detected personal permission loss

Before editing these additional paths, integration review found that shared personal tracking denials do not notify the reporting scope. Add only a current-scope denial notification after the existing recovery handling; preserve request IDs, exact retry inputs, unknown-outcome registry and server writers unchanged. Calculator denial is observed through the provider query-cache subscriber without editing CalculatorTab.

- `src/hooks/useClientPolicyCommissions.ts`
- `src/hooks/__tests__/useClientPolicyCommissions.test.tsx`

## Manifest amendment — atomic release package

The migration API assigns an apply-time version. To preserve the CLI-generated version without creating new hosted/source drift, prepare the existing SQL Editor style transaction package. It pins the production project/head and exact SQL bytes, verifies preimages/postimages, and records the exact source in migration history atomically. It is a review artifact only; production execution remains separately gated. Recovery restores all shared legacy paths and removes only its exact guarded migration-history row, never a business row. Any uncertain result must be read back before retry.

- `scripts/prepare_commission_scope_release.py`
- `docs/plans/2026-11-08-team-commissions/release/apply.sql`
- `docs/plans/2026-11-08-team-commissions/release/rollback.sql`
- `docs/plans/2026-11-08-team-commissions/release/manifest.json`

## Manifest amendment — historical Reports migration ordering test

The full-suite comparison exposed two Reports contract assertions that require the released November 5 package to remain the final migrations forever. Adding any later root migration trips them. Update only `src/lib/__tests__/reportsV3Contracts.test.ts` to keep asserting the same 20-file contiguous package, exact predecessor, four enable positions, names, checksums and privilege classes while allowing later independent migrations. No Reports implementation or immutable migration changes; no assertion is waived.

- `src/lib/__tests__/reportsV3Contracts.test.ts`

## Scoped-helper performance refinement — recorded before editing

Measured native plans found avoidable join amplification and generic-plan cliffs at large scopes. Internal `policy_commission_scoped.installments` may add optional narrowing inputs `p_window_from date`, `p_window_to date`, `p_kind text`, and `p_include_undated boolean` to apply the caller's existing effective filters before irrelevant ledger rows reach joins/RLS. No public API or existing self-only helper signature/default/composite changes. Unfiltered calls must retain every existing row, including undated rows. New optional arguments are validated and never confer actor/seller authority. Breakdown and Scheduled may pass only predicates equivalent to their current result domains; Overview must preserve Upcoming beyond 90 days and every review/held/summary domain. Final parity tests are required.

The same listed migration/rollback, fixture, verification and package-generator files cover this refinement; no new file, security privilege, RLS/auth primitive, table/index, writer or production setting is authorized or changed. Fixed SQL with bound parameters may replace cached PL/pgSQL SELECT execution to avoid generic-plan cliffs; never interpolate browser input or weaken tenant/seller predicates. Record final helper signatures and hashes after measurement.

## New aggregate RPC execution budgets — prepared, not applied

The final safe query refinements remove repeated join/RLS amplification without changing authorization. Native 1,000-seller/50,000-policy diagnostics then complete Overview in 11.436 seconds and all-time/any Scheduled in 9.650 seconds; the existing general authenticated limit is eight seconds. Breakdown is below eight seconds with a narrow measured margin. Preserve full results and existing RLS rather than truncating the authorized universe or weakening access.

Prepare `SET statement_timeout = '20s'` only on the three new public aggregate RPCs: `get_scoped_commission_overview`, `get_scoped_commission_installments`, and `get_scoped_commission_breakdown`. This is bounded metadata on new read APIs, not a role/database timeout change. Keep every existing My reader's full metadata and eight-second role behavior unchanged. No permission, RLS, auth primitive, schema exposure or writer change is added. PostgREST 12.2 supports hoisting function settings at transaction start; prove the actual HTTP behavior with authenticator/authenticated defaults of eight seconds, repeated large-book requests, full financial reconciliation, cancellation, and restoration of defaults on subsequent requests. Direct SQL cannot prove timer hoisting. Record both the original eight-second refusals and the measured new API results; do not call the original gate passed or claim production concurrency/hardware capacity.

Regenerate the exact source/rollback/package hashes and postimage metadata, rerun the complete native/HTTP/legacy compatibility suites, and include these three 20-second function settings in the consolidated production release approval. Production version/hoisted-setting preflight remains necessary; the anonymous production OpenAPI endpoint is restricted to service_role, so do not bypass that control or acquire privileged keys for metadata. No hosted setting is changed during preparation. Existing listed files cover this refinement.

## Manifest amendment — real HTTP aggregate-budget proof

Add `scripts/tests/policy_commission/commission_scoped_scale_postgrest.mjs` before editing. It uses only the loopback synthetic large-book fixture with PostgREST 12.2.3, eight-second authenticator/authenticated defaults, repeated new aggregate calls, full totals, following-request default restoration and explicit bounded-timeout probes. Integrate it into the already listed native runner/workflow; do not use production credentials or modify hosted settings.

- `scripts/tests/policy_commission/commission_scoped_scale_postgrest.mjs`

## Verification and release sequence

Run all A01–A19, F01–F14 and U01–U18 scenarios with recorded evidence; native current-hierarchy PostgreSQL and PostgREST; legacy before/after/rollback parity; 1/10/100/1000 agents and 50,000 policies; focused regressions, actual app TypeScript, root TypeScript, lint, build and desktop/mobile/keyboard browser checks. Compare failures against exact base with equivalent tooling, never weaken assertions. Inspect GitHub/Supabase/Vercel automation before publication. Production request will name exact PR/head, migration/hash/effects, both linked Vercel projects, backend-first/frontend-second actions, readback and rollback. All test/result fields remain pending until executed.

---

## November 11, 2026 — Carriers production release complete

Chris approved the exact migration and PR #528 release. `carrier_resource_links` is applied as hosted version `20261111192142`, with reviewed SHA-256 `6809e2be65dd77835251edd069b85e043ac6793d9dfce6266f6954401e3ce97d` and stored SQL MD5 `e44199916cd206b7fcc33104c247ab91`. Column/validator/trigger readback, preserved carrier/security fingerprints and advisor comparison pass. The reviewed SQL remains immutable applied evidence in its pending path and must never be replayed.

PR #528 merged as `144151f556977c3b89dac83c3b2c3edf409256cf`, with exactly the tested tree `4761ed2d6056e24ec9532888edea78a8558b8f60`. Both linked feature production builds are READY. Canonical AgentFlow serves the new Carriers route, code and styles with correct Supabase configuration; the unauthenticated browser reaches sign-in. Signed-in flow acceptance is the isolated nine-scenario browser run. All eleven final-head workflows passed, including the full comparison with no new test/type/runtime failures. Existing hosted baseline failures remain documented.

The separate legacy Vercel project's current bundle has undefined Supabase initialization; the approved PR did not change those configuration inputs. Historical onset cannot be established with available access. No environment/settings/protection changes were made, and the canonical site is unaffected. See the newest WORK_LOG and [verification](docs/plans/2026-11-11-carrier-directory/verification.md) for exact deployment IDs, evidence and limits.

Release closeout edits are limited to `WORK_LOG.md`, this `implementation_plan.md`, and `docs/plans/2026-11-11-carrier-directory/verification.md`. No additional application, migration or workflow changes. Earlier pending-release entries below are preserved history and are superseded by this completion status.

---

## November 11, 2026 — Carriers directory implementation

Chris approved building the simplified expandable-card Carriers tab. Current plan and intended file list: [Carriers implementation plan](docs/plans/2026-11-11-carrier-directory/implementation_plan.md). Work is on `feat/carrier-directory-20261111` from `e07d28bdef1d8a9a21f0eee408b181b625389527`. Implementation and isolated verification are authorized; production migration execution, merge, and deployment remain pending approval of the finished result. Earlier entries below are preserved history.

Implementation complete: directory, Settings resource editor, append-only page default and pending database validation. Local focused suite 281/281, root TypeScript, build, scoped lint and native PostgreSQL 17.11 pass. The strict application baseline comparison reports base=79, candidate=78, new=0 after removing an inherited impossible Sidebar comparison. Hosted PostgreSQL 17.6 and browser gates passed; final mobile follow-up evidence is recorded in PR #528. [Verification and pending release sequence](docs/plans/2026-11-11-carrier-directory/verification.md) records the exact SQL checksum and isolated gates. No production action has occurred.

---

## November 10, 2026 Pacific — Fidelity task complete

The specific product was confirmed privately, and the existing-policy estimate was recorded through the existing authenticated app flow with Chris's authorization. UI confirmation and private database readback verified the original seller/premium, exact reviewed inputs, one recorded_later estimate, one original sale, four correct installments, zero sale-time captures/receipts and one stable request event. No private customer/product/rate/request data is included here. Native retry/idempotency proofs remain valid; no unnecessary retry was executed after a confirmed save.

Only WORK_LOG.md and implementation_plan.md receive this final completion note. The alias fix, migration and Settings rename are already released and verified. No code, migration, deployment configuration or permission changes are required; there are no remaining task blockers. Earlier pending-product and pending-estimate entries below are historical and superseded by this status.

---

## November 10, 2026 Pacific — Production release complete; existing-policy estimate pending

Chris approved the reviewed backend, frontend release and Settings rename. Migration policy_commission_fidelity_alias was applied as hosted version 20261110205228 with the exact reviewed SHA-256 fd42cbf91f9f59585752bd09a663babeddf4b3bf1ee0f05e939394b8439627c5. The pending source is now immutable applied evidence and must not be replayed. Full evaluator/security metadata, unrelated function inventory, RLS and migration-history readback passed; advisors have no new findings.

PR #524 merged at 7757984bc04455d2564b7b1b6e397b3c39c187de with the exact tested tree. Both production deployments are READY; production /commissions documents and the commission asset return HTTP 200, and served JavaScript contains the exact alias. The guarded one-row rename is complete: Fidelity retains the same carrier identity and all preserved business fields. All seven candidate workflows passed; 6,958 frontend tests pass with no new baseline failures, while the existing 79 app type diagnostics remain unchanged. See the newest WORK_LOG entry for deployment IDs, checksums, validation limits and complete evidence.

Only WORK_LOG.md and implementation_plan.md are amended for release closeout; no application, SQL or workflow bytes change. The historical preparation/status entries below remain a chronological record and do not override this release state.

Remaining scope: the specific Fidelity whole-life product and exact authorized record-later inputs/request must be confirmed before any estimate is recorded for the existing policy. Its one sale remains intact, with zero captures/estimates. No historical batch, duplicate sale or fabricated sale-time capture is authorized.

---

## November 10, 2026 Pacific — Fidelity implementation status

Local verification: 336 frontend tests pass (two existing skips); final modal correction 23/23; build/root TypeScript/scoped lint pass; 79 application type diagnostics exactly match main. Native alias/record-later/companion/security/recovery and guarded Settings rename suites pass on isolated PostgreSQL 17.11. Hosted final-head checks are pending. Migration SHA-256 fd42cbf91f9f59585752bd09a663babeddf4b3bf1ee0f05e939394b8439627c5; rename script SHA-256 9547554502c084b60529f9341f9a0392daff574625570babc505bd232fc715f0.

Chris approved the 13-file implementation scope and asked to continue. Branch fix/fidelity-carrier-alias-20261110 is based on f9c8a24402cc5a9f70adc8135270daecacf8422b; PR #486 remains at 2de28c320547983f68bed5f77d8ec9684ea3643d. Production is unchanged. The preparation observations below remain historical evidence, not a claim that implementation has not started.

Supabase CLI 2.84.5 generated 20261110201839_policy_commission_fidelity_alias.sql, moved before authoring into the approved fixed pending path. No hosted history entry was created. The evaluator's exact definition changes from MD5 f1e6cbc2e17d2ca2c2b8652ce8a5e6d1 to 74e05e9bcab074d959c9ed6896bf0f20. Both migration and recovery assert all pg_proc metadata remains unchanged except prosrc. The rename script requires an explicit rename/restore action and checks the complete business-field fingerprint under a short table lock.

The native test runtime available locally is PostgreSQL 17.11; the existing hosted workflow retains its pinned 17.6 image. Local PostgREST is 12.2.3 with the existing verified SHA-256 9f71269e61ac3a940281e93ff415760f5957e430e475ba4c3889f3ede7d5527c. This is isolated synthetic verification, not production execution.

The product category is confirmed as Fidelity whole life; the specific product remains unconfirmed and is not stored in the policy's inspected product fields. No selection or record-later request has been fabricated.

---

# AGENTFLOW — Fidelity carrier identity and commission matching
Implementation plan • November 10, 2026 Pacific • Implementation approved; production actions pending

## Status and authority

Chris approved implementation on November 10, 2026 Pacific. Separate fix branch starts at f9c8a24402cc5a9f70adc8135270daecacf8422b. Production actions remain pending. Read-only GitHub, Supabase and Vercel investigation completed. This document is the only authored project deliverable in this preparation. No implementation edits, GitHub write, migration, production data change, RPC write, merge or deployment has occurred.

Chris's task explicitly requires approval of this concrete plan before implementation. Approval of implementation will authorize preparing and testing the listed changes on a separate branch; exact production backend actions and frontend release remain separately approved. Product confirmation is required for the existing-policy estimate, not for building the alias fix.

## Verified baseline

- Repository: cgarness/agentflow-life-insure.
- Main: f9c8a24402cc5a9f70adc8135270daecacf8422b, rechecked after investigation.
- Read AGENT_RULES.md, VISION.md and the latest WORK_LOG.md entries; reviewed the carrier/commission, production protection, migration/release and verification rules.
- Latest log records Reports cleanup released. Preserve its positive-premium validation and sale writers.
- Vercel agentflow production: READY, deployment dpl_8yBbRCUL8P5W3orJcjWNu52oJWKM at the same main SHA. No deployment was requested.
- Supabase project: jncvvsvckxhqgqvkppmj. Hosted migration head observed: 20261110191037. Recheck before assigning a release version.
- Live private.policy_commission_evaluate(jsonb,jsonb,jsonb,jsonb,text) definition MD5: f1e6cbc2e17d2ca2c2b8652ce8a5e6d1.
- Evaluator owner postgres; SECURITY INVOKER; IMMUTABLE; search_path=pg_catalog, pg_temp; ACL {postgres=X/postgres,agentflow_policy_commission_writer=X/postgres}.
- Existing public.record_policy_commission_estimate_later(uuid,uuid,jsonb,uuid,bigint,text) definition MD5: 49124736e2849106ff933ae5edfc8c10. Preserve it unchanged. It already validates the seller, takes the per-policy lock, prevents a second active estimate and replays stable requests.
- Security, performance and health advisors were read as a baseline. Existing security/performance findings are outside this fix; health returned no findings. No hardening work is bundled.
- A bounded log count was inspected around the conversion; log counts are not evidence of successful commission matching. The function and row reads establish the diagnosis.

## Diagnosis and target behavior

candidateProducts() currently trims and lowercases carrier strings and compares them exactly. The live evaluator independently requires the same carrier identity. Settings has Instabrain while the selected grid uses Fidelity Life. Renaming the display setting to Fidelity alone leaves both matchers unable to match it.

The home-agency target is exactly one existing public.carriers row:
- organization_id: a0000000-0000-0000-0000-000000000001
- id: fad9151b-849b-46dc-b34d-d7e17670abbb
- current name: Instabrain
- replacement name: Fidelity
- currently appointed: true
- preserved-fields MD5, computed over to_jsonb(row) minus name and updated_at: 3d6783e15df06b815d1b2823dc1345bb

The only matching identity exception is:

| Trimmed, case-insensitive input | Canonical comparison identity |
| --- | --- |
| Instabrain | Fidelity Life |
| Fidelity | Fidelity Life |
| Fidelity Life | Fidelity Life |

Normalize both sides of each comparison. Every other carrier continues through its existing trimmed, case-insensitive exact comparison. Fidelity & Guaranty stays distinct. No substring matching, internal-space collapse, punctuation removal, typo correction or broader carrier registry is introduced.

The affected existing policy was verified privately: one sale, positive sale premium snapshot, zero captures, zero estimates. The selected grid has three active Fidelity Life whole-life candidates, so Final Expense does not identify the actual product. Customer identifiers, details, product names, rates, premium and amounts are intentionally excluded from this document and public source.

## Conflict handling

Draft PR #486 remains open and unmerged, head 2de28c320547983f68bed5f77d8ec9684ea3643d; GitHub reports it currently unmergeable. It covers strict age-optional behavior plus a separately gated five-sale historical backfill.

Direct file overlaps with this plan:
- src/lib/commission/policyPreview.ts
- src/lib/commission/__tests__/policyPreview.test.ts
- scripts/run_policy_commission_tests.sh
- .github/workflows/policy-commission-tracking.yml
- AGENT_RULES.md
- WORK_LOG.md

Start from current main on a dedicated fix branch. Do not merge/cherry-pick #486, its migration, backfill scripts or product assumptions. Preserve the current age requirements. If #486 moves or lands, review the actual diff and rerun the matching/security tests before release. Rebase that later work around the approved aliases when appropriate; do not change its five-sale manifest.

Other open PRs were inventoried. Several overlap shared documentation, including #514 and commission closeout #478; preserve their history and do not overwrite root documents from an older branch.

## Exact intended tracked file list

Only these 13 paths are proposed. List them again in the branch's implementation_plan.md before implementation. Any additional tracked path requires an explicit scope amendment before editing.

| Path | Intended change |
| --- | --- |
| src/lib/commission/policyPreview.ts | Add the three-value alias to carrierKey only; preserve candidate categories, sorting and all calculation/eligibility helpers. |
| src/lib/commission/__tests__/policyPreview.test.ts | Alias matrix, case/trim behavior, unrelated-carrier rejection and unchanged policy-type controls. |
| src/components/commission/preview/__tests__/PolicyCommissionEstimate.test.tsx | Alias candidates still require explicit product choice; keep age/term and change-clearing behavior. |
| src/components/contacts/__tests__/policyCommissionPreviewModals.test.tsx | Exercise actual conversion and Record Policy components with synthetic alias products, capture payloads and stable retries. |
| supabase/migrations/pending/policy_commission_fidelity_alias.sql | NEW guarded migration source replacing only the evaluator's carrier-comparison expression. |
| supabase/tests/policy_commission_fidelity_alias.sql | NEW native regression tests for aliases, unchanged rejections, record-later, new-sale companions and idempotency. |
| scripts/run_policy_commission_tests.sh | Apply the candidate only in dedicated isolated scenarios; run alias tests, inventory, preimage/replay guards and recovery tests without weakening historical assertions. |
| .github/workflows/policy-commission-tracking.yml | Add exact pending-migration/ops path triggers and ensure root/app typechecks and relevant preview-hook tests execute. Retain isolated PostgreSQL/PostgREST setup and no production credentials. |
| supabase/ops/policy_commission_fidelity_alias_rollback.sql | NEW exact-postimage-guarded function-only recovery; never remove estimates or rewrite history. |
| supabase/ops/rename_home_agency_fidelity_carrier.sql | NEW guarded, one-row administrative rename with preflight, preservation checks and a separately gated inverse action. |
| implementation_plan.md | Prepend this task's scope and evidence to the current complete plan; preserve previous content. |
| WORK_LOG.md | Newest-first task entry with actual changes, files, checks, release status and remaining gates. |
| AGENT_RULES.md | Narrowly amend the existing commission carrier-matching clause for these exact aliases; do not rewrite unrelated invariants. |

The new migration source has a fixed pending path so the edit allowlist is exact without inventing a production version. After implementation approval, first create its stub using the installed Supabase CLI's documented migration-new command, then move it into the listed pending path before authoring. The generated temporary stub is not committed. No migration is created during this preparation. The release packet will name a version after the then-current hosted head and include the exact SQL checksum; any tracked path change for final version reconciliation is listed before editing. Never edit or replay 20261019170000_policy_commission_tracking.sql or any other historical migration.

## Implementation details

### Frontend

Change carrierKey locally: retain trim().toLowerCase(), then map only instabrain, fidelity and fidelity life to fidelity life. No new dependency, form, UI, schema, product default or calculation engine.

Final Expense continues to offer only whole_life products. Selection remains explicit even when only one product is available. Preserve insured age, term, credited-agent authority, selected-grid/revision checks, contract-level parsing, premium logic and rational arithmetic.

### Backend

Build from the freshly retrieved live evaluator definition, not a historic migration copy. Add a preimage guard for the exact function signature, full definition and security metadata. Refuse drift rather than silently overwriting it.

Use CREATE OR REPLACE with the same signature and attributes, changing only the two normalized carrier operands into exact CASE alias mapping. Preserve the existing regexp-based edge trimming and lowercasing; do not add a new exposed helper, privilege, owner change, RLS policy, schema object or table write.

Verify that all remaining definition bytes and all other live commission functions are unchanged. Preserve every unrelated validation and output: category, seller, grid/revision, product active state, variant, age/term-derived match, level, rate, premium, cents and installment distribution.

Historical policy carrier strings remain untouched. Matching the old value is sufficient.

### One-row Settings rename

Keep this operational data action separate from the comparison-only migration.

In one transaction:
1. Confirm the exact org/id/name, expected preserved-field fingerprint and no conflicting Fidelity/Fidelity Life Settings row.
2. Lock the target and bound concurrency so a conflicting insert/rename cannot create a duplicate during the action.
3. Require exactly one target. UPDATE only name to Fidelity.
4. Read back the same id/org and compare every other business field. The existing carriers_updated_at trigger is allowed to advance updated_at.
5. Assert exactly one changed row and no new carrier. Abort on drift or unexpected differences.

Preserve portal_url, logo_url, contact_phones, contact_emails, is_appointed, created_at, id and organization_id. Do not read contact values into public output.

If already renamed, report an explicitly verified no-op only if identity, uniqueness and preservation checks still hold. Do not silently modify an unexpected row. Recovery changes only this row's name back under the same exact postconditions and requires approval; it does not repair or rewrite policies.

## Verification matrix

All write tests run on a proved isolated localhost PostgreSQL 17.6/PostgREST environment with synthetic records. Do not use a production-connected preview for conversion tests.

1. Frontend/backend alias parity: all 3 x 3 policy/product alias pairs; surrounding whitespace and mixed case; ordinary carrier exact matches still work.
2. Negative identity controls: Fidelity & Guaranty, Fidelity & Guaranty Life, prefixes/suffixes, partial names, misspellings, internal extra spaces and blank values do not cross-match. Fidelity & Guaranty still matches itself.
3. Category controls: Final Expense and Whole Life match eligible whole_life only; Term and IUL remain separately filtered; unknown policy types remain rejected.
4. Explicit selection: no product default; no selected product means no fabricated capture. Product selection and eligible age/term produce the same calculated figures as the existing engine.
5. Native evaluator controls: unrelated seller, grid revision, inactive/unavailable product, variant, level, rate, premium and amount mismatches retain the same refusals.
6. Existing policy: synthetic historical Instabrain policy with one win and no capture/estimate uses record_policy_commission_estimate_later; one recorded_later estimate, correct original seller/premium, four expected installments, no new win, no fabricated capture, and unchanged original policy data.
7. Retry behavior: replay the exact request ID and inputs, including response-loss retry; same estimate/result, no duplicate sale/estimate/installments/events. Changed inputs with the same ID must retain conflict handling; a second new request must not create a second active estimate. Run existing concurrent-write tests.
8. New sale paths: conversion and Record Policy plus the existing create/update-first-policy companion controls. An explicitly selected alias product gives the correct capture/estimate; retry produces exactly one sale and estimate. Preserve the current commission-savepoint behavior.
9. Authorization: own seller/admin, unauthorized user and cross-organization cases remain unchanged; no direct commission-table insert path.
10. Migration integrity: drift refusal, exact expected body diff, unchanged owner/ACL/security/volatility/search_path and unrelated object inventory; defined repeat behavior; recovery restores only the prior evaluator and leaves rows intact. Existing native historical suites remain unmodified.
11. Rename: synthetic dry rehearsal covers missing target, wrong org/id, stale fingerprint, duplicate name, already-renamed state, preserved business fields and trigger timestamp behavior.
12. Private-data review: only the approved alias labels/Fidelity & Guaranty may be real names in fixtures. Use independently synthetic product names, variants, rates and scenarios; never mirror private grid examples or customer records.

Required commands/checks:
- npx tsc --noEmit (required repo gate, but not sufficient).
- npx tsc -p tsconfig.app.json --noEmit compared to exact current main. The root solution config checks zero application files; no false global type-clean claim.
- Focused Vitest commission library, preview/component/modal, usePolicyCommissionPreview, sale API/submission and tracking recovery suites.
- Native scripts/run_policy_commission_tests.sh against isolated PGURL only, including candidate SQL.
- Vite build; whitespace and changed-file audit; privacy review of the full diff.
- Exact final-head CI results before release. Do not count old main/#486 results as candidate verification.

No implementation tests have run yet; this stage verified source and live state only.

## Release sequence and approval boundaries

1. Chris approves this implementation plan. Prepare the separate fix branch, listed files, local tests and draft PR. Publishing a draft may trigger existing read-only CI and integration previews; it is not permission to merge or mutate production. Observe preview outcomes without changing integrations.
2. Present the exact tested commit, migration SQL/checksum/version, pre/postimage hashes, Settings one-row statement and recovery package. Recheck main, PR #486, live function/security metadata and hosted migration history.
3. With exact backend approval, apply only the new alias migration through the supported deliberate migration route. Do not run an unrestricted db push or replay historical migrations.
4. Immediately read back its full definition, metadata, history entry and unrelated function pins. Run security/performance/health advisors and compare with the baseline. Stop on unexplained drift.
5. With exact frontend-release approval, merge the tested PR through the normal PR process. Verify the production deployment SHA, READY state and relevant assets. Never push directly to main.
6. Execute the separately approved one-row Settings rename after the compatible matcher is deployed; read back identity/preserved fields. Have active agents refresh stale carrier lists.
7. For Alexa's existing policy, first obtain the actual product confirmation privately. Re-read the original sale, seller, monthly premium snapshot, valid insured age/term, current selected grid/revision, seller's contract level and exact calculated result. Do not treat the current grid as historical paid compensation.
8. Present the exact one-policy record-later action for approval: authenticated authorized actor, policy, original credited seller, confirmed product/variant, premium, age/term, grid/revision, level/rate/amounts and one stable UUID. Keep this private, outside Git/PR/fixtures. Use the existing app flow or an approved authenticated RPC client; no service-role bypass or invented JWT actor.
9. After approval, call record_policy_commission_estimate_later once; for an unknown response retry the identical request. Do not invoke another sale writer or insert commission rows directly. Read back one recorded_later estimate, matching seller/premium/product, correct installments and unchanged sale count. No actual estimate can be recorded before this product/action gate.
10. Append final WORK_LOG evidence and context snapshot with actual version/deployment/verification. Any recovery requires its own exact authorization; never delete financial history.

## Narrow AGENT_RULES amendment

Amend only the carrier-matching clause in the existing commission-preview invariant, and reference its server parity:

"Commission carrier identity uses the existing trimmed, case-insensitive exact comparison, with only Instabrain, Fidelity and Fidelity Life treated as Fidelity Life in candidateProducts and private.policy_commission_evaluate. Fidelity & Guaranty remains distinct. Final Expense continues to list only that carrier's whole-life candidates; actual product selection is explicit. Aliases do not rewrite stored policies, financial history or sale-time captures."

Preserve the surrounding owner/permission/eligibility language and all unrelated rules.

## Context snapshot

- Changes: preparation plan only; production remains unchanged.
- Decisions: exact three-name alias; one existing Settings row renamed in place; separate branch from main; #486 remains independent; no automatic product.
- Migrations/deployments: none executed. New comparison-only migration and one-row operational action are proposed.
- Verification: source/live function and metadata inspected; Settings uniqueness and affected-policy counts checked; selected-grid ambiguity confirmed; Vercel baseline READY; advisors inspected. Implementation/native/CI acceptance is pending.
- Blockers: implementation approval now; exact backend/release approvals later; actual product confirmation and one-policy writer approval before record-later.
- Next action: approve the implementation plan. Product confirmation may be supplied while implementation proceeds.



---

## Premium fixture scope amendment — before edits

Update existing successful-submission fixtures to supply the newly required premium; preserve all carrier, retry, date, pending-save and appointment-link assertions. Add explicit blank/zero refusal cases.

- `src/components/contacts/__tests__/recordPolicyModal.test.tsx`
- `src/components/contacts/__tests__/addClientSale.test.tsx`
- `src/components/contacts/__tests__/convertLeadModalPolicyFields.test.tsx`
- `src/components/contacts/__tests__/convertLeadModalClosingAppointment.test.tsx`

## Release/recovery scope amendment — before edits

Add `supabase/ops/reports_cleanup_enable.sql`, `supabase/ops/reports_cleanup_readback.sql`, `supabase/ops/reports_cleanup_rollback.sql`, and `docs/plans/2026-11-09-reports-cleanup/release.md`. Revise the already listed pending migration, isolated workflow and SQL test. Contract 3.4.0 identifies the initiated-attempt definition. Preserve all applied migration and original A–D ops/runner bytes. The new enable/readback files pin the same 97-function closure with only the two classifiers and contract version changed. Readback compares v3 summary and v3 volume rather than the deliberately older v2 definition. Rollback requires exact postimages, restores old bodies and removes only the new premium insert guard; no row changes. All production execution remains separately gated.

## Pure validation dependency amendment

Add `src/lib/requiredPolicyPremium.ts` before editing: keep the shared positive-premium validator independent of Supabase imports so form-schema consumers and tests do not initialize the API client. Update the already listed callers and test import.

## Additional backend/test scope — recorded before authoring

- `supabase/migrations/pending/20261109062059_reports_initiated_attempts_and_required_premium.sql` (CLI generated, moved to pending; not applied)
- `supabase/tests/reports_initiated_attempts_and_required_premium.sql`
- `.github/workflows/reports-cleanup.yml` (isolated PostgreSQL 17.6 on pull requests; no production credentials)
- `src/lib/__tests__/reportsKpiRegistry.test.ts` (approved display-label override only; frozen backend registry preserved)

Native tests will create only synthetic data in an isolated Actions PostgreSQL service. No production SQL execution. Existing release runner/enable/recovery pins must be reconciled and independently verified before this pending migration becomes releasable. Historical migrations remain immutable.

## November 8, 2026 Pacific — Reports cleanup, approved implementation; not released

Chris approved proceeding with the fixes and retaining the label Calls. Base: 40e2a962191780a1dbb25fa49c808f7b8b63d09d. Implement on fix/reports-eligible-records-20261109. No production mutation or release is authorized here.

Rules: count valid initiated attempts once, including downstream failures; exclude known refusals and proven not-sent attempts. Preserve actual contacted/talk-time semantics, org scopes, duplicate guards and Voice.js architecture. Use entered appointment outcomes (existing assessable denominators); remove Partial from metric presentation, retaining exclusion details under How it’s calculated. Retain reliable older records, exclude unusable records per metric, and preserve no-data versus zero. Require positive finite premium for recorded policies, while ordinary contact entry and incomplete calculator previews remain allowed. Historical corrections are excluded.

Read-only finding (home agency, rolling 30 days): 2,713 admitted records; 14 records with attempt IDs but missing admission and dispatch-failure evidence; 3 explicit refusals. No claim the 14 reached Twilio. Existing call insertion occurs after local DNC/caller-ID guards and before Voice.js invocation. Need explicit eligibility mapping for missing server evidence; no fabricated backfill.

Exact initial frontend/test/document scope (before editing):
- `AGENT_RULES.md`
- `WORK_LOG.md`
- `src/components/contacts/ConvertLeadModal.tsx`
- `src/components/contacts/RecordPolicyModal.tsx`
- `src/components/reports/AgentPerformanceCards.tsx`
- `src/components/reports/CallFlowAnalysis.tsx`
- `src/components/reports/CallVolumeChart.tsx`
- `src/components/reports/CallingHeatmap.tsx`
- `src/components/reports/CampaignCallsChart.tsx`
- `src/components/reports/CampaignPerformance.tsx`
- `src/components/reports/DataBasisSections.tsx`
- `src/components/reports/HeatmapGrid.tsx`
- `src/components/reports/KpiTile.tsx`
- `src/components/reports/LeadSourceTable.tsx`
- `src/components/reports/ReportBreakdowns.tsx`
- `src/components/reports/__tests__/agentPerformanceTable.test.tsx`
- `src/components/reports/__tests__/reportCustomizer.test.tsx`
- `src/components/reports/__tests__/reportsKpiTile.test.tsx`
- `src/components/reports/__tests__/reportsRegionalPerformance.test.tsx`
- `src/components/reports/__tests__/reportsTables.test.tsx`
- `src/components/reports/regional/RegionalPerformance.tsx`
- `src/components/reports/regional/StateTable.tsx`
- `src/components/reports/reportSectionMap.tsx`
- `src/lib/__tests__/policySaleRecording.test.ts`
- `src/lib/__tests__/reportsBasisText.test.ts`
- `src/lib/__tests__/reportsExportFormat.test.ts`
- `src/lib/__tests__/reportsKpiFormat.test.ts`
- `src/lib/__tests__/reportsV3Fixtures.ts`
- `src/lib/clientSaleForm.ts`
- `src/lib/policySaleRecording.ts`
- `src/lib/report-layout-constants.ts`
- `src/lib/reports-basis-text.ts`
- `src/lib/reports-kpi-format.ts`
- `src/lib/reports-kpi-registry.ts`
- `src/lib/reports-regional.ts`
- `src/lib/reports-v3-export.ts`
- `src/lib/reports-v3-text.ts`

Backend migration and isolated SQL test paths will be listed before authoring after reviewing live function definitions. Production SQL and frontend release require their separately reviewed approvals. Do not edit applied migrations or weaken closure pins. Verification: focused UI/premium cases, root npx tsc --noEmit, regression comparison, isolated SQL acceptance before proposed database release. No dashboard/leaderboard definition change or telephony write-path change in this initial scope.

---

# November 8, 2026 Pacific — Hosted whitespace gate correction

PR #521 publication head f27c0b9 passed the tested local comparison, but the onboarding workflow's mandatory diff check rejects the frozen reportsDialerIntelligence test's final empty line. Complete the requested verification by removing only that trailing blank line. Exact continuation paths, recorded before editing: `src/components/reports/__tests__/reportsDialerIntelligence.test.tsx`, root `implementation_plan.md`, `WORK_LOG.md`, and focused Reports `implementation_plan.md`, `release-proposal.md`, `verification.md`, `context-snapshot.md`. No assertion, application behavior, timeout, workflow or SQL change. Preserve the frozen original and identify this test-only whitespace deviation explicitly.

Verification completed: affected test 12/12, root TypeScript and full main-to-candidate whitespace check all pass.

---

# November 8, 2026 Pacific — Resume approved frontend dependency completion

Chris instructed “Proceed” after the remaining dependency, verification and publication steps were explained. Continue the existing prepared commit 052b1d90, preserving the approved application bytes. This authorizes completing the previously enumerated 36-file test/harness/CI amendment and verification; final production merge/release remains separately approved. No production backend commands or settings changes.

Exact files to touch in this continuation, recorded before implementation:

- `.github/workflows/reports-backend.yml`
- `scripts/reporting_fixture.py`
- `scripts/reports_v3_fixture.py`
- `scripts/reports_v3_perf_verdict.py`
- `scripts/reports_v3_reference.py`
- `scripts/run_reporting_integrity_tests.sh`
- `scripts/run_reports_v3_differential.sh`
- `scripts/run_reports_v3_perf_acceptance.sh`
- `scripts/run_reports_v3_tests.sh`
- `scripts/tests/appointment-evidence-failure-boundaries.mjs`
- `scripts/tests/reports_release_test.py`
- `scripts/tests/sale-premium-correction-concurrency.mjs`
- `supabase/tests/appointment_occurrence_evidence.sql`
- `supabase/tests/appointment_type_categories.sql`
- `supabase/tests/performance_sold_date.sql`
- `supabase/tests/policy_sale_premium_correction.sql`
- `supabase/tests/reference/reports_v3_reference_manifest.json`
- `supabase/tests/reports_fixtures.sql`
- `supabase/tests/reports_integrity.sql`
- `supabase/tests/reports_rpc.sql`
- `supabase/tests/reports_v3_appointment_facts.sql`
- `supabase/tests/reports_v3_call_readers.sql`
- `supabase/tests/reports_v3_calls_identity.sql`
- `supabase/tests/reports_v3_contract.sql`
- `supabase/tests/reports_v3_controls.sql`
- `supabase/tests/reports_v3_dependencies.sql`
- `supabase/tests/reports_v3_differential.sql`
- `supabase/tests/reports_v3_fixtures.sql`
- `supabase/tests/reports_v3_journey.sql`
- `supabase/tests/reports_v3_journey_fixtures.sql`
- `supabase/tests/reports_v3_negative.sql`
- `supabase/tests/reports_v3_performance.sql`
- `supabase/tests/reports_v3_sale_facts.sql`
- `supabase/tests/reports_v3_security.sql`
- `supabase/tests/reports_v3_state_breakdown.sql`
- `supabase/tests/reports_v3_state_harness.sql`
- `implementation_plan.md`
- `WORK_LOG.md`
- `docs/plans/2026-10-31-reports-v2/implementation_plan.md`
- `docs/plans/2026-10-31-reports-v2/release-proposal.md`
- `docs/plans/2026-10-31-reports-v2/verification.md`
- `docs/plans/2026-10-31-reports-v2/context-snapshot.md`

## Dependency closure amendment before restoration

The resumed contract suite identifies three additional absent canonical SQL references, and fixture generation identifies a fourth. Completing the requested missing-dependency repair therefore also requires these four frozen source files. They are restored for static checks and isolated synthetic fixture execution only; restoring them does not execute operations against production or authorize deployment. No application implementation changes.

- `supabase/ops/appointment_evidence_disable.sql`
- `supabase/ops/appointment_evidence_enable.sql`
- `supabase/ops/reporting-accuracy/appointment_evidence_preflight.sql`
- `supabase/ops/reporting-accuracy/check_sale_correction_manifest.sql`

Restore the canonical frozen dependency set from 38bd32d while retaining the previously approved Havana corrections, corrected main C/D guard suites, all deployed SQL and release-runner pins. Verify the contract suite, fixture dependency closure, syntax, root TypeScript and baseline comparison. Reuse unchanged UI visual evidence. Prepare the exact reviewed publication result and automatic workflow/preview effects before publication; do not merge or release production.

Full frontend comparison completed: exact-main baseline 6,831 passing tests; candidate 6,958 passing tests, same one failed assertion and same nine failed suite files (eight missing-supabaseUrl collections plus recordingRetentionVoicemail). No new test/suite failures and zero unhandled runtime errors, verified with the existing comparator and explicit runtime reporter. Baseline was reused from the saved exact-main run with identical dependency lockfile; candidate was freshly rerun. Root TypeScript passes; app TypeScript remains exactly 79 diagnostic identities. Focused Reports 447 pass/two skips; contract 86/86. Previous build and 504 visual checks remain valid for unchanged application/dependency bytes. Full-suite initial attempt was stopped because the runtime-report output variable was omitted, then rerun with it configured; no test was skipped or weakened. Fixture-construction probe corrected an invalid requested stage name to the runner's existing payloads/correction-payloads stages. Historical reference blobs were retrieved from the exact pinned commit and verified; no source replacement or reference-pin relaxation.

Exact continuation scope is the 36 actual dependency changes plus six existing documentation updates; total frontend PR 214 paths. All functional application bytes remain unchanged from the approved prepared commit. Publication/hosted verification may proceed under Chris's current instruction; final merge, production rebuilds and live frontend release are not authorized by this preparation. No production SQL, customer data changes, role simulation, setting changes or manual dispatch occurred.

Evidence: local `checks/summary.json`, contract/Reports/full-suite logs and explicit runtime evidence; the saved original frontend preparation evidence remains the visual/CSV source. Native functional/scale CI will be reported only after actual hosted completion; no fresh native/performance claim here.

---

# November 8, 2026 Pacific — Owner acceptance recorded; frontend preparation scope APPROVED

Chris approved the actual 44 screenshots, 37 CSV exports and map provenance in Reports_V2_D_Correction_Review_2026-11-08.zip, and the bounded launch exception for the two B6 historical events: premium and Sold Date differences remain unchanged and unclassified pending business evidence. This is not a clean manifest result. Independent human reviewer remains waived, not signed off. Acceptance is recorded in PR #520. No frontend publication or deployment approval is inferred.

Backend A–D complete: read-back run 42545080496, history run 42547496397; 376 history rows/head 20261105120044, all 20 Reports records, contract 3.3.0. Five D digests match. Prior history and all ordinary public/private function definitions/ACLs unchanged. No backend commands beyond already authorized stages; no customer correction/classification. Three confirmed Pacific zones retain valid configuration.

Current main 3865fa9783c3743354d750fbfe36ed8f87c2c193, tree 6cb475d9c83ad6cec03dbd732989ca2d7d9f8a3f. Frozen candidate 38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c remains intact. Fresh open-PR inspection: #486 2de28c320547983f68bed5f77d8ec9684ea3643d and #514 3c54f4d13de7b6901db33c111d94fb70d4f42f6a unchanged. Shared docs and commission components require coordination; neither PR is merged here. Local current branch fix/reports-d-null-guards-20261108 has the main tree before this plan-only edit. Intended new preparation branch after approval: prep/reports-frontend-20261108, from exact current main (recheck first).

## Authorization boundary

Chris explicitly approved local preparation of the exact 178-path candidate below. The allowlist was recorded before edits. Preparation is local only: no push, PR, hosted preview, manual dispatch, merge, settings change or deployment. Publication effects must be reported for a later exact-head approval. Existing integrations may start Actions, Supabase preview migrations and both Vercel previews on publication; do not change their settings.

## Preparation procedure after approval

1. Create isolated branch from current main after rechecking conflicts. Port only the 163 listed src paths and seven support paths from frozen candidate. Preserve main's newer Sheets test readiness fix, corrected SQL …31/…42, release runner and workflow bytes. No wholesale integration-branch merge. Do not modify frozen application bytes for visual polish. Any additional path or app correction needs a reviewed amendment and approval.
2. Reconcile eight listed documentation paths. Record newest-first WORK_LOG entry with completed backend stages and both owner decisions. Apply only already approved B/C/D frontend and F clauses, and reconcile installed backend status. FullScreenContactView exception EXACTLY: “The Package B FullScreenContactView.tsx exception permits only the existing single onPolicyRecordChanged prop. It does not authorize another component mount or unrelated refactoring.” Its diff is the single prop only. DialerPage forwards type and sourceCallId; TwilioContext stays byte-identical. Preserve browser Voice.js connect, admission/telemetry and re-entrancy guards.
3. Keep organization_id/RLS, optional maybeSingle lookups, Zod contracts/forms and Tailwind rules. No production mocks/secrets, schema changes, category writes, corrections or customer role simulations. Synthetic harness remains isolated; use its completed A+B+C+D state and retained evidence, never production writes to exercise new controls.
4. Run root npx tsc --noEmit, existing relevant Reports/calendar/policy/link/dialer tests, app typecheck, lint and build. Compare baseline failures by diagnostic identity against exact main. Verify narrow contact/dialer diffs, no backend-byte drift, third-party geometry checksum/provenance and existing telephony gate. Use existing synthetic visual/CSV harness and document any evidence differences; owner acceptance of the archived candidate is not blanket acceptance of later visual changes. Do not run new hosted dispatches.
5. Report exact commit/tree, file list, checks and any baseline failures. Prepare a reviewable publication proposal with automatic Actions/Supabase/Vercel effects; exact frontend merge/release remains separate. No all-users availability claim before served-app verification.

## Exact proposed 178-path allowlist

163 source paths (M modify, A add, D remove), all from frozen candidate:

- `M` `src/App.tsx`
- `M` `src/components/calendar/AppointmentModal.tsx`
- `A` `src/components/calendar/AppointmentOutcomePanel.tsx`
- `A` `src/components/calendar/PolicyLinkPrompt.tsx`
- `A` `src/components/calendar/__tests__/appointmentModalOutcome.test.tsx`
- `A` `src/components/calendar/__tests__/appointmentOutcomePanel.test.tsx`
- `M` `src/components/contacts/ClientPolicies.tsx`
- `A` `src/components/contacts/ClosingAppointmentField.tsx`
- `M` `src/components/contacts/ConvertLeadModal.tsx`
- `M` `src/components/contacts/FullScreenContactView.tsx`
- `A` `src/components/contacts/PolicyAppointmentLinkStatus.tsx`
- `A` `src/components/contacts/PolicySaleCallLinkStatus.tsx`
- `M` `src/components/contacts/RecordPolicyModal.tsx`
- `A` `src/components/contacts/SaleSourceCallChip.tsx`
- `M` `src/components/contacts/__tests__/clientPolicies.test.tsx`
- `A` `src/components/contacts/__tests__/closingAppointmentField.test.tsx`
- `A` `src/components/contacts/__tests__/convertLeadModalClosingAppointment.test.tsx`
- `A` `src/components/contacts/__tests__/correctSalePremiumDialog.test.tsx`
- `M` `src/components/contacts/__tests__/policyCommissionHandoffModals.test.tsx`
- `A` `src/components/contacts/__tests__/saleSourceCall.test.tsx`
- `A` `src/components/contacts/policy-correction/CorrectSalePremiumDialog.tsx`
- `A` `src/components/contacts/policy-correction/PolicySalePremiumSection.tsx`
- `A` `src/components/contacts/policy-correction/SalePremiumHistory.tsx`
- `M` `src/components/layout/AppLayout.tsx`
- `M` `src/components/layout/FloatingDialer.tsx`
- `A` `src/components/layout/TrackedCallObserver.tsx`
- `M` `src/components/layout/__tests__/floatingDialerDisposition.test.tsx`
- `M` `src/components/layout/__tests__/viewAsRouteAllowlist.test.tsx`
- `A` `src/components/leaderboard/__tests__/correctedPremiumSurfaces.test.tsx`
- `A` `src/components/leaderboard/__tests__/recentWinsPremium.test.tsx`
- `A` `src/components/reports/ActivityStrip.tsx`
- `D` `src/components/reports/AgentEfficiency.tsx`
- `D` `src/components/reports/AgentEfficiencyScatter.tsx`
- `M` `src/components/reports/AgentPerformanceCards.tsx`
- `M` `src/components/reports/CallDurationAnalysis.tsx`
- `M` `src/components/reports/CallFlowAnalysis.tsx`
- `M` `src/components/reports/CallVolumeChart.tsx`
- `M` `src/components/reports/CallingHeatmap.tsx`
- `M` `src/components/reports/CampaignPerformance.tsx`
- `D` `src/components/reports/CampaignTotalsFoot.tsx`
- `D` `src/components/reports/CommunicationsStats.tsx`
- `M` `src/components/reports/DataBasisSections.tsx`
- `M` `src/components/reports/DispositionDeepDive.tsx`
- `M` `src/components/reports/DispositionsPieChart.tsx`
- `M` `src/components/reports/HeatmapGrid.tsx`
- `A` `src/components/reports/KpiStatusNote.tsx`
- `A` `src/components/reports/KpiTile.tsx`
- `M` `src/components/reports/LeadSourceTable.tsx`
- `A` `src/components/reports/MoreMetrics.tsx`
- `M` `src/components/reports/PoliciesSoldChart.tsx`
- `D` `src/components/reports/PremiumCoverage.tsx`
- `A` `src/components/reports/ReportBreakdowns.tsx`
- `M` `src/components/reports/ReportContextLine.tsx`
- `M` `src/components/reports/ReportCustomizer.tsx`
- `M` `src/components/reports/ReportDataBasis.tsx`
- `A` `src/components/reports/ReportExportMenu.tsx`
- `M` `src/components/reports/ReportPanelState.tsx`
- `M` `src/components/reports/ReportScopeTabs.tsx`
- `M` `src/components/reports/ReportTableFrame.tsx`
- `M` `src/components/reports/ReportTrends.tsx`
- `D` `src/components/reports/ReportsActivityFlow.tsx`
- `A` `src/components/reports/ReportsEffortSection.tsx`
- `D` `src/components/reports/ReportsOverview.tsx`
- `A` `src/components/reports/ReportsProduction.tsx`
- `M` `src/components/reports/ReportsToolbar.tsx`
- `A` `src/components/reports/ScaleLegend.tsx`
- `M` `src/components/reports/SectionRenderer.tsx`
- `D` `src/components/reports/StatCard.tsx`
- `D` `src/components/reports/StatsGrid.tsx`
- `D` `src/components/reports/__tests__/ReportsOverview.test.tsx`
- `M` `src/components/reports/__tests__/agentPerformanceTable.test.tsx`
- `M` `src/components/reports/__tests__/reportCustomizer.test.tsx`
- `M` `src/components/reports/__tests__/reportPresentation.test.tsx`
- `M` `src/components/reports/__tests__/reportTrendCharts.test.tsx`
- `M` `src/components/reports/__tests__/reportsCallDuration.test.tsx`
- `M` `src/components/reports/__tests__/reportsControls.test.tsx`
- `M` `src/components/reports/__tests__/reportsDataBasis.test.tsx`
- `M` `src/components/reports/__tests__/reportsDialerIntelligence.test.tsx`
- `A` `src/components/reports/__tests__/reportsHeatmapKeyboard.test.tsx`
- `A` `src/components/reports/__tests__/reportsKpiTile.test.tsx`
- `A` `src/components/reports/__tests__/reportsRegionalPerformance.test.tsx`
- `M` `src/components/reports/__tests__/reportsTables.test.tsx`
- `M` `src/components/reports/__tests__/reportsTrends.test.tsx`
- `A` `src/components/reports/agentPerformanceColumns.ts`
- `A` `src/components/reports/regional/RegionalPerformance.tsx`
- `A` `src/components/reports/regional/StateDetails.tsx`
- `A` `src/components/reports/regional/StateMap.tsx`
- `A` `src/components/reports/regional/StateMapSmallStates.tsx`
- `A` `src/components/reports/regional/StateTable.tsx`
- `A` `src/components/reports/regional/UnmappedNotice.tsx`
- `A` `src/components/reports/regional/usStatePaths.ts`
- `M` `src/components/reports/reportSectionMap.tsx`
- `A` `src/components/reports/useGridNavigation.ts`
- `A` `src/components/settings/AppointmentTypeCategoryControl.tsx`
- `M` `src/components/settings/CalendarSettings.tsx`
- `A` `src/components/settings/__tests__/calendarSettingsCategory.test.tsx`
- `A` `src/hooks/__tests__/usePremiumCorrectionSubmission.test.tsx`
- `M` `src/hooks/__tests__/useReportLayout.test.tsx`
- `D` `src/hooks/__tests__/useReportsData.test.tsx`
- `A` `src/hooks/__tests__/useReportsPage.test.tsx`
- `A` `src/hooks/useActiveInboundCallRow.ts`
- `M` `src/hooks/useAppointmentTypes.ts`
- `A` `src/hooks/useClosingAppointmentCandidates.ts`
- `A` `src/hooks/useClosingAppointmentLink.ts`
- `A` `src/hooks/usePolicySalePremiums.ts`
- `A` `src/hooks/usePremiumCorrectionSubmission.ts`
- `A` `src/hooks/useReportExports.ts`
- `M` `src/hooks/useReportLayout.ts`
- `D` `src/hooks/useReportsData.ts`
- `A` `src/hooks/useReportsPage.ts`
- `M` `src/index.css`
- `A` `src/lib/__tests__/appointmentLinkRetry.test.ts`
- `A` `src/lib/__tests__/appointmentOutcome.test.ts`
- `A` `src/lib/__tests__/appointmentTypeCategories.test.ts`
- `A` `src/lib/__tests__/policySaleCorrection.test.ts`
- `A` `src/lib/__tests__/policySaleRecordingLinkHook.test.ts`
- `A` `src/lib/__tests__/rawPremiumConsumers.test.ts`
- `M` `src/lib/__tests__/reportLayoutNormalization.test.ts`
- `M` `src/lib/__tests__/reportLayoutPersistence.test.ts`
- `D` `src/lib/__tests__/reportStatComputations.test.ts`
- `M` `src/lib/__tests__/reportsContracts.test.ts`
- `M` `src/lib/__tests__/reportsIntegrity.test.ts`
- `A` `src/lib/__tests__/reportsKpiFormat.test.ts`
- `A` `src/lib/__tests__/reportsKpiRegistry.test.ts`
- `M` `src/lib/__tests__/reportsPolicySource.test.ts`
- `A` `src/lib/__tests__/reportsRegionalGeometry.test.ts`
- `M` `src/lib/__tests__/reportsRegistrySnapshot.test.ts`
- `A` `src/lib/__tests__/reportsV3Contracts.test.ts`
- `A` `src/lib/__tests__/reportsV3Export.test.ts`
- `A` `src/lib/__tests__/reportsV3Fixtures.ts`
- `A` `src/lib/__tests__/reportsV3Schemas.test.ts`
- `A` `src/lib/__tests__/saleSourceCall.test.ts`
- `A` `src/lib/appointmentLinkRetry.ts`
- `A` `src/lib/appointmentOutcome.ts`
- `A` `src/lib/appointmentOutcomeGate.ts`
- `M` `src/lib/calendar/appointmentTypes.ts`
- `M` `src/lib/dialer-api.ts`
- `A` `src/lib/policyAppointmentLinks.ts`
- `A` `src/lib/policySaleCorrection.ts`
- `M` `src/lib/policySaleOutcome.ts`
- `M` `src/lib/policySaleRecording.ts`
- `A` `src/lib/recentTrackedCall.ts`
- `M` `src/lib/report-layout-constants.ts`
- `M` `src/lib/reports-export.ts`
- `A` `src/lib/reports-kpi-format.ts`
- `A` `src/lib/reports-kpi-registry.ts`
- `A` `src/lib/reports-panels.ts`
- `M` `src/lib/reports-queries.ts`
- `A` `src/lib/reports-regional.ts`
- `A` `src/lib/reports-scale.ts`
- `A` `src/lib/reports-v3-export.ts`
- `A` `src/lib/reports-v3-queries.ts`
- `A` `src/lib/reports-v3-schemas.ts`
- `A` `src/lib/reports-v3-text.ts`
- `A` `src/lib/saleCallLinkRetry.ts`
- `D` `src/lib/stat-computations.ts`
- `M` `src/lib/supabase-conversion.ts`
- `M` `src/pages/DialerPage.tsx`
- `M` `src/pages/Reports.tsx`
- `M` `src/pages/__tests__/dialerAppointmentSaveContract.test.ts`
- `A` `src/pages/__tests__/dialerPageReportsV2Exceptions.test.ts`
- `M` `src/pages/__tests__/reportsPage.test.tsx`
- `M` `src/pages/__tests__/reportsScopeIntegration.test.tsx`

Seven frozen support paths:

- `THIRD_PARTY_NOTICES.md`
- `tailwind.config.ts`
- `scripts/geo/build-us-state-paths.mjs`
- `scripts/tests/reports-visual/README.md`
- `scripts/tests/reports-visual/stubs.ts`
- `scripts/tests/reports-visual/verify.mjs`
- `scripts/tests/reports-visual/vite.config.ts`

Eight documentation paths (surgical reconciliation, not frozen replacement):

- `implementation_plan.md`
- `WORK_LOG.md`
- `AGENT_RULES.md`
- `docs/plans/2026-10-31-reports-v2/implementation_plan.md`
- `docs/plans/2026-10-31-reports-v2/release-proposal.md`
- `docs/plans/2026-10-31-reports-v2/production-release.md`
- `docs/plans/2026-10-31-reports-v2/verification.md`
- `docs/plans/2026-10-31-reports-v2/context-snapshot.md`

## Local verification closeout

Local verification complete, with a release blocker retained. Root npx tsc --noEmit and npm run build pass. App typecheck has the same 79 diagnostics by file/code/message/multiplicity as exact main. Whole-repository lint retains the same 11 error identities; 142 baseline warnings become 145, adding only three frozen react-refresh/only-export-components warnings in ReportBreakdowns.tsx, SectionRenderer.tsx and reportSectionMap.tsx. No application bytes were changed to remove these warnings.

Full Vitest comparison: main 6,831 passed / 1 failed / 5 skipped (6,837 tests); candidate 6,872 passed / 1 failed / 8 skipped (6,881 tests). The failing recordingRetentionVoicemail test and eight missing-supabaseUrl collection failures are identical baseline failures. Both runs report zero unhandled runtime errors. One additional candidate collection failure, reportsV3Contracts.test.ts, is caused by the absent supabase/tests/reports_v3_performance.sql and its existing frozen fixture/runner/CI dependencies. The existing verification script correctly stops at this new suite failure. Targeted imported tests: 419 passed, 4 skipped, zero failed assertions, with that same collection blocker. No test was weakened or skipped to obtain a pass.

Fresh isolated browser evidence: 474/474 primary and 30/30 supplementary checks pass, with 44 actual screenshots and 37 actual CSV exports. All 37 CSVs match the retained 3.3.0 review archive excluding generation timestamp rows. The frozen UI ran against retained native A+B+C+D synthetic payloads; no fresh production read or database execution occurred. Mobile export controls were visually inspected. Map module SHA-256 remains 8743d131d5dc8833a9459fd2ab89a112eeeee346e957d628dd22719b5d858ea2. The sole diff-check warning is the frozen reportsDialerIntelligence.test.tsx trailing blank line at EOF, retained to preserve exact bytes.

Scope audit: all 170 source/support paths match the frozen candidate exactly (including intended removals); all 178 changed paths are approved. Backend SQL, release runner, workflows, TwilioContext and main's newer Sheets test remain unchanged. Current remote main rechecked at 3865fa9783c3743354d750fbfe36ed8f87c2c193.

Next approval: the exact 36-file local test/harness/CI scope amendment listed in root implementation_plan.md. None of those paths is modified here. This is required by the explicit file allowlist, not a new architecture project. Publication effects, exact-head PR/hosted execution approval and final frontend release remain later gates. No push, PR, hosted preview, dispatch, backend mutation, settings change, merge or deployment occurred. Frontend availability is not claimed. Actual fresh review evidence is packaged as Reports_V2_Frontend_Preparation_2026-11-09.zip.

## Unapplied scope amendment — approval required before any of these 36 files change

The frozen src/lib/__tests__/reportsV3Contracts.test.ts cannot collect: it reads supabase/tests/reports_v3_performance.sql, which is absent on backend-only main. It also requires the differential SQL, reference manifest, differential runner and the canonical v3 CI job definitions. Importing only that first file would leave further failures. The complete existing fixture/runner/CI dependency set is listed below; no new architecture or production SQL is proposed.

Proposed action after separate approval: port these existing frozen test/harness/CI files, retaining the corrected main policy_sale_call_links.sql and policy_appointment_attributions.sql suites, deployed migrations and release runner. Preserve the already documented four Havana fixture overlays where applicable; do not relax timeouts, assertions or accepted performance limits. Verify all dependencies locally, rerun the contract suite and baseline comparison, then report exact publication effects. This proposal does not authorize a workflow dispatch, hosted CI, production read/write, publication or deployment. None of these 36 paths has changed in this preparation commit.

- `.github/workflows/reports-backend.yml`
- `scripts/reporting_fixture.py`
- `scripts/reports_v3_fixture.py`
- `scripts/reports_v3_perf_verdict.py`
- `scripts/reports_v3_reference.py`
- `scripts/run_reporting_integrity_tests.sh`
- `scripts/run_reports_v3_differential.sh`
- `scripts/run_reports_v3_perf_acceptance.sh`
- `scripts/run_reports_v3_tests.sh`
- `scripts/tests/appointment-evidence-failure-boundaries.mjs`
- `scripts/tests/reports_release_test.py`
- `scripts/tests/sale-premium-correction-concurrency.mjs`
- `supabase/tests/appointment_occurrence_evidence.sql`
- `supabase/tests/appointment_type_categories.sql`
- `supabase/tests/performance_sold_date.sql`
- `supabase/tests/policy_sale_premium_correction.sql`
- `supabase/tests/reference/reports_v3_reference_manifest.json`
- `supabase/tests/reports_fixtures.sql`
- `supabase/tests/reports_integrity.sql`
- `supabase/tests/reports_rpc.sql`
- `supabase/tests/reports_v3_appointment_facts.sql`
- `supabase/tests/reports_v3_call_readers.sql`
- `supabase/tests/reports_v3_calls_identity.sql`
- `supabase/tests/reports_v3_contract.sql`
- `supabase/tests/reports_v3_controls.sql`
- `supabase/tests/reports_v3_dependencies.sql`
- `supabase/tests/reports_v3_differential.sql`
- `supabase/tests/reports_v3_fixtures.sql`
- `supabase/tests/reports_v3_journey.sql`
- `supabase/tests/reports_v3_journey_fixtures.sql`
- `supabase/tests/reports_v3_negative.sql`
- `supabase/tests/reports_v3_performance.sql`
- `supabase/tests/reports_v3_sale_facts.sql`
- `supabase/tests/reports_v3_security.sql`
- `supabase/tests/reports_v3_state_breakdown.sql`
- `supabase/tests/reports_v3_state_harness.sql`


---

# November 8, 2026 Pacific — Approved Package D nullable guard correction

Chris approved targeted corrections, regression tests, release checksums and plan/work-log updates after two read-only reproductions in unapplied …42. Work on isolated branch fix/reports-d-null-guards-20261108. Main remains 401f758d884677eae0e85ac1acb22adabb393ccd; local starting tree is identical. PR #486/#514 heads remain unchanged. No publication, merge, production mutation or frontend change is included.

Exact intended files before editing implementation:
- implementation_plan.md
- WORK_LOG.md
- docs/plans/2026-10-31-reports-v2/implementation_plan.md
- docs/plans/2026-10-31-reports-v2/release-proposal.md
- docs/plans/2026-10-31-reports-v2/production-release.md
- docs/plans/2026-10-31-reports-v2/verification.md
- docs/plans/2026-10-31-reports-v2/context-snapshot.md
- supabase/migrations/20261105120042_policy_appointment_attributions.sql
- scripts/reports_release.py
- supabase/tests/policy_appointment_attributions.sql (restore canonical tests and add API regressions)
- scripts/test_policy_appointment_null_guards.sh (disposable native test runner)

Reject the contact-membership and root-none supersession predicates unless explicitly TRUE. Preserve existing organization/visibility/authority checks, admin corrections, idempotency and append-only history. Exercise real authenticated APIs with NULL identities/assignees, mismatches, valid seller/assignee/lineage and admin paths; demonstrate each original guard fails its regression independently. Use synthetic native PostgreSQL only; no production credentials. Repin only …42 source and CLI statement checksums with Supabase CLI 2.121.0 / PostgreSQL 17.6. Verify full release rehearsal, canonical appointment suite, root TypeScript and scope/whitespace checks. Preserve frozen 38bd32d intact and report exact deviations.

Record prior separately authorized C history and D …40/baseline/…41 outcomes. Remaining …42–…44/history and frontend gates stay open. Human independent review remains waived, not signed off.

Completed: both authenticated regressions and independent original-guard negative controls pass; full native v3 suite, 17/17 release rehearsal and E12 link concurrency pass. Exact …42 source/CLI pins updated; 187 Reports tests pass/one skip; root TypeScript/build pass; app/lint baseline identities match current main. Production only inspected read-only. Publication of the exact 11-file commit/draft PR with four matching Actions workflows and Supabase/Vercel preview effects is the next separate approval.

---

# November 7, 2026 Pacific — Proceed and finish: Package C identity correction

Chris instructed proceeding with and finishing the build after the C-NULL-IDENTITY blocker was disclosed. Implement and verify the correction on an isolated branch; production stages remain separately gated. Preserve the original frozen commit, with explicit reviewed deviations rather than silently representing revised bytes as frozen.

Exact intended paths before implementation:
- implementation_plan.md
- WORK_LOG.md
- AGENT_RULES.md
- docs/plans/2026-10-31-reports-v2/implementation_plan.md
- docs/plans/2026-10-31-reports-v2/release-proposal.md
- docs/plans/2026-10-31-reports-v2/production-release.md
- docs/plans/2026-10-31-reports-v2/verification.md
- docs/plans/2026-10-31-reports-v2/context-snapshot.md
- supabase/migrations/20261105120031_policy_sale_call_link_capture.sql
- scripts/reports_release.py
- supabase/tests/policy_sale_call_links.sql
- scripts/tests/sale-call-link-failure-boundaries.mjs
- scripts/run_policy_commission_tests.sh
- .github/workflows/policy-commission-tracking.yml

Reject nullable identity with IS NOT TRUE. Import the canonical frozen C tests/failure-boundary runner and append only its C section to the existing commission harness; extend CI paths. Add actual wrapper regression coverage and demonstrate failure on old SQL. Recalculate only affected source/history pins using the pinned CLI; report-closure pins should not change because capture is outside the report closure. Run native synthetic commission and full release rehearsal, root TypeScript and scope checks. No live policy writes, calls, role simulation, backend release or frontend integration.

Completed: corrected predicate and API regressions, original-SQL negative control, canonical failure boundaries, full native commission harness, 17/17 release rehearsal, CLI repin, TypeScript/syntax/whitespace and source-scope checks. Retained evidence is in verification.md. Continue publication on existing draft PR #519; observe exact-head CI. Production remains unchanged and separately gated.

---

# November 7, 2026 Pacific — Approved Package B closeout and Package C preparation

Chris approved local documentation edits and read-only Package C preparation. Base main is e2739c26e21f8e159b783ccf59046fed55560b16; the local starting tree is identical. No publication, merge, deployment, production write, role simulation or synthetic sale is authorized.

Exact intended files, listed before edits to other files:
- implementation_plan.md
- WORK_LOG.md
- AGENT_RULES.md
- docs/plans/2026-10-31-reports-v2/implementation_plan.md
- docs/plans/2026-10-31-reports-v2/release-proposal.md
- docs/plans/2026-10-31-reports-v2/production-release.md
- docs/plans/2026-10-31-reports-v2/verification.md
- docs/plans/2026-10-31-reports-v2/context-snapshot.md

Consolidate Package B's separately approved production evidence, mark its backend invariants deployed, inspect live Package C preimages/absence/lineage writers and current frontend/telephony boundaries, and prepare proposed A-618/A-591 wording. Preserve all 36 frozen release files from 38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c. Verify exact scope, whitespace, frozen bytes and root TypeScript. Retain B5/B6, owner acceptance, future telephony integration and all production gates. Next decision is publication of the finished documentation-only branch, not production execution.

Completed: eight-file preparation and read-only preflight. C-NULL-IDENTITY blocks Package C release; see verification.md. Root TypeScript, whitespace, scope, 34 SQL pins and 36 frozen-byte checks pass. No production changes or publication.

---

## November 7, 2026 Pacific — Package B preparation approved

Chris approved read-only Package B preflight/security review and local preparation of exactly the eight documentation files below. Base: main `15d967320af7a0bd9774e09bc57e0dd31f97900c`; isolated branch `docs/reports-package-b-preparation-20261107`. Package A is installed, enabled and recorded. No publication, merge, production mutation, role simulation, workflow dispatch or frontend release is authorized by this preparation approval.

Exact intended files, recorded before editing:
1. `implementation_plan.md`
2. `WORK_LOG.md`
3. `docs/plans/2026-10-31-reports-v2/implementation_plan.md`
4. `docs/plans/2026-10-31-reports-v2/release-proposal.md`
5. `docs/plans/2026-10-31-reports-v2/production-release.md`
6. `docs/plans/2026-10-31-reports-v2/verification.md`
7. `docs/plans/2026-10-31-reports-v2/context-snapshot.md`
8. `AGENT_RULES.md` — only Package B backend clauses A-40, A-34 and A-851, marked prepared/not deployed.

Review current main, open #486 and #514, live function preimages, absent Package B objects, Package A history and advisors. Inspect frozen correction authorization, tenant boundaries, RLS/ACL, append-only audit, concurrency, idempotency and unchanged-sale checks. Record Package A workflow evidence and limits; do not invent independent sign-off or owner acceptance. Preserve all 36 frozen release files and candidate `38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c`. Run root `npx tsc --noEmit`, whitespace/scope checks and byte comparisons. Prepare a local documentation commit for separate publication approval.

Preparation complete: fresh live preimage/absence/history/advisor checks match; technical source review complete; current #486 direct-function-overlap warning corrected; exactly eight documentation paths changed. Root TypeScript, whitespace, all 34 SQL pins and 36 frozen-byte comparisons pass. No hosted publication, mutation or impersonation. Publication of the local commit and a draft PR is the next separate approval; later merge and production stages are not included.

## November 7, 2026 Pacific — Approved Sheets test readiness correction

Chris approved the additional Sheets test file and existing plan/log updates. Starting head ae693f791f1a0f6901d56f8f96e34fe5dab3a819; main remains 09ec29a4e6a22f9679d1cfa44b2f1cf57c874e2d. Existing #486 premium overlap and #514 shared docs remain separate.

Exact intended files before editing:
- `src/components/settings/google-sheets/__tests__/googleSheetsV2Ui.test.tsx`
- `implementation_plan.md`
- `WORK_LOG.md`
- `docs/plans/2026-10-31-reports-v2/implementation_plan.md`
- `docs/plans/2026-10-31-reports-v2/evidence/release-readiness-2026-11-06.md`

Make pickTab wait for Phone to be mapped, not merely for the control to exist. Preserve all assertions, timeouts, legacy/v2 paths and the comparison gate. Run the Sheets suite on base/candidate, root TypeScript, scoped lint/build and frozen-byte checks; publish the approved follow-up and verify CI/previews. No runtime application change, backend action, merge or production release. All 36 frozen release files remain unchanged. Total PR scope becomes 49 paths.

Local verification complete: 26/26 Sheets tests pass on base and candidate; root TypeScript, scoped lint, build and all frozen-byte checks pass. Publish this approved follow-up and record final CI on PR #517.

## November 6, 2026 Pacific — Finish Reports V2 technical preparation

Chris requested “Finish this build” after explicitly waiving the independent reviewer requirement and authorizing Pacific reporting zones for the three organizations. Continue the existing release preparation; no new features. The waiver is an owner decision, not independent sign-off. Exact starting PR #517 head: `62a5430251113b0bd6fb93c9811dda8773371fbf`; current main/production: `09ec29a4e6a22f9679d1cfa44b2f1cf57c874e2d`.

Exact intended repository files, all already inside the approved documentation allowlist:
- `implementation_plan.md`
- `WORK_LOG.md`
- `docs/plans/2026-10-31-reports-v2/implementation_plan.md`
- `docs/plans/2026-10-31-reports-v2/release-proposal.md`
- `docs/plans/2026-10-31-reports-v2/evidence/security-review-2026-11-06.md`
- `docs/plans/2026-10-31-reports-v2/evidence/release-readiness-2026-11-06.md`

Verify current main, conflicts, six exact-head CI results, production migration baseline and saved zones. Rehearse all 36 release files from this assembled branch using the unchanged frozen `38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c` harness in an isolated disposable PostgreSQL 17.6 TLS environment, with the four already-approved historical Havana test files overlaid. Keep test support outside this PR. Use Supabase CLI 2.121.0; no production credential or connection. Preserve all release bytes and the frozen candidate. Run root TypeScript/build and retain the passing exact-head baseline comparisons; documentation-only changes do not change runtime diagnostics.

Record real results and exact next release actions. B6's two findings remain unclassified: propose preservation/deferral for owner decision without inventing causes or correcting records. Owner visual/CSV/map acceptance, exact merge, each production release stage, category writes and production-user read-back remain separately controlled. No new workflow dispatch, integration change, migration, production data change or deployment is included.

Completed: native 17/17 release rehearsal and non-performance v3 security/contract/index/concurrency suites pass; 86/86 frozen contract tests pass. Engine XML support was corrected without source changes. Root TypeScript/build and 384 Reports tests pass (one skipped); existing app-type/lint findings match main. Production preflight and saved zones verified read-only. Logs retrieved and temporary VM stopped. Publish the six-document closeout and observe its automatic checks; production and owner-acceptance gates remain as listed.

## November 6, 2026 — Approved remaining Havana test correction

Chris approved the exact additional historical-date diff on PR #517, local validation, documentation and publication with automatic CI/preview attempts. Base: 9b673e06a7157e51066862e8b1079a1d17ccc929. Exact intended files:
- `supabase/tests/reports_integrity.sql`
- `supabase/tests/performance_sold_date.sql`
- `implementation_plan.md`
- `WORK_LOG.md`
- `docs/plans/2026-10-31-reports-v2/evidence/release-readiness-2026-11-06.md`

Move the T-1 Havana edge samples and window/bucket expectations to November 2, 2025, preserving all counts and boundary assertions. Move the two performance Sold Date repeated-midnight samples to the same historical day. Preserve existing historical T-2 sessions. Run counts/recovery and relevant tests, root/app TypeScript, lint/build with baseline identity comparison. Verify all 36 frozen release files unchanged. Publish these five files only; observe automatic checks. No dispatch, merge, production execution or settings change. Independent reviewer and owner acceptance remain pending.

## November 6, 2026 — Approved Havana fixture correction for PR #517

Chris approved the two-file test scope expansion, existing documentation updates, local validation and publication with automatic CI/preview attempts. Base PR head: 7400de623f96737f84dd638220dc1e564e173392; main: 09ec29a4e6a22f9679d1cfa44b2f1cf57c874e2d. No merge, dispatch, production execution or integration setting change.

Exact intended files for this follow-up:
- `supabase/tests/reports_fixtures.sql`
- `supabase/tests/reports_rpc.sql`
- `implementation_plan.md`
- `WORK_LOG.md`
- `docs/plans/2026-10-31-reports-v2/evidence/release-readiness-2026-11-06.md`

Move only the Havana fall-back case to November 2, 2025. Set k30 to November 1 12:00Z and k31 to November 2 04:30Z; add k39 at November 2 05:30Z to exercise both occurrences of 00:30. Expect prior-day count 1, fall-back-day/midnight-hour count 2, start November 2 04:00Z and exclusive end November 3 05:00Z. Preserve Los Angeles, spring-forward, bucket parity and calendar-day property checks. IANA tzdb 2026f removed the formerly predicted 2026 Havana fall-back; no production query change is needed for this stale assertion.

Verify the existing synthetic counts/recovery harness, relevant tests, root/app TypeScript, lint and build; compare baseline diagnostics by identity. Recheck all 36 frozen release files against 38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c. Publish only these five files and observe automatic checks. Independent reviewer, owner acceptance, exact organization zones and native assembled-release rehearsal remain open.

The following entries are historical snapshots; approved publication occurred as draft PR #517.

## Reports V2 review preparation — November 5, 2026 Pacific

Approved scope: local review branch only; no publication/PR/hosted execution until separately approved. Frozen source 38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c. Independent reviewer/sign-off pending. Validate exact B6 hash 181e8b55e38f787fe3cf567d3b311ee3f56b92901ff9579e0668ed7beb597729 before unchanged read-only production execution. Build integrated 3.3.0 synthetic evidence using frozen harness. No settings, production writes or source changes.

Exact intended file list:

- `supabase/migrations/20261105120010_reports_v3_foundation.sql`
- `supabase/migrations/20261105120011_reports_v3_sale_facts.sql`
- `supabase/migrations/20261105120012_reports_v3_call_journey_helpers.sql`
- `supabase/migrations/20261105120013_reports_v3_appointment_facts_stub.sql`
- `supabase/migrations/20261105120014_reports_v3_state_helpers.sql`
- `supabase/migrations/20261105120015_reports_v3_readers.sql`
- `supabase/migrations/20261105120016_reports_v3_calls_campaign_lead_index.sql`
- `supabase/migrations/20261105120017_reports_v3_release_enable.sql`
- `supabase/migrations/20261105120020_policy_sale_premium_corrections.sql`
- `supabase/migrations/20261105120021_reports_v3_sale_premium_basis.sql`
- `supabase/migrations/20261105120022_reports_v3_release_enable_pkg_b.sql`
- `supabase/migrations/20261105120030_policy_sale_call_links.sql`
- `supabase/migrations/20261105120031_policy_sale_call_link_capture.sql`
- `supabase/migrations/20261105120032_reports_v3_sale_call_links.sql`
- `supabase/migrations/20261105120033_reports_v3_release_enable_pkg_c.sql`
- `supabase/migrations/20261105120040_appointment_type_categories.sql`
- `supabase/migrations/20261105120041_appointment_occurrence_evidence.sql`
- `supabase/migrations/20261105120042_policy_appointment_attributions.sql`
- `supabase/migrations/20261105120043_reports_v3_appointment_facts.sql`
- `supabase/migrations/20261105120044_reports_v3_release_enable_pkg_d.sql`
- `supabase/ops/appointment_type_category_baseline.sql`
- `supabase/migrations/rollback/20261105120043_reports_v3_appointment_facts.rollback.sql`
- `supabase/migrations/rollback/20261105120042_policy_appointment_attributions.rollback.sql`
- `supabase/migrations/rollback/20261105120041_appointment_occurrence_evidence.rollback.sql`
- `supabase/migrations/rollback/20261105120040_appointment_type_categories.rollback.sql`
- `supabase/migrations/rollback/20261105120032_reports_v3_sale_call_links.rollback.sql`
- `supabase/migrations/rollback/20261105120031_policy_sale_call_link_capture.rollback.sql`
- `supabase/migrations/rollback/20261105120020_policy_sale_premium_corrections.rollback.sql`
- `supabase/ops/reports_v3_disable.sql`
- `supabase/ops/reports_all_disable.sql`
- `supabase/ops/reports_v3_readback.sql`
- `supabase/ops/reports_v3_preflight.sql`
- `supabase/ops/appointment_type_category_baseline_revert.sql`
- `supabase/ops/reports_v3_enable.sql`
- `scripts/reports_release.py`
- `.github/workflows/reports-release.yml`
- `AGENT_RULES.md`
- `implementation_plan.md`
- `WORK_LOG.md`
- `docs/plans/2026-10-31-reports-v2/implementation_plan.md`
- `docs/plans/2026-10-31-reports-v2/release-proposal.md`
- `docs/plans/2026-10-31-reports-v2/evidence/map-provenance.md`
- `docs/plans/2026-10-31-reports-v2/evidence/security-review-2026-11-06.md`
- `docs/plans/2026-10-31-reports-v2/evidence/release-readiness-2026-11-06.md`

Validation: root tsc, app typecheck, lint, build and existing relevant tests, comparing baseline failure identities. Record actual findings in focused release-readiness evidence.

## P0 Dialer frontend released — PR #515 / c971306

Chris approved exact head 1e98c55; PR #515 is merged as c971306 with an identical application tree. Both production deployments are READY, www.fflagent.com serves the verified hotfix bundle, and public/login browser smoke passes. All six final-head workflows passed; all eight installed backend postimages were rechecked before merge. Database versions 20261105051018 and 20261105051037 were already applied and were not replayed. No Edge/RLS change or real call.

This documentation-only release follow-up records completion in WORK_LOG.md, this plan, AGENT_RULES.md release status, focused implementation_plan.md, verification.md, manifest.json and new frontend-release.json. Application/SQL/test/workflow bytes stay unchanged. Real microphone/carrier and full live disposition acceptance remains unverified without an authorized synthetic endpoint. Reports head bfa6ff9 adds no new dialer/SQL overlap; preserve its existing appointment type/sourceCallId mounts and coordinate the new live reader/recovery pin.

The dated sections below are historical planning snapshots; their completed publication/database/frontend gates do not authorize replaying migrations.

## 2026-11-04 Pacific / November 5 UTC — P0 Dialer DATABASE RELEASED AND VERIFIED

Chris explicitly approved the exact two SQL payloads reviewed in PR #515 at a7c8f74; applied and verified as 20261105051018 and 20261105051037. See production-release.json for complete installed-object and advisor evidence. Apply in order after fresh source/ACL/hash checks; verify migration history, all eight function postimages, new columns/trigger/RPC permissions, unchanged RLS/policies/unrelated functions, signed-admission projection, and security advisors. Frontend merge/deployment and real media testing remain separately gated.

Intended evidence files: this plan, WORK_LOG.md, focused implementation_plan.md, verification.md, manifest.json, and new production-release.json. If apply_migration records new timestamp versions, rename the two SQL files with identical bytes and update only their references in scripts/tests/dialer-reliability/{database,counts}.mjs; reconcile current documentation/manifest paths. No application, Edge, RLS or SQL-body edits. Run the affected synthetic checks on the final branch. No direct main push.

## 2026-11-04 Pacific / November 5 UTC — P0 Dialer reliability — PR #515 PUBLISHED, PRODUCTION RELEASE NOT APPROVED

Chris approved the reviewed implementation, synthetic tests and then branch/PR publication, CI and possible previews. Draft PR #515 publishes source 2fc8dce8bbf2293d454c219d810e72fb184c6337 with the exact reviewed tree. Native PostgreSQL 16.15 passed both new migrations, both failure/admission lock orders, DNC/claim races, rollback, reporting readers and recovery pin; all 606 dialer tests passed again in CI. Both automatic previews are READY. Final-head CI and separate production database/frontend release gates remain. Results and exact package: docs/plans/2026-11-04-dialer-reliability/verification.md, publication.json and manifest.json. Isolated branch: hotfix/dialer-reliability-20261104, base 2b6f5cefe4f4d7980ab670067a5634e320cd20fd. Full plan and intended files: docs/plans/2026-11-04-dialer-reliability/implementation_plan.md. No production mutation, main merge or production deployment. Preserve Reports V2 appointment type/sourceCallId mounts and coordinate the changed live reader/recovery pin.

Publication evidence follow-up touches only this plan, WORK_LOG.md and the focused implementation_plan.md, verification.md, test-results.json, manifest.json and new publication.json. Application, migration, rollback, workflow and test bytes remain unchanged.

# 2026-11-03 Pacific — Toll-Free Number Purchasing release approved; backend verified

Chris approved the concrete implementation, exact migration, six complete Edge payloads and frontend release. PR #513 publishes the approved source tree. Production migration `20261104041151_phone_number_purchase_operations` is applied once and read back; the pending file was renamed with identical SQL bytes. SMS v61, workflow v50, consent worker v26, ClearPath v25, search v59 and buy v65 are live with all source bytes and configuration verified. Existing phone ownership/routing/policies remain unchanged; no number purchase, designation, call or SMS occurred.

The native PostgreSQL 17.6 cloud suite passed 131 SQL assertions and 12 concurrent scenarios. The final frontend check is completing after two test-environment corrections: execute the strict loopback runner inside the PostgreSQL service, and detect browser-fixture readiness through HTTP rather than ANSI-colored startup text. No application/Edge/SQL byte change. Final-head CI and frontend merge/deployment remain to finish under the existing approval.

[Full implementation and file boundary](docs/plans/2026-11-03-toll-free-number-purchasing/implementation_plan.md) · [Verification](docs/plans/2026-11-03-toll-free-number-purchasing/verification.md) · [Approved payload hashes](docs/plans/2026-11-03-toll-free-number-purchasing/release-manifest.json) · [Production release evidence](docs/plans/2026-11-03-toll-free-number-purchasing/production-release.json).

---

# 2026-11-03 — Inbounds room V1 (build approved; production gated)

Additional verification file: `.github/workflows/inbounds-room.yml`. Run a frozen-lock, pinned Deno check of all four full Edge handlers in cloud CI to close the local dependency-network limitation before backend approval. No deployed function or dependency bytes change.

Cloud-check corrections: `supabase/functions/twilio-voice-inbound/request.ts` (nullable parser contract and absent child SID normalization) and the focused `release-hashes.json` (new request module digest). The CDN serves two equivalent tslib minifications, so preserve the original `deno.lock` and use `scripts/deno-ci-import-map.json` plus `scripts/verify-deno-ci-dependency.mjs` in the A2P, SMS and Inbounds workflows to resolve only that URL to the existing npm-locked tslib 2.8.1 ESM module. This map is CI-only; deployed bundles are unchanged. Preserve frozen dependency checks, signature validation and route behavior. Run inbound regressions and full cloud compilation before the exact backend release request.

Chris approved the brighter room concept and branch implementation. Detailed plan and intended files: [Inbounds room plan](docs/plans/2026-11-03-inbounds-room/implementation_plan.md). Existing plans below are preserved. No production mutation or release.

Release preparation follow-up (Chris: “proceed”): inspect final CI and live baselines. Correct the existing premature `PhoneNumber[]` assertion in `src/components/settings/NumberReputation.tsx`, exposed by the added generated column changing a baseline diagnostic. Keep raw row inference and validate the final async result as `PhoneNumber[]`; preserve queries, rendering and calculated metrics. Intended files: that component, this plan, `WORK_LOG.md`, and the focused verification record. Run root TypeScript and exact-base application diagnostic comparison. Do not relax either CI comparison. Investigate the independent SMS dependency integrity failure before recommending release. Exact backend release approval is still required.

## 2026-11-03 — APPROVED: Editable SMS/Email Template Preview and Expanding Composer

**Approval:** Chris approved the template-preview/composer behavior, then explicitly asked ChatGPT to make the fixes. Authorized scope: branch-only frontend changes, focused tests, and draft PR. **Not authorized:** direct push to main, merge, production release, database writes, migrations, backend dispatch changes, real messaging or telephony changes.

**Problem:** `MessageTemplatesPickerModal` inserts on first click. `MessageComposePanel` has a single-line SMS input and fixed-height email area. Conversations renders a Templates button wired to an empty callback.

**Approach:** Keep the existing tenant-scoped template list and merge resolver. A template click only populates an editable preview (full SMS body or email subject/body). An explicit **Use Template** action applies only the edited copy, never edits the saved template or sends a message. Back/Cancel retain the prior compose draft. Show missing/unknown field warnings in the preview. Warn when an existing draft will be replaced. Preserve channel/contact identity boundaries. Switch the shared SMS input to a multiline, auto-growing editor with a constrained maximum height and an optional expanded view. SMS Enter sends; Shift+Enter inserts a newline; IME Enter must not send. Email Enter inserts a newline. Wire the Conversations template button to the same picker, using first/last names from the existing authorized contact resolution (no new contact queries).

**Files intended to touch before editing:**
1. `src/components/messaging/MessageTemplatesPickerModal.tsx` (picker flow)
2. `src/components/messaging/MessageTemplatePickerList.tsx` (extract list to keep components short)
3. `src/components/messaging/MessageTemplateEditPreview.tsx` (editable preview)
4. `src/components/messaging/MessageComposePanel.tsx` (multiline auto-grow + expand)
5. `src/lib/supabase-messages.ts` (carry already-fetched real first/last names through scoped contact DTO)
6. `src/pages/Conversations.tsx` and `src/components/conversations/ConversationThread.tsx` (wire selector)
7. `src/components/contacts/FullScreenContactView.tsx`, `src/pages/DialerPage.tsx` (current draft notice)
8. `src/components/messaging/__tests__/messageTemplatesPickerModal.test.tsx`, `src/components/messaging/smsConsent.test.tsx`, and focused conversation tests where necessary
9. `implementation_plan.md` and `WORK_LOG.md` (plan, verification, handoff)

**Acceptance gates:** Selection never changes the composer. Preview edits persist until applied, only to current draft. Cancel/Back preserve previous draft. Preview displays actual contact merges, separate email subject, and missing-field notices. Draft replacement is explicit. Long SMS/email messages are scrollable and accessible with no viewport overflow; Shift+Enter, Enter, IME and failed/in-flight sends are covered. View As remains read-only. Existing tenant/RLS scoping, sms pending-store and manual send paths remain unchanged. Dialer still does not send from the coming-soon stub.

**Additional regression files identified before verification:** `src/pages/__tests__/conversationsViewAs.test.tsx`, `src/pages/__tests__/conversationsSendContract.test.tsx`, `src/components/conversations/__tests__/conversationThreadPendingSms.test.tsx`, and `scripts/tests/sms-responsiveness/measure.mjs` (SMS input selector changes and branding-context fixtures). No production behavior change in these files.

**Verification:** Focused Vitest, `npx tsc --noEmit`, targeted lint, build and browser/small-screen checks when available; separate known baseline failures from new failures. No backend commands needed. Append newest-first `WORK_LOG.md` entry, create draft PR, leave it unmerged pending review/release approval.

---

## 2026-10-30 — APPROVED BRANCH BUILD: Starter SMS & Email Templates V1.1 (ChatGPT continuation)

**Approval:** Chris asked ChatGPT to pick up Claude's existing plan and finish the task. This authorizes surgical branch implementation and tests only. **Not approved:** production data changes, migrations, merge, live release, or outbound sends.

**Authoritative handoff:** conversation-supplied `agentflow_templates_v1_1_handoff.zip` (JSON and exact matching insert-only SQL, both verified locally). Replaces missing V1 inputs; contents will be committed without copy edits.

**Refined decisions:** D1 V1.1 source; D2 one-time home-org ops seed only, execution requires separate approval; D3 warn for empty known merge values in the manual picker, no automatic send; D4 prevent templates with manual-only merge syntax from being selected in the workflow builder (including existing incompatible agency templates); D5 all five categories supported, no schema change; D6 no provenance column, use deterministic seed IDs. Duplicate names are permitted across different channels (type+name unique within the starter dataset). Appointment V1.1 copy does not require unpopulated appointment merge fields. Marketing SMS bodies contain Reply STOP. No service-role frontend exposure or consent-routing change.

**Files intended to touch (before edits):**
1. `docs/plans/2026-10-30-starter-templates/agentflow_starter_templates_v1_1.json` (verbatim V1.1 source)
2. `supabase/ops/starter_templates_v1_1_seed_home_agency.sql` (verbatim V1.1 input; NOT executed)
3. `supabase/ops/starter_templates_v1_1_report.sql` (read-only audit)
4. `src/lib/messageTemplateMerge.ts` (pure missing-merge helper, preserve existing replacements)
5. `src/components/messaging/MessageTemplatesPickerModal.tsx` (single concise warning toast after template selection)
6. `src/components/workflows/panels/ActionConfigPanel.tsx` (workflow selector safely excludes templates with incompatible manual-only merge tokens)
7. `src/lib/__tests__/messageTemplateMerge.test.ts` and `src/lib/__tests__/starterTemplatesV1.test.ts`
8. `src/components/messaging/__tests__/messageTemplatesPickerModal.test.tsx`
9. `src/components/workflows/panels/__tests__/starterTemplateWorkflowGuard.test.ts` (pure guard tests; implementation location may be extracted)
10. `implementation_plan.md`, `WORK_LOG.md`, and `AGENT_RULES.md` (reconciliation + invariant).
11. `.github/workflows/starter-templates-v1-1.yml` — no-secret, PR-only CI with focused Vitest, lint, root typecheck and Vite build; necessary because existing path-scoped verification workflows do not execute the newly added tests.

**Checks:** validate 18 templates against supported merge fields, categories and save schema; verify exact seed/data parity and idempotency; test missing fields and workflow guard; run available root `npx tsc --noEmit`, lint, Vitest and build via CI if cloud environment cannot install the repo locally. Keep production G1 seed/G2 merge-deploy separate and specifically approved. Existing personal rows must remain unchanged.

---

## 2026-10-30 — PLAN (awaiting Chris's approval; nothing built, applied or deployed): Prebuilt SMS & Email Templates V1 (12 SMS + 6 email starter library)

**Branch:** `claude/sharp-johnson-2ojnub` (= `main` `d896413`). **Status:** plan only. No source file, schema,
production row, Edge Function or Vercel setting has been changed. No production SQL (including read-only) has been run.

### 0. Blocker — the reviewed inputs are not in this session

`agentflow_starter_templates_v1.json` and the reviewed insert-only seed SQL were not delivered to the cloud
container (searched the whole filesystem and repo). Nothing below can be built without them. Please commit both to
this branch (proposed paths in §4, items 1–2) or paste them into the chat. I will not write or re-word template copy.

### 1. Conflict check

- Latest Work Log entries (Calling Settings modal, Dashboard Polish V2, homepage V2) touch no template, messaging or
  workflow files. Only other remote branch is `main`.
- Template files were last changed in PR #452 (Dashboard Callbacks). No open conflict.

### 2. What exists today (read from the code)

- **Table** `public.message_templates`: `name`, `type` (`email`|`sms`), `subject`, `content`, `category`
  (CHECK: `Prospecting`, `Follow-Up`, `Appointment`, `Re-Engagement`, `Closing`), `scope` (`agency`|`personal`,
  personal requires `created_by`), `created_by`, `sms_purpose` (`informational`|`marketing`|NULL), `attachments`,
  `organization_id` NOT NULL. No unique index on name.
- **RLS:** SELECT = own-org agency rows + own personal rows (Super Admin all). INSERT/UPDATE/DELETE agency = Admin
  (or Super Admin); personal = creator only. No change proposed.
- **Settings → Email & SMS Templates** (`EmailSMSTemplates.tsx` + `TemplateModal`): lists every row the user can
  read; Admin edits agency rows, owners edit personal rows; Duplicate/Delete; SMS save requires a purpose
  (`templateFormSchema` + purpose check in `useTemplateModalForm`).
- **Manual send:** Dialer and contact record both open `MessageTemplatesPickerModal` → `applyMessageTemplateMerge`
  fills the compose box → the agent can edit → Send goes through the existing `manualSmsSender` → `twilio-sms`
  (manual purpose, DNC/STOP/provider suppression server-side) or `email-send-contact-message` (Gmail).
  The template's `sms_purpose` is passed to `onApply` but both callers ignore it, as required by the October 8
  manual-SMS rule.
- **Merge fields:** 18 `{{contact_*}}`, `{{policy_*}}`, `{{agent_*}}`, `{{agency_name}}`, `{{appointment_*}}`
  tokens. A token with no value becomes an empty string ("Hi ," when first name is missing). Unknown tokens are
  left as literal text. The three `{{appointment_*}}` tokens are **never filled** in manual send (neither caller
  passes appointment data), so they always render blank.
- **Workflows:** `ActionConfigPanel` lists every agency template for SMS/email actions. The workflow executor uses a
  different merge syntax (`{{first_name}}`, raw contact columns), so `{{contact_first_name}}` renders blank there.
  This is pre-existing for every template.

### 3. Proposed design (surgical; no schema change unless D5 applies)

1. **Starter templates are ordinary agency rows** in the home agency (`a0000000-0000-0000-0000-000000000001`):
   `scope='agency'`, `created_by=NULL`, reviewed `category` and `sms_purpose`. Because they are normal rows, the
   existing UI already lets everyone in the agency pick them and Admins edit, duplicate or delete them. Agents/TLs
   who want their own wording use the existing Duplicate → Personal.
2. **Seed = the reviewed insert-only SQL, committed as an ops file, run once after approval.** One transaction,
   advisory lock, `INSERT … SELECT … WHERE NOT EXISTS` (same org, `scope='agency'`, same type, same
   case-insensitive trimmed name). No UPDATE, no DELETE, never reads or writes a personal row, re-running inserts
   nothing. If the reviewed SQL differs from this shape I will flag it, not change it silently.
3. **Missing data (small frontend change, picker only):** after a template is applied, if any merge field it uses
   resolved to empty, show one concise warning toast naming those fields (e.g. "Check before sending: First Name,
   Appointment Date"). The text stays editable and nothing is sent automatically. Done inside
   `MessageTemplatesPickerModal`, so `DialerPage.tsx` and `FullScreenContactView.tsx` are not edited.
4. **Validation is test-backed, not new UI copy.** A test loads the committed JSON and checks every template against
   the real form schema and merge-field list (§5). Manual-SMS UI stays as is (no purpose dropdown, no consent text).

**Unchanged:** RLS, `message_templates` columns/constraints (unless D5), `twilio-sms`, `email-send-contact-message`,
workflow executor and builder, Twilio/telephony, DNC, A2P, existing personal templates. No automated sequences.

### 4. Files to touch

1. `docs/plans/2026-10-30-starter-templates/agentflow_starter_templates_v1.json` — reviewed library, committed
   verbatim (from Chris).
2. `supabase/ops/starter_templates_v1_seed_home_agency.sql` — reviewed insert-only seed, committed verbatim
   (from Chris). NOT run until G1.
3. `supabase/ops/starter_templates_v1_report.sql` — new, read-only: home-agency counts by scope/type, md5
   fingerprint of every existing row, and which of the 18 names already exist. Used before and after the seed.
4. `src/lib/messageTemplateMerge.ts` — export the supported token list and a pure `emptyMergeFields(text, input)`
   helper. Existing `applyMessageTemplateMerge` output unchanged.
5. `src/components/messaging/MessageTemplatesPickerModal.tsx` — warning toast from item 4 (~8 lines; stays < 200).
6. `src/lib/__tests__/messageTemplateMerge.test.ts` — new: full data, missing data, appointment tokens blank,
   unknown tokens left literal, snake/camel contact keys.
7. `src/lib/__tests__/starterTemplatesV1.test.ts` — new: JSON checks (§5) and JSON ↔ seed SQL parity.
8. `src/components/messaging/__tests__/messageTemplatesPickerModal.test.tsx` — new: 18 starter rows + 2 personal
   rows; SMS tab shows 12 (+ own personal), email tab 6; query keeps the agency/own-personal filter; picking fills
   body/subject; warning appears only when a field is empty.
9. `src/components/settings/__tests__/emailSmsTemplatesStarter.test.tsx` — new: all 18 open in the edit modal
   with saved values, Admin can save, Agent/TL sees agency rows read-only, personal rows keep their owner rules.
10. `implementation_plan.md`, `WORK_LOG.md`; `AGENT_RULES.md` only for a short invariant (starter templates are
    ordinary agency rows; seed is insert-only; workflow merge syntax differs).

Conditional (only if D5 applies): one migration extending `message_templates_category_check`, plus
`messageTemplateTypes.ts`, `templateCategories.ts`, `templateModalSchema.ts` and the generated `types.ts` entry.

**Not touched:** `DialerPage.tsx`, `TwilioContext.tsx`, `FullScreenContactView.tsx`, all Edge Functions, workflow
files, RLS policies, Vercel config.

### 5. Validation the tests will enforce (against the committed JSON)

- Exactly 12 `sms` + 6 `email`; unique names; each passes `templateFormSchema` (name ≤ 80, content 1–10,000,
  email subject 1–120, SMS subject null), so each opens and saves in the existing modal without errors.
- `category` is one of the five allowed values (else D5).
- Every SMS has `sms_purpose` `informational` or `marketing` (the modal requires one on save).
- Every `{{token}}` is a supported manual merge field. Any `{{appointment_*}}` use is reported (always blank in
  manual send; see D3).
- Marketing-purpose SMS contain opt-out language ("Reply STOP"). Segment count reported per SMS (GSM-7/UCS-2).
- Seed SQL contains each JSON template exactly (name, type, subject, content, category, purpose), inserts only
  `scope='agency'`, `created_by NULL`, and contains no UPDATE/DELETE/TRUNCATE.
- If the reviewed copy fails a check, I stop and report it; I do not edit reviewed copy.

### 6. Production gates (each needs its own explicit approval)

- **G0 — read-only audit** of the home agency's `message_templates` with `starter_templates_v1_report.sql`:
  confirm the two existing personal templates (id, owner, md5) and any name collisions with the 18.
- **G1 — seed:** run the committed seed file once, by exact sha256, in one transaction. Post-check with the report:
  exactly 18 new agency rows (minus any approved collisions), `created_by NULL`, existing-row fingerprints identical
  (including both personal templates). Rollback (separately approved): delete only the ids returned by the seed,
  and only if `updated_at` is unchanged.
- **G2 — frontend:** PR from this branch; merge/release only with Chris's approval. The seed works with the current
  production UI, so G1 and G2 are independent; recommended order G2 then G1, so the missing-data warning is live
  when the templates appear.

### 7. Decisions for Chris

- **D1 (blocker):** provide the JSON and the reviewed SQL (commit to the §4 paths or paste).
- **D2 seed mechanism — recommend:** committed ops file run once (matches `standard_lead_fields_apply.sql` /
  commission-grid home-agency ops). Alternative: a data migration, which would also run on every fresh/branch
  database where the home org may not exist.
- **D3 missing data — recommend:** concise warning toast, no send blocking. Alternatives: block Send while any
  `{{…}}` remains, or no change. Appointment tokens will always be blank in manual send until appointment data is
  passed in (separate change).
- **D4 workflows — recommend:** leave the workflow builder unchanged and document that starter templates use manual
  merge syntax. Alternative: hide them from workflow pickers (touches workflow UI).
- **D5 categories:** only if the JSON uses categories outside the five allowed (needs a migration).
- **D6 provenance — recommend:** no new column; starter rows are identified by exact name in the report.

### 8. Verification after approval

`npx tsc --noEmit`, ESLint on touched files, `vite build`, focused Vitest (new tests + `src/components/messaging`,
`src/components/settings`, `src/components/contacts`), full suite compared to base. After G1: report diff, plus
Chris (or an authenticated browser session, if one is available) opening all 18 in Settings and the Dialer/contact
pickers.

## 2026-10-30 — APPROVED and IMPLEMENTED (branch `claude/zen-cerf-tjf1gq`; PR open; NOT merged, NOT released): Dialer Calling Settings modal fits the viewport

**Implementation record (2026-10-30).** Built as designed below. Two QA-driven notes:
- **Added (in scope, same file):** the scroll body brings a focused control into view
  (`scrollIntoView({ block: "nearest" })`, only for elements inside the body). Radix's focus trap
  wraps Tab with `focus({ preventScroll: true })`, so without this, wrapping from Close back to Max
  Call Attempts left the focused input off-screen once the body was scrolled.
- **Follow-up, approved and applied:** at 683×384 (1366×768 at 200% zoom), the teammate picker
  popover (`CampaignUserPicker.tsx`, ~280px) opened upward with its search box above the viewport.
  Its list is now capped to Radix's available height minus the search row
  (`max-h-[min(15rem,calc(var(--radix-popover-content-available-height)-3.5rem))]`), and the popover
  fits at every tested size.
- **Known, pre-existing, not changed:** mouse-wheel scrolling over the teammate list is blocked by
  the Dialog's scroll lock in the original production modal too. Arrow keys and filtering work.
  Fixing it needs a separate decision.
- `CampaignSettingsAccessSection.tsx` was not needed: long teammate chips wrap within the dialog.

**Problem.** Dialer → Campaign Selection → Settings opens `CampaignSettingsModal` ("Calling Settings").
`DialogContent` has only `max-w-md`: no height limit, no internal scroll. The shared dialog is
`fixed top-1/2 -translate-y-1/2`, so once the content is taller than the viewport (short laptops,
phones, 200% zoom, "Specific teammates" chips) the header, Save/Cancel and the Close X land off-screen
and cannot be reached.

**Conflict check.** Branch `claude/zen-cerf-tjf1gq` = `main` `245f4b3`. The latest Work Log entries
(Dashboard Polish V2, homepage V2) do not touch Dialer files. The three modal files were last changed
in PR #450. No open conflict.

### Design (frontend layout only — local fix, shared `ui/dialog.tsx` untouched)

1. **Frame** (`DialogContent` classes on this modal only): `flex flex-col gap-0 overflow-hidden p-0`,
   `w-[calc(100vw-1.5rem)] max-w-md` (fits 320px with 12px gutters), `max-h-[calc(100dvh-2rem)]`
   (16px top/bottom margin; `dvh` follows mobile browser chrome — same unit already used by
   `DashboardModalShell`). Theme tokens (`bg-background`, `border`, `text-muted-foreground`) unchanged.
2. **Fixed header** (`shrink-0 border-b`): "Calling Settings" + description. Left padding plus `pr-12`
   so the title never runs under the shared Close X (which stays absolutely positioned on the
   non-scrolling frame, so it is always visible). Campaign name wraps (`break-words`) instead of
   widening the dialog; full name kept in a `title` tooltip.
3. **Scrollable body** (`min-h-0 flex-1 overflow-y-auto overscroll-contain`): every settings section
   and the loading spinner (spinner gets `role="status"` + label).
4. **Pinned error strip** (new placement, same text/condition): the save/validation `errorMessage`
   moves from the bottom of the body to a non-scrolling strip directly above the footer with
   `role="alert"`. Otherwise a Zod/permission error could be scrolled out of sight when Save is pressed.
5. **Fixed footer** (`shrink-0 border-t`): Cancel + Save side by side at every width, with a gap
   (today they stack touching on phones). Same handlers, same `disabled={saving || loading}`,
   same "Saving…" label.
6. **No horizontal overflow at 320px:** Calling Window time inputs may wrap/shrink (`flex-wrap`,
   `min-w-0`); Retry Interval and Ring Timeout rows `flex-wrap`; toggle switches `shrink-0` with a gap
   so long labels wrap instead of squeezing the switch.
7. **Component size rule (< 200 lines):** the modal is already 199 lines. The Max Call Attempts and
   Calling Window blocks move verbatim (same inputs, handlers, copy and blank-stays-blank behaviour)
   into `campaignSettingsControls.tsx`, which exists for exactly this purpose.

**Unchanged:** all props and the `DialerPage` call sites, state values, Zod schema and
`handleSaveCallingSettings`, `canEditSettings` / `licensedStateApplicable` gating, Settings Access
policy options (`isAdminOrSuper`), same-org teammate list, `update_campaign_settings` RPC,
`organization_id` scoping, RLS, `.maybeSingle()` reads. Radix Select and the teammate Popover already
portal to `document.body` at `z-[300]`, so the new scroll container cannot clip them.

### Files to touch

| File | Change |
|------|--------|
| `src/components/dialer/CampaignSettingsModal.tsx` | Frame/header/scroll body/error strip/footer layout; use the two moved field components |
| `src/components/dialer/campaignSettingsControls.tsx` | Add `MaxAttemptsField` + `CallingWindowField` (moved verbatim); wrap/shrink classes on Retry, Ring Timeout and `ToggleRow` |
| `src/components/dialer/__tests__/campaignSettingsModal.test.tsx` | **New** focused tests (below) |
| `implementation_plan.md` | This plan |
| `WORK_LOG.md` | Newest-first entry |

Conditional, only if browser QA shows overflow there: `CampaignSettingsAccessSection.tsx`
(cap long teammate chips at `max-w-full` + truncate). I will report it if needed.

**Not touched:** `src/components/ui/dialog.tsx`, `DialerPage.tsx`, `campaignSettingsSchema.ts`,
`campaign-settings-permissions`, Twilio/dialing/queue code, campaigns schema, migrations, Edge
Functions, Vercel. **No migration, no backend command, no deploy.**

### Verification

- `npx tsc --noEmit` (root) and app project typecheck compared with base `245f4b3` (no new errors);
  ESLint on touched files; focused Vitest (`src/components/dialer/__tests__`); `vite build`.
- New unit tests: frame/body/footer classes; header, Close, Save, Cancel rendered outside the scroll
  region; all eight sections present; loading → spinner + Save disabled; saving → "Saving…" disabled;
  error rendered as `role="alert"` outside the scroll body; Cancel → `onOpenChange(false)`; Save →
  `onSave`; Escape closes; licensed-state toggle disabled when `canEditSettings` false / Personal;
  "Specific teammates" shows the picker; long campaign name rendered.
- Real-browser QA (Playwright + bundled Chromium) on a temporary harness in the git-ignored `scratch/`
  directory rendering the real modal with the app's Tailwind/theme CSS and stub props (no Supabase,
  no network, no mock data in app code): 320×568, 390×844, 1366×768, 1440×900, and 200% zoom
  (1366×768 and 1440×900 at device scale 2 → 683×384 / 720×450 CSS px), light and dark. At each:
  dialog inside viewport, header/X/Save/Cancel visible without scrolling, body scrolls to every
  section, `scrollWidth ≤ clientWidth`, Settings Access Select and teammate picker open above the
  dialog and are clickable, Tab/Shift-Tab/Escape, loading/saving/error states, long campaign name.
  Screenshots in the session scratchpad (not committed).

**Release:** commit and push to `claude/zen-cerf-tjf1gq` only. No PR, merge or production release
without Chris's separate approval.

## 2026-10-29 — Dashboard Polish V2 G3 backend COMPLETE; G4 candidate in draft PR #504; G5 frontend NOT released

Full current plan: `docs/plans/2026-10-29-dashboard-polish-v2/implementation_plan.md`.

- **G3 production:** `20261029200000_dashboard_attention_clearances` is applied and recorded (352 migrations; 24 statements; digest `43769e1677e2a218021e7f8bc146f92e86b1154ae00aa1d3c63e8d1515f07693`). The table, RLS and RPCs exist.
- **G4 reconciliation:** Draft PR #504 moves the exact approved SQL blob out of `pending/` into `supabase/migrations/` unchanged, updates the protected runner path, and verifies live-generated TypeScript signatures already match. CI and Vercel preview verification are pending.
- **Approved feature scope:** Clear/Undo for Missed Calls and Callbacks; Dismiss for Client Milestones; premium badges, buttons and modal layout; improved Team-mode context. No KPI, telemetry, Twilio, Dialer or CRM source-record changes.
- **G5 release gate:** Do not merge PR #504, deploy the new Dashboard, or activate `VITE_DASHBOARD_ATTENTION_CLEARANCES` in production without Chris's separate approval.
- **Branch:** `claude/upbeat-cannon-uy6fpg` (current production `main` base `c7238244`).

## 2026-10-27 — CORRECTION PLAN C (APPROVED and IMPLEMENTED on the PR branch; NOT merged; nothing applied or deployed): PR #498 preview validation and column overflow

**Status.**
- Reviewed head `c3c4767`. The branch equals `origin/claude/sheets-mapping-reliability-tvb445` and contains
  `main` `f980c16` (unchanged since the PR opened), so there are no conflicts.
- CI on `c3c4767`: all 15 GitHub Actions checks passed. Supabase Preview reports `cancelled`; that is the Supabase
  integration, not a workflow in this repository.
- Only this plan has been written. No code edits, no backend commands.
- This plan needs **no schema change and no migration**. M1/M2 are untouched. The Edge changes ship in the
  already-planned R5 deploy.

### C0. Confirmed gaps (code at `c3c4767`)

**A. Preview validation**
- `AddSheetDialogV2.tsx:159-161`: Save and Enable are disabled only by `busy` and the ignored-columns
  acknowledgement.
  - While `PreviewStepV2` is loading, or after it failed, both buttons stay clickable. The preview state lives inside
    `PreviewStepV2` and the dialog cannot see it.
  - Nothing ties a successful preview to the draft that is then saved.
- `PreviewStepV2.tsx:49,90`: header drift (`unaccounted_headers`) is shown as text, but Save still works.
  `activate` refuses unaccounted headers (409). A Save on an active source does not.
- `actions.ts save` (lines 230-252) never reads the sheet. A v2 mapping can be stored against headers that changed
  after the preview. The next sync then either goes to Needs review (a mapped header is gone) or imports with
  unacknowledged columns.
- `review` apply has the same bypass. The v2 editor hands the edited mapping to `SheetReviewDialog` when the Lead ID
  column changes, and `review_apply` writes it with no unaccounted-header check.

**B. Column overflow**
- `google.ts readHeaderOverflow`: reads only row 1 past column 200 and counts non-blank names.
  - A column past GR with a blank header but data is invisible.
  - Data in rows 2+ past GR is never seen.
  - The grid width itself is never reported.
- `IgnoredColumnsPanel` and the `MappingStepV2` summary say "Every column is imported" whenever `ignored` is empty.
  That is also shown when blank-header data columns, repeated headers or columns past GR exist, none of which are
  imported. This describes an incomplete mapping as complete.

### C1. Design

**Definitions (one server-side source of truth, used by the UI and by every v2 write check)**

- **Supported range:** columns A–GR (the first 200) × the existing 10,000 data rows. More than 10,000 rows is
  already blocked (`too_large`).
- **Not-importable content** in the current sheet (new pure `notImportable()` in `mapping.ts`):
  - `headerless`: columns inside A–GR with a blank header and data (letters);
  - `repeated`: headers inside A–GR that appear more than once and are not mapped (names);
  - `beyond`:
    - `width`: the actual grid width;
    - `checked_through`: the last column scanned;
    - columns past GR that hold a header or any data: count, up to 50 names, and up to 50 letters of headerless
      columns with data;
    - `unchecked`: true when the grid is wider than the scan bound.
- **Signature:** SHA-256 hex of a canonical JSON of the not-importable content. The full lists are hashed, not the
  50-item display lists. Width is excluded, so adding empty grid columns does not force a new acknowledgement.

**B1 — Width and content past column 200 (`google.ts`)**

`readHeaderOverflow` is replaced by `readBeyondLimit`. When the grid width is ≤ 200 there is no extra request.
Otherwise it makes one `values.get`:
- range: `'Tab'!GS1:<last><maxDataRows + 2>`;
- `majorDimension=COLUMNS`;
- `<last>` = min(width, 400). New `LIMITS.beyondLimitScanColumns = 200`, so the scan is at most 200 × 10,002 cells,
  the same bound as the main import read.
- Google trims empty trailing cells. A sheet with nothing past GR therefore returns an empty body.
- Grids wider than 400 columns are reported as `unchecked`: "columns past OJ weren't checked; nothing there is
  imported". That needs the acknowledgement.

It is called only by the `headers`, `preview` and v2 write actions. Sync, push and `readTab` are unchanged.

**B2 — Acknowledge, block, and never claim completeness**

- **Acknowledgement required** whenever any of these exist:
  - ignored named columns (as today);
  - not-importable content (`headerless`, `repeated`, content past GR, or `unchecked`).

  One checkbox covers the whole "Not imported" list. It resets whenever the ignored set or the signature changes.
- **Blocked (Save/Enable disabled; nothing written):**
  - the sheet or content check could not be read (Retry);
  - more than 10,000 rows (existing);
  - a mapped header is missing or duplicated (existing codes);
  - new columns that are neither mapped nor ignored (drift; see A2).
- **Copy:**
  - "Every column is imported" appears only when nothing is ignored and nothing is not-importable.
  - `HeaderIssues` states the real width: "This tab is 260 columns wide. Only A–GR (the first 200) can be imported."
    Then one of: content past GR (names and letters), "empty past GR", or "not checked past OJ".

**A1 — A preview that matches the exact draft (client)**

- New pure `previewKey(draft, pick)`: a stable JSON of exactly what the preview request carries:
  - spreadsheet and tab;
  - `mapping {v, columns, ignored}`;
  - identity mode and Lead ID header;
  - default lead source.

  The display name, "also import existing rows" and the acknowledgement are not part of it.
- New hook `usePreviewV2`: `idle | loading | error | ready(key, result)`.
  - Every request carries a sequence number.
  - A response is applied only if it is the latest request and its key equals the key of the current draft. Stale or
    out-of-order responses are dropped.
- New pure `saveBlockers(draft, preview)` returns the reasons Save/Enable are off:
  - loading;
  - failed;
  - the preview was for another draft;
  - columns changed;
  - acknowledgement missing (ignored columns or not-importable content).
- Save and Enable are disabled while there is any blocker. The reason is shown next to the button ("Checking the
  sheet…", "Preview failed — Retry", …).
- `saveActive` and `enable` re-check the blockers before calling the server (double-click and race guard).

**A2 — Header drift (client)**

- If the preview reports unaccounted headers, Save is blocked: "The sheet's columns changed since you mapped it:
  new columns X, Y."
- "Review columns" re-reads the headers and returns to the mapping step.
  - New columns appear as New and default to Don't import.
  - The acknowledgement resets.
  - The reconcile step now also runs after a re-read of a new (not yet saved) sheet; today it runs only when editing.
- A preview error for a missing or duplicated mapped header offers the same "Review columns" action.
- A save refused by the server (409 `unacknowledged_columns`, 422 `header:*`, 422 `custom_field_unavailable`):
  - invalidates the preview;
  - shows the message;
  - offers "Review columns".

  The draft is kept.

**A3 — Fresh server-side validation for every v2 mapping write (`actions.ts`)**

- `readPlanned` is split. `readResolved` does the read, `too_large`, header resolution and custom-field resolution.
  `readPlanned` = `readResolved` + `planRows`. Behaviour is identical for its current callers.
- **`save` with a v2 mapping:** an authorized Google read through `access` + `readResolved` + `readBeyondLimit`.
  - mapped header missing or duplicated → 422 `header:<problem>`;
  - custom field gone → 422 `custom_field_unavailable`;
  - any unaccounted header → 409 `unacknowledged_columns`;
  - not-importable content present and `not_importable_ack` ≠ the fresh signature → 409 `unacknowledged_columns`.

  Nothing is written on a refusal. **`save` with a v1 mapping is unchanged: no Google read** (pinned by a test).
- **`activate` (v2):** the existing unaccounted check, plus the same signature check (`not_importable_ack` in the
  body; the read it already does is reused).
- **`review` apply (non-dry-run), when the submitted v2 mapping differs from the stored one** (an owner edit): the
  same unaccounted and signature checks.
  - `ReviewOverride` carries the ack from the editor.
  - A structural review that keeps the stored mapping behaves exactly as today. Syncs never block on new or
    overflow columns.
- **Request validation:** `not_importable_ack` is either absent or `/^[0-9a-f]{64}$/` (otherwise 422
  `invalid_request`).

**Unchanged:**
- receipts, the identity ledger, `rowSignature`, the v1 import output (the golden test still pins it), push and
  sync;
- OAuth scopes, `organization_id` scoping, RLS and telemetry;
- legacy editor files;
- `verify_jwt`.

v2 `save` now makes 2–3 additional Google read requests per save. This is within the per-user quota and
equivalent to what `activate` already does.

### C2. Intended files (complete list; nothing outside it without asking)

**Edge (Deno)**
- `supabase/functions/_shared/googleSheets/config.ts`: `LIMITS.beyondLimitScanColumns`.
- `supabase/functions/_shared/googleSheets/google.ts`: `readBeyondLimit` replaces `readHeaderOverflow`.
- `supabase/functions/_shared/googleSheets/mapping.ts`: `notImportable()` and `notImportableSignature()`.
- `supabase/functions/google-sheets-api/actions.ts`: `readResolved`; `headers` and `preview` return
  `beyond_limit` / `not_importable` (+ `signature`); v2 checks in `save` / `activate` / `review` apply.
- `supabase/functions/_shared/googleSheets/mapping.test.ts`: `notImportable` and a stable signature.
- `supabase/functions/google-sheets-api/actions.test.ts`:
  - widths 200 / 201 / 260 / 450 with blank and populated headers;
  - drift, missing and duplicate mapped headers on `save`;
  - signature required, wrong or right;
  - v1 `save` makes no Google request;
  - `activate`;
  - `review` with a changed versus an unchanged mapping.

**Frontend**
- NEW `src/lib/google-sheets/previewGate.ts`: `previewKey`, `needsAcknowledgement`, `saveBlockers`.
- NEW `src/components/settings/google-sheets/usePreviewV2.ts`: sequenced preview requests that drop stale
  responses.
- `src/lib/google-sheets/schema.ts`:
  - `BeyondLimit` and `NotImportable` types;
  - `HeadersResult.beyond_limit` replaces `over_limit` (v2-only and unreleased);
  - `PreviewResult` additions;
  - `sourceDraftV2Schema` gains the not-importable acknowledgement (Zod).
- `src/lib/google-sheets/headerState.ts`: passes `beyondLimit` through.
- `src/lib/google-sheets/api.ts`: `unacknowledged_columns` copy covers both cases.
- `src/components/settings/google-sheets/AddSheetDialogV2.tsx`:
  - the gate;
  - the "Review columns" path;
  - reconcile after a re-read;
  - sends `not_importable_ack`.
- NEW `src/components/settings/google-sheets/MappingDialogFooter.tsx`: only if needed to keep
  `AddSheetDialogV2.tsx` under 200 lines.
- `src/components/settings/google-sheets/PreviewStepV2.tsx`:
  - presentational, driven by `usePreviewV2`;
  - loading / failed + Retry / drift states;
  - the not-importable section.
- `src/components/settings/google-sheets/IgnoredColumnsPanel.tsx`: lists ignored columns plus not-importable
  content under one acknowledgement; never says "Every column is imported" when anything is outside.
- `src/components/settings/google-sheets/HeaderIssues.tsx`: actual width; content past GR / empty / not checked.
- `src/components/settings/google-sheets/MappingStepV2.tsx`: an honest summary line.
- `src/components/settings/google-sheets/SheetReviewDialog.tsx`: `ReviewOverride.notImportableAck` is sent as
  `not_importable_ack`. v1 payloads are unchanged.

**Tests and harnesses**
- `src/lib/google-sheets/__tests__/mappingV2.test.ts`: `previewKey` stability, the `saveBlockers` matrix, and the
  schema acknowledgement.
- `src/components/settings/google-sheets/__tests__/googleSheetsV2Ui.test.tsx`:
  - Save/Enable disabled while the preview loads and after it fails;
  - Retry;
  - a stale response arriving after a newer one is ignored;
  - drift → "Review columns" → re-read → acknowledgement;
  - server 409 / 422 on save → preview invalidated;
  - an active-source edit, including the Lead ID change → review override carrying the ack;
  - width 200 shows no warning; 201 with a blank header and data needs the acknowledgement; 450 shows "not checked".
- `scripts/google_sheets_e2e.ts`, new scenario 9: real actions through PostgREST, with Google ranges faked
  faithfully (incl. `COLUMNS` reads past GR).
  - An active v2 source edit against a sheet that changed after the preview is refused: mapping,
    `config_version`, receipts and leads are unchanged. The corrected save succeeds, and the next sync imports only
    new rows (no duplicates).
  - A 260-column tab with headerless data in GS and a header in GT:
    - the preview reports it;
    - a save without, or with a wrong, acknowledgement is refused;
    - a save with it is accepted;
    - activate is gated the same way;
    - the sync imports A–GR values only, with no duplicates and no receipt changes on the refused attempts.
- `scripts/tests/google-sheets-ui/verify.mjs` (v2 run): Enable stays disabled while a delayed preview loads, and the
  past-GR warning is readable at 390 px.

**Docs**
- `AGENT_RULES.md`: mapping v2 invariant bullets (preview gate, fresh v2 write validation, not-importable signature,
  scan bound).
- `WORK_LOG.md`.
- This file: the implementation record.
- `docs/plans/2026-10-27-sheets-mapping-reliability/release.md`: R5/R6 checks for the save refusal and the wide-sheet
  warning.
- `docs/plans/2026-10-27-sheets-mapping-reliability/verification.md`.

**Not changed:**
- the migrations, SQL suites and ops files;
- `readTab`;
- the push/sync engine;
- the legacy editor;
- `.github/workflows/google-sheets.yml` (its paths already cover every file above).

### C3. Verification
- `npx tsc --noEmit`.
- Focused Vitest (CI list), then full Vitest compared with `main`.
- ESLint on the CI list.
- `npm run build`.
- `git diff --check`.
- Deno tests (the CI set) and `deno check` of the six entry points.
- The full SQL / PostgREST / e2e runner, including the new scenario 9, plus push e2e (which must stay unchanged).
- The browser harness: legacy, flag-on legacy fallback, and v2 at 1440 / 390 px.
- After push: CI on the new head. I will report its exact SHA and the final status of every check.

### C5. Implementation record (after approval)

**The four approval safeguards:**
1. **Bounded inspection.**
   - `readBeyondLimit` reads at most 200 more columns × the import row bound, in one column-major request.
   - The request has a 15 s timeout (its timer is always cleared) and a 32 MiB byte cap, checked against the
     declared `content-length` and again while streaming.
   - The response must have the expected shape.
   - Any incomplete read fails the validators (`preview` and every v2 write) with 503 `inspection_incomplete`, never a pass.
   - The display-only `headers` action, which the legacy screen also reads, shows an incomplete read as "unchecked past
     GR" instead of failing. The legacy mapping screen is therefore never broken by the new scan. Quota → the existing `rate_limited` (429).
   - Tested: timeout, streamed size, declared size, shape, quota.
2. **Consistent snapshots.**
   - `activate` and `review` check the same read they baseline or classify from.
   - A refused write changes nothing. Scenario 9 checks mapping, `config_version`, receipts (`imported_before`) and
     leads around refusals, and shows no re-import or rewrite after a corrected edit.
   - The identity review path is unchanged.
3. **No cell values.**
   - Past GR only the header labels and a has-data flag survive the scan.
   - The token hashes labels and letters only.
   - Tests assert that no cell value appears in the responses or in stored leads.
   - The new code has no logging.
4. **v1 and sync preserved.**
   - v1 `save` makes no Google request (test-pinned) and v1 previews make no scan.
   - The golden v1 output is unchanged.
   - Push e2e is still 48/48; syncs never block on new or past-limit columns.

**Deviations from C2:**
- `MappingDialogFooter.tsx` was needed: it keeps `AddSheetDialogV2.tsx` at 190 lines.
- `notImportableLines` lives in `previewGate.ts`, so the component file exports only a component.
- One extra fix, found by the new browser check: `PreviewStepV2` gets `min-w-0`. A wide preview table widened the
  dialog grid and clipped text at 390 px. The check fails without the fix.
- No other files were touched. No migration, SQL suite, ops file, push/sync engine or legacy editor change.

**Commits:** `6f58c64` (Edge), `cbc369c` (frontend), `df9837f` (e2e, browser and layout fix), then docs.

### C4. Approval requested
Approve correction plan C and the C2 file list for **local implementation, tests, docs and push to the PR branch
only**. Unchanged and still requiring separate approval:
- merging (R2);
- applying migrations;
- deploying Edge Functions;
- any production data or field-ownership change.

---

## 2026-10-27 — IMPLEMENTED (draft PR; NOT merged; M1/M2 NOT applied; Edge NOT deployed; flag unset): Google Sheets mapping reliability — implementation record for Amendment A

**Status.** Amendment A and the A7 file list were approved for local implementation. Everything below is on
`claude/sheets-mapping-reliability-tvb445` (contains `main` `f980c16`). Release steps R2–R8 are unchanged and each
needs Chris's separate approval: `docs/plans/2026-10-27-sheets-mapping-reliability/release.md`. Results:
`docs/plans/2026-10-27-sheets-mapping-reliability/verification.md`.

**Additional requirement (failed automatic provisioning) — how it is met.**
- Detectable: the organization trigger never blocks agency creation; any error is recorded in
  `private.standard_lead_field_provisioning` as `failed` with its SQLSTATE and attempt count. The read-only
  `supabase/ops/standard_lead_fields_report.sql` lists every agency that is not complete (pre-M2 agencies included);
  the Admin's Standard lead fields panel shows the failed setup.
- Recoverable: `public.provision_standard_lead_fields(false)` (Admin/Super Admin of their own agency; JWT role and
  profile must agree) or the approved `standard_lead_fields_apply.sql`. Both are INSERT-only and idempotent under
  the logical-name guard's advisory lock (two concurrent retries: one waits, never a duplicate — runner 5d).

**Deviations from A7 (all test or wiring scope; no behaviour outside the plan).**
- Added: `supabase/tests/google_sheets_harness.sql` now creates production's `custom_fields` columns and `profiles`
  `first_name`/`last_name`, so the suites run against production shapes. New shared fixture
  `_shared/googleSheets/fixtures/state-parity.json` (Deno ↔ SQL `normalize_us_state` parity, 367 cases).
- Consolidated: `fieldCatalog`/`headerState`/`mappingGate` tests are one `mappingV2.test.ts`; legacy
  `googleSheetsUi.test.tsx` and `googleSheets.test.ts` are untouched (v2 cases in `googleSheetsV2Ui.test.tsx`); the
  `standard` classifier verdict is tested in `standardLeadFields.test.ts` instead of `importFieldMatching.test.ts`.
- Not changed although listed: `push/processor.test.ts` (push e2e scenario 6b runs a v2 source through the push
  path), `src/hooks/useGoogleSheets.ts`, `src/lib/custom-field-errors.ts` (messages live in
  `standard-lead-fields.ts`), `contactManagementFieldLayout.test.tsx`, and the `organizations` trigger tests (they
  pin specific trigger names or a historical offline fixture, not the live set).
- The unavailable custom field is named by the editor from the saved mapping, not by a new
  `custom_field_unavailable:<uuid>` server code; the engine's review reason and legacy copy stay unchanged.
- `src/lib/standard-lead-fields.ts` loads the Supabase client lazily, so pure importers and tests need no env.
- `verify.mjs` gained an opt-in `GS_MAPPING_V2` run (CI runs it on its own port); the legacy run is unchanged.

---

## 2026-10-27 — AMENDMENT A (awaiting Chris's approval of this amendment and file list; nothing built, applied or deployed): Google Sheets mapping reliability

**Status.**
- Chris approved plan `367ad36` for **local implementation only**, with D1–D7 as recommended and six amendments.
  This entry records the amendments and the complete intended file list.
- Implementation files will be modified only after Chris explicitly approves this amendment.
- Even after that approval:
  - no merge to `main`;
  - no Edge deploy;
  - no migration applied;
  - no production field-ownership change and no production data change.
  Each needs its own explicit approval.
- Superseded sections of the base plan (below): **§3.4** (by A2), **§6–§7** (by A4) and **D1** (by A1). Every other
  section stands.
- No new production access was used for this amendment; only local repository reads.

### A1 — D1: Address, City and ZIP Code become agency-wide standard custom fields

**Standard catalog** (one definition, mirrored in SQL and TypeScript, pinned by a parity test):

| Key | Name | Type | Applies to |
|---|---|---|---|
| `address` | Address | Text | Leads |
| `city` | City | Text | Leads |
| `zip_code` | ZIP Code | Text | Leads |

- Text keeps leading zeros (ZIP+4, `02134`) exactly. Never Number.
- Matching is by the existing logical normalization, so Chris's existing `Zip Code` **is** the standard ZIP field. It
  is never renamed.

**Future agencies (migration M2).**
- An `AFTER INSERT ON public.organizations` trigger calls `private.provision_standard_lead_fields(org)`.
  - Same non-fatal pattern as the existing lead-source, pipeline-stage and appointment-type seeds: a failure raises a
    WARNING and **never blocks organization creation**.
- `provision_standard_lead_fields` only **inserts** agency-wide rows (`created_by NULL`). For each name it:
  - takes the logical-name guard's own advisory lock;
  - skips the name if **any** active row in the organization already has it;
  - **never updates or deletes** a row.
- It returns a per-name report: `created` / `exists_agency` / `exists_personal`.

**Existing agencies: an explicitly approved process.** Nothing runs during this build.
- **In-app, within existing authority.** Behind the gate (A4). No RLS change.
  - "Add standard address fields": Admin / Super Admin of their own organization only (the same people RLS already
    lets create agency-wide fields).
    - Calls `public.provision_standard_lead_fields(p_dry_run)`.
    - Dry run first, showing exactly what would be created, then confirm.
  - "Make agency-wide" on a personal field (Settings → Contact Management):
    - Calls `public.custom_field_make_agency_wide(p_field, p_snapshot, p_dry_run)`.
    - Authority is **exactly** today's RLS UPDATE authority: an Admin for their **own** personal field; a Super Admin
      for any personal field in their **own** organization.
    - The dry run shows the field, its owner, its type, other users' same-name personal rows and how many leads carry
      the key.
    - The apply requires the dry-run snapshot (the row is unchanged) and a typed confirmation (Zod). It changes only
      `created_by → NULL` on that one row.
    - It writes an audit row to `private.custom_field_scope_changes` (organization, field, name, previous owner,
      actor, snapshot, time).
    - It refuses when an active agency-wide row with that name already exists (merging is out of scope).
    - Lead `custom_fields` are never touched; values stay keyed by name.
- **AgentFlow-operated, for everything in-app authority can't reach** (e.g. an Agent's personal `City` in an agency
  whose Admin can't convert it):
  - `supabase/ops/standard_lead_fields_report.sql`: read-only, per organization × name: agency / personal (owner,
    duplicates, lead-key count) / missing.
  - `supabase/ops/standard_lead_fields_apply.sql`: takes an **explicit list** of approved `(org, field id, snapshot)`
    conversions and of organizations to provision. It calls the same private functions, single transaction, audited.
    It is never run without Chris's per-run approval.
- **Chris's organization** (`Address` = Admin's own, `City` / `Zip Code` = an Agent's): after release, Chris (Super
  Admin, own organization) can convert all three in-app, or approve them through the ops file.
  **Not executed in this build.**

**No re-fragmentation.** Behind the gate.
- The shared `classifyRequestedFieldName` gains a `standard` verdict for the three names. In all three creation paths
  (Sheets inline create, Settings → Contact Management, CSV import):
  - **Admin / Super Admin:** offered "Add as agency-wide standard field" (the provisioning RPC).
  - **Everyone else:** "ZIP Code is a standard field shared by your agency. Ask an Admin to add it." No personal copy
    is created.
- With the gate off, the classifier result is ignored and today's behaviour is exact.

**Not requested.** No `#APPROVE_RLS_CHANGE`: no policy changes, and both new public functions enforce the existing
authority. Letting agency Admins convert **other users'** fields in-app would need that token. That is left as a future
option, not in this build.

### A2 — D2: lossless Number and Date normalization; preview equals stored value

**Number (custom fields typed Number, v2 only).**
- Only formatting with no value is removed:
  - one leading `$`, also after a leading `-`;
  - thousands commas, only when every group after the first is exactly 3 digits.
- Every digit, the sign, the decimal point and **every decimal digit** are kept: no rounding, no trailing-zero trimming,
  no exponent. The result is stored as a string.
  - `$1,234.50` → `1234.50`; `-$5` → `-5`; `1234567` → unchanged.
- **Kept exactly as typed** (flagged "kept as text" in the preview):
  - a leading zero on the integer part (`007`, `02134`, `00.5`; `0.5` is already canonical);
  - `+5`, `5%`, `(1,234)`, `$-5`, `1e5`, `1,23`, `1 234`;
  - other currency symbols and anything with letters.

**Date (custom fields typed Date, v2 only).**
- The spreadsheet's `properties.locale` is read in the **same** metadata request `readTab` already makes (extra field
  only, no new Google call).
- Normalized to `YYYY-MM-DD` only when the interpretation is certain:
  - ISO `YYYY-M-D` or `YYYY/M/D` (zero-padded);
  - `M/D/YYYY` (also `-` and `.` separators), only when the locale is month-first (`en_US`, `es_US`).
  - In both cases the date must be a real calendar date with a 4-digit year and no time part.
- **Kept exactly** (flagged): day-first or unknown locales, 2-digit years, Excel serial numbers, month names, values
  with a time, and impossible dates.

**Never transformed.**
- Text, Phone, Email and Dropdown custom fields: ZIP Codes and identifiers stay byte-exact (trimmed of surrounding
  spaces only, as today).
- The Lead ID column.
- The standard fields' existing rules (DOB `parseDOB`, age, state), which are unchanged.

**Preview equals stored.**
- Optional values in the preview come from the **same** `buildLead` call the ingest uses.
- Standard fields are shown as stored:
  - state through a Deno port of `public.normalize_us_state`, parity-tested **against the SQL function** in the SQL
    suite (all 51 codes and names, case and space variants, unknown values);
  - lead source falls back to the source default;
  - age is the stored integer;
  - DOB in ISO.
- The ingest payload is unchanged (SQL still normalizes), so v1 stays byte-identical.
- End-to-end tests read the stored `leads` row back and assert it equals the preview for every mapped field.

### A3 — D3–D7 approved as recommended

v2 is written only on an owner's save, with v1 frozen. Blank and duplicate headers are not mappable, with guidance.
Unmapped required custom fields are a non-blocking warning. Historical reconciliation is design only (§3.9). Admins see
other users' personal fields grouped and labelled.

### A4 — Corrected release sequence with a verified feature gate (replaces §6–§7)

**The gate: both conditions are required.**
- **G1, operator intent:** build-time `VITE_GOOGLE_SHEETS_MAPPING_V2 === "true"`. It is absent by default; nothing
  sets it in Vercel until R6.
- **G2, runtime compatibility:** the `context` action returns `mapping_versions: [1, 2]` only when the new Edge code
  is deployed **and** M1 reports `catalog_version: 2`. The old Edge or SQL return no such key, so the frontend reads
  `[1]`.
- **v2 interface = G1 ∧ G2.** Otherwise the **legacy interface runs unchanged**: `AddSheetDialog.tsx`,
  `SheetMappingStep.tsx` and `SheetPreviewStep.tsx` are not edited. The v2 interface lives in new files.
- Legacy mode never rewrites a v2 mapping: Edit on a v2 source shows "This sheet uses the updated mapping editor,
  which is temporarily unavailable". `SheetReviewDialog` preserves the stored `v` and `ignored` instead of
  hard-coding `v: 1`. For v1 sources its payload is identical.
- Contact Management's standard-field and conversion actions require G1 plus the RPC answering. A missing function is
  hidden quietly; it is never an error.
- **Server defence:** the new Edge accepts v2 **writes** (preview / save / activate / review) only when
  `catalog_version ≥ 2`. Stored v2 mappings are always processable.
- **The gate is verified by tests:**
  - G1 off → legacy DOM and a byte-identical v1 payload, and no new action is called;
  - G1 on with G2 absent → legacy;
  - G1 ∧ G2 → v2;
  - Edge refuses a v2 write when `catalog_version < 2`.

**Release (each step needs Chris's explicit approval; nothing runs in this build).**
- **R1:** PR review; CI green.
- **R2:** merge to `main` with G1 unset (Vercel env checked read-only first). Production stays on the legacy
  interface. Smoke test the legacy flow.
- **R3:** apply M1 (moved from `pending/`, re-stamped after the hosted head). Verify md5, ACL, inventory 75,
  `catalog_version`.
- **R4:** apply M2. Verify:
  - functions, trigger and ACL;
  - **no rows changed** (`custom_fields` count and checksum per organization identical before and after);
  - a disposable new-org probe is **not** run in production. The trigger is proven locally.
- **R5:** deploy `google-sheets-api`, `google-sheets-push` and `google-sheets-sync-worker` from `main`
  (`--no-verify-jwt`; live source re-read first). Verify:
  - every v1 source: Sync now, mapping JSON unchanged, no new receipts for old rows;
  - `context` advertises `[1, 2]`.
- **R6:** set `VITE_GOOGLE_SHEETS_MAPPING_V2=true` and redeploy. Signed-in verification.
- **R7:** existing agencies:
  - run the report;
  - Chris approves the specific conversions and provisioning;
  - these are run in-app by an authorized user, or by the ops file.
- **R8:** owners edit their sources into v2 explicitly (preview + acknowledgement).

**Rollback.**
- **G1 off and redeploy:** back to the legacy interface. Stored v2 keeps processing on the new Edge.
- **Edge:** roll back only after the approved `google_sheets_mapping_v2_to_v1.sql` (old Edge rejects v2 →
  `mapping_invalid`; no data loss or duplicates either way).
- **M2:** the rollback drops the trigger and functions. It **keeps** the audit table, and converted or provisioned
  fields stay as they are. Reversing an ownership change is a separate, approved data step that uses the audit rows.
- **M1:** restore the body. The new Edge falls back to raw values and stops advertising v2.

### A5 — Regression test matrix: multi-user, multi-agency, existing and new sources

**Fixtures.**
- **Organizations:** A and B, plus organization C, created during the test to prove the trigger.
- **Users:** Super Admin (home org A), Admin A, Team Leader A, Agent A1 (Sheets owner), Agent A2, an inactive user, a
  suspended organization, and Admin B and Agent B1.
- **Fields:**
  - agency-wide; own personal; another user's personal (hidden);
  - same-name personal duplicates across users;
  - system template; inactive; non-Leads; built-in shadow; reserved name;
  - standard fields: provisioned / missing / personal-blocking.

**SQL** (local Postgres 17.6; suites applied with foundation + push + M1 + M2):
- the catalog visibility matrix per role, including Super Admin limited to its own org;
- **cross-org isolation:** B's fields never appear in A's catalog; B's Admin can't convert or provision in A;
- the conversion authority matrix (own vs other, Admin / Team Leader / Agent / Super Admin), the snapshot mismatch,
  an existing agency name, inactive and system rows;
- the audit row is written, and the leads checksum is unchanged;
- provisioning: idempotent, never updates or deletes, skips an existing name, concurrent calls produce exactly one row
  (two sessions);
- organization creation succeeds when provisioning fails (fault injection);
- after `wipe_org_operational_data`, re-provisioning works;
- ACLs and PostgREST role access (anon refused; private helpers unexposed);
- inventory 75 (unchanged Sheets set);
- the `normalize_us_state` parity fixture;
- rollback proofs for M1 and M2.

**Deno** (pinned `deno@2.5.6`):
- a **v1 golden corpus**, generated from `f980c16` code **before any edit** and committed: payloads, fingerprints,
  signatures and outcomes stay byte-identical. It includes production-shaped (anonymized) 5-, 19- and 21-column
  mappings.
- v2 typed matrix (A2);
- header analysis; locale handling; the over-200 header read;
- `custom_field_unavailable:<id>`;
- the server-side gate.

**End to end** (real actions and engine through PostgREST, Google faked):
- **Existing v1 sources (`row_position` and `source_id`):** Sync now and push runs are unchanged; no rewrite.
- **New v2 sources (both modes):** activation with include-existing on and off; the stored row equals the preview for
  every standard, agency, personal and standard-address field.
- **A mixed v1 + v2 connection.**
- **An active-source edit adding Address / City / ZIP:**
  - old rows are not re-imported;
  - receipts are idempotent (a re-run gives `already`);
  - no duplicate lead;
  - the owner stays the assignee;
  - `lead_created` fires once per new lead.
- **`source_id` repeats becoming `duplicate_id`:** they stay pending.
- **Identity and structural review on v2.**
- **A generation change** (reconnect) mid-run.
- **Two owners in A plus one in B**, running concurrently.

**Vitest:**
- the gate matrix;
- catalog groups per role;
- standard verdicts in all three creation paths;
- the conversion and provisioning dialogs (Zod, dry run, confirm, errors);
- loading / error / Retry; header states;
- acknowledgement gating; preview values;
- legacy-component regression (existing tests unchanged and passing);
- CSV import and Contact Management regressions with the gate off.

**Browser harness** (`scripts/tests/google-sheets-ui/verify.mjs`): the picker search inside the dialog, create field,
preview columns, acknowledgement and legacy mode.

**Repo-wide:** `npx tsc --noEmit`, ESLint, `npm run build`, full Vitest, `git diff --check`.

### A6 — Preservation guarantees (each pinned by a test above)

- **No data migration:**
  - M1 replaces one function body.
  - M2 adds functions, an audit table and a trigger that fires only for new organizations.
  - Neither touches `leads`, receipts, source rows, sources, connections or existing `custom_fields` rows.
- **Stored mappings are never rewritten automatically.** v1 processing is byte-identical (golden corpus).
- OAuth scopes and flows, the Picker, push, watches, maintenance, receipts, identity, duplicate rules, assignment,
  workflows, `finish`, SQL ingest, RLS policies, telephony, DNC and A2P are unchanged.
- **Edge `verify_jwt=false` preserved;** only the three bundling functions are redeployed.

### A7 — Intended files (complete list; nothing outside it without asking)

**Edge (Deno):**
- `supabase/functions/_shared/googleSheets/mapping.ts`: the v2 contract and preview field values.
- NEW `supabase/functions/_shared/googleSheets/values.ts`: lossless Number / Date and the state port.
- `…/engine.ts`: passes types, version and locale to `buildLead`.
- `…/google.ts`: `properties.locale` and `readHeaderOverflow`.
- `…/db.ts`: catalog types.
- `…/config.ts`: the header-overflow limit.
- `supabase/functions/google-sheets-api/actions.ts`: `headers`, `preview`, `context` (`mapping_versions`), `save`,
  `activate`, `review` (the v2 write gate) and the named unavailable field.
- **Tests:**
  - `…/mapping.test.ts`, `engine.test.ts`, `regressions.test.ts`, `push/processor.test.ts`;
  - NEW `…/values.test.ts`;
  - NEW `…/v1Golden.test.ts` + `…/fixtures/v1-golden.json`;
  - `google-sheets-api/actions.test.ts`.

**SQL and ops:**
- **Migrations:**
  - NEW `supabase/migrations/pending/<ts>_google_sheets_context_field_types.sql` (M1) + `rollback/…`;
  - NEW `supabase/migrations/pending/<ts>_standard_lead_fields.sql` (M2) + `rollback/…`.
- **Tests:**
  - NEW `supabase/tests/google_sheets_mapping_v2.sql`;
  - NEW `supabase/tests/standard_lead_fields.sql`;
  - `scripts/run_google_sheets_tests.sh`: applies M1 / M2 everywhere, the new suites, rollback proofs and the
    two-session provisioning race;
  - `scripts/google_sheets_postgrest_check.mjs`;
  - `scripts/google_sheets_e2e.ts`;
  - `scripts/google_sheets_push_e2e.ts`.
- **Ops:**
  - NEW `supabase/ops/standard_lead_fields_report.sql`;
  - NEW `supabase/ops/standard_lead_fields_apply.sql`;
  - NEW `supabase/ops/google_sheets_mapping_v2_to_v1.sql`.
- **Edited only if they pin the `organizations` trigger set:** `supabase/tests/platform_admin_notifications.sql`,
  `supabase/tests/p0_profile_authorization.sql`, `scripts/tests/uv-profile/pilot-organizations.mjs` and
  `scripts/tests/uv-profile/fixtures/pilot-organization-functions.json`.
- `.github/workflows/google-sheets.yml`: new suites and Vitest paths.

**Frontend: Sheets.**
- `src/lib/google-sheets/schema.ts`, `autoMap.ts`, `api.ts`.
- NEW `src/lib/google-sheets/fieldCatalog.ts`, `headerState.ts`, `mappingGate.ts`.
- `src/hooks/useGoogleSheets.ts`.
- `src/components/settings/google-sheets/`:
  - `GoogleSheetsSettings.tsx`: gate routing;
  - `SheetReviewDialog.tsx`: preserves the version;
  - `useSheetPick.ts`: extra header fields; the legacy fields are unchanged.
- NEW `AddSheetDialogV2.tsx`, `MappingStepV2.tsx`, `MappingColumnRow.tsx`, `MappingFieldPicker.tsx`,
  `CreateCustomFieldForm.tsx`, `IgnoredColumnsPanel.tsx`, `HeaderIssues.tsx`, `PreviewStepV2.tsx` and
  `useSheetHeaders.ts`.
- **Unchanged:** `AddSheetDialog.tsx`, `SheetMappingStep.tsx`, `SheetPreviewStep.tsx`.

**Frontend: standard fields and conversion.**
- NEW `src/lib/standard-lead-fields.ts`: the catalog mirror and RPC client. It is a separate module, so existing
  `vi.mock("@/lib/supabase-settings")` stubs stay valid.
- `src/lib/import-field-matching.ts`: the `standard` verdict.
- `src/lib/custom-field-errors.ts`: messages.
- `src/components/settings/ContactManagement.tsx`: gated hooks only.
- NEW `src/components/settings/custom-fields/MakeAgencyWideDialog.tsx` and `StandardFieldsPanel.tsx`.
- `src/components/contacts/ImportLeadsModal.tsx`: a gated `standard` branch only.

**Frontend tests.**
- `src/lib/google-sheets/__tests__/googleSheets.test.ts`.
- NEW `src/lib/google-sheets/__tests__/fieldCatalog.test.ts`, `headerState.test.ts` and `mappingGate.test.ts`.
- `src/components/settings/google-sheets/__tests__/googleSheetsUi.test.tsx`: legacy assertions are kept and new cases
  added.
- NEW `src/components/settings/google-sheets/__tests__/googleSheetsV2Ui.test.tsx`.
- NEW `src/lib/__tests__/standardLeadFields.test.ts`.
- NEW `src/components/settings/__tests__/makeAgencyWide.test.tsx`.
- `src/lib/__tests__/importFieldMatching.test.ts`.
- `src/components/contacts/__tests__/importLeadsCustomFields.test.tsx`.
- `src/components/settings/__tests__/contactManagementFieldLayout.test.tsx`: only if hooks change its render.
- `scripts/tests/google-sheets-ui/verify.mjs`.

**Docs:**
- AGENT_RULES.md: the Sheets mapping v2 / typed values / gate invariant, and a standard lead fields invariant in §5.
- WORK_LOG.md.
- `implementation_plan.md`: the implementation record.
- NEW `docs/plans/2026-10-27-sheets-mapping-reliability/release.md`: R1–R8, exact checks and rollback.
- NEW `docs/plans/2026-10-27-sheets-mapping-reliability/verification.md`.

**Local tooling only** (not committed): `deno@2.5.6` via npm in the scratchpad; Postgres 17.6 via Docker (CI's
image); `npm ci`.

### A8 — Approval requested

1. Approve Amendment A and the file list (A7) to start **local** implementation, verification and a PR.
2. Not covered by that approval, each separately later:
   - merge (R2); M1 (R3); M2 (R4); Edge deploys (R5); the G1 flip (R6);
   - any conversion or provisioning in production (R7);
   - the v2 → v1 ops file.

---

## 2026-10-27 — PLAN (D1–D7 approved with amendments; implementation awaits approval of Amendment A above; nothing built, applied or deployed): Google Sheets complete mapping reliability

**Status.**
- Plan only. This file is the only file changed. Branch `claude/sheets-mapping-reliability-tvb445` (= `main` `f980c16`).
- Production was read through the connector, read-only, metadata only: custom-field definitions, Sheets source mappings
  (headers and targets), custom-field key names and value shapes (never values), function catalog hashes, cron jobs,
  migration history and live Edge Function source. No write, deploy, secret read or Google call.

**Read first.** AGENT_RULES §3, §5 (custom-field ownership), §7, §8, §10 and both Google Sheets invariants; VISION;
WORK_LOG newest entries (2026-10-27 neutral containers and color refresh; Gate G rollout). No in-flight work touches
the mapping pipeline. Push mode is now `on`.

### 1. Production evidence (read-only, 2026-10-27)

**Footprint.** 1 organization (Chris's), 2 connected owners, 3 sources, all mapping `v: 1`. Push mode `on`. The only
Sheets cron job is `google-sheets-push-maintenance-every-minute`; `google-sheets-sync-worker` is not scheduled.

**Custom fields in Chris's org.** All 45 active Lead fields are **personal**; there is **no agency-wide field**.
- `Address` is the Admin/Super Admin owner's (`ecf2bb91`) personal field.
- `City` and `Zip Code` are the Agent owner's (`7c692e64`) personal fields.
- Two more users (an Agent and a Team Leader) created personal fields; they can see none of the three.

**Sources.**

| Source | Owner | Address / City / ZIP |
|---|---|---|
| `a2011534` | Agent | City → `City`, Zip → `Zip Code`; **no Address** |
| `182dd851` | Agent (other spreadsheet) | **none**, although `City` / `Zip Code` existed before it was created |
| `2a9ce6b6` | Admin | **none**; 5 standard fields only; its 9 leads carry no custom keys |

**Typed values already stored** (whole org; approximate, because a name defined as both Text and Number counts twice):
- Number-typed keys: 888 values. 17 are JSON numbers, 106 numeric strings and 765 non-numeric strings.
- Date-typed keys: 281 values, 0 in `YYYY-MM-DD`.
- The one Sheets lead with a custom key stores a 4-character numeric string under the Number-typed `Date/Time`.

**Live code parity.**
- `private.google_sheets_context` md5 `2aa8978c…` and `public.google_sheets_context` md5 `be8dc236…` equal the
  repository. Inventory 44 private + 31 public = 75.
- `google-sheets-api` v11 and `google-sheets-push` v5 are byte-identical to `f980c16` (every bundled file compared).
- `google-sheets-sync-worker` v10 carries the #442-era `engine.ts` / `db.ts` (pre-push types and counters only; the
  same mapping, identity and Google logic). It is unscheduled.
- All six Sheets functions are `verify_jwt=false`. Hosted migration head: `20261025120100`
  (the repository still keeps that file under `pending/`; not in scope).

### 2. Confirmed defects

1. **Address / City / ZIP cannot be mapped by most users.** `leads` has no address columns (types and baseline schema
   confirm it); these values live only in `leads.custom_fields` through custom fields.
   - RLS (`custom_fields_select`) hides another user's personal field, and the organization-wide logical-name guard
     (`private.custom_fields_logical_name_guard`, 23505) refuses to create the same name again.
   - So the Agent can neither see nor create `Address`. Every other user is blocked for all three.
   - The Sheets mapper has no inline creation and no explanation.
2. **Auto-detection misroutes address headers** (reproduced with the real matcher):
   - "Mailing Address", "Mailing City" and "Mailing State" → **Email** (the CSV fuzzy prefix rule on "mail").
   - "Zip" and "Postal Code" stay unmapped even when `Zip Code` exists.
3. **Incomplete field list while the catalog loads or fails.**
   - `GoogleSheetsSettings.tsx:86` passes `gs.context.data ?? null`.
   - `SheetMappingStep.tsx:20` then renders standard fields only.
   - `AddSheetDialog.tsx:53` auto-maps against `[]`.
   - There is no error and no Retry. The catalog can be 60 s stale.
4. **Editing ignores the live sheet on failure.**
   - Initial headers are the saved mapped headers only (`AddSheetDialog.tsx:33-34`).
   - A failed live read is swallowed (`.catch(() => undefined)`, `:46-48`).
   - So unmapped columns such as Address are invisible, and removed headers look present.
5. **Silent header omissions.**
   - Blank headers are filtered out (`SheetMappingStep.tsx:27`).
   - Duplicate headers collapse through `Set`, and their React keys collide.
   - Columns past 200 are cut off with no signal (`google.ts:69`, `LIMITS.maxColumns`).
6. **Options.**
   - One flat, unsearchable Select per column.
   - Custom fields that shadow a built-in are hidden without a reason (`autoMap.ts:12`).
   - Choosing a field that is already used silently unmaps the other column (`SheetMappingStep.tsx:23-25`).
7. **Ignored columns.** They are never summarised or acknowledged, and never recorded, so a later edit cannot tell a
   new column from an intentionally ignored one.
8. **Preview.**
   - It shows name, phone and outcome only; mapped optional values are never shown.
   - Active-source edits save with no preview at all (`AddSheetDialog.tsx:81-91`).
9. **Number / Date.**
   - Values are stored as raw display strings (`mapping.ts:183-187`).
   - The server catalog has no `type`, so neither preview nor ingest can apply type rules.
10. **The review dialog hard-codes `{ v: 1 }`** (`SheetReviewDialog.tsx:46`).

### 3. Design

**3.1 Versioned mapping contract: v2, with v1 frozen.**
- `_shared/googleSheets/mapping.ts` stays the single definition. v2 = `{ v: 2, columns: [{ header, target }],
  ignored: string[] }`.
- Targets are unchanged: the 11 standard keys or `custom:<uuid>`. No native address target.
- `validateMapping` accepts v1 exactly as today. For v2 it also requires `ignored` to be trimmed, non-empty,
  unique by normalized name, disjoint from mapped headers, with ≤ 200 headers in total.
- v1 behaviour is byte-for-byte unchanged (pinned by tests).
- v2 adds only: typed custom values (3.4) and the acknowledged `ignored` list (3.8).
- Identity is the same in both: the core fingerprint and `rowSignature` over raw cells. Ledgers, receipts and
  baselines are untouched.
- The frontend writes only v2 after release. Existing v1 sources keep running unchanged until their owner edits and
  saves (with preview and acknowledgement). There is **no automatic rewrite** of stored mappings.
- A Vitest parity suite imports the Deno module (as `googleSheets.test.ts` already does). It pins:
  - frontend field keys == `STANDARD_TARGETS`;
  - the Zod draft schema agrees with `validateMapping` on a case matrix.

**3.2 Server field catalog: migration M1, the only schema-side change.**
- `CREATE OR REPLACE FUNCTION private.google_sheets_context`, same signature and the **same visibility predicate**:
  org + active + applies to Leads + (agency-wide | own personal | all for Admin / Super Admin).
- Each field gains `type`, `required`, `dropdown_options`, `scope` (`agency` | `personal`) and `own`.
- The public wrapper, ACL and inventory (75) are unchanged. `CREATE OR REPLACE` keeps privileges; the migration
  restates the private REVOKE for explicitness.
- Backward compatible: Edge v11 ignores the new keys, and the new Edge code treats a missing `type` as Text
  (= v1 values).
- The rollback file restores the exact current body (md5 `2aa8978c…`).

**3.3 Headers: current, complete and explicit.**
- The `headers` action keeps `header` (compatibility) and adds:
  - `columns: [{ index, letter, header, blank, duplicate, has_data }]`;
  - `column_count`;
  - `over_limit: { count, headers }`. Only when the grid has more than 200 columns, one extra row-1 `values.get`
    reads columns 201+. Sync runs are unchanged.
- Blank header with data: listed as "Unnamed column F has data — add a header in Google Sheets to import it". It is
  not mappable.
- Duplicate headers: each occurrence is listed and not mappable. If a mapped header is duplicated, Save and Enable
  are blocked with the reason (the server would otherwise go to Needs review).
- Over 200 columns: an explicit banner with the count and the first names.
- Edit:
  - Headers are always re-read from Google when the dialog opens.
  - On failure: error + Retry, the mapping read-only, Preview and Save disabled.
  - A saved header missing from the sheet shows as "Missing from sheet — remap or remove" and blocks Save.
  - A column that is neither mapped nor ignored gets a "New" badge and needs acknowledgement.

**3.4 Number and Date custom values (v2 only).** Applied in `buildLead` on the server, the same call for preview and
ingest.
- **Number:** an optional sign, `$`, thousands commas and a decimal are accepted: `-$1,234.50` → `"-1234.50"`.
  The result is stored as a **string**, for CSV/import parity; the contact view's number editor accepts it.
- **Date:** only unambiguous full dates become `YYYY-MM-DD`: ISO, `YYYY/M/D`, `M/D/YYYY`, `M-D-YYYY`,
  `M.D.YYYY` (4-digit year, a real calendar date). DOB keeps its existing `parseDOB` rules.
- **Anything else** stays raw and is flagged "kept as text": `10%`, `(1,234)`, 2-digit years, Excel serials, and
  values with a time part.
- Text, Email, Phone and Dropdown are unchanged (trimmed raw). A value outside a Dropdown's options is flagged in
  the preview.
- A typed value **never** invalidates a lead and is **never** dropped. The core contract is unchanged.
- SQL ingest is unchanged: it stores the object verbatim minus reserved keys. So assignment, duplicate rules,
  receipts and workflows are untouched.

**3.5 Field catalog and picker.**
- `src/lib/google-sheets/fieldCatalog.ts` (pure) builds these groups:
  - **Required:** Phone, First, Last, Full Name.
  - **Contact:** Email, State, Best Time to Call.
  - **Details:** Age, DOB, Lead Source, Notes.
  - **Address:** Address, City, ZIP Code. Each resolves to the visible logical custom field (normalized name +
    aliases). Otherwise it offers "Create…", or explains why it is blocked.
  - **Agency fields**, **My fields**, and **Other users' personal fields** (Admin / Super Admin only, labelled).
  - **Unavailable:** built-in shadows and reserved names, disabled with the reason.
  - Every custom option shows a type badge.
- The picker uses the existing shadcn `Popover` + `Command`: type to filter, grouped, keyboard-accessible.
  A field already used elsewhere shows "Used by <header>", and moving it asks first (no silent unmapping).
- Auto-detection is Sheets-only (`autoMap.ts`; the CSV mapper is untouched) and runs only once the catalog is ready:
  1. Lead ID (unchanged).
  2. Address aliases → Address / City / ZIP, mapped only to an existing visible field. "Mailing / Home / Billing"
     qualifiers are stripped first, so "Mailing State" → State. These headers never fall through to the "mail"
     rule.
  3. The CSV matcher.
  4. A unique punctuation-insensitive custom-name match ("Amt. Requested" ↔ "Amt Requested").
- Names for creation are `Address`, `City` and `Zip Code` (they match production).

**3.6 Inline custom-field creation.**
- `CreateCustomFieldForm`:
  - Zod with the shared `customFieldSchema`, Leads only, all six types; the "(Custom)" decoration is refused.
  - `classifyRequestedFieldName` first: a built-in → map to it; an existing visible field → select it;
    otherwise create.
  - `customFieldsSupabaseApi.create` runs as the user under RLS: personal by default. The "Agency-wide" toggle is
    shown only to Admin / Super Admin (Settings' `canManageAgencyFields`), and defaults ON for the Address group.
- On an organization-wide conflict: refetch the catalog once. If the field is still invisible, show an explicit
  blocked notice (the CSV wording: the field exists in the agency but isn't available to this account; an Admin
  can make it available). The column stays unmapped. It is **never** mapped by name alone.
- After creating: refetch the catalog and map the column to the returned id. The server re-resolves on Preview and
  Save.
- It refuses during View As. Settings → Google Sheets is already withheld then.

**3.7 Catalog lifecycle.**
- The catalog is refetched every time the dialog opens.
- While it loads: a skeleton. On failure: a blocking error with Retry. The list is never rendered from a missing or
  partial catalog.
- `custom_field_unavailable` now names the field (`custom_field_unavailable:<uuid>`, shown as "‘Zip Code’ is no
  longer available to you"), with Retry for the catalog and headers.

**3.8 Preview and acknowledgement.**
- `preview` returns, per sample row, `fields: { [target]: { value, kept_as_text?, not_an_option? } }` for every
  mapped optional target. It also returns `ignored`, `unaccounted_headers` and `header_issues`.
- The preview table scrolls horizontally: Row, Name, Phone, Result, then one column per mapped optional field.
  Values appear **exactly as they will be stored**.
- An ignored-columns panel lists every ignored header, with a required checkbox: "These N columns will not be
  imported." The Zod-validated draft blocks Enable and Save until it is checked. The list is stored as v2
  `ignored`.
- Active sources go Map → Preview → Save. The UI states that the change applies to rows imported after saving:
  no re-import, receipts unchanged.
- `activate` on a v2 draft re-checks `unaccounted_headers` on its own fresh read and refuses
  `unacknowledged_columns` (a column added between Preview and Enable). Sync runs never block on a new column.

**3.9 Historical-field reconciliation: DESIGN ONLY.** Not built; it needs its own migration and approval.
- **Trigger:** owner-initiated per source, "Fill in newly mapped fields for leads already imported".
- **Dry run:** one fresh read, matched to receipts.
  - `source_id` mode: `receipt_key id:<ID>`.
  - `row_position` mode: a receipt whose `row_number` **and** core fingerprint match the current row; anything
    else is unmatched.
  - A value is proposed only where the lead's field is **absent or blank**. It never overwrites, and core fields
    are never touched.
  - It shows counts and a sample.
- **Apply:** a new service-role wrapper under the existing source + connection locks, version and generation
  checks and a snapshot digest. It writes only absent keys.
- **Audit:** `private.google_sheets_backfill_runs` and `…_backfill_items` (lead, key, SHA-256 of the value, actor,
  version). Idempotent per run × lead × key.
- **Undo:** removes only keys still equal to what the run wrote.
- Never automatic, never a re-import. Before building it, verify which `leads` UPDATE triggers or workflows would
  fire.

**3.10 Unchanged.**
- OAuth scopes and flows, the Picker, push, watches and maintenance.
- Receipts, ledgers, identity planner, duplicate rules, assignment to the connected agent, workflows, `finish`.
- SQL ingest, RLS, the `custom_fields` schema and guard.
- The CSV importer, DNC, telephony and A2P.

### 4. Decisions for Chris

- **D1 — making address fields usable by everyone** (all three are personal today).
  - **A (recommended):** a small "Make agency-wide" action in Settings → Contact Management.
    - Who: an Admin for their own personal fields; a Super Admin for any personal field in their own org.
    - How: existing RLS UPDATE (`created_by → NULL`). **No policy change.** The guard grandfathers a same-name
      update, and the agency unique index has no `Address` / `City` / `Zip Code` row.
    - After release, Chris converts the three fields. The Agent then loses edit rights on `City` / `Zip Code`;
      lead values are unaffected (they are keyed by name).
  - **B:** a separately approved one-time data migration for the three ids.
  - **C:** defer. Users then see the explicit blocked message.
- **D2 — typed values:** normalize as 3.4 (recommended), or keep raw strings and only preview them.
- **D3 — contract:** v2 written only when an owner saves, v1 untouched (recommended), or no versioning.
- **D4 — headers:** blank and duplicate headers are not mappable, with explicit guidance (recommended), or positional
  binding (not recommended: it breaks tolerance of moved columns).
- **D5 — required custom fields left unmapped:** a non-blocking warning (recommended), or block like CSV (this would
  stop sources).
- **D6 — historical reconciliation:** design only now (recommended).
- **D7 — Admin visibility of other users' personal fields:** keep them mappable (the current server rule) but group
  and label them (recommended), or hide them.

### 5. Files (intended, after approval)

**Edge (Deno):**
- `supabase/functions/_shared/googleSheets/mapping.ts`: v2, typed values, header analysis, preview field values.
- `…/engine.ts`: passes types and the version to `buildLead`; the v1 path is unchanged.
- `…/google.ts`: `readHeaderOverflow`, used by `headers` only.
- `…/db.ts`: `OwnerContext` field types.
- `supabase/functions/google-sheets-api/actions.ts`: `headers`, `preview`, `context`, `activate` and named
  `custom_field_unavailable`.
- Tests: `mapping.test.ts`, `engine.test.ts`, `regressions.test.ts` (v1 frozen), `google-sheets-api/actions.test.ts`.

**SQL:**
- NEW `supabase/migrations/<ts>_google_sheets_context_field_types.sql` (`<ts>` sorts after the hosted head
  `20261025120100`; re-checked at release).
- NEW `supabase/migrations/rollback/<ts>_google_sheets_context_field_types.rollback.sql`.
- `supabase/tests/google_sheets_import.sql`: catalog keys, visibility matrix, ACL and count 75.
- `scripts/run_google_sheets_tests.sh`: apply M1 in every database; rollback proof.
- `scripts/google_sheets_e2e.ts`: v2 end to end through PostgREST — stored values equal the preview; a mapping
  change → no duplicate receipts.

**Frontend:**
- `src/lib/google-sheets/schema.ts`, `autoMap.ts`, `api.ts`.
- NEW `src/lib/google-sheets/fieldCatalog.ts` and `headerState.ts`.
- `src/hooks/useGoogleSheets.ts`.
- `src/components/settings/google-sheets/`: `GoogleSheetsSettings.tsx`, `AddSheetDialog.tsx`,
  `SheetMappingStep.tsx` (recomposed, < 200 lines), `SheetPreviewStep.tsx`, `SheetReviewDialog.tsx`
  (send the source's version), `useSheetPick.ts`.
- NEW `MappingColumnRow.tsx`, `MappingFieldPicker.tsx`, `CreateCustomFieldForm.tsx`, `IgnoredColumnsPanel.tsx`,
  `HeaderIssues.tsx`. Tailwind only.
- Tests: `src/lib/google-sheets/__tests__/` (+ `fieldCatalog`, `headerState`), `googleSheetsUi.test.tsx`, and the
  browser harness `scripts/tests/google-sheets-ui/verify.mjs`.

**If D1 = A:** `src/components/settings/ContactManagement.tsx`, `src/lib/supabase-settings.ts`, and their tests.

**Docs:** AGENT_RULES (mapping v2 / typed values / address policy invariant), WORK_LOG,
`docs/plans/2026-10-27-sheets-mapping-reliability/{release,verification}.md`, and this record.

### 6. Migrations and deployments (each needs Chris's exact approval)

- **M1** replaces one function body. No table, column, RLS or data change.
  - Apply through the approved route with exact bytes recorded.
  - Then check: md5, ACL, inventory 75, `service_role` reaches the wrapper, `authenticated` and `anon` are refused.
- **Edge deploys, all with `--no-verify-jwt` (`verify_jwt=false` preserved):**
  - `google-sheets-api` v11 → v12;
  - `google-sheets-push` v5 → v6 (it bundles the engine);
  - `google-sheets-sync-worker` v10 → v11 (unscheduled; deployed for parity).
  - Live source is re-read immediately before deploy; it must still equal `f980c16`, apart from the known worker
    drift.
  - `google-sheets-push-maintenance` and both OAuth functions don't bundle the mapping and are not redeployed.
- **Frontend:** merge to `main` (Vercel).

### 7. Rollout and rollback

**Order:**
1. PR review and merge.
2. M1, then verify.
3. Edge deploys. Verify a v1 source with Sync now: unchanged counts, no new receipts for old rows.
4. Frontend.
5. The D1 step.
6. The owner edits `a2011534`: Preview → acknowledge → Save (v2), then one test row.

**Rollback:**
- **Frontend:** Vercel rollback. Saved v2 mappings keep working on the new Edge.
- **Edge:** redeploy the previous versions. **Hazard:** Edge v11 rejects a v2 mapping, so that source goes to Needs
  review (`mapping_invalid`), with no data loss or duplicates. So, before any Edge rollback, run a reviewed ops file
  `supabase/ops/google_sheets_mapping_v2_to_v1.sql` (drop `ignored`, `v = 1`, bump `config_version`; separately
  approved). Otherwise roll back the frontend only.
- **M1:** the rollback file. The new Edge falls back to raw values when there is no `type`.
- **Data:** nothing is migrated. Fields created through the UI stay; the user can delete them in Settings.

### 8. Verification (local / CI)

- **Deno** (pinned `deno@2.5.6` via npm, as CI does):
  - mapping v1 frozen and v2 cases;
  - the Number / Date matrix;
  - header analysis;
  - preview `fields` == ingest `custom_fields`;
  - `custom_field_unavailable:<id>`;
  - over-200 headers;
  - `deno check` of the six entry points.
- **SQL suite** (`scripts/run_google_sheets_tests.sh`, local Postgres 17.6 / Docker):
  - catalog visibility: agency / own / other personal / Admin / Super Admin / system template / inactive / non-Leads;
  - ACL, inventory 75, rollback proof, PostgREST roles.
- **End to end** (Google faked):
  - every standard field and visible agency and personal custom field round-trips to **stored lead values**;
  - Address / City / ZIP end to end;
  - an active-source mapping change → old rows not re-imported, receipts idempotent, no duplicate;
  - `source_id` mode: newly mapped columns turning repeats into `duplicate_id` stay pending, never double-import.
- **Vitest:**
  - catalog groups, address resolution, unavailable reasons;
  - permissions (Agent / TL personal only; Admin / Super Admin agency toggle; View As refused);
  - conflict → blocked;
  - loading / error / Retry; stale catalog after creation;
  - header failure, blank, duplicate, missing, new and > 200 columns;
  - acknowledgement gating; preview values;
  - the parity suite.
- **Browser harness:** picker search in the dialog; create field; preview columns.
- **Repo-wide:** `npx tsc --noEmit`, ESLint (Sheets set + changed files), `npm run build`, `git diff --check`.

### 9. Production verification (after the approved steps)

- **Read-only:** M1 checks, live function versions, v1 sources unchanged.
- **Signed-in (Chris + Agent):**
  - the Address group appears (after D1);
  - Preview shows the Address / City / ZIP values;
  - Save writes v2;
  - one reserved-fixture test row becomes one lead whose `custom_fields` keys and values are exactly as previewed,
    with exactly one receipt;
  - Sync now adds nothing.
- **Not claimed:** wide (> 200) or duplicate-header sheets in production, unless such a sheet exists.

### 10. Risks

- The v2 rollback hazard (above).
- Normalization surprises (a dropped `$`). Mitigated by the preview and because v2 starts only on an explicit save.
- In `source_id` mode, adding mapped columns can make earlier repeats conflict. This is the existing
  `rowSignature` rule: explicit and never double-imported. It will be tested.
- A Popover inside a Dialog: standard Radix. The Google Picker rule is unaffected. It will be tested in the browser.
- Until D1 is executed, other users still see the blocked message (explicit, not silent).
- Admins mapping another user's personal field (D7).

### 11. Approval requested

1. This plan and decisions D1–D7: authorizes local implementation, tests and a PR only.
2. Later, separately:
   - M1 apply;
   - each Edge deploy;
   - frontend release;
   - the D1 data step;
   - the v2 → v1 ops file, if it is ever needed.

---

## 2026-10-26 — APPROVED and IMPLEMENTED (draft PR #492; NOT merged; no production action): PR #492 final credential-state hardening — durable verification marker

**Status.**
- Chris approved this plan at `4a3f9b2` ("APPROVED — PR #492 CREDENTIAL MARKER"). It is implemented on
  `claude/approval-d-sheets-credentials-b0sper`; see §8.
- At planning time this was a plan only.
- Production was read through the connector for privilege and function metadata only: no decrypted value, no secret
  value.

**Read first.** AGENT_RULES (§1–§11, both Google Sheets invariants, including the push credential-set rules added in
`ab638ad`), VISION, and the newest WORK_LOG entry (the Approval D runner fix).
- `main` is still `0e5b957`.
- PR #492's head `ab638ad` is green and mergeable, with no review threads.
- No conflicting work.

### 1. Finding (confirmed in the code at `ab638ad`)

**What `main()` does today.**
- It classifies the set as `configured` when both Edge push names and the Vault row are present. Nothing else is
  checked.

**The gap after a failed verification.**
- In `configure()`, `vault.create_secret` commits in its own psql transaction, and the SHA-256 check runs after it.
- The window stays open until the stage ends. Any of these leaves all three names present:
  - the check fails;
  - `http_checks` fails;
  - the job is cancelled or times out.
- The next run then reads that set as `configured`:
  - `check` passes;
  - `configure-secrets` and `recover-secrets` are refused;
  - an unverified set would look ready for Gate E.

**The gap after a success.**
- Drift leaves all three names in place, so the set still reads as `configured`. Examples:
  - a dashboard edit of an Edge push secret;
  - a change to the Vault row.

### 2. Production facts (read-only metadata, 2026-10-26)

- `supabase_vault` is 0.3.1.
- The `postgres` role has:
  - SELECT and DELETE on `vault.secrets`, but **not UPDATE**;
  - SELECT on `vault.decrypted_secrets`;
  - EXECUTE on `vault.create_secret` and `vault.update_secret` (SECURITY DEFINER).
- `vault.secrets` has no triggers.
- `vault.update_secret(id, NULL, NULL, new_description)` keeps the secret (`CASE WHEN new_secret IS NULL THEN
  s.secret`) and sets `description = coalesce(new_description, …)`.
- So the marker can live in the Vault row's plaintext description, written **only** through `vault.update_secret`.
  - A direct `UPDATE vault.secrets` would be refused in production.
  - The synthetic stand-in would allow it, so a static test pins the function call.
- The push Vault row count is 0, unchanged.

### 3. Design: a durable verification marker bound to the stored values

**Where the marker lives.**
- In the `description` of the Vault row `google_sheets_push_maintenance_token`.
- No new object, no migration, no schema change.
- Deleting the row (stale-copy removal, `rollback-secrets`) also deletes the marker.

**When it is written.**
- The row is created as `Google Sheets push maintenance bearer (unverified)`.
- It becomes `Google Sheets push maintenance bearer; verified v1 <sig>` only as the **last** step of a successful
  `configure-secrets` / `recover-secrets`, after every check:
  - the Edge read-back;
  - the digest change;
  - the Vault SHA-256;
  - `http_checks`.

**What the marker contains.**
- `sig` = SHA-256(`v1|` + SHA-256(Vault value) + `|` + `edge_binding`). It is computed **inside SQL** from
  `vault.decrypted_secrets`.
- `edge_binding` = SHA-256 of the two Edge platform digests. The digests come from the Management API and are not
  secret. The hash is computed in Python, so only `[0-9a-f]{64}` reaches SQL.
- The marker therefore holds only hashes of hashes, never a value. Python only ever receives booleans.

**Guarded write.**
- One statement: `select vault.update_secret(s.id, NULL, NULL, <marker>) … where s.name = … and sha256(decrypted) =
  <this run's token digest>`.
- The marker is written only while Vault holds exactly this run's token.

**Classification.** One function, `credential_state()`, is used by `main()` and by `configure()`'s final self-check:

| State | Condition |
|---|---|
| `deployed` | no Edge push name, no Vault row |
| `configured` | both names, exactly one Vault row, **and** the marker equals `sig`(current Vault value, current Edge digests) |
| `partial` | anything else, **now including** all three present with the marker missing or mismatched, shown as `STATE: partial (… vault=present verification=missing)` |

**Final self-check.**
- `configure()` re-reads the inventory and requires `credential_state == 'configured'`. Otherwise it STOPs with the
  read-back.
- This also fails closed if a platform digest were unstable between reads. Such a set is never shown as configured.

**Consequences.**
- **A failed or interrupted verification → `partial`.** Only two stages may then run:
  - `recover-secrets`: removes the row and marker first, replaces all three, then verifies again;
  - `rollback-secrets`.
- **Drift after success → `partial`.** `check` stops. Drift means any of:
  - an Edge digest change;
  - a changed Vault value;
  - an edited description.

**Unchanged:**
- the stages, every gate, the protected environment and the pinned source;
- the write order (the marker becomes its last step);
- the sanitized errors and `\bind`;
- mode `off`, the kill switch absent, 0 channels, 0 cron;
- no automatic retry.

### 4. Files (intended, after approval)

1. `.github/workflows/google-sheets-push-release.yml`:
   - the marker constants;
   - `edge_binding()`, `vault_verified()` and `credential_state()`;
   - `main()` classifies through `credential_state()`;
   - `configure()`:
     - creates the row with the unverified description;
     - moves `http_checks` inside the failure block;
     - writes the guarded marker through `vault.update_secret`;
     - ends with the final self-check;
   - the state and failure lines add `verification=missing`.
2. `scripts/tests/google_sheets_push_release_runner.py`: the regression tests (§5).
3. `docs/plans/2026-10-25-google-sheets-realtime-sync/release-package.md`:
   - §5: the marker;
   - §12: the post-check, the Vault description prefix read by name through the connector.
4. `docs/plans/2026-10-25-google-sheets-realtime-sync/verification.md`: §11 (results).
5. `AGENT_RULES.md`: the credential-set invariant. `configured` requires the marker; the marker is written only
   through `vault.update_secret`; a set is never classified by names alone.
6. `WORK_LOG.md`: the entry.
7. `implementation_plan.md`: this entry and its implementation record.

**Not touched:**
- migrations, Edge Functions and `src/`;
- `supabase/ops`: `verify.sql` counts the row by name and stays correct;
- every other workflow.

### 5. Tests

**Required regression.** It runs on the real synthetic database through the real stage machine: `main()`, with only
the environment, the CLI and the Edge function inventory patched.
1. `configure-secrets` writes the Vault row and the write commits. The harness then swaps the committed value through
   `vault.update_secret`, so the checksum check fails.
2. Expect STOP `Vault holds exactly the maintenance token` and
   `SECRETS AFTER FAILURE: … vault=present verification=missing`.
3. `check` → `STATE: partial (… verification=missing)`, then stops.
4. `configure-secrets` is refused.
5. `recover-secrets` is accepted and ends `configured`, with the marker.
6. `check` passes with `STATE: configured`.

**Same pattern** for two more cases:
- `http_checks` failing after the Vault write;
- a run cut off before the marker (description still `(unverified)`).

**Drift after success → `partial`:**
- an Edge digest change (fake API);
- the Vault value changed;
- the description edited.

**Static checks:**
- the marker is written only through `vault.update_secret(`;
- the code contains no `update vault.secrets`;
- the marker holds only the fixed prefix and hex;
- no value appears in any printed line or in SQL statement text.

**`drive()` matrix:**
- `vault_verified` is patched;
- a new partial shape, "all three present, unverified";
- `configured` requires the marker.

**Negative control.** Classifying by names plus Vault presence (today's code) fails the new regression.

**One-off local validation** against the real `supabase_vault` 0.3.1 in `supabase/postgres:17.6.1.063`, as the
non-superuser `postgres` role:
- `\bind` create;
- a description-only `update_secret` keeps the value;
- the marker check returns t/f;
- a direct UPDATE is refused;
- DELETE works.

This is recorded in `verification.md` §11. It is not added to CI, to keep the change surgical.

**Then run:**
- the runner suite three times;
- YAML / AST / `py_compile`;
- `run_google_sheets_tests.sh`;
- `tsc`, ESLint and the build;
- `git diff --check`;
- PR CI.

### 6. Risks

- **Digest stability.** The marker binds to the platform digests. If a digest were unstable between reads, the final
  self-check fails closed (`partial`), never a false `configured`. Recovery would then need a separate decision to
  drop the Edge binding. Digests are expected to be stable, since the CLI presents them as each value's DIGEST.
- **Decrypted values stay inside SQL.** Python only receives booleans. This is the same pattern already approved for
  the Vault hash check.
- **Visibility.** The description is visible to dashboard users. It holds only non-secret hex.
- **Dashboard edits.** Editing the description in the dashboard makes the set `partial`. That fails closed and needs
  `recover-secrets` or `rollback-secrets`.

### 7. Approval request

**"APPROVED — PR #492 credential marker"**: implement §3–§5 on `claude/approval-d-sheets-credentials-b0sper`, pushing
only there. Then update WORK_LOG and run the tests and CI.

No merge, deploy, production write, credential change or real-time activation.

### 8. Implementation record (after approval)

Built as planned in §3–§5. Files: exactly §4's list. Results: `verification.md` §11.

Two additions found while testing, both inside the approved scope:
1. **A guarded-marker regression.** The test changes Vault after its checksum passes but before the marker, and
   expects no marker and `partial`. It pins the `… = <token digest>` guard: with an unguarded marker, a mismatched set
   would be marked verified (negative control `unguarded-marker`).
2. **Real-Vault validation came from `mirror.gcr.io/supabase/postgres:17.6.1.063`.** Docker Hub returned 429 and
   public ECR hit its anonymous data limit. The role and privileges were checked equal to production's before the
   run.

---

## 2026-10-25 — BUGFIX APPROVED and IMPLEMENTED (draft PR; NOT merged; no production action): Approval D `configure-secrets` failed (run 40234513215)

**Status.**
- Chris approved this plan at `a569dbe`. It is implemented on `claude/approval-d-sheets-credentials-b0sper`; see the
  implementation record (§9).
- At diagnosis time this plan was the only file changed.
- Production was read through the connector, read-only. Only names, counts, digests and settings were read: no
  decrypted value, no secret value, no header.
- Nothing was retried, rolled back or dispatched. Real-time sync is still OFF.

**Read first.** AGENT_RULES (§1–§11, both Google Sheets invariants), VISION, the newest WORK_LOG entries, the focused
plan, `release-package.md`, the deployed runner on `main` `0e5b957`, and runs 40233075500 … 40234513215.
- No conflicting work. `main` = `0e5b957` = this branch.
- No open PR touches the runner or the push release.
- The five runner runs are `check`, `apply-migration`, `record-history` and `deploy-functions` (all green), then
  `configure-secrets` (failed). There has been no retry.
- WORK_LOG and AGENT_RULES do not yet record the execution of Approvals A–C. The implementation will fix that.

### 1. Evidence (run 40234513215, job 121293097099)

- Every gate passed up to `PASS: generated 64-char secrets` at 21:15:15.2347.
- Then `STOP: execution failed …` at 21:15:15.3634, **≤ 129 ms later**. That message comes only from the catch-all
  `except BaseException`.
- The only operation between those two lines is `management('secrets', 'POST', […])`, in particular
  `urllib.request.urlopen`. So **the POST raised**:
  - an HTTP 200/201 would have printed `PASS: push secrets stored`;
  - any other 2xx would have printed `STOP: push secrets stored`;
  - neither appears.
- **Not a timeout.** The limit is 30 s.
- **Fast.** The two GETs in the same run (secrets, functions) took about 205 ms each, so the POST was rejected faster
  than a read.
- **The Vault write never ran.** The last pooler session closed at 21:15:15.258 and no session opened after it
  (`supavisor_logs`). The runner opens psql only after a 2xx.
- **No Sheets function traffic** since the Approval C probes at 21:11:30–32 (405 / 503 `not_configured` / 403 /
  401). The §7 log check is `0|0` over 1,325 rows. No postgres log mentions `create_secret` or the Vault name.

### 2. Root cause

**Confirmed: the runner made the failure undiagnosable.**
- `management()` lets `urllib.error.HTTPError`, `URLError` and socket timeouts escape.
- The catch-all prints a fixed message and drops even the non-secret HTTP status.
- `management()` also follows a 301/302/303 on a POST as a GET (urllib's default). A redirect would therefore be
  reported as success with nothing written. That has not happened, but it is a latent bug.
- The synthetic tests mock `management()` whole, so no HTTP failure path was ever exercised.

**Confirmed correct (official reference `v1-bulk-create-secrets` and the official CLI v2.121.0 source):**
- Endpoint `POST /v1/projects/{ref}/secrets`.
- Body: an array of `{name, value}` (at most 100; the name must not start with `SUPABASE_`; the value at most 24,576
  characters).
- `Content-Type: application/json`, Bearer auth.
- Success is **201** with an empty body, which the runner never reads. DELETE answers 200.
- Documented errors: 401, 403 "Forbidden action", 429, and 500 "Failed to create project's secrets".
- The runner would have read a 201 correctly as success, and the request shape was valid.
- **No name conflict.** Both push names were verified absent 6.6 s earlier, the endpoint upserts (the CLI's
  `secrets set` overwrites), and 409 is not a documented response.

**Most probable cause (not provable from the retained evidence): HTTP 403.** The `google-sheets-production`
`SUPABASE_ACCESS_TOKEN` lacks **Edge Function Secrets: Read-write**.
- This was the token's **first secrets write ever**:
  - Chris entered all six B1 secrets by hand (`docs/plans/2026-10-13-google-sheets-import/release-package.md`, "Secrets" lines 150 and 841);
  - every earlier runner call was a GET or a CLI function deploy.
- Supabase scoped PATs (public alpha) grant three separate permissions:
  - **Edge Function Secrets: Read** (list);
  - **Edge Function Secrets: Read-write** (bulk create / bulk delete);
  - **Edge Functions: Read-write** (deploy).
- That matches exactly what we observed: list worked, deploy worked, create was refused. The rejection was also faster
  than a read, which fits an authorization layer.
- **Not excluded:** 429, 5xx, an edge/WAF refusal of the default `Python-urllib` user agent (the CLI sends its own),
  and 400.
- **Consequence:** with the same token, `rollback-secrets` (DELETE) would be refused too.

### 3. Production inventory (connector, read-only, 2026-10-25 21:25 UTC)

| Item | State |
|---|---|
| `GOOGLE_SHEETS_PUSH_KEY` (Edge) | **Not readable with the available tools.** The connector has no secret-list tool. It was absent at 21:15:08 (runner), and no 2xx was received for the write, so it is expected absent. **Unproven.** |
| `GOOGLE_SHEETS_PUSH_MAINTENANCE_TOKEN` (Edge) | Same as above |
| `GOOGLE_SHEETS_PUSH_ENABLED` (Edge) | Absent at 21:15:08 (runner). It was never part of any request. |
| Vault `google_sheets_push_maintenance_token` | **ABSENT** (count 0, by name; nothing decrypted). The only Sheets Vault secret is Pilot B's refresh token. |
| Push mode / config | `off\|4\|10800\|900\|3600` |
| Targets / channels / events / attempts / pilot sources | 0 / 0 / 0 / 0 / 0 (no Google watch) |
| Sheets cron jobs | 0 (13 jobs in total) |
| Migration history | head `20261025120000`, 347 rows |
| Sheets functions | `private:44, public:31` = 75; digest `6e8c4365…` (the reviewed postimage) |
| Edge functions | `google-sheets-push` v1, `google-sheets-push-maintenance` v1, `google-sheets-api` v7, all ACTIVE with `verify_jwt=false`. The worker and the OAuth functions are still v6. |
| Pilot B data fingerprint | `1\|1\|3\|3\|3\|2\|98aae47446d6778fb467f78b78023b3f` (unchanged) |

**State classification.**
- **D is impossible**, because Vault is absent.
- The state is **A** (expected), **B** (both Edge secrets, no Vault) or **C** (one Edge secret).
- No **E** signal was found.
- A versus B/C needs a names-only read, which the runner already does. Two zero-risk ways to settle it:
  - **(a)** Chris looks at Dashboard → Edge Functions → Secrets (names only);
  - **(b)** the **existing** `check` stage (read-only, already reviewed). It prints `STATE: deployed` for A, STOPs at
    `push secrets all present or all absent` for C, and STOPs at `push maintenance Vault token present` for B.

**Settings relevant to credential safety:**
- `log_statement=ddl` and `log_min_duration_statement=-1`, but `log_min_error_statement=error`. A **failing**
  `vault.create_secret('<token>', …)` statement would therefore be written to `postgres_logs` with the token in it.
  That is a latent leak for any recovery where a Vault row already exists.
- `log_parameter_max_length_on_error=0`, so a **bind parameter** is never logged.

### 4. Correction (surgical; runner and its tests only; release content `24fa809` unchanged)

**`management()`**
- Use a no-redirect opener and send an explicit `User-Agent` (defense in depth, not the claimed cause).
- Accept success codes per method: GET 200, POST 201 (200 tolerated), DELETE 200 (204 tolerated). Any other 2xx →
  `unexpected success status; write outcome unknown`.
- Map every failure to `Stop` with a fixed category, the numeric status and an allowlisted content kind
  (`json` / `html` / `text` / `other`):
  - 400/422 → invalid payload;
  - 401 → API authentication failure;
  - 403 → permission failure (the token lacks Edge Function Secrets Read-write);
  - 404 → not found;
  - 409 → conflict;
  - 429 → rate limited;
  - 5xx → server error;
  - 3xx → unexpected redirect;
  - timeout → network timeout;
  - `URLError` / `OSError` → network failure;
  - non-JSON or non-list GET → unexpected response format.
- **Never** a body, a reason phrase, a URL, a header or exception text. A `json` versus `html` 403 tells an API
  refusal from an edge/WAF refusal.

**`command()`**
- `TimeoutExpired` → `Stop('command timed out …')`. Output is still never printed.

**Secret inventory**
- `secret_inventory()` returns name → platform digest. It is held in memory only and never printed.
- The digest scheme is undocumented, so correctness never depends on it.
- `vault_token_rows()` returns `0|1`; anything else STOPs.

**State machine**
- The two hard STOPs for partial secrets are replaced:

  | Edge push secrets | Vault | State |
  |---|---|---|
  | none | absent | `deployed` |
  | both | present | `configured` |
  | anything else | — | `partial` |

- `STATE: partial (KEY=present|absent TOKEN=present|absent vault=present|absent)`. Names only.
- `check` in `partial` runs every read-back, then STOPs: `partial push secret configuration; recover-secrets or
  rollback-secrets required`.
- `operations_gate` takes the expected Vault presence from the state, or for `partial` only requires at most one row.
- The kill switch is still refused in every state.

**`configure()`, shared by `configure-secrets` (from `deployed` only) and the new `recover-secrets`**
1. Generate the pair and mask it, as today.
2. POST exactly the two names.
3. **On any failure, read back before STOP:**
   `SECRETS AFTER FAILURE: KEY=… TOKEN=… vault=…`, or `unknown (read-back <category>)`. The same applies when the
   Vault step fails after a successful Edge write.
4. Write the Vault token in one transaction: `delete from vault.secrets where name = …;` then
   `select vault.create_secret($1, $2, $3) \bind '<token>' '<name>' '<desc>' \g`.
   - This is psql 16 `\bind`, so the value is a bind parameter: never in the statement text, `pg_stat_activity` or
     error logs.
   - It still travels only over stdin.
5. Keep the Vault check by SHA-256 inside SQL.
6. Read the names back.
7. For each name that already existed (recovery), require that its platform digest **changed**. This proves the
   overwrite took effect without assuming the scheme.
8. Print one informational line saying whether the digests equal SHA-256 of the stored values. It is not a gate.
9. `http_checks(configured=True)`.

**`recover-secrets` (new stage; explicit name and confirmation; `partial` only)**
- It is the controlled replacement of an incomplete credential set.
- It never claims to match a stored value it cannot see. All three copies are replaced together in one run, so
  Edge and Vault match by construction: the API accepted those exact values (201), and the Vault hash equals the same
  in-memory token.
- **Rotation is safe only while nothing depends on the old values.** Every stage already requires:
  - 0 channels (the HMAC key signs channel ids);
  - 0 Sheets cron jobs (the bearer);
  - mode `off`;
  - the kill switch absent.
- It is refused from `configured`, so no needless rotation. Rotation stays `rollback-secrets` → `configure-secrets`.

**`rollback-secrets`**
- Allowed from `configured` or `partial`.
- DELETEs only the push names actually present (nothing if none), then deletes the Vault row.
- Same failure read-back.
- Verifies the names are absent and runs `http_checks(configured=False)`.

**Unchanged:**
- the protected environment;
- main-only;
- the stage confirmation;
- the pinned source and its checksums;
- every read-back;
- the stage order for everything else;
- no automatic retry.

### 5. Files (intended, after approval)

1. `.github/workflows/google-sheets-push-release.yml`: everything in §4, plus `recover-secrets` in the dispatch options.
2. `scripts/tests/google_sheets_push_release_runner.py`: regression tests (§6).
3. `docs/plans/2026-10-25-google-sheets-realtime-sync/release-package.md`: §5, §6 and §11. Adds `recover-secrets`,
   the token-permission prerequisite and Approval D-R.
4. `docs/plans/2026-10-25-google-sheets-realtime-sync/verification.md`: new §10 (results).
5. `AGENT_RULES.md`: the Google Sheets real-time status line (A–C executed, D failed). Also adds runner invariants:
   sanitized API categories, the read-back after a failed write, `partial`/`recover-secrets`, Vault through `\bind`,
   and the token needing Edge Function Secrets Read-write.
6. `WORK_LOG.md`: newest-first entry, including A–C as executed.
7. `implementation_plan.md`: this entry plus its implementation record.

**Not touched:**
- migrations;
- Edge Functions;
- `src/`;
- `google-sheets-push-release-check.yml` (it already triggers on both runner files and installs psql 16);
- every other workflow.

### 6. Tests (synthetic only; no production access)

**HTTP layer.** `urlopen` and the opener are faked, never `management()` itself:
- POST 201;
- POST 200 tolerated;
- POST 202/204 → unexpected success, with the read-back;
- GET 200 with an HTML or dict body → unexpected format;
- 400, 401, 403 (json and html), 409, 429, 500 and 503, each with the exact sanitized label;
- `socket.timeout` and `TimeoutError` → network timeout;
- `URLError` → network failure;
- 302 on POST → unexpected redirect, with no follow-up GET.

**States**, as a matrix for every stage:
- none / KEY only / TOKEN only / both;
- times Vault absent / present.

Each stage must run or refuse exactly as in §4, with no mutator called on a refusal.

**Recovery** (real synthetic PostgreSQL 17.6 and the real Vault stand-in):
- `recover-secrets` from every partial state, including a pre-existing Vault row;
- the digest-changed check;
- recovery when the fake API keeps the old digest → STOP;
- `rollback-secrets` from `partial` deletes only what is present.

**Failure paths.**
- POST failure → `SECRETS AFTER FAILURE` with the right inventory, and no Vault write.
- Vault failure after an Edge success → `partial`.

**Redaction.**
- Sentinel strings in fake bodies, reasons, headers and exception text never appear in stdout.
- The generated values never appear.
- The token is absent from the SQL statement text (`\bind`).

**Real-time stays OFF.**
- Every POST body holds exactly the two push names, never the kill switch.
- `operations_gate` (mode `off`, 0 channels, 0 cron) passes after every failure path.

**Repeated execution:**
- `configure-secrets` twice: the second run is refused (`configured`);
- `recover-secrets` after a success: refused;
- `check` is idempotent.

**Unchanged suite:** everything existing (the refusal counts are updated for the new state).

**Then run:**
- the runner test on PostgreSQL 17.6 (CI, plus locally if a 17.6 server can run here);
- `python3 -m py_compile` of the embedded program and the YAML/AST checks;
- the Google Sheets regression evidence where the sandbox allows;
- `npx tsc --noEmit`;
- ESLint (both sets);
- `npm run build`;
- `git diff --check`.

### 7. Recovery procedure (each step needs its own approval; Gate E is not included)

0. **Chris (credentials; no agent can or should do this):**
   - Dashboard → Account → Access tokens → find the token stored as `google-sheets-production` /
     `SUPABASE_ACCESS_TOKEN`.
   - **If** it is scoped without **Edge Function Secrets: Read-write** on `jncvvsvckxhqgqvkppmj`:
     1. create a project-only scoped token with **Edge Functions: Read-write** and **Edge Function Secrets:
        Read-write**;
     2. replace the environment secret (GitHub → Settings → Environments → `google-sheets-production`);
     3. revoke the old token.
   - Never paste a token anywhere else.
   - Optional now: approve one run of the **existing** read-only `check`, to settle A, B or C before the fix merges.
1. **Approve this plan.** Then: implement on this branch, update WORK_LOG, open a draft PR and get CI green.
2. **Merge approval** (merge commit).
3. Corrected `check`, then connector verification.
4. **One** of these, separately approved:
   - `configure-secrets` (`deployed`);
   - `recover-secrets` (`partial`).

   Then the connector checks:
   - Vault row count 1 (by name);
   - mode `off`; 0 channels, targets, events and attempts; 0 Sheets cron;
   - functions unchanged;
   - fingerprint `1|1|3|3|3|2|98aae474…`;
   - log check `0|0`;
   - `postgres_logs` `create_secret` hits 0.
5. **Stop.** Gate E gets its own package.

**A failed stage is never retried automatically.** The corrected runner says exactly what failed and what is
stored.

### 8. Risks

- The 403 diagnosis is inference. The corrected runner will name the real status on its next write.
- If the token is fixed but the cause was 5xx or WAF, the classification shows that and nothing is lost.
- Edge secret values can never be read back. The Edge↔Vault match rests on the API's 201 contract plus the Vault
  hash in the same run. The digest-changed check catches a silent no-op.
- `recover-secrets` rotates a credential set that was never used. It is safe only under the existing 0-channel /
  0-cron / mode-off gates, and those are enforced.
- After configuration the receiver answers 400 instead of 503 to malformed requests. This is the expected Approval D
  behavior.
- Changing the token is an out-of-band credential action, and the new token's scope is Chris's choice. Least
  privilege: one project, the two permissions above.

### 9. Implementation record (after approval)

Built as planned in §4–§6, with five deviations found while testing.
1. **Write order.** The plan had delete-plus-create of Vault in one transaction after the POST. That left a gap: if
   the Vault step failed during recovery, the old Vault row would survive next to new Edge values. All three names
   would be present and the set would read as `configured` with mismatched values.
   - The stale Vault copy is now deleted **first**.
   - Vault is written **last**, after the Edge read-back and the digest-changed check.
   - Every failure leaves `partial`. Negative control: writing Vault before the Edge check fails the suite.
2. The Vault hash check is inside the failure read-back block, so its failure is reported like any other.
3. The digest-changed check iterates `PUSH_SECRETS` in order, so the label is deterministic. It was set-order
   dependent; the first test runs caught it.
4. `rollback-secrets` also reads back on failure, and skips the API call when no push name exists.
5. `inventory()` now also requires each item to carry a string `slug`.

Files: exactly §5's list. Results: `docs/plans/2026-10-25-google-sheets-realtime-sync/verification.md` §10.

---

## 2026-10-25 — GATE D RELEASE PACKAGE PREPARED (read-only; NOT merged, applied, deployed or configured): Google Sheets real-time sync, PR #491

**Status.**
- The package is complete. `docs/plans/2026-10-25-google-sheets-realtime-sync/release-package.md` holds the
  baseline, fingerprints, release order, rollback, risks and approval requests A–E.
- Nothing is executed. Real-time sync is OFF: push mode `off`, no kill switch, no schedule, no watch.

**Read first.** AGENT_RULES (including both Google Sheets invariants and #28), VISION, and the newest WORK_LOG
entries.
- No conflicting work was found.
- `main` is still `27c8d0d`, the PR base, so nothing needed incorporating.
- PR #491's head was `24fa809` with 17/17 checks green.

**Production (read-only connector, 2026-10-25 15:08–15:12 UTC).**
- Head `20261024045812` with 346 history rows. The push migration is absent.
- The Sheets function preimage `6640fc30…` and `finish` `f1cf66be…` equal the tested local preimage.
- Pilot B is intact: 1 connection, 1 source, 3 receipts linked to 3 leads, and 2 manual runs.
- 13 cron jobs, none for Sheets. Four Sheets functions, all at v6. The live API is byte-identical to `main`.
- The platform logs no `x_goog_*` header.

**Decisions** (within the approved Gate D brief; no production action):
1. Release vehicle: a new protected runner, `.github/workflows/google-sheets-push-release.yml`, following the Phase B
   and M3 precedent.
   - Dispatch-only and `main`-only, behind the `google-sheets-production` environment review, pinned to `24fa809`.
   - Stages: `check`, `apply-migration`, `record-history`, `deploy-functions`, `configure-secrets`, and rollbacks in
     reverse.
2. No re-stamp. `20261025120000` sorts after the hosted head.
3. Not redeployed: the sync worker and the OAuth functions.
4. Merge PR #491 with a merge commit, so the pinned source stays on `main`.
5. The plan §4.3 log check is implemented: a dummy-token probe plus a read-only `query_logs` count.

**Files (tooling only; `git diff 24fa809 HEAD -- supabase/migrations supabase/functions src` is empty).**
- `.github/workflows/google-sheets-push-release.yml` (new);
- `.github/workflows/google-sheets-push-release-check.yml` (new; synthetic PostgreSQL 17.6 CI for the runner);
- `scripts/tests/google_sheets_push_release_runner.py` (new);
- `supabase/ops/google_sheets_push_release_preflight.sql` and `…_verify.sql` (new; read-only);
- docs: `release-package.md`, focused plan §19, `verification.md` §9, AGENT_RULES, WORK_LOG, this entry.

**Next.** Approvals A (merge), B (migration stages), C (functions) and D (secrets), each requested separately. Gate E
gets its own package.

---

## 2026-10-25 — GATE C HARDENING APPROVED (with a security adjustment) and IMPLEMENTED (draft PR; NOT merged, applied or deployed): PR #491 replay bounds and renewal-gap audit

**Status.** Chris approved this plan at `509fa62` ("APPROVED — PR #491 GATE C HARDENING"). The conditions:
- edit the unapplied migration in place;
- use a 900 s overlap;
- add bounded rejection logging, database-level uniqueness, replay protection and automatic retention;
- add the renewal and interruption catch-up protections;
- **adjust proposal item 3 for security** (below).

Nothing is applied, deployed or enabled. Re-read: AGENT_RULES (§1–§11 and both Google Sheets invariants), VISION,
and the newest WORK_LOG entries. No conflict was found. Results are in WORK_LOG and `verification.md` §8.

### Security adjustment (replaces proposal item 3, "late deliveries are never discarded")

A notification triggers work only on a channel that is **live**, or that was **genuinely active** and is still inside
a **bounded late-delivery grace**. In both cases the token, resource id, live target, current connection ownership and
current auth generation still apply.

- **Live:**
  - `active` or `stopping` (which includes a superseded channel inside its overlap), not expired;
  - or `registering` for at most 5 minutes after creation. Google may notify before the watch response, and
    hygiene ends the registration after that.
- **Late-delivery grace:** only a channel with `activated_at IS NOT NULL` (Google confirmed it), in state `active`,
  `stopping` or `stopped`.
  - It is accepted until `LEAST(expires_at, stopped_at) + late_grace_s`.
  - `late_grace_s` is a new config column, default **3600 s**, `CHECK 0–21600`.
  - Such events are recorded with `reason = 'late_delivery'`.
- **Never accepted:**
  - `failed` channels (Google refused the registration);
  - `abandoned` channels;
  - never-activated `stopping`/`stopped` channels (abandoned registration, resource mismatch);
  - any channel after its grace;
  - any channel whose connection is revoked, disconnected, at another generation or owned by someone else.

  Each gets `ignored_inactive` or `ignored_stale`, with no job.
- **No gap from ignoring these.** A channel we stop or give up on is never counted as coverage (proposal item 2), so
  the next registration is fresh and queues a catch-up.

**Additional tests:**
- a delayed notification within grace is queued;
- after grace, nothing is queued;
- a replay inside grace returns `duplicate`;
- a revoked or disconnected connection inside grace is ignored;
- an old generation inside grace is ignored;
- failed, abandoned, never-activated and invalid channels are ignored or refused.

### Files (as approved; edits follow this entry)
1. `supabase/migrations/20261025120000_google_sheets_push_sync.sql`, edited in place:
   - config: `renew_overlap_s`, `late_grace_s`;
   - `watch_channels.last_rejected_at`;
   - the unique dedupe index;
   - the outcome CHECK;
   - the bodies of `push_accept`, `watch_result`, `push_maintenance_due` and `push_status`;
   - comments.
2. `supabase/tests/google_sheets_push.sql`: P1, P4 and P10 updated; new P15 (bounded replays) and P16 (renewal,
   grace and interruptions).
3. `scripts/run_google_sheets_tests.sh`: new 4i (rejections and replays never wait), with a negative control.
4. `scripts/google_sheets_push_e2e.ts`: a renewal scenario.
5. `supabase/ops/google_sheets_push_metrics.sql`: comment only.
6. Docs:
   - the focused plan (§17.3 and a new §18);
   - `verification.md`;
   - `AGENT_RULES.md`;
   - `WORK_LOG.md`;
   - this entry.

*Original plan-stage status:* plan only, at head `b90438e`.

### Finding 1 — duplicates and rejected requests (`google_sheets_push_accept`, `push_events` indexes)

What happens today, per request that reaches the database:

| Request | Lock taken | Rows written | Bounded? |
|---|---|---|---|
| Bad HMAC tag / malformed | none (rejected in Edge, no DB call) | 0 | yes |
| `unknown_channel` | none (no row) | 0 | yes |
| `rejected_token` / `rejected_resource` | channel row `FOR UPDATE` **before** the token is checked | 1 event row | **no** |
| Authenticated redelivery (`duplicate`) | channel row + **target row** `FOR UPDATE` | 1 event row | **no** (one row per replay) |

- **1a. Rejections lock and write.** Any request with a correctly tagged channel id waits for, and holds, that
  channel's row lock before authentication, so a flood serializes genuine notifications on that channel. It also
  adds one row per request, kept for 14 days. Exploiting this needs a real channel id; ids are only in Google's
  requests and in our database, but the cost should not depend on that secrecy.
- **1b. Duplicates lock and write.** Every redelivery of a recorded message locks the target, the hot row the
  processor and the other receivers use, and inserts another row.
- **1c. The dedupe index is not unique.** `(channel_row_id, message_number) WHERE authenticated` is enforced only by
  the code path, not by the schema.
- **1d. Retention can fall behind.** Events (14 days) and attempts (30 days) are deleted only inside a maintenance
  pass, at most 5,000 rows per pass, and the cron guard does not consider retention. Under steady traffic,
  maintenance may run only for the daily renewal, so old rows can accumulate past the window.

**Proposed fix (bounded, secure replay handling).**
- **Authenticate before locking.** The token digest never changes, and an effective resource id never changes once
  known. So the token and any known resource id are checked on an unlocked read. A rejected request takes no lock
  and never waits.
- **Bounded rejection diagnostics.** A rejected request records at most **one event row per channel per minute**,
  using a conditional `UPDATE … last_rejected_at` through `FOR UPDATE SKIP LOCKED`, so it never waits. Every other
  rejection is read-only. The Edge log line still records each request, as `outcome / state / ms` with no secrets.
  A rejected request still never suppresses a genuine message with the same number.
- **Duplicates write nothing.**
  - An authenticated redelivery returns `duplicate` from an unlocked fast path, with no row and no target lock.
  - It is re-checked under the channel lock only when the first delivery may still be in flight.
- **Schema backstop.** The dedupe index becomes **UNIQUE** (`… WHERE authenticated AND message_number IS NOT NULL`),
  and `duplicate` is removed from the stored-outcome CHECK because it is never recorded.
- **Retention keeps pace.** The cron guard becomes true while events older than 14 days or attempts older than 30
  days exist. Deletes stay at 5,000 per pass. This is database housekeeping, never a spreadsheet read.

### Finding 2 — renewal and recovery audit

Timeline of today's renewal:
1. Maintenance registers B about 3 h before A expires.
2. B's watch response arrives (`watch_result` activated).
3. A is marked `stopping` and **returned for an immediate `channels.stop`**.

Two gaps follow:

- **2a. Pending notifications on A are cut off.** Google batches Sheets notifications (reported ~3 min). A change
  made just before B was established is notified only on A, because B did not exist yet. If A is stopped before
  Google sends that notification, it may never be sent.
- **2b. Late deliveries on A are discarded.** An authenticated notification arriving on A after it was stopped or
  expired is answered `ignored_inactive`. That includes an in-flight message, or a Google retry of one we answered
  `503`. The row then waits for an unrelated later change, so the gap is **undetected** on a quiet sheet.

Two related flaws:

- **2c.** A `stopping` channel counts as live coverage when deciding whether an activation is a seamless renewal
  (`v_had_live`). A channel we are stopping (stop-all, release, hygiene) is not reliable coverage, so the next
  activation can skip its catch-up. Status has the same flaw: it reports `active` from a `stopping` channel.
- **2d.** A renewal counts as seamless even when A expires within moments of B's activation, leaving no time for A's
  pending notifications.

**Proposed fix.** All event-driven; no periodic read.
1. **Delayed stop for superseded channels.** On a renewal, the older `active` channel at the same generation and key
   becomes `stopping` with `last_error_code = 'superseded'` and `next_stop_at = now + renew_overlap_s`. It is
   **not** returned for an immediate stop. Maintenance stops it after the overlap; the existing guard fires once,
   when `next_stop_at` passes.
   - `renew_overlap_s` is a new config column: default **900 s**, `CHECK 60–3600` and `< renew_before_s`, so Gate E/F
     can tune it.
   - Channels at another generation or key (reconnect, rotate) are still stopped at once; those activations already
     queue a catch-up.
2. **A seamless renewal requires real coverage.** It requires another channel that is `active` at the same generation
   and key and stays valid for the whole overlap (`expires_at > now + renew_overlap_s`). Otherwise the activation is
   fresh and queues one catch-up. `stopping` channels never count as coverage, for this rule or for status.
3. *(Superseded by the security adjustment above: bounded grace, not indefinite.)* **Late authenticated deliveries are never discarded for a live target.**
   - Acceptance depends on: the channel token, the resource id, the target being live, and the connection's current
     generation and ownership. It no longer depends on the channel's own state or expiry, which govern only what
     Google sends.
   - A paused, removed or disconnected target is still `ignored_inactive` / `ignored_stale`.
   - Cost: at most one extra, idempotent tab read. Receipts prevent duplicate leads.

**Why a successful overlapping renewal leaves no undetected gap** (assumes Google delivers within the overlap).
Let A be live and B be established by Google at `t_B`, before our `watch_result`. Take a change at time `t`:
- **If `t ≥ t_B`,** Google notifies on B, which is `active`, so it is accepted.
- **If `t < t_B`,** Google notifies on A (live since before `t`) after a delay `d`. A keeps receiving until it is
  stopped, at the earliest `t_B + renew_overlap_s`. Rule 2 guarantees A is valid that long. So if `d <
  renew_overlap_s`, the notification is sent while A is live. If it arrives later (in flight, or a retry of a `503`),
  rule 3 still queues it.

Every queued notification starts a full read of every enabled tab of the spreadsheet *after* acceptance. That read
diffs against receipts and the identity ledger, so it covers `t` and any earlier miss. The residual risk is an A
notification Google holds longer than the overlap and then discards because A was stopped. That is outside our
control. Gate E/F measures notification delay against the 900 s default, which can be raised.

**Genuine interruptions already reconcile by event** (each verified by a test). Expiry without a successful renewal,
reconnect, key rotation, failed registrations, stop-all followed by mode on, and Disconnect then Connect each end in a
fresh activation, which queues a catch-up. Pause → Resume and every Enable / save / Review apply kick through the API
hooks. With rule 2, a fresh registration after any `stopping`-only period now reconciles too (2c).

**What Google notifications cannot guarantee.** This goes in the plan §18, AGENT_RULES and `verification.md`:
- delivery of every change;
- any maximum delay (Sheets is reportedly batched at about 3 minutes);
- which rows changed (a notification is only "the file changed");
- loss detection: message numbers increase but are not sequential;
- a signal when Google stops sending on a channel;
- delivery of pending notifications after `channels.stop` or expiry;
- retries beyond a bounded backoff period, and only after 500/502/503/504;
- that rows written through the Sheets API notify at all (R3, Gate E).

AgentFlow therefore cannot detect a notification Google never sends for a healthy channel. Such a row is imported at
the next accepted notification for that spreadsheet, the next event-driven catch-up, or Sync now. There is no
periodic polling.

### Files (intended)
1. `supabase/migrations/20261025120000_google_sheets_push_sync.sql`. This migration is **unapplied and provisional**
   (re-stamped at Gate D), so it is edited in place rather than stacked with a second migration.
   - `push_config.renew_overlap_s`;
   - `watch_channels.last_rejected_at`;
   - the unique dedupe index and the outcome CHECK;
   - `push_accept`, `watch_result`, `push_maintenance_due` and `push_status` (bodies only);
   - comments.

   The function inventory stays at 75. The `finish` preimage guard, RLS, ACLs, `organization_id` and receipts are
   unchanged. *Alternative if preferred:* a separate `20261025120200_…` migration with `ALTER TABLE` / `CREATE OR
   REPLACE`.
2. `supabase/tests/google_sheets_push.sql`:
   - P1: the config default.
   - P4: sampled rejections.
   - P10: the overlap, and late deliveries queued.
   - **New P15 bounded replays:**
     - 50 redeliveries → 0 rows and no extra job;
     - the unique backstop;
     - 50 wrong tokens and 50 resource mismatches → 1 row per channel per minute, no job;
     - genuine numbers still accepted after a flood;
     - unknown and invalid requests → 0 rows;
     - the retention guard.
   - **New P16 renewal and recovery:**
     - a seamless renewal keeps A for the overlap;
     - A's late notification is queued;
     - maintenance stops A only after the overlap;
     - a retry after the stop is queued;
     - a short-lived A means a catch-up;
     - stopping-only coverage means a catch-up and `interrupted` status;
     - expiry without renewal means a `recover` registration plus a catch-up.
3. `scripts/run_google_sheets_tests.sh`: **new 4i** two-session test. While another session holds the channel row
   lock, 20 wrong-token requests and one redelivery complete under `lock_timeout = 1s` without waiting.
   - Negative control: the old lock-before-authentication path times out.
4. `scripts/google_sheets_push_e2e.ts`: new renewal scenario through the real receiver, maintenance and fake Google.
   - The old channel is not stopped at renewal.
   - A row notified only on the old channel is imported exactly once.
   - Disconnect then stops both channels.
5. `supabase/ops/google_sheets_push_metrics.sql`: comment only. Duplicates are not recorded and rejections are
   sampled.
6. Docs:
   - `docs/plans/2026-10-25-google-sheets-realtime-sync/implementation_plan.md`: §17.3 corrected, plus a new §18;
   - `verification.md`;
   - `AGENT_RULES.md`: the real-time invariant;
   - `WORK_LOG.md`;
   - this entry.

**Not changed:**
- Edge Functions: the database decides the stop list and the outcomes.
- The rollback, which drops the same tables and functions.
- The cron schedule, CI workflow, frontend, RLS and production.

**Verification after approval.**
- `run_google_sheets_tests.sh` on PostgreSQL 17.6 and 16.15, including P1–P16, 4e–4i and push e2e;
  `run_google_sheets_cron_check.sh`.
- Deno tests and `deno check`.
- ESLint (Google Sheets CI set, plus the exact Reports command), `npx tsc --noEmit`, `npm run build`, focused Vitest.
- Push to `claude/modest-knuth-y5cqor` only and verify CI on the new head. No merge, deploy or production change.

---

## 2026-10-25 — BUGFIX APPROVED and IMPLEMENTED (draft PR; NOT merged): PR #491 Gate C CI — "Reports frontend verification" ESLint failure

**Status.**
- Chris approved the one-line fix plus the workflow lint addition ("APPROVED — PR #491 ESLINT CORRECTION").
- The failing run was on `be0ceed`. This plan was committed alone as `93f25e7` before approval; the fix follows it on
  `claude/modest-knuth-y5cqor`.
- WORK_LOG has the results.

**Failure.** Run `40159414089`, job `121067626959`, `scripts/verify_reports_frontend.py`.
- Every other step passed or matched the base:
  - root tsc 0 / 0;
  - app tsc exits 2 on both base and branch, with no new diagnostic;
  - Vitest exits 1 on both, with no new failure;
  - `reports-vitest` 0;
  - `build` 0.
- Only `eslint` exited 1, so `assert checks['eslint']==0` failed.
- The script lints every `.ts`/`.tsx` file changed since the PR base. That is 29 files here, including the Deno and
  script files.

**Evidence.**
- The uploaded artifact (`reports-frontend-evidence-40159414089`, id `12586621570`, zip sha256 `5edcb421…097e0`)
  could not be downloaded here. Its storage host, `productionresultssa7.blob.core.windows.net`, is refused by this
  container's network policy.
- Instead, the script's exact command (`npx --no-install eslint <changed .ts/.tsx vs 27c8d0d>`) was re-run locally,
  on the same lockfile:

  ```
  scripts/google_sheets_push_e2e.ts
    120:5  error  'l' is never reassigned. Use 'const' instead  prefer-const
  ✖ 1 problem (1 error, 0 warnings)
  ```

**Origin.** The error is in a **new file from this PR** (`scripts/google_sheets_push_e2e.ts`, added in `be0ceed`), not in
existing code. The other 28 changed TypeScript files lint clean.
- The Google Sheets workflow's ESLint step lints a fixed list (`src/**` Sheets files and two `.mjs` scripts), which
  does not include this `.ts` script.
- My Gate B local lint ran that same list, so it missed the error.

**Correction (smallest safe).** One line: `let l = await leads("PushA");` → `const l = …`.
- `l` is never reassigned; ESLint confirms it.
- This changes no behavior. The push end-to-end harness asserts the same values.
- No lint rule, test, Reports file, migration, Edge code or security/concurrency protection changes.

**Files.**
1. `scripts/google_sheets_push_e2e.ts`: line 120, `let` → `const`.
2. `.github/workflows/google-sheets.yml`: two script paths added to the ESLint step (approved).
3. `implementation_plan.md`: this entry.
4. `WORK_LOG.md`: a newest-first entry.

**Added on approval.** `.github/workflows/google-sheets.yml`: the ESLint step now also lints
`scripts/google_sheets_e2e.ts` and `scripts/google_sheets_push_e2e.ts`, so a lint error there fails the Google Sheets
job too. Both files lint clean, and the original line fails the new step (exit 1).

**Verification after approval.**
- The exact Reports ESLint command over every changed `.ts`/`.tsx` file vs `27c8d0d`: expect exit 0.
- `npx tsc --noEmit`, `npm run build`, and the Sheets focused Vitest.
- `deno check` of the e2e script, and the full `run_google_sheets_tests.sh`, which runs the push e2e harness.
- Push to `claude/modest-knuth-y5cqor` only, then confirm fresh CI on the new head.

**Not authorized.** Merge, deploy, migrations, and any production change.

---

## 2026-10-25 — Gate A APPROVED, Gate B BUILT (draft PR; NOT merged, applied, deployed or enabled): Google Sheets real-time sync (Drive push notifications)

**Status.**
- **Gate A:** approved by Chris ("#APPROVE_PLAN", plan at `540e333`, decisions D1–D11; plan §17).
- **Gate B:** built on `claude/modest-knuth-y5cqor` and opened as a draft PR; stopped at **Gate C** (Chris's review).
- Nothing is applied, deployed, scheduled or enabled. There is no secret, no Google watch and no lead.
- Evidence: `docs/plans/2026-10-25-google-sheets-realtime-sync/verification.md`. Draft legal copy:
  `privacy-terms-draft.md` (`legal.ts` is unchanged).

*Original plan-stage status:* plan only, at `main` `27c8d0d`. Production was read only (read-only SQL and Edge
Function read-backs).

**Plan:** `docs/plans/2026-10-25-google-sheets-realtime-sync/implementation_plan.md`.

**Summary.**
- One Google Drive `files.watch` channel per connection × spreadsheet notifies a new `google-sheets-push` receiver
  (`verify_jwt=false`).
- The receiver validates an HMAC-tagged channel id, a constant-time token digest, the resource id, and the state,
  expiry and authorization generation. It durably queues a coalescing per-spreadsheet job, answers `200` only after
  commit, and imports through the unchanged `runSource` engine with a new `push` trigger and an explicitly
  authorized claim.
- A guard-only `pg_cron` maintenance job renews and stops channels and recovers failed jobs. **No spreadsheet
  polling**; the 5-minute pending schedule stays unapplied.

**Decisions D1–D11 (answered at Gate A; see plan §17.1).** They were listed in §0 of the plan, notably:
- D2: event-driven catch-up reads;
- D4: `verify_jwt` for the maintenance function;
- D8: the pilot row writer;
- D9: the privacy copy;
- D11: the Pilot B source and 3 leads already present in production but absent from WORK_LOG.

**Gates.** A → B (build, draft PR) → C (review, CI) → D (migration and deploy, push off) → E (Pilot B) →
F (latency report) → G (rollout, after the privacy release). Each gate needs its own approval.

---

## 2026-10-24 — APPROVED and BUILT (PR 2 for review; NOT merged): Hierarchy Gate 2c closeout PR 2 — M3 release record after its history-only record

**Approvals (Chris, 2026-10-24).**
- "Execute M3 history recording only". This session dispatched it, and Chris approved the environment review: run
  `40115718668`.
- "APPROVED — AgentFlow Gate 2c PR 2 preparation": the 12-file scope below, plus a post-record read-only Supabase
  verification (SELECT queries and security advisors).
- No merge, deploy or production mutation. The branch is updated to `main` `86e0010` (PR #489), and #489's entries
  in this file, `WORK_LOG.md` and `AGENT_RULES.md` are preserved.

**Reconciliation with the closeout plan §F (PR 2).** Context read: AGENT_RULES (§§1–11, invariants #25/#28/#29, the
Hierarchy integrity invariant), VISION, and the newest WORK_LOG entries. No open PR touches the hierarchy files.
Deltas from §F:
1. **Branch:** `claude/lucid-ritchie-8p5tdc`, this session's designated branch. It is not PR 1's branch name.
2. **Runner test added to the scope.** Its file-gate cases expected "no top-level M3". They now expect exactly one
   top-level M3 at the recorded version and none in `pending/`.
3. **The two checksums.** `pin_applied`'s message no longer says the file SHA is the recorded statement's. For M3 the
   file is `2da22c6f…` and the row is the CLI split (4 statements, `80b363c5…`). A new static check pins the history
   runner's recorded-shape constants to those values.
4. **M3's own "Rollback:" comment** still names the authored stub path (immutable bytes). The renamed stub's header
   explains this, as was done for M2.
5. **Kept, not dropped:** the live `environment-guard` CI job (Chris: retain it, as there is no specific technical
   reason to remove it) and the `pending/` path filters (so a reintroduced hierarchy file runs the check that fails
   it). §F.6's "drop" is superseded.
6. AGENT_RULES line 311's "Until M3 is applied…" was stale. It is updated with the other status lines.
7. The protected workflow `hierarchy-m3-history.yml` is unchanged.

**Files (the approved 12).**
1. `supabase/migrations/pending/20261023210200_hierarchy_path_repair.sql` →
   `supabase/migrations/20261024045812_hierarchy_path_repair.sql`: `git mv`, bytes unchanged (`2da22c6f…`).
2. `supabase/migrations/rollback/20261023210200_…` → `rollback/20261024045812_hierarchy_path_repair.rollback.sql`:
   header comment only.
3. `scripts/hierarchy_test_state.sh`: the M3 and rollback paths, and the S3 comment.
4. `scripts/run_hierarchy_stabilization_tests.sh`: the header, `pin_applied M3`, no hierarchy migration in
   `pending/`, and the recorded-shape pin.
5. `scripts/hierarchy_m3_history_record.py`: the source path, the file gate and the docstring. Production constants,
   stages and the write path are unchanged.
6. `scripts/tests/hierarchy_m3_history_record_test.py`: the file-gate cases.
7. `.github/workflows/hierarchy-stabilization.yml`: the path-filter comment only.
8. `docs/plans/2026-10-23-hierarchy-stabilization/verification.md`: §13.5 and the banner.
9. `docs/plans/2026-10-23-hierarchy-stabilization/implementation_plan.md`: rev 8, the gate table and the §6.3
   heading.
10. `AGENT_RULES.md`: the hierarchy status lines.
11. `implementation_plan.md`: this entry and the closeout status.
12. `WORK_LOG.md`: a new top entry.

**Verification.** Full evidence is in `verification.md` §13.5.
- **Post-record production (read-only):**
  - 346 rows, head `20261024045812`;
  - the row has 4 statements, `80b363c5…`, and its per-statement SHA-256s equal the CLI's split of the moved file;
  - the other 345 rows are byte-identical to the before-image (`7b2aa665…`);
  - version list `835868a6…`, as rehearsed;
  - 15/15 pairs and 0 stale; P6 3/3; P2 unchanged; profiles unchanged;
  - advisors 52 / 134 / 21.
- **Local:**
  - `tsc`: exit 0;
  - the full runner: 2751 PASS lines, every pin met;
  - the runner test: 18/18;
  - focused Vitest: 44 files, 641 passed, 2 skipped;
  - mutation checks: 12/12 caught;
  - `git diff --check`: clean.

**Before merge (Chris).**
- Confirm Supabase "Deploy to production" is still OFF.
- CI green on the PR head.
- Separate approval to merge.

**Outstanding after merge.** The root closeout plan's §H live browser acceptance (Agent / Team Leader / Admin) needs
real sign-ins and stays OUTSTANDING. The `89f2e994` session decision remains Chris's.

---

## 2026-10-24 — APPROVED and IMPLEMENTED (draft PR; NOT merged, NOT deployed): Google Sheets "Add sheet" — the Picker opens inside a modal dialog and its selection never reaches AgentFlow

**Status.** Chris approved the plan at `540d45c` ("APPROVED — AgentFlow Google Sheets Picker BUGFIX"). It is
implemented on `claude/trusting-wright-tfuswc` as a frontend-only change.
- No merge, deploy, migration, Supabase change or Google Cloud change.
- The plan below is unchanged.
- §8 records the implementation and its two deliberate deviations.
- Original status: plan only, at main `0f3b00f`.

**Context checks.**
- Read AGENT_RULES §3–§11 and the Google Sheets lead import invariant, VISION, and the latest WORK_LOG entries.
  The newest work (hierarchy Gate 2c closeout) does not touch Sheets.
- Open PRs: #480 and #481 are docs-only Sheets release records, so their only overlap is the newest-first
  insertions in `WORK_LOG.md` / `implementation_plan.md`. No open PR touches `picker.ts` or the Add sheet components.
  **No conflicting work.**

### 1. Production evidence (reported)
- The Google Sheets connection is healthy and holds a refresh token.
- `picker_token` requests succeed.
- No `inspect` or `save` request follows.
- `google_sheets_sources` has 0 rows.

### 2. Root cause

**Primary: deterministic, and reproduced locally.** `SheetPickStep` opens the Google Picker while `AddSheetDialog`'s
modal Radix Dialog is open (`AddSheetDialog.tsx:103`, inside `DialogContent`). Radix 1.1.14 modal content does three
things here:
- sets `body { pointer-events: none }` (`@radix-ui/react-dismissable-layer` dist `index.mjs:70-73`);
- traps focus and aria-hides everything else (`@radix-ui/react-dialog` dist `index.mjs:137,144-145`);
- treats an outside pointerdown as a dismissal (`index.mjs:150`).

The Picker appends its backdrop and its iframe dialog directly to `<body>`, so it inherits `pointer-events: none`.
That leaves two outcomes:
1. **A click on the part of the Picker over the dialog box** passes through to `DialogContent`, so nothing happens.
   - The Picker is visible but dead, so neither PICKED nor CANCEL can fire.
   - `pickSpreadsheet`'s Promise never settles, so "Choose spreadsheet" stays disabled.
2. **A click on the part of the Picker over the dim overlay** reaches the Radix overlay, which dismisses the dialog.
   - `onOpenChange(false)` checks only `AddSheetDialog`'s own `busy`, which is false during the pick step
     (`AddSheetDialog.tsx:100`), so it calls `onClose()` and `SheetPickStep` unmounts.
   - The body pointer lock lifts and the Picker starts working. The user picks a file, and PICKED resolves.
   - `SheetPickStep.tsx:24` (`if (!picked || !alive.current) return;`) then drops the result silently: no `inspect`,
     no error, no source.

Either way the server sees exactly `picker_token` and nothing after it, which is the production evidence.

**Secondary defects.** Each of these would leave the same server-side evidence, and none can be ruled in or out from
this container:
- **ERROR is ignored** (`picker.ts:42-50`). If Google reports `Action.ERROR`, the Promise never settles. Possible
  triggers are a key referrer or API restriction, the Picker API not being enabled, or an appId and OAuth client from
  different projects.
- **The loader can hang.** `gapi.load("picker", cb)` (`picker.ts:19`) has no error or timeout path. A failed script load
  resets the cache but leaves the dead `<script>` in the page.
- **No `dispose()`.** The Picker's DOM is never removed.
- **Grid view under `drive.file`.** Google's `DocsView.setMode` reference recommends `DocsViewMode.LIST` for any scope
  other than `drive` / `drive.readonly`, because the user has not granted thumbnail access. This affects how the view
  looks; it is not the cause of the hang.

**Why CI passed.** Both test layers bypass the real Picker:
- The browser harness's Picker stub (`scripts/tests/google-sheets-ui/verify.mjs:97-107`) renders nothing and calls back
  50 ms after `setVisible`, with no user click.
- Vitest mocks `pickSpreadsheet` entirely.

So no test ever put a body-level overlay under the modal.

**API key restrictions.** The release package restricts the Picker key's referrers to `www.fflagent.com/*`,
`fflagent.com/*` and `docs.google.com/*`. The key itself can only be read in the Google Cloud console, and this
container cannot reach Google hosts (proxy 403). The key does not need to be wrong to explain the evidence. After the
fix, any key problem surfaces as a visible ERROR message instead of a hang.

### 3. Evidence gathered (read-only, this session)

**Local reproduction.** Ran Vite on a mocked Supabase host, with a Picker stub shaped like the real one: a fixed
backdrop plus a dialog with an iframe, appended to `<body>`, that calls back only on a real click. Viewport 1440×900.

| Step | Observation |
|---|---|
| Picker shown | body `pointer-events: "none"`; Picker computed `pointer-events: none`; the element under the Picker's Select button is the Add sheet `DialogContent`. Server calls: `status,context,picker_token` |
| Click Select | No Picker callback; dialog still open; Picker still shown |
| Click the Picker's top-left (over the overlay) | Element actually hit: the Radix overlay. The Add sheet dialog closes; body pointer-events restored |
| Click Select again | Picker callback `picked` fires. Dialog gone, no error shown. Server calls still `status,context,picker_token`; **`inspect` never called; 0 sources** |

**External reports of the same failure:** InfinityBowman/corates#621 and amoeba-devops/appAcademy2#335 (Google Picker
not clickable over a Radix modal).

### 4. Proposed fix (frontend only)

**Approach: close the Add sheet dialog while the Picker is open, then reopen it with the result.** While the Picker is
open, no Radix modal layer is mounted, so there is no pointer lock, focus trap, aria-hiding or outside-dismiss for it
to fight. The Picker is already a full-screen modal with its own Cancel.

**4.1 `src/lib/google-sheets/picker.ts`**
- **Bounded loading.** Script load plus `gapi.load` share one 15 s budget, using `gapi.load`'s documented
  `{ callback, onerror }` form.
  - Every failure clears the loader cache and removes the failed script, so a retry starts fresh.
  - A retry reuses an already-loaded `gapi` instead of injecting the script again.
- **Every outcome settles exactly once.**
  - PICKED → `{ id, name }`.
  - CANCEL → `null`.
  - ERROR → reject with `PickerError("picker_error")`, matched as `g.Action.ERROR ?? "error"` so that a missing enum
    can never match an undefined action.
  - Undocumented actions (for example `loaded`) are ignored.
- **Cleanup.** Each outcome calls `picker.dispose()`.
- **Abort.** A new optional `AbortSignal` disposes the Picker and resolves `null`, used when the dialog unmounts.
- **List mode.** `DocsView(...).setMode(DocsViewMode.LIST)`, per Google's `drive.file` guidance.
- **Exports.** A small `PickerError` class (codes `load_failed` / `load_timeout` / `picker_error`) and `preparePicker()`,
  so the script loads before a token is minted.
- **Unchanged:** the token stays in memory only, `setAppId` (project number), the developer key, `setOrigin`, and
  `pickerConfigured`.

**4.2 `src/components/settings/google-sheets/useSheetPick.ts` (new, about 60 lines)**

This holds the pick flow that today lives in `SheetPickStep`, so its state survives the dialog closing and reopening.
It lives in `AddSheetDialog`, which stays mounted. It exposes `{ file, busy, picking, error, choose, chooseTab }`.

`choose()` runs these steps:
1. Load the Picker script (bounded), while the dialog still shows "Opening Google…".
2. Fetch a fresh `picker_token`. Every attempt gets a new token, and none is reused or stored.
3. Stop if unmounted.
4. Set `picking = true`.
5. Run `pickSpreadsheet(token, signal)`.
6. Set `picking = false`.
7. On a pick, call `inspect`.

Every failure path clears `picking` and `busy` and keeps the dialog usable for retry. On unmount, an identity change
included, the hook aborts, which disposes any open Picker.

`chooseTab()` is moved from `SheetPickStep` unchanged.

**4.3 `src/components/settings/google-sheets/SheetPickStep.tsx`**

It becomes presentational: it takes the hook's values and callbacks. The markup, the Tailwind classes and the "not
available yet" notice are unchanged. The button reads "Opening Google…" while the Picker is being prepared.

**4.4 `src/components/settings/google-sheets/AddSheetDialog.tsx`** (about 8 lines)
- `<Dialog open={!pick.picking}>`.
- `onOpenChange` also ignores closes while `picking`. This covers the closing animation, while the outgoing overlay
  still listens.
- `onCloseAutoFocus` is prevented while picking, so focus is not pulled back onto the page under the Picker.
- `SheetPickStep` receives the hook's values.

The map, preview, save, activate, edit, `config_version` and Zod (`sourceDraftSchema`) paths are untouched.

**4.5 Error copy.** These are new codes; the existing `SheetsApiError` copy is unchanged.

| Code | Message |
|---|---|
| `load_failed`, `load_timeout` | "Couldn't load Google's file picker. Check your connection or allow this site in blockers, then try again." |
| `picker_error` | "Google couldn't open the file picker. Try again. If it keeps happening, tell your admin." |
| any other error | existing "Couldn't open Google. Try again." |

The console gets `console.warn("[google-sheets] picker", code)`: the code only, never the token or the callback
payload. This is so a key or referrer problem is diagnosable in production.

**4.6 Not changed.**
- Inspected and left unchanged:
  - `GoogleSheetsSettings.tsx`: an identity change already unmounts the dialog, and the hook's abort disposes the
    Picker.
  - `api.ts`;
  - all four Edge Functions.
- OAuth stays as it is: scopes `openid email drive.file`, PKCE, state, the Vault refresh token, the Picker-token
  re-check and saved connections.
- No change to database behavior, RLS, permissions or `organization_id` scoping.
- No migration, no new dependency, and no new Supabase query (so no `.maybeSingle()` case).
- No mock data in production paths.

**Alternatives rejected:**
- Forcing `pointer-events` on Google's DOM and shielding focus/pointer events in the capture phase. It depends on
  Google's markup and Radix listener internals, and needs inline styles.
- Making the whole dialog non-modal. It changes the dialog's look and dismissal for every step.
- A session timeout on the open Picker. It would close a Picker the user is still browsing.

### 5. Files to touch (after approval)

| File | Change |
|---|---|
| `src/lib/google-sheets/picker.ts` | ERROR/CANCEL/PICKED settle once, `dispose`, abort, bounded retry-safe loader, LIST mode, `PickerError`, `preparePicker` |
| `src/components/settings/google-sheets/useSheetPick.ts` (new) | Pick flow state outside the dialog content |
| `src/components/settings/google-sheets/SheetPickStep.tsx` | Presentational; error copy |
| `src/components/settings/google-sheets/AddSheetDialog.tsx` | Close the dialog while picking; guards |
| `src/lib/google-sheets/__tests__/picker.test.ts` (new) | PICKED/CANCEL/ERROR/abort each settle once and dispose; LIST mode; load error/timeout and retry |
| `src/components/settings/google-sheets/__tests__/googleSheetsUi.test.tsx` | Update the token test to the new API. Add: dialog hidden while picking, then reopened with tabs and `inspect` called; ERROR shows copy and a retry mints a new token; unmount aborts the Picker |
| `scripts/tests/google-sheets-ui/verify.mjs` | DOM-faithful Picker stub (body-level overlay, real click); assert it is clickable and `inspect` runs |
| `AGENT_RULES.md` | One rule under the Google Sheets invariant: never open the Picker over a mounted modal Radix layer; every Picker outcome must settle and dispose |
| `WORK_LOG.md`, `implementation_plan.md` | Records |

### 6. Verification
- `npx vitest run src/lib/google-sheets src/components/settings/google-sheets`
- `npx tsc --noEmit`
- ESLint on the changed files.
- `npm run build`.
- `verify.mjs` at 1440 and 390 px, plus this session's reproduction, which must now show the Picker clickable,
  `inspect` called and the draft saved.
- **After a separately approved release:** Chris runs the real Google test on `www.fflagent.com` with DevTools open:
  pick, choose a tab, map, preview, Enable, then check that `google_sheets_sources` gains the row.
  - If `[google-sheets] picker picker_error` appears, check these in the Cloud console:
    - the key's HTTP referrers;
    - the key's API restriction (Google Picker API);
    - that the Picker API is enabled;
    - that `VITE_GOOGLE_CLOUD_PROJECT_NUMBER` is the project number of the OAuth client's project.
  - If `inspect` returns `access_lost`, it points to an appId/project mismatch, because `drive.file` grants the
    picked file to the appId's project.

### 7. Gates
- Implementation starts only on Chris's explicit approval of this plan.
- Merge to main and any Vercel deploy each need separate approval.
- This is a frontend-only change. Rollback is a Vercel revert to the current production deployment.

### 8. Implementation record (2026-10-24, after approval)

**Approval additions, and how each was met**
1. **Release proven before the Picker shows.** `waitForModalRelease` (`useSheetPick.ts`) waits for verified DOM
   conditions, not a React state change:
   - the dialog content node is unmounted;
   - `body.style.pointerEvents` is not `none`;
   - no `[data-radix-focus-guard]` remains;
   - then one 0 ms tick, because FocusScope finishes its teardown in a 0 ms timer.

   It is bounded at 3 s and otherwise fails with `page_busy`.
   - Removing the wait made the real-browser harness fail: the Picker opened during the dialog's 150 ms exit
     animation, and the first click hit the closing overlay.
2. **Interactivity.** The harness clicks inside the Picker iframe at screen coordinates, checks that
   `elementFromPoint` hits the Picker, and types into a search box inside it. It covers select, cancel and Google error.
3. **Full flow.** In the harness at 1440 and 390 px: Add sheet → Choose → Cancel → Choose (Google error) →
   Choose (retry) → type in the Picker → Select → tab → mapping → Preview → Enable.
4. **Nothing left behind.**
   - Every Picker outcome settles once and disposes.
   - Each attempt mints a fresh token, and no token is ever stored.
   - An identity change aborts an open Picker, and its late pick is dropped (Vitest).
   - The loader timeout and retry are covered in `picker.test.ts`.

**Deviations from §4**
- **No extra close guard.** §4.4's extra `onOpenChange` guard while picking was not added. Radix's controlled state
  calls `onOpenChange` only when the value changes (`react-use-controllable-state` 1.2.2), so while `open={false}` no
  dismissal can reach it.
  - This was verified in the browser: a click on the closing overlay leaves the flow intact with or without the guard.
- **No `onCloseAutoFocus` handler.** Radix's modal Dialog already prevents close auto-focus, and it has no trigger to
  focus here.
- **Added beyond §4:** a `page_busy` error code, and the "Opening Google…" button label.

---

## 2026-10-24 — APPROVED; PR 1 MERGED (#488), M3 HISTORY RECORDED (`20261024045812`), PR 2 BUILT (see the PR 2 entry, newer): Hierarchy Stabilization closeout — record the already-executed M3 in migration history (history only), release record, final acceptance

**Status update.**
- PR 1 merged as `0f3b00f`.
- M3 was recorded history-only in run `40115718668`.
- PR 2, the release record, is built and awaits review: see the PR 2 entry (newer).
- The rest of this section is the plan as approved.

**Original status.** M3 ran exactly once, through the Supabase SQL Editor, at **2026-10-24 04:58:12 UTC**. It was
then NOT recorded in `supabase_migrations.schema_migrations`. **M3 must never run again.**

**Approval (Chris, 2026-10-24): "APPROVE PLAN — Gate 2c closeout preparation only".** His conditions:
1. Reuse `google-sheets-production`, provided its required reviewer, main-only restriction and disabled administrator
   bypass are verified.
   - This container cannot read the environment API (proxy 403). The protections were last browser-verified
     2026-10-22.
   - So PR 1 adds a secret-free **environment guard**. It runs in PR 1's CI and again as job 1 of every dispatch.
     It fails closed unless the reviewer is exactly `cgarness`, deployments come from `main` only, and
     `can_admins_bypass` is false.
2. Confirm Supabase "Deploy to production" is OFF before either merge.
   - Corroborated: the integration's `main` row has `git_branch: ""`, unchanged since 2026-08-25.
   - Direct confirmation needs the signed-in dashboard.
3. Use Chris's actual pre-apply forensic records in `verification.md` (done, §13.2).
4. Build and test PR 1 only.
5. Do not merge PR 1 and do not record history without separate approval of those exact actions.

**PR 1 scope as built.** It is §F's PR 1, plus the documentation Chris asked for:
- `verification.md` §13 and the §12 header;
- the hierarchy plan's status lines (rev 7);
- the AGENT_RULES status lines that said "M3 NOT APPLIED";
- `hierarchy-stabilization.yml`, which gains two jobs: `history-runner` (the runner test with the real CLI) and
  `environment-guard` (live and read-only).

No migration file moves in PR 1.

### A. Read-only findings (this session, 2026-10-24 05:02–05:16 UTC)

| Check | Result |
|---|---|
| `main` | `c2e4262` (#487) = this branch's base. No open PR touches the hierarchy files |
| History | 345 rows, head `20261023232435`, version-list md5 `0508849b…`. No row at `20261024045812`, none dated `20261024…`, none named `hierarchy_path_repair`. M1 and M2 rows unchanged (1 statement each, `5d99c923…` / `7f2c61db…`) |
| `hierarchy_consistency()` | 16 profiles, 11 edges, 15/15 pairs, 0 missing / extra / stale / NULL / self-parent / cross-org / unreachable |
| Four reviewed rows | All match the canonical path (depth 3). The id fingerprint `ddc1f53f…` and the target fingerprint `7daae418…` both hold, so the stored paths are exactly the reviewed targets |
| Single execution | Exactly 4 profiles carry `updated_at = 2026-10-24 04:58:12.87362+00` (one transaction). No profile has been updated since |
| Team Leader `f809493e` | `recognised_now 3` = upline walk 3 (`4ef505e0,89f2e994,e5c4ee04`) |
| M1+M2 post-image (P2) | 49 lines, `f01ab348…`, unchanged |
| Claim side write (P5b after) | All four users have both keys, and they match their profiles. `5f952f0d` gained them, as plan §6.3 predicted |
| Postgres logs 04:50–05:05 | Only cron and checkpoint lines. The SQL Editor's DO block and NOTICEs are not logged (`log_statement = ddl`) |
| Vercel | `agentflow` `dpl_FbV9qLDtaXvXxRY33SexSJ3zhmXp` and `agentflow-life-insure` `dpl_3LghZLdG2stk2hBmZQ9FcmucDvqg` are both READY, production, at `c2e4262` |
| Container | No Supabase credentials. It cannot run the CLI against production, by design |

**Older discrepancies (not touched, not claimed).**
- 12 top-level repo files have no history row: the baseline, 5 SMS files, and 6 UV files that production recorded under
  restamped versions.
- 15 production versions after the baseline have no top-level file.
- None of these is a hierarchy migration. This closeout neither reconciles them nor depends on them.

### B. Version: `20261024045812`

- It is the actual execution second (04:58:12 UTC).
- It is unique: no such row exists.
- It sorts after M2 and after the current head.
- It follows the M1 and M2 rule: the repository file takes the production-recorded version.

### C. Mechanism: Supabase's official `supabase migration repair`

The command is `supabase migration repair 20261024045812 --status applied`, run with the CLI pinned to **2.121.0**
(release checksum `4b481189…`).

**Rehearsal on a loopback PostgreSQL 16.15 copy of the history table.** The copy had the same columns and constraints,
the same 345 versions and names, and M1/M2 with their real bytes, with `log_statement = all`.

The CLI sent exactly these statements:
1. `SELECT 1`
2. a check that the history table has its three columns
3. `BEGIN`
4. one parameterized `INSERT INTO supabase_migrations.schema_migrations(version, name, statements) VALUES($1,$2,$3)
   ON CONFLICT (version) DO UPDATE SET name, statements`
5. `COMMIT`

What that proves:
- **M3's SQL is only a text parameter. It is never executed.** No DDL and no other table is touched.
- **The recorded row:** `20261024045812 / hierarchy_path_repair`, with **4 statements**. The CLI splits the file on
  the client, so the digest of the concatenated statements is
  `80b363c573d9d2028aedc2dd8def58b0c8b50f99db3ff1872138b5ffa29c0af0`, not the file's `2da22c6f…`. The Sheets
  precedent shows the same effect: 81 statements, digest ≠ file SHA. `created_by`, `idempotency_key` and `rollback`
  stay NULL.
- **Effect on the history:** 346 rows, version-list md5 `835868a6…`. The other 345 rows are byte-identical
  (full-row md5 `61d1fd6a…` before and after).
- **Determinism:** a second recording gives the same 4 statements and digest. A minimal temporary workdir holding only a
  byte copy of M3 gives the same result.
- **The inverse** (`--status reverted`) sends only `DELETE … WHERE version = ANY('{20261024045812}')`, and it restores
  the exact full-row before-image.

**How it runs: a protected GitHub workflow, as in the proven Sheets `record-history` stage** (run `39811684469`,
2026-10-22, same CLI, same session-pooler `--db-url` path).
- The workflow is dispatch-only and runs on `main` only, in an environment that requires Chris's review. It never
  prints a secret.
- It verifies `pending/20261023210200_hierarchy_path_repair.sql` by SHA-256. It copies those bytes to a temporary
  workdir as `supabase/migrations/20261024045812_hierarchy_path_repair.sql` and repairs from there.
- So `main` never carries an unrecorded top-level M3. That removes any dependency on the Supabase GitHub integration's
  "Deploy to production" setting. The setting is believed OFF but is unreadable from here.
- The workflow never runs `db push`, `migration up`, `psql -f` or M3's SQL.

**Rejected alternatives.**
- **MCP `apply_migration`:** it executes the SQL (M3 would run again) and assigns its own version.
- **`execute_sql` INSERT into the history table:** ad-hoc production SQL (forbidden pattern), not the supported
  mechanism.
- **`supabase db push`:** it would try the 12 unrecorded files, the baseline included.
- **Management API:** no history-only endpoint was verified.
- **Fallback, only if Chris prefers:** Chris runs the same CLI command locally against the linked project, from a
  checkout of `main` that holds the same byte copy.

### D. The exact history-only operation that needs Chris's separate approval

**"Approve M3 history record `20261024045812`".** It means: dispatch `Hierarchy M3 history record` on `main` with stage
`record-history`, and Chris approves its environment review.

The runner first passes read-only gates (`default_transaction_read_only = on`):
- source and file SHA-256;
- pinned CLI and its flags;
- session-pooler identity and TLS;
- history = 345 / `20261023232435`, with no M3 row by version or name;
- the hierarchy invariants above;
- the four rows' stored paths equal the reviewed targets (`7daae418…`).

It then runs exactly:

```
supabase migration repair 20261024045812 --status applied --db-url <protected session-pooler URL>
```

That inserts one row into `supabase_migrations.schema_migrations` and nothing else.

Read-back inside the same run:
- 346 rows, head `20261024045812`;
- the row's name, 4 statements and `80b363c5…`;
- the other 345 rows byte-identical to the before-image;
- a digest of `profiles(id, upline_id, hierarchy_path, updated_at)` unchanged;
- the invariants unchanged.

| Invariant #28 element | Value |
|---|---|
| Bounded target | One history row |
| Data effect | None |
| Recovery | `supabase migration repair 20261024045812 --status reverted`, a separate approval. It deletes only that row, as rehearsed |
| Failure | No automatic retry. Stop, verify independently with the MCP read-only, report |

### E. Sequence and approvals (Chris clicks at most four times)

1. **Approve this plan.** Includes the environment choice:
   - **(recommended)** reuse the existing protected `google-sheets-production` environment. It already has
     `SUPABASE_DB_PASSWORD` and `SUPABASE_POOLER_HOST`, a required reviewer and the main-only rule, so it needs no
     setup.
   - **or** create `hierarchy-production` with those two secrets.
2. **PR 1, the runner** (this branch). It adds the workflow, the runner, its test and a CI job, plus this plan.
   - Checks before review: CI green, the runner test green, `npx tsc --noEmit`.
   - Chris merges, or authorizes me to merge.
3. **The history record** (§D). I dispatch it, or Chris does. Chris approves the environment. I verify read-only with
   the MCP.
4. **PR 2, the closeout.** The branch restarts from `main` after PR 1 merges, under the same branch name, per the
   merged-PR rule. Chris approves the merge.

### F. Files to change

**PR 1, runner.**
1. `.github/workflows/hierarchy-m3-history.yml` (new). Dispatch-only, inputs `stage` (`check` | `record-history`)
   and `confirm`.
   - Runs on `main` only; `environment` per E1.
   - Pinned `actions/checkout` and `supabase/setup-cli` SHAs (as in the Sheets runner), CLI `2.121.0`.
   - Uses only the two DB secrets. Its own concurrency group.
2. `scripts/hierarchy_m3_history_record.py` (new), the runner. Gates, state machine and read-back as in §D.
   - States: `before` → `recorded`; anything else stops.
   - `check` is read-only in both states. `record-history` requires `before`.
   - Production constants are fixed in code. No environment override reaches the production path.
3. `scripts/tests/hierarchy_m3_history_record_test.py` (new). Runs on a loopback PostgreSQL with the real pinned CLI and
   a synthetic history and hierarchy stub. It covers:
   - a read-only `check` that leaves the database unchanged;
   - the successful record, with the exact row and the other rows unchanged;
   - a second record refused;
   - `check` passing in the recorded state;
   - refusals before any write: wrong ref, wrong confirm, wrong file SHA, moved head, an M3 row present under another
     version, stale rows, a fingerprint mismatch, a non-pooler host;
   - a fake CLI that writes an extra row, which the read-back catches;
   - YAML assertions: environment, main-only, pinned versions, no `db push`.
4. `.github/workflows/hierarchy-stabilization.yml`: a third job, `history-runner` (PostgreSQL 17.6 on loopback plus
   CLI 2.121.0), and path filters for the new files.
5. `implementation_plan.md` (this section) and a `WORK_LOG.md` entry.

**PR 2, closeout.** Written after the record, with the actual run and read-back.
1. `git mv supabase/migrations/pending/20261023210200_hierarchy_path_repair.sql
   supabase/migrations/20261024045812_hierarchy_path_repair.sql`. The bytes stay the same (`2da22c6f…`).
2. `git mv` the rollback stub to `rollback/20261024045812_hierarchy_path_repair.rollback.sql`. Only its header comment
   changes, as for M2: the applied file's own "Rollback:" comment keeps naming the authored path.
3. `scripts/hierarchy_test_state.sh`: `HS_M3` and `HS_R3` paths, and the state comments.
4. `scripts/run_hierarchy_stabilization_tests.sh`, static stage:
   - replace the "M3 stays in `pending/`" checks with `pin_applied M3 20261024045812 2da22c6f…`;
   - fail if any hierarchy migration remains in `pending/`;
   - pin the recorded shape (4 statements, `80b363c5…`) as a documented constant;
   - the runner test reproduces that shape with the pinned CLI.
5. `scripts/hierarchy_m3_history_record.py`: the source path becomes the top-level file. `record-history` keeps
   refusing in the recorded state.
6. `.github/workflows/hierarchy-stabilization.yml`: path filters and comment (no `pending/` hierarchy entries). Drop
   the live `environment-guard` CI job once the record is done (unrelated PRs should not depend on live settings).
7. `docs/plans/2026-10-23-hierarchy-stabilization/verification.md`: extend §13 (written in PR 1 with Chris's actual
   pre-apply records) with the run ID, the history read-back and the moved file.
8. `docs/plans/2026-10-23-hierarchy-stabilization/implementation_plan.md`: rev 8, history recorded.
9. `AGENT_RULES.md`: the status lines say "recorded". The CLI-repair integrity rule is already added in PR 1.
10. `implementation_plan.md` (status) and `WORK_LOG.md`, a new top entry.

There is no frontend, Edge Function, A2P, commissions, telephony, RLS or schema change.

### G. Verification

- **Before each PR:** `npx tsc --noEmit`; the full hierarchy runner with PostgREST 12.2.3 (current pinned counts:
  2750 PASS lines, forged 336, compatibility 190); the runner test; the focused hierarchy Vitest suites; `git diff
  --check`.
- **Also in PR 2:** mutation checks of the new static pins (M3 changed byte, M3 left in `pending/`, M3 at the old
  version, missing rollback).
- **After the record:** MCP read-only P1 (history row), P3, P4, P6, P2, and security advisors (expected unchanged: 52
  / 134 / 21).

### H. Task C: final acceptance

- **Read-only now:**
  - Vercel READY, production at the merged SHAs;
  - production authorization state (P3, P6, policies and guards via P2).
- **Needs approval (A5):** read-only RLS simulation in `BEGIN READ ONLY … ROLLBACK` transactions, as `authenticated`
  with the JWT claims of Admin `ecf2bb91`, Team Leader `f809493e` and Agent `4ef505e0`. Output is counts only: leads,
  clients, calls and profiles visible, plus `is_ancestor_of` results. No data leaves the database, nothing is written,
  and nobody signs in.
- **Live browser acceptance needs real sign-ins**, which I do not have. These stay OUTSTANDING and are never marked
  passed:
  - **Team Leader:** Contacts Team scope shows `4ef505e0`/`e5c4ee04` leads and clients. Lead edit works. Delete is
    hidden or refused without the Contacts delete toggle. Downline calls are visible, and only "flag for coaching" and
    notes can change. Profile view works, with no `commission_level` edit.
  - **Agent:** sees only their own book.
  - **Admin:** the full organization is unchanged; User Management shows the hierarchy tree.
  - None of these tests may change real data. Any write test needs synthetic accounts, which is a separate approval.
- Monitor `f809493e`'s first sessions (§12 step 4).
- Residual: `89f2e994` (Deleted, not banned) — whether to revoke its session stays Chris's separate decision
  (plan §4).

### I. Not claimed

- No reconciliation of the older history discrepancies.
- No second execution of M3.
- No `db push`.
- No change to application data.
- The authenticated browser tests are not passed until someone with the accounts runs them.

---

## 2026-10-23 — GATES 2a, 3 AND 2b RELEASED (M1 `20261023210027`, frontend `89e452c`, M2 `20261023232435`); Gate 2b release record on a draft PR; M3 (Gate 2c) awaiting separate approval: Hierarchy Stabilization — upline_id authoritative, repaired paths, safe Team Leader authority

**Gate 3 (released).** PR #485 merged as `89e452c`. Both Vercel production projects are READY at that SHA with the
production aliases on them, and the database was unchanged by the merge (verified read-only at 23:05–23:11 UTC).

**Gate 2b (released).** Chris had M2 applied and verified through a separate session.
- Recorded as `20261023232435 / hierarchy_integrity` with SHA-256 `7f2c61db…`, which equals the repository bytes.
- This session ran no backend command this round.

**Gate 2b release record (draft PR, this branch restarted from `main` `89e452c`).**
- M2 and its rollback are renamed from `pending/20261023210100_…` / `rollback/20261023210100_…` to
  `20261023232435_…`, with the forward bytes
  unchanged.
- References are updated. The runner pins M1 and M2 (recorded version and SHA-256, no copy in `pending/`), and fails
  if M3 leaves `pending/`.
- The docs are updated. No frontend, workflow-logic or other migration change.

**Gate 2c (M3, fingerprint-bound four-row repair) is NOT applied.** It needs Chris's separate approval with
`#APPROVE_RLS_CHANGE` and the invariant #28 elements. The readiness package is `verification.md` §12.

---

**Gate 2a / Gate 3 preparation record (superseded status):**


**Gate 2a (released).** Chris had M1 applied and verified in production through a separate (ChatGPT) session.
- Recorded as `20261023210027 / hierarchy_authorization_boundaries`: 1 statement with SHA-256 `5d99c923…`, byte-identical
  to the repository file.
- This session re-read production read-only. The post-image equals the reviewed S1 state (plan §G3, `verification.md`
  §9–§10).
- Data is unchanged (4 stale paths, both fingerprints).
- M2 and M3 are NOT applied.

**Gate 3 preparation (this branch).**
- The M1 forward and rollback files are renamed to `20261023210027_…`, with the forward bytes unchanged.
- References are updated, and M2's refusal message is re-pinned.
- The runner pins M1's applied version and SHA-256, and fails if M2 or M3 leaves `pending/`.
- The docs are updated. No frontend, workflow or other migration change.
- **Needs before the merge:** Chris's explicit Gate 3 approval; Supabase "Deploy to production" confirmed OFF by Chris;
  CI green at the head; the read-only preflight in `verification.md` §10.

---

**Gate 1 record (2026-10-23, superseded status):**

**Status:** Gate 1 approved by Chris (D1–D15 defaults; corrections R1 database-authoritative roles and R2 release
order), built, independently security-reviewed (21 confirmed findings: 18 fixed and re-verified, 3 documented) and
verified. Full plan rev 4 and evidence: `docs/plans/2026-10-23-hierarchy-stabilization/` (`implementation_plan.md`
§B, `verification.md`). Production was only read. Branch `claude/intelligent-lamport-r6hnx7` from `main` `f03af3b`.

**Baseline:** 16 profiles; 11 upline edges, 4 unrecognised by `is_ancestor_of`; 6 of 15 expected pairs missing; 4 stale
paths (id fingerprint `ddc1f53f…`, target fingerprint `7daae418…`); no cross-org edges, missing parents or cycles.

**Root cause:** `update_hierarchy_path()` built the path from the stored row; the cascade refreshed direct children
only; no structural guards; stale paths fail open; any save listing `upline_id` silently activated TL branches.

**Built:** M1 (authorization boundaries: database-authoritative, caller-bound, same-org `is_ancestor_of`; tasks TL
policy via `is_ancestor_of`; TL contact deletes need the toggle; call deletes/edits limited; `commission_level` guard;
contact tenancy guard; path-function and anon revokes); M2 in `pending/` (derivation from `NEW.upline_id`, subtree
cascade, no-op saves inert, self/cycle/cross-org/depth-32 guards, invitation guard, READ COMMITTED only, lock, index,
consistency); M3 in `pending/` (repairs only the reviewed four rows, both fingerprints required); rollbacks; harness
with RLS, RPC, PostgREST forged/stale-token and frontend-compatibility stages; CI on PostgreSQL 17.6; frontend F1–F12
plus review fixes.

**Verification:** runner 2747 PASS (forged 336/336; compatibility 27 cases × 7 states); 18 existing SQL suites pass;
Vitest 6531 passed (1 pre-existing failure identical on `main`); tsc clean; strict 80 vs 84 errors; build OK.

**Gates (each needs its own approval):** 1 ✅ → 2a M1 (`#APPROVE_RLS_CHANGE`) → 3 frontend → 2b M2 → 2c M3
(`#APPROVE_RLS_CHANGE` + invariant #28), gated on the compatibility suite. Rollback: M1/M2 restore verbatim preimages
(revokes kept); M3 recovery is operational. PostgreSQL 17.6 CI passed on the draft PR (run 39988839376, 2747 PASS
lines). Gate 2a was then released (above).

---

## 2026-10-23 — RELEASED: PR #483 reconciliation with main `93abbe4` and production release (approved by Chris)

**Outcome:** merged as `f03af3b` (squash, expected head `0755d04`, identical tree). Production deployments `dpl_2jZdD2y5yqBmEqoEdLEhVc64GC32` (www.fflagent.com) and `dpl_DjXc7rCALMZZLbu367FDeFHUa3cP` are READY, and www serves the new entry. Evidence and limits are in the newest WORK_LOG entry.

**Authorization:** Chris approved completing PR #483: reconcile with main, verify, merge with the repository's squash strategy, and confirm the production Vercel deployment. No production database change, migration, RLS change, backend deployment or real lead mutation is authorized.

**Reconciliation (within the approved scope):**
- Main moved from `f548b59` to `93abbe4`, which is #479, carrier selection in Record Policy and Add/Edit Client.
- #479 touches none of this PR's source files. The only overlap is `AGENT_RULES.md` (auto-merged) and the newest-first insertions in `WORK_LOG.md` and this file. Those conflicted, and both entries are kept, the 2026-10-23 entry above the 2026-10-22 ones.
- Checked by diffing the merged files against both parents: no line is removed from either side.
- #479's carrier isolation rule (each load renewed on open, never showing a previous open's list) was compared with `useAddToCampaignOptions`. The campaign hook clears its result when closed and masks any other `org:user` result at render.
- A hook-level every-render guard test is added for reopen and identity switch. It is verification only and changes no behaviour. If it exposed a defect, the fix would stay inside the hook.

**Files touched by the reconciliation:**
- `WORK_LOG.md` and `implementation_plan.md` (conflict resolution, then the closeout entry).
- New `src/hooks/__tests__/useAddToCampaignOptions.test.tsx`.
- No other source change unless that test exposes a defect.

**Release steps:**
1. Locally on the merged head: `npx tsc --noEmit`, `npx tsc -p tsconfig.app.json` compared with main, the focused Vitest suites plus the full suite compared with main, ESLint on touched files, `npm run build` and `git diff --check`.
2. Push the merge commit (no force-push, never to main). Confirm PR #483 is mergeable, its exact-head checks are green and the Vercel preview is Ready.
3. Mark the PR ready and squash-merge with an expected-head guard.
4. Verify that the production Vercel deployment for the merge commit is Ready and that `www.fflagent.com` serves it.
5. Run non-destructive smoke checks only: HTTP status, the served bundle containing the new picker states, and runtime errors.
6. Write the newest-first Work Log closeout with the merge SHA and deployment id.

**Stop conditions:** a failing required check, a non-Ready preview or production deployment, or any gate that cannot be verified. Any of these is reported as a blocker; completion is not claimed.

---

## 2026-10-23 — BUGFIX (APPROVED and IMPLEMENTED on branch; PR for review; NOT merged, NOT deployed): Add to Campaign hides eligible Personal and Team campaigns

**Approval (2026-10-23):** Chris approved this plan with D1 = Option A (preserve campaign visibility and the existing server-side permissions) and D2 = include accurate "Already in Campaign" messaging. The approval covers implementation, testing and PR preparation only. It does not cover a merge to main, a deployment, or any production database change. Results are in the newest WORK_LOG entry.

**Original status (plan):** Plan only. No source file changed, no backend or production command run, no migration. Branch `claude/fervent-planck-hkun67` at main `f548b59`. The latest Work Log entries (Google Sheets D/E, Commissions sidebar, Leaderboard #475, Lead → Client #476) do not touch this modal, the campaign scope helper or the attachment RPC, so there is no conflicting work.

### Root cause (confirmed in source)

- `src/components/contacts/AddToCampaignModal.tsx:62-73` maps each `campaigns` row to the camelCase `Campaign` UI shape. The mapper drops `user_id` and renames `assigned_agent_ids` to `assignedAgentIds`. Line 78 then passes `mapped as any` to `filterCampaignsForManagement`.
- `src/lib/campaign-assignee-scope.ts:51-69` reads `c.user_id` (Personal owner) and `c.assigned_agent_ids` (Team participants). On the mapped objects both are `undefined`, and the `as any` cast hid that type mismatch.
- **Effect by role:**

  | Role | Before the fix |
  |---|---|
  | Agent | Sees Open Pool only. Own Personal and assigned Team campaigns are hidden (the reported bug). |
  | Team Leader | Own Personal campaigns are hidden too; Team campaigns still show through `viewAll`. |
  | Super Admin whose role is not Admin or Team Leader | Loses Team campaigns they participate in. |
  | Admin | Unaffected (`isAdmin` and `viewAll`). |

- The database is not the cause. The baseline RLS `campaigns_select` already returns same-org Open Pool, own Personal (`user_id = auth.uid()`) and Team rows where `auth.uid()` is in `assigned_agent_ids`. The rows reach the browser and are discarded client-side, so no RLS or migration change is needed.
- The same modal serves the Contacts bulk "Add to Campaign" action (`Contacts.tsx:3475`), so this fixes both entry points.

### Other defects found in the same component

1. The campaign search text survives a close and reopen: the reset effect at lines 35-42 does not clear `searchQuery`.
2. A load failure shows a toast and then falls through to "No active campaigns found". An error looks the same as an empty result.
3. A missing organization still sends `.eq("organization_id", null)` and renders as empty. It should not send a read at all.
4. There is no stale-response guard. The fetch effect re-runs when org, user or role changes, and an older in-flight response can resolve last and overwrite current results. The previous identity's list also stays on screen while the new one loads.
5. The selection deliberately survives an identity change (comment at line 33). That means a campaign id from the previous org or user remains submittable.
6. A lead already in the campaign is reported as "not eligible". The RPC returns `skipped_already_present`, but `addLeadsToCampaignBatched` collapses every skip into one `skipped` count.
7. A server refusal shows the raw Postgres text, for example `not authorized for campaign <uuid>`.

### Server-side facts this plan relies on (applied migrations; read in the repo, not re-read live)

- `public.add_leads_to_campaign` first resolves the actor through `private.campaign_actor()` (profiles role, Active status, org). It then loads the org-scoped campaign, checks `private.can_administer_campaign`, and calls `private.attach_leads_to_campaign_core`. The core authorizes each lead with `can_authorize_campaign_lead` and checks type compatibility. Inserts use `INSERT … ON CONFLICT DO NOTHING` on the partial unique `(campaign_id, lead_id)` index, so existing membership never duplicates. **This stays the authority and is not changed.**
- `can_administer_campaign`, as applied in `20261002184954` (recorded as applied, WORK_LOG line 4184), allows only:
  - the owner, for every campaign type;
  - Admin or Super Admin;
  - a Team Leader through `is_ancestor_of`, which currently fails closed;
  - a listed Team participant.

  **Open Pool attachment is therefore no longer org-wide.** This closed the September 24 High finding.
- The server does not check `campaigns.status`. Keeping Completed campaigns out of attachment depends on the UI's `status = 'Active'` read. This plan keeps that read and adds a second filter, but adds no server status check, since that would need a migration.

### Decision D1: picker visibility versus server attach authority (default: Option A)

Under the current server rules, some campaigns the picker shows will be refused on Add: an Open Pool campaign the Agent does not own, and a non-participant Team campaign shown to a Team Leader through `viewAll`.

- **Option A (recommended; matches the brief).** Restore the management scope exactly. Open Pool stays visible org-wide, and Admin / Team Leader `viewAll` behaviour is unchanged. The server stays authoritative, and a `42501` refusal shows "You don't have permission to add leads to this campaign." instead of the raw text. Open Pool behaviour is identical to today's.
- **Option B.** Make the picker mirror the server's attach authority (owner, Admin/Super Admin, Team participant). Agents would stop seeing Open Pool campaigns they do not own, and Team Leaders would lose non-participant Team campaigns. That contradicts "Preserve Open Pool organization visibility" and the Team Leader privileges in the brief, so it should be a separate follow-up if wanted.

Approving the plan as written means Option A.

### Decision D2: report "already in this campaign" (default: include)

Add an additive `alreadyPresent` count, read from `skipped_already_present`, to `addLeadsToCampaignBatched`. The modal then says "Already in <campaign>" when every requested lead was already a member. `ImportLeadsModal` and `Contacts` only destructure `added` and `skipped`, so nothing else changes. One existing `toEqual` assertion in `campaignLeadsBatch.test.ts` gains the new field.

### Implementation (after approval)

1. **NEW `src/components/contacts/addToCampaignOptions.ts`** (pure, about 70 lines)
   - `ADD_TO_CAMPAIGN_COLUMNS`: an explicit column list (`id, name, type, status, user_id, assigned_agent_ids, total_leads`) instead of `*`.
   - `AddToCampaignRow`: a `Pick<Tables<"campaigns">, …>` type for the raw database record.
   - `AddToCampaignOption`: the UI type `{ id, name, type, totalLeads }`.
   - `managementRoleFor(profile)`: exactly today's inputs, `isAdmin = role === "Admin"`, `isSuperAdmin`, `viewAll = Admin || Team Leader`.
   - `selectAddToCampaignOptions(rows, userId, role)`: keeps `status === "Active"` as a second filter, applies `filterCampaignsForManagement` to the **raw rows**, then maps. No `as any`.
   - `addToCampaignSubmitSchema` (Zod): `{ campaignId: non-empty string, leadIds: non-empty string[] }`.
   - `attachErrorMessage(err)`: `42501` gives the permission message; anything else keeps the existing "Failed to add contacts: …".
2. **NEW `src/hooks/useAddToCampaignOptions.ts`** (about 60 lines)
   - Reads only when `open` and both the org and the user are known. A missing identity gives `unavailable` and sends no unscoped read.
   - Each read gets an `AbortController`. The effect cleanup aborts it on close, on org or user change, and on unmount, and a late result is discarded.
   - The returned state carries its `org:user` key. A key that does not match the current identity is **masked as `loading` during render**, so another identity's rows are never painted, not even for one frame.
   - Closing resets the state, so every open starts with a fresh read and its own loading state.
   - Role filtering runs at render through `useMemo`. A filtered set is never stored, which mirrors the Campaigns-table invariant.
   - Returns `{ status: "loading" | "error" | "unavailable" | "ready", options, retry }`.
3. **NEW `src/components/contacts/AddToCampaignExistingList.tsx`** (about 70 lines, Tailwind only, minimal copy)
   - Holds the search input and the list body.
   - Separate states: loading (spinner, `aria-busy`), error ("Campaigns couldn't be loaded." plus a Retry button), unavailable, empty ("No active campaigns available."), no search match, and the list.
4. **EDIT `src/components/contacts/AddToCampaignModal.tsx`**
   - Remove the inline fetch, the mapper and both `as any` casts; use the hook and the list component.
   - Add `setSearchQuery("")` to the open-reset effect.
   - Resolve `selectedCampaign` from the **current ready options only**, and disable Add unless it resolves. A selection from a previous identity can no longer submit, while the existing "identity change does not wipe the selection" behaviour is kept.
   - `handleAdd` validates with the Zod schema, maps errors with `attachErrorMessage`, and uses the D2 wording.
   - The Create New tab is unchanged.
   - Expected size is about 250 lines, down from 334. Getting under 200 would mean moving the untouched Create New tab, which is not proposed for a surgical fix.
5. **EDIT `src/lib/supabase-campaign-leads.ts`** (D2): sum `skipped_already_present ?? 0` into `alreadyPresent`.
6. **Tests**
   - **NEW `src/components/contacts/__tests__/addToCampaignOptions.test.ts`** covers the role matrix on raw rows:
     - Agent: sees own Personal, assigned Team and Open Pool; does not see another agent's Personal or a non-participant Team campaign.
     - Team Leader: sees own Personal (regression) and every Team campaign; does not see another agent's Personal.
     - Admin and Super Admin: unchanged.
     - Completed and Paused rows are excluded; a JSON-string `assigned_agent_ids` is handled.
     - Error mapping is covered.
   - **NEW `src/components/contacts/__tests__/addToCampaignModal.test.tsx`** renders the real modal with a mocked Supabase chain and covers:
     - **The reported Agent regression.** This test fails on the current code.
     - The read is scoped to the org with `status = 'Active'` and explicit columns.
     - A load error shows Retry, not the empty text.
     - Reopening clears the search.
     - An org A response that resolves after a switch to org B is never shown; the same for a user switch.
     - A missing org sends no read.
     - A selection from the previous identity cannot submit.
     - Add sends exactly the chosen campaign and lead ids.
     - The already-present wording and the permission-refusal wording.
   - **EDIT `src/lib/__tests__/campaignLeadsBatch.test.ts`**: the new field in the existing expectation, plus one already-present sum case.
   - `campaignAccessScope.test.ts` stays as is; the helper is unchanged.
7. **Docs**
   - `WORK_LOG.md`: a newest-first entry.
   - This plan's status.
   - `AGENT_RULES.md`: two sentences in the Campaigns table invariant.
     - Scope helpers take raw database-shaped rows (`user_id`, `assigned_agent_ids`), never mapped UI objects.
     - Picker visibility is not attach authority: since `20261002184954`, Open Pool attachment is owner, Admin or Super Admin only, and `add_leads_to_campaign` decides.

### Not changed

- No RLS policy, migration, RPC or Edge Function.
- `campaign-assignee-scope.ts` semantics and the Dialer scope (`canUserDialCampaign`).
- `can_dial_campaign` and the Create New tab.
- The `FullScreenContactView` refresh after success, and the View As unmount rule in `Contacts.tsx`.
- No dependency change.

### Verification

- **Local:** `npm ci` (local `node_modules` only), `npx tsc --noEmit`, `npx vitest run`, ESLint with `--max-warnings 0` on the touched files, `npm run build`, `git diff --check`.
- The `vitest` run covers the new suites and `campaignAccessScope`, `campaignLeadsBatch`, `importLeadsModal*`, `fullScreenContactView*` and `contacts*`, followed by the full suite.
- **Needs separate approval:**
  - A read-only Supabase catalog check that live `private.can_administer_campaign` and `campaigns_select` match the repo.
  - An authenticated Agent / Team Leader / Admin walkthrough on the Vercel preview. This session has no test-user sign-in.
  - An end-to-end add of a real lead in production, which is a data mutation and is not done by default.
- No push to main and no PR without explicit approval.

---

## 2026-10-22 — APPROVED and IMPLEMENTED (draft PR; NOT merged, NOT released): standardize carrier selection in Record Policy and Add/Edit Client

**Status:** Chris approved the plan with D1–D3 and four added requirements: frozen-retry safety, scope isolation,
locking and form semantics. The branch `claude/carrier-selection-standardize-emoz7q` was refreshed against `main`
`1a7ea7a`. Implemented in `2bd6404`; evidence in the focused `verification.md`. No Supabase or Vercel command. Merge
and release need separate approval.
**PR #479 review fix (approved, `f3de39d`):** the carrier list no longer returns a previous open's result on reopen.
Each load is a render-time session. Focused plan §9; verification §4. Full plan and exact file list:
`docs/plans/2026-10-22-carrier-selection/implementation_plan.md` §8.

**Summary:** the free-text carrier inputs in `RecordPolicyModal` and `AddClientModal` become a shared searchable
`CarrierCombobox`. It reads `public.carriers` for the current user and agency (organization filter plus RLS) and sorts
names alphabetically.
- **D1:** ConvertLeadModal is unchanged.
- **D2:** the client's exact stored carrier stays until the user explicitly replaces it. "(not in Settings)" shows only
  when nothing in Settings matches it.
- **D3:** unrelated edits save while the list is loading or failed. A new or changed carrier must come from the loaded
  list.
- A frozen sale retry never re-checks the carrier list. No auto-selection, no typed carriers, no migration.

---

## 2026-10-22 — Google Sheets Phase D/E live-release preparation (draft privacy branch only)

**Intent:** Chris requested completion and production rollout of Google Sheets V1 while retaining the default Agent and Team Leader import permission. The prior Phase C frontend release is live at `069b1ad305fddfe7d7a5f9d5fc80254639d04596`; the Phase B backend is deployed with `GOOGLE_SHEETS_ENABLED` still absent and cron still off. The pilot permission is intentionally NOT restricted, per Chris's instruction.

**Reason for sequencing:** The Phase D backend feature flag is project-wide and normal users remain eligible. Release-package §5.2 says that when the Google OAuth project is In production and the pilot is not role-restricted, the §7 Google Sheets privacy text must publish before activation. Regardless of OAuth publishing status, prepare the privacy change first so the release can be reviewed before any live import. Do not represent this draft as approved or deployed.

**Approved preparation only:** Open a draft, documentation-and-privacy-only PR; stage exact §7 changes and update legal effective date for review. Use no user data, backend commands, database mutation, Vault token, Edge redeployment, Vercel environment change, flag enablement or cron activation in this branch. Keep Gmail/Calendar OAuth, Agency CRM records and current dialer untouched.

**Files to touch (surgical):**
- `implementation_plan.md` — this pre-implementation plan and gating record.
- `src/content/legal.ts` — exact Sheets-specific privacy and terms proposal from release-package §7, with no other legal rewrites.
- `docs/plans/2026-10-09-google-verification/policy-review.md` — proposed addendum; retain the exact October 9 approval/history unchanged.
- `WORK_LOG.md` — newest-first draft/verification checkpoint.

**Verification:** Compare candidate legal copy line-by-line with `docs/plans/2026-10-13-google-sheets-import/release-package.md` §7. Confirm no other code, secrets, configurations or migrations changed. Run `npx tsc --noEmit` or verify the exact-head CI run (and baseline known strict diagnostics), recheck content rendering. Check Vercel preview when CI passes. Obtain Chris's approval of the exact privacy wording and a separate production merge authorization before publishing.

**Subsequent release gates, outside this PR:**
1. Verify Google Cloud project G0–G7: dedicated Sheets OAuth client, callback, `drive.file` scopes, Picker API/key restrictions, 3 APIs, publishing status and pilot Google test-user eligibility. Preserve Gmail/Calendar integration.
2. Phase D: only after prior gates, securely set `GOOGLE_SHEETS_ENABLED=true` in Supabase Edge secrets; set `VITE_GOOGLE_PICKER_API_KEY`, `VITE_GOOGLE_CLOUD_PROJECT_NUMBER=87346168200`, `VITE_GOOGLE_SHEETS_ENABLED=true` in primary Vercel Production and redeploy the same approved frontend SHA. The user opted to leave Agent and Team Leader permissions on; make the project-wide exposure explicit. No cron.
3. Test the real OAuth/Picker with the two native Sheets pilot fixtures, then manual Sync now with exactly four synthetic new lead rows, tenant assignment, idempotency, pause/resume and disconnect. No new real lead data. Stop on any failed test. Gmail/Calendar must remain healthy.
4. Phase E: only after the real pilot passes and the separately reviewed legal publication, prepare the pending cron SQL as a NEW ordered migration following the live hosted history; provision the worker token in Vault securely, apply after exact separate approval, verify at most one `google-sheets-sync-every-minute` job (minute ticks; due sources ~5 minutes), log/receipt integrity, advisors, and cleanup. Never apply the stale pending timestamp.
5. End with WORK_LOG.md newest-first status, exact SHAs, deployment IDs, backend function versions, test counts and outstanding approvals.

---

## 2026-10-22 17:00 UTC — Google Sheets Phase C: preflight passed; frontend release plan (awaiting "Approve Phase C frontend release")

**Authorization and scope.** Chris assigned ownership of the remaining Sheets release from PR #442 head `db6c50317dab715a9f2d44301c31cb3dfda219b2` (feature source `88669b7d` merged with main `16aa4ab4`): complete the Phase C preflight, record it, and stop for the exact approval "Approve Phase C frontend release". Nothing is merged, enabled, migrated or deployed before that approval. Phase D (live test, cron OFF) and Phase E (privacy, Vault/cron, normal operation) each need their own later approval.

**Source of truth.** Read AGENT_RULES.md in full, VISION.md, the newest Work Log entries, this plan, and the focused release package §5.1–§9 and §10.3. Main is still `16aa4ab4` (the #451 runner merge, already in the branch), so no work merged after `db6c5031` conflicts. Draft PR #479 (carrier selection, not approved for merge) overlaps only in AGENT_RULES.md, WORK_LOG.md and this file. If it reaches main first, reconcile those three documents additively and rerun CI before the Phase C merge.

**Phase B outcome (first repository record).** Four protected runs of `.github/workflows/google-sheets-phase-b.yml` on main `16aa4ab4` each passed every gate: `check` run 39807937130 (15:49 UTC), `apply-migration` 39809784709 (16:01), `record-history` 39811684469 (16:11) and `deploy-functions` 39812578512 (16:17). Production has migration `20261022062539 / google_sheets_import_foundation` (343 history rows, 81 statements), 52 routines, six empty RLS tables with three own-read policies, permission-helper postimage `bc6356dde683e628b88b631dd5f6d01e`, and the four Sheets functions ACTIVE v1 with `verify_jwt=false`. `GOOGLE_SHEETS_ENABLED` is absent, with no cron job, Vault worker token, connection or import.

**Preflight results (read-only, 2026-10-22 16:48–16:58 UTC).**
- **PR #442:** draft; head `db6c5031`, base main `16aa4ab4`, `mergeable_state: clean`. All 19 exact-head checks across the 10 workflows succeeded; Supabase Preview was skipped (preview-branch limit). `supabase/`, `src/` and the package files are byte-identical to the deployed source `88669b7d`.
- **Hosted database (16:51:20 UTC):** `postgres|f|52|1|bc6356dde683e628b88b631dd5f6d01e|20261022062539|343`; history row `20261022062539|google_sheets_import_foundation|81`. The six Sheets tables, Sheets cron jobs, Sheets Vault names and Google Sheets leads are all 0.
- **Edge:** 81 functions. The four Sheets functions are ACTIVE v1 with `verify_jwt=false` and ezbr `40eb0ecb…`, `d0a2cca1…`, `dca4e02e…`, `a85b8057…`. The only Sheets traffic is the runner's five disabled-endpoint probes at 16:17:57 UTC (503 / 401 / 503 / 302 / 403).
- **Backend flag:** `deploy-functions` verified it absent through the Management API at 16:17:57 UTC, and its disabled HTTP probes passed. This container's network policy blocks the functions host, so a fresh probe was not possible.
- **Supabase GitHub "Deploy to production":** OFF as observed after sign-in at 06:25 UTC today (invariant #30); the setting is not readable from this session. Merging #442 adds no unrecorded top-level migration: its only one, `20261022062539`, is recorded, and `pending/` and `rollback/` sit outside CLI migration discovery.
- **`VITE_GOOGLE_SHEETS_ENABLED`:** absent in the Vercel project and shared searches at 06:25 UTC today. The connected Vercel tools cannot list environment variables here.
- **Rollback targets:** `agentflow` `dpl_23c9bCQ3sSbrSFebWMmPeWaEzYqt` (READY production at `16aa4ab4`; www.fflagent.com and fflagent.com) and `agentflow-life-insure` `dpl_6CuqHb9RQZikB26AS97i4kDSXCxb` (READY production at `16aa4ab4`).
- **TypeScript:** `npx tsc --noEmit` exits 0. `npx tsc -p tsconfig.app.json --noEmit` reports 84 errors in 230 lines, the unchanged main baseline; CI's exact candidate/base comparison also passed.
- **Health baseline, 15:57–16:57 UTC:**
  - Edge: 279 requests, 3 at or above 500 (the 2 intentional Sheets probes and one `sms-consent-worker` 503 at 16:33).
  - Gateway: 4,349 requests, none at or above 500.
  - Postgres: 3 ERROR lines, dialer disposition refusals ("Outbound admission was not verified", migration `20261003043122`) at 16:32, unrelated to Sheets.
  - Gmail: Chris's connection is `connected`, `last_sync_at` 16:55:01 UTC, no error.

**Files to touch now (documentation only).**
- this file;
- WORK_LOG.md;
- AGENT_RULES.md (Sheets invariant heading and status only);
- `docs/plans/2026-10-13-google-sheets-import/{release-package,verification,implementation_plan}.md` (new dated checkpoints; historical text kept).

No application, SQL, Edge, config, package, workflow, permission or test change. Push to `claude/keen-brown-e4u3ht` with a lease on `db6c5031`, then require green exact-head CI on the new head before requesting approval.

**After "Approve Phase C frontend release".**
1. Re-read main, the PR head and base, mergeability and the exact-head checks. Stop on any drift; if main moved, reconcile it and rerun CI first.
2. Mark PR #442 ready and squash-merge it with the expected head SHA, the convention of #474–#477 and #451. Verify that the merge commit's tree equals the approved head's tree.
3. Enable no flag. No migration, Edge deployment, secret, cron or Vault change.
4. Let Vercel's Git integration deploy main. Verify both projects READY on the merge SHA, with www.fflagent.com on the new `agentflow` deployment.
5. Read-only health checks (§5.1):
   - Chris checks: Dashboard; Contacts list and one lead; Dialer campaign load only, with no call; Reports; Settings → Email Setup (Gmail connected); Settings → Calendar; Conversations, opening an existing thread and sending nothing; Settings → Google Sheets shows "Google Sheets is not available yet."
   - Claude compares Edge and gateway 5xx and Postgres errors with the hour before the merge, and confirms Gmail stays connected with an advancing `last_sync_at` and the Sheets tables, cron and Vault stay empty.
6. Record the merge SHA and deployment IDs, add a newest-first Work Log entry and run tsc, as a follow-up documentation update on this branch restarted from the new main. Direct pushes to main are not allowed, and the merged PR is not reused.
7. Stop. Phase D needs its own approval.

**Rollback.** Roll both Vercel projects back to the deployments above. No data changes, and the Phase B backend stays deployed and disabled.

---

## 2026-10-22 06:25 UTC — Google Sheets runner fresh hosted baseline and ordered source re-pin (approved local preparation)

**Authorization and evidence.** After Chris completed secure sign-in and said "Continue", the coordinator obtained read-only evidence from the Supabase browser for project jncvvsvckxhqgqvkppmj at 2026-10-22T06:25:20.775462Z: 342 migration-history rows; latest version 20261021200000; zero Sheets history rows, relations, functions, cron jobs and matching Vault-secret names; permission-helper preimage a199d5ddfb9a56070aeb7706d3e9a4b8. The coordinator separately verified 77 deployed Edge Functions with none of the four Sheets functions, all six B1 Edge secret names present, GOOGLE_SHEETS_ENABLED absent, and GitHub deploy-to-production OFF. No secret values were opened, read or changed. This fresh evidence supersedes the earlier blocked-inventory checkpoint below; it does not authorize a production mutation.

**Follow-up read-only settings evidence.** The coordinator verified VITE_GOOGLE_SHEETS_ENABLED absent from both the AgentFlow project and Shared environment-variable searches, with All Environments/All Variables selected. The current production rollback candidate is dpl_CnxbpTh4fae7Bi6RWvZvWsGBDxP3, Ready/Production/current for www.fflagent.com, source 1a7ea7a5c1ee5d2b3cd1eece157900f77da24bf4: https://vercel.com/cgarness-projects/agentflow/CnxbpTh4fae7Bi6RWvZvWsGBDxP3. Recapture that candidate before an actual frontend merge because a runner main merge would create a newer deployment. The protected GitHub environment's last read still showed zero secrets; owner entry remains pending. No values were revealed or changed.

**Files and sequence, before implementation.** Update .github/workflows/google-sheets-phase-b.yml to VERSION 20261022062539, LATEST 20261021200000, 342 rows before/applied and 343 recorded, and the renamed migration path supabase/migrations/20261022062539_google_sheets_import_foundation.sql. Preserve the migration, helper and four bundle digests. Update scripts/tests/google_sheets_phase_b_runner.py to seed the matching loopback history and prove the formerly stale pins still refuse when injected as a negative case; use the valid current ordering for the native fixture. Retain the fail-closed ordering guard and recorded maximum equal to VERSION. When the coordinator supplies the reviewed feature commit containing the byte-identical renamed migration, update SOURCE and both checkout refs together, including .github/workflows/google-sheets-phase-b-check.yml. Add outcome records to WORK_LOG.md and this plan. No application, SQL-body, Edge Function, package or permission edits.

**Release boundary.** The coordinator published the reviewed feature source 88669b7d5add7fd692acb262af294e24655c3cc9, tree 92038029ee446a83291986d6e5905c55d673f57f, containing the byte-identical migration and rollback re-stamp. SOURCE and both checkout refs now point to that exact commit. This runner agent will perform no further remote mutation; the coordinator owns publication of the final runner ref. The earlier attempted create_blob returned no result, and no create_tree, create_commit, update_ref or PR-body update was invoked by this agent. Protected-environment credentials, final-head native PostgreSQL 17.6 verification and separately controlled release stages remain prerequisites.

**Verification plan.** Parse both workflow YAMLs and Python programs; execute the actual migration-order test including stale-pin injections; verify before/applied/recorded counts and maxima; preserve dispatch/branch/environment gates; re-hash the renamed migration and all four bundles from the final reviewed source; ensure both checkout refs equal SOURCE and version/path references agree. Recheck changed-line whitespace, conflict-free staging and both-parent document preservation. The application tree is unchanged, so the already completed required TypeScript pass and 84-error main baseline comparison remain applicable. Do not claim the native PostgreSQL suite locally without the engine and CLI.

**Completed local verification.** Fetched the published source read-only and verified its exact tree and parent. The renamed migration and rollback are byte-identical to the earlier approved source; the migration SHA and all four bundle digests match. SOURCE and both checkout refs agree. Workflow/Python parsing, protected/no-secret CI boundaries, nine exact-driver migration-order refusals (including the old pins), current 342/342/343 counts and maxima, all six exact stage-order refusals, and mocked read-only/three correct-stage paths pass. No PostgreSQL transaction/history/rollback run is claimed locally; the final-head native CI gate remains pending. The coordinator owns branch publication and subsequent CI observation.

---

## 2026-10-21 PDT / 2026-10-22 UTC — Google Sheets runner reconciliation (approved local preparation; production gates preserved)

**Authorization and scope.** Chris said "Let's proceed" after the remaining Sheets release work was reviewed. This authorizes reconciling the existing branches and preparing the already-approved Phase B release. This checkpoint makes no production change and does not merge either PR to main. Existing separately controlled frontend activation, real Google pilot, privacy publication and scheduling gates remain.

**Read and conflict review.** Read AGENT_RULES.md in full, VISION.md, the current branch's Sheets runner plan and newest Work Log, current-main rule additions and latest Work Log/plan, and PR #442 release-package.md section 10.3. PR #451 is at 5aab5e06a25a9a25b03a0b6b00f7c5467a26ef18; the current main baseline is 1a7ea7a5c1ee5d2b3cd1eece157900f77da24bf4. Overlapping histories are WORK_LOG.md and implementation_plan.md. Preserve both sides in newest-first chronology, with no application or unrelated release rewrite.

**Files to touch.** WORK_LOG.md and implementation_plan.md for additive merge resolution and this checkpoint. The coordinator subsequently authorized minimal ordering hardening in .github/workflows/google-sheets-phase-b.yml and scripts/tests/google_sheets_phase_b_runner.py while keeping the current pins unchanged. Only a fresh authoritative production read may justify replacing the production baseline pins. The actual driver is the underscore-named Python file; there is no scripts/tests/google-sheets-runner/verify.py. No release artifact, application source, SQL migration, permission, Edge Function or package changes are planned.

**Sequence.** Merge origin/main locally with --no-commit --no-ff. Reconcile the two overlapping documents and mechanically prove all prior lines survive. Keep every runner safety gate, source SHA and artifact hash unchanged unless separately justified by verified evidence. Obtain the live migration count, latest version and helper preimage before changing the expected before/applied/recorded states; do not infer hosted state from filenames. Review the new main rule requiring migration versions to follow hosted history before selecting or executing any revised release package. If hosted access is unavailable, leave the existing exact pins intact and report the release preflight blocked.

**Verification.** Check unmerged paths and whitespace, verify the diff against current main contains only the runner's existing files plus documentation, parse both workflow YAML files and embedded Python, compile the driver, re-verify the pinned source migration and four bundles against Git objects, and exercise existing non-production safety paths where available. Run npx tsc --noEmit and compare the strict app diagnostics to untouched current main when dependencies permit. Native PostgreSQL 17.6 runner verification remains the required CI gate; do not claim it locally without the actual engine and toolchain. No production connection or secrets are used by local tests.

**Release access.** The owner coordinator freshly verified the protected environment with cgarness review, main-only branch and administrator bypass disabled, and observed zero environment secrets. Credentials must be entered by Chris directly into the protected settings. No environment approval is performed on his behalf. Commit/push and any production action are left to the coordinator after review of this local checkpoint.

**Local reconciliation outcome.** Merged current main into the runner worktree without a commit. Only WORK_LOG.md required manual conflict resolution; implementation_plan.md merged automatically. Retained both parents' document content in order. The initial merge preserved the runner workflow, CI workflow and Python driver byte-for-byte; the following authorized safety correction is limited to the runner and its test. The diff against current main remains those three existing runner files and the two documentation files. No application, SQL, Edge Function, dependency or package change was introduced.

**Ordering safety amendment, before implementation.** Fail closed before any mutating stage unless VERSION sorts after LATEST; retain the read-only check stage. Correct the recorded-state expectation to use VERSION as the maximum history version. Add synthetic tests proving equal/older versions refuse before checkout, credentials or any mutating call and that an ordered version uses the right maximum. The native PostgreSQL fixture will temporarily set only its in-memory LATEST to an explicitly synthetic earlier value and populate that loopback history accordingly, so transaction/history/rollback coverage remains meaningful while the real production pins deliberately refuse. SQL bytes, SOURCE, VERSION, LATEST, history counts and artifact digests in the production workflow remain unchanged.

**Verification outcome.** Implemented the minimal ordering correction and exercised the exact new driver test locally: six equal/older-version refusals and the ordered history maximum pass. The unchanged production pins refuse all three mutating stages before file/credential access; the read-only check path still works with mocked external reads. The six existing stage-order cases pass with exact stop-reason assertions under the synthetic ordered fixture. Workflow and Python parsing, protected gate invariants and source migration/four-bundle digest verification pass. Required npx tsc --noEmit passes. Strict app compilation reports 84 diagnostics in an application/config/package tree identical to current main; the coordinator independently confirmed 84 baseline diagnostics and zero new errors. The native PostgreSQL 17.6 transaction/history/rollback suite was not run locally because that engine and CLI are unavailable; it remains a required CI gate.

**Blocked release prerequisite.** The current main rule forbids inserting an out-of-order migration history row. The existing unapplied Sheets version, 20261013120000, precedes the runner's old hosted-head pin, 20261017043757. Mutating stages must remain blocked. A fresh authoritative hosted read must establish the actual migration count, latest version, helper preimage and function inventory. Then rename the unapplied foundation to a version after that hosted head while preserving its SQL bytes, update the reviewed source commit and path references together, and refresh the exact history pins. Those follow-up edits remain pending that evidence; no guessed baseline or weakened guard is accepted. Missing protected-environment credentials and the native PostgreSQL 17.6 verification gate also remain blockers.

---

## 2026-10-22 06:25 UTC — Google Sheets migration re-stamp approved from fresh hosted evidence

Read-only hosted SQL at `2026-10-22T06:25:20.775462Z` returned 342 history rows,
latest `20261021200000`, no Sheets database objects/history/cron/Vault names, and
the expected permission-helper preimage `a199d5ddfb9a56070aeb7706d3e9a4b8`.
Supabase Deploy to production is OFF. Subsequent dashboard checks found 77
deployed Edge functions with none for Sheets, the six B1 secret names present,
and `GOOGLE_SHEETS_ENABLED` absent. Vercel project and shared searches also
confirmed `VITE_GOOGLE_SHEETS_ENABLED` absent. No secret values were read,
changed or validated.

1. Re-stamp the unapplied foundation and paired rollback to `20261022062539`,
   chosen at 06:25:39 UTC after the hosted head. Keep their bytes and all Edge
   bundles unchanged. The focused plan was updated before these edits.
2. Update only active CI/test/release references. The regression script retains
   the historical filename for its old reviewed tree; pending cron stays inert.
3. Verify hashes, paths, shell syntax, the path-dependent test and required root
   TypeScript. All 10 workflows already passed on `98074fb2`; require new-head
   CI after publication. Earlier behavior/type/lint/build evidence stays valid.
4. After review/publication, re-pin runner #451 to that exact source, version and
   observed history: 342/latest `20261021200000` before apply/recording and
   343/latest `20261022062539` after recording. Repeat preflight and stop on drift.
5. Finish GitHub credential prerequisites before the protected Phase B stages.
   Current rollback candidate `dpl_CnxbpTh4fae7Bi6RWvZvWsGBDxP3` is Ready /
   Production at main `1a7ea7a5`, current on `www.fflagent.com`; capture it again
   after the runner merge before Phase C. Separate later-phase approvals remain.

Local verification passed: 12/12 path-dependent Sheets tests, root TypeScript,
active/YAML/regression path checks, three shell syntax checks, and unchanged
SQL/rollback/Edge/pending-cron bytes. No production migration/deployment, import
or schedule is part of this re-stamp.
Evidence and current status: focused Sheets `release-package.md` and
`verification.md`. Commit/push waits for review of this exact diff.

## 2026-10-22 — Google Sheets release continuation: branch reconciliation approved; live prerequisites pending

Chris approved proceeding after the current status review. Preserve the existing
Phase B approval and the separately required production merge, protected-stage,
activation, privacy and scheduling gates.

1. Reconcile feature PR #442 with `main` `1a7ea7a5c1ee5d2b3cd1eece157900f77da24bf4`
   by merge, preserving both histories. Keep reviewed Sheets SQL/Edge bytes and
   feature behavior unchanged; retain every current-main function setting.
2. Verify root TypeScript, focused Sheets/shared-contract tests, lint, build and
   strict app diagnostic delta; require current-head CI after branch publication.
3. Reconcile runner PR #451 separately. Enforce VERSION > hosted LATEST and expect
   VERSION as latest after history recording. Keep old pins blocked until fresh
   production evidence allows a byte-identical migration rename and source re-pin.
4. Finish the protected release prerequisites: owner enters the three documented
   GitHub environment secrets; secure Supabase sign-in permits current history,
   helper/inventory, deployment-control and disabled-flag checks. Do not derive
   hosted count/latest from repository files or reuse October 17 observations.
5. Continue the existing staged Phase B procedure only once those concrete
   prerequisites are satisfied. Later phases retain their original approvals.

Local reconciliation preserves all settings and approved hashes. Focused tests
(80), root TypeScript, lint and build pass; strict app diagnostics are 84 on both
main and candidate, with zero new. Remaining verification is recorded in
`docs/plans/2026-10-13-google-sheets-import/verification.md`. GitHub protection
controls are correct, but the environment has zero secrets. Supabase live reads
returned no result and its dashboard requires sign-in. No production mutation.

## 2026-10-22 — APPROVED and IMPLEMENTED (branch only; NOT merged or deployed): Commissions sidebar entry — CircleDollarSign icon, no access delay

**Status:** Chris approved implementation on 2026-10-22 with one change: use `CircleDollarSign` for the sidebar item,
the page header and the page's loading state (not `DollarSign`), and add `CommissionsPage.tsx` to the plan. Built on
`claude/zen-bardeen-phqecr` from `main` `40a298c`. This implementation supersedes draft PR #473's icon-only change;
PR #473 is neither modified nor merged. No merge to `main`, production deploy or database change without separate
approval. Reviewed AGENT_RULES.md (§3, §7, §8, Commissions center), VISION.md and the newest WORK_LOG entries.

**Conflict check.**
- Draft PR #473 (`codex/commissions-dollar-icon-20261020`) changes the same line of `CommissionsNavItem.tsx` to
  `CircleDollarSign`. This implementation makes the same icon choice and also covers the page header and loading
  state, so it supersedes #473. If both merge they will conflict on that line. Closing #473 is Chris's call.
- No other open PR or WORK_LOG entry touches the sidebar, `usePermissions` or `useCommissionsAccess`.
- Unrelated observation: the PR #476 merge message says migration `20261021200000` was applied, but the newest
  WORK_LOG entry before this one still read "NOT applied" and has no apply record. Not in scope here and left unchanged.

**Root cause.**
1. `CommissionsNavItem`, the Commissions page header and its "Loading…" panel render the `Wallet` icon.
2. `useCommissionsAccess` computed `permitted = !permissionsLoading && canSeeCommission(...)`. Admin and Super Admin
   therefore waited for the `role_permissions` round-trip, even though `canSeeCommission` already returns true for
   them without that read. The server agrees: `private.policy_commission_toggle` returns true for `p_full`
   (Admin / Super Admin) without reading `role_permissions`. A Super Admin whose stored role is the legacy
   `'Super Admin'` string (allowed by `profiles_role_check`, but with no role key in `usePermissions`) never finished
   loading, so for them the nav item never appeared and the page stayed on "Loading…".
3. While permissions load, `Sidebar` renders the core menu (fail-open) but Commissions rendered nothing. When access
   resolved, the item was inserted and Custom links, Settings and the Super Admin entries shifted down one row.

**Design (as built).**
- **D1 Icon (amended at approval).** Lucide `CircleDollarSign` replaces `Wallet` in `CommissionsNavItem`, the
  `CommissionsPage` header tile and the page's "Loading…" panel. The page's lock icon for "not available" stays.
- **D2 Access resolution.** `useCommissionsAccess` is shared by the nav item, the page and every read. It now computes
  `permitted = (fullAccess || !permissionsLoading) && canSeeCommission(CALCULATOR_PERMISSION)`, where
  `fullAccess = profile?.is_super_admin === true || profile?.role === "Admin"`.
  - **Where `fullAccess` comes from (amended during implementation).** It is computed inside `useCommissionsAccess`,
    repeating `usePermissions`' own definition. The plan was to expose it from `usePermissions`, but
    `src/lib/__tests__/reportsContracts.test.ts` pins that file's exact bytes (Dialer / Leaderboard boundary), so
    `usePermissions.ts` stays byte-identical (blob `6789cc0e…1ea5`). The server's `p_full` uses the same definition.
  - **Final answers are unchanged for every role.** Only the wait is removed, for Admin and Super Admin.
  - **Agent / Team Leader:** not permitted until their role's permissions load (fail-closed). The stored
    "View Own Commission Percentage" toggle still decides.
  - **View As:** unchanged. The nav item returns nothing whenever `isImpersonating`, and reads still require no
    impersonation and `viewerId === userId`.
  - **Returned values:** `permissionsLoading` is returned unchanged.
  - **Page side effect:** for Admin and Super Admin the Commissions page skips its "Loading…" panel. It makes the same
    reads with the same keys, just without the delay. No new request.
- **D3 Reserved slot (Agent / Team Leader still loading, not View As).** The nav item renders
  `<div aria-hidden="true" className="px-3 py-2.5"><div className="h-5" /></div>`, the same 40 px box as a
  `MainNavItem` row. It has no link, label, icon, tooltip, focus stop or route, so nothing about access is revealed.
  - **Resolved, permitted:** the real link fills the same slot and nothing below it moves.
  - **Resolved, denied:** the slot is removed, the same way permission-hidden core items are removed once permissions
    load. Both roles default to the toggle on, so a typical agent sees no movement.
- **D4 Unchanged.**
  - Layout: position directly below Resources, `MainNavItem` styling and active state, collapsed and mobile behavior
    (one shared `sidebarContent`).
  - Untouched files: `Sidebar.tsx`, `NavItems.tsx`, `usePermissions.ts`, `useCommissionCalculator.ts`.
  - Behavior: the page's direct-entry guard, calculations, reads, RLS, database.
  - No migration and no new query.

**Known limitation (existing behavior, not widened here).** A profile whose stored role is `'Super Admin'` without
`is_super_admin` has no role key in `usePermissions`, so its loading never ends. The core menu already stays fully
open for such a profile. The server denies it Commissions, and the nav now shows the empty reserved slot for it
instead of nothing. Fixing `usePermissions`' unmapped-role behavior is a separate, pinned change.

**Files changed.**
1. `src/components/layout/CommissionsNavItem.tsx`: icon and reserved slot.
2. `src/pages/CommissionsPage.tsx`: header and loading icons only.
3. `src/hooks/useCommissionsCenter.ts`: `useCommissionsAccess` and its doc comment only.
4. `src/components/layout/__tests__/viewAsSidebarNav.test.tsx`: icon; reserved slot position, box (expanded and
   collapsed) and stability when access resolves; denied; View As.
5. `src/pages/__tests__/commissionsPage.test.tsx`: header and loading icons; Admin / Super Admin open without the
   loading panel while permissions load; an Agent whose access is loading reads nothing.
6. NEW `src/hooks/__tests__/useCommissionsAccess.test.tsx`: real `usePermissions` + `useCommissionsAccess` with a held
   `role_permissions` read. Cases:
   - Admin / Super Admin permitted while the read is pending, with exactly one organization-scoped read.
   - Legacy `'Super Admin'` role with `is_super_admin` permitted, with no read.
   - An Admin whose stored toggle is off is still permitted (matches the server).
   - Agent / Team Leader fail closed while pending; the toggle decides after the read resolves.
   - Nothing is enabled under View As (viewing as an Admin or an Agent).
7. `implementation_plan.md` (this entry), `WORK_LOG.md` (newest-first entry), `AGENT_RULES.md` (one bullet under
   Commissions center recording the nav access rule).

Not modified: `Sidebar.tsx`, `NavItems.tsx`, `usePermissions.ts`, `useCommissionCalculator.ts`,
`reportsContracts.test.ts`, any SQL or Edge Function, PR #473.

**Verification.** See the newest WORK_LOG entry for the full results.
- **Fail-first:** with the three source files at `HEAD`, 9 of the 48 tests in the three test files fail (the Wallet
  icons, the Admin / Super Admin wait and the missing slot); the 39 guard tests pass.
- **Checks:** root `npx tsc --noEmit`, strict app typecheck compared with the baseline, focused and related Vitest,
  full Vitest compared with the baseline failure set, ESLint on changed files, and `vite build`.
- **Delivery:** commit and push to `claude/zen-bardeen-phqecr` only. No PR, merge or `main` push without approval.

---

## 2026-10-22 — APPROVED and IMPLEMENTED (draft PR #475; not merged, not released): final layout alignment (podium / Your Performance locked to the Full Rankings / Recent Wins columns)

**Status:** Chris approved §15 with D1 A, D2 A and D3 approved. Implemented in commit `e02f535` on
`claude/sweet-cannon-jve7ak`. No Supabase or Vercel command run. Details are in
`docs/plans/2026-10-21-ap-leaderboard/implementation_plan.md` §15 and `verification.md` §11.

**Summary:**
- Both board rows share one 2 : 1 column template, with two columns from 1280 px.
- The podium shares Full Rankings' column and Your Performance shares Recent Wins'. Measured in the browser, the
  edges match to the pixel at 1280–2560 px with the sidebar open or collapsed.
- Below 1280 px every panel stacks full width.
- The three-card podium fills its column. One- and two-agent podiums keep their existing caps, centered.
- One deviation: the three-card podium drops its cap at every width, not only from `lg`, because of the
  collapsed-sidebar case.

---

## 2026-10-21 — APPROVED and IMPLEMENTED (draft PR #475; not merged, not released): final UI polish ("Annual Premium" labels; TV totals without Calls)

**Status:** Chris approved the exact plan on 2026-10-21. `main` `40a298c` (PR #476) was merged into
`claude/sweet-cannon-jve7ak` (`3161c4b`), then commit `8abb0a2` implemented it. No Supabase or Vercel command run.
Details are in `docs/plans/2026-10-21-ap-leaderboard/implementation_plan.md` §14 and `verification.md` §10.

**Summary:** every visible "AP" / "Annualized Premium" label on the Leaderboard and TV Mode now reads "Annual
Premium". That includes the subtitle "Ranked by Annual Premium". TV's Active-Agent Totals strip shows only Annual
Premium and Policies in two equal columns. Calls stay on the podium cards and in both ranking tables. No
calculation, ranking, CSV, data, RPC, RLS or telephony change.

One deviation, for mobile fit: the Full Rankings header wraps wherever its column is narrower than the label (also
at 768–1100 px), not only below `sm`.

---

## 2026-10-21 — GATE 1 COMPLETE (local build + draft PR; NOT live): Lead → Client conversion preserves every meaningful lead field

**Gate 2 (database only), 2026-10-21:** Chris approved migration `20261021200000` (SHA-256 `ce189016…9ae5`) via the
version-preserving SQL Editor route. Checksum verified; hosted head `20261021180000`; fresh preflight 12/12;
fingerprints and advisors (security 253, performance 452) captured; package `apply_20261021200000.sql` (SHA-256
`fd796409…742a`) built and rehearsed. **NOT applied**: no SQL Editor route in this cloud session; stopped and reported.
Production unchanged. Gate 3 not approved. Focused `verification.md` §8.

**Status:** Chris approved Gate 1 (D1–D9, file list, local build, tests, commits, pushes, one draft PR) with a
mixed-version requirement. Built and verified locally on `claude/sweet-fermi-jpsnyn` from `main` `51b0e56`; stopped at
Gate 2. Migration `20261021200000` NOT applied; frontend NOT merged or released; the only production contact was one
read-only check. Future conversions only: no backfill, no change to existing clients. Evidence:
`docs/plans/2026-10-21-lead-client-preservation/verification.md`.

**§14 bugfix (within Gate 1, 2026-10-21):** older-browser notes can no longer replace the client's Notes (explicit
`notes_source` marker; unclassifiable legacy text kept separately; unknown markers fail closed) and an unrelated client
edit can no longer rewrite unchanged DOB/age/best time/spouse values. Migration bytes changed (still NOT applied):
SHA-256 `ce189016…9ae5`; every digest, guard and release script regenerated. Focused plan §14; `verification.md` §7.

**Contract, migration design, exact files, tests, rollout, rollback and decisions D1–D9:**
`docs/plans/2026-10-21-lead-client-preservation/implementation_plan.md`.

**Summary:** `convert_lead_to_client_atomic` drops state, DOB, age, best time to call, spouse info, lead source,
status and score, takes custom fields from the browser snapshot, and lets conversion notes replace the lead's notes.
One new forward-only migration (`20261021200000`, preimage-guarded) makes the converter read every preserved field
from the locked lead row, adds four nullable editable client columns and one protected read-only `lead_conversion`
history column, keeps displaced lead notes verbatim, and lets the client editor save the four person fields. The
profile shows them in the existing details grid plus a read-only "Original lead" panel. Wrapper, commission
companions, policy cards, telemetry and authorization unchanged.

---

## 2026-10-21 — APPROVED and IMPLEMENTED (draft PR #475; not merged, not released): AP-only Leaderboard redesign (frontend only)

**Status:** Chris approved the plan on 2026-10-21 with D1–D5 = A, plus the instruction that tie-break rank changes show
correctly in the movement indicators. Implemented on `claude/sweet-cannon-jve7ak` from `main` `51b0e56`; draft PR
#475 open for review. Against the `main` baseline the root typecheck is clean, the app typecheck has the identical 84-error
set, and the full Vitest run has no new failure. Targeted 331/331, lint and build pass. Fixture screenshots are in the
plan folder. No Supabase or Vercel command, migration, merge or release. Merge and frontend release need
Chris's separate approval. Evidence: `docs/plans/2026-10-21-ap-leaderboard/verification.md`.

**CI blocker fixed (test-only, plan §13):** the `tv-browser` visual harness (`scripts/tests/leaderboard-visual/`
`entry.tsx`, `verify.mjs`) is updated for the AP-only board; no application, workflow or backend change.
`verification.md` §8–§9.

**Plan, exact file list, decisions and verification:** `docs/plans/2026-10-21-ap-leaderboard/implementation_plan.md`.

**Summary:** Annualized Premium (AP) is the single ranking metric on the Leaderboard page, TV Mode and the Dashboard
preview (one shared comparator; deterministic ties). The metric dropdown, the TV metric selector, TV auto-rotation and
their stored preferences are removed. The podium keeps its design and shows AP, then Policies and Calls. A new Your
Performance card shows the signed-in agent's AP, rank, real movement, Policies and Calls, or an unavailable state
when they are not on the board. Full Rankings lists every ranked agent (Rank · Agent · AP · Policies · Calls) with a
YOU row. Appointments leave every visible Leaderboard surface, including the on-screen outside-roster note. Unchanged:
`get_leaderboard_snapshot` and its 1:1 AP mapping, RLS, the request gate and polling, stale/error/maintenance states,
Recent Wins and the CSV export.

---

## 2026-10-21 — PR #474: Gate 3 approved, read-only preview accepted; frontend release pending final checks

Chris approved the separate frontend release by replying "Continue" after Gate 2 completion. Signed-in read-only
preview acceptance passed on `a5cd1b0`; no production test data was written. Merge waits for all final-head workflows,
both preview deployments and the Supabase automatic-production-deploy safeguard. PR #474 records the eventual merge
and both production deployments. Focused `verification.md` §10. Earlier status entries below are historical.

**Gate 2 completion update — 2026-10-21 05:33 UTC (October 20, 10:33 PM PDT):** migration `20261021180000` applied once through the authorized cloud SQL Editor as `postgres`; exact stored text verified. Fresh preflight 20/20, read-back 24/24; all six fingerprints and all existing catalog objects unchanged; both advisors unchanged. Gate 3 remains unapproved and PR #474 remains draft. See `docs/plans/2026-10-21-commissions-insights/verification.md` §8 for the execution record. Earlier preparation entries below are retained as history.

**Status:** Gate 2 database release applied and verified at approximately 05:32 UTC on 2026-10-21 under the exact
approval for source `0aebd01` and migration `20261021180000` (SHA-256 `d390cc8e…5b3345`, 34,179 bytes). Fresh
preflight 20/20 and read-back 24/24 passed; fingerprints, existing catalog and both advisors unchanged. Draft PR #474
stays on `claude/zen-clarke-wdwrrb`; Gate 3 frontend release needs Chris's separate approval. No merge, frontend
release or production test write. Feature plan §11; `verification.md` §8.

**Contract, metric definitions, migration scope, exact files and tests:**
`docs/plans/2026-10-21-commissions-insights/implementation_plan.md`.

**Summary:** By carrier (horizontal bars: Policies · Est. commission · Received) and By product (doughnut: Policies ·
Est. commission) with exactly matching drill-downs; fair comparisons; a next-month Months 10–12 highlight; an optional
owner-only monthly commission goal measured by recorded receipts; and a browser-local Hide amounts preference across
the whole Commissions Center. The released reads, writers and definitions are unchanged.

---

## 2026-10-20 — RELEASED: Commissions center (Overview · Payments · Policies · Calculator)

**Status:** Gate 2 applied once on 2026-10-20 at 23:05 UTC under Chris's database-only approval: migration
`20261020212000`, exact approved bytes, through the Supabase SQL Editor. Preflight 15/15, readback 13/13, six-table
fingerprints unchanged; signed-in read-only preview checks passed for Overview, Payments, Policies and Calculator.
Gate 3 approved by Chris and released 2026-10-20 PDT (2026-10-21 UTC): PR #471 merged as `73a83a2` after all nine
final-head workflows passed. Both Vercel production deployments are READY; `www.fflagent.com` resolves to that commit.
No production test writes, cleanup or backfill. Evidence: focused `verification.md` §§15–17.

**Contract, metric definitions, migration contract and exact file list:**
`docs/plans/2026-10-20-commissions-center/implementation_plan.md`.

**Amendment approved 2026-10-20 (local only, PR #471 stays draft):** final copy and filter corrections — compact
calculator copy ("Your level", "Estimate only" with ⓘ), Settings wording, results kept only while paging within the same
filters, and Next 90 days / Any date independent of an unfinished custom range. No database change. Plan §12.

**Summary:** the sidebar's "Commission Calculator" becomes **Commissions** with four addressable tabs. Overview, Payments
and Policies report the signed-in user's own saved estimates, installments and manual receipts (My commissions) through
five new SECURITY INVOKER read functions (new migration `20261020212000_policy_commission_center_reads.sql`, proposed
as `20261020180000` and renamed byte-identically for hosted ordering — plan §13; existing
commission RLS, `wins` and `clients` RLS apply; EXECUTE on the new functions only; no writer, existing grant or policy change). Row actions reuse the Phase 2A
tracking controls and unresolved-write recovery. The calculator tab reuses `CalculatorWorkspace` unchanged and stays
hypothetical. Phase 2A (PR #469, merged `0312520`, Gate 4 released 2026-10-20) is the released base.

---

## 2026-10-19 — RELEASED 2026-10-20 (originally approved for local build): Phase 2A saved policy commissions, expected payments and manual receipts

**Status:** Chris approved the local implementation of the companion-function architecture on 2026-10-19. Branch
`claude/friendly-ptolemy-pvpmfj` from `main` `84ba4f6`; feature-branch commits and pushes are approved. No production
migration, RLS or grant change, production test write, merge or deployment is approved; reminders, cron, calendar
integration and commission dashboards stay out of scope. The Gate 3 release method is chosen when the tested
migration package exists.

**Correction pass (2026-10-19, approved):** draft PR plus the scoped corrections in §12 of the Phase 2A plan
(unknown-outcome recovery, installment amount, capture lifecycle, wording, PostgreSQL 17.6 measurements, types).
Still not approved: production migration/RLS, merge, deployment, production reads or test writes.

**Amendment approved 2026-10-20:** simpler commission copy and automatic expected payment dates (effective date only;
Draft Date never used) — §13 and §13.7 of the Phase 2A plan. Gate 3b APPLIED 2026-10-20: production records
`20261020040000 / policy_commission_expected_windows` (byte-identical; `verification.md` §15). Gate 4 (merge and frontend
release) RELEASED 2026-10-20: PR #469 merged as `0312520` after Chris approved the updated preview (`verification.md`
§16). A named-Agent own-client browser check was not independently observed.

**Gate 2 (local build and verification) complete** — evidence in
`docs/plans/2026-10-19-policy-commission-phase-2a/verification.md`; Gates 3, 3b and 4 have since been released (above).

**Current contract and exact file list:** `docs/plans/2026-10-19-policy-commission-phase-2a/implementation_plan.md`.
It supersedes the Phase 1 §8 deferred snapshot design below and every earlier staged-capture/session design.

**Summary:** four companion save functions delegate to the unchanged sale writers (D7 adds a receipt-bearing
first-policy-edit companion) and, in the same transaction, record server-proven operation evidence and the immutable
commission capture inside an error boundary with a soft calculation-start budget, so a commission failure never invalidates a
legitimate sale. A restricted NOLOGIN/NOBYPASSRLS writer owns the tracking functions; six RLS tables hold evidence,
captures, estimates, four installments, manual receipts and audit events. Own/Others permissions are enforced on the
server; sellers own their records; no Agency Group peer access. Frozen submissions replay byte-identically until
authoritative reconciliation.

---

## 2026-10-18 — DOCS / SECURITY, APPROVED: D0 repository closeout (filename reconciliation and durable release record; repository only)

**Status:** Chris approved the repository-only D0 closeout on 2026-10-18.
- Branch `claude/d0-repository-closeout` from `origin/main` `f3d9b0ccf08d692cef6bd39a11cb32fb4e20443f`.
- Commit, push and a draft PR are approved; the merge needs Chris's separate final approval. Never push directly to `main`.
- **No further production mutation is authorized:** no `apply_migration`, rollback execution, SQL or history repair,
  permission re-grant, account change or setting change. Supabase "Deploy to production" stays OFF.
- This rename does not resolve the other migration-version discrepancies (invariant #30).
- None of D6, C1/C2, the contact guard, F8, P5, D16, D17, the hierarchy repair or any dialer work is included.

**What is being recorded:** D0 was applied once to production on 2026-10-18 under its own separate approval, through
`apply_migration`. It was recorded as **`20261018060615 / seal_list_unrestricted_users`** (authored as
`20261018023911`). The durable release record is `docs/security/2026-10-18-d0-release.md`.

**Change:**
1. **Rename both files, byte-for-byte** (`git mv`, R100; no copy left under the old name):
   - `supabase/migrations/20261018023911_seal_list_unrestricted_users.sql` → `supabase/migrations/20261018060615_seal_list_unrestricted_users.sql`.
     3606 bytes, sha256 `b5e89fd8fee33edae2f078fa13a185a8b66b1c2010719e2295d8882a9730c9f3`.
   - `supabase/migrations/rollback/20261018023911_seal_list_unrestricted_users.rollback.sql` → `supabase/migrations/rollback/20261018060615_seal_list_unrestricted_users.rollback.sql`.
     3409 bytes, sha256 `051c79eaa76acc7b44e7d62c26b33c29c0c07bc31890000d36d25d15b867707a`.
2. **References:**
   - the runner's `MIG`/`ROLLBACK` paths and its status header;
   - the workflow's header comment.

   Test behaviour, permission guards and workflow triggers are unchanged; the path globs already match the new names.
   The runner keeps mode 100755. `supabase/tests/seal_list_unrestricted_users.sql` has no filename or status reference
   and stays unchanged.
3. **Status:**
   - the AGENT_RULES #20 note says applied, keeping the never-re-grant rule;
   - the earlier D0 entries here and in `WORK_LOG.md` keep their text and gain a superseded pointer;
   - a newest-first `WORK_LOG.md` closeout entry is added.
4. **Durable record:** `docs/security/2026-10-18-d0-release.md` (new).

**Files (exactly eight paths):**
1. `supabase/migrations/20261018023911_seal_list_unrestricted_users.sql` → `supabase/migrations/20261018060615_seal_list_unrestricted_users.sql` (rename)
2. `supabase/migrations/rollback/20261018023911_seal_list_unrestricted_users.rollback.sql` → `supabase/migrations/rollback/20261018060615_seal_list_unrestricted_users.rollback.sql` (rename)
3. `scripts/run_seal_list_unrestricted_users_tests.sh`
4. `.github/workflows/seal-list-unrestricted-users.yml`
5. `implementation_plan.md` (this entry)
6. `WORK_LOG.md`
7. `AGENT_RULES.md`
8. `docs/security/2026-10-18-d0-release.md` (new)

**Verification:**
- Run the D0 suite against the renamed files on a throwaway loopback PostgreSQL with synthetic data only.
- Run `npx tsc --noEmit` and `npx tsc -p tsconfig.app.json --noEmit`, compared with base `f3d9b0c`.
- Check both SQL files are byte-identical before and after.
- Check no active test or workflow reference names the old files.
- Draft-PR CI: the four path-filtered checks that passed at `5744ee0`:
  - Seal list_unrestricted_users verification (`postgres:17.6`);
  - Dialer DNC integrity;
  - Reporting integrity;
  - SMS consent integration.

  Normal Vercel previews run.
- **Supabase preview.** This PR changes `supabase/migrations/`, so the Supabase GitHub integration will attempt an
  automatic preview.
  - Chris's closeout approval allows preview usage only within the existing one-D0-preview authorization (one
    automatically created D0 preview branch). That authorization is unused: the PR #457 preview was cancelled before
    any branch was created.
  - At 06:53:56 UTC, `list_branches` showed the 3-branch limit still full (main, #294, #378), so the attempt is expected to
    be cancelled.
  - No Supabase branch, limit or setting is created, reset, deleted or changed to influence it.
  - Its outcome is reported exactly as observed. A pass would not convert the PR #457 accepted exception
    (NOT PASSED) without Chris's decision.

**Evidence handoff:**
- A sanitized evidence export and a checksum manifest are attached to the handoff, not committed. The scratchpad
  originals stay unchanged.
- No raw session log, credential, token, profile data or unrelated security detail is committed.
- A checksum computed now is not proof of what was recorded at apply time; the record says which values were captured
  when.

---

## 2026-10-18 — SECURITY, APPROVED FOR ISOLATED LOCAL BUILD AND TEST ONLY: seal `public.list_unrestricted_users()` (D0)

> **Superseded status (2026-10-18 closeout):** this entry records the local build stage and is kept as written. D0 was
> later committed, merged (PR #457, merge `f3d9b0c`) and applied to production once, recorded as
> `20261018060615 / seal_list_unrestricted_users`. The files were then renamed from `20261018023911`. See the closeout
> entry above and `docs/security/2026-10-18-d0-release.md`.

**Status:** Chris approved D0's isolated local build and test on 2026-10-18. Local branch `claude/seal-list-unrestricted-users` from `origin/main` `e2ddef261e0288a058f8bf1eaa6f9c1ace8d7881`. **Not committed, not pushed, no PR, no merge, no Supabase branch, NOT applied to production.** Each of those is a separate decision. No `#APPROVE_RLS_CHANGE` is granted or needed for this item, and none of D6, C1/C2, the contact guard, F8, P5, D16, D17 or the hierarchy repair is part of it.

**Problem (read-only evidence, 2026-10-17/18):** `public.list_unrestricted_users()` is `SECURITY DEFINER`, owned by `postgres` (BYPASSRLS), body `SELECT * FROM public.profiles;`, and executable by `PUBLIC`, `anon` and `authenticated`. Anyone holding the public anon key can read every agency's profiles through `/rest/v1/rpc/list_unrestricted_users`. It has no callers:
- The repository holds only its generated type entry (`src/integrations/supabase/types.ts`), its baseline definition and two historical prose mentions. There is no `.rpc(...)` call.
- Production has zero `pg_depend` dependents and no policy, view or function reference to it, and logged no request to it in the 24 hours inspected.

**Preimage (production, under `search_path = "$user", public, extensions`):** `md5(pg_get_functiondef) = 41b9e7d550c0d013c9306db9dd2b7b27`; owner `postgres`; `prosecdef = true`; ACL `{=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}`. The fixture reproduces this exactly (the same md5 on PostgreSQL 16.15). It is never changed to make a test pass.

**Change (one migration, one top-level `DO`):**
- Guard: refuse unless the function exists with the exact md5 (computed under the pinned search_path), owner, `SECURITY DEFINER` and preimage ACL. Also refuse if any catalog-tracked object depends on it (`pg_depend`; invariant #37). `lock_timeout` is 1 s.
- `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated`. `postgres` (owner) and `service_role` keep EXECUTE, as intended.
- Postconditions: ACL exactly `{postgres=X/postgres,service_role=X/postgres}`, no effective EXECUTE for `anon` or `authenticated` (inherited grants included), EXECUTE for `service_role`, definition unchanged.
- Then restore the caller's `search_path` and `lock_timeout`, and `NOTIFY pgrst, 'reload schema'`, which is delivered only on commit.
- Nothing is dropped, and no data is read or written.

**Rollback:** **"Re-assert only. Not an inverse. Never re-grants EXECUTE."**
- It never grants EXECUTE to `PUBLIC`, `anon` or `authenticated`, and never revokes from `postgres` or `service_role`.
- It refuses, changing nothing, if `postgres` or `service_role` would be left without EXECUTE, or if its REVOKE would change the ACL while dependents exist.
- No inverse is provided. After the rollback runs, re-applying the forward migration is refused by its preimage guard, as intended.

**Tests:** these are database-role verification on a throwaway local cluster. They are not proof of PostgREST, browser or PostgreSQL 17.6 behaviour. Each scenario starts from a fresh clone of the template; S5 and the S7 re-apply deliberately reuse the database they just sealed.
- S0 reproduction: before the seal, `anon` and `authenticated` read both synthetic agencies.
- S1 `anon`, and S2 the `authenticated` role, get `42501 permission denied for function list_unrestricted_users`. Claims are set for realism only; the function reads none.
- S3 `service_role` and `postgres` still read everything.
- S4 exact ACL, definition and data, checked from a fresh connection.
- S5 replay refused. S6 definition drift and ACL drift refused, leaving the drifted state untouched.
- S7 covers the rollback:
  - its header is verbatim, and it keeps the seal;
  - re-applying the forward migration afterwards is refused;
  - on an unsealed database it seals;
  - with a dependent present it refuses.
- S8: a test-only `ddl_command_end` event trigger raises at the REVOKE, in autocommit and `--single-transaction`, and a fresh connection still sees the preimage. On its own S8 cannot tell a single `DO` from a split file; S9 and S11 cover that.
- S9 checks the shape of the migration file:
  - exactly one top-level `DO` (procedural `BEGIN`/`END` allowed), with only comments and whitespace outside it;
  - no other statement or psql metacommand, and no transaction control (or `CALL`) inside, scanning the raw body;
  - complete command-tag output exactly `DO`.
  
  It rejects split, internal-`COMMIT`, hidden-`COMMIT`, `CALL`, upper-case-tag, trailing-statement and metacommand variants, each for its asserted reason. The split variant is also caught by the tag check; the `COMMIT` variant only by the static check.
- S10 dependency refusal: a real catalog-tracked dependent (a view) in a fresh database makes the real migration fail with its specific error. A fresh connection still sees the original ACL and definition. This does not replace the separate caller/reference inventory.
- S11: a re-grant injected right after the REVOKE makes the migration's own postcondition, and separately the rollback's, refuse. A fresh connection then sees the prior state.
- S12: the migration still seals under a hostile session `search_path` (`pg_catalog`).
- S13: a concurrent uncommitted catalog lock makes the migration fail within about 1 s (lock timeout), leaving the preimage.
- S14: `NOTIFY pgrst` is delivered after the migration and after the rollback, and not after a refused replay.
- N1: revoking from `anon` and `authenticated` but not `PUBLIC` must fail S1 and S2.
- N2: a standalone `REVOKE` run with `psql -X -v ON_ERROR_STOP=1 -f` in autocommit finishes and commits, and a later separate top-level statement fails. A fresh connection sees the committed ACL, and statement 3 never runs. This is why the migration must be one statement.

**Files (exactly eight):**
1. `supabase/migrations/20261018023911_seal_list_unrestricted_users.sql`
2. `supabase/migrations/rollback/20261018023911_seal_list_unrestricted_users.rollback.sql`
3. `supabase/tests/seal_list_unrestricted_users.sql` (fixture and assertion library)
4. `scripts/run_seal_list_unrestricted_users_tests.sh` (accepts only `postgres(ql)://postgres[:password]@127.0.0.1|localhost:<port>`; refuses `PGHOSTADDR`/`PGSERVICE`; proves a loopback server, superuser and synthetic scope before every destructive step, fixture clone and cleanup; never prints the URL)
5. `.github/workflows/seal-list-unrestricted-users.yml` (existing path-filtered `pull_request` trigger plus `workflow_dispatch`, no push trigger)
   - It runs `postgres:17.6` through the repository's host-network `docker run` pattern (as in `dialer-dnc-backend.yml`), listening on 127.0.0.1 only. A published-port service container would present its bridge address to the runner's loopback proof.
   - It is authored only and unverified until a PR runs it.
6. `implementation_plan.md` (this entry)
7. `WORK_LOG.md` (newest-first entry with the actual results)
8. `AGENT_RULES.md` (one scoped invariant #20 note, added after local testing: authored and tested locally, NOT applied to production)

**Local operations:**
- The throwaway PostgreSQL 16 cluster runs as the `postgres` OS user on 127.0.0.1:55448, and only this run's cluster is removed afterwards.
- Expected failures are captured explicitly.
- Also run `npx tsc --noEmit` and `npx tsc -p tsconfig.app.json --noEmit`, compared with the unchanged base.

**Later and separately gated (not approved):**
- **Commit and push.** Before any remote publication, verify what automatic preview branching would do and what it would cost. A preview database is built from the baseline replay, not production history, so D0's exact ACL and md5 guard may refuse there if its ACL differs in any element or order (unverified).
- **PR.**
- **Merge.** First confirm that automatic production deployment is still OFF.
- **Production apply** through `apply_migration`, after re-capturing the preimage.
- **Rename** the migration and rollback files to the recorded version with identical bytes, and update the runner, suite and workflow references together (invariants #25 and #35 pattern).
- **`list_migrations`.**
- **Targeted security advisors:** 0028 and 0029 should clear for this function and 0011 stays. Unrelated changes are reported separately.
- **Context snapshot.**

---

## 2026-10-17 — IMPLEMENTED (amended scope approved by Chris at `cc8a2b4`; draft PR, not merged or deployed): Phase 1 policy commission preview (ConvertLeadModal, AddClientModal, RecordPolicyModal)

**Status:** implemented on branch `claude/commission-policy-preview` (from `main` `95009d1`) and opened as draft PR #455; not merged or deployed. Chris decided P1–P4 on 2026-10-17 (below). No migration, RPC, RLS, Edge Function or production data has been changed; production access was read-only catalog and count inspection. Chris approved this amended scope on 2026-10-17 — frontend-only and preview-only, with no migrations, backend changes or production deployment — and it is implemented on the same branch exactly within §6 (see **As built** below). The text from §1 onward is the approved plan, kept as approved. This document is public and carries no compensation data (commission invariant D1): no rates, carrier or product names, or examples from the private grid.

**Decisions (Chris, 2026-10-17)**

| | Decision |
|---|---|
| **P1** | **Direct lookup.** The credited agent's level comes from a direct, permission-gated, organization-scoped profile read. No new RPC or migration. "View Own Commission Percentage" governs the signed-in user's own estimate and "View Others' Commission Percentage" governs another agent's; the two are evaluated independently. Existing contact authorization and downline restrictions stay in force, and the permission grants no broader client or profile access. Any unresolved authorization, owner, organization or permission fails closed. This is the existing screen-level model, not database secrecy. Profile permissions and self-edit behavior are not changed. |
| **P2** | **Final Expense.** Candidates are only the matched carrier's whole-life products, and the agent must select the exact actual product. Never auto-select, substitute, fuzzy-match another carrier, or assume all whole-life products are Final Expense. If there is no exact supported product, show a compact unavailable state; the ordinary save still works. |
| **P3** | **Preview only.** §8 is **DEFERRED and NOT approved**: no snapshot table, RPC, migration, sale-payload change or post-save write. Previews are never presented as saved, earned, booked or paid commission. |
| **P4** | **Where it shows.** Creating a client, converting a lead, recording a policy, and the existing first-policy-entry path of client edit. Not ordinary edits of an existing policy. The preview never creates a sale event. |

### As built (2026-10-17)
**Files:** exactly §6 — 5 new application files, 4 new test files, 3 modals (+16 lines in total), the harness-only mock in the 3 existing modal tests, and the 3 docs. No migration, RPC, RLS, Edge Function, dialer file, sale module or calculator-engine change.

**Refinements within the approved scope (for review):**
1. Validation reuses the calculator's Zod `validateCalculatorForm` (age, premium, term membership) instead of a second, separately named schema; product membership is structural, since only grid candidates can be selected.
2. `usePreviewSelection` / `PreviewSelection` live in `usePolicyCommissionPreview.ts` rather than `PolicyCommissionInputs.tsx`, so the component file exports only a component (ESLint `react-refresh/only-export-components`).
3. Preview controls use explicit `htmlFor`/`id` labels. The real-browser check found that wrapping labels gave each select an accessible name containing its option text.
4. Age prefill is stricter than §5's wording: a real date of birth that cannot give a valid age on the Sold Date (later than the Sold Date, over 100, or no valid Sold Date) leaves the age blank instead of falling back to a stored age.
5. The panel stays hidden until a carrier is entered, so "No matching product" never appears before there is a carrier to match.
6. For another agent, the engine's "Not available at your contract level." reads "Not available at this agent's contract level."
7. D1: names in the new tests do not appear in the private grid, and the new tests' expected amounts use only synthetic fixture values that do not appear in it (read-only, value-free check). No production values were copied.
8. Post-PR correction (Chris's owner-cache check): the credited owner is never served from cache. It is re-read on every mount, with an owner cached by an earlier open ignored. It is re-checked on window focus and every 15 seconds while open, and a failed re-check hides the figures. While a modal stays open, a reassignment made elsewhere shows within about 15 seconds; a server push would be needed to remove that window entirely.

**Verification:** see the newest `WORK_LOG.md` entry and draft PR #455.

**High-priority follow-up (separate task, not part of this feature):** the Team Leader hierarchy predicate (`is_ancestor_of` / `hierarchy_path`) is unreliable in production. It is recorded in `AGENT_RULES.md` › Known Tech Debt. No hierarchy data or permission was changed here.

### 1. Goal
Show a compact emerald estimate directly below each policy's details while the agent enters it:

> Estimated first-year commission: $X
> Estimated advance (75%): $Y

It recalculates on every input change, reusing the Commission Calculator's grid context, matching rules and exact arithmetic unchanged. It never blocks or alters a save. In multi-policy conversion every policy gets its own estimate, and they are never summed.

### 2. Findings that shape the design (read-only)
| Area | Finding | Consequence |
|---|---|---|
| Engine | `calculateEstimate(context, level, {productId, age, term, monthlyPremium})` returns `estimate`, `unavailable` or `configuration_error`. `estimateCommission` computes monthly × 12 × rate / 100, then the advance as `ADVANCE_PERCENT` (75) of that, in exact BigInt rationals. A stored 0 rate is a real $0; a missing rate is unavailable; ambiguous variants are a configuration error. | Reused unchanged; no parallel engine. |
| Money | `formatUsd(value: Rational)` rounds half-up to cents itself (`money.ts:48`). | Use `formatUsd(estimate.firstYearCommission)` and `formatUsd(estimate.advance)` directly. Never `formatUsd(toCents(...))`. |
| Grid context | `get_commission_calculator_context()` returns the selected active grid (id, revision, levels), active products, variants and rates as exact text, plus **the caller's own** level only. `useCommissionCalculatorContext(enabled)` caches it under `commissionCalculatorKeys.context(userId, orgId)` with a 60 s staleTime, disabled under View As. | Reuse the hook, so the preview and the calculator page share one cache. |
| Categories | The DB CHECK and `CompCategory` allow only `term`, `whole_life`, `iul`. The CRM's `PolicyType` adds "Final Expense". | P2 mapping (§5). |
| Credited agent (server) | Conversion credits the **stored** `leads.assigned_agent_id` (live `convert_lead_to_client_atomic` inserts it from the row locked `FOR UPDATE`). Manual create credits the owner `Contacts.handleAddClient` passes, which is the effective viewer. First-policy edit and record policy credit the stored `clients.assigned_agent_id`, which `insert_policy_sale` writes into `wins.agent_id`. **The Dialer maps the modal's `lead.assignedAgentId` from `claimed_by` first** (`DialerPage.tsx:238`), so that prop can differ from the agent the server credits. | Read the stored owner (§3). Never trust the prop. |
| Team Leader scope | The sale writers' Team Leader predicate is `is_ancestor_of`. Contacts' Team scope uses the same predicate through `get_contact_scope_agents`. In production, `is_ancestor_of` holds for only 3 of 11 upline links (the `hierarchy_path` defect documented in `supabase-users.ts`). The `upline_id` resolver `getAgentScopeIds` is broader. | Use the narrower, server-matching `get_contact_scope_agents` (§4). |
| Others' level displays | Existing `CommissionGate metric="View Others' Commission Percentage"` sites (AgentModal, UserProfileTab, the Contacts agents table) read through `usersApi`/`rowToUser`, which maps a missing level to `"0%"`. | Read the raw `commission_level` column so a missing level stays missing (§4). |
| Age | `calculateAge` measures to *today* and clamps a future DOB to 0. `parseDOB` is an import normalizer that accepts Excel serials and 2-digit years. `clients` has no DOB or age column. | Strict prefill helper (§5); manual age in AddClient and RecordPolicy. |
| Controls | All three modals use native `<select>`; the calculator uses Radix Select. | Native selects styled like the host fields. |
| Sale payloads | `p_client` / `p_policy` are hashed into `private.policy_sale_receipts`; unknown keys are refused. | Preview fields never enter any payload. |
| Existing tests | `recordPolicyModal.test.tsx`, `addClientSale.test.tsx` and `convertLeadModalPolicyFields.test.tsx` mount the real modals open without a `QueryClientProvider`. Every other suite that renders these modals either mocks them or leaves them closed. | A harness-only change to those three (§6). |
| Open PRs | #398 touches only `src/underwriting/ui/commission.ts`. #442, #444 and #451 don't touch the planned files. | No conflict beyond newest-first doc entries. |

### 3. Credited agent
| Surface | Credited agent | How it is resolved |
|---|---|---|
| ConvertLeadModal (Contacts, FullScreenContactView, DialerPage, FloatingDialer) | Stored lead owner | `leads.select('assigned_agent_id').eq('id', lead.id).eq('organization_id', org).maybeSingle()`. The query key includes the lead id and the prop's `assignedAgentId`, so a claim while the modal is open refetches. NULL → "No assigned agent". |
| AddClientModal, new client | The signed-in user. Contacts passes the effective viewer as owner; outside View As that is the signed-in user, and under View As the preview is hidden. | No read. |
| AddClientModal, first-policy edit | Stored client owner | `clients.select('assigned_agent_id').eq('id', client.id).eq('organization_id', org).maybeSingle()` |
| RecordPolicyModal | Stored client owner | The same read by `clientId`. The modal's props are unchanged. |

A missing row, read error, NULL owner or organization mismatch means no estimate.

### 4. Authorization and contract level (P1)
The operator is the signed-in, non-impersonating viewer (`useEffectiveViewer`). Organization-wide access is decided only by `isOrganizationWideViewer`, never by `useOrganization().isSuperAdmin` (invariant #31).

| Credited agent | Required |
|---|---|
| The operator | "View Own Commission Percentage" (Admin and Super Admin have full access) |
| Another agent; operator is Admin or Super Admin (`isOrganizationWideViewer`) | "View Others' Commission Percentage" (full access), and the agent's profile in the operator's organization |
| Another agent; operator is Team Leader | "View Others' Commission Percentage", and the agent in the operator's existing Contacts Team scope (`get_contact_scope_agents`: self plus `is_ancestor_of`, the sale writers' predicate) |
| Another agent; operator is Agent | Never. An Agent's hierarchical profile scope is self only. |

- **Independent checks.** The other-agent path never consults "View Own…", and the own path never consults "View Others'…".
- **Profile read.** It runs only after the permission and scope checks pass: `profiles.select('id, first_name, last_name, email, commission_level').eq('id', agentId).eq('organization_id', org).maybeSingle()`. It keeps the raw value; `rowToUser` is not used.
- **Strict level.** Then comes the existing strict `parseContractLevel` plus grid membership. Missing, malformed or off-grid produces no estimate and is never defaulted, nearest-matched or replaced. For another agent the message is phrased about that agent.
- **Fail closed.** No figures while permissions are loading or errored, while the viewer is unresolved, or while the owner, team scope or profile is loading, errored or missing. An organization mismatch also blocks figures.
- **Operator's own level.** The context RPC still returns it. When only the others' path applies, it is never read or shown.
- **Unchanged.** Profile RLS, grants and permissions, and the open self-edit follow-up (calculator plan §11).
- **Known limit, not fixed here.** The `hierarchy_path` defect can hide estimates for part of a Team Leader's downline. This matches what the server's own predicate allows.

### 5. Inputs, matching (P2), state and loading
**Inputs (per policy, inside the panel).** None is required to save, none is persisted, and none enters a payload.
- **Product:** a native select.
- **Term length:** only when the chosen product's variants are termed (`supportedTermLengths`).
- **Insured age:** a whole number from 0 to 100.
- **Premium:** the policy's existing Monthly Premium field.

**Matching.**
- **Categories:** Term → `term`; Whole Life → `whole_life`; IUL → `iul`; Final Expense → `whole_life` (candidates only). A blank or unknown type has no candidates.
- **Carrier:** an exact match of the policy's carrier text to `comp_products.carrier`, after trimming and ignoring case. No fuzzy or cross-carrier matching.
- **Candidates:** the selected grid's active products in the mapped categories for that carrier, sorted by product name. Nothing is ever auto-selected, even when there is only one candidate. For Final Expense this lists the carrier's whole-life products without claiming they are Final Expense; the agent's choice names the actual product.
- **Estimate:** the unchanged `calculateEstimate` then applies variant matching, the exact level, the missing-rate and stored-zero rules, and ambiguous → configuration error.

**Age prefill (ConvertLeadModal only).**
- Prefer the age on the row's Sold Date, from a strict ISO `YYYY-MM-DD` `lead.dateOfBirth` that is a real calendar date, not after the Sold Date, giving an age of 0–100.
- Otherwise use `lead.age` if it is a whole number from 0 to 100; otherwise leave it blank.
- While untouched, the age follows the row's Sold Date. Once edited, the agent's value stays. The other modals start blank.

**Validation.** A Zod `policyPreviewInputSchema` covers age, a product drawn from the candidates, and a term drawn from the supported terms. It reuses the existing `validateCalculatorForm` premium rule (positive, at most 2 decimals). Incomplete input shows a short hint, never a form error.

**Reset rules.** These are derived on the same render the change happens, not in a later effect.
- A session (user), organization or grid change resets product, term and age.
- A grid revision, policy type or carrier change keeps product and term only while still valid, otherwise clears them.
- A credited-agent change keeps a valid product and term, but withholds figures until that agent's level has loaded.
- A lost permission clears the selection.
- Figures are recomputed from the current inputs on every render and never stored.

**Caching and stale responses.**
- **Grid context:** the shared calculator query.
- **Owner, team-scope and profile reads:** keyed `["commission-preview", kind, userId, orgId, id]`, with a 60 s staleTime, `retry: false` and no placeholder data.
- **No per-keystroke requests:** typing a premium, age, product or term makes no request.
- **Stale results:** a profile result is used only if its `id` equals the current credited agent.

**View As.** The hook returns `hidden` before anything else. Every query is disabled, and no query data, cached or fresh, is read or rendered.

**Isolation.**
- The panel never touches the Save button, validation, payloads, request IDs or callbacks.
- It sits inside a small local error boundary that renders nothing on error. The app's `ErrorBoundary` is a full-page fallback and isn't suitable. A preview failure therefore cannot unmount a modal or block a save.

### 6. Exact file list
**New — application**
1. `src/lib/commission/policyPreview.ts`: pure. Category map, carrier match, candidates, strict age prefill, preview Zod schema, access decision, credited-level resolution (wraps `parseContractLevel`), `previewEstimate` (calls `calculateEstimate`).
2. `src/lib/commission/previewApi.ts`: the three org-scoped reads (`fetchCreditedOwner`, `fetchCreditedAgentProfile`, `fetchTeamScopeAgentIds`, which uses the existing `get_contact_scope_agents`). Zod-parsed rows, with `.maybeSingle()` wherever zero rows are possible.
3. `src/hooks/usePolicyCommissionPreview.ts`: combines viewer, permissions, View As, the shared context query and those reads into one state.
4. `src/components/commission/preview/PolicyCommissionEstimate.tsx`: the panel, its states and the local error boundary. Under 200 lines.
5. `src/components/commission/preview/PolicyCommissionInputs.tsx`: the product, term and age controls. Under 200 lines.

**New — tests**
6. `src/lib/commission/__tests__/policyPreview.test.ts`
7. `src/hooks/__tests__/usePolicyCommissionPreview.test.tsx`
8. `src/components/commission/preview/__tests__/PolicyCommissionEstimate.test.tsx`
9. `src/components/contacts/__tests__/policyCommissionPreviewModals.test.tsx`

**Modified — application (surgical)**

10. `src/components/contacts/ConvertLeadModal.tsx`: an import plus one panel per policy row after its Dates block (about +12 lines). `PolicyRow`, the schemas, payload building and callbacks are untouched. The file is already 479 lines; it gets no refactor.
11. `src/components/contacts/AddClientModal.tsx`: an import plus one panel below the policy fields. It shows when `hasClientPolicyEvidence(form) && (!initial || !hasClientPolicyEvidence(initial))`, the same condition the save uses for a new sale (about +8 lines, roughly 202). `handleSubmit` is untouched.
12. `src/components/contacts/RecordPolicyModal.tsx`: an import plus one panel after Sold Date (about +5 lines).

**Modified — existing tests (harness only, no assertion changes)**

13. `src/components/contacts/__tests__/recordPolicyModal.test.tsx`
14. `src/components/contacts/__tests__/addClientSale.test.tsx`
15. `src/components/contacts/__tests__/convertLeadModalPolicyFields.test.tsx`

Each gains one `vi.mock` of the panel module rendering `null`, because these harnesses mount no `QueryClientProvider`. The real panel inside each real modal is covered by file 9. If the full suite reveals any other existing test that needs a change, I stop and return for approval rather than edit an unlisted file.

**Docs:**
16. `implementation_plan.md`: as-built record.
17. `WORK_LOG.md`: a newest-first entry.
18. `AGENT_RULES.md`: one paragraph under the Commission grids invariant recording the preview contract.

**Not committed:** a throwaway browser harness in the session scratchpad.

**Unchanged (explicit):** `DialerPage.tsx`, `FloatingDialer.tsx`, `TwilioContext.tsx`, `Contacts.tsx`, `FullScreenContactView.tsx`, `supabase-conversion.ts`, `supabase-clients.ts`, `policySaleRecording.ts`, `clientSaleForm.ts`, `policyIdentity.ts`, `src/lib/commission/{api,calculator,estimate,matching,money,contractLevel,schemas,types}.ts`, `src/hooks/useCommissionCalculator.ts`, `src/hooks/usePermissions.ts`, `src/components/commission/calculator/**`, the synthetic grid fixture (reused as is), and all of `supabase/**`.

**Integration contracts preserved:**
- **Modals:** no change to any modal's props, callbacks, request IDs, `inFlight` or `loading` guards, or close behavior.
- **ConvertLeadModal:** still calls `onSuccess(clientId)` then `onClose()`. DialerPage sets `conversionSucceededRef` synchronously before awaiting `proceedSaveAndNext` or `proceedSaveOnly`. Cancel and `onOpenChange` still go to `onClose`, which is blocked while loading.
- **FloatingDialer:**
  - Its ConvertLeadModal `open`/`lead` gating stays (`lead` is null when the call scope no longer matches), as do its `conversionCallRef` close guard and the `onSuccess` re-checks.
  - Its RecordPolicyModal remount key, `open` gating and `onSaved` re-checks are untouched.
  - When `open` is false or `lead` is null, the panel isn't mounted and requests nothing.
- **No new writes:** the panel writes no calls, queue, lock, disposition, claim or telemetry data, and adds no `await` to any save path.

### 7. Display
- **Figures:** exactly the two lines in §1, from `formatUsd(estimate.firstYearCommission)` and `formatUsd(estimate.advance)` on the engine's exact Rationals. The "75" comes from `ADVANCE_PERCENT`.
- **Another agent:** one compact line above, "For {First Last}" (the email if there is no name). With neither a name nor an email, there is no estimate.
- **Styling:** `rounded-md border border-emerald-500/30 bg-emerald-500/10`, figures in `text-emerald-700 dark:text-emerald-300 tabular-nums`, one column at 390 px.
- **Hidden (nothing rendered):**
  - when not eligible under P4, or under View As;
  - while permissions, viewer, owner or profile are still loading;
  - when not permitted for this credited agent, or the agent is outside the Team scope;
  - when the agency has no calculator grid or no access.
- **Muted single line (never green, never a figure):**
  - a read error ("Commission estimate unavailable");
  - "No assigned agent";
  - a level problem;
  - "No matching product on your agency's comp grid";
  - hints ("Choose a product", "Enter age");
  - the engine's existing unavailable messages, with a configuration error reported as unavailable.
- **Real zero:** a stored zero rate shows $0.00.
- **Copy:** no explanatory paragraphs, footnotes or dashboard.

### 8. Persisted estimate snapshot — DEFERRED, NOT APPROVED FOR IMPLEMENTATION (P3)
**Superseded (2026-10-19):** not a current design. The current saved-commission contract is `docs/plans/2026-10-19-policy-commission-phase-2a/implementation_plan.md`.

Nothing in this section is built in Phase 1: no table, RPC, migration, payload change or post-save write. The first draft's design is kept below for a future, separately approved phase. If it is revived, it also needs an explicit Agency Group peer-read decision: VISION requires one for new tables, and peers can read `wins`.

```sql
-- DEFERRED REFERENCE DESIGN — NOT APPROVED, NOT TO BE AUTHORED IN PHASE 1
CREATE TABLE public.policy_commission_estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  policy_id uuid NOT NULL REFERENCES private.policy_identities(policy_id),
  win_id uuid NOT NULL REFERENCES public.wins(id),
  credited_agent_id uuid NOT NULL REFERENCES public.profiles(id),
  grid_id uuid NOT NULL, grid_revision bigint NOT NULL, grid_name text NOT NULL, grid_effective_date date NOT NULL,
  product_id uuid NOT NULL, variant_id uuid NOT NULL,
  category text NOT NULL CHECK (category IN ('term','whole_life','iul')),
  carrier text NOT NULL, product_name text NOT NULL,
  insured_age integer NOT NULL CHECK (insured_age BETWEEN 0 AND 100), term_years integer CHECK (term_years > 0),
  contract_level integer NOT NULL CHECK (contract_level BETWEEN 1 AND 999),
  rate_percent numeric NOT NULL CHECK (rate_percent BETWEEN 0 AND 300 AND rate_percent = round(rate_percent, 2)),
  monthly_premium numeric NOT NULL CHECK (monthly_premium > 0 AND monthly_premium = round(monthly_premium, 2)),
  annual_premium numeric NOT NULL, first_year_commission numeric NOT NULL,
  advance_percent numeric NOT NULL DEFAULT 75 CHECK (advance_percent = 75), advance_amount numeric NOT NULL,
  calculation_version text NOT NULL DEFAULT 'policy-preview-v1',
  calculated_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, win_id),
  CHECK (annual_premium = monthly_premium * 12),
  CHECK (first_year_commission = annual_premium * rate_percent / 100),
  CHECK (advance_amount = first_year_commission * advance_percent / 100)
);
```
The reference writer would be a post-commit, idempotent, server-recomputing RPC keyed on `win_id`, with no client-supplied rate, level, premium or amount. Its reads would be limited to the credited agent, Admin and upline. That remains deferred design text only.

### 9. Rules re-read for conflicts (AGENT_RULES.md, VISION.md, newest WORK_LOG.md)
No conflict. These rules shape the design:
- **Commission grids invariant:** estimate only, a screen-level permission (D3), no query under View As, strict and never-defaulted contract levels, exact values rounded only for display.
- **§3 downline scoping:** query-enforced and fail-closed (§4).
- **#31 effective viewer** (§4).
- **#11 conversion gating and the Dialer callback order** (§6 contracts).
- **#34, #35, #40 and the Oct 3 sale-recording note:** no change to writers or payloads.
- **#36:** guarded async results (§5).
- **#28:** production stays read-only.
- **#6 feature-before-permissions:** satisfied, since this ships with its gates.
- **VISION:** the dark command-center look; the peer-read rule (§8).
- **Chris's minimal-copy rule** (§7).
- **WORK_LOG:** the newest entry is the live Sold Date release (#453); no newer work touches these files.

### 10. Verification
**Fresh baseline on `95009d1` first (no historical count assumed):**
- the strict app typecheck (`npx tsc -p tsconfig.app.json --noEmit`) diagnostics, saved to the scratchpad;
- full Vitest per-file results with CI's inert Supabase environment;
- ESLint on the files to be touched.

Candidate results are compared against that baseline, with pre-existing failures reported separately from new ones.

**Pure:**
- the category map, including Final Expense: whole-life products of the matched carrier only, never another carrier, never auto-selected;
- exact carrier matching (case and spaces);
- termed and non-termed products, and inclusive age edges;
- an ambiguous grid, a missing rate, a stored zero ($0.00), and a missing or zero premium (no figure);
- missing, malformed and off-grid levels, for self and for another agent;
- strict age prefill: invalid or future DOB, leap day, age 101;
- **parity:** for the same inputs across the synthetic grid, the preview's amounts equal `calculateEstimate`'s and render byte-identically through `formatUsd`.

**Access (hook):**
- own and others evaluated independently: an other-agent estimate shows while "View Own" is off, and an own estimate shows while "View Others'" is off;
- each role: Admin, Super Admin, Team Leader inside and outside the Team scope, a team-scope error, and Agent;
- operator ≠ credited agent never uses the operator's level;
- a missing profile row, or one in another organization;
- permissions loading or errored;
- View As with a pre-seeded cache: nothing renders and nothing is fetched;
- a stale response (agent A's level arriving after a switch to agent B) is ignored;
- an organization or session switch resets the panel.

**Panel:**
- recalculation on every premium, age, product and term change, with fetch counters proving no extra requests;
- the reset rules;
- the error boundary keeps the modal alive.

**Modals:**
- **P4 visibility:** the panel shows on create, convert, record and first-policy edit, and not on an ordinary edit.
- **Multiple policies:** independent estimates with different products and premiums, and no total.
- **Payloads:** deep-equal arguments to `convert_lead_to_client_with_sales`, `create_client_with_sale`, `record_client_policy` and `update_client_with_policy_sale`, with and without preview interaction, so receipt hashes are unchanged.
- **One RPC call per save, so no duplicate wins.**
- **Save failure:** the form and preview are kept, and a retry reuses the same request ID.
- **Preview loading or error:** never disables Save.
- **ConvertLeadModal callbacks:**
  - `onSuccess(clientId)` runs once, before `onClose()`;
  - Cancel calls only `onClose`;
  - closing is blocked while loading.

**Dialer regression (unchanged files, existing suites):** CI's selection `npx vitest run dialer twilio teamOpen teamCampaign dncCheck`. It covers:
- DialerPage conversion: Save Only and Save & Next, cancel, and callback ordering via `conversionSucceededRef`;
- Team/Open queue and lock;
- FloatingDialer conversion and disposition.

Also run the contacts and conversion suites, the commission suites (`src/lib/commission src/components/commission src/components/settings/commission-grids`) and the full suite.

**Browser:** a throwaway local harness with the synthetic grid and mocked Supabase, never production, in Chromium at 1440×900 and 390×844. It covers:
- real native-select interaction for product and term;
- typing premium and age;
- multi-policy rows;
- the other-agent line;
- the unavailable states;
- no horizontal overflow.

Screenshots are inspected, not committed.

**Static:** `npx tsc --noEmit`, the strict app typecheck against the fresh base, ESLint on touched files, `npm run build`, `git diff --check`.

**D1:** before committing, the added fixture and test values are compared against the private grid through a read-only, value-free production count (zero matching product names or level-rate pairs). No production values are copied.

**No backend change**, so no SQL suites, migrations or Supabase mutations.

### 11. Out of scope
- snapshots, payout ledgers and reporting;
- booked, earned or paid commission;
- profile permission, RLS or self-edit changes;
- a `hierarchy_path` repair;
- new client columns or required fields;
- carrier or product catalogs;
- a configurable advance percent;
- any dialer change;
- merge, deploy, or production writes and test writes.
## 2026-10-17 — Google Sheets: fifth main reconciliation and runner re-pin (no production change)

Main moved to `95009d15` (#452, #453, #454). #453 added two production migrations, so production has 329 history rows (latest `20261017043757`). Nothing the Sheets migration uses changed (`docs/plans/2026-10-13-google-sheets-import/verification.md` §20).

- **Runner PR #451** is re-pinned to the new history: 329 rows before `record-history` and 330 after (`5aab5e06`, `verify-runner` green).
- **PR #442** merges the same main. Release artifacts remain byte-identical to `eaf988b`.
- **Phase C rollback target:** re-captured as `dpl_FQifs5hMooAKyRiGDZcjwj7FUEGB`. Capture it again after #451 merges.
- **Otherwise unchanged:** Chris's GitHub setup and GO come first. Then merge #451 and run `check`, `apply-migration`, `record-history` and `deploy-functions` as separately approved stages (release package §10.3).

---

## 2026-10-17 — Sold Date production release COMPLETE (PR #453)

**Owner approval and release:** Chris approved both backend migrations and the separately controlled frontend production merge/deployment. Reviewed feature head `4bde52a727ca47cc5c772e986a03f72e777fc050` passed all six CI workflows. PR #453 merged to `main` as `12901e5c18922239022afc1c9436df8b2df20c15`. The applied SQL bytes are unchanged by the migration filename reconciliation.

**Production:** Supabase AGENTFLOW CRM recorded `20261017043142_performance_sold_date_basis` and `20261017043757_performance_wins_sold_date_index`. The new index is valid/ready. Existing three-argument Dialer RPC hash `c6cddd40cb7e85a1fab4ac565f9ab59f` remains intact; new v2 hash `8d15902bc5577dbb7c3c1e91296e5740` is installed, with authenticated EXECUTE and no anonymous EXECUTE. No sale, RLS, Twilio, or queue mutation was made.

**Vercel:** Both Git-connected projects `agentflow` (deployment `dpl_5vRNhKc3p72a8HCwevHDASq3gVwD`, canonical `www.fflagent.com`) and `agentflow-life-insure` (deployment `dpl_4x7FnJkBmBZ93mbUSmHDk84RcdvL`) reached READY on exact merge `12901e5c`. Both production URLs served HTTP 200 with new hashed Vite assets. No error/fatal runtime logs appeared in the 30-minute deployment-scoped scans; as a client-side SPA, this is not equivalent to authenticated browser verification.

**Live readback:** Exactly 16 production wins / 16 distinct policy identities; no undated wins or changes to Teo's records. Scoped production RPC simulation confirms Teo Oct 16: 0, Oct 15: 3, current week: 5, and October total: 6 (Sold Date basis). Details and Recent Wins return the basis and separate Sold/Entered fields. Call/contacted/talk/session totals match between legacy and v2 Dialer reader for the tested campaign and day. Supabase advisors reviewed; known pre-existing security items remain separate. No authenticated browser walkthrough or real-agent UX/session refresh was performed; agents should refresh when their current call ends.

**Recovery:** Previous Vercel deployment first, then separately approved guarded database rollback if required. The historical writer, current-owner Reports basis, and production dialer calling path remain unchanged. No follow-up migration or another deploy is authorized by this closeout.

---

## 2026-10-17 — Sold Date production release reconciliation (PR #453; frontend approved, awaiting exact-head gate)

**Authority:** Chris separately approved the core backend migration, the performance index, and then the frontend production merge/deployment, conditioned on reconciliation and green CI. PR #453 base `f20b30b3`; reviewed implementation head `4bd60f3` before this documentation/filename-only reconciliation. No unrelated changes authorized.

**Backend already applied and read back in Supabase AGENTFLOW CRM (`jncvvsvckxhqgqvkppmj`):** `20261017043142_performance_sold_date_basis` and `20261017043757_performance_wins_sold_date_index`. The source SQL bytes are EXACTLY the reviewed authored files `20261017024606_…` and `20261017024610_…`; this commit renames the repository migration filenames to the recorded production versions without changing their blob SHA/content. The matching guarded rollback is renamed, not executed. Live function hashes and privileges were verified; the legacy Dialer function hash stayed `c6cddd40cb7e85a1fab4ac565a3c7949`. The new index is valid and ready.

**Production reconciliation before frontend merge:** 16 wins / 16 distinct policy identities; no undated wins. Teo's six late-entered Oct 16 sales belong to Sold Dates Oct 15 ×3, Oct 14 ×2, Oct 8 ×1. Date-based reporting verified Teo today 0, yesterday 3, week 5 and October 6; no live sale data was edited. No recent unended calls or live Dialer session heartbeats were observed during the approved backend release.

**Release gates:** (1) Re-run CI on the exact reconciled PR head; verify the merged `main` base and every enabled check (Supabase Preview may be skipped due to branch limits; native PostgreSQL CI must PASS). (2) Merge PR #453 to `main` only with clean status and exact-head guard. (3) Verify both Git-linked Vercel production targets (`agentflow`, `agentflow-life-insure`) are READY at the *merged commit SHA*, on their production URLs. (4) Perform post-deploy database/telemetry readback, Teo Sold Date reconciliation and request agents refresh after current calls. No unrelated migration, dialer, secrets, RLS or data mutation. (5) Record any unverified authenticated walkthrough as a limitation, not a PASS.

**Recovery:** prior frontend deployment first, then separately authorized guarded SQL rollback only if needed. Do not run the rollback automatically and do not remove v2 without a release decision. `WORK_LOG.md` contains the release-preparation checkpoint; backend SQL is already live even if UI deployment cannot complete.

---

## 2026-10-17 — BUGFIX, APPROVED FOR DEVELOPMENT AND TESTING ONLY: sales count on the actual Sold Date

**Status:** Chris approved implementation on October 17, 2026 for development and testing on branch `claude/agentflow-sold-date-reporting-2g35mk` (base main `91eabff`), followed by a draft PR. His decisions are recorded in §7. D2 changed from the original proposal: a versioned Dialer RPC sits alongside the unchanged legacy one. **Not approved:** applying production migrations, deploying, or merging into main. Each needs his separate explicit approval. Production sales, including Teo's rows, are never modified. The production Dialer and Twilio call path stay untouched.

**Plain summary:** the Leaderboard, TV, Dashboard, Goals, user performance and the Dialer currently count a sale on the day it was *typed in*. They should count it on its **Sold Date**. The fix moves every sales-period calculation to `wins.sold_date`. It keeps who gets credit, the one-policy-one-sale rules, entry timestamps and all permissions. Calls, talk time and appointments are unchanged. Reports already uses Sold Dates and stays untouched. No sale rows are edited.

### 1. Evidence (read-only, production `jncvvsvckxhqgqvkppmj`, 2026-10-17 02:14 UTC = Oct 16 19:14 PDT)

- **Data:** 16 wins, all in the home agency (America/Los_Angeles). Every row has a `sold_date`, a distinct `policy_id` and an agent. The other three organizations have no `company_settings` zone, so the shared readers already return the 55000 configuration state for them. There are no agency groups. PostgreSQL 17.6.
- **Teo:** six sales were entered Oct 16 between 12:48 and 13:03 PDT, through the normal new-sale path (`event_time_source='event'`). Their Sold Dates are Oct 15 ×3 (conversion, manual, Record Policy), Oct 14 ×2 and Oct 8 ×1. A second agent entered one sale on Oct 16 with Sold Date Oct 15. Overall, 11 of the 16 wins carry a `created_at` 1 to 12 agency days after their Sold Date.
- **Root cause:**
  - `private.performance_rows` buckets wins by `created_at`, including the rolling `recent_wins_7d`.
  - `get_performance_details` filters and orders policy rows by `created_at`.
  - `get_trusted_today_dialer_stats` counts wins by `created_at`.
  - Recent Wins shows only `created_at`.
  - All 14 live performance function bodies are byte-identical (prosrc MD5) to repository source. Live migration history ends at `20261016035626`, and nothing touches performance after `20261005161639`.
- **Expected change at the evidence instant (same rows, no data change):**
  - Today (Oct 16): Teo 6 → 0, other agent 1 → 0.
  - This Week (Oct 12–16): Teo 6 → 5, because the Oct 8 sale moves to Oct 5–11.
  - October totals (Teo 6, other agent 2) and 2026 totals: unchanged.
  - The release recomputes these with the reconciliation query below.
- **Unaffected:**
  - Reports (`get_report_*`: normalized stored policies, `clients.sold_date`/`soldDate`, current assignment).
  - Profile book stats, which are already by Sold Date.
  - Campaign card stats, which are all-time.
  - Dead or unmounted `created_at` readers (`triggerWin`, the `leaderboardPremium` fetchers, `AgentScorecardModal`) stay untouched.
- **Writers:** new sales already require a valid Sold Date. ConvertLeadModal defaults it to the browser-local date, not UTC. There is no future-date guard (see D3).
- **Historical entry mode (shipped Oct 5):** writes `created_at` as the agency midnight of the Sold Date (`event_time_source='sold_date_proxy'`) and keeps the true entry time in `recorded_at`. No such rows exist in production. This conflicts with "never backdate" (see D1).
- **Indexes:** wins has `created_at` indexes (org, org+agent, global) and none on `sold_date`. At 16 rows a Sold Date query is a one-buffer seq scan (0.12 ms).
- **Concurrent work:**
  - Open PRs #451/#442 (Google Sheets) and #444 (ClearPath) touch only their own files plus the newest-first `WORK_LOG.md`/`implementation_plan.md`/`AGENT_RULES.md` headers.
  - #442 carries its own unapplied migration `20261013120000`. There is no functional overlap.

### 2. Contract after the fix

| Area | Rule |
| --- | --- |
| Sales periods | Policies Sold, annual premium, unknown-premium count, standings, `excluded.policies_sold` and policy drill-down lists use `wins.sold_date`. Original seller (`wins.agent_id`), frozen premium snapshots, `policy_id`, receipts and provenance are unchanged. |
| Shared calendar | Agency IANA zone (`private.report_agency_time_zone`; 55000 when missing, as today). Pure calendar-date arithmetic from the frozen as-of: `today = (asof AT TIME ZONE zone)::date`, period start = `date_trunc(unit, today)` (weeks start Monday). Windows are half-open date ranges. A DATE is never converted through UTC midnight, so DST cannot shift it. Group windows use the viewing agency's calendar, as they do today. |
| Current periods | Sold Date from period start through agency **today**. Future-dated sales never count early. Previous-period comparisons use the full previous period. `recent_wins_7d` covers sales dated in the last 7 agency days, today included. |
| Unknown Sold Date | Never counted in any period and never inferred from `created_at`/`recorded_at`. Readers return a scope-wide, all-time `undated_policies` count. The UI shows a short note only when it is above zero (zero in production). |
| Calls / talk time / appointments | Unchanged (`calls.created_at` outbound, setter `COALESCE(created_by,user_id)` on `appointments.created_at`). |
| Dialer header | Calls, talk time and sessions keep the agent-local-day, selected-campaign window. Policies Sold = own campaign wins with `sold_date` = the agent-local date, read only from the new versioned `get_trusted_today_dialer_stats_v2`. The browser sends that date from the same Intl computation as the window. The server validates it against the window (no UTC inference) and echoes `policy_date_basis = 'sold_date'` and `policy_sale_date`. The browser refuses any response without that exact basis and date, so a legacy entry-date total can never appear as a Sold Date total. |
| Legacy Dialer RPC | `get_trusted_today_dialer_stats(uuid,timestamptz,timestamptz)` stays byte-identical, with the same ACL and entry-date semantics. It serves only browser tabs opened before the release, so active dialing and those headers keep working until agents refresh, which the coordinated release requires. A COMMENT marks it as legacy compatibility. New code never calls it and never shares its cache. Dropping it is a separately approved follow-up once logs show no callers. |
| Recent Wins | Same latest-20 ordering (`created_at DESC, id`). Each item adds `sold_date` and `entered_at = coalesce(recorded_at, created_at)`, the true entry time, including historical/repair rows. Minimal row copy: "Sold 10/15/2026 · Entered 10/16/2026" when the dates differ, and "Sold 10/16/2026 · Entered 12:48 PM" on the same day. The time is always labelled "Entered" and never sits beside the Sold Date as if it were the time of sale. A row without a Sold Date says "Sold date unknown". |
| Reports | No source, attribution or security change. Regression tests prove it already counts by Sold Date and by current assignment. |
| Security | No RLS or table-policy change. Every public function keeps owner `postgres`, SECURITY DEFINER/STABLE, `search_path`, `statement_timeout` and exactly `{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}`. New private helpers are `{postgres=X/postgres}` only. Actor and organization stay database-derived, with no caller-supplied organization or zone. There is no raw peer fan-out. |

### 3. Exact database objects (one guarded forward migration; index separate and conditional)

Authored with the CLI timestamp and applied through MCP `apply_migration`. The repository filename is then renamed to the recorded version with SQL bytes unchanged (established practice). Settings are `lock_timeout 1s` and `statement_timeout 15s`. The migration refuses to run on any preimage MD5, owner, ACL or config drift. It verifies postimage metadata before commit.

| Object | Action | Live preimage `md5(pg_get_functiondef)` |
| --- | --- | --- |
| `private.performance_rows(uuid[],timestamptz,timestamptz,uuid[])` | DROP and recreate as `(p_orgs, p_start, p_end, p_sold_from date, p_sold_until date, p_agents DEFAULT NULL)`, with the same result columns. Wins come by Sold Date. A one-time filter raises 22023 on a NULL, reversed or over-366-day window, so a stale caller can never return silent zeros. | `a8fcaed391c64ea3ad96bb7a748d177c` |
| `private.performance_summary(uuid,uuid[],timestamptz,timestamptz,timestamptz)` | DROP and recreate with `(+ p_sold_from, p_sold_until)`; the body is otherwise identical. | `c6da6384fe749c5b5e18fb5b0d68284e` |
| `public.get_leaderboard_snapshot(text,uuid)` | Body only: add the sale window plus `policy_date_basis`, `sold_date_from`, `sold_date_through` and `undated_policies`. Advisory locks, PT429, roster and `excluded` are unchanged. | `6895ef2eacd8762fc2ec012f654775d6` |
| `public.get_leaderboard_recent_wins(uuid)` | Body only: add `sold_date` and `entered_at`. Order, filter and premium are unchanged. | `d912b5768301e8bb00b4233ecaa60fbb` |
| `public.get_performance_summary(text,text,uuid)` | Body only: current and previous sale windows, the basis/date fields and a scoped `undated_policies`. | `72ad61ca0fb903cc59667e70cd336f30` |
| `public.get_performance_details(text,text,text,uuid,timestamptz,integer)` | Body only: policy rows filtered by Sold Date in the frozen window. They return `sold_date` and `entered_at`, ordered `sold_date DESC, created_at DESC, id DESC`. Call and workload branches are unchanged. | `f33f867a40b1241f4191bbfb6a73577c` |
| `public.get_org_leaderboard_stats(timestamptz,timestamptz)` (legacy; no current caller) | Body only: delegate with agency-zone dates from its instant window, clamped to today. Signature, ACL, guard and the 35-day limit stay. | `c71440b40abbac0b5953aaaaa786f508` |
| `public.get_trusted_today_dialer_stats(uuid,timestamptz,timestamptz)` (legacy) | **Unchanged body and ACL** (preimage asserted before and after). Only a `COMMENT ON FUNCTION` marking it as legacy entry-date compatibility for pre-release tabs. | `c6cddd40cb7e85a1fab4ac565a3c7949` |
| `public.get_trusted_today_dialer_stats_v2(uuid,timestamptz,timestamptz,date)` | NEW, distinct name (no default-argument overload). Same calls/contacted/talk/session logic as legacy. Policies use `sold_date = p_sale_date`. It returns the legacy columns plus `policy_date_basis` and `policy_sale_date`. The validated date must lie within the window's possible local dates (UTC−12 to +14), the window must be 22 to 26 h long, and the date must not be later than the latest possible local date now. ACL is exactly owner/authenticated/service_role. | — |
| `private.performance_sale_window(text,text,timestamptz)` | NEW: `(sold_from, sold_until, previous_sold_from, previous_sold_until)` from zone, period (`today`/`day`/`week`/`month`/`year`) and as-of. | — |
| `private.performance_require_sale_window(date,date)`, `private.dialer_sale_day_check(timestamptz,timestamptz,date)` | NEW validators (22023). | — |
| `performance_wins_org_sold_date ON public.wins(organization_id, sold_date)` | NEW, in a **separate** migration, only if the native volume proof (§5) shows the planner uses it. Existing `created_at` indexes stay (the feed needs them). | — |

Unchanged dependencies are asserted by MD5 as well:

- `get_agency_group_leaderboard` `0c5d586f1e3932e4a6b3523fe59ec441` (it delegates to the snapshot).
- `performance_bounds` `d52cfede6da1bd2f99a9a598d803cad6`.
- `performance_scope` `b923259556a920ba02434ac5dc6ccd45`.
- `performance_sale_monthly` `51e06b46a13c3a8eec4d672bec158376`.
- `report_agency_time_zone` `4e94e389294d20c4f342948ca149d58c`.
- `insert_policy_sale` `3f600b757802c0fa8cc1e17fa5c25575` (the writer is not modified).

### 4. Intended repository files (final list, recorded before any code edit)

**Database and ops (new unless marked):**

- `supabase/migrations/<cli-timestamp>_performance_sold_date_basis.sql`: the forward migration (§3).
- `supabase/migrations/<cli-timestamp>_performance_wins_sold_date_index.sql`: kept only if the native plan proof uses it (D6).
- `supabase/migrations/rollback/<version>_performance_sold_date_basis.rollback.sql`: guarded. It restores the exact preimages, drops the v2 Dialer RPC, helpers and index, and removes the legacy COMMENT. It refuses unless the live postimage matches.
- `supabase/ops/reporting-accuracy/reconcile.sql` (modified): the new `performance_rows` call plus a `sold_date_basis` section.
- `supabase/ops/reporting-accuracy/reconcile_sold_date.sql`: standalone and read-only. It uses only objects that already exist, so it runs before and after release.

**Frontend (modified, surgical):**

- `src/lib/performanceQueries.ts`: snapshot and feed schemas require the Sold Date basis. They cross-check `sold_date_from`/`sold_date_through` against the agency-local dates of `start_at`/`end_at`. An old or mismatched payload fails closed.
- `src/components/leaderboard/leaderboardTypes.ts`: `Win.sold_date`, `Win.entered_at`.
- `src/components/leaderboard/RecentWinsPanel.tsx`: the D4 date line, plus the full entry timestamp in the title and accessible label.
- `src/lib/leaderboardExport.ts`: CSV columns appended at the end ("Sold Date From", "Sold Date Through", "Policies Without Sold Date (All Time)") and one caption note only when undated > 0.
- `src/lib/performanceSummary.ts`: summary and details schemas require the basis and dates, cross-checked against the agency zone.
- `src/components/dashboard/DashboardDetailModal.tsx`: policy and premium drill-down rows add "Sold MM/DD/YYYY".
- `src/lib/supabase-dialer-stats.ts`: `userLocalDayBounds` also returns `localDate`. The trusted helper calls only `get_trusted_today_dialer_stats_v2` with `p_sale_date` and requires the echoed basis and date.
- `src/pages/DialerPage.tsx`, three small edits:
  - The header cache prefix goes `v1` → `v2`.
  - The optimistic trusted "Policies Sold +1" after a converting save is removed.
  - An immediate server reconcile is added; the existing 3-second reconcile stays.
  - No call, queue, disposition or Twilio code changes.
- `src/lib/win-trigger.ts`: the stale comment on `soldDate` only (dead path).

**Tests and harness:**

- New `supabase/tests/performance_sold_date_baseline.sql`: reproduces the bug on the old body.
- New `supabase/tests/performance_sold_date.sql`: the post-migration suite.
- New `supabase/tests/reports_sold_date_regression.sql`: Reports Sold Date and current-assignment regression.
- `scripts/reporting_fixture.py` (modified): the new steps, in order.
- `scripts/reports_integrity_fixture.py` (modified): appends the Reports regression.
- `scripts/tests/reporting-concurrency.mjs` (modified): the 50,000-win plan proof with and without the index, timings, and a v2 Dialer smoke test.
- `src/test/fixtures/performance.ts` (modified): basis fields.
- Extended frontend suites:
  - `src/lib/__tests__/performanceContract.test.ts`
  - `src/lib/__tests__/userLocalDayBounds.test.ts`
  - `src/hooks/__tests__/useLeaderboardData.test.tsx`
  - `src/components/dashboard/__tests__/dashboardPremiumLabels.test.tsx`
  - `src/pages/__tests__/dialerAppointmentSave.test.tsx`: v2 mock, no optimistic +1, `p_sale_date`.
- New frontend suites:
  - `src/components/leaderboard/__tests__/recentWinsSoldDate.test.tsx`
  - `src/lib/__tests__/trustedDialerStatsV2.test.ts`
- `scripts/tests/leaderboard-visual/entry.tsx` (modified): snapshot fields and sample wins, including a late entry, so TV Recent Wins rows are geometry-checked.
- Added during implementation, before editing:
  - `scripts/tests/leaderboard-visual/stubs.ts` (modified): the branding stub formats dates like `BrandingContext` (`MM/dd/yyyy`, `h:mm a`) instead of `String`, so the sample rows render as they do in the app.
  - `scripts/tests/leaderboard-visual/verify.mjs` (modified): asserts the Sold Date wording of the sample rows on TV and in the normal view at 390 and 1440 px.
  - `src/lib/__tests__/performanceSummarySoldDate.test.ts` (new): the summary and details readers fail closed on a missing basis or a non-agency window.
- `.github/workflows/reporting-integrity.yml` (modified): the new date tests in the LA/NY/UTC loop, with the inert Supabase env the Dialer helper needs.

**Docs:**

- `implementation_plan.md`.
- `WORK_LOG.md`, newest-first.
- `AGENT_RULES.md`: a proposed invariant marked branch-only and not applied, with pointer notes on #14, #23, #38, #40 and the Oct 3 sale-recording line. It becomes active only with the approved release.

Any file outside this list gets added here, with its reason, before it is edited.

### 5. Verification (synthetic data only; native PostgreSQL 17.6 in CI is authoritative; local PostgreSQL here is 16, a smoke check only)

| Mandatory test | Planned evidence |
| --- | --- |
| 1. Teo fixture | Exact instants: six policies entered Oct 16 PDT with Sold Dates Oct 15 ×3, Oct 14 ×2 and Oct 8 ×1. They are inserted as postgres with real policy identities, plus a writer-path copy with Sold Dates relative to today. Expected: Oct 16 day 0. Oct 15/14/8 days 3/2/1. Week Oct 12–16 is 5, previous week +1. October 6. The pre-migration step proves the old result of 6 on Oct 16. |
| 2. One policy = one sale | A multi-policy client (primary plus additional), same-request retry, additional-array reorder and reassignment all through the real writers. Counts stay +0 except new policies. Seller credit stays with the original seller after reassignment. |
| 3. Periods, DST, zones, future | `performance_sale_window` with fixed as-ofs covers LA fall-back (Nov 1, a 25 h day) and spring-forward (Mar 8), Kiritimati +14, Pago Pago −11, Havana, New York, Monday weeks, month and year rollover, and previous periods. A future-dated sale is excluded until its date. |
| 4. Readers and display | Snapshot, Group (viewer zone), legacy endpoint, summary current/previous, details filter/order, Recent Wins order plus `sold_date`/`entered_at`. Dialer v2: agent-local date, validation 22023, echoed basis and date, and legacy RPC byte-identical with entry-date semantics. Frontend: schema fail-closed, LA/NY/UTC date cross-checks, Recent Wins "Sold" rendering with no UTC shift, drill-down Sold date, CSV columns/note, widget/TV/goals/user-performance suites with updated fixtures. |
| 5. Seller vs current owner | The performance suite keeps seller credit after reassignment. The Reports regression shows the same scenario moving to the current assignee by Sold Date. |
| 6. Access | Agent own; Team Leader self plus downline; Admin agency; Super Admin home organization only; Group member allowed, removed member 42501; forged JWT organization ignored; cross-tenant rows never appear; anon denied on every changed function; exact ACL arrays; no RLS change. |
| 7. Late entry refresh | SQL: a late sale changes only its Sold Date's periods, and repeated reads are stable. Frontend: a wins INSERT triggers one gated feed read and a standings refresh with server totals (no optimistic change). The Dialer shows no +1 after a converting save, reconciles from v2, ignores v1 cache entries, and never accepts a legacy-shaped response. |
| 8. Suites and baseline | Existing reporting/Reports/policy/DNC/Group SQL suites and the native contention script; the new suites; `npm run build`; `npx tsc --noEmit`; `npx tsc -p tsconfig.app.json --noEmit`; lint on touched files; the exact-head frontend comparison workflow. |

**Baseline recorded at `91eabff` (this session):**

- Root `tsc` exits 0.
- The strict app config has 84 diagnostics, none in files planned for change.
- Focused suites: 18 files / 345 tests pass. `userLocalDayBounds.test.ts` needs CI's inert `VITE_SUPABASE_*` values, as `dialer-dnc-backend.yml` sets them.
- `npm run build` passes with the existing chunk-size warning.

Browser: the leaderboard visual gate at 390/1440/TV widths includes the new Recent Wins rows. There is no authenticated production walkthrough unless one is separately observed.

### 6. Release (each production step separately approved; no data mutation; Teo's rows are never altered)

1. Exact-head CI must be green. Publish a reviewable draft PR.
2. **Read-only preflight:**
   - Preimage MD5s, owners and ACLs unchanged.
   - Latest migrations listed.
   - Supabase Git auto-deploy still disabled.
   - Active-dialing check. The legacy Dialer RPC stays, so dialing need not stop. The window still avoids peak dialing, because agents must refresh.
   - Frozen as-of run of `reconcile_sold_date.sql`.
3. **Backend:** apply the forward migration, then read back postimage MD5s, ACLs and configs. Then run read-only authenticated database-role reads for Admin/Agent/Team Leader and compare them to the reconciliation. Apply the index migration only if it was justified.
4. **Frontend:** rename the migration file to the recorded version, merge, and verify both Vercel production targets and their served assets. **Agents must refresh** after their current call; this is part of the coordinated release. Until a tab refreshes, it keeps its old behavior, including entry-day Dialer policy counts from the unchanged legacy RPC. New code never reads, caches or labels those legacy totals. A separately approved follow-up drops the legacy RPC once read-only API logs show no callers.
5. **Observe:** run the established ten-minute leaderboard observation (latency, PT429/5xx; stop on two standings responses over 2 s). Then the post-release reconciliation, WORK_LOG, and AGENT_RULES.

**Rollback:**

- Frontend first: Vercel previous deployment or a revert.
- Then the guarded rollback migration, which restores the exact preimages above.
- A new frontend on an old backend fails closed, showing error states rather than wrong numbers; v2 is missing there, so the Dialer header reads "Stats unavailable". The order is therefore backend before frontend on the way in, and frontend before backend on the way out. The old frontend works on the new backend, because the legacy RPC and the payload keys it reads are unchanged.
- No data rollback is needed.

**Read-only production reconciliation** (`reconcile_sold_date.sql`, `$1` org, `$2` frozen as-of, run in a read-only transaction):

- Per period (day/week/month/year and previous) and per agent: event-time versus Sold Date counts and annual premium.
- Undated, future-dated and late-entry counts with the entry-lag distribution.
- `policy_id`/receipt integrity.
- Expected Teo values.

### 7. Decisions (approved by Chris on October 17, 2026)

- **D1 — Historical-entry backdating:** approved as proposed. The writer is unchanged in this bugfix. Readers stop depending on `created_at`. The feed shows the true entry time (`recorded_at`). Stopping backdating for future historical entries would be a separate follow-up.
- **D2 — Dialer transition:** modified. A versioned, backward-compatible `get_trusted_today_dialer_stats_v2` sits alongside the unchanged legacy RPC. Active dialing and pre-release tabs keep working. Agents must refresh as part of the coordinated release. New code never presents legacy entry-date totals as Sold Date totals: it requires the echoed basis and date, and the legacy cache is never read.
- **D3 — Future Sold Dates at entry:** approved. No writer change here; future-date entry validation is a separate follow-up.
- **D4 — Recent Wins copy:** approved, with minimal wording. The Sold Date is shown distinctly from the entry timestamp, and the time is always labelled "Entered", so it never reads as the time of sale.
- **D5 — Undated sales:** approved. They are excluded everywhere and disclosed only when the count is above zero.
- **D6 — Index:** approved. It is added only if the native 50,000-row plan uses it, and the result is reported either way.

### 8. As built (branch `claude/agentflow-sold-date-reporting-2g35mk`; development and testing only)

- Implemented as specified in §2–§4. Files added during implementation are listed in §4, recorded before they were edited.
- **D6:** the index is kept. In the native 50,000-win proof the planner uses it for a month window, reading far fewer buffers than without it (evidence in WORK_LOG).
- **D4 layout:** the Sold Date part never truncates. On narrow panels (TV at 1366–1920 px, phones at 390 px) the secondary "Entered …" part truncates, and the row's title holds the full entry date and time. Checked in Chromium screenshots.
- **Verification:** all green on synthetic data; details in WORK_LOG (2026-10-17). PGlite (PG 17): reporting 38/38, booking 8/8 and Reports 46/46 steps, including replay refusal, exact-preimage rollback, re-apply and the frozen Teo reconciliation. Native PostgreSQL 16.15: reporting, Reports, Dialer/DNC and policy-sale suites pass; index proof 123 vs 1,740 buffers. Full Vitest: 5,739 tests with no new failures against base (one shared existing failure). LA/NY/UTC date suites pass. Root `tsc` exits 0, strict app 84 = base, lint has no errors, the build passes, and the Chromium TV/normal visual gate passes. Exact-head CI on PostgreSQL 17.6 is still required.
- **Change made during verification:** the summary reader now checks the previous Sold Date window by pure date arithmetic (the day before `sold_date_from`), not one millisecond before `previous_end`. In zones whose local midnight occurs twice (America/Havana, Atlantic/Azores on their fall-back day), the old check would have failed closed all day. A Havana test covers it.
- **Still separately gated:** the production migration, deploy and production reconciliation run; the authenticated production walkthrough; dropping the legacy Dialer RPC; the D1 and D3 follow-ups.

---

## 2026-10-16 — Google Sheets Phase B cloud runner implementation (production approval still required)

Chris authorized taking ownership of PR #442 and completing the cloud build, with each production stage separately approved. Direct psql/CLI production access is unavailable in this session: credentials are absent and Supabase hosts are not reachable. The previous prohibition on retrying the large MCP migration remains in force.

**Scope:** implement the planned runner from PR #442 head `eaf988bc276a3922ee0ec6c3c6038665be9f1678` on a separate branch from `main` `9a90552302f96f4b78fad1cbba9c20a4ca7b9869`. No application, SQL migration, function, permission, dialer or package changes.

**Files:** `.github/workflows/google-sheets-phase-b.yml`; `.github/workflows/google-sheets-phase-b-check.yml`; `scripts/tests/google_sheets_phase_b_runner.py`; this plan; `WORK_LOG.md`.

**Plan refinement:** the production workflow stays dispatch-only. A separate unprivileged PR workflow verifies its exact embedded program against synthetic PostgreSQL 17.6 on loopback. This replaces the prior plan's local database dry run because this runtime has no Docker, psql, or ability to start PostgreSQL as an unprivileged process. The verification workflow has no environment, production secret, or deployment step. Opening a draft PR is necessary to obtain this evidence; merging remains blocked until it passes.

**Production workflow:** reviewed source SHA, migration SHA-256 and four bundle hashes pinned; four stage choices and matching confirmation; `main` only; `contents: read`; checkout credentials not persisted; required `google-sheets-production` environment; no concurrent cancellation. Three environment secrets are injected only into the execution step. No application install/build runs with credentials. Read-only checks force `default_transaction_read_only=on`; migration uses the exact reviewed file in one transaction, 5-second local lock timeout, 30-second statement bound and 120-second SIGINT watchdog. Cancellation waits for psql after sending SIGINT. Output from commands and HTTP failures is never echoed. Record-history and four named Edge deploys remain separate stages. The backend flag and cron remain absent.

**Required before merge:** (1) this PR's synthetic runner checks pass; (2) GitHub environment required reviewer `cgarness`, custom deployment branch rule `main` only, admin bypass off; (3) Chris securely enters the database password, session-pooler host and release access token into that environment; (4) Supabase GitHub production auto-deploy is confirmed OFF; (5) explicit approval to merge this workflow PR, acknowledging the existing Vercel integration rebuilds the unchanged frontend. No secret values may enter chat or public logs.

**Required before each production mutation:** fresh read-only connector preflight, exact stage approval, and Chris's required environment approval. The agent may dispatch the approved run; it must never approve Chris's environment review on his behalf. After apply: full SQL read-backs and advisor delta before history. After history: evidence commit and green exact-head CI before Edge deploy. After Edge deploy: per-file read-back and unchanged unrelated inventory. No retry/method switch/automatic rollback after failure. Phases C, D and E remain separately gated under the release package.

**Validation:** local YAML/Python parsing; pinned source and all five artifact checksums; twelve safety-path unit checks; `npx tsc --noEmit` passes on the source; strict app config has the documented 84 existing diagnostics. Real PostgreSQL verification is performed by this PR's dedicated CI, not claimed as local. The final verification status belongs in the PR and Work Log.

## 2026-10-17 — Cloud Phase B runner verified; fourth main reconciliation (no production change)

Chris authorized ownership of PR #442 from the cloud, branch updates and testing, retaining explicit approval before each production phase or consequential action. Reviewed AGENT_RULES.md, VISION.md, the recent work log and Sheets release package. Direct production credentials are unavailable in this runtime; use the planned GitHub Actions route, not another large MCP apply.

- Runner draft PR #451: `codex/google-sheets-phase-b-runner`, exact head `c7e1c56e94ae8cbde7cc42567c4e642ceb2b38de`, reconciled with main `91eabff1896e9410a53a40afea6144336902b86d` (#450 client policy display). Its no-secret PostgreSQL 17.6 verification passed: run `38993502917`, job `117280799328`. Real apply/read-backs/history repair, replay refusal, lock-timeout rollback, watchdog SIGINT rollback, six out-of-order/replay refusals and error redaction all pass. No production connection was made by the test.
- PR #442 reconciles the same main by merge, preserving both documentation histories. Only WORK_LOG.md and root implementation_plan.md conflicted; the main-only prefix was prepended to the entire prior branch file. No release artifact changes. The runner remains pinned to `eaf988bc276a3922ee0ec6c3c6038665be9f1678`, whose migration/four function bundles are byte-identical here. New-head CI must pass before release.
- Read-only production check at about 02:03 UTC: 327 history rows, latest `20261016035626`, helper MD5 `a199d5ddfb9a56070aeb7706d3e9a4b8`, zero Sheets relations/functions; 76 Edge Functions, none Sheets. Current frontend is `dpl_BPvvQ9KWdNtcnpHTuSzHpWMkabdZ` at main `91eabff`; capture again immediately before any merge.
- Access gate: GitHub connector can edit branches/PRs but cannot configure protected environments or enter secrets. Cloud browser is signed out. Secure browser authentication and owner-entered environment secrets are required; never enter them in chat. No Mac or local commands are required.
- Next: verify Supabase GitHub Deploy to production is OFF; prepare protected `google-sheets-production` environment and secure secret entry; request approval to merge #451 (it rebuilds Vercel production). Then read-only `check`, followed by separate approved migration, history and four-function stages. No merge, migration, deployment, activation, cron, privacy publication or dialer modification has occurred in this work.

## 2026-10-16 — Approved client multi-policy display fix

Chris approved the display-only fix on October 16 at 16:09 PDT: policy count in Clients and expandable details for each policy. Base: `9a905523`. Reviewed AGENT_RULES.md, VISION.md and newest WORK_LOG entries; no AGENTS.md exists. Concurrent Sheets and commission work stays outside this change.

1. Reuse `normalizeClientPolicies` through a pure Client-to-row adapter. Preserve canonical policy counting, legacy additional issueDate fallback, raw currency parsing and malformed-data signals. Do not change reporting normalization or stored data.
2. Add a compact count next to the client name for multiple policies, and a review indicator for malformed policy data. Keep existing columns/sorting/pagination.
3. Add a read-only, independently expandable Policies section in the existing contact details column when additional policies exist (including additional-only clients) or data is malformed. Each policy shows carrier/type, monthly premium, number, coverage and dates. Single-primary contacts retain the existing layout. Keep generic reserved-field exclusion and all editing/save paths unchanged.
4. Verify with synthetic component tests, the existing custom-field preservation suite, TypeScript, lint, production build and desktop/narrow browser checks where available. No real client data enters tests or repository.
5. Update WORK_LOG and open a PR. Production merge/release remains separately gated.

Files intended: `src/lib/client-policy-display.ts`, `src/components/contacts/ClientPolicies.tsx`, `src/pages/Contacts.tsx`, `src/components/contacts/FullScreenContactView.tsx`, focused tests in `src/components/contacts/__tests__/clientPolicies.test.tsx` and the existing `fullScreenContactViewAdditionalPolicies.test.tsx`, `implementation_plan.md`, `WORK_LOG.md`. A short AGENT_RULES amendment will close the already-tracked read-only panel follow-up.

No migration, backend command, RLS, Edge Function, dialer, policy writer, sales event, reporting calculation or production data change.

**Implementation verification:** 97 focused tests pass; root TypeScript passes; strict-app diagnostics are unchanged (84); lint has no errors; production build passes. Synthetic Chromium checks passed at 1440px and 390px, including keyboard expansion and unclipped detail values. GitHub PR/CI and separately approved production release are next.

---

## 2026-10-16 — CLOUD-ONLY PHASE B THROUGH A GITHUB ACTIONS RUNNER (plan; awaiting Chris's approval; production unchanged): PR #442

**Request (Chris, 2026-10-16, about 17:05 UTC).** Chris has no access to his Mac. He asked to finish Google Sheets V1 with no local computer, terminal, psql or Supabase CLI. The method is a temporary, manually triggered GitHub Actions workflow on GitHub-hosted runners:
- a protected production environment;
- credentials only in encrypted environment secrets, which Chris enters in GitHub, never in chat;
- explicit approval gates between production stages;
- the reviewed commit and migration checksum pinned;
- no automatic deploys, and no unrelated functions or migrations.

He asked for the plan, security controls, phone setup steps and the exact approval request first, with no production mutation yet. This section supersedes the local-session route below while the Mac is unavailable; release package §10.2 stays as an alternative.

**Checks (read-only, 17:05–17:20 UTC).**
- **Code:**
  - `main` = `9a90552`, unchanged;
  - the branch head is `02b6440`, and every check on it passed (16 of 16, plus the usual Supabase Preview skip);
  - PR #442 is a draft, mergeable and clean;
  - `384f3cc..02b6440` changes only `WORK_LOG.md`, `implementation_plan.md` and `release-package.md`, so the migration, functions, `config.toml`, tests and packages are byte-identical.
- **Production (17:13 UTC):**
  - the stage 1 preflight still returns `postgres|t|0|0|a199d5ddfb9a56070aeb7706d3e9a4b8|20261016035626`;
  - 327 history rows;
  - zero Sheets relations, functions, cron jobs, Vault secrets and new-key `role_permissions` rows;
  - no idle-in-transaction session and no client transaction older than 30 s;
  - project `AGENTFLOW CRM`, region `us-east-1`, ACTIVE_HEALTHY, Postgres 17.6.1.063.
- **Repository:**
  - public, so environment protection rules are available, and workflow logs are readable by anyone;
  - no existing workflow uses secrets or environments;
  - `actions/checkout` is pinned to `11bd71901bbe5b1630ceea73d27597364c9af683` everywhere;
  - `contact-history-backend.yml` installs psql with `apt-get install postgresql-client`;
  - `vercel.json` has no ignored-build step, so any commit to `main` redeploys both Vercel projects to production.
- **Local probes (disposable containers):**
  - Ubuntu 24.04's psql 16 against a PostgreSQL 17.6 server prints exactly one identity line, with no version warning;
  - `--single-transaction -c "SET LOCAL lock_timeout = '…'" --file …` rolls the whole transaction back on a lock wait (exit 3, nothing committed, session default unchanged) and commits normally without one;
  - the four bundle digests recompute exactly with the §4 method.

**Design.**
- **One new file on `main`:** `.github/workflows/google-sheets-phase-b.yml`.
  - `workflow_dispatch` must be on the default branch, so the file reaches `main` through a small separate PR from a new branch. Nothing else is in that PR.
  - The workflow runs only from `main`. It checks out the pinned Sheets commit `02b644007138cb9e6e3a9519608ffed3d66d03ed` by SHA for the migration, the functions and `config.toml`.
- **Triggers and permissions:**
  - **Trigger:** `workflow_dispatch` only, with two inputs. `stage` is one of `check`, `apply-migration`, `record-history` or `deploy-functions`; `confirm` must repeat the stage name.
  - **Permissions:** `contents: read`. The checkout uses `persist-credentials: false`.
  - **Concurrency:** one run at a time (group `google-sheets-production`, never cancel-in-progress).
  - **Guard:** `if: github.ref == 'refs/heads/main'`.
- **Environment `google-sheets-production`:**
  - required reviewer Chris, so every run waits for his approval before it starts or sees a secret;
  - deployment branches limited to `main`;
  - admin bypass off.
- **Secrets (environment secrets only):**
  - `SUPABASE_DB_PASSWORD`: the raw password. The workflow encodes it, so nothing is percent-encoded by hand on a phone.
  - `SUPABASE_POOLER_HOST`: the session-pooler host. It is stored as a secret so it is masked in the public logs.
  - `SUPABASE_ACCESS_TOKEN`: a token Chris creates for this release, scoped to this project if his account offers scoped tokens.
  - User `postgres.jncvvsvckxhqgqvkppmj`, port 5432 and database `postgres` are fixed in the workflow. GitHub runners have no IPv6, so the session pooler is the route.
- **Pinned values in the workflow:**
  - project ref `jncvvsvckxhqgqvkppmj`;
  - the Sheets SHA;
  - migration SHA-256 `fc68da86…6efed`;
  - the four §4 bundle digests;
  - the expected state strings and read-back values;
  - Supabase CLI `2.121.0`, the version used in the dry run, through `supabase/setup-cli@3c2f5e2ae34c34e428e8e206e2c4d21fa2d20fbf`, the pin Supabase's own documentation uses.
- **Every stage runs these gates first** and stops at the first failure:
  1. checkout HEAD equals the pinned SHA;
  2. migration checksum and bundle digests;
  3. connection identity: host must be `aws-<n>-us-east-1.pooler.supabase.com`, port 5432, database `postgres`, user `postgres.jncvvsvckxhqgqvkppmj`. Only `identity: OK` is printed.
  4. TLS is required.
  5. The exact state string for that stage.
- **Expected state strings:**

  | Stage | Required state |
  |---|---|
  | `check` | read-only; reports which of the three states holds |
  | `apply-migration` | `postgres\|t\|0\|0\|a199d5dd…\|20261016035626` and 327 rows |
  | `record-history` | `postgres\|f\|52\|0\|bc6356dd…\|20261016035626` |
  | `deploy-functions` | `postgres\|f\|52\|1\|bc6356dd…\|20261016035626`, 328 rows, the four functions absent and `GOOGLE_SHEETS_ENABLED` absent |

  A stage run out of order fails closed.
- **`check` (read-only):**
  - tool versions and the identity check;
  - which state holds;
  - through the Management API, names only: the four functions are absent, the six B1 secret names are present and `GOOGLE_SHEETS_ENABLED` is absent.
  - This proves the secrets and the approval flow before any change.
- **`apply-migration` (production change 1 of 3):**
  - the §10.1 stage 1 apply of the exact file: `psql -X --set ON_ERROR_STOP=1 --single-transaction -c "SET LOCAL lock_timeout = '5s'" --file <migration>`, with `application_name=agentflow-sheets-phase-b`;
  - psql runs in the background with a 120 s watchdog that sends SIGINT to psql's own PID. SIGINT to psql was tested today to cancel and roll back; the watchdog itself is tested in the dry run.
  - the runner's cancellation signals are trapped and forwarded to psql as SIGINT;
  - then the in-job §3 read-backs, the additional read-backs and the table-privilege query, each printed as PASS or FAIL.
- **`record-history` (production change 2 of 3):**
  - `supabase migration repair 20261013120000 --status applied --db-url <URL built in-job and masked>`;
  - then an SQL read-back: exactly one row `20261013120000` / `google_sheets_import_foundation` with 81 statements, and 328 rows.
- **`deploy-functions` (production change 3 of 3):**
  - an inventory through the Management API: the four absent, plus a hash of every other function's `slug@version`;
  - then four named deploys in §4 order: `supabase functions deploy <name> --project-ref jncvvsvckxhqgqvkppmj --no-verify-jwt --use-api`;
  - then the inventory again: four ACTIVE with `verify_jwt=false`, and the other functions' hash unchanged;
  - then the §4 disabled-state checks with `curl` from the runner. These need no credential and write nothing.
- **Claude's independent read-only checks between stages** use the Supabase connector, as in §10.1:
  - the full §3 read-backs;
  - the advisor delta against a baseline taken just before the apply, kept out of the public logs;
  - the Edge inventory and per-file read-backs;
  - zero operational rows, and the function logs.
  - Claude also reads the run logs through GitHub and answers GO or STOP in chat.
- **Chris's role:**
  - he dispatches each stage himself, after Claude's GO in chat, and then approves the environment deployment;
  - between `record-history` and `deploy-functions`, Claude pushes the records commit to `claude/keen-brown-e4u3ht` and waits for green exact-head CI.
- **Public-log hygiene:**
  - no `set -x`;
  - secrets only in step-level `env`;
  - the in-job URL and encoded password masked with `::add-mask::`;
  - output limited to PASS/FAIL, counts and Sheets object names;
  - no advisor output, no other function names and no secret values or digests.
- **STOP rules (unchanged from §10.1):**
  - any gate or read-back failure stops that stage;
  - there is no retry, no method switch and no automatic rollback;
  - psql failing means no repair, and a failed repair means the apply is never re-run;
  - a partial deploy stops for Chris's decision.
- **After Phase B:**
  - Chris disables the workflow in the Actions tab;
  - he deletes the three environment secrets and revokes the Supabase token;
  - the workflow file is removed from `main` in a later PR, or extended for Phase E under its own approval.

**Effects to accept:**
- **Merging the workflow PR adds a commit to `main`.** Vercel then redeploys both projects to production from that commit. The application code is unchanged, so the redeploy is functionally a no-op. The Phase C rollback target becomes that new deployment.
- **Precondition for that merge:** the Supabase GitHub integration's "Deploy to production" must be OFF (invariant #30). Chris confirms it in the dashboard first.
- **Lock window:** the apply's lock window on `profiles` and `organizations` is still about 81 round trips. It is now bounded by the 5 s lock timeout. Run it at a quiet moment.

**Files.**
- **Now, planning records only:** `implementation_plan.md` (this section) and `WORK_LOG.md` (a short entry), on `claude/keen-brown-e4u3ht`.
- **After approval A1:**
  - `.github/workflows/google-sheets-phase-b.yml` (new) on a new branch `claude/google-sheets-phase-b-runner` from `main`, in a draft PR to `main`;
  - `docs/plans/2026-10-13-google-sheets-import/release-package.md`: a new §10.3 for the cloud runner, and the status lines;
  - `WORK_LOG.md` and `implementation_plan.md`.
- **During Phase B (records):**
  - `verification.md`: the Phase B execution evidence;
  - `AGENT_RULES.md`: only the Sheets heading (line 752) and its Status line (line 814);
  - `WORK_LOG.md`, `implementation_plan.md` and the PR body.
- **Not touched:** application code, migrations, tests, `supabase/config.toml`, package files and the existing workflows. Supabase, GitHub and Vercel settings are changed by Chris in their own UIs.
- **Validation before the workflow PR is opened:**
  - a YAML parse;
  - each stage's script extracted and dry-run against a disposable PostgreSQL 17.6 with only the production constants swapped (as in `verification.md` §16), including a refusal on re-run and a lock-timeout rollback;
  - `npx tsc --noEmit`, `npx tsc -p tsconfig.app.json --noEmit` and `git diff --check`.

**Approvals.**
- **A1 (now):**
  - the cloud design above, including the added controls: `SET LOCAL lock_timeout = '5s'`, the SIGINT watchdog, required TLS, `application_name` and separate password and host secrets;
  - creating `claude/google-sheets-phase-b-runner` and its draft PR to `main` containing only the workflow;
  - the records updates.
- **A2:** merging the workflow PR. Preconditions:
  - its CI is green;
  - "Deploy to production" is confirmed OFF;
  - the environment and secrets are set up;
  - the Vercel redeploy is accepted.
- **A3, A4, A5 (one GO each, given in chat after Claude's checks):** `apply-migration`, then `record-history`, then `deploy-functions`. Chris dispatches each stage and approves its environment deployment himself.
- **`check`** is read-only and runs under A2.

**Phases C, D and E (prepared; each needs its own approval; none starts automatically):**
- **C (production UI release, flag off):**
  - **Preconditions:**
    - "Deploy to production" is OFF;
    - `VITE_GOOGLE_SHEETS_ENABLED` is absent in Vercel Production (Chris checks in the Vercel dashboard);
    - `main` is merged into the branch, and the branch has green exact-head CI and is mergeable.
  - **Action:** mark PR #442 ready and merge it from the GitHub app.
  - **Checks:** the §5.1 health checks. Some, such as the dialer, may need a desktop browser.
  - **Rollback:** Vercel promotes the deployment that was current just before the merge.
- **D (live test, cron OFF):**
  - optionally, the import permission is first set OFF for Agent and Team Leader;
  - the Edge secret `GOOGLE_SHEETS_ENABLED=true` (Supabase dashboard);
  - in Vercel Production, `VITE_GOOGLE_PICKER_API_KEY`, `VITE_GOOGLE_CLOUD_PROJECT_NUMBER=87346168200` and `VITE_GOOGLE_SHEETS_ENABLED=true`, then a redeploy;
  - the §6 test with synthetic rows and Sync now. The Google Picker is a desktop-oriented component, so plan §6 on any desktop browser.
- **E (privacy and automatic sync):**
  - the §7 privacy text in a small PR;
  - restore role access if it was limited;
  - the Vault secret `google_sheets_worker_token`, equal to the B1 worker token;
  - the cron migration through the same runner, as a new pinned stage in a separate PR. The pending file moves into `supabase/migrations/` with the same name and bytes, so `migration repair` can record its name and statements.
  - Read back exactly one `google-sheets-sync-every-minute` job, then the §8 verification, then remove the workflow and its secrets.

## 2026-10-16 — FINISH GOOGLE SHEETS V1: PHASE B MOVES TO A LOCAL CLAUDE CODE SESSION ON CHRIS'S MAC (this cloud session has no production connectivity): PR #442

**Request (Chris, 2026-10-16, about 15:45 UTC).** Take ownership of finishing Google Sheets V1 from the last verified checkpoint, `384f3cc`.
- Phase B goes through the reviewed psql / Supabase CLI fallback (release package §10.1), with Chris's explicit GO before each production-changing command. The failed large MCP migration is never retried.
- After Phase B, request the exact approvals for Phases C, D and E.
- Chris's instruction for this case: "If this is a remote session without working authenticated production database connectivity, stop and guide Chris to run Claude Code locally on his Mac."

**Checks in this cloud session (read-only, about 15:45–16:00 UTC).**
- **Production connectivity: none.**
  - No database credential is configured.
  - HTTPS to `jncvvsvckxhqgqvkppmj.supabase.co` and `api.supabase.com` fails under the environment's network policy, and the direct database host does not resolve.
  - So this session stops before any production step. Stages 0–6 move to a local Claude Code session on Chris's Mac.
- **Code:**
  - `main` = `9a90552`, unchanged since the third reconciliation;
  - PR #442 is a draft at `384f3cc`; the merge is clean; every check passed on `384f3cc`.
- **Production:**
  - 327 history rows, latest `20261016035626`;
  - stage 1 preflight `postgres|t|0|0|a199d5ddfb9a56070aeb7706d3e9a4b8|20261016035626`;
  - zero Sheets relations, functions, history rows, cron jobs, `google_sheets%` Vault secrets, Sheets leads and `role_permissions` entries with the new key;
  - 76 Edge Functions, none `google-sheets-*`, and none changed after 2026-10-15 19:00 UTC;
  - frontend `dpl_7C68MvwQxhH43ExdVNLWprGvEKTf`, READY at `9a90552`;
  - advisor baseline (14:00 UTC): security 233, performance 437.
- **Feature flags:**
  - `GOOGLE_SHEETS_ENABLED` is an Edge secret, and its presence cannot be read from here. The local session checks names only, with `supabase secrets list --project-ref jncvvsvckxhqgqvkppmj`.
  - The Vercel connector was refused (403) when listing environment variables, so `VITE_GOOGLE_SHEETS_ENABLED` being absent in Production stays Chris's owner check before Phase C.

**Rules review (`AGENT_RULES.md` read in full, 814 lines; `VISION.md`).** No rule conflicts with the procedure below. Six points are folded into it:
- **§9 (doc updates in the same commit):** once production changes, two lines in the Sheets section become false: its heading (line 752, "NOT deployed") and its Status line (line 814). The local session updates both in each Phase B records commit.
- **§8 type check:** `npx tsc --noEmit` checks nothing here, because the root `tsconfig.json` lists no files (§4 note). The local session runs it as asked, and also `npx tsc -p tsconfig.app.json --noEmit`, which reports 84 diagnostics on both `main` `9a90552` and this branch.
- **Invariant #4 (read the live function before deploying):** the four functions are new. The check is that none of the four names exists in production before stage 5.
- **Invariant #28 (production is read-only by default; no production write to complete verification):** the disabled-state checks are plain `curl` requests from the Mac and write nothing. The release package sends them through `pg_net` only because this cloud environment cannot reach the functions host.
- **Invariant #30 ("the deliberate MCP path, never a git merge"):** Chris approved the psql / CLI route on 2026-10-15 instead of further large MCP requests. It is still deliberate and still not a git merge. The recorded version is the authored `20261013120000`, so no restamp or rename is needed.
- **The Sheets rule "verify access through PostgREST":** CI proves this at exact head (33 PostgREST checks). In production the native privilege read-backs are the check, so no API key is handled.

**Work log review (the 2026-10-15 and 2026-10-16 entries read in full; older history by keyword scans and targeted reads).**
- **No pending production change from other work conflicts.** The commission release is complete. The inactive onboarding migration in `pending/` would trip the stage 1 preflight gate if it were applied first.
- **Production traps from earlier releases, checked against the Sheets migration:**
  - it sets no custom parameter (the cause of the commission release's `42501`);
  - it revokes the hosted default privileges explicitly, and the harness mirrors those defaults;
  - every `RETURNS TABLE` function declares `#variable_conflict use_column`.
- **Table privileges were missing from the production read-backs, so release package §3 gains one read-only query.** Its expected 18 lines were reproduced locally.

**Local session procedure.** Each production step runs only after Chris's GO in that session. Release package §10.2 holds the Mac setup and the session rules:
- stage 1 runs in the background and is stopped only with SIGINT, which is tested to roll back;
- a SIGTERM or a tool timeout leaves the server waiting on its locks;
- no process listing that would show the URL.
1. **Read-only checks.**
   - The branch head equals origin, `main` is unchanged, the PR is mergeable, and exact-head CI is green.
   - The §10.1 stage 1 preflight query returns the value above. If a newer non-Sheets migration has landed: STOP, report it with an interaction check against the Sheets migration, and use the new preflight value only after Chris's GO.
   - `supabase secrets list` shows the six B1 names and no `GOOGLE_SHEETS_ENABLED`.
   - None of the four `google-sheets-*` names exists in the Edge inventory (invariant #4).
   - A fresh advisor capture is taken.
2. **Stage 1 (B2):** §10.1 stage 1 exactly, with `<HEAD>` = the verified head, at a quiet moment (no agents dialing).
3. **Stage 2:** every §3 read-back and the additional read-backs (now including the table-privilege query), via read-only psql, plus the advisor delta. Any difference: STOP, with no repair and no rollback.
4. **Stage 3:** after GO, `supabase migration repair 20261013120000 --status applied --db-url "$SUPABASE_DB_URL"` and `migration list`.
   - Then an SQL read-back: exactly one row, `20261013120000` / `google_sheets_import_foundation` with 81 statements, and 328 rows in total.
   - Inside Claude Code the CLI prints JSON instead of a table, because `CLAUDECODE` is set (`verification.md` §16). So the SQL read-back is the check.
   - If the repair fails: STOP. Stage 1 is never re-run, and its preflight gate would refuse anyway.
5. **Stage 4:**
   - The records commit, including the two `AGENT_RULES.md` status lines.
   - `npx tsc --noEmit` and `npx tsc -p tsconfig.app.json --noEmit` (84), plus the Sheets checks.
   - A push to `claude/keen-brown-e4u3ht` only, and green exact-head CI. The PR stays draft.
6. **Stage 5 (B3):** after GO, four named deploys, one at a time: `supabase functions deploy <name> --project-ref jncvvsvckxhqgqvkppmj --no-verify-jwt --use-api` for `google-sheets-sync-worker`, `google-sheets-api`, `google-sheets-oauth-callback` and `google-sheets-oauth-start`. Never unnamed, never `--prune`.
7. **Stage 6:** the §4 read-backs, the disabled-state checks (`curl` from the Mac), zero operational rows, and a log scan for secret output.
8. **Final records (the `AGENT_RULES.md` status lines included), the PR body, then the exact Phase C/D/E approval requests** (drafts below). C, D and E are not started.

`GOOGLE_SHEETS_ENABLED` and `VITE_GOOGLE_SHEETS_ENABLED` stay unset throughout, with no cron, Vault worker token, import or OAuth connection.

**Files.**
- **This cloud session:**
  - `implementation_plan.md` (this section);
  - `WORK_LOG.md` (a short entry);
  - `docs/plans/2026-10-13-google-sheets-import/release-package.md` (the §3 table-privilege read-back, and §10.2: Mac setup and session rules for running §10.1 from local Claude Code).

  No application, migration, test or config change.
- **The local session (records only, unless a check fails):**
  - `docs/plans/2026-10-13-google-sheets-import/verification.md`: a new section with the Phase B execution evidence;
  - `docs/plans/2026-10-13-google-sheets-import/release-package.md`: Phase B status and the Phase C request;
  - `WORK_LOG.md`: the newest-first entry;
  - `implementation_plan.md`: the outcome;
  - `AGENT_RULES.md`: only the Sheets section heading (line 752) and its Status line (line 814).

  No application code, migration, test, `supabase/config.toml` or package file.

**Approval requests after Phase B (drafts; issued only once stage 6 passes).**
- **Phase C (production UI release, still disabled):**
  - Preconditions:
    - GitHub → Supabase "Deploy to production" is OFF, and `VITE_GOOGLE_SHEETS_ENABLED` is absent in Vercel Production (owner checks);
    - the final head has green exact-head CI and is mergeable (merge `main` in first if it has moved).
  - Actions: mark PR #442 ready for review and merge it into `main`, so Vercel deploys `www.fflagent.com`. Then the release package §5.1 health checks.
  - Rollback: Vercel rollback to the deployment current immediately before the merge (`dpl_7C68MvwQxhH43ExdVNLWprGvEKTf` today).
  - Not included: flags, environment variables, cron, Vault, OAuth connections, imports or privacy.
- **Phase D (live Google test, cron OFF):**
  - First, optionally, Chris sets "Import from own Google Sheets" OFF for Agent and Team Leader.
  - Then the Edge secret `GOOGLE_SHEETS_ENABLED=true`. In Vercel Production, `VITE_GOOGLE_PICKER_API_KEY` (entered by Chris), `VITE_GOOGLE_CLOUD_PROJECT_NUMBER=87346168200` and `VITE_GOOGLE_SHEETS_ENABLED=true`, then a redeploy of the same commit.
  - Then the §6 manual test with synthetic data and Sync now only.
  - No cron or Vault token. The stop procedure is in §5.2.
- **Phase E (privacy and automatic sync):**
  - Approve, then publish, the §7 privacy text through a small separate PR.
  - Restore role access if it was limited.
  - Chris creates the Vault secret `google_sheets_worker_token`.
  - Apply `supabase/migrations/pending/20261013120100_google_sheets_sync_schedule.sql` (2,561 bytes; SHA-256 `6116f414…`) through the same psql / `migration repair` route as B2, so no rename is needed. Read back exactly one `google-sheets-sync-every-minute` job.
  - Then the §8 production verification.

## 2026-10-16 — RECONCILE WITH MAIN `9a90552` (#447, #449), THEN CONTINUE PHASE B (approved fallback): Google Sheets PR #442

**Request (Chris, 2026-10-16): "OK to reconcile".** `main` moved to `9a90552`, which carries the Commission Calculator release (#447) and its UI refresh (#449), and PR #442 conflicted. Chris's rule requires a mergeable PR with green exact-head CI before any Phase B production step, so the branch is reconciled first. Phase B itself stays as approved on 2026-10-15 (release package §10, §10.1).

**Steps.**
1. Merge `main` `9a90552` into the branch with a merge commit. Resolve the five conflicts additively and prove each side recoverable byte for byte. Done locally: `2f8b543`.
2. Re-run the verification list against a fresh `9a90552` worktree. Done: every check passed. Full Vitest went 5,564 → 5,587 with the same pre-existing failures; the SQL, cron, Deno and browser checks all pass (`verification.md` §18.3).
3. Records commit: this section, WORK_LOG, `verification.md` §15.4 and §16–§18, and release package §0.D, §3, §5.1, §9, §10 and §10.1.
4. Push. Require exact-head CI green and `mergeable_state: clean`. The PR stays draft.
5. A fresh read-only preflight and advisor baseline, then GO for Chris's §10.1 stage 0/1, with the new pinned commit and the preflight value `…|20261016035626`.

**Unchanged.** The migration and the four Edge bundles, and every Phase B stop condition. Claude makes no production change. No Phase C, D or E.

## 2026-10-16 — IMPLEMENTED: Commission UI pre-PR corrections (approved by Chris; branch `refactor/commission-ui-polish`, draft PR)

**Findings (measured on the synthetic harness, with a production-sized synthetic grid of 44 products and 59 variants):**
1. **Save-bar clearance.** At page end the last matrix row sits above the bar at every size checked (390×844, 375×667, 1366×640, 1280×600). Tabbing into a row behind the stuck bar scrolls it into view in Chromium. **Failure:** on a 375×667 phone with a validation message showing, the matrix's own scroll box (`min(32rem,70vh)`) is taller than the space above the bar. Scrolling inside the matrix can then leave its last rows behind the bar until the page scrolls (container bottom 547px vs bar top 538px).
2. **Collapsed-group validation.** Product and variant messages are shown only inside their carrier group; the save bar lists only grid-wide and rate messages. A collapsed group therefore signalled problems with a color-only dot while Save was disabled. Collapsing also unmounted the group's fields, which dropped per-variant UI state such as an open notes panel. No draft data was affected.

**Corrections:**
- `RateMatrix.tsx`: optional `scrollClassName` for the matrix scroll box. `GridEditor.tsx` passes `max-h-[max(16rem,min(32rem,calc(100dvh-15rem)))]`, so the whole matrix box fits above the tallest save bar. The viewer keeps its default.
- `ProductsSection.tsx`:
  - A collapsed group keeps its fields mounted with `hidden`, and the toggle gets `aria-controls` pointing at them.
  - The color-only dot becomes a visible text label: "1 problem" / "N problems", counting that group's product and variant messages.
- New test file `src/components/settings/commission-grids/__tests__/carrierGroups.test.tsx` covers collapse/expand, keyboard semantics (a focusable native button with `aria-expanded` and `aria-controls`), unsaved draft preservation across collapse and expand (including the save payload), and validation feedback while collapsed. Real Enter/Space activation is checked in the browser harness, because `@testing-library/user-event` is not installed and no dependency is added.
- No change to hooks, `src/lib/commission/**`, calculations, permissions or save behaviour.
- During implementation the problem pill became a solid `destructive` pill, because the tinted version was hard to read in dark mode. Results are in WORK_LOG.

**Files:** `RateMatrix.tsx`, `GridEditor.tsx`, `ProductsSection.tsx` (all previously approved), the new test file (requested), `implementation_plan.md`, `WORK_LOG.md`.

## 2026-10-16 — IMPLEMENTED on `refactor/commission-ui-polish` (approved; awaiting visual review, not merged, not deployed): Commission Calculator + Commission Grids visual refresh (UI only)

**Implementation status (2026-10-16):** Chris approved the plan with extra direction: premium SaaS/fintech look, the estimate as the centerpiece, compact with no added explanatory text or duplicated legends, the editor as a workspace, 390px plus light and dark validation, and synthetic data only. Implemented as planned, with these deviations, all UI-only:
- There is no grid-name chip in the calculator header, because the disclaimer already names the grid and its date.
- There is no separate matrix legend, because the existing helper sentence already is one and the `—` placeholder marks blank cells.
- Carrier groups in the editor can be collapsed (open by default, view state only; a red dot marks a collapsed group with problems).
- The status pills are "Live"/"Off" on the calculator card and "Calculator"/"Enabled"/"Inactive" on rows.
- `EditorHeader` is shared by the editor and the viewer, and `RateMatrix` gained an optional `framed` prop.
- The list-row class lives in `CommissionSurface.tsx`, so `gridFormat.ts` stays untouched.

Verification and evidence are in the WORK_LOG entry of the same date.

**Original planning status:** Discovery done, nothing edited except this plan. Base `main` `1ad0226` (PR #447 merged). No conflicting work in the newest WORK_LOG entries: all are the commission backend/release records, and none touch these components. UI only. No change to commission math, RLS, RPCs, hooks, `src/lib/commission/**`, query keys, routes, permissions, release flow or schema. No migrations and no deploys.

### 1. Visual diagnosis (current `main`)
- **Calculator page:** one plain bordered box in `max-w-3xl`. The contract level is a single muted sentence, and the inputs are an undifferentiated 2-column grid with no grouping (product vs client). The result is a bordered `dl` list in which the headline number (first-year total) is only slightly larger than the other rows. The disclaimer is loose 12px text. Desktop leaves wide empty gutters, and the result sits below the fold under the inputs. Loading is a lone spinner.
- **Settings › Commission Grids:** three identical `rounded-lg border p-4` boxes nested inside the Settings page's own bordered card, giving border-on-border. Headers are 14px with a grey icon. There is no visual difference between the calculator selection (the most consequential control) and the lists. Rows have no hover and wrap awkwardly, and badges are default shadcn. Empty states are a single sentence.
- **Editor:** reads as a long form, not a workspace. There is no title or status at the top (only a ghost back button and "last edited"). Sections are bare `h3`s, carrier groups are boxed inside more boxes (three border levels), and the save bar is a flat strip. The conflict banner uses raw `amber-*` instead of the theme `warning` token.
- **Rate matrix:** every editable cell is a full bordered input, so the grid becomes a wall of boxes. Blank (unavailable) cells look like empty inputs, and in read-only mode a blank "—" has the same weight as a real rate. Product heading rows are faint, there is no row hover/focus cue for scanning, and the sticky row header has no edge, so scrolled content runs under it.
- **States:** loading is spinner + text everywhere (no skeletons), error banners are visually loud red boxes, and the viewer's load error is plain red text.

### 2. Design direction: "modern tech CRM"
- **Theme tokens only** (`card`, `muted`, `border/60`, `primary`, `success`, `warning`, `destructive`), so light and dark both work. No raw hex, no new library, no gradients, no glass, no new animation beyond existing `transition-colors`.
- **Fewer, softer borders:** sections use `border-border/60` with a header row (icon tile `h-8 w-8 rounded-lg bg-primary/10 text-primary`, `text-sm font-semibold tracking-tight` title, one-line muted description, right-aligned actions). The same pattern as `ProfileSection` (agent profile) and `ProfileSettingsSection` (settings dividers).
- **Typography hierarchy:** page `h1` `text-2xl font-semibold tracking-tight` (as on AI Agents and AI Testing). Small uppercase `tracking-wider` eyebrow labels for groups, and `tabular-nums` everywhere numbers live.
- **Restrained accent:** primary is used only for the calculator selection, the headline estimate and focus. Status pills use a dot plus text (success = in use/saved, warning = unsaved/conflict, muted = inactive).
- **States:** compact skeletons for loading (keeping the existing `role="status"` text for screen readers). Empty/no-access/error use a shared `StatePanel` (tinted icon tile, title, body, optional action). Error banners are softer (`destructive/5`) and keep `role="alert"`.
- **No copy changes:** every existing user-facing string, aria-label and role stays exactly as is, because the tests and the save/permission flows depend on them. New text is limited to labels drawn from existing data (grid name, effective date, counts) and short structural headings ("Product", "Client", "Details", "Rates").

### 3. Exact files
**New (presentational only):**
- `src/components/commission/ui/CommissionSurface.tsx`: `SurfaceSection` (section shell + header), `StatePanel` (empty/no-access/error), `StatusPill`, `SkeletonLines`. Shared by calculator and settings.
- `src/components/settings/commission-grids/EditorHeader.tsx`: workspace header (back, grid title, status pills, last edited). Extracted from `GridEditor` to keep it under 200 lines.
- `src/components/settings/commission-grids/EditorSaveBar.tsx`: sticky save bar. Extracted from `GridEditor`, with identical props/logic passed in.

**Modified (markup/classes only; logic lines untouched):**
- Calculator: `src/pages/CommissionCalculatorPage.tsx`, `src/components/commission/calculator/{CalculatorWorkspace,CalculatorInputs,CalculatorResults,CalculatorNotice}.tsx`
- Settings: `src/components/settings/commission-grids/{CommissionGridsSettings,CalculatorGridCard,SharedGridsCard,PrivateGridsCard,LoadErrorNotice,GridViewer,GridEditor,GridDetailsSection,ContractLevelsSection,ProductsSection,ProductCard,VariantFields,RateMatrix,CreateGridDialog}.tsx`
- Docs: `WORK_LOG.md` (newest-first entry), this plan (status update).

**Not touched:** `useCalculatorInputs.ts`, `src/hooks/**`, `src/lib/commission/**`, `matrixRows.ts`, `gridFormat.ts`, `editorTypes.ts`, `ConfirmActionDialog.tsx`, `UnsavedChangesDialog.tsx` (wording deliberately matches Settings), Settings page/renderer/nav, all tests (they must pass unmodified), migrations and SQL.

### 4. Planned changes by surface
- **Calculator page:** widen to `max-w-5xl`. Header: title, plus a grid chip showing the selected grid's name and effective date (existing data). A contract-level tile keeps the exact `Your contract level: <value>` node. On `lg` it becomes a two-column workspace: inputs on the left in two labelled groups, Product (policy type → carrier → product) and Client (age, premium, term), and on the right a results card that is `lg:sticky`. The results card shows "Rate used" as a chip row, then the first-year total as the hero figure (`text-3xl`, primary accent), then Advance and Months 10–12 as a 2×2 breakdown. The same `dl aria-label="Estimate"` has its `dd` order unchanged. The empty result becomes a dashed panel with the calculator icon; the unavailable/config message keeps its single `role="status"`. The disclaimer becomes a muted footnote panel with an Info icon. Notices use `StatePanel`, and loading becomes a skeleton of the workspace.
- **Settings overview:** a one-line intro with an "Estimates only" muted pill (existing sentence kept). **Calculator grid** becomes a featured panel: primary-tinted border when on, a `StatusPill` ("In use" / "Off", built from existing data), the selector right-aligned on desktop and full-width on mobile. **AgentFlow grids** and **Your agency's grids** use `SurfaceSection` with count badges. Rows get hover backgrounds, name + pills on line 1, dot-separated meta on line 2, and actions grouped right; Delete is ghost with destructive hover. Empty states use `StatePanel` with the existing sentences.
- **Grid viewer:** the same header pattern as the editor (title, meta, Duplicate), a "Managed by AgentFlow" info strip, the matrix in a framed panel, and source notes as a tidy definition list. Its plain red load-error text becomes a `StatePanel` with the same message and `role="alert"`. No Retry is added, so its fetch behaviour stays as it is.
- **Grid editor:** `EditorHeader` (title = draft name, Calculator/Active/Inactive pills, last edited). Sections Details / Contract levels / Carriers and products / Rates as `SurfaceSection`s. Carrier groups get a cleaner header bar with a product count, and product/variant cards drop one border level (`bg-muted/30` inset rather than border-in-border). Level chips get clearer remove affordance and focus rings. The conflict banner moves to `warning` tokens (same text, same `role="alert"`).
- **Save bar:** sticky, `bg-card/95` with `backdrop-blur-sm` and a top border + soft upward shadow. A status dot (warning when "Unsaved changes", success when "All changes saved"; text unchanged), a validation summary as a compact list with an issue count, and Discard/Save right-aligned and full-width on mobile. Same buttons, same disabled rules.
- **Rate matrix (behaviour identical, memo comparator unchanged):**
  - Header: sticky, solid `bg-muted`, a "Level" eyebrow, `tabular-nums` level numbers.
  - Sticky first column: `bg-card` with a right-edge divider so scrolled cells never bleed under it.
  - Product heading rows: a `primary` left accent bar with semibold text, sticky-left so they stay readable when scrolled sideways.
  - Rows: hover tint plus `focus-within` tint, so the row being edited is obvious.
  - Editable cells: borderless `bg-muted/40` fields that gain a border on hover and a ring on focus, plus a `—` placeholder that visibly marks blank = unavailable.
  - Invalid cells: keep `border-destructive` and gain `bg-destructive/10 text-destructive`.
  - Read-only: blank `—` drawn at `text-muted-foreground/50` so real rates (including `0`) stand out.
  - A small legend (blank / 0 / invalid) built from the existing helper sentence.
  - Mobile: `max-h` uses `min(32rem,70vh)`.

### 5. Risks and mitigations
- **Test selectors:** the tests depend on exact strings, roles and counts (`Your contract level:` own text node, a single `role="status"` in results, `dl[aria-label=Estimate]` `dd` order, a single `role="alert"` during conflict, a cell `className` containing `border-destructive`, button names such as `Delete`, `Disable`, `Remove level`, `Save changes`). Mitigation: no copy or role changes, no added `role="status"`/`role="alert"`, and all tests run unmodified.
- **Draft preservation invariant:** the editor must stay at the same element position in `CommissionGridsSettings` across background errors. Mitigation: that file's branch structure is left unchanged (wrapper classes only).
- **Sticky stacking:** the save bar is `z-30` and the matrix header `z-20/30` inside its own scroll container. The save bar's `-mx-6` relies on the Settings card's `p-6`, which is unchanged.
- **The 200-line rule:** `GridEditor` is at 161 lines, so the header and save bar are extracted.
- **Private data (D1):** before/after screenshots may use **synthetic test fixtures only**, never the FFL grid or production data.
- **Matrix performance:** class changes only. No extra per-cell state, effects or context.

### 6. Stages
1. Branch `refactor/commission-ui-polish` from `main`; `npm ci`.
2. Shared primitives (`CommissionSurface.tsx`).
3. Calculator page + components.
4. Settings overview (calculator card, shared/private lists, intro, error notice, create dialog option cards).
5. Editor shell (header, sections, carriers/products/variants, conflict banner, save bar) + viewer.
6. Rate matrix.
7. Verify: `npx tsc --noEmit`, `npx vitest run src/components/commission src/components/settings/commission-grids src/lib/commission`, `npx eslint` on touched files, `npm run build`. Optional synthetic-fixture screenshots (light + dark, desktop + mobile) via a throwaway harness in the scratchpad (not committed).
8. `WORK_LOG.md` entry + plan status, then commit and push the branch. **No PR unless Chris asks.**

## 2026-10-15 — Commission backend release complete; frontend PR #447 pending merge

**Production:** Three byte-verified migrations are installed in AGENTFLOW CRM (`20261015211858` schema,
`20261016035150` operations and `20261016035626` reference-import infrastructure). The exact approved
private FFL artifact was imported through Supabase MCP outside migration history. Ledger, source/artifact hashes,
stored-row fingerprint and counts (41 products, 57 variants, 11 carriers, 963 rate cells, 57 references) match
the source-backed verification, and the original CSV was not modified. Availability, enablement and calculator
selection each have **one** row, all for **Family First Life - Chris Garness**; all other agencies have zero
availability/access and no selection. No frontend merge or production deployment has occurred yet.

**Security:** The six agency-write RPCs are SECURITY DEFINER owned by NOLOGIN/NOBYPASSRLS
`agentflow_comp_operator`. Direct authenticated and service-role writes to commission tables are denied;
all nine commission tables have RLS. Supabase's managed CREATEROLE flow produced two
`pg_auth_members` grants to the **same sole member** `postgres` (one grantor `supabase_admin`, one
`postgres`), not two distinct member roles. The A10f test now verifies distinct grantees and rejects any
non-`postgres` membership. The database role/grant state is otherwise as reviewed.

**Remaining:** The six migration/rollback filenames have been reconciled to actual production versions without
altering SQL bytes. Final exact-head CI, PR #447 merge and canonical Vercel `agentflow` / `www.fflagent.com`
deployment verification remain. No further migration or import is authorized by this record.

## 2026-10-15 — Commission release compatibility closeout (PR #447, pending production authorization)

**Status:** Draft PR #447 head `bf6d76384184c310aada39227a19b49919f66ac7` passed all seven GitHub workflows, including the complete PostgreSQL 17.6 commission runner (restricted-SET and non-super-role probes, permission/availability negative controls, 59 concurrency assertions, rollback/reapply). No frontend changes in this closeout. Production has only schema migration `20261015211858`; migration 2 failed on the original custom-GUC approach and remains unapplied. No rates, availability, activation, merge or deployment has occurred.

**Changes:** The still-unapplied operations migration now uses a NOLOGIN/NOBYPASSRLS `agentflow_comp_operator` role and an audit-only actor-UID helper rather than a custom GUC. All three private postgres-only ops scripts use psql client approval variables rather than unsupported managed-Postgres SET parameters, with refusal checked by CI. Public synthetic tests and branch docs were updated; private source and import artifact remain byte-identical to their reviewed SHA-256 values and have not entered Git.

**Exact current hashes:** operations migration `0883a44277edb21d294f30a4f51a164ca12a1f445c331cb16b805965e06f3dd9`; operations rollback `4498a5dd41d0284e99905754c30393977c5829d65fd977704fc64203879b469a`; import ops `5015c3077abd5957a12a5950294f830d8fcf3a98f74aec5e88bbc363991f7e1f`; availability ops `a6cf926fdcf9dc58d740d19fa9178071b4fca6dcd14f395f3e4ba9fbe4d5baa3`; activation ops `bec9167c7d0247af1c0d9e0c8df50f89bdec2d47f5beb6485dd83abc44512d7d`. Schema migration `1f8e14fb2119eec01da44d3aff6ba34417c300451495f2028de501e7eb66da70` is already applied; reference infrastructure migration `3cbe4d6947f725d5e4d9e52087ace0fba33a55827d92b7cec9d01d900e55bff0` is pending. Source/artifact SHA-256 and content fingerprint match the private verified manifest.

**Release boundary:** No additional production mutation is authorized by this documentation update. Recheck the exact branch head and production migration state, obtain Chris's explicit approval of the revised production operation and import/availability/activation route, apply each step with read-back verification, then reconcile migration filenames, rerun CI, merge and verify canonical `agentflow` production. Separate follow-up: the existing `profiles.commission_level` self-edit permission issue.

## 2026-10-15 — Commission production authority correction after migration-2 SET failure

**Status:** Production release paused safely after schema migration **20261015211858** applied byte-identically. The
next operations migration failed atomically with `42501 permission denied to set parameter "agentflow.comp_operation"`.
No operations functions, reference import, FFL data, availability, activation, merge or deploy followed the failure.

**Correction on draft PR #447:** the still-unapplied operations migration now forward-corrects the applied schema to
a dedicated `agentflow_comp_operator` role: NOLOGIN, NOSUPERUSER, NOBYPASSRLS, no client/server-key membership.
Only trusted `postgres` is a member so migration/rollback can administer the six owned write RPCs. Authenticated
loses all commission base-table write grants. Those six public write RPCs are SECURITY DEFINER owned by the narrow
role; the role remains subject to RLS, and both policies and the first trigger re-resolve the real JWT/profile actor
through the canonical helpers. The legacy custom-GUC authority is not used by migration 2.

**Verified correction:** exact code head `215ab05c673b171b36b107d68c5f3fb7f9cedc35` is green on all GitHub workflows. PostgreSQL 17.6 passed schema/access/operations/import/reconciliation, restricted-SET reproduction, non-super CREATEROLE ownership transfer, widened-grant/BYPASSRLS/membership negative controls, 59 concurrency assertions, rollback and reapply. Corrected operations SHA-256: `dc0c524b36abc4b97db83dfdd10ed9f62ab14fc4c9f8957ed0a56273a60c1c25`; operations rollback: `593abb853cbe30fe423924b9d0e2dcbf874c92dc66ffb3860f6b86a1f299cc01`.

**Production boundary:** migration 1 remains production history exactly as version `20261015211858`. Production contains zero comp grid/import/availability/access/settings rows, no operation role and no commission write RPCs. The revised migration 2 and every later release step require a fresh exact production approval.

## 2026-10-15 — Commission Calculator + agency commission grids: DRAFT PR #447 (not merged; schema migration applied only; release paused)

**Status:** Chris approved local implementation of the complete calculator and agency grid editor on one branch (`feature/commission-calculator-agency-grids`, base `origin/main` `dacd921`), intended for one PR, with decisions D1–D4 and corrections 1–6. **Implemented locally** in commits `9b615f5` (plan), `fea545d` (database layer), `44d550a` (frontend), closeout records `fb27512`, and the pre-publication `service_role` correction `14d9fa4` (read-only on the comp tables) with its records; verified on synthetic data only (`docs/plans/2026-10-15-commission-calculator/verification.md`). **Published 2026-10-15 as draft PR #447** (Chris approved draft publication only): first head `3971fd0` (after merging `main` twice, #445 and #446, to resolve `WORK_LOG.md` conflicts), then the approved CI correction `2db6de2` (A10f collation-independent ordering, one path-scoped `.gitattributes` rule for the CRLF synthetic fixture, one plan whitespace fix) and its status records, then the approved runner correction setting `NO_COLOR=1` on the editor save-contract Vitest call (on `10e1a73` the 17.6 job passed that test 2 of 2, but the runner's plain-text summary check missed Vitest's colored CI output) with its records. No merge, deploy, Supabase migration, import, activation or hosted-database mutation is authorized or was done; Supabase Preview did not run (concurrent preview-branch limit); production stays read-only (advisor reads included). **Real-data validation passed locally (2026-10-15):** Chris supplied the CSV, and the private import, reconciliation and source-backed acceptance passed on disposable local databases (value-free results in `verification.md`). **Shared-grid availability (D5, 2026-10-15):** a shared grid now reaches only the agencies AgentFlow makes it available to; at launch the FFL Compensation Grid is available to *Family First Life - Chris Garness* only (below). **Not yet released:** a durable private location must be named (D1), and the release needs Chris's separate, exact approval of the release package (plan §12). **Full plan:** `docs/plans/2026-10-15-commission-calculator/implementation_plan.md`.

**Independent-review correction (Chris approved 2026-10-15; planned here before any edit; details in plan §10).** Two findings on head `c354895`, fixed on the same draft PR:
1. **A background read error could destroy an unsaved draft.** Settings › Commission Grids replaced the page when a background overview or catalog refresh failed, unmounting an open editor and its draft. The editor's own snapshot-error branch hid its controls and its Stay/Leave dialog while the navigation guard stayed active. **Fix:** only a failed *initial* load replaces a view. A failed background refresh keeps the last good data, the open editor, its draft, its dirty registration and its dialogs, and shows a compact error with Retry. A save followed by a failed refresh reads as saved, with Retry, not as unsaved or permanently disabled. Logout, permission loss and a user or agency change still remove access and reset the open editor, so no draft carries across. Drafts stay in memory only.
2. **A NULL revision bypassed delete conflict protection.** `comp_delete_private_grid` will refuse a missing grid id or a missing, zero or negative revision (22023) before the admin operation starts. The locked revision comparison stays as it is.

The operations migration is unapplied on every hosted database: production's migration history and catalog were checked read-only, and no preview branch has it. It is therefore corrected in place (rule #25), and its checksum is updated in the release records. **Intended files:**
- `supabase/migrations/20261016035150_commission_grids_operations.sql`
- `supabase/tests/commission_grids_operations.sql`
- `src/components/settings/commission-grids/CommissionGridsSettings.tsx` and `GridEditor.tsx`
- `src/hooks/useGridEditorDraft.ts`
- a new `src/components/settings/commission-grids/LoadErrorNotice.tsx`
- a new QueryClient-backed test, `src/components/settings/commission-grids/__tests__/draftPreservation.test.tsx`
- records: this file, the detailed plan (§8.1, §10, §12), `verification.md`, `WORK_LOG.md`, and one line in the `AGENT_RULES.md` commission invariant

`useCommissionGridsAdmin.ts` was reviewed and is not expected to change.

**Implemented and verified locally** (plan §10):
- **Regression tests:** before the fix, the new tests reproduced both findings; after it, they pass.
- **Other checks:** the full database runner, the frontend job's tests, scoped ESLint, both type-checks (the same 84 app diagnostics as before) and the build all pass.
- **Checksums:** the operations migration's checksum is now `7e3caad6…` (it was `d7c20e17…`). The other migrations, the ops scripts and the fixture are unchanged.
- **CI:** results for the new revision go in the PR description.

**Final private FFL validation and release preparation (Chris requested 2026-10-15; planned here before any record edit).** Chris supplied the source CSV (expected SHA-256 `998307b4…`, matched) and confirmed one source cell as authoritative; that decision is recorded privately with the values, never here. Scope:
- **Private, outside Git:** exact validation (importer and an independent check), the deterministic artifact, import into disposable loopback databases only, bidirectional reconciliation and source-backed acceptance. Results enter public records only as SHA-256 values, aggregate counts and PASS/FAIL.
- **Public, value-free:** merge `origin/main` (`b5976e0`, #448) to clear the `WORK_LOG.md` conflict; the `AGENT_RULES.md` commission-invariant heading (it still says "branch only: nothing pushed"); the manifest's null fields; the runbook status; the detailed plan's status, §10 and §12 release package; `verification.md`; this file; one `WORK_LOG.md` entry. No code, test, migration, ops-script, fixture or workflow change.
- **Not authorized:** any production migration, import or activation; merge; deploy; RLS or migration-history change; any hosted-database mutation. The phase ends with the release package for Chris's approval.

**Done and verified (release preparation; plan §10 and `verification.md`):**
- **Private checks, all PASS.** Source checksum matched. Importer validation: 0 anomalies, 41/57/11. Independent source check: 49 PASS, 0 FAIL. Artifact `cf83d992…`: deterministic, verified, and equal to the CSV. Disposable import: `imported`, then `already_imported`. Reconciliation: 0 differences in both directions on C and `en_US.UTF-8`, and 7 negative controls fail as required. Activation rehearsal: 21 PASS. Source-backed acceptance: 49 of 49.
- **Public changes.** The merge commit `9cfaf16` (`main` #448; `WORK_LOG.md` resolved additively) and the value-free records listed above. Nothing private is in Git.
- **Release package.** Plan §12 now reflects the actual partial release: schema migration `20261015211858` is applied and empty; every later action remains paused.

**Shared-grid availability correction (Chris requested 2026-10-15; planned here before any edit; detailed plan §2 D5 and §10).**

*Decision.* An agency can see, enable, read or copy an AgentFlow shared grid only after AgentFlow makes that grid **available** to it. Being an Agency Admin is not availability. At launch, the FFL Compensation Grid is available only to *Family First Life - Chris Garness*. This supersedes C6's "other Agency Admins may self-enable after release". Platform roles and Control Center permissions are not used.

*Design (smallest database-authoritative mechanism):*
- **New table `public.organization_comp_grid_availability`.**
  - Columns: `organization_id` (required), shared `grid_id`, `created_at` and `created_by`; primary key `(organization_id, grid_id)`.
  - It can only name a shared grid (the same nil-scope foreign key as the access rows).
  - It is server-only: RLS on, no client policy, no anon or authenticated privilege; `service_role` has SELECT only.
  - Postgres-only functions write it. There is no Agency Group peer read and no platform or Super Admin bypass.
- **Enabled access depends on availability.** `organization_comp_grids` gets a foreign key to availability, `ON DELETE CASCADE`.
  - An access row cannot exist without availability.
  - Removing availability removes the access row. The existing access-revoked trigger then clears that agency's calculator selection if it pointed at the grid.
  - Private copies are separate grids and are untouched.
- **Enable checks availability.** The access trigger `private.comp_access_rules` runs for every writer. It also requires availability for that agency and grid, locked `FOR SHARE`, and otherwise refuses PT404.
  - So an enable, by any id, refuses a grid that is not available.
  - Snapshot, content reads, selection and copy already require the access row, so they inherit the rule.
- **Catalog filter.** `comp_list_shared_grid_catalog()` returns only active shared grids available to the caller's agency.
- **New postgres-only functions:**
  - `private.comp_make_reference_grid_available(agency name, grid)`: exact unique name; a verified import is required; retry-safe.
  - `private.comp_remove_reference_grid_availability(agency name, grid)`: locks the agency's settings row first, then removes availability; the access row and the selection are cleaned up as above. It reports what it cleared.
- **Unchanged behaviour:** disabling keeps availability. The lock order becomes settings → grid → availability → access → product → children.
- **Release.** A new ops script, `commission_grids_make_available_home_agency.sql`, creates availability for the exact unique name only. The existing activation script (initial enable and select-if-empty) then runs for that agency, and it now needs availability first.

*Migration handling.* The three commission migrations are unapplied everywhere:
- production's migration history and catalog were re-checked read-only;
- the only Supabase branches are the PR #294 and #378 previews, which predate this feature.

They are therefore corrected in place (rule #25), and their new checksums replace the old ones in the release records. No new migration, and no change to migration history.

*Files to touch:*
- **Migrations:**
  - `supabase/migrations/20261015211858_commission_grids_schema.sql`: the table, the access foreign key, the trigger check, RLS and grants;
  - `supabase/migrations/20261016035150_commission_grids_operations.sql`: the catalog filter;
  - `supabase/migrations/20261016035626_commission_grids_reference_import.sql`: the two functions;
  - the schema and reference-import rollback files.
- **Ops scripts:** the new `supabase/ops/commission_grids_make_available_home_agency.sql`; and `supabase/ops/commission_grids_activate_home_agency.sql`, whose header changes only.
- **Tests and runner:**
  - `supabase/tests/commission_grids_harness.sql`, `…_schema.sql`, `…_access.sql` and `…_import.sql`;
  - `scripts/commission_grids_concurrency.mjs`;
  - `scripts/run_commission_grids_tests.sh`.
- **Records:** this file, the detailed plan, `AGENT_RULES.md` (the named exception and the commission invariant), `verification.md`, the runbook and `WORK_LOG.md`.
- **Frontend:** no change expected. The settings card already describes the catalog as grids "available to this agency", and copy sources come from enabled catalog entries.

*Tests to add (negative):*
- The home agency's Admin sees and enables the grid once it is available.
- Another agency's Admin cannot see it in the catalog, cannot enable it by id, and cannot snapshot, read or copy it.
- Removing availability leaves no unauthorized selection.
- Private copies stay independent.
- Agents and Team Leaders cannot manage availability or enable shared grids.

**Implemented and verified locally (availability correction; plan §10 and `verification.md`):**
- **As built.** As designed above, plus one refinement found while writing the tests: withdrawing availability that does not exist returns `removed: false` and writes nothing.
- **Tests.**
  - Access A4 changed and A11 added. The refused callers include another agency's Admin, its Super Admin holding the `platform_admin` platform role, an agency-less platform admin, A's Agency Group peer, Agents, Team Leaders and `service_role`.
  - Import I1 and I6 changed and I8 added. Schema S1o–S1s and S6k–S6n.
  - Concurrency scenario 9: withdrawal against enable, select and copy, in both orders.
  - Ops-script checks, and two negative controls: no availability gate fails A4m; an unfiltered catalog fails A4l.
- **Checks.** The full runner passes on C and `en_US.UTF-8` (66 checks each; CI runs PostgreSQL 17.6). The CI frontend command, root `tsc`, the app type-check (the same 84 diagnostics), ESLint on the 64 branch code files and the build all pass.
- **Private re-run with the real artifact** (disposable loopback databases only). The fingerprint is unchanged and reconciliation passes. Activation is refused before availability. The availability and activation scripts then pass, followed by 4 + 28 + 7 rehearsal checks, and the MCP route passes too. Acceptance passes 49 of 49. No rate changed.
- **Checksums.**
  - Changed: schema `1f8e14fb…` (was `84637cf3…`), operations `dc0c524b…` (was `7e3caad6…`), reference import `3cbe4d69…` (was `b8b2836b…`), activation ops `46c41c89…` (was `47f91f70…`, header only).
  - New: the availability ops script `c484c040…`.
  - Unchanged: the import ops script `d2825d41…` and the fixture `9bad2737…`.

**Release-package Vercel correction (Chris, 2026-10-15; records only).** Chris accepted the availability implementation and CI on head `885004e` for the final release preflight. Plan §12 now treats `agentflow` (`www.fflagent.com`, `fflagent.com`) as the canonical production project, with rollback candidate `dpl_6LM8RRL2guFmeMzxjA7bhEVDv44B`. `agentflow-life-insure` (Vercel-hosted domains only) is recorded for completeness and never gates release success. No Vercel setting changes. Still open before the final read-only preflight: P1 (durable private storage of the exact CSV and artifact) and P4 (Supabase "Deploy to production" confirmed off).

**Decisions:**
- **D1:** the real FFL source stays private (never in Git, public CI, PR text, screenshots or public docs, including the carrier-specific acceptance expectations). Reference data loads through a documented private-import workflow; all DDL stays in committed migrations.
- **D2:** `#APPROVE_RLS_CHANGE` for authoring and local testing of the new compensation tables' policies only, documented as the **Shared compensation grid exception**.
- **D3:** the calculator's navigation and route gate respect "View Own Commission Percentage".
- **D4:** the CSV is still required; the private import, reconciliation and source-backed acceptance are BLOCKED, and the feature is not release-ready. **Update 2026-10-15:** the CSV was supplied, and those checks passed locally.

**Design proof first (C1):** authorization and locking proven in a disposable loopback PostgreSQL 16 database with real non-bypass roles before building on them (plan §4.5).

---

## 2026-10-15 — RECONCILE WITH MAIN `b5976e0`, THEN PHASE B THROUGH THE DOCUMENTED psql / CLI FALLBACK (approved): Google Sheets PR #442

**Request (Chris, 2026-10-15, after Phase B attempt 1).** Chris approved:
1. merging current `main` `b5976e0` into `claude/keen-brown-e4u3ht`;
2. re-running the required verification against that `main`;
3. completing Phase B through the documented recovery path:
   - B2: the exact migration file through `psql --single-transaction`;
   - verify production;
   - only then record version `20261013120000` with `supabase migration repair`;
   - B3: deploy only the four named Google Sheets functions, one at a time, with the Supabase CLI.

This replaces further large requests through the Supabase MCP connector.

**Not approved / never used:**
- another MCP `apply_migration`;
- splitting the migration across `execute_sql` calls;
- the Dashboard SQL editor;
- `supabase db push`;
- an unscoped `supabase functions deploy`, or `--prune`;
- direct edits to migration-history tables;
- partial bundles.

Also not approved: Phase C, D and E, merging PR #442, Vercel or flag changes, cron, the Vault worker token, a Google connection, imports and test leads. Any checksum mismatch, unexpected production state or out-of-scope need is a stop.

**Outcome so far (2026-10-15): reconciliation DONE and verified; Phase B stopped before any production change. This environment cannot reach production, so the production stages go to Chris.**
- **Merge:** `bf6b644`, with parents `fffd67f` (this plan) and `b5976e0`.
  - `WORK_LOG.md` resolved byte-exactly: #448's entry plus the previous branch file.
  - `AGENT_RULES.md` gains #448's bullet (+1 line).
  - All 11 Sheets checksums are unchanged, and the PR is still 88 files against `main`.
- **Verification:** every check is green against a fresh `b5976e0` worktree (`verification.md` §15.3):
  - type checks: root tsc passes; app tsc 84 = 84;
  - Vitest: full suite with no new failure (5,443 against 5,420 passed, plus 23); focused 127/127;
  - Deno: Sheets 78/78 plus `deno check`; all 340 = 262 + 78;
  - SQL/PostgREST suite and real pg_cron check: ALL PASSED;
  - regression evidence: OK;
  - ESLint: 29 files clean. Build: passes. Browser flow: 48/48.
- **Records:**
  - `verification.md` §14 (attempt 1) and §15;
  - the release package: status, §0.C, §3/§4 "How", the additional read-backs, the rollback target, §10 APPROVED and the §10.1 staged commands;
  - `WORK_LOG.md`.
- **Direct access:** unavailable from Claude's environment, because there is no database credential, the egress policy blocks the Supabase hosts, and the Supabase CLI is not installed. So the production-changing stages (B2 psql, `migration repair`, B3 deploys) are handed to Chris (release package §10.1). Claude runs every read-only verification between them.
- **Next:** exact-head CI green and the PR mergeable, then a fresh read-only preflight and Claude's GO for stage 1.

**Phase B attempt 1 (2026-10-15, 17:45–18:25 UTC): stopped at B2; production unchanged.**
- Two identical MCP `apply_migration` calls timed out at the 60 s tool limit.
- Neither reached Postgres: no `statement:` line under `log_statement = ddl`, no error, no lock wait.
- Read-only probes of the same SQL as a literal also stalled at 86, 68 and 30 KB, while small queries returned instantly.
- Advisors at 18:23 UTC were identical to the pre-B2 baseline.
- Evidence will go in `verification.md` §14.

**Starting points.**
- Branch head: `40ac439258be595f8206766fc034a2bcb7fa39f8` (clean, equal to origin).
- `origin/main`: `b5976e0c141206e8b0f567984437358af4b1098b`.
- Merge base: `03ef0cb` (the previous reconciliation).
- One new `main` commit: `b5976e0` (#448), a squash merge with parent `03ef0cb`.

**#448, HOTFIX: Team Leaders can invite Agent users (full diff checked).**
- Files: `invite-user` and `send-invite-email` Edge functions, `InviteUserModal.tsx`, `UserManagement.tsx`, two new tests, its plan, one `AGENT_RULES.md` bullet (under invariant #20) and a WORK_LOG entry.
- No migration, `config.toml`, permission default, shared Edge module, `package*.json` or build-config change.
- No Sheets file imports anything it changed.
- Production already runs its functions: `invite-user` v232 and `send-invite-email` v236 (deployed 17:29–17:30 UTC), and frontend `dpl_6LM8RRL2guFmeMzxjA7bhEVDv44B` at `b5976e0`.

| File | Git result (preview) | Resolution |
|---|---|---|
| `WORK_LOG.md` | Conflict: both sides prepend at the top. | Newest first: #448's 2026-10-15 entry first. `main`'s and the branch's other 2026-10-15 entries are already in time order. Every entry stays byte-identical to its side, and none is dropped or duplicated. |
| `AGENT_RULES.md` | Auto-merges. #448 adds one bullet under #20; the Sheets section is at the end. | Accept. Check that the bullet and the Sheets section each appear exactly once. |

**Semantic review.**
- **Settings.** #448 changes only User Management's invite flow. The Sheets Settings entry, `settingsConfig.ts`, `SettingsRenderer.tsx` and `permissionDefaults.ts` are untouched by it.
- **Edge.** The invitation functions share no module with the Sheets bundles, so the four Sheets bundles cannot change.
- **Migrations.** None added, so the Sheets migration's bytes and version order are unaffected.

**Steps.**
1. Commit this plan, then `git merge --no-ff origin/main`. No rebase, amend or force-push.
2. Confirm unchanged: migration SHA-256 `fc68da86bfa972148b72302b3bc0daf8d227453b75fdadd6ef8578908d76efed`, the pending/rollback/ops files, and the four bundles; `git diff origin/main` must list only this PR's files.
3. Verify the merged head, against a fresh `b5976e0` worktree wherever a baseline is needed:
   - `npx tsc --noEmit`, and `npx tsc -p tsconfig.app.json --noEmit` compared with `main`;
   - Sheets Vitest, Sheets Deno tests and type checks;
   - the SQL/PostgREST suite and regression evidence;
   - ESLint, `npm run build` and the browser Sheets flow.
4. Update `verification.md` (§14), `release-package.md`, `WORK_LOG.md` and this file. Push only this branch and keep PR #442 in draft. Exact-head CI must be green and the PR mergeable before any production change.
5. Run a fresh read-only Phase B preflight immediately before B2:
   - zero Sheets objects and rows;
   - helper MD5 `a199d5dd…`;
   - migration checksum;
   - advisor baselines;
   - frontend deployment and Edge inventory, including the #448 versions, which are never touched.
6. **Direct access.** Check `psql`, the Supabase CLI and a database connection held in an environment variable, never printed.
   - If this environment cannot reach production, stop before any change.
   - Then give Chris exact commands for his Mac, in gated stages, with Claude doing every read-only verification between them.
   - The sequence is B2 `psql`, then read-backs and the advisor delta, then `migration repair` and `migration list`, then records and green CI, then B3 one function at a time with explicit names, then read-back and disabled-state smoke tests.
7. Because the CLI records the authored version, there is no restamp unless `migration repair` records a different version.

**Current production release state (read-only, 2026-10-15 ~18:10–18:25 UTC).**
- Migration history: 324 rows, latest `20261010172702`.
- Sheets: zero objects, zero Sheets Edge functions, helper MD5 `a199d5dd…`.
- Frontend: `dpl_6LM8RRL2…` at `b5976e0`.
- `GOOGLE_SHEETS_ENABLED`: absent, per Chris; this environment cannot list secret names.

**Stop if:**
- a conflict needs an approved behaviour to change;
- the migration bytes or a Sheets bundle change;
- a new diagnostic or test failure appears;
- CI is red or the PR is not mergeable;
- any production preflight value differs;
- direct access is unavailable from here, in which case stop before mutation and hand over the commands.
---

## 2026-10-15 — RECONCILIATION WITH CURRENT MAIN BEFORE PHASE B (approved; branch only; no production mutation): Google Sheets PR #442

**Request (Chris, 2026-10-15).** Google Cloud owner setup (Phase A) is complete. Before any Phase B deployment, merge current `main` into `claude/keen-brown-e4u3ht`, keeping both sides' approved work, then re-verify the exact reconciled head.
- **Approved:** the merge and its conflict resolution.
- **Not approved:** every Phase B action (secrets, migration, Edge deploys, Vault, Vercel env, flags, cron), merging PR #442, and test leads.

**Outcome (2026-10-15): DONE on the branch. No stop condition was hit.**
- **Merge:** `94e9bc18dde7b662939e6807cbb2dddca6537f29`, with parents `18e5395` (this plan) and `03ef0cb`.
- **Conflicts:** only `WORK_LOG.md` and `supabase/config.toml`, resolved as planned below. `AGENT_RULES.md` auto-merged.
- **Application code:** no change. Every file is byte-identical to its side.
- **Artifacts:** the migration (SHA-256 `fc68da86…6efed`) and the four Edge bundles are unchanged.
- **Verification:** every step-4 check passed against a fresh `03ef0cb` baseline: zero new TypeScript diagnostics (84 = 84), no new test failure, Deno 340 = 262 + 78, SQL, cron, regression evidence, ESLint, build and browser 48/48. Evidence is in `docs/plans/2026-10-13-google-sheets-import/verification.md` §13.
- **Records:** the release package was updated (reconciled head, §0.B, the Phase C rollback target, the Conversations health check, a fresh advisor capture before B2), along with `WORK_LOG.md`.
- **Production:** unchanged, checked read-only.
- **Exact-head CI:** all green on `a624eba`, recorded in `verification.md` §13.7. PR #442 is mergeable (`clean`) on base `03ef0cb` and stays in draft.
- **Next:** Chris's Phase B approval (release package §10).

**Starting points.**
- Branch head: `52a91087c1baaa3012665462d5fa5341704a5c6b` (clean, equal to origin).
- `origin/main`: `03ef0cbaecb1074655d568eb5a5a6a3d94d08866`.
- Merge base: `f91e4ba62e0d4eeeb9baec5e296c3ec5d6beb325`.
- Since the base: 19 commits on `main`, 18 on the branch.

**`main` since the base: three merges, 19 commits.**
- **`dacd921` (#443), ClearPath saved-lead SMS alerts.** A new Edge function `clearpath-lead-alert`, `[functions.clearpath-lead-alert] verify_jwt = false` in `supabase/config.toml`, a plan and a WORK_LOG entry.
- **`26f9bc1` (#445; `488d4fc` … `6a2a3b2`), instant manual SMS, frontend only:**
  - new: `src/lib/sms-send/*`, `usePendingSms`, `PendingSmsStatus`, and `PendingSmsAuthorityBridge`, mounted in `src/App.tsx`;
  - changed: Conversations and contact-record SMS code, and its tests;
  - CI: new `sms-consent.yml` paths and a responsiveness-fixture step;
  - docs: the manual-SMS amendment and the View As SMS wording in `AGENT_RULES.md`, WORK_LOG entries, the plan and its evidence.
- **`03ef0cb` (#446; `4b91c5e`), docs only.** The PR #445 production release record.

**File sets.** `main` changed 69 files and the PR 88; three overlap:

| File | Git result | Resolution |
|---|---|---|
| `AGENT_RULES.md` | Auto-merges. `main` edits the View As and send-result rules (about lines 379 and 391); the Sheets section is appended at the end. | Accept the auto-merge. Check that `main`'s two amendments and the Sheets section each appear exactly once and that nothing else moved. |
| `WORK_LOG.md` | Conflict: both sides prepend at the top. | Newest first by date: `main`'s four 2026-10-15 entries and two 2026-10-14 entries, then the four Sheets entries (all dated and committed 2026-10-13 UTC), then the shared history from 2026-10-12. Every entry stays byte-identical to its side. |
| `supabase/config.toml` | Conflict: both sides append after `email-unsubscribe`. | Keep `main`'s `clearpath-lead-alert` block where `main` put it, followed by the Sheets comment and the four Sheets blocks. No other function's block changes. |

The root `implementation_plan.md` changed only on the branch, so it does not conflict.

**Semantic review (checked even where Git reports no textual conflict).**
- **Settings and permissions.** `main` changed nothing under `src/components/settings/`, `src/config/` or `src/pages/Settings*`, nor `src/hooks/usePermissions.ts`, and added no `role_permissions` SQL. The Sheets wiring in `settingsConfig.ts`, `SettingsRenderer.tsx` and `permissionDefaults.ts` applies unchanged. Two tests from the `main` side read PR files, and both re-run on the merged head:
  - `reportsContracts.test.ts` pins `permissionDefaults.ts`. `main` did not touch the test, so the PR's updated pin applies.
  - The onboarding `catalog.test.ts` requires its CTA routes in `App.tsx` and its section slugs in `settingsConfig.ts`. The PR only adds a section, and `main` only adds the bridge to `App.tsx`.
- **Supabase client and auth.** `src/integrations/supabase/*` and `AuthContext` are unchanged. `main`'s `PendingSmsAuthorityBridge`, mounted above the router, only binds the memory-only SMS store to `useAuth()` and `onAuthStateChange`. The Sheets OAuth return is a full-page load of `/settings?section=google-sheets`, which the bridge does not touch.
- **Contacts and lead creation.** `main`'s contact changes are SMS display only, and `main` added no migration, trigger or lead-insert hook. `clearpath-lead-alert` runs only on signed external requests, with a fixed organization, sender and recipient, and never reads `leads`, so a lead created by Sheets cannot fire it. Sheets creates leads only in the backend.
- **Workflows and CI.**
  - `sms-consent.yml` gained paths and a fixture step. It already ran on this PR through `src/components/settings/**`, so it will now run `main`'s new steps.
  - `google-sheets.yml` is unchanged.
  - `onboarding-emails` and `twilio-account-balance` (through `supabase/config.toml`) and `a2p-registration` (through `settingsConfig.ts`) also trigger on this PR.
- **Build and runtime.** `main` changed none of these: `package*.json`, the Vite, TypeScript, ESLint or Vitest config, `deno.*`, `index.html`, `vercel.json`, `supabase/functions/_shared/**`. So the Sheets Edge bundles cannot change. `main` added no migration, so neither the Sheets migration's version order nor its bytes are affected.

**Steps.**
1. Commit this plan.
2. Run `git merge --no-ff origin/main`: a merge commit, with no rebase, amend or force-push. Resolve the two conflicts as above, then check `AGENT_RULES.md`.
3. Confirm unchanged:
   - the migration (SHA-256 `fc68da86…6efed`, 86,193 bytes);
   - the pending cron, rollback and ops checksums;
   - the four bundle digests;
   - no added cron objects or `cron.schedule` calls.

   Also confirm that `git diff origin/main` lists only Sheets files.
4. Verify the merged head, against a fresh `03ef0cb` worktree wherever a baseline is needed:
   - `npx tsc --noEmit`, and app `tsc` against `03ef0cb` (`scripts/verify-a2p-types.mjs`);
   - Sheets Vitest, and the full Vitest suite against `03ef0cb` (TZ=UTC, dummy Supabase env);
   - Sheets Deno tests, plus every repository Deno test against `03ef0cb`;
   - the SQL/PostgREST suite and the cron check;
   - regression evidence against `8b675e5`;
   - ESLint on changed files, `npm run build`, and the browser Sheets flow.
5. Update the release package, which still names `main` `f91e4ba`, production deployment `dpl_E7C5…` and head `b66c44f`. Also update `verification.md` §13, `WORK_LOG.md` and this file.
6. Push only `claude/keen-brown-e4u3ht` and keep PR #442 in draft. Confirm it is mergeable on base `03ef0cb`; if `main` has moved, repeat. Wait for all exact-head CI.
7. Check read-only that production is unchanged.

**Stop if:**
- a conflict needs an approved behaviour to change;
- the migration bytes or any Edge bundle change;
- a new TypeScript diagnostic or a new unrelated test failure cannot be fixed without changing either side's approved behaviour.
---

## 2026-10-13 — PILOT SWITCHED TO LIVE-PRODUCTION TESTING (documentation only; code `b66c44f` unchanged; nothing deployed, applied, merged or enabled): Google Sheets PR #442

**Decision (Chris, 2026-10-13):** run the controlled test directly in live production at `https://www.fflagent.com`, not on the protected Vercel preview.

**Release sequence** (each phase separately approved; details in `docs/plans/2026-10-13-google-sheets-import/release-package.md`):
1. **A — Google owner setup:** owner checklist §1, G0–G7.
2. **B — Backend deployed, disabled:** Edge secrets, foundation migration, four Edge Functions. `GOOGLE_SHEETS_ENABLED` unset, cron absent, no imports.
3. **C — Production code release, still disabled:** merge PR #442 with `VITE_GOOGLE_SHEETS_ENABLED` unset, then health checks.
4. **D — Live test activation:** both flags on and a frontend redeploy. Cron OFF; the manual real Google test with Sync now, on synthetic data.
5. **E — Normal operation, only after the real test passes:** privacy publication, Vault token and cron migration, the roughly five-minute checks, final verification.

**Production-only origins:**
- Picker referrers: `https://www.fflagent.com/*`, `https://fflagent.com/*`, `https://docs.google.com/*`.
- Return origins: `https://www.fflagent.com,https://fflagent.com`.
- No preview domain and no `*.vercel.app` wildcard.
- The callback is unchanged unless G2 finds an active Supabase custom domain.

**Found while re-checking Phase C; documented, no code change:**
- Merged with the flag off, the "Google Sheets" Settings entry is visible to all roles, because new sections default to visible.
- Its page shows "Google Sheets is not available yet." It still makes two read-only requests while open: `status`, which answers `enabled: false`, and the user's own (empty) sources, refreshed every 60 s.
- Settings → Permissions lists "Import from own Google Sheets".
- The release package no longer says the UI flag "hides" the page.

**Recommended for Phase D (Chris's decision):** switch that permission OFF for Agent and Team Leader before enabling. A stored denial wins, and Admin stays eligible. Without it, all 8 active users could use the feature during the test, subject to Google test users while the project is in Testing.

**Docs touched:** `release-package.md`, `verification.md` (environment note only), this file, `WORK_LOG.md`.

**Not approved or performed:** no production mutation, deploy, merge, Vercel change, flag change or Google authorization. PR #442 stays draft.

**Next:**
1. Chris completes §1 G0–G7 and reports only non-secret results.
2. Then comes the Phase B approval request (release package §10).
---

## 2026-10-13 — PILOT PREPARED; GOOGLE SETUP LEFT TO THE OWNER (no authenticated Google access); disabled-backend deployment awaiting approval: Google Sheets PR #442 (setup gate; code `b66c44f` unchanged; nothing deployed or applied)

**Outcome:**
- **Google Cloud setup:** not performed. This session has no authenticated Google access (gcloud UNAUTHENTICATED, no connector, no browser). The exact owner checklist is release package §1 (G0–G7).
- **Callback:** live Supabase traffic shows only `jncvvsvckxhqgqvkppmj.supabase.co`. The specified callback stands; Chris confirms the Custom Domains page (G2).
- **Pilot:**
  - **Account:** Chris (`ecf2bb91…`, Admin), on the protected branch preview.
  - **Data:** two synthetic sheets, with exactly 4 leads allowed.
  - **Exposure:** limited, not private. The 8 active users of the only active org could call the API once the backend flag is set.
  - **Workflows:** none exist in production.
- **Next approval:** release package §10, disabled-backend deployment (secrets, migration, four functions, flags off, cron absent).
- **Evidence:** `verification.md` §12.

**Approved by Chris on 2026-10-13:**
- the read-only release preflight;
- the listed Google Cloud setup actions (A–H);
- updating release documentation and status on `claude/keen-brown-e4u3ht`.

**Not approved in this gate:**
- production database writes or migration application;
- Supabase or Vercel secrets and environment variables;
- Edge Function deploys, and frontend merge or deploy;
- cron, live imports or workflow execution, and privacy publication;
- Google publishing status, branding, or the existing Gmail/Calendar clients;
- deleting preview branches or buying capacity.

PR #442 stays draft.

**Preflight (read-only, 2026-10-13):**
- `main` is still `f91e4ba`; the PR head is `b66c44f`. Every check on that head passed (Supabase Preview skipped: preview-branch limit reached). No new overlapping PR.
- **Production `jncvvsvckxhqgqvkppmj`:**
  - latest migration `20261010172702`;
  - no Sheets migration, relation, function, cron job, Vault secret or Edge function;
  - permission helper MD5 still `a199d5dd…b8`.
- Security-advisor baseline recorded: 224 findings, none Sheets-related.

**Documentation this gate will touch:**
- this file;
- `docs/plans/2026-10-13-google-sheets-import/release-package.md`: Google setup results or owner checklist, callback evidence, pilot plan, real Google test, privacy copy, and the disabled-backend deployment request;
- `docs/plans/2026-10-13-google-sheets-import/verification.md`: a separate release-preflight evidence section;
- `WORK_LOG.md`: a newest-first entry.

**Not planned:** any change to application code, migrations, tests, workflows or `AGENT_RULES.md`. Any implementation change found necessary needs an updated file list and Chris's approval first.
---

## 2026-10-13 — CORRECTIONS IMPLEMENTED on draft PR #442, verified locally and in exact-head CI (not deployed, not applied, not released): Google Sheets pre-release integrity fixes

**Outcome:**
- The three findings and amendments A–C are implemented on `claude/keen-brown-e4u3ht`, PR #442 (still draft).
- **Evidence:** 26 regressions fail on the reviewed `8b675e5` and pass here; 5 controls pass on both. Every Sheets CI job passed on `3e45be6`.
- **Where to look:** the detailed plan §0.9 ("Implementation status"), `verification.md`, `release-package.md` and the newest WORK_LOG entry.
- **Still gated:** the real Google-account test and every production step.

**Status:** Chris approved the §0.9 correction plan on 2026-10-13, including decisions 1–4, with amendments:
- **A:** end-to-end exclusion and recovery; ambiguous identity → Review with explicit per-row decisions and snapshot-bound apply.
- **B:** generation-safe finalization, review and Picker, with real-time lease checks and engine outcome handling.
- **C:** shutdown documentation that matches execution, with a tested admission gate.

The amended design and exact file list are in the detailed plan §0.9 (updated before any implementation edit). PR #442 stays draft.

**Approved:** implementation, isolated local testing, Sheets CI, branch pushes and the draft PR update.
**Still gated:** merge, deploy, production migrations, Google Cloud, production secrets/settings, production cron, privacy publication and live imports.

**Checked (read-only):**
- `main` is still `f91e4ba`, and no PR overlaps.
- The candidate migration is unapplied in production (`jncvvsvckxhqgqvkppmj`) and in PR #378's preview branch.
- PR #294's preview branch is inactive and predates the feature. No branch exists for PR #442.
---

## 2026-10-13 — IMPLEMENTED on draft PR #442, locally verified (not deployed, not applied, not released): Google Sheets lead import V1

**Status:** Chris approved implementation (D1–D11; "new row → create lead"; new rows by default) on 2026-10-13. The plan was revised first (§0 of the detailed plan).
- **Done:** the foundation migration (one narrowly scoped permission-helper row), four new Edge functions, the Settings UI, and SQL/PostgREST, Deno, Vitest and browser verification.
- **Not done:** no production change.

**Detailed plan:** `docs/plans/2026-10-13-google-sheets-import/implementation_plan.md` (§0 authoritative). **Release package:** `release-package.md`. **Evidence:** `verification.md` and the newest WORK_LOG entry.

**Awaiting:**
- review of the draft PR and the release package;
- the real Google-account test;
- a fresh check of Google publishing status;
- privacy copy approval;
- separately approved production steps.

*The Phase 1 plan-only status line below is kept as written.*

## 2026-10-13 — PLAN ONLY, awaiting Chris's approval: Google Sheets lead import V1

**Status:** Phase 1 review and plan only. No implementation file, migration, Edge function, secret, cron job, Google Cloud setting or production row was changed. Production was read-only.

**Full plan:** `docs/plans/2026-10-13-google-sheets-import/implementation_plan.md`. It contains the files to touch (§10), the new tables and functions (§5), the four new Edge functions (§7), pg_cron with a Vault worker token (§6.1), the Google Cloud requirements (§4.1) and the release sequence (§14).

**Approval needed:** decisions D1–D11 (§12).

**Separate gates:**
- Google publishing status: Testing grants expire after 7 days.
- Privacy copy for Sheets: proposed in §11.

---

## 2026-10-11 — Part A + D14 and Part B implemented on draft PR #440 (not merged, not released): UI copy cleanup takeover (V2 simple metric labels)

**Final targeted polish (2026-10-12):** Chris approved two presentation fixes on top of `d4b7257`: the Contact Flow Required Fields note, and the duplicate Permissions and coming-soon Settings headings. The exact files and lines are in the detailed plan §17.13. Implemented in `9010612`, with its tests, and verified against `e11c8bea`. No backend change. Owner acceptance on the protected preview follows. The PR stays in draft.

**Part B status (2026-10-12):** Chris approved the Part B plan with overrides (PB-10, PB-13, PB-15, PB-33, PB-1, PB-19/22, PB-21 and PB-26), recorded in the detailed plan §17.11 before any edit.
- **Implemented** on the same branch and draft PR #440, in commits `208be52` to `022e7d1` (detailed plan §17.12).
- **Records.** `reconciliation.md` names the implementing commit for each item.
- **Verified** against base `e11c8bea`; one independent final review and a fixture-based visual review were done (WORK_LOG 2026-10-12).
- **Not done:** signed-in acceptance, any backend change, and any production merge or deploy.
- **Awaiting:** Chris's review of draft PR #440 and its protected preview, signed-in acceptance, and separate approval for merging and the production release.

*The Part A entry below is kept as written on 2026-10-11.*

**Status:** Chris approved the isolated Part A with D1–D14 on 2026-10-11. It is implemented and verified on local branch `claude/ui-copy-cleanup-v2-20261011` (base `origin/main` `e11c8bea`), in commits `5587d3a` (Reports labels), `9fd72ef` (CRM labels), `cb14cfa` (rule and Data basis wording), `74219dc` (D14), `f23a987` (D14 follow-up, Settings Goals), `0c62756` (D14 tests) and `cba9e94` (whitespace). It is published as draft PR #440 with its normal protected preview (CI green). Nothing is merged, and there is no production deploy or backend change. The onboarding series stays INACTIVE. **Full plan:** `docs/plans/2026-10-11-ui-copy-cleanup-v2/implementation_plan.md` (§16 and §16.1 for Part A; §17 and `reconciliation.md` for Part B). **Evidence:** the newest WORK_LOG entry.

**Summary:**
- **Labels.** Simple metric labels across Reports, Dashboard, Leaderboard/TV, settings and CampaignDetail. CSV headers, CSV Note constants, ids, payloads and calculations are unchanged.
- **D14.** Display-only: a premium amount whose every policy has an unknown premium shows "Unavailable" or "—", never $0.00. Sorting, payloads and CSV are untouched.
- **Part B.** A fresh, targeted plan against current code (§17): 410 items across seven areas, each mapped and adversarially verified. 187 are still needed, 188 retained, 28 already satisfied and 7 superseded. No Part B app or test edit has been made. Nothing was recovered from the sandbox or reconstructed from old files.

**Awaiting:**
- Chris's approval of the Part B plan (§17.5 decisions PB-1 to PB-35) before any app or test edit;
- separate approval for merging and the production release.

---

## 2026-10-10 — BUILT, INACTIVE, final review done (draft PR; not merged, not deployed, not applied): role-based onboarding email series

**Final review (2026-10-10):** PR #438 was verified against production and merged with Chris's approval (`02ad8380`). The onboarding branch is rebased onto it, and only onboarding files change. The security review passed. One correction was approved and made: `sanitizeError` now redacts email addresses, unsubscribe tokens, `Bearer` values, Resend keys and JWTs from every logged or stored error. No merge or deploy mechanism activates the series while Supabase "Deploy to production" stays OFF. All local gates pass. Merge needs Chris's explicit approval; D12 still blocks activation. Details: detailed plan §16.

**As built (2026-10-10):** the full series is implemented on `claude/onboarding-email-series-20261010` and switched off by four independent locks. All local SQL, Deno and frontend gates pass, with zero new TypeScript diagnostics. Evidence is in the detailed plan §15 and WORK_LOG. Merge, migration apply, deploys, secrets, scheduling and activation each need Chris's separate approval (detailed plan §11). D12, a confirmed mailing address, blocks activation.

**Approval (2026-10-10):** Chris approved the D1–D11 defaults and Corrections A–C. D12 means no invented address; one must be confirmed before activation. Correction B is done first, as draft PR #438. Decisions, corrections and the exact file list are in the detailed plan, §14. Activation stays separately gated.

**Status:** plan only, on branch `claude/onboarding-email-series-20261010` (base `main` `e21728e`). No application file has been edited and no migration has been written or applied. No Edge Function, secret, cron job or trigger has been created, and no email has been sent. Production was only read.

**Full plan:** `docs/plans/2026-10-10-onboarding-emails/implementation_plan.md`. **Copy:** `docs/plans/2026-10-10-onboarding-emails/email-copy.md`. **Previews:** https://claude.ai/artifact/X18LPg9HJF4NVdaHGNxqWp.

**Summary:**
- **Mechanism.** A sweep enrolls users, a queue holds the steps and an Edge worker sends them. It follows the live platform-admin and `sms-consent-worker` pattern. No trigger is added to `auth.users` or `profiles`.
- **Schedules** (10:00 agency time):
  - Agent series: Day 1/3/5/8/14, for Agents and Team Leaders.
  - Admin series: Day 2/4/7/12.
  - Day 0 stays the existing welcome email, unchanged.
- **Four locks keep it off:**
  - a DB flag, default false, that also gates the enrollment and claim RPCs;
  - an Edge env kill switch;
  - no cron job;
  - an unapplied migration under `supabase/migrations/pending/`.
- **Historical accounts are never enrolled.** Only welcome emails sent after an activation timestamp count, and that timestamp is NULL today.
- **Opt-out.** A signed one-click unsubscribe, plus a Settings switch shown only when the program is enabled. It covers onboarding tips only.
- **Untouched:** `create-user`, `send-welcome-email`, the invitation emails, `send-email-previews`, the admin-notification system, `_shared/systemEmail.ts` and `_shared/systemEmailTemplates.ts`.

**Conflict noted (resolved 2026-10-10 by PR #438, merge `02ad8380`):** the platform-admin registration emails are live in production (migration `20261010172702`, `platform-admin-notify` v1, cron active), but `main` had no record of that release. See the detailed plan, §1 and D11.

**Awaiting:** Chris's approval of the plan and the exact file list (detailed plan §7), plus decisions D1–D12 (§10).

---

## 2026-10-10 — RELEASED (record reconciled 2026-10-10): Super Admin registration emails (new user / new agency)

**Release record (2026-10-10, reconciliation PR):** production carries migration `20261010172702` (authored `20261010200000`, identical bytes), Edge `platform-admin-notify` v1 (bundle byte-identical to `3a6fce2`) and the active cron job. The repository file was renamed to the recorded version. Evidence and limits: `docs/plans/2026-10-10-super-admin-registration-emails/deployment.md` §8. The status lines below are the pre-release history, kept as written.

**Release-prep status (latest):** the read-only preflight passed. Chris approved the two §A10 corrections (code, docs and local testing only), and both are implemented and verified (§A11). No production change has been made. Awaiting approval for production step 1 in `deployment.md`.

**Current status:** Chris approved Phase 3 on 2026-10-10. It is implemented and verified locally on `claude/super-admin-registration-emails-20261010` (rebased onto `main` `e21728e`). Nothing is merged, deployed, applied or pushed, and no production write was made. The exact production sequence is in `docs/plans/2026-10-10-super-admin-registration-emails/deployment.md`. §A9 (As built) records what was built; the text from §A1 to §A8 is the plan as approved, kept as written.

**Chris's decisions (2026-10-10):**
- D1: Option A, DB enqueue + Edge worker.
- D2: notify on successful account creation.
- D3: a **server-side configurable recipient secret** `PLATFORM_ADMIN_NOTIFY_RECIPIENT`, default `chris@fflagent.com`. This differs from my recommendation.
- D4: private Edge secrets + Vault authentication.
- D5: implement the test plan, but create no live production user without a separate approval.
- D6: document the live `create-user` v56 mismatch now and reconcile it in a separate PR.

Additional requirements: preserve the self-service restriction; never redeploy `create-user`; keep every failure non-blocking; keep the queue server-only; distinguish active, pending and suspended agencies; keep the shared renderer; change no customer-facing email; track the `create-organization` / `accept-invite` concerns separately.

**Original status line (plan stage):** Phases 1–2 only. The only repository change is this section of `implementation_plan.md`, on local branch `claude/super-admin-registration-emails-20261010` (base `main` `462fa12`). No application file edited, no migration applied, no Edge Function deployed, no secret created, nothing pushed. Production was only read (Edge Function list/source, catalog and count queries).

**Goal.** Email `chris@fflagent.com` once per real event:
- `[AGENTFLOW ADMIN] New User Registered`
- `[AGENTFLOW ADMIN] New Agency Created`

### A1. What was reviewed

- `AGENT_RULES.md` (all sections; relevant: §3, invariants #2, #4, #5, #10, #20, #21, #25, #28, #30, §8–§10), `VISION.md`, and `WORK_LOG.md`, the newest entries in full (2026-10-10 Reports PR-A/PR-B back to 2026-10-06) and every signup, system-email and welcome-email entry.
- **Work Log conflicts: none.** The open work (Reports PR-A/PR-B) touches no auth, email or organization code. Production's newest migration, `20261010043517`, matches the repository head.
- Code: `create-user`, `create-organization`, `accept-invite`, `invite-user`, `send-welcome-email`, `_shared/systemEmail.ts`, `_shared/systemEmailTemplates.ts`, `_shared/a2p/notifications.ts` (existing Resend outbox), `sms-consent-worker` (existing pg_cron + Vault worker auth), `AuthContext.signup`, `SignupPage`, `AcceptInvitePage`, `SuperAdminDashboard`, `supabase/config.toml`.
- Production (read-only): triggers on `auth.users` / `profiles` / `organizations`, `handle_new_user`, `provision_organization`, the FKs on `profiles`, `cron.job` (secrets masked), migration history, organization/profile counts.

### A2. Findings

**Registration and agency creation paths (traced):**

| Path | Creates | Called by the frontend? | Live state |
|---|---|---|---|
| `create-user`, invite mode | auth user → `handle_new_user` inserts `profiles` | Yes (`AuthContext.signup`) | v56, `verify_jwt=true`, live |
| `create-user`, self-serve mode | auth user + profile, then `provision_organization` (org + dispositions + founder attach in one transaction); compensating `deleteUser` on failure | Yes | **Disabled in production** (see drift below) |
| `accept-invite` `action:"accept"` | auth user + profile | No (legacy) | v45, deployed and callable with the anon key |
| `create-organization` | `organizations` row (direct insert) | No | v55, `verify_jwt=false`, **no auth check**; deferred item per invariant #20 |
| SQL / dashboard | either | n/a | possible |

**Authoritative success events.** Every user registration, whatever the path, ends in exactly one `INSERT INTO public.profiles` (PK = `auth.users.id`; `handle_new_user` trigger). Every agency creation ends in exactly one `INSERT INTO public.organizations`. Logins (`sync_last_login_at`), profile edits and onboarding-wizard saves are UPDATEs and never INSERT a second row. A row-level `AFTER INSERT` on those two tables is therefore the single authoritative, duplicate-free signal, and it covers paths the Edge layer cannot see.

**Rollback behaviour.**
- `provision_organization` is transactional, so a failed self-serve org rolls back the `organizations` INSERT and anything its trigger enqueued.
- A failed self-serve signup deletes the auth user, and `profiles_id_fkey` is `ON DELETE CASCADE`. The profile disappears, but a profile-level enqueue would already be committed, so the sender must re-check that the subject still exists after a settle delay.

**Live/repo drift (important).** Live `create-user` v56 (deployed 2026-10-02 22:55 UTC) returns `403 "Self-service signup is temporarily disabled…"` for non-invite signups. The repository copy does not have this guard, and no Work Log entry records it. **Redeploying `create-user` from the repo would silently re-enable self-serve signup.** This is a strong reason not to touch `create-user` in this feature.

**Production shape:** 4 organizations (3 self-serve agencies, all `suspended`), 16 profiles, last profile 2026-10-01. No existing admin-notification mechanism.

**Reusable infrastructure:**
- `_shared/systemEmail.ts` `renderSystemEmail` + `SYSTEM_EMAIL_FROM = "AgentFlow <team@fflagent.com>"` (verified sender). Invariant #21 requires every AgentFlow-owned email to use this renderer.
- `a2p_email_outbox` + `deliverEmails()`: an outbox table with `unique(user_id,event_key)`, an attempts counter, `last_error`, a Resend `Idempotency-Key` and a 23-hour stop.
- `sms-consent-worker`: pg_cron every minute → `net.http_post` with a **dedicated** Vault token (never the service-role key) → constant-time Bearer check in Deno.

### A3. Proposed design (Option A, recommended)

**Database enqueues, Edge sends.** No signup or onboarding code changes.

1. **Outbox table `public.platform_admin_notifications`**, platform-global like the Control Center tables.
   - RLS enabled; all privileges revoked from `PUBLIC`/`anon`/`authenticated`; `service_role` only. It is never readable by any tenant.
   - Columns: `id`, `event_type` (`user_registered` | `agency_created`), `subject_id`, `organization_id` (informational, nullable), `status` (`pending` | `sending` | `sent` | `skipped` | `failed`), `attempts`, `available_at`, `locked_until`, `last_attempt_at`, `sent_at`, `provider_message_id`, `last_error` (sanitized, ≤ 500 chars), `created_at`.
   - **`UNIQUE (event_type, subject_id)`.**
   - It stores ids only, never a PII snapshot. Details are read at send time.
2. **Two `AFTER INSERT` row triggers**, functions in `private`, `SECURITY DEFINER`, `search_path = pg_catalog, public, pg_temp`:
   - on `public.profiles`, which enqueues `user_registered`;
   - on `public.organizations`, which enqueues `agency_created`.
   - Each runs `INSERT … ON CONFLICT DO NOTHING` wrapped in `BEGIN … EXCEPTION WHEN OTHERS THEN RAISE WARNING`, so an enqueue failure **can never abort a signup or an org creation** (invariant #10 pattern). There is no network I/O in the trigger.
   - **No backfill:** existing rows never notify.
3. **Claim RPC `public.claim_platform_admin_notifications(p_limit int)`**, `service_role` EXECUTE only. It is an atomic `UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED)` that claims due rows:
   - `pending`, past the **60 s settle delay**, `available_at <= now()`; or
   - `sending` with an expired lease.

   Each claim sets `status='sending'`, a 5-minute lease and `attempts+1`. Overlapping cron runs can never both send.
4. **New Edge Function `platform-admin-notify`** (`verify_jwt=false`, invariant #2). Authorization is enforced in code: a constant-time `Bearer` comparison against the new secret `PLATFORM_ADMIN_NOTIFY_TOKEN` (≥ 32 chars). It accepts no body input (no recipient, no HTML, no ids). For each claimed row it:
   - re-reads the subject. If it is gone (for example a compensated self-serve failure), it marks the row `skipped`, `subject_deleted`, and sends nothing;
   - renders through the shared renderer;
   - POSTs to Resend with `Idempotency-Key: platform-admin-<row id>`;
   - on success marks the row `sent` and stores the Resend message id;
   - on failure returns the row to `pending` with backoff (1, 2, 5, 15, 30 min). After 6 attempts, or 23 h (Resend's idempotency window), it marks the row `failed`.
   - Every attempt is `console.log`/`console.error`'d with row id, event type and outcome, never the email body or secrets.
5. **pg_cron job `platform-admin-notify-every-minute`**: `net.http_post` to the function with `Bearer <vault 'platform_admin_notify_token'>`, filtered `WHERE length(decrypted_secret) >= 32`, the same shape as `sms-consent-recovery-every-minute`. It is a **no-op until the Vault secret exists**, so the migration is inert until secrets are provisioned. A notification normally arrives about 1–2 minutes after the event.
6. **Templates** in `_shared/systemEmailTemplates.ts`: `renderAdminUserRegisteredEmail`, `renderAdminAgencyCreatedEmail`.
   - **ADMIN ONLY** identifier: badge `ADMIN ONLY · INTERNAL NOTIFICATION`, plus an opening line "This notification is sent only to the AgentFlow platform administrator."
   - One additive helper `detailTable(rows)` in `_shared/systemEmail.ts`: table-based, inline CSS, every value `escapeHtml`'d.
   - Subjects are fixed strings, as specified.
   - CTA: `${siteUrl}/super-admin/organizations/<org id>`, or `/super-admin` when there is no org.
   - A plain-text part is included.
7. **Recipient:** a server constant `PLATFORM_ADMIN_NOTIFICATION_RECIPIENT = "chris@fflagent.com"` in the shared module. It is never taken from a request or a row.

**Email contents (no secrets, no auth data):**
- **New User:** full name, email, role, organization name + id (or "No organization yet"), signup source (`invite` / `self_serve` / `other`, from `user_metadata.signup_source`), invited by (inviter name, when an Accepted invitation matches), profile status, email confirmed (Yes / Pending), registered at (UTC and America/Los_Angeles), user id. **Never** passwords, tokens, invitation tokens, confirmation links, JWT/app_metadata or phone numbers.
- **New Agency:** agency name, slug, organization id, platform status, Twilio provisioning status, founder (name, email, role) when attached, member count, created at (UTC + PT).

**Duplicate prevention (five layers):**
1. INSERT-only trigger, one per primary key.
2. `UNIQUE(event_type, subject_id)` + `ON CONFLICT DO NOTHING`.
3. `SKIP LOCKED` claim with a lease.
4. A Resend idempotency key per row, which covers a crash after the send but before the update.
5. A terminal `sent` / `skipped` / `failed` status.

**Failure isolation:** the trigger swallows its own errors. Delivery is asynchronous in a separate function. No signup or onboarding request waits on it or can observe it.

**Tenant isolation:** the outbox is service-role only. Templates read one subject by id with the service role. Nothing is exposed to any tenant session, and no RLS policy on any existing table changes.

**Invariant #21 note:** the welcome-email rule forbids *DB-triggered delivery* and service-role keys in DB settings. Here the database only enqueues. Delivery stays in an Edge Function, authenticated by a dedicated Vault token, the approved `sms-consent-worker` pattern. I will amend invariant #21 to record this.

**Option B (not recommended):** send inline from `create-user` after success. It would need `create-user` rebuilt from the **live v56** source (drift risk above). It misses `accept-invite`, `create-organization` and SQL paths, and it adds latency and a failure surface to signup.

### A4. Files

**New:**
1. `supabase/migrations/<ts>_platform_admin_registration_notifications.sql`: table, grants/RLS, two trigger functions + triggers, claim RPC, guarded cron job.
2. `supabase/migrations/rollback/<ts>_platform_admin_registration_notifications.rollback.sql`: unschedule the cron job, drop the triggers, functions and table.
3. `supabase/functions/platform-admin-notify/index.ts`: thin handler (auth + loop).
4. `supabase/functions/_shared/platformAdminNotifications.ts`: recipient constant, detail loaders, send/backoff logic (injectable fetch for tests).
5. `supabase/functions/_shared/platformAdminNotifications.test.ts`: Deno tests.
6. `supabase/tests/platform_admin_notifications.sql` + `scripts/run_platform_admin_notification_tests.sh`: native PostgreSQL runner, localhost-proved (invariant #28).

**Edited (surgical):**

7. `supabase/functions/_shared/systemEmailTemplates.ts`: two render functions, plus tests in `systemEmailTemplates.test.ts`.
8. `supabase/functions/_shared/systemEmail.ts`: additive `detailTable()` (+ test).
9. `supabase/config.toml`: `[functions.platform-admin-notify] verify_jwt = false`.
10. `AGENT_RULES.md` (invariant #21 amendment), `WORK_LOG.md` (newest-first entry), this plan (as-built).

**Not touched:** `create-user`, `create-organization`, `accept-invite`, `invite-user`, `send-*-email`, Gmail OAuth / `email-*` functions, `workflow-executor`, Auth templates, every frontend file, every existing RLS policy. No migration edits.

### A5. Deployment (each step separately approval-gated; GitHub "Deploy to production" stays disabled per invariant #30, so changes go through MCP)

1. `apply_migration` with the exact reviewed bytes, then `list_migrations` and a catalog read-back (triggers, ACLs, cron job present and inert).
2. Secrets: Edge secret `PLATFORM_ADMIN_NOTIFY_TOKEN` and the identical Vault secret `platform_admin_notify_token`. See D4.
3. `get_edge_function` (expect not found) → `deploy_edge_function platform-admin-notify` → read back source + `verify_jwt=false`.
4. Smoke checks: an unauthenticated POST → 403; an authenticated POST with an empty queue → `{processed:0}`.

### A6. Verification plan

- **Local PostgreSQL 16 (isolated, synthetic data, localhost proved):**
  - a profile INSERT enqueues exactly once; an UPDATE (login, profile edit, wizard) enqueues nothing;
  - an org INSERT enqueues once; a rolled-back `provision_organization` leaves no row;
  - duplicate INSERT attempts → one row;
  - a trigger forced to fail still lets the profile/org commit (warning only);
  - concurrent claims never return the same row;
  - the settle delay and lease expiry behave as specified;
  - `anon`/`authenticated` cannot select the table or execute the RPC.
- **Deno tests (mocked Resend):**
  - correct recipient, `from`, subjects and badge;
  - all values escaped; no token/password/link fields present;
  - a deleted subject → `skipped`, no send;
  - Resend 500 / timeout / missing key → `pending` with backoff, then `failed` after 6 attempts; the idempotency key is stable per row;
  - an unauthenticated request → 403;
  - the handler never throws back to the caller.
- `npx tsc --noEmit`, `npx vitest run` (no new failures against the known baseline), ESLint, plus `deno check` / `deno test` on the new files.
- **Production (live data, invariant #28):** production self-serve signup is disabled, and creating a test user or agency is a production write. An end-to-end live test therefore needs your separate approval (D5); otherwise I mark it **BLOCKED**, not passed.

### A7. Decisions for Chris (recommendation first)

- **D1 Architecture:** **Option A, DB enqueue + Edge worker** (recommended), or Option B, inline in `create-user`.
- **D2 Meaning of "registered":** **the account is created (profile row exists), and the email shows whether the address is confirmed yet** (recommended), or only after email confirmation (this needs an `auth.users` UPDATE trigger and adds complexity).
- **D3 Recipient:** **hardcoded server constant** (recommended), or an Edge secret so it can change without a deploy.
- **D4 Secret provisioning:** **you set the two matching secrets yourself in the dashboard** (Edge secret + Vault, ≥ 32 random chars, value never in git or chat; recommended), or you approve me to generate and set them through MCP. The value would then appear in this session's tool calls.
- **D5 Live test:** you approve one real invite signup to an address you control (it creates one real user in an org you choose), or live verification is recorded as BLOCKED.
- **D6 Drift:** **record the live `create-user` v56 self-serve disable in WORK_LOG/AGENT_RULES only, and sync the repo file in a separate small PR** (recommended), or sync it inside this PR.

### A8. Risks and rollback

- **Risk: a bug in the trigger on the signup path.** Mitigation: exception-swallowing, no network, and tested failure injection. Rollback: run the rollback migration (drop the triggers); signup behaviour is then byte-identical to today.
- **Risk: duplicate or missing email.** Mitigated by the five layers above. A stuck row is visible in the outbox with `last_error`.
- **Risk: cron cost.** One HTTP call per minute, which returns immediately when the queue is empty, the same cost as the two existing per-minute workers. Option: a 2-minute schedule.
- **Observation (out of scope, not changed):** `create-organization` is publicly callable without authentication, and `accept-invite` still creates users. Once this feature ships, any use of either produces an admin email, which is useful detection. Their hardening remains the deferred item.

### A10. Release preparation review (2026-10-10) — APPROVED by Chris (code, docs, local tests only); implemented in §A11

**Read-only preflight (production `jncvvsvckxhqgqvkppmj`):** all checks PASS.
- The newest recorded migration is `20261010043517`, and the notification migration is not recorded.
- `platform-admin-notify` is not deployed.
- None of the feature's objects exist: no queue, cron job, triggers, functions or Vault secret `platform_admin_notify_token`.
- `create-user` is **v56**, `verify_jwt=true`, ezbr `2dc286da…`, and still returns 403 for self-service signup. This matches the documented production behaviour, so there is no stop condition.
- `pg_cron` 1.6.4, `pg_net` 0.19.5 and `supabase_vault` 0.3.1 are present.
- Existing `profiles` / `organizations` triggers and the 11 cron jobs do not collide with the new names.
- Resend is evidenced as live: `a2p_email_outbox` shows 5/5 sent with no error, and the last welcome email went out 2026-10-01.
- Branch `f549bd4` equals the pushed head, `main` is unchanged at `e21728e`, and all six artifact sha256 values match `deployment.md`.

**Security advisor baseline (read-only, 2026-10-10):** 223 findings in 7 lints:
- `authenticated_security_definer_function_executable` 113;
- `anon_security_definer_function_executable` 58;
- `rls_enabled_no_policy` 24;
- `function_search_path_mutable` 22;
- `extension_in_public` 3;
- `rls_disabled_in_public` 2;
- `auth_leaked_password_protection` 1.

The expected post-release delta is exactly **+1 `rls_enabled_no_policy` (INFO)** on `platform_admin_notifications`. It is intentional: the queue is server-only, the same pattern as `a2p_email_outbox`. The trigger functions are not client-executable, and the RPCs are SECURITY INVOKER and service_role-only, so any other new finding stops the release.

**Required adjustment: the recipient must fail closed.**
- Today `resolvePlatformAdminRecipient` (`_shared/platformAdminNotifications.ts:35-45`) **silently falls back** to `chris@fflagent.com` when `PLATFORM_ADMIN_NOTIFY_RECIPIENT` is set but malformed, and also treats a set-but-blank value as unset.
- Proposed:
  1. **Unset** (`Deno.env.get` returns `undefined`) → default `chris@fflagent.com`.
  2. **Set** to any value, including blank or whitespace-only → it must be exactly one valid address (the existing pattern, ≤ 254 chars). Otherwise the resolver returns a configuration error. The address is never echoed: the log says only `PLATFORM_ADMIN_NOTIFY_RECIPIENT is set but invalid` and the value's length.
  3. The handler checks the recipient **before claiming**, next to the existing `RESEND_API_KEY` gate: `console.error` with the sanitized message, then `503 {"error":"Recipient configuration invalid"}`. No row is claimed, no attempt is spent, and nothing is sent to any address.

**Related fix needed for "preserve queued notifications for retry after the configuration is corrected".**
- Today the 23-hour stop is measured from `created_at`. A misconfiguration (bad recipient, missing Resend key) lasting more than 23 hours would close never-attempted rows as `failed`, and they would be lost.
- The 23 h limit exists only because Resend's idempotency key lasts 24 h, a risk that starts at the **first send attempt**.
- Proposed migration change (the migration is unapplied in production, so editing it is allowed):
  - add a nullable column `first_attempted_at`, set once by the claim with `coalesce(first_attempted_at, now())`;
  - the 23 h checks in `claim_platform_admin_notifications` and `complete_platform_admin_notification` use `first_attempted_at` instead of `created_at`.
- Never-attempted rows then wait safely until delivery is possible. The email already shows the original registration/creation time.

**Files to modify (surgical):**
1. `supabase/functions/_shared/platformAdminNotifications.ts`: the resolver returns `{ ok, recipient } | { ok: false, error }`.
2. `supabase/functions/platform-admin-notify/index.ts`: the recipient gate before claiming.
3. `supabase/functions/_shared/platformAdminNotifications.test.ts` and `supabase/functions/platform-admin-notify/index.test.ts`: tests for unset → default, set-valid → used, set-malformed or set-blank → fail closed with no claim, no echo of the value, and a 503.
4. `supabase/migrations/20261010200000_platform_admin_registration_notifications.sql`: `first_attempted_at`, plus the two 23 h predicates.
5. `supabase/tests/platform_admin_notifications.sql`: T12 rewritten (an old **never-attempted** row is still claimable; an attempted row whose `first_attempted_at` is older than 23 h fails), plus an assertion that the claim stamps `first_attempted_at` once.
6. The rollback is unaffected: it drops the table.
7. `docs/plans/2026-10-10-super-admin-registration-emails/deployment.md`: refreshed hashes; WORK_LOG; AGENT_RULES #21 wording (fail-closed recipient, the window starts at the first attempt); this plan.

**Verification after editing:**
- the local PG16 runner (suite, negative control, concurrency, rollback);
- Deno check/test over `_shared/` + `platform-admin-notify/`;
- `npx tsc --noEmit`;
- vitest compared against `main`;
- ESLint on the changed files.

**Other review findings (no change proposed):**
- Duplicate prevention, worker auth, server-only queue, non-blocking triggers, delivery logging, tenant isolation, rendering and rollback all hold as built.
- A trigger function in `private` runs for a direct `service_role` insert without schema USAGE. This was proven locally, and production already has 10 `public` tables with `private` trigger functions.
- *Optional least-privilege nit:* `service_role` holds DELETE on the queue, which the worker never uses. It can stay for operator cleanup or be dropped; the default is to leave it.

### A11. §A10 corrections as built (2026-10-10) — NOT merged, NOT deployed

**Pre-edit checks:** the branch was clean at `49371bb0` (equal to the pushed head), `main` was unchanged at `e21728e`, and no PR had been updated since the preflight, so there was no conflict.

**Correction 1, fail-closed recipient:**
- `resolvePlatformAdminRecipient(configured)` now takes the raw env value explicitly and returns `{ok:true, recipient, source}` or `{ok:false, error}`:
  - unset → `chris@fflagent.com`;
  - set to one valid address (trimmed, ≤ 254 chars, no whitespace / `,` / `;` / `<>` / quotes / parentheses) → that address;
  - set to anything else, including blank or whitespace-only → an error. The error carries only the value's **length**; no address fragment, no `@`, and never the default.
- `platform-admin-notify` checks it after auth and after the `RESEND_API_KEY` gate, **before creating a client or claiming**: `console.error("…set but invalid (length N)…; queue left untouched")` → `503 {"error":"Recipient configuration invalid"}`.
- Rows keep `attempts = 0` and their eligibility.

**Correction 2, delivery window (migration edited; it is unapplied in production):**
- New nullable `first_attempted_at`, set only by the claim, as `coalesce(first_attempted_at, now())`, so it is never overwritten.
- New `CHECK ((attempts = 0) = (first_attempted_at IS NULL))`.
- The claim sweep and `complete_platform_admin_notification(retry)` measure 23 h from `first_attempted_at` instead of `created_at`. A never-attempted row (NULL) therefore never matches and never expires.
- Unchanged: retry/backoff (1/2/5/15/30 min), the 6-attempt cap, lease reclaim, the per-row Resend idempotency key, and the terminal `failed` outcome for non-retryable provider errors.

**Files modified (this pass):**
- `supabase/functions/_shared/platformAdminNotifications.ts`
- `supabase/functions/platform-admin-notify/index.ts`
- `supabase/functions/_shared/platformAdminNotifications.test.ts`
- `supabase/functions/platform-admin-notify/index.test.ts`
- `supabase/migrations/20261010200000_platform_admin_registration_notifications.sql`
- `supabase/tests/platform_admin_notifications.sql`
- `scripts/run_platform_admin_notification_tests.sh` (a second negative control)
- `docs/plans/2026-10-10-super-admin-registration-emails/deployment.md` (hashes, recipient note, column read-back)
- `AGENT_RULES.md` (#21 wording), `WORK_LOG.md`, this plan

**Unchanged:** the rollback file (it drops the table, so it covers the new column), templates, renderer, triggers, grants/RLS, `create-user` and all signup code.

**Verification:**
- **Local PG16:** 20 behaviour tests PASS. New:
  - T12: a row queued 48 h but never attempted is still claimed, stamped, and retries normally.
  - T12a: `first_attempted_at` is immutable across claims.
  - T12d: an attempted row whose first attempt is more than 23 h old fails, both via retry and via the claim sweep.
  - T12e: the CHECK.
- Replay guard, two-session SKIP LOCKED (3 + 3, overlap 0), the original negative control (T1), **new negative control 2** (the migration rebuilt with the old `created_at` window makes T12 fail), and the rollback proof all PASS.
- **Deno:** 161 passed / 0 failed. The recipient tests cover unset, valid, and 11 invalid shapes with no echo. The handler tests prove 503 before any claim, one sanitized log line, and that an unset recipient passes the gate.
- **`npx tsc --noEmit`:** exit 0. **ESLint:** changed files clean. **Vitest:** see WORK_LOG.

### A9. As built (2026-10-10) — NOT merged, NOT deployed

**Pre-edit checks:**
- Re-read AGENT_RULES/VISION and the WORK_LOG head. `main` had moved to `e21728e`, adding Reports release docs only, and the branch was rebased onto it.
- The 8 open PRs (#429, #425, #398, #383, #382, #381, #378, #294) touch no auth, email, organization or `_shared/systemEmail*` file, so there is no conflict.

**Files (exact):**
- **New:**
  - `supabase/migrations/20261010200000_platform_admin_registration_notifications.sql`
  - `supabase/migrations/rollback/20261010200000_platform_admin_registration_notifications.rollback.sql`
  - `supabase/functions/platform-admin-notify/index.ts` + `index.test.ts`
  - `supabase/functions/_shared/platformAdminNotifications.ts` + `.test.ts`
  - `supabase/tests/platform_admin_notifications_harness.sql`, `supabase/tests/platform_admin_notifications.sql`
  - `scripts/run_platform_admin_notification_tests.sh`
  - `docs/plans/2026-10-10-super-admin-registration-emails/deployment.md`
- **Edited:**
  - `supabase/functions/_shared/systemEmail.ts`: additive `detailTable()`, `noticeBox()`, `DetailTone`, `DetailRow`; the existing renderer is unchanged.
  - `supabase/functions/_shared/systemEmailTemplates.ts`: the two admin templates + `deriveAgencyStatus`; the existing templates are unchanged.
  - `supabase/functions/_shared/systemEmail.test.ts`: 2 tests.
  - `supabase/config.toml`: `[functions.platform-admin-notify] verify_jwt = false`.
  - `AGENT_RULES.md` (#20 drift + tracked items, #21 notification rules), `WORK_LOG.md`, this plan.
- **Not touched:** `create-user`, `create-organization`, `accept-invite`, `invite-user`, every `send-*` function, Gmail/`email-*`, `workflow-executor`, Auth templates, the frontend, existing RLS policies, applied migrations.

**Deviations from §A3, each tightening the design:**
1. `complete_platform_admin_notification` gained a terminal `failed` outcome. A Resend `409 invalid_idempotent_request` cannot succeed on retry, and a previous attempt may already have been delivered, so the row closes for review instead of burning six attempts.
2. The cron command also requires that a due row exists, so the function is not invoked at all while the queue is idle.
3. A missing `RESEND_API_KEY` returns 503 **before** claiming, so a misconfiguration spends no attempts.
4. The agency lifecycle (D-additional) is `deriveAgencyStatus`:
   - `suspended` → Suspended, `archived` → Archived;
   - `active` (or NULL = column default) with `twilio_subaccount_status='active'` → Active;
   - otherwise Pending, with the reason ("Phone system provisioning is pending", and so on).

   The user email shows the same lifecycle for the user's agency.
5. Invited-by is resolved from an Accepted invitation by exact normalized email equality in code (never `ilike`). Invitation tokens are never selected.

**Verification:** see the WORK_LOG entry for exact counts. In short:
- local PG16 SQL suite: 17 behaviour tests (T0–T15 + T12b) + replay guard + two-session SKIP LOCKED proof + negative control + rollback proof, all PASS;
- Deno: 159 passed / 0 failed across `_shared/` + `platform-admin-notify/`;
- `npx tsc --noEmit` clean;
- vitest: no new failures against `main`.

---

## 2026-10-09 — RELEASED (PR #433, merge `d88982d`): Campaigns page table redesign, Phase 1

**Current status:** Released 2026-10-09. PR #433 was squash-merged as `d88982d`, whose tree is identical to the verified head `67d638a`, and Vercel deployed it to production on both projects. Authenticated hosted checks remain NOT VERIFIED; see §15 Release. §14 records what was built; the text below §14's heading is the approved plan, kept as written.

**Status when submitted for approval:** Phase 0 is complete. No application file has been edited, no backend command has been run, and nothing has been pushed. The only repository change is this section of `implementation_plan.md`.

**Base and branch:** base is `main` at `8d53531`. The proposed branch is `feature/campaigns-table-phase1-20261009`. Push, PR, merge and deploy each need separate approval.

**Revision history:**
- Rev 1 was drafted after the review.
- Rev 2 addresses an independent three-reviewer pass (requirements, safety/invariants, feasibility). That pass found no blockers. Its corrections are folded in below; the main ones are D1, the result caps, the harness widths, compare-and-set detection, placeholder states, sticky-column mechanics and query options.
- A separate verifier then re-checked rev 2 against the installed packages and the repository. It confirmed the new mechanisms and found five minor corrections, all applied here:
  - the unreachable View All case was removed from D1;
  - Open Pool assignee ids are now collected;
  - `role_permissions` was added to the harness stubs;
  - a desktop test pass was added;
  - the expanded row is now sized with container query units.

### 1. What was reviewed

**Documents.** I read `AGENT_RULES.md` (all 620 lines) and `VISION.md`, and all 13,017 lines of `WORK_LOG.md` in eight chunks reviewed in parallel.

**Code.**
- `Campaigns.tsx`, `CampaignDetail.tsx`, `CreateCampaignModal.tsx`, `CampaignHeatmap.tsx`
- `campaign-card-stats.ts`, `campaign-assignee-scope.ts`, `campaign-settings-permissions.ts`
- The Dialer `CampaignSelection*` table family
- `usePermissions`, `PermissionGate`, `PageGuard`, `useOrganization`, `AuthContext`, View As surfaces
- Every `user_preferences` writer, plus `report_layouts`
- The shadcn primitives
- The test and visual-harness infrastructure

**SQL**, read from the repository migrations only (no database was queried):
- `get_campaign_card_stats`, `get_queue_metrics`, `get_campaign_last_dialed`, `get_dialer_campaign_presence`
- `campaigns` and its RLS policies
- `user_preferences` and its policies and trigger

**Open PRs checked for overlap:** #429, #425, #398, #383, #382, #381, #378, #294. None touches campaign files, `src/components/ui/*`, permissions or `user_preferences`. #378 touches `src/App.tsx`, which this plan does not edit.

**Baselines on `8d53531`.**
- `npx tsc --noEmit` exits 0 but checks zero files.
- `npx tsc -p tsconfig.app.json --noEmit` reports **85 errors**, none of them in campaign files.
- Installed versions: `@tanstack/react-query` 5.83.0, `supabase-js`/`postgrest-js` 2.98.0, Playwright 1.56.1 (global, under `/opt/node22/lib/node_modules`), Chromium at `/opt/pw-browsers`.

### 2. Current page defects (confirmed in code)

1. **Fabricated zeros.**
   - While stats load, after a stats error, or when the RPC omits a campaign, Contacted and Converted show 0 (`Campaigns.tsx:347`).
   - `getCampaignCardStats` swallows errors and returns `{}`.
   - On the same fallback path, Total and Called come from `campaigns.total_leads`/`leads_called`. Those columns are trigger-maintained and **accurate** (invariant #17), so those two values are true today.
2. **The RPC and the list disagree on visibility.**
   - `get_campaign_card_stats` returns Personal campaigns to their owner only. Its `view_all` (JWT Admin, Team Leader or Team Lead, or `is_super_admin()`) widens Team only (baseline `:2211-2236`).
   - The list shows agents' Personal campaigns to Admins and Super Admins, so the RPC omits exactly those rows.
   - No other row is omitted. `campaigns_select` RLS uses the same JWT role list as the RPC's `view_all` (baseline `:11687`). A non-leadership role granted View All Campaigns therefore never receives unassigned Team rows in the first place.
3. **A failed list load looks empty.** It renders "No campaigns yet" with a Create button. There is no error state at all.
4. **No request safety.** There is no abort and no stale-response guard. Every refetch flashes the skeleton.
5. **Hidden row cap.** The list uses `select("*")` with no paging, so PostgREST `max_rows` (default 1000) would silently truncate it.
6. **Incomplete agency lock.** The suspended/archived lock covers only the header Create button. The empty-state Create button and Duplicate bypass it. It fails open if the status read errors; that part is left as is.
7. **Duplicate is not a real dialog.** It is a custom overlay with no focus trap, no Escape handling and no dialog role.
8. **Rule violations.** The page is 435 lines and uses inline `style` widths, against the 200-line and Tailwind-only rules.

### 3. Scope

**This build is frontend only.**
- No migration, RLS, RPC or Edge change.
- No edit to `TwilioContext`, Voice.js, queue RPCs, call telemetry, dispositions, `DialerPage` or any Dialer component.
- No change to `CampaignDetail.tsx`, `CreateCampaignModal.tsx`, `campaign-assignee-scope.ts` or `App.tsx`.
- I run no production reads or writes. Live checks happen only on a preview, after approval, and Chris performs them.

**Runtime reads and writes the shipped page will make.** Each one goes through the signed-in user's RLS.

| Kind | What |
|---|---|
| Read | `campaigns` (org rows) |
| Read | `get_campaign_card_stats` |
| Read | `get_campaign_last_dialed`, only if D3 is approved |
| Read | `profiles` (leadership assignee identities; the Create-modal agent list, as today) |
| Read | `organizations.status`, as today |
| Read | `user_preferences` (own row) |
| Write | `user_preferences`, own row only, on an explicit Save or Reset |
| Write | `campaigns` insert from Duplicate (unchanged payload) and from the existing Create modal |

**Visibility is unchanged.** The page reads org-scoped rows (RLS still applies) and then runs the existing `filterCampaignsForManagement(rows, user.id, { isAdmin, isSuperAdmin, viewAll })` with today's inputs. Management access never grants Dialer access, and no dialing action is added.

### 4. UX design

**Visual direction.** The target is AgentFlow's dark command-center look, built only from theme tokens so the light theme is correct as well. The app defaults to light; dark is the `.dark` class. Approval screenshots lead with dark and include light. **No mockup of the approved direction exists in the repository. Chris, please share the reference if there is one** (question Q1).

**Header**
- Title "Campaigns" with a muted count.
- **New Campaign** primary button:
  - gated by `PermissionGate "Create Campaigns"`, as today;
  - disabled while the agency is locked, with the existing toast;
  - opens the existing `CreateCampaignModal`, unchanged.
- No subtitle or descriptive copy.

**Toolbar** (one row on desktop, wrapping on narrow screens)
- Name search.
- **Type** select: All / Personal / Team / Open Pool. Legacy `OPEN` counts as Open Pool.
- **Status** select: All / Draft / Active / Paused / Completed / Archived.
- **Sort** select. Sortable header buttons drive the same sort state, and sorted headers carry `aria-sort`.
- **Reset**, shown only when something differs from the defaults.
- **Columns** popover, on the desktop table only.
- Radix/shadcn primitives throughout.

**Desktop table** (`xl` and up: a viewport of at least 1280px gives about 990px of content next to the 240px sidebar)
- Shell: `rounded-xl border border-border/60 bg-card`.
- The header band and rows use **opaque** layering, so the sticky column stays clean. Each cell sits on `bg-card`, with the muted tint and hover drawn as an overlay (`group` / `group-hover:`).
- Rows are about 48px tall, with thin dividers drawn on the cells (`border-separate border-spacing-0`).
- Numbers are right-aligned and use `tabular-nums`.
- The table uses `min-w-max`/explicit column minimums, so it scrolls inside its wrapper instead of squeezing columns.
- The Actions column is `sticky right-0 z-10 bg-card` with a left divider shadow.
- Expanded-row content is `sticky left-0`, sized to the visible width without measuring or inline styles. The table sits in a wrapper with `[container-type:inline-size]`, and the content uses `w-[100cqw]` (Tailwind 3.4.17 arbitrary values).

| Column | Default | Rule | Content |
|---|---|---|---|
| Expand chevron | yes | fixed first | A `<button>` with `aria-expanded`/`aria-controls`. It expands inline and never navigates. |
| Campaign | yes | locked | The name links to `/campaigns/:id`, with a compact Personal / Team / Open Pool badge (existing `campaignTypeBadgeClass`). |
| Status | yes | | Restrained pill with a dot: Active → success, Paused → warning, Draft → muted, Completed → primary, Archived → faded muted. |
| Lead progress | yes | | `called / total` plus a 4px bar (the existing shadcn `Progress` with `h-1`; its internal transform is the accepted primitive exception, so there is no page inline style). The tooltip says "Called at least once". The words "Untouched" and "Completed" are never used. |
| Agents | yes | | Personal → owner. Team → avatar stack with `+N`. Open Pool → "Open to agency" (D9). Identities follow D5. |
| Converted | yes | | Distinct converted campaign leads (RPC `converted_leads`). Never policies sold. |
| Actions | yes | locked, last, sticky | **Open** plus an overflow menu. |
| Contacted | optional | | RPC `contacted_leads`. |
| Created | optional | | Branding `formatDate(created_at)`. |
| Tags | optional | | Up to two chips, then `+N`. |
| Last dialed | optional (D3) | | Relative time, with a tooltip and `sr-only` exact time. |

There is **no Ready Now column** (D2).

**Metric states.** These apply to the RPC values Total, Called, Contacted and Converted. Each state renders differently and has a test.

| State | Rendering |
|---|---|
| Loading, including a placeholder map that lacks this id | Skeleton |
| Request failed, with no usable data | "—", plus one compact "Metrics unavailable · Retry" notice |
| Settled response from the current key with no row for this campaign | Depends on D1 |
| Loaded | The value. A genuine 0 renders as 0. |

**Last dialed states** (if D3 is approved): loading shows a skeleton; an error shows "—" with Retry; a loaded response with no row shows **"Never"**. The RPC is organization-wide, so a missing row means never dialed.

**Expanded row** (desktop and mobile)
- One row open at a time, matching the Dialer table's single-open accordion.
- A compact definition grid:
  - Total, Called, Contacted, Converted, using the states above;
  - Created;
  - Retry interval, Max attempts, Calling window and Ring timeout, from the existing `campaignSelectionModel.ts` helpers;
  - Last dialed (D3);
  - Owner or assigned agents (D5/D9).
- Description and tags appear only when they have a value.
- No charts, nested cards, presence or activity feed. There is no reliable feed source; Last dialed is the only candidate (D3).

**Actions**
- **Open** navigates to the existing detail route.
- The overflow menu holds **Duplicate**. Its eligibility is copied unchanged from today's role logic:
  - Agent: no item.
  - `role` "Admin" (case-insensitive): allowed.
  - Team Leader: allowed only if they created the campaign or are assigned to it.
  - Any other role string: disabled, with "Only the campaign owner can duplicate".
- With D4, Duplicate is also disabled while the agency is locked.
- When a viewer has no items, the overflow trigger is not rendered at all.
- The menu uses `DropdownMenu modal={false}`. The dialog state lives at page level and opens from `onSelect`.

**Duplicate dialog**
- Built on Radix `AlertDialog`. Confirm is a plain `Button` and the dialog closes only on success. Escape and outside-close are blocked while saving.
- The payload is validated with Zod.
- It inserts **exactly today's payload**: `"<name> (Copy)"`, the type, description, `assigned_agent_ids` and tags, status Draft, zeroed counters, `created_by`, `organization_id`.
- It never copies leads.
- The toast and activity-log entry are the same as today. Afterwards the list refreshes in the background.

**Below `xl`: stacked rows** (tablet and mobile)
- One bordered list, one row per campaign:
  - line 1: name and type badge, with the status pill on the right;
  - line 2: lead progress bar and `x / y called`;
  - line 3: **Open**, the overflow menu and the chevron, each a touch target of at least 40px.
- Expanding shows the same detail grid, which covers every optional column.
- No horizontal scrolling is needed for any essential action.
- Desktop and stacked are chosen by a `useMinWidth(1280)` hook based on `matchMedia`/`useSyncExternalStore`. Only one tree is mounted, so ids are not duplicated and the DOM is not doubled. Column preferences apply to the desktop table only.

**Page states**
- Skeleton table while loading.
- A **load-error panel** with Retry, shown only when there is an error and no data. A failed background refresh keeps the rows and shows "Couldn't refresh · Retry".
- "No campaigns yet" plus New Campaign (gated and lock-aware).
- "No campaigns match" plus Reset filters.

**Scale.** Filters and sorting always run on the full authorized set. Rows render 100 at a time, with a visible "Showing N of M · Show more". This is not a hidden cap, because the total is always shown.

### 5. Data layer

TanStack Query, with stable identity-scoped keys and explicit per-query options.

**Shared options** (`CAMPAIGNS_TABLE_QUERY_OPTIONS`, pinned by a source-contract test; `App.tsx` stays untouched):
- `staleTime: 30_000`
- `refetchOnWindowFocus: false`
- `retry`: at most once, and never for the list-too-large error

| Key | Query |
|---|---|
| `["campaignsTable","list",orgId,userId]` | **Raw org rows**. The management filter runs at render in a `useMemo` with the current role inputs, so a role change can never paint a wider cached set. Columns are explicit, not `*`: id, name, type, status, description, assigned_agent_ids, tags, user_id, created_by, created_at, organization_id, retry_interval_minutes, retry_interval_hours, max_attempts, calling_hours_start, calling_hours_end, ring_timeout_seconds, plus total_leads and leads_called only if D1-B is chosen. `.eq("organization_id")`, ordered `created_at desc nullsFirst:false` then `id`. **Paging:** the first page requests `count: "exact"`; later pages use the raw rows received as the offset; rows are deduplicated by id; paging stops at the count or on an empty page; filtering happens after paging. This avoids the 1000-row cap and does not depend on `max_rows`. Above 10,000 rows it raises a visible error. `leads_contacted`/`leads_converted` are never read. |
| `["campaignsTable","stats",orgId,userId,idsHash]` | `get_campaign_card_stats` on the **post-filter** visible ids, sent in chunks of 200 and merged. Any failed chunk fails the whole query, so partial maps are never shown. `campaign-card-stats.ts` will throw a typed error and accept a signal. `idsHash` is the length plus a fast hash of the sorted ids, so the key stays small; the full ids are passed to the function through a closure. The placeholder map is reused only if the previous key has the same org and user. While `isPlaceholderData` is true, a missing id renders as Loading. |
| `["campaignsTable","lastDialed",orgId,userId]` | D3 only. `get_campaign_last_dialed()` paged with `.order("campaign_id").range()` and a count, then filtered to visible ids on the client. |
| `["campaignsTable","assignees",orgId,userId,idsHash]` | Leadership viewers only (D5). The ids come from a new leadership-only collector in `model.ts`: Personal owners, Team participants and, for D9, Open Pool `assigned_agent_ids`. The existing `collectAssigneeIds` skips Open Pool, so it is not reused here. `profiles id, first_name, last_name, avatar_url`, explicit `.eq("organization_id")`, `.in("id", ≤100-id chunks)`, with a signal. Rendering is also gated on the **current** viewer being leadership, so cached names are never shown to an Agent after an identity switch. Loading shows avatar skeletons; an error shows count-only. |
| `["campaignsTable","createAgents",orgId,userId]` | Fetched only when the viewer has Create Campaigns. Today's Active-profiles list for the unchanged modal, with an explicit `organization_id` filter and a signal. |
| `["campaignsTable","orgStatus",orgId]` | `organizations.status` via `.abortSignal(signal).maybeSingle()`. It fails open to active, as today. |
| `["campaignsTable","prefs",orgId,userId]` | See §6. |

**Rules for every query:**
- each passes `signal` through `.abortSignal()`, placed before `.maybeSingle()`;
- none runs before organization, user and permissions are known (PageGuard already enforces this; the check is kept as defense in depth);
- after a create or duplicate, rows stay on screen while the background refetch runs.

`Campaigns.tsx` is an identity shell that renders `<CampaignsPageContent key={`${userId}:${orgId}`}>`. Filters, the expanded row, the column draft and pending saves therefore reset during render when the identity changes. There is no realtime subscription, the same as today.

**Sorting and filtering** apply to the full loaded set.
- Sorts:
  - Newest (default, today's order)
  - Oldest
  - Name A–Z / Z–A
  - Status
  - Type
  - Lead progress (percent called)
  - Total leads
  - Converted
  - Contacted
  - Last dialed (D3)
- Unknown values sort last in either direction.
- Ties fall back to `created_at desc`, then `id`.
- While stats are loading, metric sorts keep that fallback order.
- Search and both filters combine.
- **Reset** restores the defaults.

### 6. Column preferences

There is no schema change.

**Storage**
- Path: `user_preferences.settings.campaigns_table = { v: 1, orgs: { [orgId]: { order: string[], hidden: string[] } } }`.
- `user_preferences` holds one row per user (`UNIQUE(user_id)`, RLS `auth.uid() = user_id`) and has no organization column. The organization namespace is therefore enforced by the app inside the JSON.
- RLS makes it impossible to write another user's row.

**Owner and View As**
- The owner is the real `user.id` plus the current `organizationId`.
- Under View As nothing is read or written; the route does not mount under View As anyway.
- Every async completion re-checks the owner/epoch, and an impersonation ref, before it commits.

**Parsing.** A Zod schema parses `campaigns_table`. A pure normalizer then:
- drops unknown and duplicate ids;
- appends newly added columns at their default positions;
- pins locked columns.

**Load**
- Read `settings, updated_at` with `.maybeSingle()`.
- **Never write on load.**
- The Columns editor and Save stay disabled until the read has settled successfully for the current owner.
- If the read fails, the table uses the defaults and the editor shows "Couldn't load saved columns · Retry".

**Editing.** The Columns popover edits a draft that previews live:
- checkboxes show or hide optional columns;
- up/down buttons reorder the reorderable columns;
- Campaign, Actions and the chevron cannot be hidden.

**Save**
1. Re-read the row with `.maybeSingle()`. Abort if the read fails.
2. Merge only `campaigns_table.orgs[orgId]` into the freshly read settings.
3. Run `update({ settings }).eq("user_id", uid)` with `.eq("updated_at", observedString)`, or `.is("updated_at", null)` when it was null, followed by `.select("updated_at")`. The observed timestamp string is passed back exactly as read, never through `Date`.
4. **An empty result means a conflict.** Re-read, re-merge and try once more.
5. If no row exists, `insert`. On a 23505 error, re-read and take the same merge plus compare-and-set path. Never write a merge built on an empty base over an existing row.
6. Check the Supabase error. Close the popover only after success. On failure, keep the draft and show a concise error.

**Reset** removes only this organization's entry, using the same path. **Cancel** discards the draft.

**Limitation (documented, not fixed).** Compare-and-set protects only this page's own saves. Five existing writers do unguarded read-merge-write on the same blob: Contacts, `useContactScope`, ContactManagement, and CalendarSettings (×2). Contacts also writes automatically about 2 seconds after loading a saved sort. If one of their reads fails, or races with another write, the `campaigns_table` key can be erased, and the page falls back to the default columns. Compare-and-set relies on the `set_updated_at` trigger. That trigger is in the baseline, but **live presence is unverified** (preflight R1). Without it the save behaves like the existing writers: still own-row and key-scoped, with no conflict detection. No cross-tab compare-and-set guarantee is claimed.

### 7. Files

**Modified**

| File | Change |
|---|---|
| `src/pages/Campaigns.tsx` | Rewritten as the identity shell, under 200 lines |
| `src/lib/campaign-card-stats.ts` | Throws a typed error, accepts a signal, chunks ids, updated comment. Its only importer is `Campaigns.tsx`. |
| `implementation_plan.md` | This section |
| `WORK_LOG.md` | Completion entry |
| `AGENT_RULES.md` | Invariant #17 only: a one-paragraph amendment on the list's states and D1 rule |

**New components** (`src/components/campaigns/`, each under 200 lines, exporting only components)
- `CampaignsPageContent.tsx`
- `CampaignsHeader.tsx`
- `CampaignsToolbar.tsx`
- `CampaignsTable.tsx`
- `CampaignSortHeader.tsx`
- `CampaignTableRow.tsx`
- `CampaignRowDetails.tsx`
- `CampaignStackedList.tsx`
- `CampaignStackedRow.tsx`
- `CampaignRowActions.tsx`
- `CampaignColumnsMenu.tsx`
- `CampaignBadges.tsx`
- `CampaignLeadProgress.tsx`
- `CampaignMetricValue.tsx`
- `CampaignAgentsCell.tsx`
- `CampaignsListStates.tsx` (skeleton, error, empty, filtered-empty)
- `DuplicateCampaignDialog.tsx`

**New logic.** All non-component exports live in `.ts` files, to satisfy `react-refresh/only-export-components` under `--max-warnings 0`.
- `src/lib/campaigns-table/model.ts`: types, filters, search, sorts, metric-state resolver, duplicate eligibility, leadership predicate.
- `src/lib/campaigns-table/columns.ts`: the column registry.
- `src/lib/campaigns-table/prefs.ts`: Zod schema, normalizer, read/merge/compare-and-set.
- `src/lib/campaigns-table/queries.ts`: paged list, chunked stats wrapper, last dialed, assignee profiles, create-modal agents, org status, query options.
- `src/hooks/useCampaignsTableData.ts`
- `src/hooks/useCampaignsTablePrefs.ts`
- `src/hooks/useCampaignsTableState.ts`
- `src/hooks/useMinWidth.ts`

**New tests.** Radix tests copy the shim block from `notificationsDrawer.test.tsx`.
- `src/lib/__tests__/campaignsTableModel.test.ts`
- `src/lib/__tests__/campaignsTablePrefs.test.ts`
- `src/lib/__tests__/campaignsTableQueries.test.ts`
- `src/lib/__tests__/campaignCardStats.test.ts`
- `src/components/campaigns/__tests__/campaignsTable.test.tsx`
- `src/components/campaigns/__tests__/campaignStackedList.test.tsx`
- `src/components/campaigns/__tests__/campaignColumnsMenu.test.tsx`
- `src/components/campaigns/__tests__/duplicateCampaignDialog.test.tsx`
- `src/pages/__tests__/campaignsPage.test.tsx`, which covers:
  - `renderToString` smoke tests for the seeded, empty and error states, with the QueryClient seeded through `setQueryData`. Server rendering always takes the stacked layout, so a second `renderToString` renders `CampaignsTable` directly with seeded rows.
  - The page-level role, state and identity-switch tests, run twice: once with the default `matchMedia` stub (stacked) and once with `matchMedia` overridden to `matches: true` (desktop table, sort headers and Columns menu).

**Visual harness (D8):** `scripts/tests/campaigns-visual/{README.md,index.html,vite.config.ts,entry.tsx,stubs.ts,verify.mjs}`.
- `stubs.ts` is a recording fake query builder that allows only the tables and RPCs above, plus `role_permissions` (`usePermissions` queries it even for Admin), and serves synthetic fixtures for each persona.
- AuthContext and Branding are stubbed.
- `entry.tsx` wraps the page in QueryClientProvider (retry off) and TooltipProvider, inside a **shell that reproduces the app's 240px sidebar offset and `p-4 lg:p-6` padding**. A collapsed 64px variant is also run.

**Imported unchanged:**
- the helpers in `campaignSelectionModel.ts` (a pure `.ts` module, with no cycle and no react-refresh issue);
- `CampaignAvatarStack`, `filterCampaignsForManagement`, `CreateCampaignModal`, `PermissionGate`;
- the shadcn primitives.

**Not touched:** Dialer, telephony, queue, disposition, RPC, migration, RLS, Edge, `App.tsx`, `Sidebar`, `CampaignDetail`, `CreateCampaignModal`, and `useDialerCampaignPresence` (deliberately not reused).

### 8. Dependencies

- **No new npm packages.**
- The harness uses the environment's global Playwright 1.56.1 via `PLAYWRIGHT_MODULE` and the Chromium already in `/opt/pw-browsers`, following the `reports-visual` pattern. Nothing is downloaded and TLS is never bypassed.
- Tests need dummy `VITE_SUPABASE_*` variables in the shell only, never committed. The timezone is recorded.

### 9. Verification after approval

1. **Type checks.** Run `npx tsc --noEmit` (reported, but it checks nothing) and `npx tsc -p tsconfig.app.json --noEmit`. Compare the second against the 85-error baseline as a line-insensitive multiset. **No new diagnostic is allowed.**
2. **Lint and build.** `npx eslint` on every touched file with `--max-warnings 0`, then `npm run build` and `git diff --check`.
3. **Unit and component tests.**
   - The new suites.
   - The existing suites: `campaignAccessScope`, `campaignSelection*`, `viewAsSurfaces`, `viewAsRouteAllowlist`, `viewAsSidebarNav`, `campaignDetailImportRetry`.
   - Then a full-suite comparison of candidate against base.
4. **Role matrix.**
   - Roles:
     - Agent;
     - Agent with View All Campaigns granted (asserts that visibility matches RLS — assigned Team, Open Pool and own Personal campaigns only — and that the RPC omits no rows);
     - Team Leader with View All on, and with it off;
     - Admin;
     - Super Admin with role "Admin" and `is_super_admin`.
   - For each role, check:
     - visibility;
     - New Campaign gating;
     - Duplicate eligibility (today's rule);
     - lock behavior;
     - the D1 rendering for rows the RPC omits;
     - D5 identity gating, including the switch from a leadership user to an Agent;
     - D9 Open Pool assignees: names for leadership in the expanded row, a count for Agents.
   - The role string "Super Admin" is checked **through PageGuard as the documented pre-existing spinner** (it never mounts today), and its Duplicate eligibility as a pure function only.
5. **States.**
   - Loading shows no zeros.
   - A placeholder map renders new rows as Loading, never as "not available".
   - A stats error shows Retry.
   - A list error never renders as empty; a refetch error keeps the rows.
   - Genuinely empty, and filtered-empty with Reset.
   - Last dialed: Never versus error.
6. **Behavior.**
   - Filters, search and sort combine across the full set, with unknown values last.
   - Incremental rendering shows "Showing N of M".
   - Expansion is one row at a time, has the right ARIA, and never navigates.
   - Open navigates.
   - Create and Duplicate trigger the background refresh; the Duplicate payload is exactly today's.
   - The lock (D4).
7. **Preferences.**
   - No write on load.
   - Editing is disabled until the read settles.
   - Save merges only its key and leaves other keys and other orgs alone.
   - A compare-and-set result of zero rows triggers re-read and retry, and is never treated as success.
   - 23505 goes through re-read, merge and compare-and-set.
   - A failed read blocks the write.
   - Reset and Cancel.
   - Nothing happens under View As.
8. **Identity switches (org and user).** Previous rows, stats, assignees, preferences, drafts and pending saves are never committed or painted. This is asserted by capturing the DOM from a layout effect.
9. **Query safety.**
   - Paging: the count is honored, rows are deduplicated, and the cap error is visible.
   - Stats are chunked and fail as a whole.
   - Profile lookups are chunked.
   - Every query uses the signal.
   - The source-contract test pins the shared query options.
10. **Browser harness**, synthetic data only, no auth bypass, no production.
    - Viewports 1440, 1280, 1024, 768 and 390, inside the real shell offset, with the sidebar expanded and collapsed, in dark and light.
    - Checks: the table container width matches the real content width, no page overflow, the sticky Actions column renders cleanly, no console errors.
    - Screenshots: default table, wide optional columns, expanded row, Columns popover, stacked list, stacked expanded, and the empty, error and loading states. They are sent to Chris.
11. **Scope audit.** The diff touches no telephony, queue, disposition, Dialer, SQL or Edge path, and no new code reads `leads_contacted`/`leads_converted`.
12. **Live authenticated checks** happen on a Vercel preview, after push approval. Chris runs the sign-in smoke test; this environment has no authenticated session.

**R1: read-only backend preflight.** Requested separately; optional but recommended.
- Run `list_migrations`.
- Compare the live definitions of `get_campaign_card_stats` and `get_campaign_last_dialed` with the baseline.
- Confirm the live `user_preferences.set_updated_at` trigger.
- Read the PostgREST `max_rows` setting, if it is exposed.

### 10. Decisions for Chris (recommendation first)

**D1: rows that `get_campaign_card_stats` leaves out**
- Which rows: other agents' Personal campaigns seen by an Admin or Super Admin. This is the only reachable case, because RLS and the RPC read the same JWT role list.
- **The trade-off.** The spec says both "Phase 1 = existing trusted information" and "use the RPC for Total, Called, Contacted, Converted". For these rows, the RPC returns nothing, while the stored `total_leads`/`leads_called` (trigger-maintained and accurate) are what Admins see today.
- **Recommended: D1-B.** For these rows only, once the RPC has settled, Lead progress and Total use the stored `total_leads`/`leads_called`, and Contacted and Converted show "—" ("Not available for this campaign"). This keeps the true numbers Admins have today and never shows invented zeros. It departs from "RPC only" for Total and Called on these rows.
- **Alternative: D1-A.** Show "—" for all four values on these rows. This follows "RPC only" literally, but it is a **regression**: Admins lose accurate Total/Called and Lead progress on every agent-owned Personal campaign.
- Fixing these rows properly needs an approved RPC change in Phase 2.

**D2: Ready Now**
- **Recommended:** defer it to Phase 2, with no column and no placeholder.
- `get_queue_metrics` would need one call per campaign, each O(leads).
- It enforces Dialer scope (`can_dial_campaign`), so it would return 42501 for rows that are visible only through management scope.
- It does not use the Personal-queue definition, and it can overstate (invalid phones).
- A trustworthy column needs a new, approved batched RPC.

**D3: Last dialed**
- **Recommended:** include it as an optional column (off by default) and in the expanded row.
- Source: the existing `get_campaign_last_dialed`, which is already used by the Dialer selection screen. It returns the same org-wide `MAX(calls.created_at)` for every role, and it is labeled "Last dialed", not "activity".
- **Alternative:** omit it.

**D4: agency lock coverage**
- **Recommended:** apply the existing suspended/archived lock to the empty-state New Campaign button and to Duplicate as well. This is frontend-only and only tightens behavior.
- **Alternative:** keep today's header-only coverage.

**D5: Agents identities**
- **Recommended:** follow the Dialer's established ruling.
  - Leadership sees names and initials/avatars. Leadership means role 'Team Leader', 'Admin' or 'Super Admin', or `is_super_admin`; legacy 'Team Lead' is excluded.
  - The Agent role sees an assigned-agent count only.
- The Create modal's Active-profiles list is still fetched, as today, for viewers who have Create Campaigns. That includes an Agent who was granted it.
- **Alternative:** show identities to every role.

**D6: preference storage**
- **Recommended:** the org-namespaced `user_preferences` key with explicit Save (§6). It works across devices; the limitation is documented in §6.
- **Alternative:** localStorage keyed `af:campaigns:table:v1:<org>:<user>`, with try/catch. Nothing can clobber it, but it stays on one device.

**D7: reordering**
- **Recommended:** up/down buttons. This is accessible and matches Reports Phase 2.
- **Alternative:** drag and drop with dnd-kit.

**D8: visual harness**
- **Recommended:** commit `scripts/tests/campaigns-visual/` with no CI workflow.
- **Alternative:** scratchpad only.

**D9: Open Pool assignees**
- Open Pool campaigns store at least one `assigned_agent_ids` at creation, but anyone in the agency can dial them.
- **Recommended:** the Agents cell shows "Open to agency", which matches the Dialer and is accurate about dialing access. For leadership, the expanded row also lists them under "Assigned agents".
- **Alternative:** an avatar stack in the cell as well.

**Q1:** please share the approved visual reference, if there is one.

### 11. Risks and rollback

**Risks**
- With D1-A, Admins lose Total/Called on agents' Personal rows. With D1-B, those rows mix two documented-accurate sources.
- Other writers can erase the saved column key (§6). The page then falls back to the default columns.
- The sticky column and opaque layering need visual checks in both themes. These are covered by the shell-accurate harness.
- Switching the desktop/stacked layout by JavaScript means one tree is mounted. In server rendering and jsdom it falls back to stacked, which the tests account for.

**Rollback**
- Revert the single feature merge commit.
- No schema or data is involved.
- The orphaned `campaigns_table` preference key is ignored by older code.

### 12. Completion deliverables

1. A newest-first `WORK_LOG.md` entry with date and status, changes, the exact files, tests and results, migrations/deploys (none), and blockers.
2. The exact list of files touched, and the verification results, including the multiset type-check comparison.
3. Screenshots sent to Chris for approval.
4. No push, PR, merge or deploy without explicit approval.
5. A closing context snapshot: changes, decisions, migrations/deploys, blockers, next steps.

### 13. Pre-existing findings outside Phase 1 (each needs its own approval)

1. When an Admin duplicates an agent's Personal campaign, the copy is stamped `user_id = Admin` while `assigned_agent_ids` still lists the agent.
2. Duplicate's ownership check uses `created_by` and assignees instead of `user_id`. It excludes the role string "Super Admin" and copies no dialer settings.
3. The detail route has no management check, so a Team Leader can open agents' Personal campaigns by URL. Its status buttons are ungated and can report false success. Delete ignores errors. It reads unmaintained counters.
4. The agency lock has no server enforcement. The detail page, Dialer, inline create and import paths ignore it.
5. `AddToCampaignModal`'s scope filter reads camelCase fields, so its filtering is broken.
6. Profiles whose role string is "Super Admin" never pass `PageGuard` (`DB_ROLE_TO_KEY` has no entry, so permissions never load).
7. `get_campaign_card_stats` and `get_campaign_last_dialed` grant `anon` EXECUTE in the baseline. Hardening was deferred by Chris.
8. The recent-call-guard bullet of `AGENT_RULES` #15 says the queue metrics RPC "has not yet been adjusted", but `20261003043122` now mirrors it.

### 14. As built (2026-10-09)

**Preflight (read-only, production).** The live bodies of `get_campaign_card_stats` and `get_campaign_last_dialed` match the baseline. The `user_preferences` `set_updated_at` trigger exists. `authenticator` preloads `safeupdate`, and every update here filters on `user_id`. No custom `max_rows` is set. Nothing was written.

**Differences from §7, kept lean per approval condition 3:**
- Small single-use components were folded in:
  - `CampaignsHeader` → `CampaignsPageContent`;
  - `CampaignSortHeader` → `CampaignsTable`;
  - `CampaignStackedRow` → `CampaignStackedList`;
  - `CampaignBadges`, `CampaignLeadProgress`, `CampaignMetricValue` and `CampaignAgentsCell` → `CampaignCells.tsx`.
- `useCampaignsTableState` was not needed; filter, sort and expansion state live in `CampaignsPageContent`.
- `CampaignAvatarStack` crushed the initials at this row height, so `CampaignCells` has its own avatar stack.
- `get_campaign_card_stats` is called through the typed client; no `any` cast.
- The harness aliases `usePermissions` instead of stubbing `role_permissions`.
- Added `src/hooks/__tests__/useCampaignsTablePrefs.test.tsx`.

**Fixes from the adversarial review, each covered by a regression test or browser check:**
- Revisits refetch the list (`refetchOnMount: "always"`) and paint the owner's last confirmed column layout from the query cache.
- Last dialed failures show a Retry notice.
- An unsaved Columns draft is discarded below 1280px.
- The Campaign column truncates, so the default columns fit at 1280px without hiding Converted under the sticky Actions column. Optional columns scroll inside the table.
- Stacked progress text wraps instead of running under Open.
- Focus returns after Duplicate, Columns Retry and keyboard reordering.
- The no-org state never sends an unscoped read.

**Visual reference.** The previously approved dark table mockup was not found in the repository, docs or artifacts. The build follows the closest approved precedent, the dark Dialer campaign table. Chris should confirm the result against the mockup he has.

**AGENT_RULES.** Planned as a #17 amendment only. It also gained a short "Campaigns table invariant — October 9, 2026" section, because the `campaigns_table` preference key and its write rules are a new invariant (§9 of AGENT_RULES).

**Verification.** Results are in the newest WORK_LOG entry.

### 15. Branch synchronization with main (2026-10-09)

**Approval.** Chris approved merging the latest `origin/main` into this feature branch, resolving the `WORK_LOG.md` conflict with both branches' entries kept, narrow status and verification updates to this file and `WORK_LOG.md`, local verification, pushing the branch, updating draft PR #433, and the normal non-production Vercel previews and checks. This does not approve merging PR #433 into `main`, promotion, rebasing or force-pushing, application-code changes, or any production, schema, RLS, Edge Function, credential, deployment-setting or workflow change.

**Starting point.**
- Feature head `a593b7dc22673832bb70dd16da000ba29c13e7a2`, as published on PR #433.
- `origin/main` `be2690d8d9621eb047844a4662bb3416427cf4f1`: PR #432 (Google OAuth privacy and terms pages), merged 2026-10-09 20:01 UTC.
- Merge base `8d53531d0edc509cc97fdc49a06c4873438ca67d`.

**Expected manual edits.** Only `WORK_LOG.md`, where both sides prepend entries at the top. `implementation_plan.md` also changed on both sides, but it merges automatically: #432 appends at the end and this branch prepends at the top. No application file changed on both sides. If the merge conflicts anywhere else, stop and report before resolving it.

**Resolution rule.** Use a normal merge commit with no rebase or force-push. Keep every entry from both sides, newest first by the commit time of each entry:
1. Google, publication approved (20:00 UTC).
2. Google, preview checks completed (19:56 UTC).
3. Campaigns, published as draft PR #433 (19:53 UTC).
4. Google, verification website preparation (19:44, extended 19:46 UTC).
5. Campaigns, built and verified locally (16:15 UTC).

Remove only conflict markers and accidental duplicates. Leave entry text untouched, and take every non-conflicting change from `main` exactly as it is, including the Google OAuth implementation.

**Verification on the merged tree.** Updated `main` `be2690d` is the baseline, with identical dependencies, environment and timezone on both sides. Diagnostics and failures are compared by identity, not count. The checks are:
- Root and app TypeScript.
- The ten Campaigns suites.
- The full suite on base and branch under the same placeholder environment and timezone.
- The Reports frontend CI comparison run locally against a `be2690d` worktree.
- ESLint on the changed TS/TSX files.
- `npm run build`.
- `git diff --check`.
- The Campaigns visual verifier.

The diff against updated `main` must still contain only the approved Campaigns redesign. Any new regression blocks publication and goes to Chris before any application-code fix.

**Publication.**
- Push without force and keep PR #433 a draft.
- Report CI only for the exact published head. If workflows don't trigger, report the run evidence; use a permitted dispatch only when it tests that head, otherwise mark exact-head CI BLOCKED.
- For the previews, check READY, preview target and no production domain.
- Treat previews as production-connected until isolation is proven; no authenticated or write checks without a safe, authorized scope.

**Separate.** The `WORKFLOW_INTERNAL_SECRET` exposure in `WORK_LOG.md` history gets read-only triage and its own remediation plan for separate approval. It is not part of this branch.

**Result (2026-10-09).** Merge commit `7fae879` (parents `d76b6ed`, `be2690d`).
- **Conflict:** only `WORK_LOG.md` conflicted, and it was resolved exactly as described above. Removing the Campaigns entries reproduces `main`'s file byte for byte; removing the Google entries reproduces the branch's file.
- **Google OAuth files:** all 12 are identical to `main`. The branch's diff against `be2690d` is the same 39 files and patches as before.
- **Verification on `7fae879`:** every check above passed against a `be2690d` worktree. The 85 app diagnostics and the single failing test (`recordingRetentionVoicemail` v29) are identical by identity on both sides. Details are in the newest WORK_LOG entry; CI and preview evidence for the published head is on PR #433.

**Release (2026-10-09).**
- **CI on head `67d638a`:**
  - Reports frontend verification passed.
  - Dialer DNC integrity passed on attempt 4: PostgreSQL suites, plus 39 files / 498 tests. Attempts 1–3 never ran their tests because the database image couldn't be downloaded from Docker Hub.
  - Reporting integrity passed on attempt 3, run on GitHub's PR merge ref, whose tree is identical to `67d638a`.
  - Vercel passed; Supabase Preview was skipped (no `supabase/` changes).
- **Merge:** PR #433 was squash-merged as `d88982d` on top of `be2690d`. Its tree equals `67d638a`.
- **Production:**
  - `agentflow` `dpl_CqwX4UyW9q7NesqYu2bua3i9EWN1` is READY, aliased to `www.fflagent.com`, `fflagent.com` and `agentflow-eta.vercel.app`.
  - `agentflow-life-insure` `dpl_FqK77YQTfLbGXrqYASaREnLeFXfy` is READY, aliased to `agentflow-life-insure.vercel.app`.
  - Neither has an alias error.
- **No** migrations, data, Edge, permission, telephony or credential changes.
- **Not verified:**
  - Served-asset fetches of the production domains: this environment's egress policy denies them, and the only alternative tool creates an authentication-bypass link.
  - All authenticated hosted checks.

---

## 2026-10-08 UTC — SHIPPED: Super Admin live master Twilio balance

Chris approved the production release sequence. PR #426 merged to `main` as `158601c90e748d901197a103f4b570c367b454cd` after all five fresh-head gates passed: Twilio account balance, Dialer DNC integrity, Reporting integrity, A2P registration, and Reports frontend exact candidate-vs-base verification.

**Backend production:** `twilio-account-balance` Edge Function v1 is ACTIVE on `jncvvsvckxhqgqvkppmj`, `verify_jwt=false`, bundle SHA-256 `1d690adccb1715f8378f65e4e76737098c5b8386ba4f57b513230be45ff68c28`. Deployment readback matched the reviewed `index.ts` and `logic.ts` byte-for-byte. No migration, RLS, schema, production data, subaccount, Dialer/Voice, queue, disposition or telemetry mutation.

**Frontend production:** canonical Vercel project `agentflow` deployment `dpl_8VqL5hF7xWbx3ENh7djDBitBHDtP` is READY at the exact merge SHA and owns `www.fflagent.com` / `fflagent.com`. Secondary project deployment `dpl_FrbskHNduyuezuU85MBvLfWKUFRA` is also READY at the same merge. Vercel runtime-error scan found no errors in the selected post-release window.

**Verification boundary:** management-plane Edge deployment/readback, CI auth/provider/zero/error tests, built-frontend secret scan and Vercel production state are verified. This tool session does not expose a reusable authenticated AgentFlow Super Admin JWT, so it does not claim a live user-authenticated provider-balance response or browser rendering without evidence. No production auth/session credentials were extracted or manufactured to force that check. A real Super Admin opening the Agencies page will naturally invoke the deployed function; subsequent logs/network can confirm the live request.

No new AgentFlow invariant was introduced beyond the existing master-Twilio, Edge JWT, View-As and secret-handling rules.

---

## 2026-10-08 UTC — PRODUCTION EDGE DEPLOYED; frontend release gate in progress

Chris explicitly approved the production release sequence on October 7 PDT / October 8 UTC. Before deployment, production project `jncvvsvckxhqgqvkppmj` was ACTIVE_HEALTHY and had no existing `twilio-account-balance` function. Supabase public deployment/configuration guidance was rechecked; AgentFlow's reviewed `verify_jwt=false` + in-function ES256 bearer validation pattern remains intentional.

**Edge deployment:** deployed the complete reviewed `twilio-account-balance` bundle to production as **v1**, ACTIVE, `verify_jwt=false`, `ezbr_sha256=1d690adccb1715f8378f65e4e76737098c5b8386ba4f57b513230be45ff68c28`. Immediate readback confirms deployed `index.ts` and `logic.ts` are byte-for-byte identical to the review branch. No migration, RLS, database row, Twilio subaccount, Dialer/Voice, or Vercel production change occurred in the Edge deployment.

**Live verification boundary:** management-plane deployment/readback is verified. The current tool session does not expose a reusable authenticated AgentFlow user JWT, so it cannot truthfully claim a live Agent/Admin/Super-Admin invocation or actual provider balance yet without creating/mutating production auth state, which is outside the approved scope. The function's 401/403/master-endpoint/zero/error behavior remains covered by the green dedicated CI. Frontend release should expose the tile to the real Super Admin session, after which production function logs/network can confirm the real call without manufacturing credentials.

**Release gate:** current PR runtime is mergeable, feature/DNC/reporting checks are green. Two repository-wide workflows on the documentation-closeout head reported pre-job failures with zero jobs instantiated; no application test step ran or failed in those two executions. A fresh documentation/deployment record commit intentionally retriggers the PR workflows before merge so the release decision uses current evidence.

---

## 2026-10-07 — APPROVED BUILD: Super Admin live master Twilio balance

Chris approved repository implementation on October 7, 2026. Base/main at start: `1a877532068bf254aace53bdcacde606a4a693a5`; isolated branch: `feature/twilio-account-balance-20261007`. Full `AGENT_RULES.md`, `VISION.md`, and the complete 12,907-line `WORK_LOG.md` were read before runtime edits. Current open-work overlap was checked: PR #419 also changes `supabase/config.toml`; PR #378 and other historical open PRs touch shared documentation. Preserve current branch bytes and make only additive/surgical changes.

**Scope:** add a compact read-only master Twilio balance metric to the existing Super Admin Dashboard. No navigation page, billing management, per-agency allocation, usage graph, low-balance alerts, schema/RLS changes, subaccount changes, or Dialer/Voice behavior.

**Backend:** new `twilio-account-balance` Edge Function using only exact `TWILIO_MASTER_ACCOUNT_SID` + `TWILIO_MASTER_AUTH_TOKEN`. Call `GET https://api.twilio.com/2010-04-01/Accounts/{MASTER_ACCOUNT_SID}/Balance.json` with server-side Basic Auth. Do not use the fallback behavior in `_shared/twilioOutboundCreds.ts`. Validate Bearer JWT with anon-client `auth.getUser(jwt)`, then require BOTH JWT `is_super_admin === true` and server-side `profiles.is_super_admin === true` via `.maybeSingle()`. Return only `balance`, `currency`, `updated_at`; strip `account_sid`, raw Twilio payload, and secret-bearing diagnostics. Genuine zero is valid; malformed/upstream/config failure is unavailable, never fabricated zero. Add `[functions.twilio-account-balance] verify_jwt = false` to config.

**Frontend:** new `TwilioBalanceTile` mounted in `SuperAdminDashboard`, matching existing health tiles. TanStack Query with explicit modest stale time, no polling, no window-focus refresh and minimal/no automatic retry; manual accessible Refresh. Skeleton while loading, prominent amount + subtle currency on success, neutral `Unavailable` on failure. The query/render is disabled while `isImpersonating`; preserve the existing View-As allow-list that already blocks `/super-admin`.

**Files before runtime edits:**
- `implementation_plan.md`
- NEW `supabase/functions/twilio-account-balance/index.ts`
- NEW `supabase/functions/twilio-account-balance/logic.ts` — dependency-injected read-only handler logic so auth/provider behavior is testable without starting an Edge server
- NEW `supabase/functions/twilio-account-balance/logic.test.ts` — focused auth/master-account/zero/error regressions
- `supabase/config.toml`
- NEW `src/components/super-admin/TwilioBalanceTile.tsx`
- NEW `src/components/super-admin/__tests__/TwilioBalanceTile.test.tsx`
- NEW `.github/workflows/twilio-account-balance.yml` — narrow PR verification for the new Deno handler and UI tile
- `src/pages/SuperAdminDashboard.tsx`
- `WORK_LOG.md` after implementation/verification

**Verification:** focused auth/provider/zero/error Edge tests; UI loading/success/zero/unavailable/manual-refresh/View-As tests; Super Admin integration/regressions; `npx tsc --noEmit`; actual app TypeScript baseline comparison if root tsc is vacuous; scoped lint; production build; `git diff --check`; secret-response/frontend-bundle review. No production Edge deploy, Supabase mutation, migration, Vercel production release, merge, or push to `main` is authorized in this build.

**Build verification checkpoint (runtime head `10237284ebaf850e7adc4c815edf39a58f8c3b0f`):** dedicated Twilio balance CI PASSED — 12/12 Deno handler tests, Edge bundle type-check, 7/7 tile tests, scoped lint, root `npx tsc --noEmit`, `git diff --check`, production Vite build, and frontend bundle scan for `TWILIO_MASTER_*` / `SUPABASE_SERVICE_ROLE_KEY`. Existing Dialer/DNC, Reporting integrity, and A2P gates also passed. A2P exact-base app TypeScript comparison reports base=87, candidate=87, new=0. The broader Reports frontend exact-candidate/base workflow remains in progress at this checkpoint; do not misstate it as passed. No production deployment or Supabase mutation occurred.

---

## 2026-10-05 — Reports integrity published for verification; production release pending

Publication is approved and draft PR #418 is open. The reviewed candidate's files/evidence remain intact. The continuation adds a real-browser synthetic Reports gate and corrects premium clipping found in screenshots. See `docs/plans/2026-10-05-reports-integrity/{verification,release_packet}.md` for results and remaining native CI/hosted release gates. Production remains unchanged; Phase 2 and historical repairs remain excluded.

# Reports Phase 1 integrity — approved implementation

Chris approved the six-group audit plan on October 5, 2026. Base: b90e12d3bdcfb188ca0fbc6f25e971aaf77ddbf1. Isolated branch: codex/reports-integrity-phase1-20261005.

Full VISION.md, AGENT_RULES.md and WORK_LOG.md were read before application changes. Current main and open PR overlap checked. No production writes, migration application, historical repair, deployment, merge or main push are authorized. Phase 2 tabs/redesign are deferred.

See [the exact approved implementation plan](docs/plans/2026-10-05-reports-integrity/implementation_plan.md).

---

## 2026-10-05 — Reporting and leaderboard release completed

Chris confirmed the coordinated write window at 09:10 PDT under the October 4 release/permission approvals. PR #416 shipped as `51308ce16fb570ab668b87ab36df2a2b9abda995` after all five exact-head CI gates passed. Eight schema migrations, voice-status v45 and Google inbound sync v492 are applied and byte-verified. Both production frontend deployments are READY with served assets verified.

The approved six identity links and two missing sales are applied and receipt-verified: **eight policies/eight original sale events, $9,373.92 annualized premium**. September now contains four events/$3,205.32; October remains zero. Client details, calls, appointments and original sale facts match their pre-repair hashes; identity gaps and unlinked events are zero. No historical call/booking exclusions were invented. The 277 call and 12 booking candidates remain evidence-dependent; Reports remains a separate build.

Release bookkeeping only: align the eight migration filenames to recorded production versions without changing any SQL; update AGENT_RULES, WORK_LOG, this plan, task plan/progress/release/verification/Reports handoff and inventory; add the production release record and structured evidence. Fixtures resolve migrations by suffix and must still find exactly one file. Verify unchanged bytes, fixture generation, root/app TypeScript and whitespace before publication. No new runtime behavior or production data operation is part of this bookkeeping.

See [production-release.md](docs/plans/2026-10-04-leaderboard-accuracy/production-release.md) for exact versions, deployments, checks and recovery. Authenticated database-role readbacks passed. Secure hosted sign-in failed to fetch, so no authenticated production browser walkthrough or HTTP-origin latency claim is made. Agents were told to refresh and resume after final repair verification. Earlier statuses below are historical checkpoints.

## 2026-10-05 — Reporting release gate follow-up

PR #416 is published at `3edb2817`; native PostgreSQL 17.6 concurrency/security/index/reconciliation, DNC and A2P gates passed. Full frontend and real-browser checks exposed a missing permission fixture and TV table clipping. Correct the fixture, allow genuinely resolved baseline failures while rejecting all new failure identities/multiplicities, and size TV rows from actual header/content height. Keep geometry and data assertions. Thirty focused tests and root TypeScript/scoped lint pass; rerun all exact-head remote gates and inspect browser artifacts. The detailed results are in the task verification record. Production remains unchanged; the approved release still requires fresh drift/active-call checks and coordinated client refresh. Do not guess historical call/booking corrections.

## 2026-10-04 05:46 PDT — Reporting release and exact permission amendment approved

Chris approved the reporting release packet at 05:35 PDT, then explicitly approved the trusted Dialer permission correction at 05:46 PDT after the live ACL mismatch was disclosed. Migration 8 now verifies the exact actual ACL and revokes only anonymous/public execution; authenticated/service/owner grants remain. The fixture starts with the real baseline, and all 29 embedded policy/performance/repair steps pass, including anonymous denial and authenticated/Admin self-scope. No production mutation yet. Continue through native/browser/full-CI gates and recheck active calls immediately before any approved backend work. Reports-owned source remains outside this build.

Release verification additionally updates `scripts/verify_reports_frontend.py` to compare TypeScript file/code/message multiplicities without line-number churn and to allow resolved diagnostics; new diagnostics and new test/runtime failures remain prohibited. The existing AppointmentModal prefer-const lint error is corrected with no behavior change. Publication/release approval supersedes earlier isolated-only holds below; historical call/booking candidates remain unresolved.

## Reporting and leaderboard integrity — implemented in isolation, October 4, 2026

Chris approved the full correction plan at 22:41 PDT October 3 and asked to continue. Branch `codex/leaderboard-accuracy-audit-20261004`, base `436d9d840732bca1262559597c17e5ef09893fbf`. The task plan and exact release boundaries are in [the reporting release packet](docs/plans/2026-10-04-leaderboard-accuracy/release_packet.md); [verification](docs/plans/2026-10-04-leaderboard-accuracy/verification.md) records executed checks and limits.

Implemented one original sale per new primary/additional policy, stable identities/receipts, first/additional/historical entry, secured shared performance readers, agency timezone/as-of metadata, correct cents/seconds/ratio/CSV, atomic booking+disposition replay, stable call attempts and provider duration provenance. Preserved canonical DNC/conversion bodies and existing public-table RLS. Google provider event races are guarded. Reports application/RPC source is reserved for the other build.

Eight CLI-generated forward migrations are **unapplied**. Six historical identity links and the exact two-sale repair/reversal are quarantined outside automatic migrations. Disposable repair result: **8 events and $9,373.92 annual premium**, with no October increase. The immutable call/booking anomaly manifest remains unresolved pending provider/intent evidence; no historical mapping or duration correction is invented.

**Verified:** 521 passing frontend tests in 27 changed/new files (2 existing skips), both embedded database suites, read-only reconciliation query, production and isolated visual-fixture builds. App TypeScript has 87 baseline diagnostics versus 88 on main, no additions; scoped lint has no new errors. **Remaining gates:** independent-session PostgreSQL (local account-switch denied), real browser (Chromium certificate download error), full exact-head remote CI and production release checks. Neither browser nor production accuracy is claimed from component tests.

No public push/PR/merge, production mutation, Edge/frontend deployment, provider request or customer communication. Separate concrete release authorization is still required; the packet documents mixed-client rollout constraints and compatible recovery. Existing task histories below are preserved.

---

## Contact history soft pill with info — selected October 3, 2026

Chris selected option 2 of the final soft-pill previews at 20:32 PDT. Implement the whole communication row as one content-width soft pill, with inbound left/outbound right, plain inline outcome, compact time and an info button. All call metadata, historical agent attribution, duration, campaign, notes and existing recording/voicemail controls remain in a floating popover; email keeps full subject/body/endpoints/delivery details there. SMS and Activity retain their current presentation. The existing three-column Contact layout, readers, pagination, persisted refresh, conversion lineage and multi-tenant/View-As gates remain unchanged.

**Base / scope:** current main `f1a86fc9`, including the shipped Contact field and leaderboard work; no open overlapping history PR. Exact files announced before edits: `CallHistoryItem.tsx`, `EmailHistoryItem.tsx`, new `CommunicationHistoryPill.tsx` under `src/components/contacts/conversation-history/`; existing `fullScreenContactViewConversation.test.tsx`, `conversationDispositionColors.test.tsx` and new `communicationHistoryPill.test.tsx` under `src/components/contacts/__tests__/`; this plan and WORK_LOG.md. Eight files total. All are presentation/tests/documentation only; none changes production data or telephony. No migration, backfill, new dependency, source query or writer is needed.

**Implementation:** reuse the installed Radix popover with collision handling, a viewport-bounded scrollable content area, labeled trigger/content, explicit close, Escape/outside dismissal and focus restoration. Mount media only while open and unmount immediately on dismissal/contact switch. Default row keeps the exact stored meaningful outcome (including missed/forwarded labels); long values use ellipsis with full text in accessible/title details. Keep agency-configured disposition text colors using the existing dynamic color treatment, with Tailwind removing the old nested badge fill. The pill's displayed clock respects the existing time preference; full date/time remains on its timestamp tooltip and in details. Date, duration and agent are never invented. Email's persisted subject/body stay in the popover, and its status is shown in the pill.

**Validation:** focused history integration/data/pagination/refresh and Contact-entrypoint regressions; new real-Radix tests for trigger/Escape/outside close, focus return, full hidden data and media cleanup; `npx tsc --noEmit`, actual-app diagnostic comparison against exact main, scoped lint and Vite build; full frontend/DNC CI on the review head. Review the shared component for local-only state, stable keys, no new fetches and keyboard/touch affordances. Verify hosted appearance where authenticated browser access allows; never claim a signed-in check or audio playback without evidence.

**Local verification complete:** 116 passing focused tests across the completed selection (3 existing skipped); seven real-Radix lifecycle/content tests pass. Root tsc, scoped lint and Vite build pass. The application typecheck exactly matches main's 88 existing diagnostics. Full frontend/DNC CI and deployment checks remain release gates. Browser is signed out; no authenticated hosted or audio verification is claimed. Final commit/check/deployment evidence will be recorded on the PR.

**Release approved:** Chris explicitly approved public publication to `cgarness/agentflow-life-insure` and production deployment on October 3 PDT / October 4 UTC. This resolves the prior automatic-review publication block. Complete exact-head CI, PR merge and production verification; no backend change is required or authorized by this UI-only task.

**Boundaries / rollback:** continue the selected design through tested PR merge and production deployment under this explicit approval. Do not replay already-applied history migrations. Rollback is a frontend-only revert preserving subsequent main work. Out of scope: Contact redesign, Activity/SMS changes, data repair, callbacks/tasks/campaign writers, RLS, telephony/duration/locks/routing/dispositions/DNC/reminders and production business mutations.

---

> Current approved leaderboard data/TV work: [task plan](docs/plans/2026-10-03-leaderboard-data-tv/implementation_plan.md). Isolated implementation approved; production actions held. Existing plans below are preserved.

## Compact Contact history refinement — SHIPPED October 3 PDT / October 4 UTC, 2026 (PR #409)

**Release completed:** Chris explicitly requested “Complete the task to live production,” superseding the historical review-only holds below. PR #409 merged as `9112c8f1404f50289a53ce5806324ca50a9acfe5` from tested head `58993c487b7258329a0aeffd1f86b2652d3aa870`; both trees are `6b7ec06f1a995ce5e101f69585fce494f627f866`. Current main's #410/#411 field projection is preserved. The exact 11-file feature manifest below is unchanged; this closeout edits only implementation_plan.md and WORK_LOG.md, with no application or production-data behavior change.

**Checks:** 129 focused tests in 11 suites pass. Frontend CI `37164268636` passes against exact base `3ccbfb0b`: 4,091 passing tests on both sides, identical existing failure set (one failed assertion, 11 failed files including setup-dependent suites), 88 unchanged app diagnostics, zero unhandled errors. Root tsc, scoped lint, Reports tests, build and whitespace checks pass. DNC CI `37164268631` passes. Both previews READY before merge; no check was weakened.

**Live deployment evidence:** primary `dpl_FwUE1A36pXbQ4QcdZrheUCU7zJHj` and secondary `dpl_F1kU1MUDnm22GDBSN6GguyJCN84T` READY at `9112c8f1`, production target, no alias errors. www.fflagent.com / fflagent.com route to primary; agentflow-life-insure.vercel.app to secondary. Both public HTML/assets return 200; primary `index-DhW4Hs2r.js`, secondary `index-DpgyAOXk.js` contain the final compact disclosures, outbound layout, attribution wrapping and voicemail expansion. Both projects' one-hour Vercel runtime scans report no errors; static hosting logs do not certify client-side runtime health.

**Verification limits:** the production browser is signed out. Earlier authenticated preview checked call direction and complete call/voicemail/Activity expansion. Final responsive wrapping and email direction pass automated tests but have no final authenticated hosted visual walkthrough. No live audio, customer call/message or production-record mutation was used as a test. Auto-review rejected an optional protected-preview asset fetch because it creates a temporary authentication-bypass link; no bypass was performed or retried. Ordinary public production HTTP checks succeeded without bypass.

**Release boundary / recovery:** no new migration, backfill, query/writer, RLS, Edge, telephony/DNC/routing/locking/ownership/duration/reminder change. Do not replay either applied #407 history migration. Revert only the #409 frontend changes if needed, preserving subsequent main work; no database rollback is required. Existing tabs should refresh after active calls finish. The remaining text records the original design and approval checkpoints, not an outstanding production hold.

**17:06 PDT continuation:** refresh PR #409 with main `3ccbfb0b` after the separately approved Contact field release (#410/#411). Preserve that field projection unchanged. Only this plan and WORK_LOG.md receive new authored notes; the original 11-file feature delta remains unchanged. Previous head `2ce88024` passed final frontend/DNC gates. Re-run current-base verification and complete hosted visual review; record final evidence on PR #409. “Continue” does not authorize merging this refinement or releasing it to production.

Chris requested a simpler, space-saving history: one “Show details” expansion for everything, outbound icons on the right and inbound icons on the left, including email. This is a presentation-only refinement of shipped PR #407, based on main `c8b3a682`. Preserve the three-column Contact page, tabs, all stored data, existing reader/pagination/refresh behavior and SMS bubble direction.

### Design and exact file manifest

The manifest was presented before editing. No file below changes production data, telephony, ownership, RLS, schema, source writers or conversion behavior. No new files or migrations; no backfill.

| File | Reason and behavior change |
|---|---|
| `src/components/contacts/conversation-history/CallHistoryItem.tsx` | Compact summary retaining direction, agent, date, duration and outcome/disposition; wraps to a third line in narrow columns to preserve readable attribution. Icon follows direction. One disclosure reveals every existing metadata row, recording and voicemail; playback contracts unchanged. |
| `src/components/contacts/conversation-history/EmailHistoryItem.tsx` | Compact direction/date/subject summary and directional icon. One disclosure reveals full subject, complete body and all endpoint/delivery metadata. |
| `src/components/contacts/conversation-history/CommunicationDetails.tsx` | Explicit Show/Hide details labels and narrow-column wrapping, preserving keyboard/ARIA controls. |
| `src/components/contacts/conversation-history/ConversationTimeline.tsx` | Reduce inter-card spacing only. |
| `src/components/contacts/activity/ContactActivityItem.tsx` | Keep event, actor and time visible; expand complete change/assignee details with one disclosure. |
| `src/components/contacts/activity/ContactActivityTimeline.tsx` | Reduce padding and event spacing; preserve completeness/error/legacy disclosures and controls. |
| `src/components/contacts/__tests__/fullScreenContactViewConversation.test.tsx` | Update existing integration coverage for unified email/call expansion and playback lifecycle. |
| `src/components/contacts/__tests__/conversationDispositionColors.test.tsx` | Preserve agency colors, neutral cards and recording assertions under unified expansion. |
| `src/components/contacts/__tests__/contactActivityTimeline.test.tsx` | Verify collapsed actor and expanded assignee/change content, keeping legacy/retry/pagination coverage. |
| `implementation_plan.md` | Record authorized refinement, validation and release boundary. |
| `WORK_LOG.md` | Newest-first implementation evidence and remaining release status. |

### Verification and tradeoffs

Run focused Contact conversation/Activity and history attribution/refresh/pagination regression tests, root `npx tsc --noEmit`, app-type baseline comparison, scoped lint and Vite build. Review responsive hosted UI where browser access allows. Full call outcome and agent strings remain in Details; long summaries use ellipsis/title to keep cards compact. Media mounts only when Details opens, and collapses stop/unmount playback. Email retains quoted-line dimming and an internally scrollable full-body region. No extra data request or event is introduced by the new disclosure state.

Rollback is a frontend-only revert of this refinement; the already-applied Contact history migrations remain installed. Out of scope: source data changes, backfill, Contact field/layout cleanup, communications sending, dialing, DNC, routing, status processing, locks, ownership, reminders, automation, schema/RLS and production release. Build/review preparation is authorized; this revision needs Chris's exact merge/production-release approval. Validation results follow in the Work Log. Hosted inspection at a 1364-pixel viewport exposed cramped agent names; metadata now wraps as a group in narrow columns, keeping the agent readable without changing the page layout. PR #409 is review-only; final preview/CI evidence is recorded in its description.

---

## Contact history release — SHIPPED October 3, 2026 (PR #407)

Chris approved implementation with “Start the build,” then review publication with “Continue” / “finish the task,” and the staged production release at 12:26 PDT. [PR #407](https://github.com/cgarness/agentflow-life-insure/pull/407) is merged as `6c1f3174a15258c2f77c375204f687f15d20db34`, preserving prior main `84829dfe`. Migrations `20261003192857` and `20261003192907` are applied and catalog-verified with unchanged reviewed SQL. Both Vercel production targets are READY; production HTML/assets return 200 and contain the history readers. Final-head PostgreSQL, DNC and frontend comparison gates pass. Authenticated preview checks passed for stored attribution/details, Activity baselines, loading earlier records and refresh. Browser-service timeouts prevented the final voicemail visual check; no live media, customer communication or conversion mutation was tested. The dedicated specification, file list, deployment evidence, remaining verification limits and rollback are in [the Contact history plan](docs/plans/2026-10-03-contact-history/implementation_plan.md). No backfill or synthetic production business data was created.

Full-suite correction: the deep-link regression fixture now asserts persisted-history refresh instead of the retired browser activity insert. Final scope: 43 files; no runtime or CI-gate change in that correction. See PR #407 for final check results.

---

> Current Dialer/DNC task: [approved permanent disposition and DNC integrity plan](docs/plans/2026-10-02-dialer-dnc-integrity/implementation_plan.md). Branch implementation and testing approved; production actions and historical repair held. The unrelated leaderboard plan below is preserved.

# Implementation Plan — Leaderboard recovery: frontend request discipline + truthful maintenance/stale states (rev 1.3 — rev 1.1 APPROVED 2026-09-25; rev 1.2 = Chris's corrections, §13; rev 1.3 = two approved corrections, §14)

> **REV 1.3 (2026-09-26, APPROVED by Chris):** two frontend corrections, recorded in **§14** with the exact files before any
> edit. Chris explicitly approves a **narrow exception to edit `src/lib/dashboard-callbacks.ts` for request-lifetime handling
> only**. Its data sources, ownership rules, ordering, pagination, exact totals and contact-resolution behaviour are preserved.
> No further approval is needed for these two corrections. Still frontend only: no merge, push to `main`, deploy, backend
> change, lifting of the production pause, or change to PRs #382/#383.
>
> **REV 1.2 (2026-09-25, Chris, within the approved recovery scope):** three corrections — coordinated, non-overlapping
> Dashboard refresh; visibility/connectivity re-checked before every dispatch (including post-standings Recent Wins and
> queued work, and an offline mount); same-selection data kept on a failed refresh with a clear section-level
> failure/stale indication. Recorded in **§13** with the exact files, before any edit. Still frontend only.

> **APPROVAL (2026-09-25, in session):** Chris approved rev 1 **as written**, with D-12 = stay on Group with a truthful
> error, D-2 = remove the `calls` + `appointments` bindings, and **D-7 changed to "Every Dashboard widget"** (§4.9 and
> §5 updated below as rev 1.1). Every other decision follows its §6 recommendation. Scope remains frontend only.
>
> **STATUS (rev 1, 2026-09-25): PLAN ONLY at the time of approval. No application file had been edited and no backend command had run.**
> - Scope is **frontend only**: standings + Recent Wins request discipline, truthful maintenance/stale states on the
>   Leaderboard page, TV mode and the Dashboard widget, and replacing the Dashboard's automatic refresh with one bounded
>   manual Refresh control.
> - **The production leaderboard pause stays active.** Migration `20260923224254 emergency_pause_org_leaderboard_20260923`
>   is not replayed, rolled back or edited. No migration, RPC, RLS, grant, Edge Function, Supabase MCP call, production
>   read or write, Vercel action, merge or push to `main` is part of this plan.
> - **Needs Chris's explicit approval** of this plan (and of decisions D-1 … D-12 in §6) before any `src/` edit.
> - The draft design was reviewed before approval by four independent reviewers (concurrency, React lifecycle, truthful
>   UX, scope/safety); every confirmed finding is folded in below (§11).
>
> **Repository:** `cgarness/agentflow-life-insure` · branch `claude/agentflow-leaderboard-recovery-uney6j`
> · base `main` @ **`62684da`** (2026-09-24 20:56 PT). The previous plan (Team / Open Pool lead details, rev 1–7 and §11)
> is preserved in git history at **`62684da`**; the one before it (Dashboard Leaderboard widget) at `f78140d`.

---

## §0. TL;DR

The organization leaderboard was paused in production on 2026-09-23 (live-only migration `20260923224254`) because
leaderboard traffic was slowing the whole app. The pause makes `get_org_leaderboard_stats` fail fast with a marked
`PT503` error ("Standings temporarily paused"). The browser code that caused the amplification is still on `main`:

- the Leaderboard page / TV mode polls the standings RPC **and** the Recent Wins feed **every 4 seconds**;
- every `calls` / `appointments` / `wins` realtime INSERT triggers another standings refresh ~0.5–1 s later, **even in
  hidden tabs**;
- nothing stops overlapping requests, so slow responses pile up; nothing backs off after errors, so the `PT503` is
  requested every 4 s by every open tab;
- the Dashboard re-runs its 9 stat-card queries every 2 minutes in every tab, visible or not.

The UI also misreports the outage: the page says "Check your connection", a failed or still-loading Recent Wins read
shows "No wins yet", TV mode shows zero totals and an empty podium under "LIVE", and the Dashboard widget says only
"Couldn't load standings".

This plan adds one small, tested request gate and routes every standings and Recent Wins read through it:
**one request in flight at a time, identical requests shared, a 30-second poll that only runs in a visible, online tab,
spacing that stretches when the database is slow, exponential backoff, and a 5-minute hold on `PT503`.** Each surface
then says exactly what is true — paused for maintenance, busy, failed, loading, or "showing results from 3:42 PM" —
and never shows another period's, view's or viewer's numbers under the current selection. The Dashboard loses its
automatic refresh and gains one Refresh button that cannot be spammed.

Canonical metrics, ranking, period bounds, tenant isolation and network-free metric switching are unchanged.

---

## §1. Inputs, conflicting work, and what was NOT received

### 1.1 Read before planning
- `AGENT_RULES.md` (v5.0.0) — §3 multi-tenancy, invariant **#23** (leaderboard RPC contract and frontend contract),
  #25 (applied migrations immutable), #28 (production read-only by default), §7 component standards (< 200 lines,
  Zod, Tailwind only), §8 workflow protocol, §9 doc update rule, §10 forbidden patterns.
- `VISION.md` — Agency Groups share leaderboard-visible metrics only; Telemetry / Speed / UI-quality principles.
- `WORK_LOG.md` — newest entries (2026-09-24 Team/Open lead details; 2026-09-23 Dashboard widget D-6 and
  simplification). The root log has **no entry** for the leaderboard containment; it lives only on unmerged branches.

### 1.2 Conflicting / related work (checked 2026-09-25 against `origin`)
| Item | State | Relation to this plan |
|---|---|---|
| PR **#382** `hotfix/leaderboard-emergency-containment-20260923` (`0057ad6`) | **open draft** | Records the applied pause migration, its guarded rollback and the incident note. **Not touched**; its migration file is not added here. |
| PR **#383** `fix/leaderboard-resilience-20260923` (`6fac3e5`, 13 commits, CI green) | **open draft** | Includes #382 plus a frontend request gate, changes to `useLeaderboardData.ts` / `LeaderboardWidget.tsx` / their tests, a CI workflow, and **backend** guard/re-pause SQL (`supabase/ops/*`). **Overlaps this plan's frontend files; both cannot merge.** This branch starts fresh from `main` as instructed and supersedes #383's *frontend* only (D-10). #383's backend SQL is out of scope. **No change is made to #383.** |
| PR **#381** `claude/docs-leaderboard-merge-closeout` | open, docs only | WORK_LOG closeout; no application conflict (ordinary `WORK_LOG.md` merge). |
| `bugfix/leaderboard-metric-switch-rerank` (`99b2a0f`) | stale (Aug 5) | Superseded by `main`'s current `changeMetric`. |

Facts taken from #382/#383 (read-only; not re-verified against production — no production access is planned):
- The pause inserts, after the existing `auth.uid()` null check:
  `RAISE SQLSTATE 'PT503' USING MESSAGE = 'Standings temporarily paused', HINT = 'Leaderboard maintenance is in progress. Avoid repeated retries.'`
  PostgREST turns `PTxyz` into HTTP `xyz`, so supabase-js returns
  `{ data: null, error: { code: "PT503", message: "Standings temporarily paused", hint: "…", details: null }, status: 503 }`.
  `@supabase/postgrest-js` 2.98 (this lockfile) does **not** auto-retry and reports an abort as `code: ""` (checked in
  `node_modules`).
- Only `get_org_leaderboard_stats` is paused. `get_agency_group_leaderboard` and the direct `wins` / `clients` reads are not.
- A future server guard (PR #383, not approved, not applied) would answer `PT429` "Standings are busy".
- #383 recorded a bounded read-only production EXPLAIN of the month aggregate at **48 ms** on the existing
  `idx_calls_org_created_at` — the aggregate is cheap when it is not stampeded.

### 1.3 "The attached plan"
The request referred to an attached plan. **No attachment reached this session.** This plan was built from the
request text, the repository and the #382/#383 incident documents. If the attached plan differs, send it and this
plan will be revised before any code is written.

---

## §2. Current behaviour on `main` (evidence)

| # | Where | What happens | Why it matters |
|---|---|---|---|
| E1 | `src/hooks/useLeaderboardData.ts:553-554` | `setInterval(pollRefresh, Number(VITE_LEADERBOARD_POLL_MS \|\| 4000))` — standings RPC **and** wins feed every 4 s per visible tab. | ~15 standings + ~15 wins/clients reads per minute per tab. |
| E2 | `useLeaderboardData.ts:492-501, 531-546` | Realtime INSERTs on `calls`, `appointments`, `wins` schedule a standings refresh after 550–1050 ms, with no visibility check. | An Admin tab (sees every org call) refreshes on nearly every call, **hidden tabs included**. `appointments` is not in the realtime publication (#23), so that subscription never fires. |
| E3 | `useLeaderboardData.ts:419-428` | Every trigger starts a new RPC; `fetchGenerationRef` only discards stale *results*. | Slow responses overlap and pile up (incident: 20 s mean / 44 s max leaderboard latency). |
| E4 | `useLeaderboardData.ts:395-403` | Failure sets `loadError`; polling continues at 4 s. | `PT503` re-requested every 4 s by every tab. |
| E5 | `useLeaderboardData.ts:434-467` | Wins feed: no error handling (`data` null ⇒ `[]`), no generation/scope guard, fetched in parallel at mount. | A failed or still-pending read shows **"No wins yet. Get dialing…"**; a late org response can land under "Group Recent Wins". |
| E6 | `useLeaderboardData.ts:73-117, 376-417`; `LeaderboardWidget.tsx:98-112` | A period / view switch keeps the old rows; only the error string changes on failure. | A failed switch shows Today's rows under "This Week" (CSV and TV totals included); the widget shows Group rows under "My Agency". |
| E7 | `useLeaderboardData.ts:315-319`; `LeaderboardWidget.tsx:98-103` | Any group failure silently switches to the org view. | During the pause the group RPC is the only working source; the fallback sends users to the paused one. |
| E8 | `leaderboardPremium.ts:14-24, 52-64`; `useLeaderboardData.ts:353-367` | Group premium / 7-day-wins sub-reads ignore their errors (`data \|\| []`). | Renders "$0" / "0" as live values. |
| E9 | `LeaderboardErrorBanner.tsx:36-41` | "Standings are unavailable right now. Check your connection and try again." Retry unbounded. | Wrong during maintenance. |
| E10 | `TVMode.tsx:110-123, 366-372, 473-477, 649-652, 752-758` | TV gets no status. With nothing loaded: empty podium, **zero** agency totals, "Live Feed", "Live Ranking", "LIVE NEWS FEED · No wins yet — get dialing!". | Presents an outage as a live zero board. |
| E11 | `LeaderboardWidget.tsx:31-152, 173-185` | Generic "Couldn't load standings"; Retry unbounded; skeleton replaces the snapshot on every run. | No maintenance message; Retry spam reaches the RPC. |
| E12 | `useDashboardStats.ts:146-198` | `setInterval(fetchStats, 120000)`; per-query `error`s ignored (`count ?? 0`); no stale-response guard. | The Dashboard's only automatic refresh; a failed refresh writes zeros. |

Unchanged-and-correct today (preserved): canonical RPC-only org standings (#23); `changeMetric` re-ranks cached rows
with **zero** network; newest-only commits; last snapshot behind a stale banner; deterministic tie-break; CSV / podium
/ TV entry; Dashboard widget D-1…D-6 presentation.

---

## §3. Scope

**In scope (the five requested items):**
1. Serialize and coalesce standings and Recent Wins requests.
2. Controlled polling, hidden-tab (and offline) suppression, error backoff, maintenance handling.
3. Preserve scope isolation, stale-response protection and network-free metric switching.
4. Truthful maintenance/stale states on the Leaderboard page, the Dashboard widget and TV mode (plus Recent Wins).
5. Remove the Dashboard's automatic refresh; add one bounded manual Refresh control.

**Out of scope:** any backend change (#383 guard SQL, index work, un-pausing); `get_agency_group_leaderboard`'s known
metric differences (#23 follow-up); `AgentScorecardModal` (not mounted anywhere); other Dashboard widgets' data logic;
the stat cards' pre-existing zeros on a *first-load* failure; telephony/dialer; dependency or config changes; merging;
deploying.

---

## §4. Design

### 4.1 `src/lib/leaderboardRequestGate.ts` (new, pure TypeScript, no React)

**Failure classification:** `PT503` → `maintenance`; `PT429` → `busy`; the gate's own 25 s timer → `timeout`;
anything else (network `status 0`, `42501`, 4xx/5xx, empty response, a thrown sub-read) → `error`. Raw database
messages are never shown.

**Backoff (D-3):** `maintenance` fixed **5 min** ± 10 % (the server hint says "Avoid repeated retries"); `busy` 15 s
doubling to 2 min; `error` / `timeout` 30 s doubling to 5 min; ± 20 % jitter so many tabs don't retry together.

**Poll interval (D-1):** default **30 s**; `VITE_LEADERBOARD_POLL_MS` accepted only within 30 s – 5 min; the legacy 4 s
value or anything invalid falls back to 30 s.

**The gate** — one per viewer `${authUserId}:${organizationId}` (D-5), from a small module registry
(`getLeaderboardRequestGate(identity)`). It stores **only scheduling metadata** (in-flight request, queue, per-endpoint
failures / cooldown / last start / last response time) — **never standings or wins rows** — so nothing can cross users
or organizations. Only idle gates are evicted (at most 4 kept); `resetLeaderboardRequestGates()` aborts and settles
everything (tests).

`gate.run({ endpoint, channel, key, mode, owner, notBefore?, load })`:
- `endpoint`: `org_standings` | `group_standings` | `wins` — cooldowns are per endpoint, so the unpaused Group RPC and
  the wins feed are never blocked by the org pause;
- `channel`: `standings` | `wins`;
- `key`: **consumer + endpoint + view + group id + period + period START** — never the moving `p_end = now`, so
  identical work really coalesces, and the page and the Dashboard widget never share a result;
- `mode`: `initial` (mount / filter change) · `auto` (poll, realtime, visible/online again, retry timer) · `manual`
  (Retry, Dashboard Refresh);
- `owner`: the calling hook/component; `gate.release(owner)` on unmount or identity change drops that owner's
  not-yet-started work **with no network call**;
- `notBefore`: the realtime win path never joins a wins read that started before the INSERT arrived;
- `load(signal)`: performs the reads with `.abortSignal(signal)` and returns rows or an error.

Rules:
1. **Serialize:** at most **one request in flight per gate**, across all endpoints. A filter change therefore waits for
   the in-flight request (typically ~50 ms; never more than the 25 s timeout) under the existing refresh spinner,
   instead of stacking a second aggregate on a slow database.
2. **Coalesce:** a request whose key matches the in-flight or the queued request joins it; a queued entry takes the
   strongest mode of its joiners (manual > initial > auto).
3. **Bounded queue:** at most one queued request per channel; a newer one replaces the older, which resolves
   `superseded` without touching the network. Order: standings before wins.
4. **Cooldown, checked twice:** after a failure the endpoint is blocked until `now + delay`. `initial` / `auto` runs are
   refused during a cooldown **when requested and again right before a queued run starts** — an in-flight `PT503`
   plus a queued period switch is exactly one RPC. A success clears the failure count.
5. **Automatic spacing:** an `auto` run starts no sooner than 15 s after the endpoint's last start of **any** mode and
   no sooner than `max(15 s, 2 × last response time)` after the last response — a 20 s response pushes the next
   automatic request to 40 s after it returned.
6. **Manual (D-4):** accepted no sooner than 30 s after the endpoint's last request started **and** 15 s after it
   returned (so a click can never overlap a timed-out query that may still be running on the server). It may bypass an
   `error` / `timeout` backoff (a person asked), but **never a `maintenance` or `busy` hold** — the server's hints say
   "Avoid repeated retries" / "Retry after the client cooldown"; during those holds the UI shows the next automatic
   check instead of an active Retry.
7. **Timeout:** the gate races `load()` against its own 25 s timer and aborts; the lane is freed at 25 s even if a
   sub-read never settles, and the result is classified from the gate's flag, not the error shape.
8. **Results:** `ok` · `failed {kind, retryAt}` · `blocked {reason: "cooldown", kind, retryAt}` ·
   `blocked {reason: "throttled", availableAt}` · `superseded`.

(A prototype of this module and 12 unit tests already pass in the session scratchpad; it is not in the repository.)

### 4.2 Result → state rules (hook and widget)

| Result | Loading flags | Status / `loadError` | Snapshot on screen |
|---|---|---|---|
| `ok` (newest generation, current scope) | settled | `ok`, `lastUpdatedAt = now`; retry timer cancelled | replaced, **tagged with its scope** |
| `failed` | settled | kind + next check; `loadError` set | kept **only if its scope tag equals the current scope**; otherwise cleared → no-snapshot panel |
| `blocked: cooldown` | settled | same as `failed` (e.g. remount during the pause → maintenance panel, **0 requests**) | same as `failed` |
| `blocked: throttled` | settled | unchanged; the Retry control shows when it re-enables | unchanged |
| `superseded` | settled only if still the newest generation | unchanged | unchanged |

"No agents on the board" / "No sales data yet" / "No wins yet" appear **only** after a successful read for the current
scope returned nothing.

**Group view (D-12):** a group failure no longer silently switches to "My Agency" (which during the pause is the
paused endpoint). The view stays on Group and shows the group's truthful error/stale state with Retry; the user can
switch to My Agency themselves. Group sub-reads (premium, 7-day wins) that fail now fail the group load instead of
rendering "$0" / "0".

### 4.3 `useLeaderboardData` (Leaderboard page and TV mode share one instance)

- **Identity & isolation:** `identityKey = ${user.id}:${profile.organization_id}` — the real auth user (what the RPC
  checks as `auth.uid()`) plus the effective organization. View As keeps the real `user` and is forced into the same
  organization, so it does not reset. On an identity change (in a layout effect, before paint) the hook synchronously
  clears `agentsRef` and resets agents, wins, `loadError`, both statuses, `initialLoading = true`,
  `filterRefreshing`, `hasLoadedOnceRef`, `latestWinIdRef`, the rank-snapshot refs, dirty flags and every scheduler
  timer, bumps both generations and releases its queued work. The realtime channel stays keyed and filtered by
  `organization_id`, but **binds only `wins` INSERTs** (D-2): the `calls` binding is removed (it shares the org-wide
  `calls` stream the dialer relies on, costs one authorization check per open leaderboard tab per call, and an Agent
  only receives their own calls anyway) and the `appointments` binding is removed (the table is not in the realtime
  publication, so it never fired). Standings changes arrive through the 30 s poll.
- **Scope-tagged snapshots:** standings are tagged `identity | view | group | period`; wins `identity | view | group`
  (wins are not period-scoped). The stale strip appears only when the tag matches the selection; a failed or blocked
  switch clears the rows (so CSV export and TV totals can never pair old numbers with a new label).
- **Stale-response protection:** `fetchGenerationRef` (newest only) plus the scope check; the wins feed gets the same
  (`winsGenerationRef` + scope check). The group load (RPC → premium → 7-day wins) is one gated unit.
- **Metric switching:** `changeMetric` untouched — zero requests (RPC or table), synchronous re-rank.
- **No double mount fetch:** fetches depend on the *selected group id* instead of the `agencyGroup` object, so group
  info arriving after mount no longer re-sends the org request.
- **Effects split** so tab switches never touch realtime: (a) realtime channel effect keyed on organization/identity,
  calling refs; (b) one scheduler effect owning the poll interval (only while visible; idempotent start), trailing and
  retry timers, and `visibilitychange` / `online` / `offline` listeners; (c) scheduler timers in their own refs,
  outside `clearAllSequenceTimers`, so a metric or period switch never cancels a scheduled re-check. All cleared on
  unmount and identity change.
- **One automatic trigger path** `requestAutoRefresh()`: only when visible and online; inside a cooldown it arms one
  retry timer at `retryAt` instead; otherwise the gate's spacing decides and one trailing timer fires at
  `autoAvailableAt`. Sources: the 30 s poll, a `wins` INSERT, becoming visible / online again (only if something
  changed or the data is older than one poll), and the retry timer. A tab that mounts hidden defers its first load
  until shown.
- **Recent Wins (D-6):** fetched through the same gate **after** the standings commit for the current scope (so a group
  query never uses the org roster), then on the automatic cadence **whenever standings are on screen** (even if a
  standings refresh failed), and on a `wins` INSERT with `notBefore = event time`. The win flash/spotlight runs only if
  the new win is in the committed list and the viewer is unchanged. Nothing is fetched for Recent Wins while no
  standings are displayed. A failed read keeps the previous list (same scope only).
- **Return value:** existing fields kept; `standingsStatus { kind: "ok"|"maintenance"|"busy"|"error", lastUpdatedAt,
  nextCheckAt, manualAvailableAt, offline }`, `winsStatus { kind: "loading"|"ok"|"error", lastUpdatedAt }`;
  `loadError` kept (non-empty whenever standings are not ok) for #23 compatibility; `retry()` is the bounded manual
  run; `fetchData()` keeps working for tests as an unthrottled `initial` run.

### 4.4 Status copy (one pure table: `src/lib/leaderboardStatusCopy.ts`)

| State | Page / TV (full) | Page / TV (strip over a snapshot) | Dashboard widget |
|---|---|---|---|
| maintenance | **"Standings are paused for maintenance."** "We'll check again automatically at 3:47 PM." (no active Retry during the hold) | "Standings are paused for maintenance — showing results from 3:42 PM." | "Standings are paused for maintenance. You can check again at 3:47 PM." / "…showing results from 3:42 PM." |
| busy | "Standings are busy right now." "Retrying at 3:43 PM." | "Standings are busy — showing results from 3:42 PM." | same, without a retry time |
| error | "Couldn't load the leaderboard." "We'll try again automatically at 3:43 PM." | "Couldn't refresh standings — showing results from 3:42 PM." | "Couldn't load standings" / "Refresh failed — showing results from 3:42 PM." |
| offline | "You're offline — standings will refresh when you reconnect." | same idea | — |
| loading | skeleton (page) / "Loading standings…" (TV) | — | skeleton only when nothing is on screen |

- A "next check" time is shown **only while a timer is actually armed and in the future**; the Dashboard never promises
  an automatic check (it has none).
- Zero-activity copy is qualified when stale: "No activity as of 3:42 PM" (page), "No sales recorded as of 3:42 PM"
  (widget); it is suppressed on the full error panels.
- Times: page and widget use the viewer's browser clock with the agency's 12/24 h preference where available; TV uses
  the same agency timezone as its clock.
- **Accessibility:** status copy sits in `role="status"` / `aria-live="polite"`; a Retry that is not yet allowed uses
  `aria-disabled="true"`, stays focusable, does nothing on click, and is described by visible text "Retry available at
  3:43 PM" (`aria-describedby`); Tailwind `aria-disabled:` styles. One one-shot timer re-enables it (no ticking).

### 4.5 Leaderboard page (`Leaderboard.tsx`) and `LeaderboardErrorBanner`

`LeaderboardErrorBanner` renders the full panel and the strip from `standingsStatus` + the table above (headline stays
the hook's `loadError`, so existing callers and tests keep their text). The page passes `standingsStatus`, `winsStatus`,
`initialLoading` and `retry` through; its own growth is a few lines of props.

### 4.6 TV mode (`TVMode.tsx` + new `TVStandingsNotice.tsx`) — D-8

New optional props `standingsStatus`, `winsStatus`, `loading`, `onRetry`:
- **Nothing loaded + not ok (or still loading):** toolbar kept (clock, settings, exit). The podium, table, deep-rank
  panel, totals and Recent Wins are replaced by `TVStandingsNotice` — large TV-styled copy from §4.4 **plus the three
  period buttons**, so a TV user can switch period without leaving TV. No zero totals.
- **Snapshot + not ok:** a compact notice strip at the top of `<main>`.
- **"Live" wording only when live:** the Activity icon + "Live Feed", "Live Ranking: {metric}" (→ "Ranking: {metric}")
  and the footer "LIVE NEWS FEED" (→ "NEWS FEED") follow `standingsStatus`.
- **Ticker:** "No wins yet — get dialing!" only after a successful empty wins read; when wins aren't loaded or failed,
  the custom banner if set, otherwise neutral status copy ("Standings paused — last update 3:42 PM" / "Recent wins
  unavailable").
- TV's Recent Wins panel receives `winsStatus`. Auto-rotation still only re-ranks cached rows. TVMode is already 774
  lines (pre-existing exception to §7); new UI goes into `TVStandingsNotice.tsx` and the copy table, keeping TVMode's
  growth to prop wiring and a few conditionals. No inline styles in new UI.

### 4.7 Recent Wins (`RecentWinsPanel.tsx`)

New optional `status` (`loading` | `ok` | `error`) and `lastUpdatedAt`: `loading` → skeleton rows (default and TV
variants); `error` with no list → "Recent wins are unavailable right now."; `error` over a list → the list plus
"Couldn't refresh — showing wins as of 3:42 PM."; "No wins yet" only for `ok` + empty. Without the prop it behaves as
today.

### 4.8 Dashboard widget (`LeaderboardWidget.tsx` + new `useLeaderboardWidgetStandings.ts`)

- Data/gate logic moves into `useLeaderboardWidgetStandings` (the widget file shrinks below 200 lines; presentation
  D-1…D-6 unchanged). Identity `${userId}:${organizationId}` with a new `organizationId` prop from the Dashboard.
  Endpoints `org_standings` / `group_standings`; snapshot tagged with view + group. Like the hook, it depends on the
  selected group id rather than the `agencyGroup` object, so group info arriving after mount no longer sends a second
  org request.
- **No polling and no automatic retry timer.** Mount / view toggle → `initial`; Retry and the Dashboard Refresh
  (`refreshSignal` prop) → `manual`. The mount-time `refreshSignal` is remembered, so a remount (edit-mode toggle,
  hide/restore) never counts as a click.
- The snapshot stays on screen during a manual refresh (no skeleton flash). If a manual run is throttled, the widget
  says "Standings can refresh again at 3:43 PM".
- An identity change clears the snapshot; a view switch whose load fails shows that view's error, never the other
  view's rows (Group rows never appear under "My Agency").

### 4.9 Dashboard refresh (`Dashboard.tsx`, `useDashboardStats.ts`, new `DashboardRefreshButton.tsx`) — D-7

- `useDashboardStats`: remove the 120 s `setInterval`. Data still loads on mount and on period / perspective change. A
  request-id guard covers `setData`, `setLoading` and errors, so an older response can neither overwrite a newer
  selection nor clear its loading state. If **any** stat query returns an error, the previous values are kept (never
  replaced with zeros). `refresh()` returns a promise that settles with the newest request.
- **One control** in the Dashboard controls row: "Refresh" (accessible name "Refresh dashboard"). One click refreshes
  the stat cards and sends one `refreshSignal` increment to **every Dashboard widget** (D-7 as approved): Callbacks,
  Schedule, Goal Progress, Leaderboard (one bounded manual run through the gate), Missed Calls and Anniversaries.
  Disabled (`aria-disabled`, focusable) while the stat refresh runs, for 30 s after the Dashboard mounts, and for 30 s
  after each refresh settles; its timer is cleared on unmount. It shows "Refreshing…" while running and does not claim
  "Updated" (the Dashboard cannot confirm every widget succeeded).
- Each of the five other widgets gains an optional `refreshSignal` prop in its existing load effect (a remount still
  loads once, exactly as today), a cancellation guard so an older load can never commit after a newer one, and — where
  the widget has no error state of its own — a failed **refresh** keeps the rows already on screen instead of replacing
  them with an empty list or zeros (on first load nothing was on screen, so first-load behaviour is unchanged).
  Missed Calls and Anniversaries also clear their list when a refresh returns nothing (today they would keep stale rows).
  Callbacks keeps its existing explicit error state.

### 4.10 Resulting request bounds (per browser tab)

| Situation | `main` today | After |
|---|---|---|
| Leaderboard/TV visible, healthy | ~15 standings + ~15 wins reads/min, plus up to ~1/s realtime-triggered refreshes (Admins); unbounded overlap | ≤ 4 standings requests/min (30 s poll, ≥ 15 s spacing, stretched when slow); wins on the same cadence; **≤ 1 request in flight** |
| Leaderboard/TV **hidden** | realtime-triggered refreshes continue | **0** (only the `wins` subscription stays open) |
| Pause active (`PT503`) | 15 standings + 15 wins reads/min, indefinitely | **1 standings request per ~5 min per viewer** (manual checks cannot shorten the hold); **0** wins reads while nothing is displayed |
| Dashboard open | 9 stat queries every 2 min (visible or hidden) + widget on mount | widget + stats on mount only; manual Refresh ≤ 1 per 30 s |

---

## §5. Exact files to touch

**New**
1. `src/lib/leaderboardRequestGate.ts` — classification, backoff, poll interval, gate, viewer registry.
2. `src/lib/leaderboardStatusCopy.ts` — pure status/ticker copy and time formatting.
3. `src/lib/__tests__/leaderboardRequestGate.test.ts` — gate + copy unit tests.
4. `src/hooks/useLeaderboardWidgetStandings.ts` — the Dashboard widget's data/gate logic (extracted).
5. `src/components/leaderboard/TVStandingsNotice.tsx` — TV notice/strip with period buttons.
6. `src/components/dashboard/DashboardRefreshButton.tsx` — the bounded Refresh control.
7. `src/components/leaderboard/__tests__/leaderboardStatusSurfaces.test.tsx` — banner, TV and Recent Wins states.
8. `src/components/dashboard/__tests__/dashboardRefresh.test.tsx` — Refresh bounds and `useDashboardStats`.

**Edited**
9. `src/hooks/useLeaderboardData.ts`
10. `src/hooks/__tests__/useLeaderboardData.test.tsx`
11. `src/pages/Leaderboard.tsx`
12. `src/pages/__tests__/leaderboardPage.test.tsx`
13. `src/components/leaderboard/LeaderboardErrorBanner.tsx`
14. `src/components/leaderboard/RecentWinsPanel.tsx`
15. `src/components/leaderboard/TVMode.tsx` (props, notice/strip placement, live labels, ticker text)
16. `src/components/leaderboard/leaderboardPremium.ts` (optional `signal`; surface read errors instead of `data || []`)
17. `src/components/dashboard/widgets/LeaderboardWidget.tsx`
18. `src/components/dashboard/__tests__/leaderboardWidget.test.tsx`
19. `src/pages/Dashboard.tsx` (Refresh control, `refreshSignal` / `organizationId` props only)
19a. `src/components/dashboard/widgets/CallbacksWidget.tsx`, `AppointmentsWidget.tsx`, `GoalProgressWidget.tsx`,
     `MissedCallsWidget.tsx`, `AnniversariesWidget.tsx` — `refreshSignal` prop + guard only (D-7 as approved)
20. `src/hooks/useDashboardStats.ts` (remove interval; request-id guard; keep values on error)
21. `AGENT_RULES.md` — amend invariant #23's frontend contract (D-9; Doc Update Rule §9)
22. `implementation_plan.md` (this file) and `WORK_LOG.md` (newest-first entry)

**Not touched:** every `supabase/**` file, `src/integrations/supabase/types.ts`, `package.json` / lockfile, CI, Vercel
config, `TwilioContext`, dialer files, PR #381/#382/#383 branches.

---

## §6. Decisions for Chris (recommendation first)

| ID | Decision | Recommendation | Alternative |
|---|---|---|---|
| **D-1** | Poll cadence | **30 s** default; env override clamped to 30 s – 5 min; legacy 4 s rejected | 60 s default |
| **D-2** | Realtime `calls` / `appointments` triggers | **Remove both bindings; keep the `wins` binding (celebrations); rely on the 30 s visible-only poll** | Keep them behind the ≥ 15 s throttle |
| **D-3** | Backoff numbers | **Maintenance 5 min ±10 %; busy 15 s→2 min; error/timeout 30 s→5 min ±20 %; 25 s timeout** | Tune |
| **D-4** | Manual Retry / Refresh | **Accepted ≥ 30 s after the last request started and ≥ 15 s after it returned; may bypass an error/timeout backoff but never a `maintenance` or `busy` hold (the UI shows the next automatic check instead)** | Let manual runs bypass every hold |
| **D-5** | Where backoff state lives | **Shared per-viewer gate (metadata only) so maintenance/backoff survive Dashboard ↔ Leaderboard ↔ TV navigation.** No data cache, so each remount (navigation, Dashboard edit-mode toggle) outside a hold still sends one request — accepted as human-paced | Per component; or add a ≤ 10 s per-viewer success cache (#383 had one) |
| **D-6** | Recent Wins | **After standings, same gate and cadence while standings are on screen; own truthful loading/error state** | Keep the parallel fetch at mount |
| **D-7** | Dashboard Refresh scope | ~~Stat cards + Leaderboard widget~~ → **APPROVED: every Dashboard widget** (touches 5 more widget files) | Stat cards + Leaderboard widget only |
| **D-8** | TV with nothing loaded | **Full notice with period buttons replacing podium/table/totals/wins; "live" wording only when live** | Strip only |
| **D-9** | AGENT_RULES #23 amendment (**required** by the Doc Update Rule §9) | **Wording as in §4 (frontend facts only):** single-flight per viewer, 30 s visible-only poll, only `wins` realtime, `PT503` = maintenance hold (PostgREST maps `PTxyz` → HTTP xyz; postgrest-js 2.98 has no auto-retry and reports aborts as `code: ""`), scope-tagged truthful states, no Dashboard auto-refresh | Different wording |
| **D-10** | PR #383 | **This branch supersedes #383's frontend (commit `6ee612ad` and its gate `src/lib/leaderboard-request-gate.ts`); #383 stays open and untouched; if the backend guard is wanted later it is re-cut on a backend-only branch for its own approval, so a second gate never lands** | Build on #383 instead |
| **D-11** | Backoff across full page reloads / new tabs | **Memory only** (a reload during the pause sends one request — human/kiosk-paced) | Persist `{blockedUntil, kind}` per viewer in `sessionStorage` |
| **D-12** | Group failure behaviour | **Stay on Group with a truthful error/stale state (no silent switch to the paused org view); failing group sub-reads fail the load instead of showing $0/0** | Keep today's silent fallback to My Agency |

---

## §7. Verification plan

**Baseline on clean `main` @ `62684da`, captured before any edit (scratch, not committed):**
`npx tsc --noEmit` exit 0 (vacuous: `"files": []`, AGENT_RULES #35); `npx tsc -p tsconfig.app.json --noEmit` exit 2
with **91 errors**; targeted ESLint of the 11 existing files to edit: clean; `npm run build`: OK; full `npx vitest run`
(no `.env`): **3264 tests — 3251 passed / 1 failed / 12 skipped; 13 failed suites in 12 files** (11 fail to load with
"supabaseUrl is required", plus `recordingRetentionVoicemail.test.ts` "…byte-identical to deployed v29"). This matches
the 2026-09-24 WORK_LOG record.

**After implementation:**
1. Focused suites (gate, hook, page, widget, status surfaces, Dashboard refresh), each run several times.
2. Required coverage: coalescing (20 simultaneous refreshes → one request, ported from #383's gate scenarios);
   one-in-flight; bounded queue / `superseded`; per-endpoint cooldown checked at request
   and at start (in-flight `PT503` + queued switch = one RPC); `PT503` hold with **no network** while blocked;
   automatic spacing incl. slow responses; manual bounds (a manual run during a `PT503` or `PT429` hold calls `load()`
   zero times); a superseded queued context makes zero network calls; 25 s timeout frees the lane even if `load()` never settles;
   poll cadence + env clamp; hidden/offline suppression of poll, realtime and retry timers and resume on return;
   identity change clears data before paint and never shows another viewer's rows; scope-tagged snapshots (period /
   view switch during a hold never shows the old rows); newest-only commits for standings **and** wins; metric switch
   = zero requests; `agencyGroup` null → object = one org RPC; realtime `subscribe` count stays 1 across visibility
   changes, failures and metric switches, and the channel binds only `wins`; unmount with queued wins = no request, no timers; truthful copy for every
   state in §4.4 (never zeros, never "No wins yet" / "No agents on the board" on failure or while loading, never
   "check your connection" for maintenance, "live" wording only when live); TV notice keeps period buttons; accessible
   disabled Retry; Dashboard has no interval, Refresh is bounded, remount never counts as a click, stat errors keep
   previous values.
3. Existing pinned behaviour kept. Harness changes: mocks gain `.abortSignal()` on RPC and table builders;
   `resetLeaderboardRequestGates()` in every leaderboard suite's `beforeEach`; the clock is controlled with
   `vi.useFakeTimers({ toFake: ["Date"] })` / `vi.setSystemTime` (RTL `waitFor` keeps working); the widget suite's strict
   console-error filter stays. Tests **restated with the same intent**:

   | Existing test | Why it changes | Restated assertion |
   |---|---|---|
   | hook: "discards an older in-flight response that resolves after a newer one" | requests no longer overlap | two queued runs: the older is `superseded`/discarded; only the newest commits |
   | hook: "a silent poll that supersedes the visible INITIAL fetch settles initialLoading…" | same key now **joins** the in-flight request | the joined silent run settles `initialLoading`/`filterRefreshing`; one RPC; nothing can resurrect loading |
   | hook: "a silent poll that supersedes a visible FILTER refresh settles filterRefreshing" | serialization | the newest run settles `filterRefreshing`; the superseded run cannot touch it |
   | hook: "a period switch mid-flight discards the old period's late response" | the switch waits for the in-flight request | the week request starts only after today's settles; today's data never commits under This Week |
   | hook: "a superseded stale response can never restore the previous metric's ordering" | overlap mechanics | same guarantee via serialized runs |
   | hook: "retry() clears the error and reloads standings" | 30 s manual spacing | retry before 30 s sends nothing; after 30 s it reloads and clears the error |
   | widget: "Retry recovers", "keeps the last ranked snapshot behind the stale note", "keeps the stale note (with a working Retry)…" | 30 s spacing; a `userId` change is now an identity reset | re-fetch via `refreshSignal`/Retry after advancing 30 s; the snapshot survives a failed **same-viewer** refresh; zero-sales copy reads "as of h:mm" when stale |
   | widget: three "stale-response protection" tests (two pending at once) | serialization + identity reset | queued/superseded runs never commit; an identity change clears the snapshot |
   | widget: "falls back to org standings when the group RPC fails, and resets the toggle…" | D-12 | Group stays selected and shows its truthful error; no org RPC is sent on its behalf; Retry after 30 s requests the group again |
   | widget: "hides group org names when a kept group snapshot is shown under My Agency…" | that is the mismatched-scope case | My Agency with a failing org load shows the org error state, never Group rows |
   | page: `baseHookState` | new hook fields | adds `standingsStatus` / `winsStatus` defaults |

4. `npx tsc --noEmit` and **`npx tsc -p tsconfig.app.json --noEmit`** (the real check) — error set identical to the
   baseline; zero new errors.
5. Targeted ESLint on every touched file (`--max-warnings 0` for new files).
6. `npm run build`.
7. Full `npx vitest run`, compared file-by-file with the `main` baseline.
8. Independent adversarial review of the diff before commit.

No browser/preview smoke test against a hosted backend is planned or claimed (a preview may point at production).

---

## §8. Explicit non-actions

No Supabase MCP call (read or write), no `apply_migration`, no replay/rollback/edit of `20260923224254`, no un-pause,
no RLS/grant/RPC/Edge Function change, no production data access, no Vercel action, no merge, no push to `main`, no
change to PR #381/#382/#383. Pushing this branch may trigger Vercel's automatic **preview** build; that is not a
production deployment.

---

## §9. Risks and rollback

- **Staler standings:** updates within ~30 s instead of ~4 s (win celebrations still fire from the `wins` INSERT).
  Accepted trade-off for load safety.
- **Filter switches can wait** behind an in-flight request (normally ~50 ms; ≤ 25 s when the database is slow).
- **Shared gate state:** metadata only, keyed by viewer, bounded, never evicted while busy.
- **Group behaviour change (D-12)** and **test churn** as listed in §7.3.
- **Known limitation:** aborting a request frees the browser but cannot cancel the database query; the serialize rule
  and backoff bound the server cost instead.
- **Rollback:** revert this branch's commits; no data or schema is involved.

---

## §10. Plan history

- This file on `main` @ `62684da` held the Team / Open Pool lead-details plan (rev 1–7 and §11); @ `f78140d` the
  Dashboard Leaderboard widget plan. Both remain in git history.
- The incident's own records (containment note, approved emergency scope, #383 recovery plan) live on the unmerged
  branches of PR #382 / #383 under `docs/incidents/2026-09-23-*` and are not copied here.

---

## §11. Pre-approval design review (2026-09-25)

Four independent read-only reviewers critiqued the first draft against the code. Findings adopted above:
- **Concurrency:** coalescing key must exclude `p_end`; cooldown re-checked when a queued run starts; spacing measured
  from any start and stretched by response time; typed `blocked` reasons; timeout owned by the gate; owner release;
  never evict a busy gate.
- **React lifecycle:** result → state table; identity reset list and before-paint reset; scope-tagged snapshots; split
  effects so visibility/failures never re-subscribe realtime; scheduler timers outside `clearAllSequenceTimers`; the
  realtime win handler re-checks viewer and only celebrates committed wins; `agencyGroup` double fetch; test harness
  and the explicit list of restated tests.
- **Truthful UX:** mismatched-scope snapshots; TV ticker / "LIVE" labels / period buttons; Recent Wins loading state and
  scope; group fallback to the paused endpoint and $0 sub-reads (D-12); Dashboard Refresh naming, throttled first
  click and error-to-zero stats; accessible disabled Retry; only-armed "next check" times; stale zero-activity copy;
  component-size extractions.
- **Scope/safety:** manual runs must not bypass `maintenance` / `busy` holds (D-4 changed); remove the `calls` /
  `appointments` realtime bindings (D-2 changed); `leaderboardPremium.ts` added to the file list with error
  propagation; the #23 amendment is required, not optional; record #383's frontend as superseded; the widget's own
  `agencyGroup` double fetch; TV footer/ticker. No backend, secret, service-role, RLS or telephony exposure was found
  in the plan.
- The adversarial verification pass run on the findings confirmed every finding it checked (none refuted).

---

## §12. As built (2026-09-25, rev 1.1 approved scope) — NOT merged, NOT deployed

Implemented on `claude/agentflow-leaderboard-recovery-uney6j` exactly as §4 describes, frontend only. Deviations from
the §5 file list, all small and in scope:
- **`src/hooks/useTimeReached.ts` (new, 15 lines):** the one-shot "has this time passed" hook used by the Retry and
  Refresh controls. Kept out of `LeaderboardErrorBanner.tsx` so that file exports only components (fast refresh).
- **`src/pages/__tests__/dashboardRefreshWiring.test.tsx` (new):** proves one accepted Refresh click signals every
  widget; it stubs the widget modules, so it cannot share a file with the real-widget tests.
- `LeaderboardRetryButton` is a named export of `LeaderboardErrorBanner.tsx` (reused by TV and the widget). Retry and
  Refresh check the clock at click time as well as through their re-enable timer.
- **Mounted guards** in both hooks: after unmount nothing commits and nothing new is requested (found while writing
  the unmount test).
- The Dashboard Refresh button's accessible name is "Refresh dashboard"; it never claims "Updated".
- One **pre-existing** type error (`Win` → `WinPremiumRow` in the wins premium mapping) disappeared because that code
  moved into `loadRecentWins`; the app typecheck went from 91 to 90 errors with no new error.

Sizes: `TVMode.tsx` 774 → 834 lines, `RecentWinsPanel.tsx` 245 → 269, `Leaderboard.tsx` 252 → 281 (all already over
the §7 guideline before this work); `LeaderboardWidget.tsx` 235 → 143 (its logic moved into
`useLeaderboardWidgetStandings`). New components are all under 200 lines and Tailwind-only.

### §12.1 Post-implementation adversarial review (2026-09-25) — all confirmed findings fixed

Four independent reviewers (gate/scheduling, React state, truthful UI, regressions/scope) read the implemented diff;
a skeptic verified each finding against the code. Confirmed findings and their fixes (each now pinned by a test that
fails without the fix — see the WORK_LOG mutation table):
1. **A Retry joining a queued period switch** made the queued job "manual", so the spacing rule refused it and the old
   period's rows stayed under the new label. The gate now keeps every joiner's mode and runs the job if any of them is
   allowed; a deferred load of a new selection stays in the loading state (never "showing results from" old rows).
2. **A tab opened in the background during a hold** stayed on the skeleton for the whole hold. The first shown/online
   check now settles into the hold's state (no request).
3. **The widget showed the other view's rows while a view switch loaded.** It now shows the skeleton; a manual
   refresh of the same view still keeps its snapshot.
4. **Offline tabs kept "Live" wording.** Offline is now "not live" on the page and TV, with "Standings are not
   updating … You're offline — standings will refresh when you reconnect." and no Retry that cannot succeed.
5. **Realtime wins skipped the spacing rule** (20 INSERTs → 20 reads). They are now automatic runs with one trailing
   read for a burst; the celebration fires when ANY committed list contains the win (it was dropped when two reads
   joined).
6. **Recent Wins stopped during a standings hold** even with standings on screen. They keep their own spaced cadence;
   a standings run that sent nothing (a refused manual Retry) no longer triggers a wins read.
7. **The widget ran on a second gate while the organization id was unknown.** It now waits for both ids.
8. **The promised "next check" could be earlier than the real one** after a slow or timed-out answer. It is now the
   time the gate will really accept the automatic run.
9. **The TV ticker could say "Loading recent wins…" forever** (standings failed, or an empty roster). The ticker shows
   neutral status copy, and an empty roster still loads its org wins.
10. **A TV period switch kept "Live" on the previous period's rows.** TV now shows "Loading standings for this period…"
    and drops the live wording until the new period commits.
11. **Accessibility:** the Recent Wins skeleton is a `role="status"` region with screen-reader text; the Refresh
    button's accessible name follows its visible state ("Refresh dashboard" / "Refreshing… dashboard", `aria-busy`).
12. **Stats:** my first version zeroed every card on a first-load failure of any query (including two queries no card
    displays). A first load or a switch now behaves exactly as on `main`; only a failed Refresh of the same selection
    keeps the values on screen, and only the displayed queries count.

### §12.2 Second adversarial review round (2026-09-25, on the code after §12.1)

Four reviewers ran again on the updated diff, with finders repeating until two rounds found nothing new; a skeptic
checked each finding against the current tree. Seven findings: six are fixed, and one is recorded as a known
limitation. Each fix has a test that fails without it.
1. **(major) Switching Today → Week → Today while Today was in flight** left the abandoned Week request queued. It
   still ran after Today settled, which is one extra aggregate RPC. If it failed, its hold never reached the status,
   so the page and TV said "Live" during a maintenance hold for up to 5 minutes. Fixes:
   - A request that joins the in-flight job now drops the queued job on the same channel when only this viewer
     wants it and its key differs (`dropQueued`). Jobs another consumer also wants are kept.
   - A poll tick that meets a hold always settles the status into that hold.
2. **(minor) A realtime win queued behind a slow Recent Wins read** was refused as too soon and then dropped. The
   win showed up only at the next poll. The event is now kept and read again as soon as the gate allows it
   (`onThrottled`).
3. **(minor) A Recent Wins timer set while the tab was visible** could send a read after the tab was hidden. Hiding
   the tab now clears that timer. When the tab is shown again, the catch-up refresh reads the feed.
4. **(minor) Group view:** a delayed realtime read after the standings were cleared recorded an empty "ok" wins
   list, so TV could say "No wins yet". A Recent Wins read without an explicit roster now runs only while the
   current selection's standings are on screen.
5. **(minor) The snapshot tag had no period start.** After midnight, or a week or month boundary, a failed refresh
   kept yesterday's "Today" rows, labelled only with a time. The tag now includes the period start.
6. **(minor) A deferred load of a new selection** could leave the spinner on and show old times after an early
   manual Retry. It now settles, and the times are correct.
7. **(minor) Known limitation, not changed:** the Dashboard Refresh button's 30 s window starts when the button
   mounts, not when the Leaderboard widget's gate last ran. The widget shares that gate with the Leaderboard page, so
   the gate can refuse the first accepted click, for example right after a visit to the Leaderboard page.
   - When it refuses, the widget says "Standings can refresh again at h:mm", in its empty-roster state as well.
   - The stat cards and the other five widgets still refresh, and nothing extra is sent.
   - Tying the button to the gate would couple the whole Dashboard to the leaderboard gate for one widget, so it
     is left for Chris to decide.

**After the final mutation run:** the separate "nothing has loaded yet" branch of the hold handling had become
equivalent to the general branch, and its mutation survived for that reason. It was removed: a poll tick that meets
a hold now settles every tab the same way, with no request. Its mutation now targets the general branch and is
caught. One test was also found to pass because of the gate's spacing rather than the rule it names; its clock now
moves past the spacing, and it is caught.

**Mutation proof (final tree):** 42 mutations, each re-breaking one guard on an isolated copy. The repo was never
mutated, and files were restored with a sha256 check.
- 39 are caught.
- The 3 that survive are each one of two layered guards: unmount (M10), parallel Recent Wins at mount (M11) and
  realtime spacing (M22). Removing both guards of each pair (M10b, M11b, M22b) is caught.

---

## §13. Rev 1.2 corrections (2026-09-25, requested by Chris within the approved recovery scope)

Recorded before any edit. Frontend only: no migration, RPC, RLS, grant, Edge Function, Supabase MCP call, production
read or write, Vercel action, merge, push to `main`, or change to PRs #382/#383. **The production pause
(`20260923224254`) stays active.** Metric definitions, query shapes, `organization_id`/RLS boundaries and
`.maybeSingle()` usage are unchanged; no form or modal is added (so no new Zod schema); Tailwind theme tokens only.

### 13.1 What is wrong today (verified in the code at `68810757`)

1. **Dashboard refresh is not coordinated.** `refreshDashboard` awaits only `refreshStats()`. Each widget reloads from
   its own `refreshSignal` effect, and nothing waits for it. The Refresh button therefore re-enables before the widget
   work ends, and nothing stops overlap:
   - A signal that arrives while a widget's load is still running starts a second load for the same data (the
     `cancelled` flag drops the old result but not its request).
   - A perspective or period switch during a load does the same.
   - The edit-mode toggle remounts every widget, and each remount starts its own load.
2. **Some dispatch paths skip the visibility and connectivity check.**
   - `fetchData` chains the post-standings Recent Wins read even when the tab was hidden (or went offline) while
     standings were in flight.
   - The gate starts a queued job without re-checking the tab.
   - The page and TV defer only a *hidden* mount: an *offline* mount sends its request, and the widget and every
     Dashboard section load at mount whether hidden or offline.
3. **Failure feedback is missing or misleading.**
   - `useDashboardStats` keeps same-selection numbers on a failed Refresh but shows no indication.
   - A first-load failure shows the valid-empty message in four widgets:
     - Schedule: "Your schedule is clear for today";
     - Goal Progress: "No goals configured";
     - Missed Calls: "All caught up!";
     - Anniversaries: "No policy anniversaries soon".
   - The same four keep rows on a failed Refresh, but silently.
   - Callbacks re-enters the skeleton on every Refresh, and a failed Refresh clears its rows.
   - Stat cards show "0" / "$0" when nothing is loaded.

### 13.2 Design

**A. Page activity (`src/lib/pageActivity.ts`, new).** `isPageActive()` = the tab is visible AND online.
`onPageActivityChange(listener)` subscribes to `visibilitychange`, `online` and `offline`.
`canAutoRefreshLeaderboard()` keeps its name and delegates to it.

**B. Dashboard sections (`src/lib/dashboardRefresh.ts`, new; pure TypeScript).**
- *Section lanes.* One lane per viewer and section (`${userId}|${section}`), in a module registry like the gate: it
  holds scheduling metadata and one promise, never rows beyond the promise.
  - **One load in flight per section.** A request for the same scope joins it, so a Refresh, a remount or a
    duplicate signal never starts a second load.
  - A different scope (perspective or period switch) replaces the one queued job. It aborts the in-flight load only
    when no other owner still wants it, and starts after that load settles, so the same section never has two
    requests on the wire.
  - **Activity is re-checked right before every dispatch, queued jobs included.** A hidden or offline page resolves
    `inactive` and sends nothing.
  - Each dispatched load gets an `AbortSignal` that fires at **25 s** (`DASHBOARD_SECTION_TIMEOUT_MS`, same as the
    leaderboard gate). The lane is freed only when the load really settles: a load that ignores the signal keeps its
    lane, and later requests join it rather than overlap it.
  - An owner that unmounts is released: its queued work is dropped unsent, and an in-flight load it alone wanted runs
    to its bound, so an immediate remount joins it.
- *Refresh tracker* (`DashboardRefreshTracker`, one per Dashboard mount). Every section reports, for each Refresh
  signal, a promise of its outcome:
  - `ok` / `failed`: work actually started, or joined work already running;
  - `deferred`: nothing sent (the leaderboard's gate spacing or hold);
  - `inactive`: nothing sent (offline);
  - `superseded` / `skipped`.

  `wait(signal, expectedSections, 20 s)` resolves when every expected section has reported and its work has settled,
  or at the bound (`DASHBOARD_REFRESH_WAIT_MS`), whichever comes first. The expected sections are the stat cards plus
  every visible widget at click time. **Leaderboard deferral resolves immediately**, so it never blocks the other
  sections.

**C. `useDashboardSection` (`src/hooks/useDashboardSection.ts`, new).** The React binding every non-leaderboard
section uses:
- a scope-tagged snapshot: data for another user, perspective or period is never exposed;
- `loading` (nothing for this scope yet), `refreshing` (a same-scope load running over data on screen), `failed` (the
  last attempt for this scope failed), `offline` (a load is waiting for connectivity), `updatedAt`, `complete`, and
  `reload()`;
- a Refresh signal (never the mount value, so a remount is not a click) runs one load through the lane and reports it
  to the tracker;
- when the page becomes visible and online again, a load that was deferred for this scope runs once.
- A load **throws** on a returned query error. It may attach a `fallback` value, used only when nothing for the scope is
  on screen. This keeps the stat cards' first-load behaviour (values as on `main`) while still flagging the failure.

**D. Section-level feedback (`src/components/dashboard/DashboardSectionNotice.tsx`, new; one copy table).**

| Data on screen | State | What the section shows |
|---|---|---|
| Yes | Failed | "Couldn't refresh — showing \<section> from h:mm." |
| Yes (stats fallback) | Failed | "Some stats couldn't be loaded — numbers shown may be incomplete." |
| Yes | Offline | "You're offline — showing \<section> from h:mm." |
| Yes | Refreshing | "Refreshing…" |
| No | Failed | A panel: "Couldn't load \<section>." and "Use Refresh to try again." It never shows the valid-empty message. |
| No | Offline | A panel: "You're offline. \<Section> will load when you reconnect." |

All states are `role="status"`; each widget keeps its existing empty-state copy for a successful empty read.
- **Callbacks** keeps its own first-load failure panel and its "Try again" button, now routed through the lane.
- **Stat cards** show the notice above the grid, and "—" instead of "0" / "$0" when nothing is loaded.

**E. Wiring.**
- **`useDashboardStats`:**
  - loads through `useDashboardSection` (section `stats`), with the same nine queries, the same bounds and `.abortSignal()`;
  - a displayed-query failure throws, with the `main`-equivalent values as fallback;
  - an undisplayed failure (leads, talk time) is still success;
  - it returns `{ data, loading, section }` and no `refresh`.
- **`Dashboard.tsx`:**
  - one tracker;
  - `refreshDashboard` bumps the signal and awaits `tracker.wait(signal, ["stats", ...visibleWidgets], 20 s)`;
  - passes `refreshTracker` to the stats hook and every widget.
- **The five widgets** (Callbacks, Schedule, Goal Progress, Missed Calls, Anniversaries):
  - their existing query bodies move, unchanged, into a `load(signal)` function (plus `.abortSignal()` where the query
    is local);
  - `dashboard-callbacks.ts`, the shared callback contract (#22), is **not** edited, so Callbacks loads are not
    abortable; its lane still prevents overlap;
  - the render code keeps its markup.
- **`DashboardRefreshButton`:** unchanged behaviour (30 s after opening and after each settle). `onRefresh` now resolves
  when the reported work settles or at the 20 s bound.

**F. Leaderboard (page, TV, gate, widget).**
- **Gate:**
  - new refusal `{ status: "blocked", reason: "inactive" }` when the page is hidden or offline;
  - it is checked when a run is requested AND again right before a queued job starts (all modes);
  - joining an in-flight request sends nothing and is unaffected.
- **`useLeaderboardData`:**
  - An offline mount defers, as a hidden mount already does, and loads when visible and online.
  - `fetchWins` re-checks activity before every dispatch; the post-standings read, realtime reads and catch-up reads all
    go through it. An inactive page marks the hook dirty, so the catch-up refresh on return reads the feed.
  - An `inactive` standings result for a **new** selection clears the other selection's rows and stays in its loading
    state. For the **same** selection it settles with nothing changed.
- **Page:**
  - offline with nothing loaded shows the offline banner ("Standings are not updating. You're offline — standings will
    load when you reconnect.") instead of an endless skeleton;
  - a switch still loading with no rows shows a board skeleton, never "No agents on the board".
- **TV:** the same. The notice shows the offline copy (no spinner) when offline, and a pending switch with no rows is a
  loading notice, not an empty podium.
- **Widget (`useLeaderboardWidgetStandings`):**
  - reports each Refresh to the tracker: gate spacing or a hold is `deferred`, resolved immediately;
  - an `inactive` refusal keeps the load pending and re-runs it once when the page is visible and online;
  - offline with nothing loaded shows the offline copy with no Retry; offline over a snapshot shows the stale strip with
    the time.

### 13.3 Exact files

**New**
1. `src/lib/pageActivity.ts`
2. `src/lib/dashboardRefresh.ts`
3. `src/hooks/useDashboardSection.ts`
4. `src/components/dashboard/DashboardSectionNotice.tsx`
5. `src/lib/__tests__/dashboardRefresh.test.ts` (lanes + tracker)
6. `src/components/dashboard/__tests__/dashboardSections.test.tsx` (widgets, stats and coordination regressions)

**Edited: application**
7. `src/lib/leaderboardRequestGate.ts`
8. `src/lib/leaderboardStatusCopy.ts`
9. `src/hooks/useLeaderboardData.ts`
10. `src/pages/Leaderboard.tsx`
11. `src/components/leaderboard/TVMode.tsx`
12. `src/hooks/useLeaderboardWidgetStandings.ts`
13. `src/components/dashboard/widgets/LeaderboardWidget.tsx`
14. `src/hooks/useDashboardStats.ts`
15. `src/components/dashboard/StatCards.tsx`
16. `src/pages/Dashboard.tsx`
17. `src/components/dashboard/DashboardRefreshButton.tsx` (contract comment)
18. `src/components/dashboard/widgets/AppointmentsWidget.tsx`
19. `src/components/dashboard/widgets/CallbacksWidget.tsx`
20. `src/components/dashboard/widgets/GoalProgressWidget.tsx`
21. `src/components/dashboard/widgets/MissedCallsWidget.tsx`
22. `src/components/dashboard/widgets/AnniversariesWidget.tsx`
22a. `src/components/leaderboard/leaderboardPremium.ts` — added by the §13.6 review (re-check before its follow-on reads)

**Edited: tests**
23. `src/lib/__tests__/leaderboardRequestGate.test.ts`
24. `src/hooks/__tests__/useLeaderboardData.test.tsx`
25. `src/pages/__tests__/leaderboardPage.test.tsx`
26. `src/components/dashboard/__tests__/leaderboardWidget.test.tsx`
27. `src/components/dashboard/__tests__/dashboardRefresh.test.tsx`
28. `src/pages/__tests__/dashboardRefreshWiring.test.tsx`
29. `src/components/leaderboard/__tests__/leaderboardStatusSurfaces.test.tsx` (if the TV notice copy changes)

**Edited: docs**
30. `AGENT_RULES.md`: #23 amendment (the corrections) and a one-line note in #22 (a failed same-scope Refresh keeps the
    complete previous page and total, with a stale note).
31. `implementation_plan.md`
32. `WORK_LOG.md`

**Not touched:**
- `src/lib/dashboard-callbacks.ts`, `DashboardDetailModal`
- every `supabase/**` file and the generated types
- `package.json` / lockfile, CI, Vercel config
- telephony and dialer files, and PRs #381/#382/#383

### 13.4 Regressions required by Chris (plus the ones the design needs)

1. **Standings resolving after the tab becomes hidden:**
   - no Recent Wins read is sent;
   - on return, the catch-up reads standings and then wins, once.
2. **Mounting offline:**
   - page/TV hook: no standings RPC and no wins read; the page shows the offline banner and TV the offline notice;
     `online` then loads once;
   - Dashboard sections and the Leaderboard widget: nothing sent, offline panels shown, one load each on reconnect.
3. **A widget still pending when another Refresh becomes eligible:**
   - the second Refresh starts no second load for it, and the Refresh wait stays bounded;
   - the other sections refresh, and the pending widget's result still lands.
   - The same guarantee applies to a switch, and to a remount (edit-mode toggle).
4. **A failed Refresh keeps data and shows feedback:** Schedule, stat cards, Callbacks, Goal Progress, Missed Calls,
   Anniversaries and the Leaderboard widget keep same-selection data and show the section-level note.
   - A first-load failure never shows the valid-empty message.
   - The leaderboard cooldown is a deferred section that does not block the others.

Verification follows §7: affected suites, the real app typecheck (`tsconfig.app.json`), targeted ESLint with warnings
treated as errors, build, and the full suite compared with `main` @ `62684da` and with this branch @ `68810757`.

### 13.5 As built (2026-09-25): design changes from the pre-implementation review

Four read-only reviewers critiqued §13 against the code, finders repeating until two rounds found nothing new, and a skeptic verified each finding. Of 22 findings, 13 were confirmed; all 13 are built in, and so are several of the refuted ones. What changed from §13.2 as written:

- **B (lanes):**
  - **Bound, with no stuck section.** At 25 s the lane reports the load `failed` to every waiter, even when the load ignores the abort (Callbacks' shared reads take no signal). That load keeps the lane until it really settles, and its late answer is discarded. Any request meanwhile gets `busy`: nothing is sent, and the section shows the failed note. Work queued behind it is refused the same way.
  - **Switches.** A load aborted because every owner left is *abandoned*. It ends `superseded`, never `failed`, and it is never joined: a request for its scope queues a fresh job behind it. An owner that returns to the in-flight scope drops its own queued detour unsent.
- **B/E (tracker).** The Refresh waits for the sections *registered* (mounted) when it is pressed, not for the layout's widget list. A section that unmounts meanwhile counts as `skipped`. The Leaderboard widget with no organization reports `skipped`.
- **C (hook).**
  - A per-run generation guard: only the newest run for the current scope changes state.
  - **Scopes include the period start:** local day for Schedule, month for Goal Progress, the selected period's start for stats. The load's bounds come from that same value, so after midnight a failed Refresh shows "Couldn't load …" rather than yesterday's rows.
- **C/D (stat cards).** No invented numbers:
  - A displayed value whose query failed is `null` and shows "—" with no trend arrow; the values that did load still show.
  - If all six displayed queries fail, there is no fallback: "Couldn't load stats. Use Refresh to try again."
  - A partial fallback says "Some stats couldn't be loaded — what's shown may be incomplete." and never "from h:mm".
- **D (section notice).**
  - One always-mounted `role="status"` region per section; "Refreshing…" is visual only, so six sections do not announce at once.
  - Callbacks' failure panel gains `role="status"`.
  - Every widget's valid-empty branch carries the notice, so a failed Refresh over an empty list says so.
- **Missed Calls:** a failed contact lookup is a failure (the #22 rule), never rows claiming "no linked contact record".
- **F (leaderboard).**
  - **Selection changes go through the gate.** The mount and selection effect never short-circuits: fetchData, through the gate's `inactive` refusal, is the only deferral, for mount and switch alike, whether hidden or offline.
  - **A deferred new selection:** on `inactive` it clears the other selection's rows, headline and times; a maintenance or busy hold on the endpoint stays shown. It enters its loading state explicitly, a silent run included. A standings commit that succeeds cancels a pending catch-up.
  - **Offline copy makes no promise:** "can't load / refresh until you reconnect". The TV ticker has its own offline line. While offline, a Recent Wins status still at loading is reported as unavailable.
  - **The widget:**
    - with nothing loaded for the view, a Refresh or a resume is a first load (`initial`);
    - offline is tracked live, so a background mount shown while offline says so;
    - an `inactive` new view resets the other view's headline.

Refuted and not built: a per-Dashboard snapshot store to survive edit-mode remounts. The skeptic judged it out of scope (D-5 accepts one load per remount; remounts during a load already join it). Also refuted and not built: separate "wins-only" catch-ups. The catch-up on return reading standings and then wins is intended, and the gate spaces it.

### 13.6 Post-implementation review (2026-09-25): all confirmed findings fixed

Four reviewers read the implemented diff (lanes/hook, Dashboard wiring, leaderboard, test quality); a skeptic
verified each finding, with throwaway probes when feasible. Of 12 findings, 9 were confirmed; with duplicates merged,
there were 4 defects. Each fix has a test that fails without it.

1. **Follow-on reads skipped the activity check.** A read sent after an earlier read of the same load returned went
   out even if the tab had hidden or gone offline meanwhile. Affected: Missed Calls' contact lookups; the leaderboard's
   Recent Wins premium lookup; the group standings' premium and 7-day wins reads. Fixes:
   - `assertPageActive()` / `PageInactiveError` in `pageActivity.ts` are called before each follow-on read. They were
     added in `MissedCallsWidget.tsx`, `useLeaderboardData.ts` and **`leaderboardPremium.ts`** (the one file added to
     §13.3; it is used only by the leaderboard hook).
   - The lane maps the error to `inactive` (deferred, resumed once), and the gate maps it to `blocked` / `inactive`,
     with no failure and no backoff.
   - `dashboard-callbacks.ts` stays untouched, as #22 requires. Its internal contact lookups therefore remain the one
     known place where a load already on the wire can still finish its chained reads after the tab hides. They are
     bounded by the lane, which sends nothing new.
2. **An offline switch left the owner's earlier queued selection in the gate**, and it was sent on reconnect. The
   `inactive` refusal now drops that owner's queued detour, as joining the in-flight job already did.
3. **The page's "Refreshing" spinner** stayed on beside the offline banner with nothing in flight. It is now hidden
   while offline, and TV's strip does the same.
4. **Tests that could not fail:**
   - The lane's "same scope joins" test was not counting after settle.
   - The "release … remount joins" test never joined. It is now split into "release drops queued work unsent" and "a
     remount joins the load on the wire (one request, never aborted)".
   - The sections' no-leak assertion checked a word no fixture contains; it now checks the injected error text.

**Refuted:**
- Work queued behind a stalled load is refused as `busy` at the bound. That is intended (§13.5): it keeps the wait
  bounded, the state shown is true, and Refresh or Try again loads it once the stall ends.
- The Callbacks scope has no day in it. Its list is the pending callbacks, not a day's list.
- The saved-layout read on an offline mount is not a Dashboard section and is out of scope.

**Mutation proof (isolated copy; files restored with a sha256 check):** 43 mutations, 42 caught. They cover the lanes,
tracker, section hook, gate, page/widget hooks, page, TV, stats, Schedule, Missed Calls, the notice and the four
review fixes. The one survivor, the `fetchWins` pre-dispatch re-check, is layered behind the gate's own `inactive`
refusal; removing both is caught.

---

## §14. Rev 1.3 corrections (2026-09-26, approved by Chris; recorded before any edit)

**Base:** the branch at `4e4a99f5`, with current `main` (`8532dc89`, #385 campaign retry guard) merged in as `9ba24928`.
That merge was a clean union, and #385's migration, plan doc, AGENT_RULES #15 note and WORK_LOG entry are unchanged.
**Approval:** Chris approves both corrections, including the narrow exception above for `src/lib/dashboard-callbacks.ts`.

### 14.1 Callback requests still overlap after a partial failure (verified by Chris at `4e4a99f5`)

**What happens.** A campaign callback row query fails immediately while the other row and count queries are still out.
`fetchCallbackPage` checks each branch inside its own `.then`, so that branch's failure rejects the outer `Promise.all`.
`loadCallbacks`' `Promise.all([page, total])` then rejects too. The section lane sees the load as settled and frees
itself, and a Refresh 31 s later sends six new reads while the earlier ones are still pending.

**Fan-out boundaries:**
- `fetchCallbackPage`, the three branch row queries: **rejects early** (the per-branch error check throws).
- `loadCallbacks`, the page + count pair: **rejects early** (either half can reject first).
- `fetchCallbackTotal`, the three count queries: they are bare builders that resolve even on an error, so `Promise.all`
  waits for all three and checks them afterwards. It is made explicit anyway, and it now cancels the siblings on the
  first failure.
- `resolveContactDetailsByIds` (`dashboard-contact-identity.ts`): it awaits bare builders the same way, so it waits for
  all its lookups. It runs only after every branch has succeeded. **This file is not edited** (outside the exception).
  Its lookups cannot be cancelled, but the lane now waits for them.

**Design:**
- New `src/lib/requestLifetime.ts`:
  - `settleAll(promises, onFirstFailure)` never settles before every promise has settled, then rethrows the
    *chronologically first* failure;
  - `linkedAbort(signal?)` gives one controller per load, aborted on the first failure or when the caller's signal
    aborts, and disposed afterwards.
- `dashboard-callbacks.ts`: `CallbackQueryOptions` gains an optional `signal`.
  - `fetchCallbackTotal` and `fetchCallbackPage` build every query first (an invalid user id still throws before any
    request), attach `.abortSignal()`, and wait with `settleAll`. The first failure cancels the siblings, and the call
    rejects only when all of them have settled, as success or confirmed cancellation.
  - `fetchCallbackPage` does not start its contact lookup once the caller has cancelled.
  - Filters, columns, ownership (`applyOwnership` / `ownershipOrExpression`), branch exclusivity, `offset + pageSize`
    pagination, global ordering, exact totals, `assertNoQueryError` contexts and `resolveContactDetailsByIds` are
    unchanged. `DashboardDetailModal`'s calls (no signal) behave as before.
- `CallbacksWidget.loadCallbacks(userId, isFiltered, signal)`: page and total run under one linked controller, with
  `settleAll` and cancel-on-first-failure. The lane's 25 s bound still reports failure on time and still refuses later
  requests with `busy` while anything is outstanding. When the outstanding work settles, the lane is free again. No
  partial page or total is ever returned.

### 14.2 The Leaderboard widget keeps the previous month's podium (verified by Chris)

**What happens.** September standings load successfully, the browser-local date moves into October, and a Refresh
fails. September's podium stays under "Top agents this month", because the snapshot scope is viewer | view with no
month.

**Design:**
- In `useLeaderboardWidgetStandings`, the snapshot tag becomes viewer | view | **month start**, computed from the
  browser-local date when each load runs.
- Every keep-or-commit decision compares against that tag: clearing at the start of a load, commit on ok, the failure
  and hold branches, the `inactive` branch, and choosing the Refresh or resume mode.
- A load for a new month clears the old rows first and shows its loading state. A failed, held, spaced or deferred
  new-month load never shows the previous month's rankings.
- No timer and no automatic polling: nothing reloads just because the date changes; the check happens when a load
  runs, for example on Refresh.

### 14.3 Exact files

**New:**
1. `src/lib/requestLifetime.ts`
2. `src/components/dashboard/__tests__/callbacksRequestLifetime.test.tsx`: regressions using the real callback helpers,
   with the Supabase transport mocked; `fetchCallbackPage` / `fetchCallbackTotal` are not replaced.

**Edited:**
3. `src/lib/dashboard-callbacks.ts` (the approved exception; request lifetime only)
4. `src/components/dashboard/widgets/CallbacksWidget.tsx`
5. `src/hooks/useLeaderboardWidgetStandings.ts`
6. `src/components/dashboard/__tests__/dashboardCallbacks.test.ts`: its transport mock gains `abortSignal()`, as real
   PostgREST builders have it; no assertion changes.
7. `src/components/dashboard/__tests__/leaderboardWidget.test.tsx`: month-rollover regressions.
8. `AGENT_RULES.md`: the #22 request-lifetime note; #23 the widget's month identity.
9. `implementation_plan.md` (this section) and `WORK_LOG.md`.

**Not touched:**
- `src/lib/dashboard-contact-identity.ts`, `DashboardDetailModal`, every `supabase/**` file, generated types,
  dependencies, CI and telephony;
- #385's files (as merged), and PRs #382/#383.

### 14.4 Regressions required

1. **Callbacks, with the real helpers and a mocked transport:**
   - a partial failure (one branch fails at once while the rest are pending) rejects only after every started read has
     settled (siblings cancelled), and never returns partial data;
   - outstanding work that ignores the abort holds the lane beyond the 25 s bound, with failure shown at the bound and
     a later Refresh refused as busy (no new reads);
   - recovery: once that work settles, the next Refresh sends one fresh set of reads and shows the rows;
   - the page/count pair behaves the same way;
   - a failed Refresh over earlier data keeps the complete earlier page and total, never the partial new one.
2. **Widget:**
   - September loaded, the clock in October, and a failed Refresh: no September podium, a truthful failure state;
   - the same for a deferred or held new-month load;
   - no request is sent when only the clock advances.

Verification: the new regressions, affected suites, `npx tsc -p tsconfig.app.json --noEmit`, targeted ESLint
(`--max-warnings 0`), build, and the repository gates. Results are compared with the pre-change tree, and pre-existing
failures are reported separately.


### 14.5 As built, review and verification (2026-09-26)

**As built.** §14.1 and §14.2 are built as written. One addition came from the review below:

- **Widget, month checked again when a load settles.** A Refresh sent at 23:59:40 on 30 September can settle after local
  midnight, up to the gate's 25 s bound. `load()` therefore recomputes the tag from the clock when the load settles.
  - If the month rolled while the request was queued or on the wire, the previous month's rows are cleared before any
    branch runs: ok, failed, held, spaced or `inactive`.
  - An ok answer loaded for the previous month is never committed as this month's. The widget shows
    "Couldn't load standings" and reports `failed`, and the next Refresh loads the new month as a first load
    (`initial`, not spaced).
  - Still no timer and no polling. A snapshot committed before midnight stays on screen until the next load runs,
    which is the accepted §14.2 boundary.
  - The failure branch's own clear became redundant and was removed; the one settle-time clear covers it.

**Callback boundaries as built:**

| Boundary | Before | After |
|---|---|---|
| `fetchCallbackPage` branch reads | `Promise.all`, with the assert inside `.then`, so it rejected early | `settleAll` + `.abortSignal()`; first failure cancels the siblings; no contact lookup once the caller cancelled |
| `fetchCallbackTotal` counts | `Promise.all` over builders that resolve on error, so it waited for all | the same, plus sibling cancel |
| `loadCallbacks` page + total | `Promise.all`, rejected early | `settleAll` under one `linkedAbort` tied to the lane's signal |
| `resolveContactDetailsByIds` | awaits all three lookups | unchanged (outside the exception); the lane waits for it |

**Post-implementation review.** An adversarial diff review ran two lenses, each finding verified by a skeptic.
- **Callbacks lens:** no findings.
- **Widget lens:** one finding, the midnight straddle above.
  - The skeptic reproduced it. It rated the finding as the accepted no-timer boundary and offered the settle-time check
    as optional hardening.
  - The hardening was built, because the correction requires the month in "the comparisons that govern retaining or
    committing results". It comes with two regressions: a failed answer after midnight, and an ok answer after
    midnight followed by recovery.

**Mutation proof.** Run on an isolated copy, with each file restored and its sha256 checked. All 14 mutations are
caught:

| Group | Mutations |
|---|---|
| Callbacks | C1–C3 early-rejecting `Promise.all` at each boundary; C4 `settleAll` settling on the first failure; C5/C6 no sibling cancel (page / total); C7 contact lookup after cancel; C8 widget ignoring the lane's signal; C9 rethrowing the last failure |
| Widget | L1 tag without the month; L2 no clear at load start; L3 settle-time tag equal to the start tag; L4 no settle-time clear; L5 committing last month's ok answer |

**Verification (final tree):**
- New regressions: `callbacksRequestLifetime` 10/10; widget rev 1.3 block 7/7.
- Affected suites: **314/314** across 12 files.
- Full suite: **3,411 passed / 1 failed / 12 skipped of 3,424**.
  - Zero status changes and no removals vs the pre-review rev 1.3 run; 2 tests added.
  - The failing-file set is identical to `main`.
- `npx tsc -p tsconfig.app.json --noEmit`: 90 errors, **zero new**, none in a changed file.
- `npx tsc --noEmit`: exit 0.
- ESLint `--max-warnings 0` on all 38 changed `src` TS/TSX files: clean.
- `npm run build`: OK (pre-existing chunk-size warning only).
- `npm run verify:s1-plan`: all 23 checks passed. `verify:s1-plan:selftest`: passed (5/5).

**Pre-existing failures (not caused by this work; identical on `main`):**
- 11 files fail at import with "supabaseUrl is required." (no `.env` in the sandbox):
  `addLeadAssignmentGate`, `dialerCampaignPresenceHook`, `clientMapping`, `contactName`, `contactScope`,
  `leadDisposition`, `userLocalDayBounds`, `caller-id-selection`, `runtimeEventLogger`, `custom-fields-settings`,
  `dialer-api-attempt-cap`.
- `recordingRetentionVoicemail`: "handler wiring … byte-identical to deployed v29".
- `sql-tests.yml` is manual-only and needs Docker/Supabase, so it was not run.


## §15. Backend reopening preparation (2026-09-25 PT / 2026-09-26 UTC)

Chris authorized beginning the backend review, isolated implementation and testing after PR #386 was merged and deployed at `b3c0839`. The exact scope, files, verification and later production approval boundary are in [the backend plan](docs/incidents/2026-09-26-leaderboard-backend/implementation_plan.md). The production pause remains active. This section supersedes the earlier frontend-only restriction only for this separately authorized preparation stage; it does not authorize a production migration or alter PRs #382/#383.


### §15.1 Approved production release

Chris approved PR #387 merge, the exact tested forward SQL, bounded live checks and ten-minute observation, including the tested re-pause if stop criteria occur. PR #387 merged at `545398cf`; Supabase recorded migration `20260926060304_leaderboard_request_guard`, with SQL byte-for-byte equal to the tested source. The [production execution record](docs/incidents/2026-09-26-leaderboard-backend/verification.md#production-execution-2026-09-25-pt--2026-09-26-utc) records the database passes, observation limits and pending signed-in UI checks. The migration filename is reconciled without editing its contents. Production-only approval does not extend to Group semantics, RLS/grants, customer data, telephony or PRs #382/#383.

### §15.2 Signed-in checks completed; authorized latency re-pause

On September 26, signed-in Dashboard refresh, all three Leaderboard periods, metric switching and TV Month/Week totals passed functional checks on production main `7126ce1f`. The final API log window contained 20 successful standings POSTs, but three took 2,734 / 3,574 / 4,481 ms. The approved two-slow-read stop rule therefore required re-pause; successful data was not treated as a performance pass.

The exact tested re-pause was applied at 16:32:24 UTC as `20260926163224_leaderboard_repause_latency_gate`. SQL bytes match the existing ops source; guarded-and-paused hash `75eec092f7039c2c8cb0cca93e93d1ae`, security metadata, authenticated PT503 and the browser maintenance panel are verified. The new migration plus this plan, the backend plan/verification record, AGENT_RULES and WORK_LOG are the complete follow-up file scope. No new frontend, test, workflow or recovery SQL is introduced. See the [final evidence and diagnostic next step](docs/incidents/2026-09-26-leaderboard-backend/verification.md#signed-in-verification-and-authorized-latency-rollback-september-26-utc). Production standings remain paused pending a measured latency diagnosis and a separately approved next reopening.

### §15.3 Capacity diagnosis and resize preparation (historical; execution in §15.4)

Read-only investigation found a persistent large Swap allocation on the 0.5 GB Nano instance and 5,961,926 bytes of inline avatar text in the seven-agent organization roster. Neither observation alone attributes the slow HTTP maintenance path. The [capacity plan](docs/incidents/2026-09-26-leaderboard-backend/capacity_plan.md) prepares an exact Nano → Small (2 GB) change, estimated +$5.15/month before tax in the dashboard, with its project-specific longer-downtime warning, call-free preflight, read-only verification and recovery boundaries. The final confirmation has not been submitted. AGENT_RULES #28 requires separate exact production-configuration approval. Standings stay paused during this proposed capacity test. This proposal changes only the capacity plan, this root plan, incident verification and the additive work log; it changes no code, SQL, customer data or infrastructure.

Chris approved the exact resize at 10:09:12 PT on September 26. The fresh preflight found Alexa's recent 10:07 PT outbound call still marked ringing with no end time, confirmed again at 10:11:17 PT. Execution is deferred under the approved call-free condition; approval remains valid. The project is still Nano and the final confirmation is untouched. Resume after the call-free window is established and a fresh activity check passes; see the capacity plan's approval/preflight record.

### §15.4 Approved Small resize executed; standings remain paused

Chris confirmed the call-free window and requested another activity check. The final 21:07:03.673 UTC preflight found zero current nonterminal calls and zero fresh dialer-session heartbeats, with the pause/security metadata unchanged. The exact approved Nano → Small (2 GB) change was confirmed once at 21:07:20.458 UTC, at the same estimated +$5.15/month before tax. By 21:10:24 UTC, the provider was healthy, Infrastructure showed t4g.small, the database was reachable, and the pause/security contract and PostgreSQL 17.6 were unchanged.

The 21:10:24.926–21:20:24.926 UTC comparison contained 1,033 non-leaderboard REST requests, all 2xx (150 OPTIONS), with GET p95 212.25 / 345 ms in its two five-minute halves versus 1,703.15 ms in the earlier five-minute baseline. Three expected maintenance responses still took 1,825 / 1,914 / 1,934 ms. The Dashboard and its bounded Refresh worked; the widget and full Leaderboard retained the maintenance state. Zero lock waiters were observed. Authentication delayed the midpoint SQL/browser check; exact log windows and restart errors are explicitly recorded in [verification.md](docs/incidents/2026-09-26-leaderboard-backend/verification.md#approved-small-resize-executed-september-26-utc).

The resize passes basic recovery verification, **not** full leaderboard capacity verification. Standings were never reopened. The near-two-second maintenance path and unchanged inline avatar payload require follow-up; a new exact production reopening is still separately gated. No customer data, SQL, grants/RLS, application deployment, disk or manual pool settings were changed. The four-file documentation scope in §15.3 is unchanged; this section supersedes its earlier unexecuted status without erasing the approval/deferral history.

### §15.5 Maintenance-path diagnosis and proposed payload repair

Chris authorized beginning the read-only investigation and preparing the exact repair plan. The [payload repair plan](docs/incidents/2026-09-26-leaderboard-backend/latency_repair_plan.md) lists the proposed code/SQL files, cache behavior, synthetic regressions, deployment sequence and tested recovery requirements. Implementation approval is pending; production remains paused at `75eec092f7039c2c8cb0cca93e93d1ae`, freshly checked at 22:22:36.937 UTC on September 26.

The three post-resize maintenance HTTP requests correlate with 18 PostgreSQL PT503 executions in three six-attempt groups. Their error spans account for most of the outer response duration. This supports retries below the browser boundary, without identifying a specific hosted component or explaining earlier slow successful reads. HTTP 503/PT503 and the five-minute maintenance hold remain unchanged. No support message, gateway setting, SDK upgrade or further resize is proposed.

The proposed repair removes the existing 5,961,926 bytes of inline photo text from recurring organization standings: retain the RPC signature but return a null avatar field, explicitly project names/numbers in both clients, and load photos separately under existing profile RLS through a bounded shared memory cache and the same request gate. Photos, metric definitions, Group behavior, RLS/grants and uploads are preserved. New SQL templates must accept exact preimages and independently prepare while paused, reopen, re-pause and restore the original paused body. Their final hashes/digests are implementation deliverables before any separate production release approval.

This preparation changes only this root plan, the new payload plan, incident verification and an additive WORK_LOG entry. No application, SQL, customer data, dialing or infrastructure changes are part of this turn. The original production latency/error/lock stop rules still govern a later approved reopening.

**Implementation approval, 22:38:26 UTC:** Chris's “Continue” authorizes building and testing the listed repair on the isolated `codex/leaderboard-photo-payload-20260926` branch. The CLI generated `supabase/migrations/20260926223934_leaderboard_payload_prepare.sql`; its exact filename is recorded before its body is written. Plan-only PR #390 stays separate. This approval does not apply the migration, merge/deploy code or reopen production. Later implementation results supersede the preparation-only status above.

**Implementation complete:** [PR #391](https://github.com/cgarness/agentflow-life-insure/pull/391), stacked on documentation PR #390, contains tested executable-source commit `da4b0b1be179416b33fa0655580aad852d9fa34b`. The exact 24-file scope, review fixes, baseline comparison, SQL digests and release decision are in [payload plan §8](docs/incidents/2026-09-26-leaderboard-backend/latency_repair_plan.md#8-final-implementation-and-exact-release-packet). All 181 affected frontend tests pass; the full suite adds 24 passing tests with no common-test status changes and the same 12 baseline failing files. App typecheck remains the same 90 diagnostics; changed-source lint and build pass. PostgreSQL 17.6 CI passed 32 tests plus four caught SQL mutations; ten frontend mutations were caught. This does not establish repaired production latency.

**Release remains pending:** the 23:13:36 UTC read still confirms the original guarded-and-paused definition and unchanged security. The preparation migration and four transition templates have not been applied. Merge/deploy, prepare/reopen and the bounded production observation require the exact release approval in payload §8.4, with Chris's fresh no-active-dialing condition immediately before execution. No production data, photo, policy, telephony, dependency, compute or deployment change occurred during this implementation.

**Exact release approved, 23:26:58 UTC:** Chris approved §8.4, including both merges, paused deployment, exact prepare/reopen, ten-minute verification and conditional recovery. Three fresh dialing checks passed. Main `775005cf` and Vercel production now contain the tested frontend while the original database pause remains in force. Payload plan §9 records authority, file scope and execution checkpoints before SQL apply.

### §15.6 Payload release completed and standings live

Chris approved the exact staged release at 23:26:58 UTC. Fresh dialing checks passed; #390 merged at `4af2e588` and #391 at `775005cf`, with the tested tree preserved. Vercel production `dpl_HPuZtNbMjSsSrHqZZuGp2ZbBxKhM` is READY. Preparation `20260926233422_leaderboard_payload_prepare` and reopening `20260926233524_leaderboard_payload_reopen` are applied with their exact approved bytes. Active hash `c8b1f9d0c7cf5f8dfb7e437577029278`, security and Group verified; source migration filenames were reconciled to actual provider versions.

The signed-in Today/Week/Month, Calls Made, photos, TV totals and Dashboard Refresh checks pass. Exact 23:36–23:46 UTC observation: 22 standings requests all 200, 34–151 ms API origin latency, p95 65 ms; 234 other REST requests all 200, ordinary non-OPTIONS p95 153 ms. Two separate photo GETs (198/187 ms) demonstrate cold load and five-minute reuse. No stop rule fired; no re-pause or restoration was required. Final metadata/Group matched with zero lock waiters. Production standings remain live. Detailed limits, one-minute counts and recovery references are in payload plan §9 and incident verification. This is a bounded release check, not sustained busy-period capacity certification.

---

## §16. Reports & Analytics overnight build (2026-09-28) — plan awaiting approval

The Reports security/accuracy/reliability plan lives in its own file so the leaderboard record above stays intact:
**`docs/plans/2026-09-28-reports-analytics/implementation_plan.md`**.

- **Why:** the four live `public.rpc_report_*` functions are `SECURITY DEFINER`, trust a caller-supplied `p_org_id` and are
  executable by `anon` (read-only production catalog check, 2026-09-28): a cross-tenant aggregate exposure. Reports metrics
  also deviate from the documented canon (Contacted, Calls Made window, Policies Sold), one RPC reads a nonexistent column, and
  every failure renders as zero.
- **Proposed:** one new migration with a secured `public.get_report_*` family (scope from `auth.uid()` + profile, existing
  Reports permissions enforced server-side, agent id may only narrow) that revokes legacy EXECUTE; a keyed, generation-guarded
  frontend with truthful loading/empty/error/denied states and gated, sanitized exports; SQL + vitest coverage.
- **Boundaries:** no leaderboard, Dashboard, Dialer, telephony, RLS or `report-utils.ts` change. No production action until
  Chris's separate approval (plan §9).
- **Status update (2026-09-28, appended; the heading above is historical):**
  - Rev 2 was approved for branch implementation and testing only.
  - It is implemented and locally tested on `claude/reports-analytics-overnight-c69826`.
  - The migration is **not applied**, and nothing is merged or deployed.
  - The release packet, test results, metric decisions and rollback are in
    `docs/plans/2026-09-28-reports-analytics/MORNING_HANDOFF.md`.
- **Status update (2026-09-29, appended):**
  - Chris's three final corrections are implemented on the branch: contact-first Converted identity, a fail-closed
    agency time zone with no default, and the "Call contact rate" label. They are recorded in the Reports plan §R3.
  - A PR against `main` is opened so the Reports backend CI runs. It is not merged, and the migration is not applied.

---

## §17. Contact Follow-ups card + appointment ownership/reminders BUGFIX (2026-09-28) — plan awaiting approval

The full plan lives in its own file so the records above, including the Reports §16 pointer when it lands, stay
intact: **`docs/plans/2026-09-28-contact-followups/implementation_plan.md`**.

- **Why:** an explicitly chosen appointment assignee is overwritten on three live save paths (`CalendarPage.handleSave`,
  `CalendarContext.addAppointment`, `FullScreenContactView`'s Schedule). A CalendarPage edit also reassigns the row
  and rewrites `created_by`.
- **Reminders:** they also fire for Cancelled, Completed and No Show appointments. An assignee never learns of an
  appointment booked for them until a reload, because `appointments` is not in the realtime publication.
- **Proposed:**
  - one tested ownership rule: `user_id` = the responsible person, who is the reminder recipient; `created_by` = the
    scheduler, never rewritten;
  - a pure reminder-eligibility rule, a bounded visible-tab refresh and a Google create-sync guard;
  - a compact read-only Follow-ups card on the existing contact view, merging appointments, campaign callbacks and
    tasks for one contact. It reuses the `dashboard-callbacks.ts` constants without editing that file.
- **Boundaries:**
  - frontend only: no migration, RLS, RPC, Edge Function or deploy;
  - no Reports/Analytics, Dialer/telephony or canonical callback-writer change;
  - no production action. The only production access was read-only catalog and aggregate queries.
  - Decisions D-1…D-23 await Chris.
- **Status (2026-09-29):** approved 2026-09-28 with redlines (plan §16). Implemented and verified locally on
  `claude/contact-followups-appointment-fix-rruo7i` (plan §17); not pushed, merged or deployed.
- **Pre-merge gate (2026-09-29):** do not merge to `main` until appointment attribution is reconciled with the
  Reports work — "Appointments Set" credits `created_by` (scheduler), workload/reminders credit `user_id`
  (assignee). See plan §18. Branch push approved by Chris; no merge or deploy.
- **Final reconciliation (2026-09-29, after Reports):** rebased onto `main` @ `d05f4754`; the §18 gate is reconciled in plan
  §19 — Reports and the org leaderboard verified unchanged; GoalProgress and `getPerformance` now credit the setter; the
  Group leaderboard migration `20260929160000` is PREPARED, NOT APPLIED. Pre-existing Group 42702 defect documented (§19).
  Awaiting Chris: (A) the Group migration, (B) the push (a `--force-with-lease` after the rebase), (C) merge/release.
- **Revision (2026-09-29):** the Group migration is now the complete repair
  `20260929170000_group_leaderboard_repair_membership_setter_credit.sql` (42702 fix + setter credit + setter index),
  superseding `20260929160000`; PREPARED, NOT APPLIED. Evidence and suite in plan §20.
- **Revision (2026-09-29):** the same unapplied repair migration now also hardens EXECUTE (PUBLIC and anon revoked;
  authenticated and service_role kept; final ACL `{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}`);
  the rollback restores the exact production ACL. Plan §21.

## §18. Group leaderboard production record reconciliation (2026-09-29) — RECORD-ONLY; awaiting Chris's approval

(Root-plan §18. It is not the contact-followups plan's §18 pre-merge gate that §17 cites.)

- **Authority / scope:** Chris's brief "GROUP LEADERBOARD PRODUCTION RECORD RECONCILIATION" (label DOCS). Base `main`
  @ `196ea9a1` (0 behind). Filename/history reconciliation and release records ONLY: no application behaviour, no new
  migration SQL, and no production action of any kind (no apply, rollback, Supabase/RLS/data change or Vercel trigger).
- **Facts to record (all verified 2026-09-29, production `jncvvsvckxhqgqvkppmj`):**
  - **Application:** PR #395, tested head `d719845e45ea4e798a6dae74d13d28ff8492a0a3`, squash
    `196ea9a1d6435a271d67b6916844a09a04f8c0d4` (identical tree).
  - **CI on the tested head:** `Group leaderboard backend verification` (PG17.6) and `Leaderboard backend verification`
    both passed.
  - **Frontend:** Vercel production `dpl_4Lu4ibn82JTKvzFbTPQwuDwqsEq2` READY 21:04:59 UTC, serving
    `www.fflagent.com` and `fflagent.com`.
  - **Migration record:** `apply_migration` recorded version `20260929215047`, name
    `group_leaderboard_repair_membership_setter_credit`, as one statement. `md5(array_to_string(statements, E'\n'))` =
    `fe1c3033e7ce8b947b2b987eaea42dd7` = md5 of the merged forward file.
  - **Forward file:** sha256 `ee4a6d4973ab12c55b6775f741fc0fa3c541a7d67a64bf36514aff462636773d`, blob `34d4c66e`.
  - **Rollback file:** sha256 `d192f97115d7d9efca090867dfd749b778804fa1363a58b4854009c3cffcd5e9`, blob `3091e86c`;
    never applied.
  - **Function:** `pg_get_functiondef` md5 `e1283b5b05d295c1d25888485cc08346` → `8bd49ee01e0b92abd3e66548569f36bb`.
  - **ACL:** `{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}`.
  - **Index:** `appointments_setter_created_at_idx` =
    `CREATE INDEX appointments_setter_created_at_idx ON public.appointments USING btree (COALESCE(created_by, user_id), created_at)`.
  - **Live probes:** anon / PUBLIC-only (authenticator) → 42501; authenticated / service_role → membership denial
    P0001, not 42702.
  - **Unchanged:** org leaderboard `get_org_leaderboard_stats` definition md5 `c8b1f9d0c7cf5f8dfb7e437577029278`;
    Reports `get_report_call_summary` prosrc md5 `f221e1d470fc70ec92937be66be56e69`; every other function, index,
    policy, column, grant and trigger fingerprint; the data.
  - **Advisors:** security findings 194 → 193 — the only change is the removed
    `anon_security_definer_function_executable` finding for this RPC. Performance findings: an identical set of 410. The
    new index is not flagged `unused_index` because live traffic had scanned it (21:51:20 UTC) before the advisor
    run (21:51:37 UTC).
- **Occurrences of `20260929170000` on `main` (13, plus the two filenames), classified:**

  | Location | Class | Action |
  |---|---|---|
  | `supabase/migrations/20260929170000_group_leaderboard_repair_membership_setter_credit.sql` | current path | `git mv` → `supabase/migrations/20260929215047_group_leaderboard_repair_membership_setter_credit.sql`; content byte-identical |
  | `supabase/migrations/rollback/20260929170000_group_leaderboard_repair_membership_setter_credit.rollback.sql` | current path | `git mv` → `supabase/migrations/rollback/20260929215047_group_leaderboard_repair_membership_setter_credit.rollback.sql`; content byte-identical |
  | `scripts/run_group_leaderboard_tests.sh:9,58,59` | runner paths (live) | update |
  | `.github/workflows/group-leaderboard-backend.yml:3` | header naming the file under test | update; path globs already match |
  | `supabase/tests/group_leaderboard_rpc.sql:4` | SQL suite header (the AGENT_RULES #35-block bullet) | update |
  | `AGENT_RULES.md:205` | current-status rule | update: the header (drop "PREPARED, NOT APPLIED" and "production needs Chris's separate exact approval"), the tail "(… resolved by this migration once applied)", plus one verified-post-state sentence |
  | rollback file line 1 (`-- ROLLBACK for 20260929170000_…`) | comment inside the rollback | RETAIN: the brief requires byte-identical rollback content (#394 also left its header). The release records state that this name now means `20260929215047_…` |
  | `WORK_LOG.md` (the two 2026-09-29 Group entries) | historical entries | RETAIN (never rewritten; matched by content, since line numbers shift) |
  | `implementation_plan.md` §17 dated revision bullet | historical | RETAIN; new status goes in this §18 |
  | contact-followups plan §20/§21 (`:1503,1505,1562`) | historical, dated | RETAIN |

- **Reviewed, no version string, RETAIN:** these are present-tense test comments that describe the pre-repair
  production state the harness rebuilds on purpose:
  - `supabase/tests/group_leaderboard_index_proof.sql:86`;
  - `supabase/tests/group_leaderboard_harness.sql:14-16`;
  - `scripts/run_group_leaderboard_tests.sh:63,78,94` (`PROD_ACL`).
- **Files to touch (after approval):**
  1. The forward migration: rename only, as in the table.
  2. The rollback: rename only, as in the table.
  3. `scripts/run_group_leaderboard_tests.sh` (lines 9, 58, 59).
  4. `.github/workflows/group-leaderboard-backend.yml` (line 3).
  5. `supabase/tests/group_leaderboard_rpc.sql` (line 4).
  6. `AGENT_RULES.md`: line 205, and line 204 per D-2.
  7. `WORK_LOG.md`: one new entry at the top; no historical entry edited.
  8. `docs/plans/2026-09-28-contact-followups/PRODUCTION_RELEASE_2026-09-29.md` (new).
  9. `implementation_plan.md`: this §18 plus its as-built result.
- **Not touched:** `src/`; every other migration; the SQL content of both files; all other tests; the
  contact-followups plan (including its §18–§21); historical WORK_LOG entries; root §17's dated bullets;
  `RELEASE_READINESS.md`.
- **Verification before any push:**
  - sha256 and `git hash-object` of both files before and after (values above), and `git diff -M` showing two
    100%-similarity renames.
  - A content-based grep for `20260929170000`. It may remain only in the RETAIN rows above and in the new release
    records that cite the authored name: this §18, the new WORK_LOG entry, `PRODUCTION_RELEASE_2026-09-29.md`, and
    `AGENT_RULES.md` if it says "authored … renamed", as #34 does.
  - The Group runner on a disposable local PostgreSQL. This container has no Docker, so local = PG 16.13; the PG17.6
    proof is the PR's CI.
  - `npx tsc --noEmit`.
  - `git diff --stat`: no `src/` change and no new or changed migration content.
  - WORK_LOG updated last.
- **PR:**
  - Report the local results first; push and open the PR only on approval.
  - CI is expected to run two backend checks: `Group leaderboard backend verification`, and `Leaderboard backend
    verification`, whose `*leaderboard*.sql` filter matches the rename.
  - No merge without Chris.
- **Decisions for Chris:**
  - **D-1 branch.** Locally, the session's designated branch `claude/contact-followups-appointment-fix-rruo7i` has
    already been restarted at `main` and carries only this plan commit; its upstream tracking is cleared. The remote
    branch is still at the merged PR #395 head `d719845e`, with a tree identical to `main`. Publishing there needs an
    explicitly pinned lease:
    `git push --force-with-lease=claude/contact-followups-appointment-fix-rruo7i:d719845e45ea4e798a6dae74d13d28ff8492a0a3 -u origin HEAD:claude/contact-followups-appointment-fix-rruo7i`.
    Alternative: push the same commits to a new branch `claude/group-leaderboard-production-record`, with no force.
  - **D-2 `AGENT_RULES.md:204` (recommended: edit).** That current-state follow-up bullet still lists the Group
    RPC's "`appointments.user_id`-only … PUBLIC/anon EXECUTE" as open, and both are now fixed. Minimal wording:
    "(clients-based policies_sold, no direction filter; its `appointments.user_id`-only attribution and PUBLIC/anon
    EXECUTE were fixed by the Group repair applied 2026-09-29, next bullet)".
  - **D-3 rollback header (recommended: retain).** The AGENT_RULES #35-block bullet permits correcting a rollback
    header but does not require it. This brief requires byte-identical rollback content.

### §18 result (2026-09-29) — reconciled and verified locally; NOT pushed

- **Chris's decisions:**
  - D-1: a NEW branch `claude/group-leaderboard-production-record` from `main` @ `196ea9a1`. The merged PR #395
    branch stays historical at `d719845e` and is not reused or force-pushed.
  - D-2: approved; the `AGENT_RULES.md:204` parenthetical was updated.
  - D-3: approved; the rollback header was kept.
- **Renamed (100% similarity), with sha256 and blob identical before and after:**
  - forward → `supabase/migrations/20260929215047_group_leaderboard_repair_membership_setter_credit.sql` (sha256
    `ee4a6d4973ab12c55b6775f741fc0fa3c541a7d67a64bf36514aff462636773d`, blob `34d4c66e`, 5,434 bytes);
  - rollback → `supabase/migrations/rollback/20260929215047_group_leaderboard_repair_membership_setter_credit.rollback.sql`
    (sha256 `d192f97115d7d9efca090867dfd749b778804fa1363a58b4854009c3cffcd5e9`, blob `3091e86c`, 4,784 bytes).
- **Production match:** the stored `statements` of version `20260929215047` have md5
  `fe1c3033e7ce8b947b2b987eaea42dd7` and 5,434 bytes, equal to the renamed forward file. This was one read-only
  SELECT at 22:52 UTC; production still has 289 migrations, the latest being `20260929215047`.
- **Updated:**
  - runner `MIG` / `ROLLBACK` paths and its header;
  - the CI workflow header;
  - the SQL suite header (one comment line);
  - `AGENT_RULES.md` lines 204 and 205;
  - the new top `WORK_LOG.md` entry;
  - the new `PRODUCTION_RELEASE_2026-09-29.md`.
- **Remaining `20260929170000`, all intentional:**
  - WORK_LOG's two earlier Group entries;
  - root §17's dated revision bullet;
  - contact-followups plan §20/§21;
  - the rollback's first-line comment;
  - the new records that name the authored file (`AGENT_RULES.md:205` "authored as", this §18, the new WORK_LOG
    entry, `PRODUCTION_RELEASE_2026-09-29.md`).

  No filename carries it.
- **Checks:**
  - The Group runner on local PostgreSQL 16.13 passed steps 0–7: preimage, suite, three negative controls, drift and
    replay refusal, exact-ACL rollback and re-apply, the 13-scenario access differential, and the index proof, where
    auto_explain showed 7/7 index use.
  - Root `npx tsc --noEmit`: 0 errors. App tsconfig: 90, the same as `main`, since no TS file changed.
  - No `src/`, TS/JS or migration-content change.
  - No production write, apply, rollback, Vercel action or advisor fix.

## §19. Dialer appointment timezone + `created_by` writer fix (2026-09-30) — BUGFIX; implemented and verified locally (as-built below); not pushed

(Root-plan §19. It is not the contact-followups plan's §19 cited in §17 above.)

- **Authority / scope:** Chris's brief "DIALER APPOINTMENT TIMEZONE + CREATED_BY WRITER FIX" (label BUGFIX).
  - Base: `main` @ `d675a4b1`.
  - Local branch `claude/dialer-appointment-timezone-created-by` from `main` `d675a4b1`; this plan is committed
    locally only. Nothing is pushed.
  - Frontend-only writer fix. No schema, RLS, RPC, migration or production change.
  - Telephony, queue, canonical callback writer and Reports are untouched.
- **Verified root cause (code read + a throwaway probe that drove the real `saveCallData`; nothing committed):**
  1. **Timezone.** `dialer-api.saveAppointment` builds `start_time`/`end_time` as `${date}T${convertTo24h(time)}`, with
     no offset. `appointments.start_time` is `timestamptz`, so Postgres reads that wall-clock as UTC.
     - The probe ran under `TZ=America/Los_Angeles` for a 2:30 PM 2026-10-15 callback. The shadow insert sent
       `start_time: '2026-10-15T14:30:00'`, while `advance_campaign_lead` got
       `p_callback_due_at: '2026-10-15T21:30:00.000Z'`. The shadow is 7 h early.
     - The canonical DialerPage computation `new Date(y, m, d, h, min).toISOString()` is correct and is not changed.
  2. **`created_by` omitted.** The insert writes `contact_id, user_id, title, start_time, end_time, notes, status,
     organization_id` but no `created_by`.
  3. **Invalid second writer.** After `saveAppointment`, the appointmentScheduler path calls
     `CalendarContext.addAppointment({title,type,status,contactName,contactId,date,startTime,endTime,agent,notes})`.
     - The call is not awaited, inside a synchronous try/catch.
     - `addAppointment` inserts `{...a, ...ownership}` unmapped. PostgREST rejects the unknown camelCase columns, so
       today no second row lands, but there is a second INSERT attempt, an unhandled rejection and a `console.error`.
     - With the real CalendarProvider mounted, the probe recorded **2** `appointments` inserts per save.
- **Path audit (DialerPage):**
  - LIVE: `saveCallData` appointmentScheduler (`:3601`, plus `addAppointment` at `:3619`) and callbackScheduler
    (`:3664`). Both are reached from Save (`proceedSaveOnly`) and Save & Next (`proceedSaveAndNext`).
  - UNREACHABLE: `handleSaveCallback` (`:4256`; the Callback dialog's `setShowCallbackModal(true)` is never called)
    and the `AppointmentModal` `onSave` (`:4908`; `setShowAppointmentModal(true)` is never called).
- **Reader audit:**
  - Every reader parses `start_time` as an absolute instant; none compensates for the naive value.
  - The Main-Dialer shadow is never identified by time or `created_by`:
    - ContactFollowUps (`isMainDialerCallbackShadow`) matches title "Callback" plus a non-callback `type`;
    - appointmentFilters (`isDialerCallbackAppointment`, CalendarPage's List view) matches the title ("Callback" or
      a "Callback:" prefix) or the dialer notes marker, and deliberately never reads `type`;
    - dashboard-callbacks excludes it by `type` (it reads only callback types).
  - So the shadow must keep NO explicit `type` (DB default `Sales Call`): ContactFollowUps and dashboard-callbacks
    depend on it.
  - Reminders fire from `start_time`; today Dialer reminders fire 7 h early in PDT (8 h in PST).
- **Proposed implementation (surgical):**
  1. **NEW pure helper `src/lib/calendar/localDateTime.ts`:**
     - `parseWallClockTime(time)` accepts `h:mm AM/PM` (TimeSelect) and `HH:mm`, is anchored and range-checked, and
       returns null otherwise.
     - `localDateTimeToIso(dateYmd, time)` validates `yyyy-MM-dd` strictly (reusing `taskDates.parseLocalDateInput`,
       which rejects rollovers). It then returns `new Date(y, m-1, d, h, min, 0, 0).toISOString()`, the same
       construction as the canonical `callbackDueAtISO`, or null.
     - It never uses `new Date("yyyy-MM-dd")`, never appends `Z`, and has no fixed offsets. DST follows JS
       local-time rules, identically to the canonical value.
  2. **`dialer-api.saveAppointment`:**
     - `start_time` = helper(date, time). `end_time` = helper(date, end_time) when non-empty, else null.
     - If the date, the start or a non-empty end is invalid, it throws a clear Error BEFORE any write. Both live
       callers already catch and toast, so the call save continues.
     - Adds `created_by: data.agent_id`. `user_id` stays `data.agent_id`, the dialing agent, which equals
       `auth.uid()`, and RLS `appointments_insert` passes.
     - Every other column, the absence of `type`, and the `contact_activities` insert are unchanged. The now-unused
       `convertTo24h` is removed, and TimeSelect's doc comment is updated to name the helper (comment only).
  3. **`DialerPage.tsx`:**
     - `const { fetchAppointments } = useCalendar()` replaces `addAppointment`.
     - appointmentScheduler path: remove the `addAppointment` block. After a SUCCESSFUL `saveAppointment`, call
       `void fetchAppointments({ silent: true })`.
     - callbackScheduler path: the same silent refresh after success.
     - Dead `AppointmentModal` `onSave`: remove `addAppointment(data)` and refresh on success; not otherwise
       changed and not wired to anything.
     - `handleSaveCallback` stays unchanged; it is dead and inherits the fixed writer.
     - Unchanged: the canonical `callbackDueAtISO` (both copies), the `advanceCampaignLead` arguments, `saveCall`,
       `saveNote`, `updateLeadStatus`, queue, locks, Twilio, and the defense-in-depth try/catch (a shadow failure
       never blocks the call save or advancement).
- **Decisions for Chris:**
  - **D-1 CalendarPage (recommended: leave untouched).** Its `timeStringToDate` has different fallback semantics
    (unanchored regex; returns the base date on a parse failure). The new helper documents and tests the same
    contract without redesigning CalendarPage.
  - **D-2 appointment date prefill (recommended: include, one line).** `DialerPage.tsx:3458` defaults `aptDate` to
    the UTC date (`new Date().toISOString().split('T')[0]`), which is tomorrow after about 5 PM PDT. This is
    pre-existing and independent of the writer, but it is the same form's local-time contract. The fix is
    `todayLocalDateInput()` from `taskDates.ts`.
  - **D-3 branch name:** as above, or another name you prefer.
- **Tests (fail-first: each is run against the current code first and shown failing, then passing):**
  1. **`src/lib/calendar/__tests__/localDateTime.test.ts`:**
     - equality with `new Date(y,m,d,h,min).toISOString()` in any zone;
     - ISO `Z` format;
     - 12 AM / 12 PM, 24h input, malformed input and rollover dates rejected.
     - LA-only literals:
       - 2026-09-30 2:30 PM → `2026-09-30T21:30:00.000Z`
       - winter 2026-12-15 2:30 PM → `2026-12-15T22:30:00.000Z`
       - 2026-10-31 11:30 PM → `2026-11-01T06:30:00.000Z`
       - 2026-11-02 9:00 AM → `2026-11-02T17:00:00.000Z`
     - UTC-only: 2:30 PM → `14:30:00.000Z`.
  2. **`src/lib/__tests__/saveAppointmentPayload.test.ts`:**
     - start (with offset) and end instants, or null;
     - `user_id = created_by = agent_id`; `organization_id`, `status` Scheduled and `contact_id`/title/notes
       unchanged; no `type`; the activity row unchanged;
     - invalid time throws with ZERO inserts; an insert error throws.
  3. **`src/pages/__tests__/dialerAppointmentSave.test.tsx`:** real DialerPage save path, for Save and Save & Next.
     - Callback: exactly 1 `saveAppointment`, 1 `appointments` insert and 0 `addAppointment`.
     - **The shadow `start_time` equals the `advance_campaign_lead` `p_callback_due_at`,** with an offset guard,
       because an offset-less string would also parse locally in JS.
     - `created_by = user_id = USER`, and a silent refresh after the insert.
     - Appointment: the same checks, plus the expected start/end instants.
     - Failure: an appointments insert error → `toast.error`; the call save and advancement still happen; the
       success toast fires; no refresh.
  4. **Source contract:** DialerPage contains no `addAppointment(` call.
- **Verification:**
  - `npx tsc --noEmit`, plus the app `tsconfig.app.json` count vs the `main` baseline (90).
  - Under `TZ=UTC` and `TZ=America/Los_Angeles`:
    - the new tests;
    - dialerRenderStability, dialerTeamOpenWiring, dialerCallGate;
    - calendarAddAppointmentOwnership, reminderPopupRecipient, reminderEligibility;
    - contactFollowUps(+Queries), dashboardCallbacks, appointmentFilters, calendarPageListFilter;
    - fullScreenContactViewSchedule, taskDates;
    - the full suite vs the `main` baseline.
- **Docs after verification:**
  - AGENT_RULES #22: the ownership bullet's "Out-of-scope writers" clause becomes the fixed state. Legacy rows stay
    shifted until an approved repair.
  - A newest-first WORK_LOG entry.
  - This §19 as-built result.
- **Production:** none. After verification, a fresh read-only recount of the shadow candidates and a SEPARATE
  ID-bounded, fail-closed repair proposal. Any production mutation needs Chris's separate approval.
- **Known, not in scope (report only):**
  - existing rows stay shifted until repaired;
  - a silent refresh is skipped while another fetch is in flight, so the row then appears on the next 5-minute tick;
  - DialerActions shows `callbackDate` via `toISOString()`, which is off by a day beyond ±11 h zones;
  - FloatingDialer's writer is already correct;
  - google inbound all-day events are stored at UTC midnight;
  - the Dialer writes no `contact_name`.

### §19 review revisions (2026-09-30; independent read-only plan review — supersede the matching items above)

- **Writer scope confirmed:**
  - `saveCallData` `:3601`/`:3664` are the only live shadow writers. They are reached from Save, Save & Next
    (Personal and Team/Open) and both conversion paths, where `contact_id` is the new client id.
  - `autoSaveNoAnswer` / `handleAutoDispose` write no shadow. A callback-scheduler disposition named "no answer"
    auto-saves on selection and books no callback; this is unchanged and consistent with the canonical write.
  - FloatingDialer (native `type="time"`) is already correct.
- **Parity proven:**
  - The helper equals the canonical split-based parser for all 96 TimeSelect labels. This was checked on DST gap and
    overlap dates in LA, UTC, Santiago, Auckland, Chatham and Kolkata.
  - LA gap 2027-03-14 2:30 AM → `10:30:00.000Z`; LA overlap 2026-11-01 1:30 AM → `08:30:00.000Z`, the first
    instant.
  - The only divergence is years 0000–0099, where the canonical gives 19xx and the helper rejects. That needs a
    date caught mid-typing and is documented, not handled.
- **Refresh placement (replaces the per-path refresh):**
  - ONE `fetchAppointments({ silent: true })` after BOTH shadow blocks, only when at least one shadow save succeeded.
  - It sits outside the inner try/catch and is guarded as `?.(...)` with `.catch(() => {})`. `fetchAppointments`
    has no catch, and a missing function must never raise a false "may not have saved" toast.
  - Cost: one extra org-scoped ±180-day `select` per save that booked a shadow, and none for other saves.
- **Visible consequences of correct instants (a direct result of the fix; report, not scope creep):**
  - **Reminders.** A callback or appointment set within the reminder lead time (default 10 min) now pops the
    existing modal ReminderPopup soon after Save. Today in PDT these shadows are hours in the past and never
    remind. The immediate refresh only moves that moment from "within 5 min" to "now".
  - **Scorecard.** `AgentScorecardModal:58` counts `created_by` only, so new Dialer rows would count. It is
    currently not imported anywhere, so nothing is visible. Reports, org/Group leaderboards, GoalProgress and
    `getPerformance` use `COALESCE(created_by, user_id)` / `appointmentSetterOrExpression` and are unchanged.
  - **End at or before start.** This is possible today, e.g. a start of 11:45 PM, or a start changed after picking
    an end. It is not thrown on; noted as a known pre-existing issue.
- **Decisions (updated):**
  - **D-1 CalendarPage:** unchanged (leave untouched).
  - **D-2 appointment date prefill: recommendation changed to DEFER.** A local-today default in the evening lets an
    agent who picks "10:00 AM" without touching the date book a past appointment silently: no reminder, and it
    leaves the Follow-ups card at once. Today's accidental UTC-tomorrow default hides that. Fixing it properly
    needs a past-time warning (UI), which belongs in its own change. Alternative: include it with a non-blocking
    past-time warning toast.
  - **D-4 (new) immediate refresh: recommendation KEEP** the single silent refresh, accepting that a near-term
    callback reminds promptly. Alternative: drop it and rely on the existing 5-minute freshness.
- **Test additions:**
  - **Helper test:**
    - a table test of all 96 labels against a verbatim, commented copy of the canonical parser, on the DST gap and
      overlap dates;
    - LA literals for the gap, the overlap, 12:00 AM and 12:45 PM.
    - Its fail-first is only "module missing"; the real fail-first proof is the payload test and the page test.
  - **Source contract:** pins the two canonical `callbackDueAtISO` parse blocks (`saveCallData` and
    `proceedSaveAndNext`) unchanged, and requires no `addAppointment(` in DialerPage.
  - **Page test:**
    - exact string equality of `start_time` and `p_callback_due_at` (never `Date.parse`);
    - an offset guard on both `start_time` and `end_time`;
    - a spied `fetchAppointments` called exactly once;
    - cases: Personal Save and Save & Next, Team/Open Save & Next, a conversion (`contact_id` = client id), both
      schedulers (one refresh, two inserts), and the failure path.
  - **TZ commands:** `TZ=UTC npx vitest run …` and `TZ=America/Los_Angeles npx vitest run …`, recorded in the
    WORK_LOG, because LA-only cases skip in this UTC container and no CI runs vitest.
- **Docs additions (after verification):**
  - AGENT_RULES #22: name `dialer-api.saveAppointment` as also stamping `created_by`, and replace the
    "Out-of-scope writers" clause.
  - AGENT_RULES #23: note AgentScorecardModal's `created_by`-only count.
  - Fix the stale comment in `calendarAddAppointmentOwnership.test.tsx:325`.
  - Historical WORK_LOG lines are never rewritten.
- **Repair proposal note (for later):**
  - Identify shifted rows by `created_by IS NULL` plus the Main-Dialer shadow signature and a match to
    `campaign_leads`, not by a `created_at` cutoff; browser tabs running old code can keep writing after deploy.
  - Callback shadows take their exact instant from `campaign_leads.callback_due_at`. Dialer appointment rows have
    no canonical twin, so they need a separate decision.


### §19 as-built (2026-09-30; approved with D-1 leave CalendarPage, D-2 DEFER, D-3 this branch, D-4 keep the single silent refresh)

- **Branch:** `claude/dialer-appointment-timezone-created-by` from `main` `d675a4b1`. Committed locally only; not
  pushed, merged or deployed.
- **Decisions as applied:**
  - D-1: CalendarPage is untouched.
  - D-2: DEFERRED. The `aptDate` UTC-date prefill (`DialerPage.tsx`) is unchanged. Follow-up: "local-date
    appointment prefill" plus "explicit past-time validation/warning", as one change.
  - D-3: this branch.
  - D-4: ONE silent `fetchAppointments({ silent: true })` in `saveCallData`, only when at least one scheduler write
    succeeded. It is fire-and-forget: wrapped in `Promise.resolve(...).catch(() => {})` inside a try/catch, so a
    missing, throwing or rejecting refresh never turns a successful save into a failure, never shows the "may not
    have saved" toast, and never delays the call save, disposition or canonical advancement.
- **Files (application):**
  - NEW `src/lib/calendar/localDateTime.ts`: `parseWallClockTime`, `localDateTimeToDate`, `localDateTimeToIso`.
  - `src/lib/dialer-api.ts`: `saveAppointment` builds `start_time`/`end_time` with `localDateTimeToIso`, throws
    `"Invalid appointment date or time — nothing was saved"` BEFORE any write on malformed input, and adds
    `created_by: data.agent_id` (`user_id` stays `data.agent_id`). No `type`. The `contact_activities` row is
    unchanged. `convertTo24h` is removed.
  - `src/pages/DialerPage.tsx`: `const { fetchAppointments } = useCalendar();` replaces `addAppointment`. The
    `addAppointment` block after the appointmentScheduler write is removed. `schedulerWriteSucceeded` is set after
    each awaited `saveAppointment`, and the guarded refresh runs after the callback block. The dead
    `AppointmentModal` `onSave` no longer calls `addAppointment`; it refreshes after a successful save.
    `handleSaveCallback` (dead), the `aptDate` prefill and both canonical `callbackDueAt(ISO)` blocks are unchanged.
  - Comment only: `src/components/dialer/TimeSelect.tsx` and
    `src/contexts/__tests__/calendarAddAppointmentOwnership.test.tsx` (stale comment).
- **Files (tests):**
  - NEW `src/lib/calendar/__tests__/localDateTime.test.ts`: all 96 TimeSelect labels against a verbatim copy of the
    canonical parser on 10 dates, including the DST gap and overlap; edge and reject cases; LA-only and UTC-only
    literals.
  - NEW `src/lib/__tests__/saveAppointmentPayload.test.ts` (10): exact payload keys, `created_by = user_id =`
    agent, no `type`, activity row unchanged, malformed input throws with 0 inserts, insert error throws.
  - NEW `src/lib/__tests__/dialerAppointmentForcedLA.test.ts` (3): pins `TZ=America/Los_Angeles` in its own forked
    process (with a precondition test), so real Pacific/DST instants are checked even in a UTC run. It is the only
    guard against a helper that treats the wall-clock as UTC (e.g. appends "Z"), which UTC cannot distinguish; a
    naive offset-less value is also caught in any zone by the payload and page tests. Proven with a temporary
    naive-Z helper (then restored byte-identically).
  - NEW `src/pages/__tests__/dialerAppointmentSaveContract.test.ts` (8): no `addAppointment` outside whole-line
    comments; exactly two `saveAppointment(` and one refresh in `saveCallData`; refresh guarded by the flag, which
    is set only after each awaited write; both canonical parse blocks pinned verbatim;
    `callbackDueAt: callbackDueAtISO`; the writer uses the helper and stamps `created_by`/`user_id` with no `type`.
  - NEW `src/pages/__tests__/dialerAppointmentSave.test.tsx` (13): real DialerPage mount.
    - Personal Save and Save & Next (callback and appointment).
    - Both schedulers: 2 inserts, 1 refresh.
    - A failed shadow write does not block the save.
    - Conversion: `contact_id` is the client id.
    - Team/Open Save & Next: lock released.
    - Refresh reject, throw or missing: success toast, no false failure toast, no unhandled rejection.
    - Appointment-only failure: no refresh. Mixed failure: 1 refresh.
    - Time coverage (string comparisons, never `Date.parse`):
      - The 9 cases that write a callback shadow (Personal callback Save and Save & Next, both schedulers,
        conversion, Team/Open, the 3 refresh-isolation cases, mixed failure) assert the shadow `start_time` is
        string-equal to `p_callback_due_at`. Four of them (the two Personal callback cases, both schedulers,
        Team/Open) also apply the explicit offset guard; elsewhere equality with a `toISOString()` value already
        implies the "Z".
      - The two appointment cases assert exact `start_time`/`end_time` instants with the offset guard.
      - The failed-shadow case asserts the canonical `p_callback_due_at` instant only; the appointment-only failure
        case asserts no refresh, the call save and advancement, and no instant.
  - `src/pages/__tests__/dialerRenderStability.test.tsx`: the `useCalendar` mock now supplies `fetchAppointments`.
- **Before → after (LA, callback 2026-10-15 2:30 PM):** shadow `start_time` `'2026-10-15T14:30:00'` (naive; Postgres
  stores 14:30Z = 7:30 AM PDT, 7 h early) → `'2026-10-15T21:30:00.000Z'`, string-equal to `p_callback_due_at`. PST
  2026-12-15 2:30 PM → `22:30:00.000Z`; UTC 2:30 PM → `14:30:00.000Z`.
- **Results:**
  - Fail-first on `main` (the same 5 new/hardened files):
    - UTC: 23 failed, 6 passed, 2 skipped.
    - LA: 25 failed, 6 passed.
    - The helper and forced-LA files fail on import.
    - The 6 that pass are invariants that hold on both codebases.
  - Branch, the 7-file set (the new files plus dialerRenderStability and calendarAddAppointmentOwnership):
    - UTC: 71 passed, 9 skipped.
    - LA: 79 passed, 1 skipped.
  - Focused 65-file set:
    - Branch: UTC 940 passed / 29 skipped; LA 968 passed / 1 skipped; 0 failed in both.
    - `main`: UTC 908 passed / 20 skipped; LA 928 passed.
  - Full suite:
    - `main`: 249 files, 12 failed; 3842 tests, 1 failed; 1 unhandled error.
    - Branch: 254 files, 12 failed; 3892 tests, 1 failed; 1 unhandled error.
    - Both zones; the failed-file set is identical to `main`.
    - The 12 files are pre-existing Supabase-env import failures plus the `recordingRetentionVoicemail` "byte-identical
      to deployed v29" test.
    - The unhandled error is the pre-existing Twilio mock `findTwilioRemoteAudioElement` rejection, identical on `main`.
  - Typecheck: root `npx tsc --noEmit` 0 = 0; app `tsconfig.app.json` 90 = 90, with an identical error set.
- **Production (read-only, 2026-09-30 02:35 UTC):**
  - 71 appointments; 30 with `created_by` NULL.
  - 17 Main-Dialer shadows, all `created_by` NULL.
  - 4 shadows match a campaign callback, each exactly +07:00:00. 3 of them are future:
    - `2f5f498a-feb2-41de-afa2-2a2912e65c11`: 2026-10-12 10:30Z, due 17:30Z.
    - `47edce25-38d7-43ac-9772-472096d6fe01`: 2026-10-16 10:00Z, due 17:00Z.
    - `18858a30-72a4-4aea-98b4-2373664c012d`: 2026-10-27 15:00Z, due 22:00Z.
  - Past row `35cb701c-59dc-40bd-af57-b0f15784e9d1` (due 2026-09-21) is excluded.
  - All 4 belong to one agent and one org, with no external event.
  - No appointment was written or updated after 2026-09-29 22:49 UTC.
  - Repair: an ID-bounded, fail-closed DO block (re-verify 3 locked candidates → `start_time = callback_due_at`,
    `created_by = user_id` → row-count and postcondition checks). Status is untouched, so there is no workflow
    dispatch. It is PROPOSED ONLY and needs Chris's separate approval; nothing was mutated.

## §20. Reports Policies Sold source (2026-09-30) — BUGFIX; rev 2 APPROVED by Chris for branch implementation + isolated testing (§20.11 supersedes where they differ)

- **Authority / scope:** Chris's brief "BUGFIX — Reports Policies Sold uses the wrong source".
  - Base: `main` @ `5fc4649f` (re-checked 2026-09-30; includes #393 Reports, #395/#396 Group, #397 Dialer writer).
  - Branch `claude/reports-policies-sold-source-vqvh26`. **Only this plan is committed.** No implementation file edited,
    no migration created, no local or remote SQL executed beyond the read-only checks below.
  - Stop gate: no merge, no production migration, no deploy. Chris approves the production change separately.

### 20.1 Evidence (read-only, 2026-09-30; `BEGIN READ ONLY`, aggregates only, no PII, no writes)

- **Live function bodies (`md5(prosrc)`)** — these become the new migration's exact-preimage guard:
  - `public.get_report_call_summary(date,date,uuid)` `f221e1d470fc70ec92937be66be56e69` (equals the repo, per the
    2026-09-29 WORK_LOG record).
  - `public.get_report_call_volume(date,date,uuid)` `604abca3774fc10daa2c86faa9ff7524`.
  - `public.get_report_campaign_performance(date,date,uuid)` `9d151bf9ce31bd602af8317f2dd8e124`.
  - `public.get_profile_book_stats(text,text)` `38e98ae690b7dc781fadb5d1a858f11e` (read, never changed here).
  - `private.profile_parse_currency(text)` `dd42cd7b…`, `private.profile_parse_iso_date(text)` `be24ed08…`,
    `private.report_access(uuid)` `27116a40…`, `private.report_window(uuid,date,date)` `1107da18…`.
  - Before implementation, each repo body is loaded into a disposable local PG and its md5 compared with these; any
    mismatch STOPS the build and is reported (the repo must be the record of production).
- **Chris's organization (`a0000000-…0001`, agency zone `America/Los_Angeles`):**

  | Fact | Value |
  |---|---|
  | clients | 8 |
  | primary policies (evidence rule) | 8, 0 undated, 0 unassigned |
  | primary policies with `sold_date` 2026-09-01 … 2026-09-29 | **4** |
  | clients carrying `additional_policies` (any shape) | 0 (0 arrays, 0 elements, 0 malformed) |
  | wins created 2026-09-01 … 2026-09-29 (agency-local) | **2** |
  | September-sold primary policies whose client has NO win | 2 |
  | wins total / conversion-keyed / with `campaign_id` | 6 / 6 / 1 |
  | primary policies whose client has a campaign-bearing win | 1 of 8 (0 with >1 campaign) |

  Root cause confirmed: Reports counts `wins`; two September policies have no win.

### 20.2 The policy canon being mirrored (no new definition)

Source of truth: `src/lib/profile/normalized-policy.ts` + `public.get_profile_book_stats` (AGENT_RULES #34).

- **Primary** — a `clients` row in the org counts only with evidence: `nullif(btrim(carrier),'')` OR
  `nullif(btrim(policy_number),'')` OR `premium > 0` OR `face_amount > 0` OR `sold_date IS NOT NULL`. Sale date =
  `clients.sold_date` (a DATE; never converted through a time zone, never `created_at`).
- **Additional** — each element of `custom_fields->'additional_policies'` whose `jsonb_typeof = 'object'`, read through the
  empty-array-inside-LATERAL guard (#34: never a `WHERE` guard). Sale date =
  `private.profile_parse_iso_date(coalesce(entry->>'soldDate', entry->>'issueDate'))` — i.e. the legacy `issueDate` is used
  when `soldDate` is ABSENT, exactly as `get_profile_book_stats` does. The existing `private.profile_parse_*` helpers are
  REUSED, not copied.
- **Malformed** — container present and not an array (count 1 per client) + each non-object element; never a policy.
- **No usable sale date** → the policy is excluded from every dated Reports count and surfaced as `undated_policies`.
  Never bucketed by `created_at`, never guessed.
- **Window** — `sold_date BETWEEN v_win.start_date AND v_win.end_date` (the agency calendar dates `report_window`
  already validated). Date-only values stay calendar dates, so no DST/zone arithmetic applies.

**Two pre-existing TS↔SQL edge divergences found (decision D-1):** (a) a present-but-invalid or blank `soldDate` with a
valid `issueDate`: SQL does NOT fall back (coalesce picks the non-null string), TS does (`parse(soldDate) ?? parse(issueDate)`);
(b) `additional_policies: null` (JSON null): SQL counts it malformed, TS treats it as absent. Production has 0 rows of
either shape. **Recommendation:** Reports mirrors the SQL server canon (`get_profile_book_stats`) so the Agent Profile and
Reports can never disagree on the same row; both divergences get pinned by a SQL test and recorded as a follow-up
(align `normalized-policy.ts`), not changed in this bugfix.

### 20.3 Design

**New migration** `supabase/migrations/20260930120000_reports_policies_sold_normalized_source.sql` (authored version;
renamed to the production-stamped version after an approved apply, bytes unchanged — #35). The applied Reports
migration `20260929152553_…` is NOT edited.

1. **Preflight (refuse on drift or replay):** the three live md5s above, owner `postgres`, `prosecdef`, exact ACL
   `{postgres, authenticated, service_role}` for each; the two `profile_parse_*` helpers and `report_access` /
   `report_window` present with the md5s above; the new helpers must NOT already exist.
2. **`private.report_policy_facts(p_org uuid, p_agent_ids uuid[])`** — `STABLE`, `LANGUAGE sql`,
   `search_path = pg_catalog, pg_temp`, fully schema-qualified, REVOKEd from PUBLIC/anon/authenticated. One row per
   policy: `client_id, agent_id (= clients.assigned_agent_id), source ('primary'|'additional'), sold_date,
   campaign_id` (see 20.4). Rows are restricted to `clients.organization_id = p_org AND (p_agent_ids IS NULL OR
   assigned_agent_id = ANY (p_agent_ids))` — the SAME `agent_ids` `report_access` already resolved, so it cannot widen
   scope (NULL only for organization scope, exactly like calls/wins today).
3. **`private.report_policy_quality(p_org, p_agent_ids)`** — scope-wide (not windowed) `malformed_additional_policies`
   and `undated_policies`.
4. **`CREATE OR REPLACE` the three public RPCs** with identical signatures, `STABLE SECURITY DEFINER`, search path,
   grants. Each body is the applied body with only the `wins` CTE replaced:
   - `get_report_call_summary`: `w` ← policy facts dated in the window. `totals.policies_sold`,
     `by_agent[].policies_sold`, `unattributed.policies_sold` (policies whose client has no assignee — org scope only)
     and the roster union follow. New additive object `totals.policy_quality` `{undated_policies,
     malformed_additional_policies}` and `policy_source: 'normalized_policies'` in the payload.
     Dials-per-policy, Talk-minutes-per-policy and Top Performer are computed in the browser from these fields, so they
     follow automatically.
   - `get_report_call_volume`: `by_date[].policies_sold` = policies whose `sold_date` equals that local date.
     Same `policy_source` + `policy_quality`.
   - `get_report_campaign_performance`: see 20.4.
   - The disposition and lead-source RPCs have no policy field and are not touched.
5. **Postconditions** in the same transaction: new md5s recorded, ACLs exact, helpers unreachable by
   `authenticated`, legacy `rpc_report_*` still sealed (never re-granted).
6. **Rollback** `supabase/migrations/rollback/20260930120000_….rollback.sql`: guarded on the NEW md5s, restores the three
   preimage bodies verbatim from `20260929152553`, drops the two helpers, re-asserts ACLs and the legacy seal; verified
   to return exactly the preimage md5s. The existing `supabase/ops/reports_disable.sql` remains the emergency switch
   and still covers these functions.

### 20.4 Campaign Performance (decision D-2)

Current attribution evidence: `clients` has no `campaign_id`. The only lineage from a policy to a campaign is the
conversion win: `wins.idempotency_key = 'conversion:' || clients.lead_id` AND `wins.contact_id = clients.id` AND
`wins.campaign_id` is set (DialerPage path only; one per client by the unique key — unambiguous). Manually created,
imported, FloatingDialer and Contacts-page conversions have no campaign, and a failed celebration leaves no win at all.
In production only **1 of 8** policies has provable campaign lineage, so a campaign "Policies Sold" total cannot be
complete.

**Recommendation:** remove the `policies_sold` (COUNT(wins)) field from campaign rows and return instead
`attributed_policies` (normalized policies, dated in the window, whose client carries that conversion lineage — primary
and additional both count, because the one `additional_policies` writer is that same conversion) plus top-level
`policies_without_campaign` and `policy_attribution: 'conversion_lineage_only'`. UI column "Policies (campaign-attributed)"
with a note stating how many in-scope policies have no provable campaign. No campaign is ever inferred for a manual
client. Alternative (not recommended): show "unavailable" and no number at all.

### 20.5 Agent attribution limitation (documented, not fixed)

Policies are attributed to the client's CURRENT `assigned_agent_id` (the same column `get_profile_book_stats` and
`clients` RLS use). It is mutable: a client reassigned after sale moves its policies to the new agent for past
periods. `wins.agent_id` is sale-time but only exists for the subset of policies that have a win, so it cannot be the
source. Stated in AGENT_RULES #38 and the UI footnote ("credited to the client's current agent").

### 20.6 Frontend (labels, validation, tests — no computation change)

- `reports-schemas.ts`: accept `policy_source` (literal `'normalized_policies'`, required so a stale win-based payload is
  refused as `unavailable`, never shown under the new label), `policy_quality`, and the new campaign fields.
- `stat-computations.ts`: "Policies sold" subtitle `policies (wins)` → `stored policies`; Dials / Talk minutes per policy
  and Top Performer unchanged in formula.
- `PoliciesSoldChart.tsx`: footnote "Counted from stored client policies by sale date … credited to the client's current
  agent", plus a data-quality line when `undated_policies` / `malformed_additional_policies` > 0.
- `CampaignPerformance.tsx`: the attributed column and unattributed note; CSV header matches.
- `AgentPerformanceCards.tsx`: note text only (no longer "policies won").
- `Reports.tsx`: export label only if it says wins.

### 20.7 Tests

SQL (new `supabase/tests/reports_policy_facts.sql`, run by `scripts/run_reports_rpc_tests.sh` after the existing suite;
harness gains a production-shaped `clients` table — `policy_type NOT NULL DEFAULT 'Term'`, `premium/face_amount DEFAULT 0`,
`carrier/policy_number DEFAULT ''`, `sold_date date`, `custom_fields jsonb`, `lead_id`, `assigned_agent_id` — and the two
`profile_parse_*` helpers extracted verbatim from `20260919183544`):

- A converted client, 1 primary + 1 win → 1. B manual client, valid primary, no win → 1.
  C 1 primary + 2 valid additional + 1 win → 3. D no evidence (import defaults) → 0.
- E additional with only `issueDate` in range → counted on that date (and the D-1 divergences pinned).
- F string container / JSON null / non-object elements → 0 phantom policies, `malformed_additional_policies` exact.
- G primary sold outside the range → excluded. H additional sold outside → excluded; undated → `undated_policies`, not
  in any day.
- I own / team / organization and single-agent filters: counts never include another scope's clients; an out-of-scope
  `p_agent_id` still 42501; unassigned clients only in organization scope's `unattributed`.
- J September shape: 4 dated policies, 2 wins → totals 4, by_date sums 4, Top Performer from policies.
- Campaign: lineage-attributed policies counted per campaign; manual client never attributed; `policies_without_campaign`.
- Existing `reports_rpc.sql` policy assertions (T3/T4/T6/T8/T9/T11) re-seeded with clients so they assert policy
  counts; the wins fixtures stay to prove wins are ignored.
- **Mutation controls (runner):** 2g — the summary's policy CTE reverted to `COUNT(wins)` → must fail (A–C/J);
  2h — volume reverted → must fail; 2i — the additional-policies branch removed → must fail C;
  2j — the evidence rule dropped (every client counts) → must fail D. Plus drift, replay and rollback proofs for the
  new migration; PG16 locally, PG17.6 in CI (`reports-backend.yml`).

Vitest: fixtures + `reportStatComputations.test.ts` (Policies sold, Dials per policy sold, Talk minutes per policy,
Top Performer from policy counts), `reportsContracts.test.ts` (schema requires `policy_source`; a wins-shaped payload is
refused), `reportsPage.test.tsx` (chart totals, campaign column label/unattributed note, quality note).

Verification run: Reports SQL suite + new regressions; `scripts/run_profile_rpc_tests.sh`;
`normalizedPolicy.test.ts`; Reports Vitest; full Vitest vs `main`; `npx tsc --noEmit` AND
`npx tsc -p tsconfig.app.json --noEmit` vs `main`; ESLint on touched files; `npm run build`.

### 20.8 Files (exact; nothing else is touched)

- **New:** `supabase/migrations/20260930120000_reports_policies_sold_normalized_source.sql`;
  `supabase/migrations/rollback/20260930120000_reports_policies_sold_normalized_source.rollback.sql`;
  `supabase/tests/reports_policy_facts.sql`.
- **Modified (SQL/test infra):** `supabase/tests/reports_harness.sql`, `supabase/tests/reports_rpc.sql`,
  `scripts/run_reports_rpc_tests.sh`, `.github/workflows/reports-backend.yml` (only if its path filter needs the new files).
- **Modified (app):** `src/lib/reports-schemas.ts`, `src/lib/stat-computations.ts`,
  `src/components/reports/PoliciesSoldChart.tsx`, `src/components/reports/CampaignPerformance.tsx`,
  `src/components/reports/AgentPerformanceCards.tsx`, `src/pages/Reports.tsx` (label only, if needed).
- **Modified (tests):** `src/lib/__tests__/reportsFixtures.ts`, `src/lib/__tests__/reportStatComputations.test.ts`,
  `src/lib/__tests__/reportsContracts.test.ts`, `src/pages/__tests__/reportsPage.test.tsx`.
- **Docs:** `WORK_LOG.md` (newest first), `AGENT_RULES.md` (#38 metric canon: Policies Sold = normalized stored policies by
  sale date, never wins; #34 and #17 cross-references amended for Reports only; Leaderboard/Dialer keep wins), this plan.
- **Untouched:** Dialer, Twilio, queue/locks, dispositions, `ConvertLeadModal`, conversion, win celebration, Dashboard,
  Leaderboard, `get_profile_book_stats`, `normalized-policy.ts`, all RLS, all data. No win is backfilled.

### 20.9 Release (for later approval) and expected result

- Expected after release, Chris's org, 2026-09-01 … 2026-09-29, organization scope: `totals.policies_sold = 4`
  (4 primary + 0 additional), `by_date` sums to 4, `policy_quality` 0/0; Dials per policy sold = calls made ÷ 4.
- Sequence: CI green → merge → read-only preflight (md5s, 0 active dialer sessions) → `apply_migration` (Chris's
  exact approval) → verify md5s/ACLs and an authenticated September read = 4 → Vercel production deploy of the
  frontend. Between the migration and the deploy the old UI still renders summary/volume (now correct numbers) and the
  campaign panel shows its truthful error state (schema mismatch), never a wrong number.
- Rollback: apply the rollback as a NEW migration (restores the win-based bodies exactly); or the existing
  `reports_disable.sql` for "Reports unavailable, legacy sealed".

### 20.10 Decisions for Chris

- **D-1** Edge-case semantics: mirror the SQL server canon (`get_profile_book_stats`) — recommended — or the TS module.
- **D-2** Campaign Performance: campaign-attributed policies via conversion lineage + explicit unattributed count
  (recommended), or "unavailable".
- **D-3** Accept current-assignee attribution with the documented limitation (recommended; no schema change).
- **D-4** Frontend refuses payloads without `policy_source` (recommended) — makes the release order migration → frontend.

### 20.11 Rev 2 — Chris's approval with required adjustments (2026-09-30; supersedes 20.3–20.10 where they differ)

Approval covers branch implementation and isolated local testing only: no merge, production SQL, migration apply,
deploy, data or configuration change. Main re-checked: still `5fc4649f`; no concurrent branch touches Reports SQL.
Repo bodies built locally on PG16.13 hash to the live md5s in 20.1 (summary `f221e1d4…`, volume `604abca3…`, campaign
`9d151bf9…`, `report_access` `27116a40…`, `report_window` `1107da18…`).

1. **Source / sale date (D-1 = server canon).** Normalized stored policies exactly as `get_profile_book_stats`
   (20.2), reusing `private.profile_parse_iso_date`; `coalesce(soldDate, issueDate)` before parsing; JSON-null
   container counts malformed. Both SQL-vs-TS discrepancies are pinned by SQL tests; aligning
   `normalized-policy.ts` is a separate follow-up; Profile behaviour is untouched. Undated policies are never dated by
   `created_at` or a guess. Quality counts (`undated_policies`, `malformed_additional_policies`) are returned under
   `policy_quality` with `basis: 'scope_wide_all_time'` and labelled in the UI as "across this scope, all dates — not
   known to belong to this period". Dialer, Leaderboard and Dashboard keep event (wins) semantics.
2. **Campaign attribution (D-2).** Verified before coding: `mergeCustomFieldsOnConversion`
   (`src/lib/supabase-conversion.ts:28-44`, via `convert_lead_to_client_atomic`, which stamps `clients.lead_id`) is the
   only code that writes an `additional_policies` array; every other path carries the key by reference
   (`supabase-clients.ts`, `teamOpenLeadEdit.ts`, `FullScreenContactView.tsx`) and `import-contacts` never writes it.
   The assumption holds, so attribution proceeds. Per client (one lateral row, so no join can multiply policies):
   attributed to campaign X only when, among same-organization wins with `contact_id = client.id` and a non-null
   `campaign_id`, exactly one carries `idempotency_key = 'conversion:' || clients.lead_id`, all of them name the same
   campaign X, and X is a campaign of the same organization. Otherwise (no lineage, conflicting campaigns,
   foreign-organization campaign, manual/imported client with no `lead_id`) the client's policies are counted in
   `policies_without_campaign`. Campaign rows lose the `policies_sold` (COUNT(wins)) field; they carry
   `attributed_policies`; the payload carries `policies_in_period`, `policies_without_campaign` and
   `policy_attribution: 'conversion_lineage_only'`. UI: "Policies (campaign-attributed)" with the note "Conversion-lineage
   attribution only: not complete campaign sales attribution and not proof the campaign caused the sale." No ROI, no
   conversion rate.
3. **Current assignment is not seller credit (D-3).** Per-agent policy counts are "Policies (current assignment)" in
   Agent Performance, Agent Efficiency and every CSV (metadata `Note` rows state the basis). Top Performer becomes
   **"Most policies — current assignments"**. "Dials per policy sold" and "Talk minutes per policy sold" are shown ONLY
   for organization scope with no agent filter, described as "calls (or talk minutes) in the period ÷ dated stored
   policies in the period"; for own/team scope or an agent filter they are unavailable ("Not available: policies are
   credited to current assignment, not the original seller"). Reassignment regression added (SQL + Vitest). No seller
   ledger, ownership rewrite or win backfill.
4. **Fail-closed recovery (supersedes the 20.3.6 / 20.9 rollback).** Restoring the preimage bodies is NOT a production
   rollback: an old tab would accept win counts. Procedure, each step a NEW migration with Chris's approval:
   (a) `supabase/ops/reports_disable.sql` (unchanged) — revokes all six `get_report_*` from authenticated; old AND new
   tabs render "Reports are temporarily unavailable"; legacy stays sealed.
   (b) Optional, only while disabled: the preimage fixture
   `supabase/migrations/rollback/20260930120000_…rollback.sql` — refuses unless all six are client-disabled, restores the
   win-based bodies verbatim, drops the two helpers, and leaves everything disabled.
   (c) Re-enable only via `supabase/ops/reports_enable.sql`, now guarded: it refuses unless summary / volume / campaign
   carry the verified policy-based bodies (exact md5s). So the only path back is re-applying the forward migration
   (which preserves whatever ACL state it finds, i.e. stays disabled) and then enabling.
   Legacy `rpc_report_*` stay sealed at every step. Tested locally end to end; the fixture is never described as a
   standalone production rollback.
   Frontend: `policy_source: 'normalized_policies'` is required by the new schema (a win-based payload → `unavailable`);
   a disabled function (`permission denied for function`) → `unavailable` for old and new code alike.
5. **Release sequence (for separate approval; nothing changed or deployed now).** Facts: the Vercel production project
   deploys `main` automatically through its Git integration (every prior release, e.g. `dpl_4Lu4ibn8…`); the Supabase
   GitHub integration's "Deploy to production" is DISABLED (AGENT_RULES #30), so merging never applies a migration —
   migrations go only through the deliberate MCP `apply_migration`. Therefore "merge, then apply" is frontend-FIRST.
   Designed to be order-safe:
   - New frontend + old functions: the summary / volume / campaign panels show "unavailable" (no `policy_source`),
     never win counts under the new labels; other panels are unaffected.
   - Old tab + new functions: summary and volume parse (field names unchanged) and show the correct policy counts,
     but with the old labels ("policies (wins)", "Top performer", per-agent dials-per-policy); the campaign panel
     fails validation (no `policies_sold`) → unavailable. A reload is required; stated in the release note.
   - Controlled order: (1) CI green on the PR; (2) read-only preflight (live md5s = 20.1, 0 active dialer sessions);
     (3) merge → Vercel production READY (new UI, three policy panels "unavailable"); (4) `apply_migration` with the
     exact file; (5) verify md5s/ACLs + an authenticated September read = 4; (6) ask signed-in users to reload.
     Neither order depends on winning a deployment race. Integration settings are not changed.
6. **Verification** as listed in the approval; pre-existing failures reported separately.

**Revised exact file list (rev 2):**
- New: `supabase/migrations/20260930120000_reports_policies_sold_normalized_source.sql`;
  `supabase/migrations/rollback/20260930120000_reports_policies_sold_normalized_source.rollback.sql` (preimage fixture);
  `supabase/tests/reports_policy_facts.sql`.
- Modified SQL/ops/test infra: `supabase/ops/reports_enable.sql` (policy-body guard); `supabase/tests/reports_harness.sql`
  (production-shaped `clients`, win `idempotency_key`); `supabase/tests/reports_rpc.sql` (policy expectations);
  `scripts/run_reports_rpc_tests.sh` (policy migration, suite, mutations, drift/replay, recovery proof);
  `.github/workflows/reports-backend.yml` (path filter, if needed).
- Modified app: `src/lib/reports-schemas.ts`, `src/lib/stat-computations.ts`, `src/lib/reports-export.ts` (notes rows),
  `src/pages/Reports.tsx` (policy notes on exports, summary export labels), `src/components/reports/PoliciesSoldChart.tsx`,
  `src/components/reports/CampaignPerformance.tsx`, `src/components/reports/AgentPerformanceCards.tsx`,
  `src/components/reports/AgentEfficiency.tsx`.
- Modified tests: `src/lib/__tests__/reportsFixtures.ts`, `reportStatComputations.test.ts`, `reportsContracts.test.ts`,
  `reportsExportFormat.test.ts`, `reportsQueries.test.ts` (if needed), `src/pages/__tests__/reportsPage.test.tsx`.
- Docs: `AGENT_RULES.md` (#38, cross-refs in #17/#34), `WORK_LOG.md` (prepended), this plan.

### 20.12 As built (2026-09-30) — branch `claude/reports-policies-sold-source-vqvh26`; NOT merged, NOT applied, NOT deployed

- **Migration (NEW; the applied `20260929152553` is byte-identical to main, pinned by test):**
  `supabase/migrations/20260930120000_reports_policies_sold_normalized_source.sql`, SHA-256
  `b4cfc36c2b0eb370435a29456f08259ea0dfebc4ac18f6e80bb046477e1118a0` (42,160 bytes). Authored version; `apply_migration` will
  stamp its own version, and the filename (plus runner/test references) is reconciled afterwards with bytes unchanged (#35).
  - Preflight: live md5s of summary `f221e1d4…`, volume `604abca3…`, campaign `9d151bf9…`, `report_access` `27116a40…`,
    `report_window` `1107da18…`, `profile_parse_iso_date` `be24ed08…` (all equal to the repo build on PG16.13); owner/SECURITY
    DEFINER/STABLE/search_path; ACL exactly enabled or exactly disabled; clients/wins column shape; replay refusal.
  - Three private helpers; three `CREATE OR REPLACE` bodies generated from the applied bodies by exact single-occurrence
    replacements of the wins source only. Resulting body md5s: summary `826736e666a12d0d85ec3797b2556792`, volume
    `b4f7d891d7fb29962c86b668a1a2aee6`, campaign `ad2e005906f5d38dc1ee0308ad368f04` (embedded in the enable guard and the fixture).
  - Postconditions: metadata, ACL unchanged from preflight (never re-enables), no body reads `public.wins`, helpers
    client-unreachable, legacy sealed.
- **Recovery files:** preimage fixture `supabase/migrations/rollback/20260930120000_…rollback.sql` SHA-256
  `5bdb986618e42aac0d22833f618b3d8d49eab95d779d9723e5e2d76b22f1c771` (refuses unless all six `get_report_*` are
  client-disabled; restores the three preimage bodies verbatim; drops the helpers; stays disabled). `supabase/ops/reports_enable.sql`
  SHA-256 `16770f3da54a2fad1942f19732c27ea1ba64e831f5cf5b95350b11726d9f9885` gains the POLICY-SOURCE GUARD before any grant.
  `supabase/ops/reports_disable.sql` unchanged (`8cc967c4…`).
- **Additional-policy writer assumption re-verified before coding** (see 20.11.2) — holds.
- **Frontend:** schema requires `policy_source` / `policy_basis` / `policy_quality` (summary), `policy_source` / `policy_quality`
  (volume) and the campaign lineage fields; one wording module `src/lib/reports-policy-text.ts` (new — added to the 20.11 list)
  for on-screen notes and CSV `Note` rows; "Most policies — current assignments"; "Policies (current assignment)";
  "Policies (campaign-attributed)"; per-policy ratios organization-unfiltered only.
- **Expected production result (Chris's org, 2026-09-01 … 2026-09-29, organization scope, from the 20.1 read-only facts):**
  `totals.policies_sold = 4` (4 primary, 0 additional; wins would say 2); `by_date` sums to 4; `policy_quality` 0 / 0;
  Dials per policy sold = outbound calls made ÷ 4; Campaign Performance: at most 1 of those 4 can be campaign-attributed
  (only 1 of the org's 8 policies has a campaign-bearing conversion win) and the rest appear in `policies_without_campaign`.
  These are predictions from read-only aggregates; they are verified only after an approved apply.
- **Remaining limitations:** current-assignment attribution (no seller ledger); conversion-lineage-only campaign attribution;
  the TS/SQL edge divergences (follow-up: align `normalized-policy.ts`); Dialer header / Leaderboard / Group still count
  wins or clients by design; old tabs need a reload after release; `report_policy_quality` re-reads the facts (fine at
  current volume; revisit with an index plan if client counts grow by orders of magnitude).


### 20.13 ChatGPT takeover — final privacy and fixture corrections (2026-10-02)

Chris explicitly asked ChatGPT to implement and complete the two review corrections because Claude is unavailable.
Branch: `codex/reports-policy-final-fixes-20261002`, based on `037ec13e`. Production remains read-only; exact production
migration and merge approval remain separate under #28.

Intended files: the UNAPPLIED policy migration, its disabled-only rollback, reports_enable.sql, SQL runner,
reports_harness.sql, reports_rpc.sql, new reports_fixtures.sql, new reports_campaign_visibility.sql, new fixture
setup guard tests; Reports campaign/disposition schemas and labels, shared export notes, fixtures and page/contract
tests; isolated GitHub verification workflow; AGENT_RULES, WORK_LOG and this section. No applied SQL bytes change.

- One private visibility resolver mirrors the live campaigns_select policy and validates the actual actor. Both
  campaign performance and the disposition by-campaign breakdown use it, since inspection found the same name
  exposure in both. Policy counts and call counts remain scoped independently; hidden campaign metadata never
  leaves the server. Unavailable attribution combines absent, ambiguous and restricted links without identifying them.
- Fixture setup is separated from assertions and must succeed before any mutant is exercised. An injected broken
  fixture must stop the runner, never count as a killed mutant. Production preflight/postcondition guards are intact.
- Tests run against disposable localhost PostgreSQL with synthetic data and read-only repository credentials where
  possible. Temporary workspace/bootstrap tooling is removed from the final PR. No production tests or data writes.


### 20.14 Production release (2026-10-02) — supersedes earlier NOT APPLIED status

PR #399 is merged as e04eb16dc6fc70734f85868ab5235186d0ce4813. The production frontend is READY.
The exact reviewed policy migration is applied as version 20261002160849, with SQL SHA-256
15355717f39fe2cb6b33386334d785f672e167ea5774866322b262dcd9d551d5 (51,115 bytes).
Forward and rollback filenames are reconciled to that version without changing SQL contents.
Authenticated database-context reconciliation now confirms September 1–29 Policies Sold = 4,
daily chart = 4, and current-assignment agent counts 2 / 1 / 1. Private helpers and legacy seals
are verified; advisors were run. No customer rows or unrelated runtime behavior were changed.
Full release evidence, tested-head references and limitations are recorded in
docs/plans/2026-09-28-reports-analytics/POLICIES_RELEASE_2026-10-02.md.
Signed-in browser interaction is still unverified; old tabs should reload.


---

## §21. Team campaign lead visibility — display-only scope (October 2, 19:22 LA)

Chris clarified and approved: current Team leads show the existing full details grid without waiting for a call to connect; keep locking and ownership logic unchanged. The new manager review workflow and full-record access expansion are withdrawn from this release.

Implementation and release checks: `docs/plans/2026-09-29-team-campaign-visibility/implementation_plan.md`. Display-only changes retain canonical current-lock confirmation, stale-load masking, and existing Edit/Sold/Convert gates. No new RPC or Contacts read permission. Existing authorization may still limit master fields; retain the campaign-copy notice. The two earlier applied migrations remain recorded and are not rerun. Pending P2 and its frontend hook are removed. PR #401 is the narrowed review/release surface.


## §22. Floating dialer disposition agency scoping — APPROVED October 3, 2026

Chris explicitly approved the seven-file plan at 08:35 PDT for isolated implementation and verification. No publication, merge, deployment, or production mutation is authorized. Plan of record follows; approval supersedes its original awaiting-approval status.

# BUGFIX — Floating dialer disposition agency scoping

Date: October 3, 2026 (America/Los_Angeles)
Status: Proposed implementation; awaiting Chris's explicit approval
Repository: cgarness/agentflow-life-insure
Reviewed main: `40e0deaed008dafb3674235930bf7bb941546989`

## Outcome and authorization

The floating dialer will show the current agency's configured dispositions and conversion metadata. It will retain the existing layout, configured labels/colors/order, canonical disposition UUIDs, callback handling, conversion flow, and server-authoritative DNC persistence.

This document authorizes no implementation by itself. Chris requested the investigation and plan, and explicitly required approval before application edits or backend changes. This turn creates the review plan only. After approval, implement on an isolated branch and run local verification. Publication, merge, deployment, live customer calls, and production mutation remain outside this approval.

## Evidence and source review

- Reviewed repository rules, VISION.md, newest WORK_LOG.md entries, current FloatingDialer.tsx, disposition and pipeline services, disposition persistence, useOrganization, existing floating-dialer tests, and the current TwilioContext outbound path and guards.
- GitHub main still equals the reviewed local checkout. The source checkout was clean.
- `FloatingDialer.tsx` directly loads all RLS-visible dispositions and lead pipeline stages in two mount-only effects. Neither lookup has an organization filter; neither reports load failure.
- `dispositionsSupabaseApi.getAll(organizationId)` already requires an organization, filters explicitly, preserves configured order, and throws on query error. Its domain fields use camelCase.
- `pipelineSupabaseApi.getLeadStages(organizationId)` already scopes by organization and lead pipeline type and throws on query error. The new loader must require context itself because that service returns an empty array when organization is missing.
- Live read-only evidence collected in this conversation: Chris's home agency has six dispositions, with no duplicates. Other agencies have same-label rows. The live dispositions SELECT policy permits Super Admin cross-agency reads, so RLS cannot substitute for the missing UI query filter.
- The live `advance_campaign_lead` function resolves disposition UUID and actor organization together and raises "Disposition not found" on mismatch. Preserve this database protection.
- 1,669 home-agency calls with resolvable disposition IDs had zero foreign-agency references. This is a bounded reference audit, not proof of completeness or correctness of all historical outcomes.
- PR #402 shipped the DNC fix. WORK_LOG records migration 20261003043122, webhook v36, and frontend e5c15f7. The new plan does not revise those deployed database/telephony artifacts.

Source: https://github.com/cgarness/agentflow-life-insure/tree/40e0deaed008dafb3674235930bf7bb941546989

## Concurrent work

Open PRs checked: #398 underwriting, #383 leaderboard resilience, #382 containment records, #381 leaderboard work log, #378 Google OAuth, and #294 AI testing. Their retrieved changed-file lists do not overlap FloatingDialer or its disposition test. Several overlap shared documentation; #378 and #294 also touch root implementation_plan.md.

Preserve unrelated documentation byte content when adding this task. Recheck main, open changes, and the work log immediately before implementation and again before publication. This check does not establish the absence of unpublished work in other agents' workspaces.

## Implementation design

### 1. Load one complete, scoped configuration

Add `useFloatingDialerDispositions.ts`, kept under 200 lines where practical.

- Accept the resolved agency ID and authenticated user identity. No read occurs while either required context is absent.
- Reuse `dispositionsSupabaseApi.getAll` and `pipelineSupabaseApi.getLeadStages`. Do not modify those shared services.
- Adapt their returned objects to the existing floating-dialer field names and `isConvertedDisposition` shape. Preserve UUID, name, color, order, note requirements, callback flag, automation metadata, and pipeline-stage reference.
- Commit a configuration snapshot only when both reads succeed for the same current request and identity. A pipeline lookup error must never make Sold appear non-converting.
- Use an explicit request generation and scope identity. A superseded request, unmount, or A → B → A transition cannot publish an older result.
- Derive visible options synchronously from the current scope and snapshot identity. Waiting for an effect to clear old state is insufficient: there must be no render in which agency B sees agency A's options.
- Distinguish unresolved context, loading, valid empty configuration, error, and ready. Retry starts a new generation; repeated retry cannot let an older request overwrite it.
- No polling, storage persistence, new dependency, or global cache is required.

### 2. Integrate with the existing wrap-up

Replace the two unscoped effects in FloatingDialer with the hook.

- Keep the same two-column disposition grid.
- Show concise loading, empty, or failure text in the existing wrap-up area. Include a Retry action for failure/empty configuration.
- Derive selection validity from the active configuration identity, not just a matching label or UUID. Clear the previous selection when scope changes.
- Save & Close is enabled only for a ready, current configuration and a valid selected UUID, in addition to existing form requirements.
- Apply the same readiness/scope checks inside the save handler; a disabled button alone is insufficient.
- Bind pending wrap-up and conversion callbacks to the call's original user/agency context and call ID. A configuration switch must not retarget the old call to the new agency. Recheck context after asynchronous work before subsequent actions.
- Preserve wrap-up, notes, and the existing call ID after ordinary load/save failures in the same context. Do not expose an earlier user's draft after an account change. A changed identity blocks the pending save instead of reporting success.
- Keep canonical server persistence and PR #402's duplicate-save guard, idempotent call operation ID, conversion retry behavior, and success-only reset.
- Do not deduplicate by name or introduce hardcoded disposition lists.

No form fields are added. Existing validation behavior remains; if a form schema must change, use Zod. Use Tailwind for new UI. Preserve existing configured dynamic colors without a styling refactor.

## Exact proposed repository file list

| File | Proposed change |
| --- | --- |
| `src/components/layout/FloatingDialer.tsx` | Replace unscoped configuration effects, wire status/retry UI, and guard selection/save/conversion against stale scope. |
| `src/hooks/useFloatingDialerDispositions.ts` (new) | Scoped configuration loading, mapping, complete snapshot state, and request lifetime guards. |
| `src/hooks/__tests__/useFloatingDialerDispositions.test.tsx` (new) | Mixed-agency lookup and asynchronous scope/load/error regression coverage. |
| `src/components/layout/__tests__/floatingDialerDisposition.test.tsx` | Extend the existing real-component harness for scope, status, canonical-ID save, draft retention, callback, and conversion regressions. |
| `AGENT_RULES.md` | Add a short clarification under agency scoping: floating-dialer configuration must be explicitly scoped, including Super Admin, and stale configurations cannot save. |
| `implementation_plan.md` | Append this task and its approval/as-built record without replacing unrelated plans. |
| `WORK_LOG.md` | Add a newest-first implementation/verification entry after work is complete. |

Read/reuse only: `src/lib/supabase-dispositions.ts`, `src/lib/supabase-settings.ts`, `src/lib/dialer-api.ts`, `src/lib/dialer-disposition.ts`, `src/lib/report-utils.ts`, `src/hooks/useOrganization.ts`, and `src/contexts/TwilioContext.tsx`.

No migration, database function, RLS, Edge Function, package/lockfile, DialerPage, or TwilioContext edit is planned. Disclose any newly necessary file before editing it.

## Verification after approval

Use isolated synthetic fixtures with external boundaries mocked; never call customers or mutate production to verify this fix.

1. A Super Admin fixture exposes two agencies with identical names and different IDs/colors. Assert the actual service/query boundary applies organization filters to both configuration tables and that only the requested agency's rows reach the UI.
2. Cover missing organization, delayed resolution, user changes, A → B, A → B → A, out-of-order results, unmount, rapid retry, and stale errors after a successful newer result.
3. Test disposition failure, pipeline failure, valid empty results, retry recovery, and prevention of partial configuration use.
4. Verify configured IDs, labels, colors, order, note constraints, callback flags, and conversion references survive mapping. Do not test by name-only deduplication.
5. Verify both disabled-state and handler-level rejection of stale selection. No canonical RPC or conversion starts from unavailable or mismatched configuration.
6. Verify a successful selection submits its canonical disposition UUID and original call ID; save failure retains wrap-up and notes and retry creates no additional call.
7. Preserve and extend the existing Sold conversion-gate/retry test. Cover context changing while conversion is pending and stale conversion completion.
8. Cover the existing callback path, including responsible user/creator stamping, and retain DNC failure/replay tests. The appointment-scheduler feature gap below remains excluded.

Planned checks:
- Focused Vitest runs for the new hook and existing floating disposition suite.
- Existing `src/lib/dialer-disposition.test.ts`, `src/utils/dncCheck.test.ts`, and `src/lib/twilio-dnc-admission.test.ts`.
- `npx tsc --noEmit`.
- `npx tsc -p tsconfig.app.json --noEmit`; compare with the exact unchanged base because root tsc alone does not prove application typing.
- Targeted lint and `npm run build`.
- Review the diff to confirm no telephony, backend, dependency, or unrelated UI changes.

The latest work log reports 88 existing app TypeScript diagnostics versus an earlier baseline of 90. That is historical evidence, not this task's result; establish the actual same-base comparison after approval. Broaden testing only if these checks identify a concrete remaining risk.

## Preserved behavior and risks

- Browser Voice.js remains the outbound call initiator. TwilioContext continues to own call creation, re-entrancy, DNC admission, status handling, and lifecycle; Twilio webhooks own canonical duration.
- Database authorization remains authoritative. Frontend filtering is an additional correctness boundary, not replacement RLS.
- A failure to load either configuration source temporarily blocks disposition submission until Retry succeeds. This prevents an incomplete configuration from changing the interpretation of Sold.
- Existing pending-call protection must be preserved through asynchronous conversion and retries. Context changes may require returning to the original valid context; they must never silently move a draft or call between agencies.
- No disposition deletion, historical repair, name-based coalescing, or production cleanup is needed.

## Separate findings — not part of this approval

1. FloatingDialer loads and renders callback scheduling but omits `appointment_scheduler`; its Appointment Set button therefore lacks the main Dialer's scheduling parity. Fixing that adds workflow behavior and needs a separate task.
2. DialerPage's disposition list is scoped, but its separate `pipelineStagesConversion` query is unscoped and has an organization-independent query key. This is a related follow-up; this narrowly scoped plan does not edit the main Dialer.
3. The existing floating-dialer tests use mocks whose `.eq()` calls do not filter fixture rows. New tests must verify the actual scope behavior instead of allowing that mock to hide the defect.

## Context snapshot and approval

Changes made this turn: this review plan only.
Decisions: reuse scoped services; require complete current configuration; preserve layout and PR #402.
Migrations/deployments/production changes: none.
Verification: source and concurrency review completed; implementation checks not run because application edits await approval.
Blocker: explicit implementation approval required by Chris's FIRST step 4 and AGENT_RULES workflow §8.
Next: approve the seven-file implementation and isolated verification scope. Publication, merge, deployment, and any production mutation require their own explicit authorization.

### §22 as built — October 3, 2026

Chris approved implementation and isolated verification at 08:35 PDT. The seven-file implementation is complete on `codex/floating-dialer-agency-scope`, based on `40e0deaed008dafb3674235930bf7bb941546989`. No files beyond the approved list were changed in the candidate.

- New 85-line hook reuses both existing organization-scoped services, adapts their fields, waits for both results, and publishes only a complete current request snapshot. No dependency, shared-service, database or telephony change.
- Snapshot identity is checked during render and inside asynchronous continuations; account/agency/request changes immediately invalidate visible options and selection. Loading, valid empty, failure and Retry stay inside the existing wrap-up layout.
- Wrap-up is bound to the original call's user/agency. Foreign-context notes stay hidden. Pending conversion callbacks and subsequent save effects require the same current configuration and call. Ordinary persistence failures retain the call, draft and converted client for retry.
- Verification: all 54 focused tests pass across five files; no React act warnings/unhandled errors in the final run. The mixed-agency duplicate-button regression fails against the unchanged base and passes with the fix. Root tsc and build pass. App tsc retains exactly 88 base diagnostics after line/column normalization. Targeted lint has zero errors and the single pre-existing FloatingDialer dependency warning; build retains its existing large-chunk warning.
- Source and concurrency recheck: main is unchanged. Open PR code files do not overlap the floating-dialer changes; shared-doc merge conflicts remain possible. Preserve all unrelated work when eventually publishing.
- Scope review: PR #402's canonical persistence, DNC enforcement, Twilio re-entrancy/call creation/status/duration ownership and all backend files are unchanged. No production data/settings modifications, live calls, migration, Edge deploy, frontend deploy, or remote publication occurred.
- Appointment Set scheduling parity and DialerPage's separate conversion-stage query remain explicit follow-ups. No authenticated production-browser verification is claimed.
- Remaining authorization: publish branch/PR, then merge/release only after Chris's explicit approval. Implementation and local verification are complete; deployment is not complete.

### §22 release authorization — October 3, 2026, 09:00 PDT

Chris approved publishing the reviewed candidate, merging through its PR after checking results, and verifying the normal frontend production deployment. This supersedes the remaining-authorization statement above. The exact seven-file scope and all backend exclusions remain. Only this plan and WORK_LOG.md receive authorization/release evidence updates; no additional application files are planned. Record actual PR/check/deployment identities after observation, without claiming authenticated browser or live-call verification.

### §22 necessary verification correction — discovered in PR #404

The DNC CI runner stops before its assertions because `supabase/tests/dialer_dnc_upgrade.sql` still includes the authored migration filename `20261003022218`, removed when PR #403 reconciled the applied timestamp to `20261003043122`. Add exactly this eighth file to the implementation list before editing it: **supabase/tests/dialer_dnc_upgrade.sql**. Change only the include path to the existing shipped migration. This is a test-harness repair needed to execute the preserved DNC gate; no migration bytes, assertions, database schema, production state or application behavior change. The seven original files remain as listed above. Verify the complete DNC workflow on the new PR head; do not weaken its checks.

### §22 release closeout — October 3, 2026

PR #404 merged as `a6c01c2afa35bcfe4642d488df1ecee1bb5004bb` after all checks passed at `39d9c8e0c80d70ecf2f958f2f4de7cac2c121627`. Tested and merged trees match exactly (`cd3014dc28bddb82e1671a590b6fe00bb5e68d25`). DNC CI passed 486 tests plus real PostgreSQL transaction/concurrency/security/replay checks. The full frontend comparison passed with 4,002 passing candidate tests versus 3,981 on base, unchanged existing failures and 88 app type errors, zero unhandled errors; root tsc, Reports tests, lint and build passed. Both production Vercel projects are READY at the merge SHA. `www.fflagent.com` HTML and its served entry bundle returned 200 and contain the new configuration guards. Exact deployment IDs and limitations are in the newest WORK_LOG.md entry.

No migration, RLS/data change, Edge/telephony deployment or live call occurred. No authenticated production-browser verification is claimed. Scheduler parity and the main Dialer's separate stage reader remain out of scope. No release blockers; next step is refreshing existing tabs after calls end. Closeout changes only WORK_LOG.md and this implementation_plan.md, published through a documentation PR; all application and backend bytes remain at the verified release.

## §23. A2P registration — October 3, 2026

Chris approved implementation after the complete feature proposal. The isolated build, exact file list, provider prerequisites, verification, and production boundaries are recorded in `docs/plans/2026-10-03-a2p/implementation_plan.md`. No production registration, fee, migration, or deployment is authorized by this branch build.

### §23 production release authorization and backend verification

Chris approved applying the A2P migration, deploying the five backend functions, and merging PR #406 at 10:37 PDT on October 3. This supersedes the branch-only restriction above for those exact actions. Migration `20261003174429` and all five complete Edge bundles are deployed and verified; account configuration is empty and submissions remain disabled. Reconcile the migration filename/test reference without changing SQL bytes, append deployment evidence to the existing A2P docs/WORK_LOG/AGENT_RULES, rerun CI, and verify the frontend after merge. Twilio entitlement/mappings/fees, Event Streams and worker setup remain activation prerequisites; no paid registration or customer message is authorized.

## §24. Contact Details / Field Layout logical identity — October 3, 2026

Status: Chris explicitly authorized isolated branch implementation and verification in this task. No further proposal/approval pause for this build. Merge, deployment and production changes remain separately gated.

Base: main `84829dfe59e1da4d3ab5974bb1b763f5a886008c`, verified by fresh origin fetch. AGENT_RULES confirms production ref `jncvvsvckxhqgqvkppmj` (the alternate spelling in the request is incorrect); no production connection is needed. Open PR #407 (`codex/contact-history-20261003`, `dd6fd0dd`) changes this same Contact component's history/loading/save activity areas; retain main's implementation and verify local merge compatibility rather than pulling unrelated work into this branch. Other open PRs concern underwriting, leaderboard, OAuth and testing. Current source still has three overlapping custom render loops and physical-definition layout entries. Existing import normalization/representative selection, scoped getAll API, required validation, reserved metadata and save-policy helpers reviewed.

### Exact file list before application edits

- NEW `src/lib/contact-detail-fields.ts`: one deterministic, pure builder for standard/custom identity, placement, populated visibility and non-coercing editor metadata; reuse import-field-matching normalization and representatives. Keep each exact stored key separately, even case/space variants; exclude only exact reserved metadata. Active accessible definitions provide metadata/empty fields, never permission expansion. Preserve any required constraint across duplicate definitions.
- `src/components/contacts/FullScreenContactView.tsx`: render one list, exact-key custom reads/writes (including periods), populate-only viewing, complete permitted editing, preserve mismatched scalar/structured values and status/ownership positioning. Scope field configuration to current org/user/type at render time, reject late requests. Keep save/cancel/failure, columns, history, appointments and ownership controls.
- `src/components/settings/ContactManagement.tsx`: same builder for reorderable identities and standard-field registry; preserve physical-row custom administration and existing user/agency ownership; isolate Field Layout lifecycle across organization/user switches.
- NEW `src/lib/__tests__/contactDetailFields.test.ts`
- NEW `src/components/contacts/__tests__/fullScreenContactViewFieldVisibility.test.tsx`
- NEW `src/components/settings/__tests__/contactManagementFieldLayout.test.tsx`
- `implementation_plan.md` (append only), `AGENT_RULES.md` (document invariant), `WORK_LOG.md` (newest first).
- Necessary test-list adjustment: `src/lib/__tests__/clientCustomFieldsWriteGuard.test.ts` currently asserts FIVE literal guard calls and the three obsolete loops. Replace that structural assertion with a shared-builder wiring assertion plus behavioral reserved-key coverage; retain all write-boundary and policy-shape checks. No assertion will be removed merely to get a pass.

### Design and verification

Use synthetic ten-key fixtures with the audited duplication pattern, never personal/underwriting data. Saved order wins; repeated references collapse; supported standard fields and active custom fields append deterministically; stored values without a definition remain. Metadata disagreements use a non-destructive editor; no-op/unrelated edits preserve the entire bag and additional_policies. Definition-only grouping never renames JSONB keys. Preferences are never rewritten on open. Existing required standard checks remain; custom required constraints apply to the logical group without requiring duplicate aliases.

First add a mounted regression and run it against unchanged application code. Then cover one/three definitions, lead/client/recruit, populated/empty/0/false, unknown/inactive fields, repeated/stale layouts, variants, metadata conflicts, no-op/unrelated saves, cancel/failure/required guards, Admin/Agent and scope changes. Run existing import/layout/save/reserved suites and Contacts/deep-link entry tests. Run root tsc, actual app tsc against exact base, scoped lint and production build. Run desktop/narrow-screen browser with disposable synthetic fixture boundaries; no production network or synthetic production rows. Record pre-existing failures separately. Recheck main and PR #407 overlap before final commit. This plan preserves all unrelated existing bytes above.

### §24 verification adjustment and concurrent release integration

Before expanding tests: also edit `src/pages/__tests__/contactsFullScreenDuplicateParity.test.tsx` and `src/pages/__tests__/contactDeepLinkDuplicateParity.test.tsx`. The former currently replaces Contact Details with a recorder; retain those existing parent contract tests and add opt-in real-component fixture coverage for all three contact types. Add the equivalent field-preservation case to the latter's already-real page/component/API mount. This closes the composed entry-point verification gap without changing either application page.

PR #407 and its documentation closeout #408 merged during verification. Rebased this branch onto fresh main `c8b3a682f701a6421ba7439288f87b1e7d33b80f`; the field changes apply cleanly and the shipped history loaders, Activity refresh, appointment and contact-save paths remain intact. Re-run focused/history verification and app type comparison against this current base before committing.

Before the final test adjustment: also edit `src/components/contacts/__tests__/fullScreenContactViewScore.test.tsx`. Its existing read-mode test requires a DOB label although the fixture has no DOB. Update that single obsolete expectation to the approved populated-only viewing behavior, and positively assert the empty DOB editor remains available. Keep every Score-hiding and populated-field assertion intact. The initial expanded run found exactly this behavior-change failure (460 passed, 1 failed, 3 existing skipped); no production implementation is changed to satisfy an obsolete visibility expectation.

### §24 as built — branch implementation; browser gate outstanding

- Final base: `c8b3a682f701a6421ba7439288f87b1e7d33b80f` (includes shipped Contact history #407 and closeout #408). Branch: `codex/contact-detail-field-identity`. Exactly 13 planned/documented files: 3 application, 7 tests, 3 project documents. No dependency/config/backend/import/telephony file changes. Unrelated untracked A2P-wizard planning files are excluded.
- One shared projection replaces all three renderer paths and physical-row Field Layout construction. Exact JSONB keys (including dots and standard-field names), 0/false, unknown/inactive values, case/space conflicts, legacy amounts/dates/options, required group constraints and reserved metadata are retained. Legacy structured non-reserved values are displayed read-only. Order/visibility aliases resolve without writes on open. Role/ownership controls remain; current agency/user field snapshots replace stale ones.
- Mounted duplication regression fails against BOTH unchanged audit base `84829dfe` and unchanged current base `c8b3a682`: one definition produces two displays; three definitions produce four. Both pass with this branch. All fixtures are synthetic.
- Final focused run: **26 files pass, 461 tests pass, 3 existing timezone-conditional scheduling tests skip under UTC**. Separate `TZ=America/Los_Angeles` scheduling run: **18/18 pass**, including those three. Thus every one of the 464 distinct selected cases ran successfully in its supported timezone. New helper/renderer/settings coverage plus real Contacts-page/direct-link composition tests pass for leads, clients and recruits; existing import matching/create/import UI, field layout, save-integrity/refusal/duplicate/status, reserved-policy, schedule, Quick Call, score exclusion, Conversation/Activity/history suites pass. No failed test or unhandled error remains in these runs. The existing status-save suite emits React act warnings; no assertion was suppressed.
- Root `npx tsc --noEmit`: exit 0 (the existing root config is not an application check). Actual `npx tsc -p tsconfig.app.json --noEmit`: 88 diagnostics on current base and 88 on candidate, identical diagnostic multiset after removing line/column offsets. Earlier audit-base comparison likewise matched at 88. No new diagnostic; repository is not globally type-clean.
- Scoped ESLint: 0 errors, same 10 pre-existing warnings as base. `npm run build`: exit 0, production assets generated; existing Browserslist-age and large-chunk notices remain. `git diff --check`: pass.
- Test adjustments retain all contract assertions: obsolete five-loop structural checks now pin shared reserved-safe projection wiring plus behavioral coverage; the old blank-DOB visibility assertion now proves hidden in viewing and available in editing; composed entry-point tests extend existing parent save tests without replacing them.
- **Browser NOT verified.** An isolated Vite fixture was prepared outside the repo with synthetic data and service boundaries. Agent-browser cannot start its daemon; direct Chromium cannot create its local socket (`Operation not permitted`); browser tool navigation to localhost is blocked (`ERR_BLOCKED_BY_CLIENT`). The escalation request was automatically rejected because sandbox approvals are disabled. No desktop/narrow screenshot, authenticated walkthrough or production data verification is claimed. Do not mark ready for production approval until desktop and narrow-screen fixture checks (view/edit/save/cancel and layout reorder/save/reopen) can run in a permitted browser environment.
- No merge, push, deployment, production record/definition change, database connection, migration, RLS, Edge, telephony or import change occurred. Correct production project remains `jncvvsvckxhqgqvkppmj`; the request's alternate spelling was not used. Branch is reviewable; browser gate and separate production authorization remain.

### §24 release authorization and CI compatibility

Chris reviewed the hosted preview and approved release at 14:35 PDT on October 3. This supersedes the branch-only/no-release status above for this exact frontend fix. PR #410 targets current main c8b3a682; remote a41f4630 has exactly the tested local tree 534a0237c14c30617addea062def894cb44a6f6b. Preview dpl_FDi9S7bUWDwbrBM2zADup1d46jyS is READY. The preview loads in the hosted browser; Chris reported it looks good. No completed automated desktop/narrow walkthrough is claimed.

The existing CI compares raw TypeScript locations. Adding the builder import moved an existing MappableCustomField.active diagnostic from ContactManagement line 528 to 529; remove one extra blank line above it so the unchanged error retains its original location. This is whitespace only, not a weakened check or behavior change. Keep the 13-file scope; record release evidence in these existing documents. Merge only after the normal frontend/DNC/A2P gates pass. No database, definitions, RLS, Edge, import or telephony changes authorized.

### §24 production release closeout

Closeout scope: only AGENT_RULES.md, WORK_LOG.md and this plan; preserve all runtime/test/configuration bytes and all previous document bytes. Chris accepted the preview and approved the release. PR #410 merged as `fbce826377dc993e574934ef713d151eaa01d9c6` from green head `a08cc66c17c45a990ce7da00f2c270bc906f5cc7`; exact tested/merged tree `be2b99ec4019a95ee3aa047f891ff493d5d9279d`.

Full frontend run `37155866517` passes: 4,091 passing candidate tests vs 4,039 base; same one pre-existing failed test and 11 failed files (10 setup/configuration-dependent suites plus recording-retention failure); identical 88 raw app TypeScript diagnostics; zero unhandled errors; root tsc, Reports tests, scoped lint and build pass. DNC run `37155866523` and A2P run `37155866491` pass. Focused 464-case coverage and owner preview acceptance remain as recorded above; no automated desktop/narrow pass is claimed.

Production primary `dpl_FqDf3qezc99Agret25wgFCHutruW` and secondary `dpl_6msRSgs2i7uhYSTXaLq9JUCPDAsP` are READY at the merge SHA, production target. Primary serves www.fflagent.com / fflagent.com. Both domain HTML and entry assets returned HTTP 200; both contain the field-settings guard and preserved contact-history reader. Assets: primary `index-DaPV_ZqG.js` (SHA256 `2ef2b0c1a47c2c3412db14c01a4db8219d152afcffcfe44720fbe0314fc6dfa4`), secondary `index-DzC2gzDN.js` (`918d10f4edeaecbb6862d1189329fe262815290e54753e932cb817b141a0ed8a`).

Implemented, reviewed, merged and deployed. No production data/definitions, database connection, migration/RLS, Edge, telephony, import processing or customer call/message change occurred. No signed-in production walkthrough or automated narrow-screen visual acceptance is claimed. Existing loaded tabs need a refresh after active calls end.


## October 8 SMS activation authorization

Chris instructed getting SMS working after A2P approval. The prepared backend release and guarded mapping are now applied with sending/relay paused. Complete secret provisioning, authenticated recovery, five-number registration and controlled consenting-recipient verification before activation. Earlier pending-approval notes describe the previous phase.


## 2026-10-09 — Google OAuth verification preparation

Chris authorized starting the submission work, with verification prioritized over broader integration usability. The scoped plan is [Google verification preparation](docs/plans/2026-10-09-google-verification/implementation_plan.md). It covers public legal review pages, homepage links, the existing logo and an evidence-based submission packet. Final legal publication and any production backend release remain separate concrete gates.

## Preparation verification result — November 6, 2026 UTC

44-file scope prepared; all 36 frozen files unchanged. B6 completed after 55/55 synthetic checks and returned 2 distinct discrepant sale events (premium and Sold Date flags separate). Three reporting zones remain unconfirmed. Final contract-3.3.0 synthetic package: 44 screenshots, 37 CSVs, 474/474 browser checks plus 30/30 supplemental checks. Root typecheck/build pass; app typecheck/lint findings match main by identity; Reports tests 384 passed/1 skipped. Independent reviewer remains unappointed; owner visual/CSV/map acceptance and publication approval are pending. See evidence/release-readiness-2026-11-06.md in the focused plan directory for the full closeout and disclosed embedded-database limits. No production mutation or hosted execution.

### Cleanup acceptance amendment — canonical writers
Before editing: add `supabase/tests/reports_cleanup_policy_writers.sql`; extend the already-listed cleanup workflow and focused native test. Exercise the exact new premium guard on the existing disposable policy fixture, all four canonical entry paths, rejection atomicity and idempotent retries. Production remains untouched.

### Cleanup browser acceptance amendment
Before editing: `scripts/tests/reports-visual/verify.mjs`, `scripts/tests/reports-visual/README.md`. The old browser scenario waits for the deliberately removed Partial chip. Replace that interaction with keyboard verification of How it's calculated, assert Partial badges absent in every loaded scenario, retain maturity-chip keyboard coverage, and update heatmap label expectation to Calls. No application scope expansion.

### Cleanup Reports page test label amendment
Before editing: `src/pages/__tests__/reportsPage.test.tsx`. The full baseline comparison found one stale loading-state accessible-name expectation, Calls made: loading. Update it to Calls: loading, preserving the assertion that failed/loading data is never shown as zero. No application behavior change.

### November 10, 2026 Pacific — approved production release closeout
Chris approved the exact database update and subsequent frontend release. Before editing, closeout files: WORK_LOG.md, AGENT_RULES.md, docs/plans/2026-11-09-reports-cleanup/release.md, and this implementation_plan.md. Documentation only; preserve reviewed SQL and all application bytes. Supabase applied the reviewed content as generated history version 20261110191037; do not replay the pending source filename as a second migration.


## December 3, 2026 — Dialer ring-timeout redial repair

Chris reported that agents cannot redial the same lead after a ring timeout. The bounded diagnosis, exact files, implementation and verification plan is [Dialer ring-timeout redial repair](docs/plans/2026-12-03-dialer-ring-timeout/implementation_plan.md). Isolated bugfix work is authorized by this request; production release follows review of the verified candidate. Base: ecfca49f153db7a47b848a33f804145da44bc09c.
