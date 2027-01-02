## January 1, 2027 Pacific · Item 06 · Isolated SMS editor startup

**In progress.** Chris Garness approved this three-file correction and one update to [draft #571](https://github.com/cgarness/agentflow-life-insure/pull/571). Codex started from `4613651c` on `test/item06-owner-verification-1d7f1b10`, with main at `1d7f1b10`. The earlier [release verifier](https://github.com/cgarness/agentflow-life-insure/actions/runs/53246005035/job/164895165535) confirmed 27 test results on `b573e738`. Reports and commissions passed. Twelve workflows passed, one awaited owner review and the [separate SMS test](https://github.com/cgarness/agentflow-life-insure/actions/runs/53246005036) timed out twice at the first login field. The local development server also timed out once while loading the app. The GitHub logs did not identify a specific delayed resource.

**Files touched.** `implementation_plan.md`, `e2e/automations-local/run.sh` and `WORK_LOG.md`. The historical SMS editor now starts from the same isolated bundle as the two-agency browser. It checks the preview process, its readiness marker and the login page before the browser starts. Only the container browser uses the socket bridge. The browser deadline, authorization and sender checks, Voice substitute, network restrictions and cleanup remain intact.

**Local verification.** Shell and JavaScript syntax, 31 pinned inputs, both historical manifests, ordered SQL checks, direct TypeScript, project typecheck and five release runner tests passed. Four Chromium trials on Node 22.16.0 and 22.23.5 reached the first login field in 0.86–1.43 seconds. The isolated preview blocked external styles as intended. Normal teardown passed. An interrupted build and an unrelated server returning HTTP 200 at the login path were both rejected and cleaned up. The local release command passed with 138 lint warnings, zero errors and a successful Vite build.

**Handoff.** Test and documentation changes only. No changes to app behavior, workflows, migrations, hosted settings or real accounts. Docker is unavailable locally. Require fresh GitHub results on the new proposed merge, including both histories, the container browser and all release checks. Keep earlier owner review untouched. Private recovery, provider and registration controls, service coverage and migration delivery remain separate. Thirty-day browser trust is deferred beyond V1.

---

## January 1, 2027 Pacific · Item 06 · Draft #571 test corrections

**In progress.** Chris Garness approved eight files and one update to [draft #571](https://github.com/cgarness/agentflow-life-insure/pull/571). Codex started from `23b112a3` on `test/item06-owner-verification-1d7f1b10`, based on `1d7f1b10`. The original [isolated run](https://github.com/cgarness/agentflow-life-insure/actions/runs/53230837406) passed 22 of 27 required jobs. Both frontend suites, standard release, native owner Realtime, two-agency browser checks and owner View As passed. Eight of fourteen workflows passed overall. The owner review was skipped as required.

**Corrections.** Compare the activation refusal against the runner's exact sanitized file, line, state and reason. Compare the empty January 1 sales list safely and verify real ordering on a second nonempty cohort. Install the existing caller-status prerequisites for the disposable 128-history editor after the rollback checks. Require a successful response for that editor before continuing. Wait for SMS access before entering valid drafts and verify that the text remains present, including while history is pending.

**Isolated evidence.** Direct TypeScript and project typecheck passed. The original installer mismatch reproduced. Both expected formats passed and seven incorrect outcomes were rejected. Both historical SMS input manifests and all 31 pinned inputs matched. The policy, booking and appointment fixtures passed in PostgreSQL 17.6. The calendar check covered 2,922 dates. Three incorrect reporting results were rejected. A separate 50,000-sale timing check exceeded its two-second limit twice locally and passed after a planner statistics refresh. The benchmark and limits are unchanged. Chromium 141 passed nine preview checks with no dispatches, twelve layouts and two delayed-history cases. All six delayed trials displayed and saved the draft message before the simulated history finished. All five release runner tests and the local release command passed, including lint with 138 warnings and zero errors and a standalone Vite build. The cumulative Edge check runs on GitHub.

**Files touched**

- `implementation_plan.md`
- `WORK_LOG.md`
- `scripts/tests/communications-agreement/item06-install.py`
- `supabase/tests/performance_sold_date.sql`
- `e2e/automations-local/run.sh`
- `e2e/automations-local/v2-editor.mjs`
- `scripts/tests/sms-responsiveness/verify-number-preview.mjs`
- `scripts/tests/sms-responsiveness/measure.mjs`

**Delivery and next action.** Test and documentation changes only. No change to app behavior, workflows, database migrations, hosted services or real accounts. The local runner cannot execute the isolated Docker jobs. Require fresh results on the exact new merge revision, including installation, SMS, reporting and release checks. Keep the draft open and owner review separate. Private recovery, registration policy, service coverage and migration delivery remain open before activation. Browser trust remains deferred beyond V1.

---

## January 1, 2027 Pacific · Item 06 · Isolated owner verification candidate

**In progress · Owner Chris Garness · Implementation by Codex.** Chris approved a 14-path integration supplement and one isolated draft PR after preflight. The combined review covers 40 paths from `1d7f1b10` on `test/item06-owner-verification-1d7f1b10`. Keep Item 06 active until verification and delivery are resolved.

**Decisions and changes.** The earlier sign-in, server enforcement and welcome email changes are included here. The sole Super Admin must verify a fresh password login with Google Authenticator. Verified sessions may refresh. Browser trust is deferred beyond V1. Agency users see their usual sign-in and recovery. Preserve the real actor in View As. The new owner screens distinguish closed enrollment and warn before reducing the device count to one. The contact-save test now exercises its six rejection inputs independently. All original assertions, timeout limits and skip lists remain. The service job adds isolated owner delivery, denial, tenant and suspension checks after the ordinary controls.

**Local evidence.** TypeScript and project typecheck passed. Lint had 138 warnings and no errors. The Vite build passed with inert settings. The normal release command stopped at the Resend 3.2.0 CDN import. A separate offline check against the published npm package at that version passed for all five selected Edge targets. Do not count it as a normal release pass. The preceding private review recorded 604 offline service checks and 198 dashboard and Sheets checks.

On this revision, synthetic SQL and Auth tests passed on empty and populated fixtures, including activation refusal, backup access, agency isolation, reversal and reapplication. Chromium verified enrollment, recovery, replacement and ordinary sign-in with no external traffic. Both warning states passed at two widths in light and dark themes. The enrollment notice depends on the Auth API version header reaching the browser. Confirm this in a hosted rehearsal. All 31 access inputs and both SMS manifests matched. Local installer safeguards refused a non-PR run.

The earlier UTC run again timed out on a batch of six contact saves. The three revised test files passed all 76 cases in each time zone. All 551 frontend test files passed in both zones. UTC passed 8,173 with 38 expected skips. Pacific passed 8,203 with eight expected skips. Both runs collected 8,211 tests with no failures or runtime errors. Each verifier rejected all six invalid reports.

**Delivery.** The two forward migrations and their reversal scripts are proposals. Neither stage has been applied to a hosted database. There has been no deployment, real enrollment or provider setting change as part of this build. The historical migration discrepancy remains on hold.

**Next action.** Review the draft on the exact merge revision, including the normal dependency path, clean and populated Docker installations, owner View As and native Realtime. Local service simulations cannot establish native delivery. Review service coverage, registration controls, independent recovery and delivery order before any separate setup or activation approval. Keep the owner decision pending.

**Files in this candidate**

- `.github/workflows/v1-03-candidate.yml`
- `AGENT_RULES.md`
- `WORK_LOG.md`
- `e2e/automations-local/agentflow-09-acceptance.spec.ts`
- `e2e/automations-local/agentflow-09-fixture.mjs`
- `e2e/automations-local/agentflow-09-services.mjs`
- `e2e/automations-local/agentflow-09-services.sh`
- `e2e/automations-local/run.sh`
- `implementation_plan.md`
- `scripts/tests/communications-agreement/item06-browser.py`
- `scripts/tests/communications-agreement/item06-install.py`
- `scripts/tests/communications-agreement/item06-run.sh`
- `scripts/tests/communications-agreement/item06-trusted-browser.mjs`
- `scripts/tests/communications-agreement/item06-verification.mjs`
- `scripts/tests/dashboard-ui/verify.mjs`
- `scripts/tests/google-sheets-ui/verify.mjs`
- `scripts/tests/verify-v1-03-results.mjs`
- `src/App.tsx`
- `src/components/auth/AccountVerificationGate.tsx`
- `src/components/auth/AuthenticatorChallenge.tsx`
- `src/components/auth/AuthenticatorSetup.tsx`
- `src/components/auth/__tests__/accountVerification.test.tsx`
- `src/components/contacts/__tests__/fullScreenContactViewSaveFailure.test.tsx`
- `src/components/settings/MyProfile.tsx`
- `src/components/settings/profile/AuthenticatorCard.tsx`
- `src/components/settings/profile/ProfilePasswordCard.tsx`
- `src/components/settings/profile/__tests__/authenticatorSettings.test.tsx`
- `src/components/settings/profile/__tests__/myProfileSurface.test.tsx`
- `src/integrations/supabase/types.ts`
- `src/lib/accountVerification.ts`
- `src/pages/ResetPassword.tsx`
- `src/pages/__tests__/resetPassword.test.tsx`
- `supabase/functions/_shared/communicationsAgreement.test.ts`
- `supabase/functions/send-welcome-email/index.test.ts`
- `supabase/functions/send-welcome-email/index.ts`
- `supabase/migrations/20270101211033_item06_verification_status.sql`
- `supabase/migrations/20270101211037_item06_require_verification.sql`
- `supabase/migrations/rollback/20270101211033_item06_verification_status.rollback.sql`
- `supabase/migrations/rollback/20270101211037_item06_require_verification.rollback.sql`
- `supabase/tests/item06_account_verification.sql`

---

## December 31, 2026 Pacific · Item 04 · Corrected rebuild order and protections

Chris approved fixing the instructions and testing them again on the existing isolated branch. Codex updated implementation_plan.md with the operator procedure, scripts/tests/v1-04-installation.py with one ordered inventory used by the offline preview and both runs, scripts/tests/v1-04-fixtures.sql with pre-seed and isolation assertions, .github/workflows/v1-04-installation.yml with offline verification, and WORK_LOG.md.

Exclude the four historical agency operations and the synthetic pilot from execution. Keep only the verified audit schema fragment and reproduce the existing two-table protections before data. Keep the scheduler off, pause every local job and check the provider gates. Review both jobs and compare against read-only catalog evidence. No applied migration files changed. No live target, merge, deployment, credential import or service activation.

## December 31, 2026 Pacific · Item 04 · Verify grant ordering and inert schedule definitions on a repeat run

[Both isolated paths passed](https://github.com/cgarness/agentflow-life-insure/actions/runs/53067411971/job/164326686396) at 9c945bbc. All 159 portable files plus three ancillary schema inputs installed on both paths. Four environment-only operations refused, starting at 20261008024220. Retained all twelve sample tables, two-agency access, ownership, sales and STOP. The only raw structural difference was the verified installation clock. All 17 adjusted categories, 324 reference pairs, job metadata and trigger states agreed. No provider work or scheduled execution.

A bare new install still differs from the deployed service. Keep release on hold for the separate configuration protections, historical audit schema, service settings and grants. Repeat with synthetic privilege digests to distinguish order-only differences from actual grants. Updated only scripts/tests/v1-04-installation.py and WORK_LOG.md. No live changes, provider connections, merge or deployment.

## December 31, 2026 Pacific · Item 04 · Verify the installation-specific clock value

[Run 53067039427](https://github.com/cgarness/agentflow-life-insure/actions/runs/53067039427/job/164325460875) reproduced the four guarded refusals. Both routes applied all other 159 top-level files and three ancillary schema inputs. The populated route preserved all 12 sampled tables. The single differing object was public.contact_history_capture_info(). Migration 20261003192907 explicitly embeds clock_timestamp() in the SQL definition. Keep raw comparisons visible. Verify the original body against the pinned template and installation window on each database before comparing a second set of fingerprints with only that literal normalized. Also compare trigger enable states. Updated scripts/tests/v1-04-installation.py, implementation_plan.md and this log. Run the full comparison and checks again. No product edits, live SQL changes, release or provider activity.

## December 31, 2026 Pacific · Item 04 · Wait for the final database listener before installation

The [second runner](https://github.com/cgarness/agentflow-life-insure/actions/runs/53066831150/job/164324772424) reached the local socket but the installer could not inspect the cron setting, so both paths stopped before migration. Match the established runner's TCP readiness check and require that the non-superuser installer can confirm scheduling is off before proceeding. No elevated installer permissions. The first run's release checks passed. Only scripts/tests/v1-04-installation.py and this log changed. No live effects.

## December 31, 2026 Pacific · Item 04 · Identify differing installation catalog rows

The [first run](https://github.com/cgarness/agentflow-life-insure/actions/runs/53066554945/job/164323859812) confirmed the four guarded refusals, both synthetic agency fixtures, sale and STOP retention, all twelve sampled tables, invitation rollback, Reports 3.4, 324 reference pairs and no SMS work. Both stacks were removed. The catalog equality check failed before reporting which rows differed. Add bounded structural diagnostics to scripts/tests/v1-04-installation.py while preserving the comparison and failure condition. This log is the only other change. No hosted changes or deployment.

## December 31, 2026 Pacific · Item 04 · Isolated installation rehearsal prepared

Chris approved the five-file test branch test/v1-04-install-58c39713 at 58c39713, including test-runner corrections. Codex added .github/workflows/v1-04-installation.yml, scripts/tests/v1-04-installation.py and scripts/tests/v1-04-fixtures.sql and updated implementation_plan.md and WORK_LOG.md. Static syntax and file inventory checked. The workflow compares empty and populated installations, records environment-only refusals, and checks two-agency data and catalog equivalence in disposable containers.

No application or migration file edits, live SQL changes, release, provider activity, settings changes or merge. Historical evidence stays outside the test inputs. Await runtime results and comparisons. Any product remedy requires separate review.

## December 31, 2026 Pacific · Item 03 · Dialer test page startup

[Run 53029599892](https://github.com/cgarness/agentflow-life-insure/actions/runs/53029599892) passed 25 of 26 test jobs. The calendar correction worked. Both dialer attempts timed out waiting for the initial Load synthetic queue button, before the queue was exercised. The preceding revision passed the same dialer script. The aggregate and owner decision correctly refused incomplete evidence. The browser and extended stages passed both signed-in agency journeys with zero sends.

Codex updated only .github/workflows/v1-03-candidate.yml and WORK_LOG.md. Prepare the Vite dependency cache with the dialer fixture configuration before running the original script twice. Capture dependency timings. Both runs must pass, with no retries or timeout change. This tests a startup hypothesis. No product logic, assertion, live service, database, deployment or rule changes in this commit. Fresh full proof pending.

## December 31, 2026 Pacific · Item 03 · Calendar runner correction on draft #569

The calendar row intentionally omits Chromium. Its browser connectivity probe nevertheless imported Playwright in [the first PR run](https://github.com/cgarness/agentflow-life-insure/actions/runs/53029404300/job/164201861383). Codex guarded the two browser-only probes in .github/workflows/v1-03-candidate.yml and updated this log. The isolated namespace, route checks, all six calendar passes across zones, timeouts and required receipt remain mandatory. The extended and service stages of [the access rehearsal](https://github.com/cgarness/agentflow-life-insure/actions/runs/53028775768) passed. The owner decision is reserved for Chris. Full merge-revision rerun pending. No runtime, migration, release or provider action.

## December 31, 2026 Pacific · Item 03 · PR verification and owner gate prepared

Chris approved a protected owner step and main safeguards, with no release. Codex converted .github/workflows/v1-03-candidate.yml to a PR workflow, maintained implementation_plan.md and this log. The coverage files on this branch are e2e/automations-local/run.sh, e2e/automations-local/sender-local.mjs and scripts/tests/verify-v1-03-results.mjs. The browser reproductions passed in [53025953235](https://github.com/cgarness/agentflow-life-insure/actions/runs/53025953235). The services stage passed in [53028775768](https://github.com/cgarness/agentflow-life-insure/actions/runs/53028775768). The original host browser stage lacked Chromium. Both ordinary histories now use the existing browser-equipped job. Three independent sender cases passed [on recheck](https://github.com/cgarness/agentflow-life-insure/actions/runs/53029053824). Original negative results remain in the run history.

The owner environment is configured with no secrets or variables and no administrative bypass. Local syntax, matrix and failure-path checks passed. Hosted PR checks, proof of the owner wait and main rule readback are pending. No migration, production configuration or runtime changes. No deployment or merge.

## December 31, 2026 Pacific · Item 03 · Isolated sender startup recheck

Run 53028775768 did not collect the expected first Edge case on the disposable sender stack. Codex updated sender-local.mjs and the branch workflow to prepare the Deno type-check cache before offline execution, preserve the tool path and emit only fixed diagnostic categories on errors. This recheck covers the sender job alone. The other three stages continue independently. The scope, fixtures, assertions and timeouts remain unchanged. No application or production changes. Results pending.

## December 31, 2026 Pacific · Item 03 · Isolated access verification pending

Chris authorized coverage and release controls. Codex updated the implementation plan, this log, the branch workflow and the isolated run.sh fixture pins for src, package.json, tsconfig.node.json and supabase/functions. All 31 inputs remain checked. Added sender-local.mjs for three isolated cases. Original dashboard and SMS reruns passed. No new runtime code, migration, deployment, messages or settings changes in this commit. Hosted access results and permanent release gating remain outstanding.

## December 31, 2026 Pacific · Item 03 · Browser reproduction and sender guard pending

On the authorized verification branch, Codex updated only `.github/workflows/v1-03-candidate.yml`, `implementation_plan.md` and `WORK_LOG.md`. [Full run](https://github.com/cgarness/agentflow-life-insure/actions/runs/53025311144) on b367162c passed the release checks, 17 checker tests, both SQL histories, hierarchy, commissions and offline provider checks. Two initial browser fixtures timed out before the expected data appeared. [Dashboard](https://github.com/cgarness/agentflow-life-insure/actions/runs/53025311144/job/164188245378) and [messages](https://github.com/cgarness/agentflow-life-insure/actions/runs/53025311144/job/164188245242) will repeat with the browser connection signal measured on a fully isolated network. The independent F13 sender guard uses a mock with network access denied. Keep the original run as required evidence, including outstanding checks. Local workflow syntax and isolation checks passed. No database changes, live actions, deployments or rule changes. Item 03 remains open.

## December 31, 2026 Pacific · Item 03 · Isolated verification approved · Hosted results pending

Chris Garness approved the test branch `test/v1-03-b367162c` and isolated checks of [b367162c](https://github.com/cgarness/agentflow-life-insure/commit/b367162cda4b273b5eb5dd155fb34896854519dc). Codex prepared `.github/workflows/v1-03-candidate.yml`, `scripts/tests/verify-v1-03-results.mjs`, `implementation_plan.md` and this log. No application edits, migrations, production deployments, provider operations or release setting changes. No merge planned.

Local checks passed for the workflow structure, shell syntax, candidate pin and the results checker. The archived #568 UTC report contained 549 files, 8,100 passes and 38 skips. The checker rejected six synthetic evidence errors. Those are prior results and local controls. Candidate job receipts, skip reconciliation and release enforcement review remain pending. Record final evidence and blockers in [Notion item 03](https://app.notion.com/p/43fc1202353481c088a2d94fddf67ba4) under §8.1. Item 01 remains passive. No next build or paid launch.

## December 30, 2026 Pacific · Work item 02 · Reports V2 fingerprint verified locally · Hosted checks pending

Chris Garness approved the one expected fingerprint change. Codex updated `src/pages/__tests__/dialerPageReportsV2Exceptions.test.ts`, `implementation_plan.md` and this log on the local branch `fix/v1-02-release-checks` based on [main 9b041b60](https://github.com/cgarness/agentflow-life-insure/commit/9b041b60d748d2758789cd1b56530d4028a0085d). This follow-up changed no runtime code, assertions or saved timeouts.

- **Guard review.** The original fingerprint matched main. The reviewed TwilioContext changes cover the browser interval type, unreachable hangup branch and unread ref. Both inbound anchors occur once. The test passed against the reviewed source and rejected the old source, an unrelated added line and a missing inbound field in disposable copies.
- **Regression checks.** At the default timeout, all 46 focused tests passed, including the four previous failures. The Reports selection passed 447 tests across 30 files with two skipped. With a temporary 30-second per-test CLI timeout, Vitest reported 8,128 passed, 10 skipped and zero failures across 549 files.
- **Release checks.** Root, app and tooling passed TypeScript. Lint reported zero errors and 138 warnings. The five release-check tests passed. The normal release command stopped at the Deno standard library download. Using local dependencies, two modules and 11 affected handlers passed supplemental checks and all 43 email tests passed. The separate production-mode build with inert settings matched all 58 previous output files byte for byte.
- **Handoff.** GitHub main was unchanged with no open PRs. Primary domains still serve `7a07503a` on `dpl_6HDzrTzerUQHezXHDh8amY4LbCa4` after backend-only #567. The secondary remains held at `d47ecc8e` on `dpl_AZJBP5RyxqPhDo28ua7u4hLvP2JF`. AGENTFLOW CRM still has 173 migrations through `20261230231500`. No publication, settings edits, merges, migrations, deployments, calls or messages. Keep 02 in verification pending Chris’s approval for draft PR publication and hosted checks. Confirm the normal dependency route, pinned toolchain and required merge checks before release review. Item 01 stays passive. Paid rollout remains on hold.

## December 30, 2026 Pacific · V1 02 · Local release checks · Review pending

Chris Garness owns this work. Codex prepared one local candidate on `fix/v1-02-release-checks` from [main 9b041b60](https://github.com/cgarness/agentflow-life-insure/commit/9b041b60d748d2758789cd1b56530d4028a0085d). Item 09 is closed per its production record. Item 01 remains in approved passive verification. Keep 02 active and paid rollout on hold.

- **Changes.** Added a required-input check and explicit root, app and tooling compilation, whole-repo lint, affected Edge typechecks and a Vite build in a read-only PR/main workflow. Replaced the commission job's exact-error comparison. Corrected form and query types, training submission including attachments, a conditional timer hook, browser interval typing, unused hangup logic, two unsupported Voice.js settings, header sanitization, voicemail narrowing and synthetic fixtures. Voice.js still uses Ashburn, browser device.connect(), re-entry protection and the existing telemetry path.
- **Files.** The exact local paths are listed at the top of `implementation_plan.md` under planned files and diagnostic paths. All 49 diagnostic files changed except `src/lib/supabase-recruits.ts`, whose owner field was corrected in `src/lib/types.ts`. No edits to `src/types/training.ts`, `src/types/resources.ts` or `supabase/functions/_shared/systemEmail.test.ts`. Both workflows, the verification script and tests, node config, package scripts, rules, plan and work log are included in the local diff.
- **Local results.** TypeScript 5.8.3 went from 71 application errors to 0. Root `npx tsc --noEmit` and `npm run typecheck` passed, covering 1,842 app/test sources and three tooling inputs. ESLint checked 2,318 files with 0 errors and 138 warnings. Production-mode Vite build with inert values passed with chunk-size and Browserslist warnings. All five release-check tests passed. In a disposable project the actual release command rejected an app error, an omitted source, a tooling error, a lint error and an Edge error individually. A clean control passed. Chromium passed rapid Skip, resort, stale Call, drafts and hours handling with external access blocked.
- **Edge evidence.** The normal check failed on unavailable dependency hosts. Both changed modules and five handlers checked offline with the repository map. All 11 affected handlers checked using a loopback mirror of Deno std 0.190.0 and declarations generated from Resend 3.2.0. All 43 shared email tests passed. This is supplemental evidence. GitHub must verify the normal dependency path with the pinned toolchain.
- **Regression evidence.** Across 549 Vitest files, 8,124 tests passed, 4 failed and 10 were skipped. All eight commission tests passed on isolated reruns. Two contact-save cases were sensitive to the five-second default. The fallback case also timed out on untouched main. All 11 passed with a temporary 30-second CLI limit. No test timeout setting changed. Reports V2 still rejects the changed TwilioContext fingerprint. Confirmed the only source delta is the interval type and removal of an unreachable branch with its unread ref. Field and value anchors, active-leg exposure, dial admission, logs and dispositions were preserved. All 20 outbound path and 11 Team/Open reveal tests passed.
- **Next decision.** Obtain Chris's approval for the single expected digest in `src/pages/__tests__/dialerPageReportsV2Exceptions.test.ts`. Preserve all assertions. Verify the updated candidate and default-timeout behavior before any publication. Hosted checks and branch protection verification remain outstanding. The primary website remains on 7a07503a, secondary on the approved hold d47ecc8e, and AGENTFLOW CRM has 173 migrations through 20261230231500. No remote edits, merges, migrations, deployments, calls or messages.

## December 30, 2026 Pacific · V1 09 · Search with incomplete sessions · Local checks passed

Codex for Chris Garness. The primary site is live on [#566](https://github.com/cgarness/agentflow-life-insure/pull/566) at `7a07503a62db4e28249686abca1c917a3820965b`. All 11 released versions were verified. The secondary site remains held at `d47ecc8e`. This search correction is local only, based on the merged tree.

- **Change.** The existing identity check runs before the private search query starts. Invalid sessions return no matches. Valid sessions run the original query with the caller’s permissions. The public signature, function ID and grants are unchanged. No shared agency lookup, RLS policy, Storage, app or SMS change.
- **Files.** Added `supabase/migrations/20261230231500_guard_scoped_global_search.sql`. Extended `supabase/tests/scoped_global_search.sql` and updated `e2e/automations-local/run.sh` to install the correction on both histories and refresh its two affected pins. Updated `implementation_plan.md`, `AGENT_RULES.md` and this log.
- **Isolated proof.** Local PostgreSQL 17.6 reproduced the prior failure on both histories before the fix. All eight SQL suites on history 128 and nine on history 136 passed. Verified rollback, refusal on replay, unchanged policies and original search results. Thirty-two repeated searches exercised both prepared plan modes. All 36 local PostgREST checks passed across the two histories with synthetic sessions, including missing or malformed agency IDs, a shared phone number, transfer and signed-out denial. Zero dispatches.
- **App checks.** Root TypeScript, all 18 search and 185 workflow tests, shell syntax, both migration manifests and all 31 runner inputs passed. Local checks used embedded PostgreSQL and loopback PostgREST. The hosted workflow and Docker browser suite were not run for this correction.
- **Next.** Keep 09 in verification. Chris’s approval covers local preparation and tests. Obtain explicit permission for a new draft and GitHub checks, then a separate release decision. Recheck main, the function and its grants before release. Do not reapply the earlier migrations. The pre-existing file lookup issue on incomplete sessions remains separate.

## December 30, 2026 Pacific · V1 09 · Access and permissions only · Isolated verification

Codex for Chris Garness. Continue on `fix/09-ordinary-sms-visibility` with [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566). This scope supersedes the earlier writer, outage, receiver and number provisioning proposals at `0fa50e50`. The listed prior results remain historical. Production approval is outstanding. Keep 09 as the only active implementation.

- **What changed.** Current agency, session and contact access determine ordinary conversation history, previews, alerts, search, number visibility and stale drafts. Preserve call attribution. Verify recording rights independently. Limit group views and report exports. Retain the original SMS request format and stable retry ID, sender, receiver, STOP rules, number setup, workflows and voice. The current provider path and its existing outage limitations stay in place. No new service, settings, hosted project or queue.
- **Files.** See the [exact file plan](implementation_plan.md) for the retained paths and exclusions. The diff against `afb67d58` covers access in `src/`, eleven migrations, SQL fixtures, UI and integration tests, four test workflows, the [acceptance procedure](docs/operations/agentflow-09-acceptance.md), rules, plan and this log. No change to `supabase/functions/`, `supabase/config.toml` or the number reconciliation tests. The reviewed test inputs include the full application, functions and migration trees.
- **Database verification.** On local PostgreSQL 17.6 the 128-version history passed eight SQL suites with the first ten changes. The 136-version history passed nine with recording scope included. Both rolled back cleanly. On a populated two-agency copy all 20 data fingerprints and four writer routines matched before and after installation. A local ledger model preserved 161 historical metadata entries, rolled back after the eleventh change, accepted exactly eleven file hashes on the clean run and refused a repeat. No production records were copied.
- **SMS verification.** Sixteen signed local callbacks exercised both main and the deployed v49 receiver on baseline and updated schemas, including an existing and a newly added line. Incoming messages followed the transfer. STOP persisted and prevented texting without blocking calls. All 89 Deno checks, nine number checks and fourteen browser scenarios passed with test-only transports. No real calls, messages or invitations.
- **App verification.** The root `npx tsc --noEmit`, focused lint and production-mode build with inert configuration passed. A separate app typecheck reproduced the same 71 diagnostics as main, including one moved test line. Across 547 Vitest files, 8,116 cases passed on the first run, nine failed and ten were skipped. All five affected files passed on isolated reruns with unchanged time limits and assertions. The separate UTC run also covered the UTC-only case. Chromium passed both agencies' transfer, disclosure, reports and CSV checks. The owner passed read-only View As and exit after the local sign-in simulator invoked the actual custom token hook. These synthetic local sessions do not replace the full sign-in, object storage and live subscription checks on GitHub. Five temporary dashboard busy responses appeared during local sign-ins. No access assertion failed on the final runs.
- **Release hold.** Recheck the fresh draft, automated sign-ins, Storage, Realtime, provider versions and release controls on the final revision. The primary site serves `93fcf667`. The newer main change covers Sheets recovery v6. Secondary remains held at `d47ecc8e`. Current production sender v65, receiver v49 and executor v54 require no deployment. Keep live shared dependencies intact. The eleven database prerequisite groups passed read-only. Preserve the 33 older version differences and obtain the December 1 evidence decision before live approval. No bulk push, history change, release or cleanup. All verification here is pre-production.

## December 30, 2026 Pacific · V1 09 · Verify owner after navigation · Draft follow-up

Codex on #566 under the same approval. The services and outage jobs passed on `ba61d4c3`. Both agencies passed the eight signed-in user checks. The owner exit test registered another handler for the dashboard load and Playwright reported an already handled route.

- Changed `e2e/automations-local/agentflow-09-acceptance.spec.ts` and its reviewed input in `e2e/automations-local/run.sh`. Observe the real exit request and successful response, then require a fresh session read on the restored dashboard with the same owner and session, higher revision and no effective target. Check host and member controls for renaming, group deletion, invitations, upload and departure without invoking them. This entry records the correction.
- Both offline runs passed including wrong actor, wrong session, retained target and non-increasing revision controls. TypeScript, focused lint, JS and shell checks passed. Verify the full revised draft before signoff. No application, hosted, provider or production change. No merge, calls or sends.

## December 30, 2026 Pacific · V1 09 · Transfer and owner checks · Draft follow-up

Codex on #566, same approved scope and base. The outage job on `94c09f69` restored and compared the receipt evidence, recovered ten interrupted deliveries and two controls, and returned to paused. Its measured run took 17.117 seconds. Neither agency sent a message. All eight signed-in roles passed the populated reporting, export, transfer and alert checks. The additional owner entered read-only View As. Two new checks still needed correction.

- In `e2e/automations-local/agentflow-09-services.mjs`, account for the assignment alert generated separately from SMS by the existing lead trigger. Match each exact assignment to the new recipient, agency and lead. Require all 12 controls and the four authorized SMS alerts with no extras.
- In `e2e/automations-local/agentflow-09-acceptance.spec.ts`, observe the authenticated exit transition before the new dashboard document replaces the previous context. Preserve the actor, target, revision, real navigation and restored identity checks.
- Added upload-before-attachment and agreement-loss controls in `supabase/tests/recording_read_scope.sql`. The local recording, group and retention suites passed again. Refresh the reviewed hashes in `e2e/automations-local/run.sh`. Recheck both workflows on the new commit. No application change, database application, deployment, send or merge in this correction.

## December 30, 2026 Pacific · V1 09 · Isolated recovery and access · Draft checks pending

Codex continues [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) from `5e89a234` over `afb67d58`. Chris approved the [completion plan](implementation_plan.md), isolated recording read restriction, eight ordinary users and a separate synthetic owner, the dedicated retention rehearsal and draft checks. Item 01 remains passive.

- Updated the plan, this log, AGENT_RULES and the two operations guides. Added the recording read migration and SQL test. Scope file access to current call visibility and exact browser or provider path. Preserve the current call credit.
- Updated the SMS eligibility workflow, local runner, fixture and browser spec. Added the services shell and JS runners and rollback runner. Exercise populated reports, historical links, reversed membership, View As, actual isolated file and event services and restart with the database offline.
- Added the independent encrypted archive and process fixture. Updated intake main, journal, receiver, reconciliation, worker and the recovery and service tests. Signed decisions recheck automatic enrollment. Preserve STOP priority and hold attempted messages when recovery cannot prove the outcome.
- The local 136-history database passed the recording, group privacy and retention suites. Three final independent archive runs recovered actual synthetic contents after two journal losses. Native PostgreSQL 17.6 and PostgREST 12.2.12 recovered ten outage deliveries and two controls with five opt-out requests, no replay of eight missing confirmations and no calls or sends. Browser guard, compiler and Deno checks passed.
- Only the dedicated AgentFlow-09-Rehearsal project received the exact retention SQL at hosted version `20261230185438`. The earlier 13 matched. Both rollback-only exercises passed. Four encrypted deliveries returned for verification across two agencies. Zero remaining gates, messages, receipts and dispatches. Advisors reported an informational policy notice on a deliberately private table. No hosted recording policy, production migration, provider route, live deployment, cleanup or merge.
- Review the exact draft jobs before signoff. Keep the independent live receiver, provider routing, legacy history acceptance, coordinated pause, rollback and release decision separate. No live action is authorized.

## December 29, 2026 Pacific · V1 09 · Post-backup STOP verification · Local pass, draft only

Owner Codex. Same approved eight paths on `fix/09-ordinary-sms-visibility`, [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) over main `afb67d58`. Item 01 remains passive.

- An additional rehearsal on `e2a12362` exposed a stale restore. A STOP arrived after the cold copy while the primary was offline. Neither the old journal nor the primary could report it. After a fresh grant, 12 of 12 synthetic admission checks for that destination incorrectly allowed contact. No text was sent.
- Updated `services/sms-intake/sources.ts`, `main.ts` and `worker.ts` to require a fresh per-agency list of arrivals independent of both the journal and the primary. Include conflicts and compare exact fingerprints and STOP flags before handoff or admission. Updated `scripts/tests/automations/sms-intake-service.ts`, both affected input checks in `e2e/automations-local/run.sh`, `docs/operations/sms-writer-recovery.md`, `implementation_plan.md` and `WORK_LOG.md`.
- Repeated the STOP-only probe. Zero of 12 were allowed after the fix and the independent control agency passed all 12 times. Three full isolated process drills also passed with a conflicting delivery, an uncertain receipt, two additions and a cold restore. All 179 focused tests, number and admission contracts, root compiler, Deno checks, new-file lint and formatting and runner syntax passed.
- The arrival list is supplied by a local fixture. Live operation still requires an independent durable record and recoverable payloads, verified routing and key recovery, supervised operation and integrated rollback. Recheck the exact draft, remaining signed-in cases and current coverage. No production actions, migrations, hosted resources, costs, communications, cleanup or merge.

## December 29, 2026 Pacific · V1 09 · Standalone SMS rehearsal · Local pass, draft checks pending

Owner Codex. Chris authorized the eight files in [implementation_plan.md](implementation_plan.md), local synthetic tests and publication to [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) after verification. Branch `fix/09-ordinary-sms-visibility` starts from `46a031c2` over main `afb67d58`. Item 01 remains passive.

- Added `services/sms-intake/main.ts`, `sources.ts` and `worker.ts` for private loopback startup, independent test inventories, conditional SMS-only correction, health reporting, a time-limited recovery grant and supervised receipt reconciliation. Signed replies stay durable while recovery is paused. STOP has priority.
- Added `scripts/tests/automations/sms-intake-service.ts`. Updated the reviewed service tree and added the test checksum in `e2e/automations-local/run.sh`. Updated `docs/operations/sms-writer-recovery.md`, `implementation_plan.md` and `WORK_LOG.md`. The existing GitHub runtime runs the previous isolated suites. Run the separate SQLite process test locally with Deno 2.9.6.
- Three consecutive final process runs passed. Tested 23 starting lines and two additions, including the first reply and STOP in a third agency. Verified an outage, restart, operator grant expiry, conditional repair and readback, suspension, reactivation, number reuse, an uncertain response, duplicate and conflicting events, wrong key and cold restore without replay. No real requests left loopback during the drill.
- Passed Deno checks, formatting and lint on the new files, the durable number test, the admission test with 59 holds and two allowed controls, 17 browser-configured number tests, root `npx tsc --noEmit` and runner syntax. Check the exact draft workflows and record later results in the handoff.
- No migrations, permissions, deployments, real provider actions, calls, texts, purchases, hosted service or temporary project cleanup. S1 remains blocked pending trusted hosted sources and storage, current routing evidence, outstanding signed-in cases and integrated restore and rollback. Require separate production approval.

## December 29, 2026 Pacific · V1 09 · Number test timeout correction · Draft checks pending

Owner Codex. Chris approved this four-file test correction and one follow-up to [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) on `fix/09-ordinary-sms-visibility`. Starting commit `d594c1da`, main `afb67d58`. Item 01 remains passive.

- The previous 29-file revision passed 16 of 17 workflows. Eight signed-in users verified transfers and loss of access in two agencies. The [interface comparison](https://github.com/cgarness/agentflow-life-insure/actions/runs/52665877214/job/162985222196) caught six number test failures. The earlier 179 local passes included 17 tests run without the repository’s jsdom configuration.
- Updated `implementation_plan.md`, `src/lib/__tests__/numberReconciliation.test.ts`, the reviewed source ID in `e2e/automations-local/run.sh` and this `WORK_LOG.md`. The protected SMS fixture uses Node’s native abort signal only when the simulated browser lacks the timeout method. Existing cleanup restores test globals. Assertions, request blocking, permissions and application behavior are unchanged.
- Restored the checked-in Vitest configuration in the test checkout and reproduced exactly the same six failures. All 17 cases then passed in normal and shuffled order with no skips. Root `npx tsc --noEmit`, targeted ESLint and runner syntax passed. The sparse application check still reports the same 136 diagnostics byte for byte. The previous full GitHub checkout reported 71 on both revisions.
- No migrations, deployments, provider changes, real communications, costs or cleanup. Recheck the exact draft in GitHub, including the full interface comparison, signed-in users and recovery tests. Record outcomes in the handoff. Independent intake, inventory verification, the 44-case review, service checks, timed restore and separate production approval remain open.

## December 29, 2026 Pacific · V1 09 · Automatic SMS number protection · Local only, blocked before S1

Owner Codex. Chris approved local work and isolated tests on 29 paths over [draft #566 at 6420a850](https://github.com/cgarness/agentflow-life-insure/commit/6420a850a1292a42574971c579d611c956e890e1). Item 01 remains passive. The automatic protection section of [implementation_plan.md](implementation_plan.md) lists each path and its purpose.

- Updated all four intake modules, shared number configuration, purchase, ownership repair and reconciliation, bulk SMS URL maintenance and service attachment. Added private route control, pending capture, periodic discovery and independent readback. The bulk updater checks the current server-side Super Admin profile. No roles were granted.
- Updated webhook and inbound retention, admission, manual and managed sends and the workflow executor. Check the selected line twice. Preserve STOP priority, agency boundaries, mandatory IDs, voice settings and telemetry.
- Updated purchase, attachment and reconciliation tests, both isolated scripts, the local runner, both operations guides, the plan, proposed rules and this log. No migration, RLS, hosted setting, provider operation, GitHub write, deployment, spend, real communication or cleanup in this local step.
- Root compiler, targeted checks and 179 tests passed. The broader application check returned the same 136 errors on both copies. Broader lint retains existing findings. Synthetic coverage included 23 starting lines, two additions, an excluded voice-only control, recovery of all ten interrupted texts including an early STOP, no duplicate effects, nine inert send variants and no live sends. See the [acceptance guide](docs/operations/agentflow-09-acceptance.md) and [recovery guide](docs/operations/sms-writer-recovery.md).
- Next gates include permission to publish this revision for isolated checks, trusted inventory and provider adapters, independent hosting and key recovery, current inventory reconciliation, signed-in service checks, 44-case review and timed restore. Separate approval is required before any production action.

## December 29, 2026 Pacific · V1 09 · Local intake and access changes · Blocked before S1

Owner Codex. Chris approved the 23 local paths in the newest implementation plan over draft #566 at e9fc3d9a. Item 01 remains passive. No publication, migration, RLS, Storage, hosted service, deployment, route, real send, spend or cleanup in this update.

- Added an isolated encrypted journal, callback validation and operator reconciliation under services/sms-intake. Updated inboundRetention, twilio-sms-webhook, sms-inbound-recovery, intakeGate, manualHandoff, dispatch, twilio-sms and workflow-executor. Added scripts/tests/automations/sms-intake-recovery.ts. Opt-outs come first. Uncertain attempts stay held.
- Updated AgencyGroupSettings, AgencyGroupResourceList and the settings tests to clear stale file details and recheck access when opening a link. Updated the item 09 fixture, browser spec and run.sh. Updated both operations guides, implementation_plan.md, AGENT_RULES.md and WORK_LOG.md. See the plan for the full list.
- Verified 14 rollback suites, eight outage deliveries per transport, ten committed controls and deliveries combined, two suppressed contacts, one claim winner and no retry after an older snapshot. The original recovery case passed. Nine sender paths produced 27 holds and nine single simulated submissions. All 54 existing sender tests passed. Passed 20 search outcomes, 16 standings pairs, 16 component tests and six offline browser scenarios.
- Root TypeScript, targeted lint and Deno checks, offline browser checks and both client builds passed. The broader app configuration reported 132 identical diagnostics on the same partial source before and after. This comparison omitted 102 test files. Docker and local Auth were unavailable. The earlier draft's signed-in pass does not verify this revision.
- Preserved recording permissions and call attribution. Accepted the verified December 1 ledger for review only. Original standalone file unavailable. No permission expansion. Next decision is publication to the existing draft for isolated checks. Require independent intake hosting and inventory, real file and event checks, full restore and independent review before any live decision.

## December 29, 2026 Pacific · V1 09 · Distinguish inbox readiness from direct navigation · Draft only

At 13e983b5 the first Admin signed in and reached the account menu. The direct conversation check timed out without a recorded inbox or lead response. No access result was inferred. Recovery passed. The compiled client separately served a signed-out deep link and required login.

Updated e2e/automations-local/agentflow-09-acceptance.spec.ts and WORK_LOG.md within the six authorized files. Start Playwright offline and transition to its loopback-only network before sign-in. Require a real menu visit, actor-scoped revision and authorized preview before the existing direct-link tests. Distinguish document, profile and scoped reads with sanitized status counters. Local network-state, type and offline checks passed. Repeat the full GitHub run. No production changes. Release remains blocked.

## December 29, 2026 Pacific · V1 09 · Resolve the isolated Chromium driver · Draft only

At 5bcbb755 the recovery stage passed again and the browser process received and validated the complete fixture. It stopped at startup with no sign-in evidence. The container mounted the browser dependencies under /pw, outside Node's sibling package search.

Within the six approved files, updated e2e/automations-local/run.sh, e2e/automations-local/agentflow-09-acceptance.spec.ts and WORK_LOG.md. Keep the node_modules layout, check both package versions, load the Chromium driver directly and distinguish module loading from launch in sanitized logs. Verified module resolution and local Chromium startup on an empty page using local Core 1.62.0. Require the pinned 1.56.1 isolated GitHub job and all browser assertions. Production, the app and migration sources remain unchanged. Item 09 stays blocked.

## December 29, 2026 Pacific · V1 09 · Wait for the test identities · Draft only

Draft #566 at 78ffc049 passed both original SMS histories and the new queue checks with eight committed histories, three review holds and zero dispatches. The browser read its input before local Auth finished preparing users. No browser sign-in occurred. The failed read at line 410 and closed pipe matched a delayed-input reproduction.

Within the six approved paths, updated e2e/automations-local/agentflow-09-acceptance.spec.ts and WORK_LOG.md. Wait for the input stream to finish and attribute diagnostic counts to the signed-in role after an account change. Retain the revision, isolation and login checks. Verified delayed split input, strict types, offline checks and inert Chromium selectors locally. Require fresh GitHub results. No app, migration, deployment or production changes. Release remains blocked.

## December 29, 2026 Pacific · V1 09 · Isolated recovery and signed-in transfer checks · Draft only

Chris approved six test and documentation files for draft #566 after the previous checks passed. Codex continues item 09. Item 01 stays passive. The 12-file queue candidate 2c6e13a3 passed 17 GitHub workflows with 37 successful and six skipped checks over main afb67d58. Those runs did not execute the new browser and queue stages.

Updated implementation_plan.md, e2e/automations-local/run.sh, e2e/automations-local/agentflow-09-acceptance.spec.ts, docs/operations/agentflow-09-acceptance.md and WORK_LOG.md. Added e2e/automations-local/agentflow-09-fixture.mjs. Preserved the two original SMS histories. Added independent disposable recovery and browser stages with pinned source, an isolated client, two synthetic agencies, eight ordinary logins and UI transfers. No workflow, application, policy or migration edits. No hosted database, deployment or provider changes.

Local checks passed for runner syntax, strict test types, root npx tsc --noEmit on the references-only copy, offline guards, fixture SQL with local platform substitutes, selector checks and the compiled sign-in screen. The test bundle excludes the provider SDK. Local Docker was unavailable. Require both new stages and review all GitHub results on the published test revision before counting signed-in evidence.

Release remains blocked on the full acceptance matrix, independent inbound and STOP coverage during outages, source and release package review, recovery controls and explicit production approval. Temporary project cleanup remains separate.

## December 29, 2026 Pacific · V1 09 · Encrypted inbound holding queue · Local candidate

**Scope.** Chris approved local work and isolated tests for the queue and signed-in checks, including #APPROVE_RLS_CHANGE only on the two new private tables. Draft #566 remains at 2b1d3b79 over main afb67d58. This candidate is unpublished. No changes to the first 13 SQL inputs, existing policies, outbound sender, live traffic or hosted systems for this fix.

**Files.** Added supabase/migrations/20261230010000_inbound_sms_retention.sql, supabase/tests/inbound_sms_retention.sql, supabase/functions/_shared/sms/inboundRetention.ts, supabase/functions/sms-inbound-recovery/index.ts, scripts/tests/automations/inbound-sms-retention.ts, e2e/automations-local/agentflow-09-acceptance.spec.ts and docs/operations/agentflow-09-acceptance.md. Updated supabase/functions/twilio-sms-webhook/index.ts, supabase/config.toml, docs/operations/sms-writer-recovery.md, implementation_plan.md and WORK_LOG.md.

**Decision.** Keep STOP independent. Save the validated callback in encrypted private storage before attempting history. Require a matching commit before success. Fence expired or pre-pause leases. Do not return payloads to operators or elevate a browser identity. Keep unconfirmed data for review. No scheduler, production key, privileged user or added sending path.

**Local verification.** On PostgreSQL 17.6 all 14 SQL suites passed on the expanded clone. The 13-suite control, abort before commit, three restarts, transfer and replay also passed. A separate ordering experiment preserved an earlier capture and STOP through rollback and retry of the 13 original inputs. The Deno callback and recovery scenario passed on a restarting SQL fixture and again through local PostgREST 12.2.12 with synthetic role credentials. Each run produced eight histories, receipts, activities, alerts and counted workflow triggers, three encrypted holds and zero sends. The downstream transport was inert. The pre-activation suite passed all eight groups with two local database connections. The offline five-route model held 96 inconsistent checks and accepted the two complete targets. This supplied no live counters. Deno checking and lint, browser strict TypeScript and isolation guards, root npx tsc --noEmit and config comparison passed. The references-only root command on the partial source copy is not a full app build.

**Earlier rehearsal.** The hosted evidence and previous automated checks cover the prior 13 inputs only. The managed restore used the synthetic hosted test project without separately confirming an exception to the local-only reset rule. Its prior state was reverified. No customer or production data was involved. Cleanup remains separate.

**Open.** Real sign-in, the full acceptance matrix and protection outside the shared database or unavailable receiver are unverified. Review activation order, retained-data handling, actual compiled packages, December 1 evidence and the precise live controls before scheduling a switch. Keep the release blocked. Proposed rule for AGENT_RULES.md on subsequent review — a pending capture never proves history committed, and retention must remain available across the entire change boundary. Never deactivate by removing both settings during recovery.

## December 28, 2026 Pacific · V1 09 · Inbox dispatch assertion · Local verification

**Failure.** On draft #566 at 1d969220, [the isolated SMS job](https://github.com/cgarness/agentflow-life-insure/actions/runs/52443682446/job/162232679223) failed the last inbox assertion. Its first database history had already run the sender simulations and verified that their receipts survived rollback. The inbox test assumed an empty dispatch table. The production Vite build passed and the app comparison found 71 existing TypeScript diagnostics on both main and the draft with zero additions.

**Change.** Updated supabase/tests/conversation_inbox_revision.sql, implementation_plan.md and WORK_LOG.md. The test captures all synthetic dispatches before inserting fixtures. After resetting the role, it compares the complete ordered records for every agency. Both empty snapshots must agree. The test keeps its original isolation check and rolls back. No change to the app, migrations, workflows or access rules.

**Verification.** Reproduced the old failure with 29 pre-existing synthetic receipts on loopback PostgreSQL. The revised test passed with zero and 29 prior receipts and rejected a new row, an edit, a deletion and a same-count replacement. The root TypeScript check and patch checks passed. The local 13-migration rehearsal preserved 161 original entries on forced abort and verified 174 after reapplication. All 10 SQL suites, both 208-check transfer runs, STOP replay and cold recovery passed. All 1,772 restored files matched, and the restored inbox passed 40 authorized reads, 80 denials and 32 activity checks.

**Hold.** Verify both GitHub histories on the corrected test. Hosted proof for all 13 changes, managed recovery, source and package review, SMS cutover controls and release authorization remain open. No hosted write, live send, merge, deployment or temporary project action.

## December 28, 2026 Pacific · V1 09 · Inbox refresh and recovery · Local verification

**Scope.** Chris approved finishing the active build separately from removal of the previous test project. Codex continues fix/09-ordinary-sms-visibility from draft #566 at 37b72bae on main afb67d58. Item 01 remains passive. The draft's 14 workflow passes and hosted rehearsal of twelve changes predate this update. Current production has 161 migration entries and 86 active functions. The three primary aliases serve 93fcf667 and the secondary intentionally remains at d47ecc8e. No production writes, provider traffic, remote migration, merge or deployment.

**Problem and decision.** Reproduced a stale thread and preview in Chromium when SMS arrived without row events. The active Realtime publication includes neither messages nor contact_emails. The access check now returns a separate content revision in the same request. Activity only triggers existing permission-checked reads. A change in access invalidates previous history at render time, including when the same contact stays selected. The editor retains the draft on a normal update. A lost session or failed check hides history. Slow reads finish with one catch-up read instead of being repeatedly superseded.

**Files.** Added supabase/migrations/20261229031500_conversation_inbox_revision.sql and supabase/tests/conversation_inbox_revision.sql without changing the twelve prior migrations. Updated src/integrations/supabase/types.ts, src/hooks/useConversationAccess.ts, src/hooks/__tests__/useConversationAccess.test.tsx, src/pages/Conversations.tsx, src/components/conversations/{ConversationsSidebar,ConversationThread}.tsx and their __tests__/{sidebarStaleReload,conversationThreadIsolation}.test.tsx. Updated scripts/tests/sms-responsiveness/stubs/supabase.ts, e2e/automations-local/run.sh, the path list in .github/workflows/automation-sms-eligibility.yml, AGENT_RULES.md, implementation_plan.md and WORK_LOG.md. The new migration keeps signals in a private table, checks the current parent, mailbox and automation viewer, and serializes ownership reads with transfers. No row publication, RLS policy or sender configuration changed.

**Local checks.** 419 frontend tests in 15 files passed. Two offline Deno cutover tests, scoped lint, root npx tsc --noEmit, shell syntax and fixture build passed. The separately checked application subset retained the same 15 pre-existing diagnostics before and after. A full application comparison still requires CI. Nine sender preview controls and 122 simulated sends passed across the conversation and contact screens, including delayed history. Nine browser cases passed without Realtime events. Seven additional checks connected two Chromium sessions to PostgreSQL 17.6 via a synthetic transport and verified incoming messages, draft retention, transfer, reconnect and session removal with real database permissions. The initial activity trigger missed six of eight overlapping transfer cases. With shared parent locks, all eight passed. In the synthetic 500-owner test, mean local revision reads for three roles were below 1 ms each. On the isolated mixed write sample, median time per row went from 0.042 to 0.151 ms. These timings exclude network latency.

**Recovery.** The local fixture preserved all 161 original entries after a forced precommit failure. All 13 inputs passed a savepoint rollback, reapplication and independent verification of the resulting 174 entries. Repeat application was refused. Ten SQL suites, 14 two-agent assertions, two 208-check transfer runs including STOP and the empty-state review passed. Cold restoration verified 1,772 checksums, 64 role checks, two safe STOP replays, 40 valid inbox checks, 80 denials and 32 activity checks. Zero dispatches. Authentication and provider traffic were simulated. No hosted restore was performed.

**Release hold.** Require the exact revision's automated checks and isolated hosted validation, independent managed recovery, source and package review including the outstanding December 1 limitation, worker drain and callback reconciliation, and separate release approval. Keep the default migration path on hold for the 33 unmatched hosted versions and existing failed migration status. Do not repeat the previous history repair. Temporary project cleanup is tracked separately.

## December 28, 2026 Pacific · V1 09 · Local browser checks and recovery after commit

**Decision.** Continued the approved access fixes on fix/09-ordinary-sms-visibility at 651392ff, main afb67d58. Codex owns the only active work item. Item 01 remains passive. The 21 paths recorded below plus scripts/tests/sms-responsiveness/stubs/supabase.ts form one candidate. The synthetic inbox failed closed because the separate SMS test client returned an empty array instead of the access marker. Reproduced the unavailable inbox, then supplied that marker only for the fixture's exact Agent, viewer, agency and role. Updated implementation_plan.md and WORK_LOG.md. No new application logic or database changes since the access review below.

**Evidence.** Both browser scripts passed on loopback with Playwright 1.56.1 and Chromium 141. All nine preview controls passed and all 66 simulated sends met the browser assertions, including six with delayed history. No texts were sent. The SMS workflow's 18-file subset passed 444 tests with overlap in the earlier 668. Root TypeScript and lint of all 14 changed TypeScript files passed. The separate application's 71 existing diagnostics remain.

**Recovery.** A disposable PostgreSQL 17.6 cluster used 136 pinned schema inputs, a separate synthetic 161-row history table, two agencies, eight users and 24 inbound messages. Committed all twelve draft migrations together. A separate connection verified all 161 original rows, twelve exact new receipts, the changed access controls and unchanged synthetic records. Restored a checksum-verified offline copy after shutdown, confirmed the original state, committed all twelve again and passed all nine SQL suites. Real hosting, continuous traffic and hosted restore were not exercised.

**Release state.** The saved S2 review confirms the earlier history reconciliation. Read-only production checks agree on 161 entries including one baseline. Do not repeat the old repair. The default deployment path still has 33 hosted versions without matching active filenames. The expected search definition matched and the new marker was absent. No hosted access changes, merge, deployment or provider traffic here. The prior hosted rehearsal covered only the earlier ten files, with its temporary project removed. The remote workflows on 651392ff do not certify these new changes. Keep the release blocked for draft checks, updated isolated hosted verification, the December 1 evidence limitation, writer recovery and the remaining acceptance and release gates.

## December 28, 2026 Pacific · V1 09 · Transfer visibility and search · Local only

**Scope.** Chris approved both corrections from the two-agency application review. Codex continued draft #566 on fix/09-ordinary-sms-visibility at 651392ff over main afb67d58. Only 09 is active. Sheets 01 stays passive. No remote publication, hosted SQL, policy changes, sends, calls, merge, deployment, S1 or paid resource.

**Conversations.** Added supabase/migrations/20261228185000_conversation_access_revision.sql and supabase/tests/conversation_access_revision.sql. Private markers track assignment changes and removals with an authenticated, scope-bound check for current agency, role, membership and View As. Active Conversations screens compare the marker every two seconds and on return, without downloading the entire inbox on a timer. Recheck the selected recipient before preserving a draft across an unrelated transfer. The new owner sees the original authorized history. No copying or changing messages, visibility expansion, adjustment to the independent call rules or change to the mandatory contact and request IDs. Updated src/integrations/supabase/types.ts, src/pages/Conversations.tsx, src/hooks/useConversationAccess.ts, src/hooks/__tests__/useConversationAccess.test.tsx, src/pages/__tests__/{conversationsSendContract,conversationsViewAs}.test.tsx and src/components/conversations/__tests__/conversationThreadPendingSms.test.tsx.

**Search and standings.** Added supabase/migrations/20261228190000_scoped_global_search.sql and supabase/tests/scoped_global_search.sql. Search uses invoker permissions and checks the current parent for linked calls. Existing explicit grants for a larger lead pool do not grant SMS history. Recheck open queries, invalidate stale requests and keep keyboard selection on the same result. On losing group access, clear shared standings and TV results. Changed src/components/search/GlobalSearch.tsx, src/components/search/__tests__/GlobalSearch.test.tsx, src/hooks/{useAgencyGroup,useLeaderboardData}.ts and src/hooks/__tests__/{useAgencyGroup,useLeaderboardData}.test.tsx. Wired the local SQL suites into e2e/automations-local/run.sh and its pull request paths in .github/workflows/automation-sms-eligibility.yml. Updated implementation_plan.md and WORK_LOG.md.

**Local checks.** All nine transaction-based suites passed under both pinned 128 and 136 histories with all twelve draft migrations and isolated services. The 29-file Vitest run passed all 668 tests. Root npx tsc --noEmit, focused frontend ESLint, Vite production-mode build and runner syntax passed. The separate tsconfig.app.json check retained all 71 baseline errors. Only the location of the existing bind error shifted by six lines with the new test setup. The browser used local Auth, PostgREST and two synthetic agencies. Both new owners opened the original message, both prior owners and their supervisors lost the transferred thread and both admins retained it without reload. Both downgraded leaders returned to self only. Search results followed transfers without retyping. Group removal cleared regular and TV views for all eight accounts across two passes.

**Hold.** The remote draft still has the earlier head. Apply neither patch nor database change to production during this step. Verify migration history, private recovery, hosted Realtime and remaining acceptance on the reviewed candidate separately. Recheck all release gates, including database advisors after authorized hosted changes. No live transfer or production-readiness claim.

## December 27, 2026 Pacific · V1 09 · Defer the optional lookup index · Draft

**Decision.** Chris approved the follow-up commit and automated checks on [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) and a read-only review of three migration sources. Codex continues fix/09-ordinary-sms-visibility from 344cb864, based on main afb67d58. Only 09 is active. Sheets 01 stays passive.

**Files.** Removed the unreleased supabase/migrations/20261227091000_sms_provider_lookup.sql, supabase/migrations/rollback/20261227091000_sms_provider_lookup.rollback.sql and supabase/tests/sms_provider_lookup.sql from this candidate. Restored .github/workflows/automation-sms-eligibility.yml and e2e/automations-local/run.sh to 30bb7791. Updated docs/operations/sms-writer-recovery.md, implementation_plan.md and WORK_LOG.md. No hosted drop, migration, policy or runtime change. The writer recovery, STOP protection and mandatory contact and request IDs stay intact.

**Verification.** Before the documentation changes the exact reversal reproduced tree 1c51336b. Runner syntax and the isolated pull-request trigger passed. Both local histories completed all 86 paired comparisons in aggregate, with 80,904 synthetic outbound inserts and 1,752 inbound saves plus replays. At 169 messages, paced median sender preview improved by less than 1 ms. Larger histories benefited more, with variable write costs. The optional proposal remains available in 344cb864.

**Historical review.** Migration 20261008022519 matches the hash recorded in [PR #419](https://github.com/cgarness/agentflow-life-insure/pull/419). Keep that account-specific text in hosted history. Migration 20261212232950 matches the archived maintenance SQL and rollout receipt. The stored 20261201183756 statement agrees with the documented containment and current table permissions. Independent original-file evidence remains under review. No changes to historical files or database history.

**Next.** Run all automatic checks on this exact candidate and record the result on the draft and in Notion. Keep 09 Blocked for history reconciliation, separate approval, isolated hosted acceptance and recovery. No provider traffic, S1 execution, merge, deployment or paid rollout.

## December 27, 2026 Pacific · V1 09 · Local SMS recovery and separate lookup proposal

**Decision.** Chris approved the local repair and isolated lookup and acceptance work. Codex based it on draft #566 at dd997a6e, branch fix/09-ordinary-sms-visibility, main afb67d58. Only 09 is active. Keep 01 in passive verification. No publication, provider traffic, live database work, merge, deployment, S1 or paid rollout.

**Manual and inbound recovery.** Updated src/lib/sms-intent.ts, src/lib/sms-send/sendManualSms.ts and the twilio-sms and twilio-sms-webhook functions. Every new manual intent keeps a stable version 8 UUID and a typed contact. Keep the new text inside manual_v2 so neither ordinary nor first-use sends can reach the old endpoint as a valid message. Refuse carried-over keys and mixed payloads. Stop the old inbound writer at observation after independent STOP handling. The forward migration 20261227090000_sms_writer_recovery.sql protects all three old inserts. A private owner-only review requires independent evidence of the original signed input and exact prior commit. No history or effects are regenerated. No RLS, role assignments, access expansion or JWT setting changes.

**Verification files.** Updated the automated SMS workflow, e2e/automations-local/run.sh, native handoff and inbound fixtures, preview tests, sender affinity, responsiveness stub and affected composer, contact and dialer assertions. Added the offline sms-cutover.ts check and tests, sms_writer_recovery.sql tests and docs/operations/sms-writer-recovery.md. Updated AGENT_RULES.md and implementation_plan.md. The local packet lists each file and checksum.

**Isolated evidence.** The 128 and 136 histories each passed 60 mixed-version assertions, 39 manual cases, inbound receipt checks and 1,444 two-agency checks. Lost responses, retained STOP, owner changes, concurrent deliveries, held receipts, workers past authorization and interrupted installation were exercised. Synthetic browser replays covered the group board and denial after refresh. All 1,468 frontend tests passed in the focused 69-file run. The 489-test composer run overlaps it. All 66 simulated browser sends and nine preview controls passed. The three Deno runs passed 65, 79 and 110 tests, with overlap. Sender affinity passed six per history with the current synthetic agreement, session and registered campaign. Build, focused frontend ESLint and root npx tsc --noEmit passed. The separate app typecheck and scoped Deno lint retain the same 71 and five diagnostics as the parent.

**Independent performance proposal.** 20261227091000_sms_provider_lookup.sql, its concurrent rollback and sms_provider_lookup.sql catalog test are separate from writer recovery. At 300,000 synthetic background messages per history the nonunique index reduced median owner preview from 51.40–57.63 ms to 1.67–1.68 ms. Index size was 19.98 MiB per database. One outbound insert p95 rose from 0.968 ms to 3.139 ms. Confirm representative load and autocommit support before release. Cancellation, contention, invalid remnants, duplicate review and clean reversal were tested.

**Hold.** A stale worker already past observation can still return 200 after its writes are refused. Before any switch, prove complete ingress control, independent callback retention, old worker drain, reconciliation of uncertain submissions and a rollback that keeps one receipt writer or stays paused. No local test proves a hosted drain, production restore, live subscription or provider delivery. The prior migration-history warning remains. Next is review of the local changes for possible draft publication.

## December 26, 2026 Pacific · TEST · V1 09 · Phone dialog keyboard check

**Scope.** Chris approved the three-file follow-up and automated checks on [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) after the [phone settings browser job](https://github.com/cgarness/agentflow-life-insure/actions/runs/52072516189/job/161013919990) timed out three times on 8a24d299. Codex owns fix/09-ordinary-sms-visibility on main afb67d58. Item 09 remains the only active build. Item 01 remains in passive verification.

**Files and decision.** In scripts/tests/phone-number-purchases/browser/check.mjs, wait for the Local button in the visible Purchase number dialog to be actionable using a Playwright trial. The trial performs no click. Keep the original single Escape, detachment assertion, timeouts and desktop and mobile scenarios. The only other changes are implementation_plan.md and WORK_LOG.md.

**Local verification.** Delaying setup by 115 ms reproduced the prior 30-second timeout. The candidate passed all 12 combinations of three delays and four display and theme settings, the full delayed replay at 350 ms and the ordinary browser flow. Each of the 16 instrumented openings recorded only the opening click, one Escape and successful removal. Zero external requests. Local Playwright 1.62.1 with Chromium 149 differs from the pinned CI browser. All 104 focused tests, the syntax check and root npx tsc --noEmit passed. The separate application typecheck retained the same 71 diagnostics byte for byte.

**Handoff.** Publish only this test and documentation correction to the draft. Verify the pinned browser and remaining checks and record the result on the draft and in Notion. No application or database changes, provider actions, merge, deployment or S1. Mixed-version SMS recovery, lookup performance and remaining acceptance stay open. Paid rollout remains on hold.

## December 26, 2026 Pacific · TEST · V1 09 · Reports and TV checks · Local verification passed

**Scope.** Chris approved a seven-file follow-up to [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) at 79351922 on main afb67d58. Codex continues the only active build on fix/09-ordinary-sms-visibility. The earlier revision passed group privacy on both isolated histories. Two reporting jobs stopped at the same premium assertion and TV stopped during setup. Item 01 remains in passive verification.

**Changes.** In .github/workflows/policy-sale-recording.yml and .github/workflows/reports-backend.yml, pin the TV browser and Reports PostgreSQL jobs to Ubuntu 24.04 for Playwright 1.56.1. Both workflows otherwise match the parent. In supabase/tests/policy_sale_premium_correction.sql, include W16 in the public summary, known count and seller total from November 20 UTC. Preserve the November 15 snapshot and exact $300 correction. In supabase/tests/policy_sale_call_links.sql, read the three new link classifications together after capture inside the existing savepoint. The earlier missing-link and organization checks remain. Also updated implementation_plan.md, AGENT_RULES.md and WORK_LOG.md.

**Verification.** The unchanged SQL reproduced the premium mismatch. All 174 generated stages passed on isolated PostgreSQL 17.6 through the local driver. A second run verified the instant before, at and after the recording cutoff, the three link outcomes and rollback. The 13-policy snapshot totals $4,357.08. With W16 the public summary includes 14 policies and $5,077.08. The frozen reference generator passed its source and SQL checks. The previous TV replay on the identical application and browser commands covered 14 states using a newer local browser stack. Both workflow parses confirmed the runner selections were the only changes. Root npx tsc --noEmit passed. The app typecheck retained the same 71 diagnostics.

**Handoff.** Publish to the existing draft and verify the pinned browser, full reporting comparison and remaining GitHub checks on the resulting commit. No application code, production SQL, migrations, credentials, provider operations or deployment changed. Keep 09 Blocked for mixed-version SMS recovery, lookup performance and outstanding acceptance. S1, merge, deployment and paid rollout remain on hold.

## December 26, 2026 Pacific · SECURITY · V1 09 · Group privacy passed locally · Blocked

**Decision.** Chris approved the local group repair and #APPROVE_RLS_CHANGE. Codex continued the only active build on fix/09-ordinary-sms-visibility from [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) at 414cb152, tree 313fa096 on main afb67d58. Item 01 stays in passive verification. The 25 passing automated jobs belong to the unchanged draft.

**Database.** The pending 20261226204500 migration removes two group read policies, scopes individual wins to the home organization and validates any supplied group before selecting the latest 20 home wins. It preserves the existing call hierarchy, scorecard permissions, grants, group standings, calendars and correction logic. This also closes incidental visibility of a coworker’s call for an unrelated home Agent. Writes, contact and request ID requirements, call flow and SMS delivery are unchanged.

**Application.** Both views request the home feed, including on older servers. The Group board and TV identify it as My Agency and the Group ticker omits client and campaign names. A permission denial invalidates the affected snapshot, export and pending celebrations. Temporary failure handling remains in place. The unused scorecard modal remains disconnected.

**Files.** Updated AGENT_RULES.md, WORK_LOG.md, implementation_plan.md, e2e/automations-local/run.sh and .github/workflows/automation-sms-eligibility.yml. Added supabase/migrations/20261226204500_agency_group_privacy.sql and supabase/tests/agency_group_privacy.sql. Frontend files follow.

- src/components/dashboard/__tests__/leaderboardWidget.test.tsx
- src/components/leaderboard/LeaderboardBoard.tsx
- src/components/leaderboard/RecentWinsPanel.tsx
- src/components/leaderboard/TVAgencyTotalsStrip.tsx
- src/components/leaderboard/TVBoard.tsx
- src/components/leaderboard/TVMode.tsx
- src/components/leaderboard/__tests__/correctedPremiumSurfaces.test.tsx
- src/hooks/__tests__/useLeaderboardData.test.tsx
- src/hooks/useLeaderboardData.ts
- src/hooks/useLeaderboardWidgetStandings.ts
- src/lib/__tests__/leaderboardRequestGate.test.ts
- src/lib/__tests__/performanceContract.test.ts
- src/lib/leaderboardRequestGate.ts
- src/lib/performanceQueries.ts
- src/pages/Leaderboard.tsx
- src/pages/__tests__/leaderboardPage.test.tsx

**Database verification.** In both isolated PostgreSQL 17.6 histories the original failed the new regression. Standard, browser-seeded and reporting runs then passed for both histories. Eight authenticated actors verified both directions, home roles, departure, current and legacy standings and the corrected premium where available. Transaction rollback, grant comparison, repeat refusal, a populated upgrade and the home feed limit passed. Each extended history rose from 1,348 to 1,444 passing observations. All 96 failures cleared. All six compared group rosters and metrics stayed identical. Both histories passed all 39 same-version simulated manual send cases and the inbound concurrency, STOP, rollback and retry suite.

**Frontend verification.** 1,337 tests in 66 files passed with no skips, including the two synthetic correction payload cases. Twelve desktop replays used prior and updated database responses. Six mobile cases and six denial cases passed. No new diagnostics. Scoped ESLint, npx tsc --noEmit and Vite build passed. The root TypeScript check covers no source files. The separate tsconfig.app.json check reproduced all 71 existing errors byte for byte.

**Handoff.** No publication, merge, deployment, remote migration, provider traffic or S1. The primary aliases remain at 93fcf667, the secondary at d47ecc8e and main is staged. Supabase remains at 422 migrations through 20261216012548. Local tests used synthetic authentication and responses. Hosted Auth, Realtime delivery, file retrieval, advisors and CI for the patch remain unverified. Obtain separate approval to update the draft. Keep 09 Blocked for mixed-version SMS recovery, lookup performance and remaining acceptance. Paid rollout stays on hold.

## December 26, 2026 Pacific · SECURITY · V1 09 · Agreement input check verified locally

**Scope.** Chris approved the local correction to the shared agreement predicate. Codex continued the session repair from local tree ff734ed2 on [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) at 67dc49d8, base afb67d58. The shared-input decision below is resolved. The earlier session migration and its tests remain unchanged. Item 01 remains in passive verification.

**Files and behavior.** Added supabase/migrations/20261224205000_communications_agreement_subject.sql. Replaced only public.has_my_communications_agreement() with a stable PL/pgSQL implementation. Check both subject formats before auth.uid() can cast them. Refuse absent, malformed and conflicting identities. Preserve valid scalar-only and composite request identities, current agreement rules, owner, grants and empty search path. No changes to terms, acceptance, refresh, credential issuance, the pre-request hook or the contact and request ID requirements. Updated supabase/tests/communications_agreement.sql, scripts/tests/communications-agreement/README.md, e2e/automations-local/run.sh, .github/workflows/automation-sms-eligibility.yml, AGENT_RULES.md, implementation_plan.md and this log.

**Local evidence.** Compared 5,208 reads against the prior local candidate. All 112 malformed-subject API errors became explicit 403 refusals. The other 5,096 results were identical. Neither history produced a stack or UUID error. Both passed the isolated agreement, ordinary access, handoff, preview and inbound receipt SQL suites. Verified original access, refusal, retry with one receipt, stale agency, refresh, transfer and deactivation. Storage object and published campaign row permissions passed. Coverage is at the database layer, without a hosted subscription. The protected-route checks used local PostgREST. The two agreement enrollment RPCs remain separate from that guard.

**Additional verification.** In each history the new migration changed just the shared function. The installer retained its privileges. Transaction rollback and repeat-install refusal passed. Both histories passed 39 native manual scenarios each, signed STOP, concurrency, replay, transfer, suppressed writes, first-writer rollback and cleanup. TypeScript, 387 focused frontend tests and 62 Deno contracts passed. The documented agreement suite also passed without the previous session migration on the isolated templates. No full hosted CI, Auth sign-in or production advisor run was performed for this local work.

**Handoff.** Local session checks passed. Keep 09 Blocked for remaining recovery, lookup cost and full two-agency acceptance. Separate publication approval is required before changing the draft. No remote write, live provider action, S1, merge, deployment or paid rollout. The 25 successful Actions jobs apply to the earlier GitHub tree. Production remains at the reviewed baseline, including the existing migration-history flag.

## December 26, 2026 Pacific · SECURITY · V1 09 · Local session read repair · Blocked

**Owner and scope.** Chris approved the local session repair and regression tests including #APPROVE_RLS_CHANGE. Codex prepared this change on [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) at 67dc49d8, tree 12850693 on main afb67d58. The 25 passing Actions jobs cover the unmodified draft. The new work remains local. Item 01 remains in passive verification.

**Files.** Added supabase/migrations/20261224204000_sms_session_read_guards.sql. Updated supabase/tests/ordinary_sms_contact_scope.sql, e2e/automations-local/run.sh, .github/workflows/automation-sms-eligibility.yml, AGENT_RULES.md, implementation_plan.md and WORK_LOG.md.

**Behavior.** Protect the input to eight existing SELECT policies, reuse private.sms_preview_visible for ordinary typed parents and preserve legacy lead handling. Preserve independent viewer and agreement checks. Validate identity before profile access. Match the current active profile, role and platform authority before reading mixed history or following an operational event alias. A stale role must refresh before any mixed page, even on an owned contact. Ordinary SMS continues to use current conversation permissions. No change to writes, global tenant helpers, profile policies, agreement enforcement, role issuance, sender behavior, contact or request ID requirements.

**Verification.** Both synthetic database histories passed the expanded ordinary SQL suite, handoff, sender preview, inbound receipt, 39 native manual cases each, concurrent replay, signed STOP, interrupted first write and trigger cleanup. Separate transaction tests confirmed rollback, changed-object scope, existing grants and refusal on repeat installation. All 366 focused Vitest checks, 62 Deno SMS contracts, root TypeScript, the original history fixture and ledger lock check passed. Local PostgreSQL and loopback PostgREST used synthetic data. The full Docker and hosted CI workflows were not run on the new patch.

**Session results.** Across 5,208 reads, no 54001 errors remained. Both actual Admin downgrades and both Team Leader downgrades matched refreshed Agent results for the tested leads. Valid and restored contexts matched the earlier baseline. Raw database checks no longer returned the control note under inconsistent identities and produced no 22P02 errors. The independent initialized automation control and unrelated owner notice retained their separate authorization rules.

**Open.** The local API still returned 400 / 22P02 for a malformed user ID before evaluating any of these policies. This accounted for 56 requests per history, none with protected data. The shared has_my_communications_agreement() function also serves Storage and Realtime. Review its input guard separately before authoring that change. Keep 09 Blocked pending this correction, recovery, lookup performance and full two-agency acceptance. The four serving aliases, 422 migrations and three function bundles matched preflight. No GitHub write, hosted change, S1, deployment, provider action or paid rollout.

## December 26, 2026 Pacific · BUGFIX · V1 09 · Phase 2D inbound test isolation

**Scope.** Chris approved the test-only correction on [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) at 7380d0f7 on main afb67d58. Codex continues item 09 only. The [first isolated run](https://github.com/cgarness/agentflow-life-insure/actions/runs/52037872036/job/160899462389) stopped during setup because the browser and inbound fixtures registered the same synthetic messaging service. The other 24 Actions jobs passed. Supabase Preview skipped separately.

**Change.** In scripts/tests/automations/inbound-sms-receipt-native.ts, derive the synthetic account, service, profile, number and message IDs from this fixture's existing UUIDs. The browser seed, database uniqueness constraint, negative controls, assertions and workflow are unchanged. The other two files are implementation_plan.md and WORK_LOG.md. No application, migration, role or policy changes.

**Verification.** Reproduced the prior duplicate against the browser sender seed in disposable history 128. With the correction, passed both 128 and 136 with that seed present, then 136 with its original setup. Each run passed all three SQL suites, 39 manual scenarios, signed inbound checks, concurrent delivery, durable STOP, lost acknowledgment, transfer, silent insert failure, retry and probe cleanup. The local harness used PostgreSQL and loopback PostgREST. The 62 SMS contract tests, Deno type check and lint, focused ESLint and root TypeScript passed.

**Release.** Preflight matched all four serving aliases, 422 migrations and the sender, inbound SMS and voice bundles. No production changes or live communications. Publish this correction to the same draft and record exact GitHub results in the PR and tracker. Keep 09 blocked for incomplete sessions, lookup performance, recovery and full two-agency verification. Sheets 01 remains passive. No S1, merge, deployment or paid rollout.

## December 26, 2026 Pacific · SECURITY · V1 09 · Phase 2D local review

**Scope.** Chris approved continuing inbound SMS retry handling under the only active build. Codex prepared this increment on [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) at 85b09a5b, tree 2ef0884a on main afb67d58. The [25 successful GitHub jobs](https://github.com/cgarness/agentflow-life-insure/pull/566/checks) cover Phase 2C. Supabase Preview skipped. Phase 2D remains local. Sheets 01 stays in passive verification.

**Change.** Preserve account and signature verification, independent durable STOP and number observation. Use the new service-only store_inbound_sms transaction and RLS-protected private.inbound_sms_receipts. A winning agency and provider SID saves history once. Only a unique typed full-phone match gets an activity and eligible generic alerts. Match account and normalized endpoints on replay without touching the original audience. Keep unmatched messages unlinked and quarantine an untrusted collision without adopting or modifying historical rows. Failed history, activity or alert writes roll back together. Confirmed writes and replays return empty 200. Unconfirmed writes or review return empty 503 with a redacted reference when available. Provider redelivery is not guaranteed.

**Files.** See the eleven paths in the Phase 2D plan. Updated the webhook, signed mock suite, communications fixture instructions, isolated test runner, automation SMS workflow, rules, plan and this log. Added 20261224203000_inbound_sms_receipt.sql, its rollback-only SQL suite and inbound-sms-receipt-native.ts. No existing policy, outbound status, automation runtime, voice or client change.

**Local verification.** Both synthetic histories passed non-superuser installation, all three SQL suites, 39 manual handoff scenarios and the signed webhook checks using PostgreSQL and PostgREST. Each two-agency matrix checked 14 messages, 9 linked activities and 7 alerts, plus collision, transfer, deletion, dismissal and role checks. Concurrent callbacks committed once. A separate first-writer rollback with eight blocked callers yielded one stored result and seven replays. STOP persisted after an alert failure and in the unattended signed test. Silent history, activity and alert omissions each rolled back and recovered. Six linked messages reached the isolated workflow counter six times per history. No downstream delivery was exercised. The dispatcher was restored and the temporary triggers removed.

**Regression checks.** The Deno groups passed 62 SMS contract, 117 worker and 92 phone checks. The first Vitest run reported an uncaught TwilioContext interval after teamOpenRevealIntegration teardown. The 11 focused tests and the complete rerun passed without changing voice code. Final result 8,054 passed and 10 skipped. Root TypeScript and Vite build passed. The 71 application TypeScript diagnostics, 10 lint errors and 138 warnings matched baseline. Changed TypeScript lint and Deno checks passed. Local Node 24 and Deno 2.9 differ from CI. Docker was unavailable, so local PostgreSQL and loopback PostgREST ran the synthetic fixtures. The GitHub Docker run remains pending.

**Release and next action.** Request approval for this exact increment on draft #566 and isolated CI only. No publication, merge, hosted writes, calls, messages or deployment. The 422 hosted migrations through 20261216012548, sender v65, inbound SMS v49 and voice v73 were unchanged. The known MIGRATIONS_FAILED branch flag persists. Primary aliases served 93fcf667 and secondary d47ecc8e. Main stayed staged. Keep 09 blocked and 27 and 28 open. Revisit the existing provider ID scan before release. Two single negative lookups across 100,000 synthetic rows took 16.3 and 20.4 ms. A nonunique index experiment was rolled back and is excluded from the migration. Review mixed-version callbacks and the 503 recovery process before any release. Preserve the separate incomplete-session, S1, two-agency, merge, deployment and paid rollout gates.

## December 26, 2026 Pacific · SECURITY · V1 09 · Phase 2C local review

**Scope.** Continue the only active build on [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) at c9d77895, tree d3699b8a, with main afb67d58. The 16 prior GitHub successes cover Phase 2B. Supabase Preview skipped separately. Phase 2C has no published commit. Sheets 01 remains in passive verification.

**Change.** The local 20261224202000_manual_sms_number_preview.sql migration uses the restricted reader for current typed SMS permission. It withholds SMS-specific options, details and assignments when denied. A reply hint requires a unique visible ordinary inbound message matching the signed observation, agency, endpoints and typed contact. Preserve permitted voice calls and edit generation checks. No policy change. Guard temporary, unguarded and first-use senders in the browser. Recheck access before submission and disclosure. Reconcile the saved message by ID under caller RLS with non-overlapping reads at acceptance, +2 s and +10 s. A late acceptance can update redacted evidence privately. Keep uncertain requests distinct from safe draft restoration. The dialer no longer compares activity IDs to saved messages.

**Phone layouts.** Give Conversations and the nonpilot contact page one pane at a time below 768 px. Keep drafts when changing panes and allow a shortened contact view to scroll. Preserve the pilot pan. No Twilio calling, campaign, email dispatch, automation runtime or telemetry change.

**Files.** See the Phase 2C list in implementation_plan.md. Updated the plan, AGENT_RULES.md, this log, the new preview migration and SQL test, local installer, two CI workflows, responsiveness fixture, RPC types, number affinity and sender hooks, five manual SMS modules, composer and number controls, the three surfaces and regression tests. The authority bridge and auth stub required no change.

**Verification.** Both disposable database histories passed installation as a non-superuser, 304 SQL checks, 173 signed preview requests, 66 permission comparisons and 39 simulated handler cases each. The 42 preview cases per history comprised 16 SMS grants, 3 voice-only and 23 denials. Test runtime included native PostgreSQL 17.6, PostgREST and simulated identities and provider traffic. The full local Vitest run passed 8,054 with 10 skips. The SMS workflow selection passed 442. The final surface run passed 720 after the short-viewport CSS change. These counts overlap. Root TypeScript and the Vite build passed. The 71 application TypeScript errors, 10 lint errors and 138 warnings match the baseline after normalizing source positions. The two previously blocked 390 × 844 controls passed. Chromium passed 60 Send clicks in both themes at 375 × 812, 390 × 844 and 1440 × 900, six deferred-history sends and four taps at 375 × 505, plus eight navigation and keyboard cases and nine preview and pilot controls. Short height was emulated. No physical phone or carrier was used.

**Holds.** The 422 hosted migration entries through 20261216012548, sender v65, SMS webhook v49, inbound voice v73 and serving deployments at 93fcf667 and d47ecc8e were unchanged on readback. No publication, deployment, hosted write or live communications. Recheck the agency-wide duplicate provider ID query at representative scale before release. Keep 09 blocked and 27 and 28 open. Next is separate approval for the reviewed draft update and isolated CI. Leave inbound retry handling, incomplete sessions, S1 reconciliation, full two-agency acceptance, merge and paid rollout for separate gates.

## December 26, 2026 Pacific · SECURITY · V1 09 · Phase 2B installer correction

**Local follow-up awaiting draft verification.** Codex continues [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) at f63bc9cd on afb67d58. The approved 15 files and proposed merge matched tree 169c850d. [The first isolated job](https://github.com/cgarness/agentflow-life-insure/actions/runs/52019242775/job/160839458055) passed 185 workflow, 110 authorization and 63 preview tests, then stopped installing the new migration. PostgreSQL denied the custom JWT settings in CREATE FUNCTION. Reproduced SQLSTATE 42501 on both histories with a non-superuser installer. Preloading the two previous simulated senders also reproduced unique constraint 23505 in both new fixtures.

**Correction.** Preserve the restricted owner, grants, row security and eligibility predicate. Save and restore all three request settings inside the function on a normal return. Errors propagate and roll back the local settings. Verify restoration for allowed, denied and exception paths. Use separate fictional sender numbers in both fixtures. Files touched are implementation_plan.md, supabase/migrations/20261224201000_manual_sms_handoff.sql, supabase/tests/manual_sms_handoff.sql, scripts/tests/automations/manual-sms-handoff-native.ts and WORK_LOG.md. No edits to earlier migrations, production functions or CI controls.

**Evidence and holds.** Both reconstructions passed installation, SQL, 66 signed access comparisons, 39 simulated handler scenarios and 14 pairs of competing transactions per history. Both timeout and deadlock checks refused the send. The old sender made zero submissions. A prior mixed-case managed key stayed held. Root TypeScript passed. These local checks use native PostgreSQL and PostgREST with simulated Auth and provider calls. They require a new pinned Docker run before acceptance. The two 390 × 844 Send controls remain blocked in the first draft run. Keep 09 blocked, 28 open, Sheets passive, secondary site held and S1 separate. No merge, hosted migration, deployment or real provider traffic.

## December 26, 2026 Pacific · SECURITY · V1 09 · Phase 2B local candidate

**Awaiting review.** Chris approved local #APPROVE_RLS_CHANGE, mandatory identifiers and isolated work before S1. Codex continues the single active build on draft #566, fix/09-ordinary-sms-visibility, fd02bd9266fb5c1b7be6b5bee2cab07ac84163c0 against afb67d58bf3d528e80b2e15ec09cc224ba0ec7b5. The 3,902 pinned files reproduced Git tree 28aa8648711d8930cd99eae5ada0d605ff21775d. Previous GitHub checks cover 2A. 09 stays blocked, 28 open and Sheets passive. No push, hosted migration, S1 repair, deployment, real provider submission or customer-data change.

**Finding and decision.** The prior direct and shadow paths submitted the same request twice in isolated tests. A bare request and a transfer after the last access check also reached the simulator. All manual paths now bind a verified actor, organization, explicit parent and request UUID. A private record serializes the normalized key across modes. Only the creator may progress a reservation. The final database decision verifies the current caller's permissions with a restricted role under locks before granting one submission. Sender identity, provider binding, registration, agreement, channel and conversion state are rechecked. A receipt requires current access. Unknown outcomes stay held. Direct history and activity save together or roll back while the acceptance remains recorded. Existing managed records with incomplete intent evidence require review. No attempt was made to infer prior direct keys.

**15 files**
- AGENT_RULES.md, implementation_plan.md, WORK_LOG.md
- supabase/migrations/20261224201000_manual_sms_handoff.sql and supabase/tests/manual_sms_handoff.sql
- supabase/functions/twilio-sms/{index,manualScope}.ts
- supabase/functions/_shared/sms/{dispatch,manualHandoff,sms_test,affinity.test}.ts
- scripts/tests/automations/{sms-preview-scope,manual-sms-handoff-native}.ts
- e2e/automations-local/run.sh and .github/workflows/automation-sms-eligibility.yml

**Local checks.** Reconstructed 128 and 136 prerequisites, verified source hashes and installed the three draft SMS migrations before the candidate on disposable PostgreSQL 17.6 with PostgREST 12.2.12, synthetic signed sessions, simulated Auth lookup and a counted provider. Per history, 66 authenticated access comparisons, 39 handler scenario groups, 14 paired lock orders, timeout and deadlock checks passed. Each authorized direct, shadow, managed and first-use pair submitted once. Denied and revoked-before-grant attempts submitted zero times. The old handler submitted zero times against the new migration. A historical mixed-case managed key remained held on the direct path. Both histories passed six affinity tests with additional synthetic setup. Prior sticky history retained as a separate baseline. Deno suites passed 63 preview, 117 worker and SMS, and 92 phone checks. Historical consent passed 78 assertions. DNC and inbound routing regressions passed using local PostgreSQL. No Voice or frontend changes.

**App comparison.** npx tsc --noEmit, 333 targeted tests and Vite build passed. Full Vitest passed 7,992 tests in 537 files with 10 tests in 4 files skipped on both versions. App type checking retained 71 existing diagnostics. Lint retained 10 errors and 138 warnings on the same full scope. One candidate lint error and a toll-free refusal mismatch found during testing were corrected before review.

**Remaining gates.** The independently reconstructed 136-file list cannot be compared with a saved prior manifest. Local Node 24.24.0 and Deno 2.9.6 differ from CI. Docker was absent (runner exit 127). Native checks used local platform scaffolding, disabled external services and an adapter for psql. The pinned Docker, GoTrue and browser job remains unverified. Obtain separate approval for draft publication and isolated checks after rechecking deployment isolation. Keep rollout blocked for 2C, S1, production bundle and grant reconciliation, coordinated pause and drain, and a separately approved release. Preserve prior attempts through recovery. Never roll back to an older sender while accepting new manual submissions.

## December 24, 2026 Pacific · SECURITY · V1 item 09 · Phase 2A linked manual SMS

**Local candidate only.** Chris approved #APPROVE_RLS_CHANGE and isolated testing before S1. Codex owns [09](https://app.notion.com/p/43fc12023534816b9ae0dfe58f6d8768) on `fix/09-ordinary-sms-visibility`. Pinned [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566) at `22996f74c94cd2b0a2600a6e1db6366042e7be7c` on main `afb67d58bf3d528e80b2e15ec09cc224ba0ec7b5`. The prior 16 passed jobs and skipped Supabase Preview cover Phase 1. Sheets 01 stays passive under §8.1.

**Finding and repair.** In isolation a peer who could search a lead but could read none of its SMS could preview and submit a text through either path. The new caller-rights boolean function reuses the draft conversation check with no table or policy change. Require the same verified session, active agency, typed parent and full destination before sender lookup, on replay and again before handoff. Save typed direct history and generic activity. Preserve a verified acceptance if history fails. Refuse to report a cancellation unless the prepared attempt was conditionally stopped. Keep unrelated workers and all suppression and sender checks intact.

**Files in this local patch**

- `implementation_plan.md`
- `supabase/migrations/20261224200000_manual_sms_contact_access.sql`
- `supabase/tests/ordinary_sms_contact_scope.sql`
- `supabase/functions/twilio-sms/manualScope.ts`
- `supabase/functions/twilio-sms/index.ts`
- `supabase/functions/_shared/sms/dispatch.ts`
- `supabase/functions/_shared/sms/sms_test.ts`
- `scripts/tests/automations/sms-preview-scope.ts`
- `e2e/automations-local/run.sh`
- `.github/workflows/automation-sms-eligibility.yml`
- `AGENT_RULES.md`
- `WORK_LOG.md`

**Verification.** PostgreSQL 17.6 and PostgREST 12.2.12 ran on two disposable histories with 128 and 136 prior migrations, synthetic signed sessions, simulated Auth lookup and a fake provider. Per history, 192 SQL decisions including 168 compared with existing reads, 144 API decisions, 17 identity and access controls and 55 candidate handler scenarios passed. A peer now gets 403 before provider lookup. Authorized first use reached the fake provider once. Enforced replay did not submit again. Transfer, conversion and number changes before the final check stopped delivery. Revoked replay withheld the receipt. A lost cancellation remained uncertain. Conversion during provider acceptance reproduced a history failure. Both paths returned accepted for review. Denial, dependency, grants, collision, repeat install and rollback controls passed. The historical 15-case first-use suite passed separately.

**Other checks.** Local Deno 2.9.6 passed 60 handler and 139 related checks. The pinned draft failed 24 handler and 20 of 44 dispatcher checks with the new tests. Intentional interval leakage and changed migration or fixture hashes failed as expected. Shell syntax, workflow checks, changed-file ESLint, root `npx tsc --noEmit`, Vite and six existing browser checks passed. Vitest passed 531 files initially and the remaining six on isolated reruns with the pinned assets restored and unchanged timeouts. Four files and ten tests skipped. The compared application type checks retained 71 baseline errors. The matched lint scope retained nine errors and 129 warnings. Deno lint on the shared test module retained 14 findings. The full Docker workflow and its CI runtime remain unverified locally.

**Timing spot checks.** In the unchanged production-build browser fixture, the desktop pending text appeared at a median 25.6 ms in Conversations and 35.3 ms on the contact, four trials each. Both 390 x 844 fixtures reproduced the expected pre-existing blocked Send control. Verify mobile separately in 2C. A different loopback experiment timed the new handler through its response with simulated acceptance. Direct took 58 and 72 ms, enforced 104 and 118 ms, first use 141 and 145 ms. One observation per path per history cannot establish a production latency budget.

**Release hold.** Applied the new migration only to disposable databases. No push, remote SQL change, deployment, real provider traffic or S1 action. Primary remains `93fcf667` and held secondary `d47ecc8e`. Sender v65 and inbound v49 differ from the draft. Live migration status remains MIGRATIONS_FAILED with 422 entries. None of the three draft SMS migrations is present. Next review this patch for separate draft publication and isolated checks. Keep 09 blocked for the legacy number-only case, direct replay protection and the gap between checking and starting a send in 2B, browser receipts in 2C, inbound deduplication in 2D, incomplete claims, revocation, performance and release verification.

---

## December 24, 2026 Pacific · BUGFIX · V1 item 09 · Stop test client refresh timers

**Draft follow-up.** Chris approved the test-only correction and checks on [PR #566](https://github.com/cgarness/agentflow-life-insure/pull/566) at `97b86ba221899c07c46d3ebf8e506835ea0d0792`. Codex owns `fix/09-ordinary-sms-visibility` on `afb67d58bf3d528e80b2e15ec09cc224ba0ec7b5`. Task 09 stays active and 01 remains passive under §8.1.

**Evidence and decision.** The published Phase 1 commit matched all 14 reviewed blobs and the proposed merge tree. GitHub's [isolated job](https://github.com/cgarness/agentflow-life-insure/actions/runs/51647135952/job/159643771956) passed the previous 89 Deno checks, then reported open intervals in all 33 new scenarios. The database rehearsal did not start. The original local Deno 2.9.6 run missed the leak. Enabling operation and resource checks reproduced all 33 failures. Traces identified the Supabase authentication refresh ticker.

**Changes.** In `scripts/tests/automations/sms-preview-scope.ts`, track the real clients that start auto-refresh during each test and call their public stop method in teardown. Restore the original method even when a scenario fails. Explicitly enable both sanitizers for each case. Keep every scenario and assertion. Record scope in `implementation_plan.md` and this checkpoint in `WORK_LOG.md`.

**Verification.** All 33 scenarios passed repeatedly with leak tracing and with the workflow's test arguments on local Deno. A temporary unrelated interval still failed the test. A deliberately failing case reported its assertion without leaking a refresh interval. Deno lint, focused ESLint and root `npx tsc --noEmit` passed. No network or environment permissions were supplied to the SMS tests.

**Handoff.** Recheck the updated draft's GitHub jobs and the actual two-agency rehearsal. The application, workflow definitions, deployment settings, data and schema are unchanged by this correction. No merge, release, S1 work or provider traffic. Duplicate history, incomplete claims, manual receipts, revocation, query speed and full launch verification remain open.

---

## December 24, 2026 Pacific · SECURITY · V1 item 09 · Protect SMS activity and notifications

**Local Phase 1 ready for review. Production issue open.** Chris approved these 14 files and isolated two-agency testing under `#APPROVE_RLS_CHANGE` before S1. Codex owns [09](https://app.notion.com/p/43fc12023534816b9ae0dfe58f6d8768) on `fix/09-ordinary-sms-visibility`. [Draft 566](https://github.com/cgarness/agentflow-life-insure/pull/566) stays at `eaa62c6aa230c191f434ca11be02ef451f31ffc9` on main `afb67d58bf3d528e80b2e15ec09cc224ba0ec7b5`. No remote write to source or services, release, customer traffic or history repair. [01](https://app.notion.com/p/43fc12023534815d8894eb5aad5d582d) stays passive under §8.1. Keep the freeze.

**Change.** Require current conversation access for legacy SMS activity and inbound alerts. Keep the recipient and agreement gates, typed parent RLS and independent message guards. The private security-invoker predicate checks the actor and tenant before planning parent reads, so unrelated alerts still load without an agency claim. Only the predicate receives authenticated execution. No new schema usage, table access, exposed RPC or stored data change. Save generic activity and alerts. Recheck the current typed owner after saving, require active same-tenant membership and reserve agency Admin fallback for an explicit null owner. Suppress ambiguous routing and stale identity results. Check SMS rows again on display and click. Keep the real operator's preference and block SMS in View As.

**Files.**

- `implementation_plan.md`, `AGENT_RULES.md`, `WORK_LOG.md`.
- `supabase/migrations/20261224180000_sms_preview_scope.sql`, `supabase/functions/twilio-sms-webhook/index.ts`, `supabase/functions/twilio-sms/index.ts`.
- `src/contexts/NotificationContext.tsx`, `src/components/notifications/NotificationRow.tsx`, `src/contexts/__tests__/notificationContext.test.tsx`, `src/components/notifications/__tests__/notificationsDrawer.test.tsx`.
- `supabase/tests/ordinary_sms_contact_scope.sql`, `e2e/automations-local/run.sh`, `.github/workflows/automation-sms-eligibility.yml`, `scripts/tests/automations/sms-preview-scope.ts`.

**Local verification.** PostgreSQL 17.6 on 128- and 136-migration histories passed the two-agency fixture, real history reader, agreement, wrong-tenant, malformed, delegation and revocation cases. Eight persistent connections saw transfer and return. A peer went from nine agency activities plus one missing-tenant activity to two authorized rows and from three addressed alerts to one. The prior owner and leader lost transferred previews. Ordinary message counts, original rows, table grants and non-SELECT policies were unchanged by the migration. The independent contact-history and notification SQL suites passed with two-session contention on disposable native harnesses. The final rerun checked all five fixture savepoints.

**End to end in isolation.** The signed handler, PostgREST 12.2.12, existing routing and observation functions and eight synthetic JWTs passed on both histories. Seven callbacks yielded five intended alerts. The unresolvable message stayed unlinked. The signed STOP fixture recorded the agency restriction. The transport-isolated Deno suite improved from 10/33 to 33/33, including transfer during storage. Vitest passed 117/117 across eight files. Offline Chromium passed with simulated notifications and transport. Root `npx tsc --noEmit` passed. The app check retained all 71 baseline diagnostics byte for byte. Targeted lint had one existing Fast Refresh warning and no errors. Shell and CI syntax passed. Docker and psql were unavailable here. The full isolated GitHub workflow has not run on this local diff.

**Open.** A repeated provider event still produced two message and activity rows and one alert for the same recipient in both the PR and candidate. Authenticated tokens missing organization metadata still triggered pre-existing database error 54001 on messages and activity. Normal signed-out checks passed. Review both before release. The eight prior successful jobs cover only the draft head. Production remains at primary `93fcf667`, secondary `d47ecc8e`, sender v65 and inbound v49. Bundle differences remain. Supabase still reports 422 records and MIGRATIONS_FAILED. No local policy is live.

**Next.** Review the exact patch before any publication to the existing draft. Keep merge and release blocked. Scope manual sends and receipts separately, then wider revocation, query speed, S1 and the remaining two-agency verification. Update Notion at each checkpoint.

---

## December 23, 2026 Pacific · SECURITY · V1 item 09 · Ordinary SMS reads

**Local verification complete for the candidate. Live issue open.** Chris approved `#APPROVE_RLS_CHANGE` for seven files and synthetic tests before S1 only. Codex owns `fix/09-ordinary-sms-visibility` on `afb67d58bf3d528e80b2e15ec09cc224ba0ec7b5`. [09](https://app.notion.com/p/43fc12023534816b9ae0dfe58f6d8768) is the sole active item under Chris’s §8.1 exception. [01](https://app.notion.com/p/43fc12023534815d8894eb5aad5d582d) still awaits a natural Sheets recovery. No GitHub publication, remote SQL write, migration history change, deployment, live message test or provider traffic.

**Decision and files.** The ordinary message rule checks the tenant. A wider lead pool can also pass the existing contact helper. Add one restrictive SELECT policy for authenticated users in `supabase/migrations/20261224051000_ordinary_sms_contact_scope.sql`. Require an active same-agency profile, visible parent and current conversation scope, with separate current and legacy lookups. Preserve automated history, grants and write policies. Add `supabase/tests/ordinary_sms_contact_scope.sql` and wire it into `e2e/automations-local/run.sh` and `.github/workflows/automation-sms-eligibility.yml`. Record the plan in `implementation_plan.md`, the local read contract in `AGENT_RULES.md` and this handoff in `WORK_LOG.md`.

**Verification.** On four isolated PostgreSQL 17.6 migration subsets, a peer initially read 16 ordinary fixture messages. All four passed with two visible. With eight independent authenticated database connections, the first agency's Admin, Team Leader, owner and peer read 9, 6, 5 and 2 after installation. The other agency read 1, 1, 1 and 0. Both shared a group and a phone number. Transfer and return took effect on the same connections. A transaction rollback restored the original state in the disposable lab. A second installation stopped safely. All existing policies, grants and stored messages compared equal. Existing automation history tests passed on the pilot subset. External dispatch was disabled throughout. The older SMS subset derives paths on a second fixture save. The later hierarchy migrations also passed without modifying their guards.

**Performance and code checks.** Separating lead ID comparisons removed a repeated scan. In a local sample of 2,000 additional outbound texts over 200 lead IDs, median owner, leader and Admin page reads were 12.9, 23.3 and 70.3 ms compared with 1.4, 1.2 and 2.0 ms before the guard. Retest with realistic history sizes. All 872 focused Vitest checks passed across 45 files. Root `npx tsc --noEmit`, tooling TypeScript, shell syntax and workflow routing passed. Focused lint reported two existing warnings and zero errors. The app type check still has 71 inherited diagnostics in 43 files. No frontend source changed.

**Handoff.** Docker is unavailable here. Run the full isolated SMS suite, browser sessions, View As, notification and live-update checks with simulated providers during review. Check untyped legacy records, pooled-contact send reconciliation and the wider two-agency matrix. Obtain Chris’s instructions before GitHub publication. Recheck main, migration inventory, serving builds and policies. Resolve S1 with a fresh plan or obtain a separate release exception. The old 272-row runbook is stale against 422 entries and a missing baseline. Require exact approval before remote application, then verify access and run advisors. If legitimate reads regress, contain and review a forward correction. Do not restore agency-wide reads. Paid rollout remains on hold.

---

## December 23, 2026 Pacific · Google Sheets recovery · V1 item 01

**Production worker deployed. Draft review and natural recovery verification pending.** Chris approved the single worker replacement and a separate four-file draft PR. Codex owns `test/sheets-recovery-20261223` on `93fcf66716816e65cb3265d9fb8edb7e9b16f47f` ([#564](https://github.com/cgarness/agentflow-life-insure/pull/564)). The primary sites serve that commit. The secondary site stays on its approved hold at `d47ecc8e`. No website or database release was needed. The historical default-branch migration status remains a separate open issue.

**Cause and release.** The v5 entry point matched main but its bundled parser accepted only v1. Recovery could return success and mark a healthy v2 source for review. At 16:25:59 Pacific the approved 18-file package from main replaced only `google-sheets-push-maintenance` in AGENTFLOW CRM. v6 is ACTIVE with the original internal token check, `verify_jwt=false` and no import map. All 18 retrieved files matched byte for byte. Provider SHA-256 `6a35bad0d394e384be580c428eec4dc144741ab188bab04b59facadc64982015`. The other 85 functions retained their versions. No migration, manual production job, remap or replay ran.

**Checks.** Before release, the isolated interruption and reconnect cases reproduced the false review on v5. The candidate preserved v1/v2 values and ownership, including a leading-zero ZIP, and a second agency’s control lead stayed unchanged. A stop after both commits produced no extra leads. After release, the new local test failed as expected against retrieved v5 (one of two rows imported) and passed against retrieved v6 and the repository candidate (63 checks, 13 leads, 13 linked receipts, no false reviews). Root `npx tsc --noEmit`, maintenance Deno check and whitespace checks passed. The optional offline Deno check of the broader harness still reports the pre-existing Node timer type at `google-sheets-api/push.ts:76` with the local npm adapter. The API was unchanged.

**Files and handoff.** `scripts/google_sheets_push_e2e.ts` exercises lease expiry, late completion and replay. `AGENT_RULES.md` records the dependency check. `implementation_plan.md` and `WORK_LOG.md` record scope and evidence. After deployment, the scheduler continued, six sources and six watches were healthy and no job was waiting. No natural import recovery had occurred at this check. Review CI and the draft, then verify any natural recovery using source health and linked receipts. Keep [item 01](https://app.notion.com/p/43fc12023534815d8894eb5aad5d582d) open. No merge or further production changes approved.

---

## December 19, 2026 Pacific — TEST · Restore invitation manager coverage on draft #564

**Local verification passed. Hosted checks pending.** Chris approved a test-only correction on `fix/production-audit-20261219` at `ed5c43d6`. Codex reproduced the failure in the original test. Its Admin fixture omitted the active status, session claims and revision required by User Management. The fixture now uses its existing synthetic profile and a matching synthetic session. The positive test still verifies the full manager list and its agency and status filters. A new case removes the session and checks that the Admin sees no invite button and no manager lookup occurs. Production session validation and permissions are unchanged.

**Files** · `src/components/settings/user-management/__tests__/userManagementScope.test.tsx`, `implementation_plan.md`, `WORK_LOG.md`.

**Evidence** · The original file had one failure in 22 tests. All 23 now pass. The wider hierarchy frontend selection passed all 800 tests in 60 files using synthetic data. The root `npx tsc --noEmit` and whitespace checks passed. Changed TypeScript lint retained one Calendar warning. The app typecheck still reports 71 existing diagnostics, none in the modified test.

**Handoff** · Verified disabled preview tracking and automatic production domain assignment in both Vercel projects and disabled automatic branching and Git production deployment in Supabase. The primary site remains at `cc07a9ae` and the secondary stays at `d47ecc8e`. Verify the published tree and all GitHub checks before release review. No merge, release, migration, production data change, invitation, real call or message. Live calls monitoring stays deferred.

---

## December 19, 2026 Pacific — BUGFIX · Complete ClearPath lint coverage for draft #564

**Local checks passed. Hosted checks pending.** The GitHub comparison at 4b4025ba reached its lint/build gate. Running its full changed-file lint command reproduced one error in the recovered alert message regex. The initial local lint scope included only frontend files. Codex replaced the expression with an equivalent whitespace and ASCII control match. No lint exception. The alert formatter is now source-equivalent in behavior rather than byte-identical to the deployed file. Preserve v26 as served.

**Files.** `supabase/functions/clearpath-lead-alert/message.ts`, `supabase/functions/clearpath-lead-alert/message.test.ts`, `implementation_plan.md`, `WORK_LOG.md`.

**Verification.** Compared the output of the old and new formatters across all 1,114,112 Unicode code points in synthetic names. Identical output. All three Deno tests passed, including adjacent control characters, Unicode space and text preservation. Full changed TypeScript lint passed with the inherited Calendar dependency warning. Root `npx tsc --noEmit` and diff checks passed. No app code changes in this follow-up.

**Handoff.** The separate User Management test failed identically on main and draft #564. The Admin fixture lacks active status, matching session claims and session revision. Keep the production permission guard intact. No merge, deployment, live data, provider or monitoring change. The secondary hold continues.

---

## December 19, 2026 Pacific — BUGFIX · Production audit repairs

**Local verification complete. Awaiting publication and CI.** Codex owns `fix/production-audit-20261219` from `cc07a9ae`. Chris approved this single repair package and a §8.1 exception while earlier verification remains open. Live calls monitoring is deferred at his request. Keep the feature freeze and secondary hold. No merge, deployment, hosted write, message, test agency or real call in this step.

**Changes.** Campaign bulk actions use only currently visible membership IDs and check the campaign, organization, status filter and affected count. A scope change discards stale selections. Campaign removal verifies the returned campaign ID and the confirmed status with one tenant-scoped delete. Existing membership cascade handles cleanup atomically. The settings flow retains its existing non-draft access. Calendar now includes every week, uses local AM/PM labels and shares the chosen date across views and Agenda. The public contact route gives invitation instructions instead of collecting an unsent inquiry. Updated pricing-page actions without changing prices. Shared marketing navigation is outside the original file list.

**Source reconciliation only.** The live voicemail callback v61 matches the two restored runtime files at `02b8ba5c`. The new agent mailbox query already used by inbound v73 is recognized. Live ClearPath v26 matches the three handler-local files at `a6c3a9e2`. Preserve both live deployments as-is. Its two historical SMS helper versions remain separate. Do not deploy the repository bundle over them. The restored tests use the existing cleanup dependency type for the historical worker fixture. No changes to outbound voice, call ownership, permissions, shared dependencies, migrations or hosting configuration.

**Files**
- `WORK_LOG.md`
- `implementation_plan.md`
- `src/lib/__tests__/voicemailCallbackContract.test.ts`
- `src/lib/__tests__/voicemailOwnershipRecovery.test.ts`
- `src/lib/__tests__/voicemailRecordingPipeline.test.ts`
- `src/pages/CalendarPage.tsx`
- `src/pages/CampaignDetail.tsx`
- `src/pages/ContactPage.tsx`
- `src/pages/PricingPage.tsx`
- `src/pages/__tests__/calendarPageListFilter.test.tsx`
- `src/pages/__tests__/campaignDetailLeadFilterEmpty.test.tsx`
- `src/pages/__tests__/contactPage.test.tsx`
- `supabase/functions/clearpath-lead-alert/handler.test.ts`
- `supabase/functions/clearpath-lead-alert/handler.ts`
- `supabase/functions/clearpath-lead-alert/index.ts`
- `supabase/functions/clearpath-lead-alert/message.test.ts`
- `supabase/functions/clearpath-lead-alert/message.ts`
- `supabase/functions/twilio-recording-status/idempotency.ts`
- `supabase/functions/twilio-recording-status/index.ts`

**Evidence.** The callback tests exposed 45 failures against the old reader. The corrected package passed 429 Vitest tests in 22 files including simulated provider, caller scope, contact access, disposition and call record checks, and two isolated Deno alert tests. A standalone synthetic PostgreSQL 17.6 fixture verified zero-row, blocked and successful cascades without touching contacts. The live FK was checked read-only. Chromium 143 isolated fixtures passed keyboard, selection, date, invitation and layout checks at 375, 820 and 1440 px in both themes. The root `npx tsc --noEmit`, Vite production build with synthetic configuration and diff checks passed. Scoped frontend lint has one existing Calendar hook warning. The application typecheck retains 71 of 72 baseline diagnostics with none added. The direct esm.sh check was unavailable. A separate Deno comparison with the locked Supabase JS 2.98.0 npm package showed the same two existing recording handler narrowing diagnostics on main and candidate. No runtime changes for type cleanup. No full-suite or live provider test.

**Deployment checks and return plan.** Main and all three primary aliases agree. Both Vercel projects have preview tracking and automatic production assignment off. Supabase automatic branching and production Git deploy are off. The latest visible main workflow log (August 21) reports missing local versions for remote history. November 14 is a branch metadata timestamp. All 150 post-baseline SQL files have matching entries in the 422-row history. No retry or metadata repair. After CI and explicit release approval, verify the primary UI and unchanged backends. Revisit Sheets maintenance v5 recovery compatibility, confirmation preview guidance, database history and restore proof, native Safari, fresh callback audio and the next legitimate agency setup against the updated baseline. Live calls stays deferred until Chris resumes it.

---

## December 15, 2026 Pacific — TEST · Wait for inbound call cleanup in PR #563

**Verified locally, CI pending.** Chris approved this test-only follow-up to `674f4707`. Codex added a final assertion to `src/components/layout/__tests__/floatingDialerManualQuickCall.test.tsx` and updated `WORK_LOG.md`. The new test waits for the provider's existing deferred disconnect reset to reach ready and idle before the test environment closes.

The first hosted comparison reported one unhandled `window is not defined` error without a source location. The repository's delayed teardown procedure isolated one extra reset callback in the new test. Running that test alone under delayed teardown went from one error to zero. The full manual Quick Call fixture under the same stress still recorded 44 pre-existing duration timer errors, equal to main. No application timer or test gate changed. Normal focused run passed 496 tests across 33 files, along with targeted lint, root TypeScript and whitespace checks.

No runtime, migration, deployment, permissions or production changes. Recheck the updated PR. Merge and the release described below still need separate approval.

---

## December 15, 2026 Pacific — BUGFIX · Full contact access from Quick Call and answered calls

**Verified locally, pending review and release.** Chris approved both access fixes. Codex owns `fix/answered-contact-quick-call` from `facf6391`. Quick Call now separates View Full Contact from the action that selects or dials a result, including the multiple-match chooser. The selected card can open the same typed route. During an answered call the dialer can minimize while the contact is open.

For an unlinked inbound call the new reader checks this exact server-confirmed answer and the agent's own records across all three contact types. One owned match must also pass existing visibility and phone checks. A stored contact link cannot be replaced. The browser displays the result only for the current call, actor and agency. Ring display, shared history, ownership, voice transport, routing, dispositions and reporting keep their current sources. This does not merge duplicate information or fill missing fields.

**Files**
- `AGENT_RULES.md`
- `implementation_plan.md`
- `scripts/sticky-numbers/answered-call-contact-tests.mjs`
- `src/components/dialer/ViewFullContactButton.tsx`
- `src/components/layout/FloatingDialer.tsx`
- `src/components/layout/__tests__/floatingDialerContacts.test.tsx`
- `src/components/layout/__tests__/floatingDialerManualQuickCall.test.tsx`
- `src/contexts/TwilioContext.tsx`
- `src/hooks/useAnsweredCallContact.ts`
- `src/integrations/supabase/types.ts`
- `src/pages/__tests__/dialerPageReportsV2Exceptions.test.ts`
- `supabase/migrations/20261215234500_answered_call_contact.sql`
- `supabase/migrations/rollback/20261215234500_answered_call_contact.rollback.sql`
- `WORK_LOG.md`

**Evidence.** Isolated PostgreSQL 17.6 with the repository Quick Call scaffold passed 24 role-scoped checks including four matches, real ingestion, routed wave and claim SQL, ambiguous ownership, invalid IDs, cross-tenant denial, permission changes, no change to shared call data, grants, rollback and reapplication. A read-only check of the eligibility conditions on the two reported callbacks matched the agent's own record both times. Local Chromium 149 and WebKit 26.0 passed pointer and keyboard checks at 375 and 1440 px in both themes with synthetic data. All 496 focused tests passed in 33 files, including the voice provider with a simulated SDK, outbound call creation, outcome persistence and log checks. Root `npx tsc --noEmit`, Vite build and whitespace checks passed. The application typecheck has the same 72 diagnostics as the base and targeted lint has the same seven provider warnings. No new diagnostics.

**Release handoff.** Both Vercel projects have preview tracking and automatic production domain assignment off. Supabase automatic branching and Git production deploys are off. Preserve these settings and the secondary site hold. No live mutation, migration, deployment, provider call or test message in this step. After CI and explicit authorization, apply only `20261215234500_answered_call_contact.sql` (SHA-256 `75c212050ed0d08f658888b3c9caa9badc2e6e0765b0895a7c3dae582a1527e1`). Verify grants, readback, authorized lookups and advisors. Merge the reviewed tree, check staged builds, promote only the primary and verify live. Live call acceptance remains untested. Rollback requires approval, frontend first.

---

## December 15, 2026 Pacific — BUGFIX · Phone System clicks verified locally

**Awaiting review and release.** Codex on `fix/phone-directory-clicks`, based on `4ca50ba5`. In WebKit 18.4 and 26.0 the last number's Details button could capture clicks across the whole viewport when the directory used table rows at 768 px and wider. The summary row now handles a single click, including keyboard activation of its native disclosure button. The details panel stays in a separate row.

**Files.** `src/components/settings/phone/NumberDirectory.tsx`, `scripts/tests/phone-number-purchases/browser/check.mjs`, `implementation_plan.md` and `WORK_LOG.md`.

**Verification.** The new Chromium test failed on the original stretched button and passed with the change. The isolated directory passed pointer, keyboard, filter, dialog, navigation and detail checks at 375, 767, 768, 820, 1024 and 1440 px in WebKit 18.4, WebKit 26.0 and Chromium 149. No external requests. The full Chromium purchase fixture, both themes, 119 focused tests, targeted lint, root `npx tsc --noEmit`, production build and whitespace checks passed. The app TypeScript check retained the same 72 diagnostics as the base. The WebKit checks used Playwright on Linux. Native Safari verification is pending.

**Handoff.** No migrations, production deploys, provider requests or live settings changes. Both Vercel preview tracking switches and Supabase automatic branching and production deployment were off before publication. Check CI and the exact diff, obtain approval before merge and primary promotion, then verify the serving deployment and Phone System. Keep the secondary release hold.

---

## December 13, 2026 Pacific — DOCS · One active implementation and verified releases

Chris approved a written workflow rule for every AgentFlow coding agent. Codex prepared this documentation change on `docs/workflow-completion-20261213` from `3fe8e2f1`. See [§8.1](AGENT_RULES.md#81-mandatory-work-completion-and-production-synchronization) for the checks before editing, resuming, merging and closing work. Preserve unfinished work, report unexplained differences and require Chris’s explicit approval for exceptions. Read-only planning can continue.

**Preflight.** PR #560 was merged. No open PRs were visible at kickoff. The primary site’s release commit differed from main, but the intervening change had no website source or build input changes. The deployed provisioning handlers matched their repository entry points. Existing secondary hosting and database follow-up remain separate. The feature freeze continues.

**Files.** `AGENT_RULES.md`, `AGENTS.md`, `implementation_plan.md` and `WORK_LOG.md`. The existing Claude entry point imports `AGENTS.md`.

**Verification and handoff.** Local documentation scope, links, retained history, whitespace and root `npx tsc --noEmit` checked. The root TypeScript project has an empty file list. This entry precedes integration. Confirm final PR, main and runtime readbacks in the release handoff. No application, migration, deployment configuration or automation changes. Automated enforcement is deferred.

## December 13, 2026 Pacific — BUGFIX · Twilio provisioning verified locally

**Local review only. AgentFlow remains NOT READY. The feature freeze continues.** Chris approved a 12-file implementation and isolated verification from `9c736e8d`. The trigger sent a bracket-wrapped service credential and worker v46 returned 401 before Twilio. The 24 pending token failures were downstream 503 responses. Chris remains the sole Super Admin. No credential was exported or changed.

The insert trigger queues an expiring organization-bound proof. A new dispatcher validates and consumes it after the agency transaction commits, then calls the existing authenticated worker with its runtime credential. The worker shares a durable organization claim with the unchanged owner retry route. One provider request is allowed. Separate SID capture, create-only Vault storage, an atomic link and a permanent hold protect ambiguous results. The migration starts paused. Its containment script preserves in-flight settlement and all existing links.

**Paths**

- `implementation_plan.md`, `AGENT_RULES.md`, `WORK_LOG.md`
- `supabase/config.toml`
- `supabase/migrations/20261213174637_twilio_provisioning_guard.sql`
- `supabase/migrations/rollback/20261213174637_twilio_provisioning_guard.rollback.sql`
- `supabase/functions/dispatch-twilio-provisioning/index.ts`
- `supabase/functions/provision-twilio-subaccount/index.ts`
- `supabase/tests/twilio_provisioning_guard.sql`
- `scripts/tests/twilio-provisioning/run.mjs`, `scripts/tests/twilio-provisioning/provider.mjs`, `scripts/tests/twilio-provisioning/handlers.test.ts`

**Verification.** The loopback database and PostgREST harness passed 21 checks. The automatic transaction and eight simultaneous owner retries each produced one simulated account on their separate synthetic targets. Credential denial, replay, interference, lost responses, timeout, Vault and save failures produced no duplicate. The synthetic Admin token transitioned from 503 to 200. Deno passed 18 cases and both new handler versions type-checked. Seven Vitest files passed 111 cases including simulated device registration and call guards. Root TypeScript and the Vite build passed. Application TypeScript retained all 72 pre-existing diagnostics with identical output. The fixture simulates Auth, unrelated defaults and Twilio. See [reproduction and limits](implementation_plan.md#local-verification-record).

**Context snapshot.** No GitHub publication, hosted migration, Edge deployment, provider action, retry or browser phone registration was part of this local approval. Read-only deployment checks found both Vercel preview tracking and automatic production assignments disabled, and both Supabase automatic branching and Git production deploy disabled. The default Supabase branch reports MIGRATIONS_FAILED. Do not replay historical migrations. Hosted warning baseline was 273 security and 246 performance findings with no health findings. Publication, release, activation and any one-agency recovery need separate approval. Verify the Twilio parent, account history, existing mappings and Vault before any recovery. The automatic path is verified in isolation, live confirmation pending.

---

## December 11, 2026 Pacific — SECURITY · SEC-02e invitation access complete locally

Chris approved the 24-path local plan on SEC-02d. The candidate routes ordinary invitation management through one verified server operation. Agency Admins manage their own agency. Team Leaders manage only Agent invitations they issued to their direct recruits. Chris retains the sole Super Admin identity and a specific cross-agency resend. The first Admin of a new agency continues through the protected provisioning request.

Copy Link is independent of email. A list returns display and action fields. An explicit Copy retrieves one link. Revoke records the transition and retains history. Mail receipts distinguish a provider acceptance, a definite refusal and an unresolved handoff. A retry reuses the original operation, including when the earlier result was held. The signup pages consume the smaller public display, and the invitation landing page replaces its history entry when advancing.

**Verification.** Both loopback-only stacks passed, with 92 named checks using local SMTP and 94 using the signed mail hook. Four concurrent Copy requests produced one invitation and zero handoffs. Four initial sends produced one handoff. Three competing resends also produced one handoff. The historical W13 case passed on seven schema states. The existing invitation SQL block passed in S2 and S3. Four Chromium layouts passed keyboard, focus and overflow checks. The 28 scoped Vitest files passed 489 cases and Deno passed 192 signup, retirement and template cases. Root TypeScript and the production build passed. Application TypeScript retained 72 diagnostics, and lint retained 10 errors and 138 warnings. Neither comparison added a diagnostic. Local advisors added one informational unused-index finding and no warning. [Verification matrix](docs/plans/foundation-stabilization/verification-matrix.md#sec-02e-local-verification)

**Files touched**

- `implementation_plan.md`
- `supabase/migrations/20261212042848_invitation_management_access.sql`
- `supabase/migrations/rollback/20261212042848_invitation_management_access.rollback.sql`
- `supabase/tests/invitation_management_access.sql`
- `src/integrations/supabase/types.ts`
- `src/lib/supabase-users.ts`
- `src/components/settings/UserManagement.tsx`
- `src/components/settings/user-management/PendingInvitesTable.tsx`
- `src/components/settings/user-management/InviteUserModal.tsx`
- `supabase/functions/invite-user/index.ts`
- `supabase/functions/send-invite-email/index.ts`
- `src/pages/AcceptInvitePage.tsx`
- `src/pages/SignupPage.tsx`
- `src/components/settings/user-management/__tests__/PendingInvitesTable.test.tsx`
- `src/components/settings/user-management/__tests__/InviteUserModal.test.tsx`
- `src/lib/__tests__/teamLeaderInvitations.test.ts`
- `src/pages/__tests__/acceptInvitePage.test.tsx`
- `src/pages/__tests__/signupPage.test.tsx`
- `src/test/integration/hierarchyFrontendCompat.integration.test.ts`
- `AGENT_RULES.md`
- `docs/plans/foundation-stabilization/findings.md`
- `docs/plans/foundation-stabilization/verification-matrix.md`
- `docs/plans/foundation-stabilization/checkpoint.md`
- `WORK_LOG.md`

**Context snapshot.** Migration `20261212042848`, its containment pause, the two Edge handlers and the frontend were exercised locally. The pause preserved outstanding signup links, sign-in, receipts and settlement. Closing production reads found only Chris’s active, confirmed Super Admin account. Hosted migration history, GitHub main and the primary Vercel deployment remained at the reviewed versions. Publication, full-schema rehearsal, hosted release and the design of an administrator-facing confirmation recovery action remain separate decisions. AgentFlow remains NOT READY under the feature freeze. [Checkpoint](docs/plans/foundation-stabilization/checkpoint.md)

---

## December 11, 2026 Pacific — SECURITY / BUGFIX · SEC-02d complete locally

Chris approved the 23-path local repair and confirmed his account is the only Super Admin. A read-only production check found exactly that account. The database candidate binds the role and flag to its verified UUID. A new agency receives one Pending agency Admin invitation.

The New Agency wizard collects both steps before saving. A single transaction creates the agency, verifies its seeded defaults, saves branding, and records the invitation and request receipt. An interrupted save reconciles against its original key. Delivery records an explicit provider acknowledgment. A definite failure can be retried under a cooldown. An unknown outcome holds additional sends. New Super Admin invitations are refused in the issue, database and resend paths. Both expired-confirmation templates direct the recipient to their agency administrator.

Two loopback-only stacks exercised real PostgreSQL, Auth, PostgREST and Edge with synthetic accounts and delivery. Four concurrent creates yielded one agency, three simultaneous sends yielded one handoff, and the first Admin confirmed and signed in within the correct tenant. The populated pause preserved existing accounts and receipt lookup. Both signup-resend configurations delivered a one-use replacement after expiry. The scoped Vitest suites passed 494 cases. Deno passed 73 signup, 56 retirement and 63 mail cases. Root TypeScript and build passed. Application TypeScript and lint matched their inherited findings. Local database advisors matched before and after. [Verification matrix](docs/plans/foundation-stabilization/verification-matrix.md#sec-02d-local-verification)

**Files touched**

- `implementation_plan.md`
- `supabase/migrations/20261212031911_first_agency_admin.sql`
- `supabase/migrations/rollback/20261212031911_first_agency_admin.rollback.sql`
- `supabase/tests/first_agency_admin.sql`
- `src/integrations/supabase/types.ts`
- `src/lib/supabase-users.ts`
- `src/pages/SuperAdminDashboard.tsx`
- `src/components/super-admin/provisioning/AgencyProvisioningWizard.tsx`
- `src/components/super-admin/provisioning/__tests__/AgencyProvisioningWizard.test.tsx`
- `src/lib/__tests__/agencyProvisioning.test.ts`
- `supabase/functions/send-invite-email/index.ts`
- `supabase/functions/invite-user/index.ts`
- `src/lib/__tests__/teamLeaderInvitations.test.ts`
- `supabase/functions/_shared/systemEmailTemplates.ts`
- `supabase/functions/_shared/systemEmailTemplates.test.ts`
- `supabase/templates/auth/confirm_signup.html`
- `src/lib/__tests__/systemEmailLogoAsset.test.ts`
- `docs/auth-email-templates.md`
- `AGENT_RULES.md`
- `docs/plans/foundation-stabilization/findings.md`
- `docs/plans/foundation-stabilization/verification-matrix.md`
- `docs/plans/foundation-stabilization/checkpoint.md`
- `WORK_LOG.md`

**Release status.** Local migration `20261212031911` and its pause ran only on disposable fixtures after SEC-02c. Both stacks shut down. GitHub main remained at `ba649c6f` with zero open PRs. Production still has 416 migrations through `20261206033345`. No hosted migration, deployment, settings write, new agency, account or message occurred. AgentFlow remains NOT READY and the feature freeze continues. Further invitation-access hardening, account-bound recovery design, hosted compatibility and release authorization are tracked in the [checkpoint](docs/plans/foundation-stabilization/checkpoint.md).

---

## December 11, 2026 Pacific (December 12 UTC) — SECURITY · BUGFIX · SEC-02c verified locally

Chris approved the [18-file plan](implementation_plan.md#approved-local-file-list) and isolated testing. The previous [PR #559](https://github.com/cgarness/agentflow-life-insure/pull/559) merged at `ba649c6f` with both builds staged, the four domains unchanged and both settings restored. That merge completed SEC-02b source reconciliation.

Codex recorded the plan first, then added migration `20261212001623`, its contingency pause and rollback-only SQL tests. The local `create-user` handler and two security harness files now exercise a short-lived attempt with a database-verified outcome. Auth insert, profile and invitation acceptance commit together. The server resolves interrupted writes before authorizing a retry. AuthContext, SignupPage, ConfirmationPage and their three tests distinguish provider acceptance, unconfirmed delivery and an uncertain signup. Updated the rules, findings, verification matrix, checkpoint and this log.

[Local evidence](docs/plans/foundation-stabilization/verification-matrix.md#sec-02c-local-verification) covers the populated upgrade, two agencies, one concurrent winner, stale and interrupted requests, mail failure, preservation of confirmation and sign-in during the pause, and four complete teardowns. Deno passed 73 signup, 56 retirement and 62 email tests. All 32 negative controls were detected. Vitest passed 487 tests in 25 files. Root TypeScript and build passed. The existing 73 application diagnostics in 45 files and 10 lint errors with 147 warnings remain.

**No publication or hosted action.** No migration outside disposable databases, Edge deployment, Vercel change, live signup, delivery or historical correction. Old v79 cannot serve during this transition. [Next review](docs/plans/foundation-stabilization/checkpoint.md) covers new-agency Admin issuance, Super Admin invitations, grant-free account creators, recovery for already-created users and hosted compatibility. AgentFlow remains NOT READY and the freeze continues.

---

## December 11, 2026 Pacific — SECURITY · SEC-02b verified in production

Chris accepted the risk to unknown direct clients and approved one targeted deployment, two non-writing checks, advisor reads and a 30-minute observation. At 12:42:52 p.m. Pacific Supabase activated `accept-invite` v69 from local commit `524649ab`. The verified 2,718-byte handler preserves JWT verification, OPTIONS and lookup. Direct acceptance returns a generic non-cacheable 410. The earlier isolated rehearsal passed 162 refusal checks and two-agency signup, email confirmation and login on both stacks.

Both authorized production checks passed. Only the matching v69 OPTIONS and POST appeared in the 30-minute window. The [verification matrix](docs/plans/foundation-stabilization/verification-matrix.md#sec-02b-production-verification) records delayed logs and the final matching source. Live signup and delivery remain unverified. Advisor counts, 84 adjacent functions and the 416 migration records were unchanged. The root typecheck passed and application TypeScript retained 73 diagnostics in 45 files.

Local records touched `implementation_plan.md`, `AGENT_RULES.md`, `docs/plans/foundation-stabilization/findings.md`, `docs/plans/foundation-stabilization/verification-matrix.md`, `docs/plans/foundation-stabilization/checkpoint.md` and `WORK_LOG.md`. No GitHub write, Vercel change, migration, settings change, real signup or message. The tested function source and tests were unchanged locally.

[Next](docs/plans/foundation-stabilization/checkpoint.md) is separately approved source reconciliation. Main still contains the unsafe writer. Keep it out of releases and recovery. The isolated rollback and mail failure findings remain open. AgentFlow remains NOT READY and the freeze continues.

---

## December 11, 2026 Pacific — SECURITY · SEC-02b legacy acceptance repair verified locally

Chris approved an eight-file local repair and isolated tests. Production accept-invite v68 remains unchanged. The candidate removes its confirmed-account creation and invitation update. The existing POST acceptance action now returns 410 before secret or service access. Keep OPTIONS, the read-only lookup, website invitation link, signup RPC, canonical signup and agency-group acceptance separate. Lookup JSON is now non-cacheable, only string body tokens are used for lookup and unhandled errors use a generic message.

The local files are `implementation_plan.md`, `supabase/functions/accept-invite/index.ts`, `scripts/tests/security/accept-invite-retirement.ts`, `AGENT_RULES.md`, `docs/plans/foundation-stabilization/findings.md`, `docs/plans/foundation-stabilization/verification-matrix.md`, `docs/plans/foundation-stabilization/checkpoint.md` and `WORK_LOG.md`. No migration, deployment, GitHub change, production mutation, live endpoint test or real message.

[Verification](docs/plans/foundation-stabilization/verification-matrix.md#sec-02b-local-verification) covers 56 handler cases, 12 detected negative controls, 31 canonical signup cases, 62 email tests and 74 focused UI tests on each tree. Root TypeScript passed. Both builds produced 58 identical files. Application TypeScript still has 73 diagnostics across 45 files. Lint retained 10 errors and 147 warnings.

The [checkpoint](docs/plans/foundation-stabilization/checkpoint.md) closes the separately approved December 10 [#558 merge](https://github.com/cgarness/agentflow-life-insure/pull/558) at `4067d620`. Its builds stayed staged. Next resolve external caller impact and plan isolated native proof before any release. AgentFlow remains **NOT READY**. The feature freeze continues.

---

## December 10, 2026 Pacific — SECURITY · SEC-02a invitation-only guard verified locally

Chris approved local source reconciliation against PR #557 merge `5dd7d2c0386ef58b8f992383e60ac502582605ad`. Codex restored the live create-user v79 non-invite 403 after credential validation and token classification. The old self-service code remains unreachable. Invitation processing, JWT verification, shared mail code, the frontend and the lockfile are unchanged.

Earlier, under separate approval, Supabase public signup was disabled and verified after reload at 20:44 PST. Existing email sign-in and confirmation remained enabled. This local package made no deployment, migration, production change or provider call. No publication, PR or merge.

The ten paths are `implementation_plan.md`, `supabase/functions/create-user/index.ts`, `scripts/tests/security/create-user-invitation-only.ts`, `scripts/tests/security/support/create-user-http.ts`, `scripts/tests/security/support/create-user-mail.ts`, `AGENT_RULES.md`, `docs/plans/foundation-stabilization/findings.md`, `docs/plans/foundation-stabilization/verification-matrix.md`, `docs/plans/foundation-stabilization/checkpoint.md` and `WORK_LOG.md`. The three-file PR #557 closeout is retained once.

[Verification](docs/plans/foundation-stabilization/verification-matrix.md#sec-02a-local-verification) covers 31/31 handler cases locally and on a local copy of v79, eight detected mutations, Deno check and lint, 61/61 focused browser tests per tree, root TypeScript exit 0 and 58 byte-identical build outputs. Application TypeScript retained 73 diagnostics in 45 files. Lint retained 10 errors and 147 warnings. No new diagnostics.

[Next](docs/plans/foundation-stabilization/checkpoint.md) is a dedicated source review and separately approved publication. Keep public registration off. Legacy acceptance, invitation token visibility and issuance, database metadata trust, recovery and real confirmation delivery remain open. AgentFlow remains **NOT READY**. The feature freeze continues.

---

## December 10, 2026 Pacific — SECURITY / DOCS · PR #557 merged, existing frontends retained

Chris Garness separately approved merging the verified 15-file FND-00/FND-01 and SEC-01 reconciliation. At 20:21:12 PST GitHub merged [PR #557](https://github.com/cgarness/agentflow-life-insure/pull/557) at `5dd7d2c0386ef58b8f992383e60ac502582605ad`. Its tree matches the tested candidate. The repository’s `create-organization` handler now matches the live v79 refusal byte for byte. [Merge receipt](https://github.com/cgarness/agentflow-life-insure/pull/557#issuecomment-7609755529)

Both automatic Vercel builds finished READY and staged while automatic production domain assignment was OFF. Codex restored both settings to ON and verified all four aliases still served their previous deployments. Supabase Git production deployment and automatic branching remained OFF. The 85 active Edge functions and 416 migration entries were unchanged. No promotion, recovery, manual deployment, migration, production probe or Supabase mutation occurred.

All 12 PR Actions jobs passed on their first attempt. All 535 Vitest files passed with 7,771 passing cases, 38 unchanged pending cases and zero reported unhandled errors. Root TypeScript passed. Application TypeScript retained the same 73 diagnostics in 45 files. The 56-request native rehearsal remains local evidence. No Actions workflows ran on the merge SHA.

Local documentation only, prepared separately in order, covers `implementation_plan.md`, [`docs/plans/foundation-stabilization/checkpoint.md`](docs/plans/foundation-stabilization/checkpoint.md) and `WORK_LOG.md`. The checkpoint lists the exact builds, serving deployments and outstanding gates. AgentFlow remains **NOT READY** and the feature freeze continues. Next scope SEC-02 and FND-02 separately.

---

## December 6, 2026 Pacific — Foundation and SEC-01 source publication candidate

Chris approved publication of `integration/foundation-sec01-reconciliation-20261206` and one draft PR to `main` from release-record commit `1c22469780463d9940fdeb667fa38bb98aa9ae59`, tree `a7411d846d1f41ea6482cb3f1f919d967121d958`. The 15-path diff carries forward the foundation tests, fixture, native test and production retirement handler. The new commit adds the exact branch exclusion in `vercel.json`, corrects the historical standalone-route note in `AGENT_RULES.md` and updates the plan, release record, checkpoint and this log. The published monitoring evidence is identified by ZIP member and digest in the [checkpoint](docs/plans/foundation-stabilization/checkpoint.md).

All implementation and test inputs match the release-record tree. On the publication branch the root typecheck exited 0. The app typecheck exited 2 with the original 73 diagnostics in 45 files and byte-identical output. A fresh Deno 2.5.6 check, lint and 56-request native loopback run passed. The Deno permission trace covered one loopback port and the handler side-effect counters remained zero. The prior fenced Edge-runtime and database rehearsals remain separately identified in the [release record](docs/plans/foundation-stabilization/release-plan.md). Durable native checks in GitHub Actions belong to FND-02.

At preparation, remote `main` was `3a53e40bcee557063c2b822e61cd986404921855`. Management reads confirmed the exact 466-byte v79 handler, its provider bundle, the 416-entry migration ledger, the known failed default Supabase branch and the four existing frontend alias assignments. The first push requires the remaining current integration-control reads. Record the exact tested head, integration tree, check conclusions and final management readbacks with the draft PR. This is source publication only. Chris retains merge and release authority. AgentFlow remains NOT READY and the feature freeze continues.

---

## December 6, 2026 UTC — SECURITY · SEC-01 standalone provisioning retired in production

Chris Garness accepted the potential disruption to remaining external, dynamic or infrequent callers and approved one targeted deployment on `jncvvsvckxhqgqvkppmj`. At 17:13:57.415 UTC Supabase activated `create-organization` v79, ID `262d4d91-c1ed-4301-87b7-d10d5fa60039`. Codex submitted the approved singleton file array once. Full source, entrypoint, provider hash and settings were read back before one bodyless OPTIONS (200, `ok`) and one bodyless GET (410, expected retirement response). Both retained the CORS contract. [Release manifest and recovery](docs/plans/foundation-stabilization/release-plan.md)

The release used source commit `3bacce0feb3a5ec68b4c47fb460b561b8ec802bc` and changed documentation only in this checkout. Files touched were `implementation_plan.md` first, `AGENT_RULES.md`, this log, and foundation `release-plan.md`, `findings.md`, `verification-matrix.md` and `checkpoint.md`. Production handler SHA-256 `9399323a815a1cfc9d8f1a7e7de41db727f88a8fa2c1069a6aa04de860e62b3e`. Provider bundle SHA-256 `a004ad2185fed250eb2c0d6ec8ad142089f7eef72167a02848f366203affd9c0`. Gateway JWT verification remained false and the import map remained absent. No migration, other deployment or GitHub publication occurred.

The 30-minute observation ran from 17:13:57.415 to 17:43:57.415 UTC. In 889 gateway, 104 function-edge and 3 Auth records, only the two authorized smokes matched the retired route. The monitored onboarding routes had no matching traffic. The delayed reread agreed. Independent review verified deployment identity, source, smoke results and execution order. A post-window management read confirmed ACTIVE v79.

Root typecheck passed. App typecheck reproduced the full 73 inherited diagnostics in 45 files. Security, performance and health advisors returned 6, 7 and 0 groups respectively. At 17:41 UTC remote main still contained the v78 implementation. Source reconciliation and SEC-02 require separately scoped work. AgentFlow remains NOT READY and the feature freeze continues. [Verification matrix](docs/plans/foundation-stabilization/verification-matrix.md) · [Checkpoint](docs/plans/foundation-stabilization/checkpoint.md)

---

## December 6, 2026 UTC (December 5 Pacific) — SECURITY · SEC-01 verified locally; production decision pending

Chris authorized the one-function retirement candidate, local native rehearsal, read-only caller investigation, documentation and downloadable handoff. The previous foundation branch is preserved at `57b965eb`. Local branch `local/sec-01-retirement` records code/test commit `3bacce0feb3a5ec68b4c47fb460b561b8ec802bc`. Exact file scope: `implementation_plan.md` first, `supabase/functions/create-organization/index.ts`, `scripts/tests/security/create-organization-retirement.ts`, foundation `release-plan.md`, `findings.md`, `verification-matrix.md`, `checkpoint.md`, and this log. The singleton source and serialized upload both passed byte verification. Source SHA-256 `9399323a815a1cfc9d8f1a7e7de41db727f88a8fa2c1069a6aa04de860e62b3e`.

Preflight retains status 200, body and CORS. All other handler methods return 410 before reading request input or constructing a privileged client. Deno native check/lint passed; 56 requests passed, including body-free HEAD over HTTP. The runtime audit saw only the loopback client and listener; independent DB observation across 17 relations matched exactly. A second Supabase Edge user-worker run passed seven method checks. Separate real disposable GoTrue/PostgREST/Postgres checks verified the invitation-only flow and genuine sessions. Two signup sessions and five active or changed-authority scenarios each received preflight 200 and operation 410, with identical before/after database fingerprints. Four frontend signup/lookup suites passed 61 tests; root TypeScript exited 0 and app TypeScript exited 2 with all 73 inherited diagnostics identical. The FND-01 reproduction kit verifies the original runner, sandbox fence, base/patch, Node, lockfile and three historical Git objects. Its focused replay passed 153 tests. FND-01c remains open.

Current live v78 and its false gateway JWT flag were verified through management reads. Seven daily windows showed one matching OPTIONS 200. All 15 active cron definitions and 964 public/private routine bodies had zero literal target mentions. Control Center uses OPTIONS as a reachability indicator. External/infrequent caller impact remains unresolved. Next action belongs to Chris and the provisioning owner; obtain an explicit usage decision and separate artifact-specific approval before any release. The tested deny-only bundle is the recovery artifact. Local DB bootstrap used disposable fixtures. Production migrations, deployments, settings, live function requests and real provider sends: zero. AgentFlow remains NOT READY; the feature freeze continues. [Release packet](docs/plans/foundation-stabilization/release-plan.md) · [Checkpoint](docs/plans/foundation-stabilization/checkpoint.md)

---

## December 6, 2026 UTC (December 5 Pacific) — Foundation FND-00/FND-01, local verification

Chris approved the bounded local program register, Vitest harness and historical fixture, and SEC-01 caller/containment review. Base main is `3a53e40bcee557063c2b822e61cd986404921855`. The feature freeze and Chris's release authority remain in force. [Checkpoint](docs/plans/foundation-stabilization/checkpoint.md)

Files changed: `implementation_plan.md` first, then the foundation `baseline.md`, `findings.md`, `verification-matrix.md` and `checkpoint.md`, `vitest.config.ts`, `src/test/setup.ts`, `src/lib/__tests__/recordingRetentionVoicemail.test.ts`, `src/lib/__tests__/fixtures/recording-retention-pre-voicemail.txt` and this work log. The eight affected suite files retain their assertions. Vitest supplies a synthetic service address/key and guards unexpected browser transport. The retention test checks exact fixture and source boundaries, each allowed insertion and all preserved bytes against pre-voicemail commit `1b93f89f990b1482d90bf935633594c2851b8da8`. Missing evidence fails the case. [Verification and digests](docs/plans/foundation-stabilization/verification-matrix.md)

Local verification used Node 22.16.0, npm 10.9.2 and the existing lockfile. The nine focused files passed 153 tests. All 73 previously uncollected cases executed. Both root typechecks and builds passed. Base and candidate app typecheck each exited 2 with byte-identical 73 diagnostics in 45 files. Whole-repo lint exited 1 on each with the same 10 errors and 147 warnings. The first full comparison exposed restricted subprocess pipes and three missing historical Git objects. After fetching the specific objects, a runner permitting local IPC and denying socket creation verified 49/49 affected candidate cases. Three failures in two UI files on the first baseline run passed on the targeted baseline repeat and remain a stability finding.

The final offline candidate suite exited 0 across 535 files, with 7,771 passed, zero failed files/assertions, 38 pending and zero reported unhandled errors. The pending names match all 38 from historical CI. The independent local review verified fixture provenance and browser transport boundaries. FND-00 plan and findings are captured in `55160ec4`; tested source files are captured in `1623004d`. All 58 built files matched the baseline bytes. F2, F4 and the security, recovery, CI and production gates remain open.

SEC-01's live v78 privileged write still needs containment. The Control Center has an OPTIONS reachability caller. The proposed single-file refusal would retain preflight and retire all other methods. External and scheduled caller ownership, native side-effect checks and release authorization remain open. Keep the failed Supabase main-branch record and unmatched Edge names open. Production code and lockfile are unchanged. Migrations, deployments, external communications and remote repository actions: none. Next proposed package is SEC-01 local implementation/native rehearsal after the caller decision and separately scoped approval. [Release packet](docs/plans/foundation-stabilization/findings.md#sec-01-containment-and-release-packet)

---

## December 5, 2026 — Approved integration of released automation work into main

Chris approved consolidating the already released work from PRs #552–#555 into `main` before Claude begins the expanded automation builder. The integration branch starts at release-record commit `ad3875fb7e925bf0864a58a503a04381cdfdaa8c`, which contains all 15 commits missing from `main d47ecc8e47b04ca1866b6110a27d143b9736f332`. This reconciliation adds no frontend, worker or SQL behavior. The final release-record commit differs from live source `6a6a4ea1ea4d494c646ab47462a5f60247013c8f` only in release documentation, zero-content migration/inverse renames, and matching isolated-runner paths.

Files touched for this integration: `implementation_plan.md`, this newest-first entry, and an exact `integration/released-automations-20261206` deployment exclusion in `vercel.json`. Existing application files, migration bytes, release evidence and earlier log entries remain intact. The integration PR targets main and retains the released commit ancestry; no direct push to main is part of the procedure.

Read-only preflight verified all ten workflows successful at the release-record head, no automatically triggered production deployment or migration GitHub workflow, all five recent SQL bodies matching the live migration ledger, 416 live migrations through `20261206033345`, and the recorded organization/resume worker bundles. The resume worker intentionally retains the approved unscoped runtime file documented in the release procedure; do not redeploy it from the raw repository as part of consolidation.

Deployment containment: Supabase Git integration's Deploy to production and Automatic branching are both OFF, verified in the dashboard. Both Vercel projects originally have Auto-assign Custom Production Domains ON. Temporarily disable that setting on both before merging, verify it, wait for all merge-created builds and checks to settle, then restore each original setting and confirm aliases. Preserve primary `dpl_FcHrhnPabhLCjmCevgSD5aLYuEi3` for www.fflagent.com, fflagent.com and agentflow-eta.vercel.app; preserve secondary `dpl_AZJBP5RyxqPhDo28ua7u4hLvP2JF` for agentflow-life-insure.vercel.app. This integration authorizes no Supabase mutation, Edge deployment, workflow edit, enrollment or send.

Verification and closeout: run the integration PR's full checks against main, including `npx tsc --noEmit` and the isolated automation rehearsal; require a clean source comparison against the released head except the three files above. Record the exact checks, merge SHA, unchanged live deployment aliases and post-merge backend snapshot in the integration PR. Builder, enrollment and delivery remain ON; recipient-local SMS hours remain 09:00–21:00 and email hours 09:00–20:00. Claude's next feature branch must start from the resulting main and refresh repo docs and live state. The larger builder implementation is a separate plan/approval step.

## December 5, 2026 — Released per-step SMS sending numbers to AgentFlow production

Chris approved commit `6a6a4ea1ea4d494c646ab47462a5f60247013c8f` on PR #555 after its final GitHub check. All ten workflows passed. The signed-in production NEW LEAD SMS workflow showed Automatic on its existing Initial Sms step, AI Local Presence and 22 enabled agency numbers. The workflow was active, and enrollment and delivery were on. Verification made zero live edits, enrollments or sends.

AGENTFLOW CRM installed the runtime as `20261206033243` and authoring as `20261206033345`. Both ledger entries match the approved SQL byte for byte. Between the two migrations, organization worker v5 and resume worker v50 were deployed and verified against all 24 files in each full bundle. The primary AgentFlow frontend deployment is `dpl_FcHrhnPabhLCjmCevgSD5aLYuEi3`. All 79 existing dispatch receipts, both workflows, four published versions and the existing agency release settings matched the pre-release snapshots. The hosted rehearsal passed 36 sender runs and 29 simulated provider handoffs, plus 31 campaign regression runs and 13 simulated handoffs. [Hosted verification](https://github.com/cgarness/agentflow-life-insure/actions/runs/47602248609/job/145932900492).

Reconciled the runtime and authoring forward/inverse filenames and runner paths to the live Supabase ledger. SQL contents, app code and worker source are identical to the released revision. The release record describes rollout, recovery and the two new advisor findings. The PR remains open for integration with its parent branches.

## December 5, 2026 — Resume verification of the workflow SMS From number

Recovered the unfinished changes for PR #555. The review candidate keeps the selected agency number visible while its options refresh and clears the previous agency’s options on a session change. The phone selector has a 44-pixel touch target. The keyboard rehearsal waits for the new editor layout after a resize and checks that closing the mobile sheet returns focus to the same step.

For agencies using off or shadow contact-number tracking, a current step can reuse the verified sender from an earlier Automatic or AI Local Presence text, including a version 3 workflow receipt. A specifically selected number still applies to one step. The candidate runtime migration, inverse and simulated-provider fixtures cover this behavior. The release procedure installs runtime support and both compatible workers before enabling new sender choices in authoring.

Verification includes 187 workflow UI tests, root TypeScript, the production build, the desktop and phone Chromium checks, and the embedded PostgreSQL runtime and authoring rehearsals. The [review PR](https://github.com/cgarness/agentflow-life-insure/pull/555) tracks the exact-head isolated PostgREST, worker, browser, receipt and rollback results. Production release and any real message remain separate owner decisions.

## December 5, 2026 — Workflow SMS From number · review branch

Added a From number selector to the SMS inspector and publication review. Newly inserted SMS steps start with AI Local Presence. Earlier workflow versions retain Automatic. Authors can select an eligible agency number for one step. The server resolves the published choice, binds the actual number to the dispatch, and rechecks its registration and recipient eligibility at handoff. Native and browser fixtures cover both agencies and simulate the provider.

Changed the workflow editor, number options API and hook, SMS block definition and worker, dispatch, two forward migrations and inverses, focused tests and isolated rehearsal, release notes, implementation plan and branch preview exclusion. Local checks passed for TypeScript, the Vite build, 183 workflow UI cases and 89 focused Deno cases. No production migration, publication or send is part of the review. See the release plan for worker compatibility and guarded recovery.

## December 5, 2026 — Released agency acknowledgement for standard workflow SMS

Released the backend at `fa728750` from PR #554. The migration is recorded as `20261206004950`. Verified organization worker v4, resume worker v49 and historical executor v54. Chris approved switching his registered campaign to agency acknowledgement for all 22 selected senders, and retaining the Test contact’s marketing opt-out while preserving its informational restoration. AgentFlow now holds that refusal locally. Enrollment and delivery are on, with Test set to once per contact. No Twilio or frontend configuration changed.

A pending confirmation expired before the first activation request committed. Delivery was restored, the live state was checked and a single guarded transaction applied the changes. The activation preserved all 78 prior receipts. The next test passed campaign authorization, then reached a pre-existing sticky sender-history review. Under separate owner approval, the signed-in owner assigned the agency sender ending in 6473 to the Test contact ending in 9414 for SMS only. The recorded assignment reconciled the history and left voice unassigned. The same held run completed without re-enrollment. At 5:34 p.m. Pacific the verified provider callback recorded delivery to 9414, with one dispatch from 6473 using agency-held permission and zero website grant references. No text went to 6963. The 78 earlier receipts still matched their original fingerprint. The release plan records verification and recovery. Renamed the forward and inverse migration to the live version, updated the native rehearsal filenames, the agency messaging rules, implementation plan and release notes.

## December 5, 2026 — Decouple the default workflow SMS permission source from UV · review

Chris requested that an agency's lead website have no bearing on standard AgentFlow workflow SMS. Current builder steps use the publisher's communications acknowledgement and the agency's registered sender by default. Campaign-specific restrictions and current recipient refusals still apply. The review migration preserves existing registered campaign settings. Supabase preflight found one enrolled agency with one website-linked registration, 22 selected and registered numbers, one active version-3 text step and no active legacy SMS workflow.

**Scope.** The forward migration and inverse, shared SMS dispatcher, worker unit and native database tests, isolated rehearsal, implementation plan, release notes, project rules and Vercel review-branch exclusion. No Twilio registration change, production release, lead enrollment or live message is included.

**Verification.** Root TypeScript, the production build, all 173 builder UI tests and 70 focused Deno tests passed locally. The review branch's backend tests exercise default agency sending, existing campaign restrictions, local opt-outs, receipt replay and recovery. Production release requires Chris's separate approval of the exact release. [Release and rollback](docs/plans/automations-v2/release-plan.md).

## December 5, 2026 — Released agency-held SMS permission to AgentFlow production

Chris approved the migration and two automation workers at `8ba31cc27b3a05faa79a5266c14f4e9f3fd6c91f` in PR #553. All seven GitHub workflows passed at that commit, including 26 isolated runs across two agencies and 11 simulated provider handoffs. Production recorded the approved forward SQL under version `20261205230541` with SHA-256 `457d36cee9402e415519a8b1f480d3890a14b6fe01a7b491708d01af1f26aa22`. Renamed the forward and rollback files to the actual version and updated the native rehearsal, implementation plan and release instructions. The inverse SHA-256 remains `02491eb8dc99cc720865620d6f41ab19a9a4018899d20c4d0b5d8bc510aa98a4`.

Deployed `automation-organization-worker` v3 and `workflow-resume-paused` v48. Read back all 24 files per worker, the entry points, import maps and JWT settings. Both live routes returned their expected 405 on a read-only GET, and a scheduled organization sweep returned 200. The release changed only the two worker versions. Security and performance advisors added no findings and the health advisor was clear.

At 3:06 p.m. Pacific the agency's enrollment and delivery controls were back on. No Test campaign leads joined during the pause. All 78 existing SMS receipts, published workflows, provider configuration and stored permission decisions matched pre-release fingerprints. The 22 registered senders continue using their approved website campaign. No new agency-held routes were activated. The Test workflow is once per contact. The website-permission hold and existing SMS opt-out remain effective and neither test run handed a text to the provider. Enabling off-website sending for this agency requires approval of a campaign covering those methods. [Release and recovery](docs/plans/automations-v2/release-plan.md).

## December 5, 2026 — Agency-held marketing SMS permission · review

Chris approved using the existing pre-access communications agreement for eligible agency-managed SMS campaigns. Added a tenant-, sender- and campaign-scoped marketing option that accepts proof retained by the agency. The worker records the actual marketing purpose, publisher and agreement version. A revoked marketing permission blocks handoff until a newer valid grant in the same scope. The migration creates zero policies, and existing website and per-number routes keep their requirements.

Changed the SMS dispatch worker, its Deno tests, the two-agency native worker fixture and rehearsal, the release procedure, implementation plan, AGENT_RULES and the Vercel review-branch exclusion. Added the forward and guarded inverse under `supabase/migrations/` and `supabase/migrations/rollback/` as `20261205230541_agency_attested_automation_sms_eligibility`. The previously released migration is unchanged.

Local verification passed TypeScript, the production build, 173 workflow UI tests, 66 backend tests and the native test's type check. The review PR records the disposable database, browser, provider and rollback rehearsal. No production migration, configuration change, deployment or real text was executed. Verify an approved campaign's opt-in flow before proposing exact sender activation. [Release and rollback procedure](docs/plans/automations-v2/release-plan.md).

## December 5, 2026 — Agency texting settings released to AgentFlow production

Chris approved release of `0c16e012642088e1c30fa78921bd5ff26e6e977c` from PR #552. All nine GitHub workflows passed on that revision. Primary Vercel deployment `dpl_Fq8gAqiaYrFwcgZmsxhb8ksfjMKx` serves www.fflagent.com, fflagent.com and agentflow-eta.vercel.app. The recovery deployment is `dpl_AqcBKNMeNR4zFtVJnQfuCZvQkepu`. The secondary Vercel project remained at its prior deployment. The primary was released by exact Git commit. Merging the review branch into main would also trigger the secondary project and is still pending.

Supabase production applied `20261205120000_automation_sms_eligibility.sql` with SHA-256 `959d0854b37fd3900467228c36fcf8cf4e3fbaa12d0fdb763a90059a35593723`. The ledger contains the exact source under its repository version. Deployed and checked automation-organization-worker v2, workflow-resume-paused v47, sms-consent-status v27 and sms-consent-worker v30. Every served file, entry point, import map and JWT flag was verified. The new private tables enforce RLS and the new runtime RPCs are service-only. Advisors added five informational findings and no warnings or health issues.

Live verification opened the existing NEW LEAD SMS workflow while signed in, confirmed its wording and editing controls, and confirmed the old marketing notice and purpose dropdown were absent. Agency enrollment and delivery were restored at 11:31 a.m. Pacific and both showed On in the live builder. A first migration request ended before reaching the database. Controls were restored and verified before the successful retry. No campaign assignments were missed in either maintenance interval. All 78 existing SMS dispatch receipts, the published graph, and the agency sender policy matched their pre-release fingerprints. No new route, customer enrollment, real test message or workflow publication was part of this release. Owners can use Save & review and Publish version to apply the new rules to future enrollments.

The only follow-up file changed for this receipt is WORK_LOG.md. [Release and rollback procedure](docs/plans/automations-v2/release-plan.md).

## December 5, 2026 — Agency-owned SMS and email in Automations · review branch

Chris approved a two-agency implementation on PR #552. New and edited text can be reviewed and published without a purpose dropdown. The server pins the agency campaign rule, resolves the selected sender at delivery and rechecks current restrictions. An independent agency can use verified agency-held permission with no website profile or request. A website-connected campaign retains its evidence and confirmation checks. Explicit refusals survive imports and can be superseded by later verified recipient permission for the same scope. The existing agreement and connected email authorizations remain in effect.

Changed the editor, review, versioned SMS definition, worker, SMS dispatcher, website status and suppression relay, the unreleased migration and inverse, tests, release plan and project guidance. Root TypeScript, the Vite production build, 173 workflow UI cases and 66 focused Deno tests including Gmail passed locally. The explicit application typecheck matched the prior 73 diagnostics. The two-agency database, browser and rollback rehearsal runs on each relevant PR change. No production migration, deployment or delivery was authorized.

## December 5, 2026 — Custom SMS eligibility in Automations · review candidate

The text step now asks for its purpose. The editor preserves that choice when wording changes or a saved message is copied. Review verifies the server's purpose for the saved revision and publication pins it to the version and step. Older drafts can be reopened and completed. Existing runs continue with their published text and purpose, while current delivery restrictions still apply.

Automated SMS uses the accountable publisher's agreement for inquiry follow-up only on a sender and campaign verified to accept agency-held permission. An external marketing route additionally needs current written-permission evidence for this organization, destination, purpose and campaign. CG Financial's website route continues to require website proof and confirmed enrollment. No agreement acceptance or dispatch creates a recipient opt-in. Specific hold and skip reasons reach Activity, including skipped texts before a later completed task.

**Database and recovery.** Migration `20261205120000_automation_sms_eligibility.sql` adds private RLS-protected route and recipient evidence inputs, records each new dispatch's authorization basis, and updates review, reservation and final handoff. It configures zero external routes. The inverse disables the new contract while retaining dispatch receipts, consent references, refusals and version pins. The owner update and rollback procedures are in [the Automations release plan](docs/plans/automations-v2/release-plan.md).

**Verification.** The signed-in Chromium builder published typed, edited, personal-saved and agency-saved versions of the same inquiry with identical purposes and no extra consent prompt. The isolated PostgreSQL 17/PostgREST worker processed 19 synthetic runs using a simulated provider. Missing website evidence or enrollment confirmation, missing marketing proof, STOP, agency DNC, explicit refusal, stale refusal coverage, an ineligible sender and quiet hours all prevented handoff. A second agency's proof could not authorize a text. STOP and DNC committed between reservation and final handoff each produced zero provider calls. A concurrent retry produced one handoff and one receipt. Re-publication kept the original queued wording and purpose. The rollback and reinstall retained the dispatch receipts.

**Review PR.** [PR #552](https://github.com/cgarness/agentflow-life-insure/pull/552) contains the owner update procedure, test results and rollback instructions. The full fresh-fixture rehearsal passed against forward migration SHA-256 `717499f3c95c76d2cb8f227b6fe34a9b5a5bc11a0b0e4b9b193926a865b4f6de`. The mobile overflow assertion waits for the inspector sheet to finish opening before checking its width.

**Checks and scope.** All 172 workflow UI tests and 62 focused Deno tests passed. Root TypeScript and the Vite build passed. The explicit application typecheck has the same 73 diagnostics as the base. The browser covered 375 px and 1440 px in light and dark themes. Local tests used synthetic credentials. No production migration, configuration change, provider delivery or release occurred. Chris's approval of the exact release is pending.

## December 3, 2026 — Align the Power Dialer From number with Full Contact View

**Review candidate.** The conversation header now uses the shared From selector with the agency's saved city/number labels. The lead details show the permanent Assigned Number, including separate Calls and Texts when needed. The SMS composer uses the same visit's sender intent. An unassigned lead starts on AI Local Presence when the verified campaign enables it or Campaign rotation when disabled. An explicit choice on an unassigned lead takes one visit with no confirmation. The next membership starts fresh. Existing assignments, one-time actions, personal-number permissions, SMS readiness, queue locks and campaign group limits remain enforced. The dialer waits for the current operator's campaign list to verify before acting on settings shown from cache.

**Files.** Updated the Power Dialer page, LeadCard, ConversationHistory, DialerSmsComposer, shared contact controls and change dialog, From/affinity/session hooks, the narrow provider routing interface and campaign pool resolver. Updated the matching Reports V2 provider digest, mounted dialer, hook, provider and timeout regressions, native sticky-number browser fixtures, this plan, AGENT_RULES and the exact Vercel review-branch exclusion.

**Verification.** Integrated onto main 8309f67b after the ring-timeout merge. All 716 focused tests across 53 suites passed, including 45 mounted dialer cases and 22 timeout/redial cases. Chromium passed 12 scenarios at 390, 820 and 1440 px on the mounted dialer. Eight more browser checks exercised Dialer, Conversations and Full Contact View with the current SMS Edge handler and a disposable PostgreSQL/PostgREST instance. Three simulated provider acceptances produced the expected database receipts. Root TypeScript and the Vite production build passed. Changed-file lint reported zero errors. The explicit application TypeScript comparison matched all 73 diagnostics on the PR base with zero additions or removals.

**Release.** Frontend only. No migration or Edge deployment. No production data or real communications used during verification. Draft PR #551 is available for review. Merge and production deployment remain pending.

## December 3, 2026 — Repair redial after a dialer ring timeout

Chris reported that Auto Dial was off, the same lead remained visible after timeout, and Call was disabled. A mounted reproduction showed that a deferred No Answer callback could run after Save Only had already committed a different outcome. The server correctly refused the overwrite, but the browser selected the failed automatic outcome and blocked redial. Both empty-note and saved-note cases failed before the completed-receipt guard. The reported production browser session was not captured; recent read-only logs are consistent with that sequence but do not identify the exact failed call.

The timeout now belongs to its original call and visit and yields to a completed receipt or a new call preflight. With Auto Dial off or paused, a confirmed No Answer save keeps the same lead and its shared-campaign lock/heartbeat. Active Auto Dial and an explicit No Answer selection still advance. Closed scheduler fields do not count as a current unsaved draft. The outcome editor is disabled while saving, and genuine pending/unconfirmed saves, drafts, terminal memberships and DNC remain protected.

**Verification.** All 21 new mounted cases passed; the focused selection passed 77 tests and the broader dialer/provider/queue/disposition/Quick Call selection passed 660 tests across 50 files. Root TypeScript and production build passed. Application TypeScript matched all 73 baseline diagnostics with no new errors. Changed-file lint has zero errors and six existing unused-disable warnings. Independent review found no remaining blocker. See [verification](docs/plans/2026-12-03-dialer-ring-timeout/verification.md) for fail-first evidence, exact commands and limits.

**Release state.** Frontend candidate on `fix/dialer-ring-timeout-redial`, based on current production/main `ecfca49f153db7a47b848a33f804145da44bc09c`. The branch is excluded from automatic Vercel deployment. No backend change, live call, production mutation or deployment occurred. Production release remains pending approval.

## December 2, 2026 — Redesign the Phone System settings workspace

**Review candidate.** Phone System opens to a searchable Numbers directory. The desktop navigation has four destinations and a Number tools menu. The mobile selector and each tool use bookmarkable section URLs. Numbers show their saved label, owner, voice and texting evidence. The expandable details retain purchase, assignment, direct line, Inbounds room, number groups, reputation and management actions in their existing authority scopes. For older eligible agency lines, a current matching carrier-registration record may establish “SMS registered”. Only the existing purchase setup contract establishes “SMS ready”.

Call routing leads with the active path. Group and ring-time, call-handling and business-hours saves operate independently, preserve neighboring drafts on success or failure, and verify the current mode for per-number overrides. A blank greeting on an older configuration can still use the agency default without affecting an unrelated save. Per-number saves confirm the returned line ID and retain the draft when the result is unconfirmed. Trust Hub displays checking, unavailable and verified results separately. Business profile approval no longer implies individual network programs are active. Completed texting application material collapses. Live calls offers current monitoring actions, and recording policy exposes recording and retention.

**Files.** Updated the Settings shell, navigation config and Phone System entry, number inventory/setup/room, per-number routing, agency routing/group forms, Trust Hub, A2P presentation, Number Reputation, Live calls and recording settings. Added directory, routing and registration components and scoped regression tests. Updated the existing phone-purchase browser fixtures, Settings headings/legacy bookmarks, Settings layout reference, implementation plan and exact Vercel review-branch exclusion.

**Verification.** 400 tests passed across 43 settings, caller-ID, Inbounds and supporting suites. Isolated Chromium covered purchasing, mobile and desktop search, filters, keyboard, permission changes and independent SMS states. The check exercised 375 and 390 px mobile layouts and 1440 px desktop in light and dark scenarios. Scope-specific tests cover conditional legacy registration, delayed actor/agency changes, unsaved routing edits and failed status reads. Fixtures made zero external requests. Root TypeScript and Vite production build passed. Application TypeScript improved from 77 to 73 baseline diagnostics with zero new errors. Changed-file lint reported zero errors.

**CI dependency.** Two Google Sheets verification jobs stopped before their remaining assertions because esm.sh served its previously documented alternate build of tslib 2.8.1. The repeat Edge job failed on the same hash mismatch. `.github/workflows/google-sheets.yml` now uses the existing CI import map and npm package verification for both the Deno suite and the SQL end-to-end harness. The provider imports and lockfiles retain their existing contents. The package guard, workflow parsing and whitespace checks passed locally. The Sheets commands retain their original lockfile behavior. An additional freeze trial found four pre-existing test-only Deno standard-library imports absent from the main lockfile.

**Release and follow-up.** No migrations, Edge Function deployments or live setting changes. Branch `feat/phone-system-directory` targets `main`; primary frontend promotion remains a separate release. Read-only inspection found the hosted `get-active-calls` returns an older, broader response than the repository’s scoped array. Live calls shows the unavailable state on that response. Restoring live monitoring needs separate approval for the scoped backend correction.

## December 2, 2026 — Keep the workspace loader visible across overlapping login checks

Chris reported the agency-profile recovery screen still appeared just before “Preparing your workspace…” on iPhone. Mobile WebKit on the published PR #547 bundle reproduced that exact order with a simulated transient profile failure and a session recheck. A separate overlap between a session refresh and a newer agreement read displayed a similar agency-verification error even when all reads succeeded. Production logs showed successful reads during the inspected period. They do not establish which sequence occurred on the reported device.

The agreement and session checks now use the shared workspace loader. A superseded refresh cannot display recovery while the current check is pending. An initial CRM profile read retries once after 250 ms for a transport failure, timeout or server error. The current session, agent and agency must still verify before CRM content mounts. A confirmed denial or missing profile offers recovery immediately. An already-verified workspace stays mounted during a temporary background failure.

**Files.** Updated `src/components/auth/CommunicationsAgreementGate.tsx`, `src/components/onboarding/OnboardingLoadingState.tsx`, `src/contexts/AuthContext.tsx`, their agreement and identity regression tests, the root implementation plan and the review branch exclusion in `vercel.json`.

**Verification and release.** All 337 focused tests passed. On a local production build with synthetic responses, mobile WebKit exercised fresh and restored sessions, overlapping checks, temporary and sustained failures, and manual recovery. Desktop Chromium exercised password sign-in. The browser recorded zero premature protected contact or dashboard reads. The production build and root TypeScript passed. Application TypeScript reported the same 77 diagnostics as PR #547, and changed-file lint reported three existing warnings. Prepared for review on `fix/login-workspace-transition`. Release to the primary frontend is pending. This change requires no backend action.

## December 2, 2026 — Keep the workspace loader visible while verifying an agency profile

The CRM waits for the current real-profile lookup after sign-in. A successful match opens the workspace. A finished lookup with a missing or conflicting profile offers retry and sign-out. An older session snapshot or superseded profile request cannot complete the current check. A routine token refresh keeps an already-verified workspace mounted. The accepted actor and agency are checked before a profile can start another claims refresh.

**Files.** Updated `src/contexts/AuthContext.tsx`, `src/App.tsx` and `src/contexts/__tests__/sessionIdentityAuthority.test.tsx`. Moved the existing loading and recovery UI into `src/components/auth/CrmProfileGate.tsx`. The root implementation plan records the scope, and `AGENT_RULES.md` describes the updated auth listener and profile check. The branch has its own automatic-deployment exclusion in `vercel.json`.

**Verification and release.** Two delayed-login tests reproduced the original flash. The 264 focused tests and 65 additional login, redirect and protected-route tests passed. A local Vite production build with synthetic responses passed iPhone-sized WebKit checks for password login, restored Contacts, recovery by retry and recovery by sign-out. Desktop Chromium also passed password sign-in. The successful paths showed zero verification errors. The browser recorded zero early protected contact or dashboard reads. Root TypeScript passed. Application TypeScript had 77 existing diagnostics compared with 78 on main, and changed-file lint had three existing warnings. Prepared on `fix/login-agency-profile` for review. Production promotion is a separate decision. The patch requires no migration or Edge deployment.

## December 2, 2026 — Reconcile the production Quick Call migration for frontend release

AGENTFLOW CRM recorded `quick_call_visible_phone_matches` as version `20261202044344`. Its ledger contains one 4,327-byte statement with SHA-256 `5a31f30432339247d7dfd0eb1d388b2df019258b306697ffd121c626d92e8c31`. Production readback confirmed the security-invoker function, authenticated execute grant and zero new advisor findings. The forward file is now `supabase/migrations/20261202044344_quick_call_visible_phone_matches.sql`, and the isolated PostgREST fixture includes that version. The reviewed inverse is `supabase/migrations/rollback/20261202000000_quick_call_visible_phone_matches.rollback.sql`.

This reconciliation preserves the frontend and build configuration from `391933613fdb095d136f13fa522d93418f8d6b87`. The feature branch is approved for a staged production build on the primary Vercel project, `agentflow`, and promotion of that build after simulated paste and keypad verification. PR #546 remains open for separate merge approval.

## December 2, 2026 — Show the agency Do Not Call reason when Quick Call authorization blocks dialing

When `authorize_contact_call` returns `affinity_dnc`, the agent sees “This number is on your agency’s Do Not Call list. The call was blocked.” The new regression reproduced the generic refresh message before the correction. It now verifies the exact toast, zero calls to the later DNC check, zero call rows and zero Voice.js `Device.connect` calls. The separate regression for a block at the later DNC check also passed.

All 18 manual Quick Call tests, root TypeScript, changed-file ESLint and the whitespace check passed locally. The migration proposed in PR #546 is still `20261202000000_quick_call_visible_phone_matches.sql`. This follow-up changes the error mapping and its test.

## December 2, 2026 — Resolve manual Quick Call before choosing a caller ID

Quick Call now resolves typed, pasted and keypad numbers against visible leads, clients and recruits before caller-ID selection. A single match continues on the original click, a shared number opens a contact picker, and a verified empty result proceeds to ordinary authorization. Failed reads offer Retry. Changing the destination or actor scope cancels the old attempt. The resolved identity follows the call through wrap-up. The server’s saved-contact refusal now gives the agent an action they can take.

**Local verification.** The 673 dialer-related tests passed, including 17 permanent manual Quick Call cases. Pasting a client-only number in a different format and immediately pressing Call, and repeating with the keypad, each produced one fake Voice.js connection with the expected sticky caller ID. Provider status events completed the same client-linked call row used for disposition. Stale lookups, DNC and refused calls made zero connections. The existing sticky manual suite passed all 38 checks, and the campaign Chromium check passed.

**Database and release scope.** The proposed security-invoker RPC uses the existing normalized-phone indexes and grants. PostgreSQL 17 and PostgREST 13 accepted an authenticated agent JWT and returned only permitted identities for all three contact types. A real local authorization, call insert and disposition retained the synthetic client and caller ID. Private schema access stayed disabled. The new PR checks exercise this RPC and the browser-provider regression. Root TypeScript passed and app TypeScript matched the base’s 78 diagnostics. Changed-file lint and whitespace checks passed. The branch is excluded from automatic Vercel deployment. The migration and rollback are prepared for review. Production application, deployment and merge require separate approvals.

## December 1, 2026 — Sheets and CSV field mapping prepared for draft review

Draft PR #545's first repository-wide frontend comparison identified a missing expected entry in the strict custom-field message test. Added the unavailable-name guidance to the expected catalog. All 86 tests across the message, Sheets creation and CSV creation suites passed, as did root TypeScript, changed-test ESLint and the whitespace check. The CSV suite emitted React `act` warnings. Application code and the underlying field data were unchanged by this follow-up.

Sheets displays authorized saved field UUIDs after the logical representative changes. Refresh, preview, and unrelated saves retain the selected target and ignored columns. The CSV and Sheets forms explain ownership, reuse, name conflicts, and authorized sharing. New mappings distinguish a beneficiary name from the contact’s Full Name. Contact Details retains its exact-key projection.

The local receipt covers 344 focused Vitest cases, 122 desktop/mobile browser assertions, 16 Deno mapping tests, and the isolated SQL/RLS, PostgREST, review/sync, and push suites. Root TypeScript and whitespace checks passed. The explicit app-project typecheck matched all 78 base diagnostics. Changed-file ESLint reported zero errors and one inherited warning. Production details and recovery evidence are held privately. No frontend merge or release.

The nine authorized conversions were still pending home-agency Super Admin sign-in at draft publication. Preflight matched the approved nine rows and scope snapshots, and the private recovery preimage passed full-row comparison. Zero conversions were applied. The draft branch is excluded from automatic Vercel deployment.

## November 28, 2026 — Released the communications agreement and pilot Automations worker

**Production.** AgentFlow serves `cd02cefdf3c781487a6ef069bb282bd6713ecc50` on the three production domains. All six migrations matched their Git bytes in the production ledger. All 44 deployed Edge packages and six retained packages were independently verified. The public terms rendered and signed-out Automations visits reached sign-in. All 15 existing DNC destinations blocked calls and texts.

**Pilot.** The new worker passed its signed empty check. The once-per-minute job then produced two independently confirmed HTTP 200 responses for Family First Life - Chris Garness. The 9:32 p.m. Pacific readback showed one draft, zero published versions, runs or automated messages, and delivery off for all agencies. A signed-in user can review and accept the agreement on next access. No real user acceptance or real-recipient delivery was performed during release verification.

**Files and verification.** Reconciled six forward migration filenames to the production ledger without changing their SQL, preserved all five rollback files, and updated the communications fixture README, implementation plan, and [release receipt](docs/plans/2026-11-28-communications-agreement/release.md). The receipt lists the deployments, function bundle hashes, migration timestamps, advisor differences, and hosted scheduler checks. Production and rollback deployment IDs are retained there. Ship future migration changes from a lineage that contains these filename reconciliations.

## November 28, 2026 — Resumed the Automations build and repaired PR #543 verification

Four checks failed on `a420059`. The Dashboard and Sheets browser fixtures now return the communications agreement for their signed-in synthetic user and agency. The SMS responsiveness fixture returns the scoped contact's channel decision. The Gmail mailbox pattern uses the existing printable-ASCII guard and retains the same separator rules. Changed-file ESLint and root TypeScript passed. Old and new validators agreed on 262,154 inputs.

Chromium passed 80 Dashboard assertions and four KPI comparisons to the PR base, 114 Sheets assertions in the two mapping flows, and all six SMS number-preview controls. A signed-in Chromium test on real local PostgREST and PostgreSQL passed twice on fresh databases. Contacts and Automations blocked protected reads before acceptance. After one acceptance the agent created a draft, added a new-lead trigger, saved it, and reopened it. The database recorded one acceptance and zero published versions, runs, task receipts or messages. The three communications SQL suites, seven HTTP integration groups, and 31 worker and receipt tests passed on the local fixture or with simulated providers as applicable.

**Files and release scope.** See the newest entry in `implementation_plan.md` for the files and [the release packet](docs/plans/2026-11-28-communications-agreement/release.md) for hosted prerequisites. Production readback showed one pilot draft, zero published versions or runs, and delivery disabled in every agency. The pilot minute job and its scoped worker still require installation. This draft correction made no production changes.

## November 28, 2026 — One communications agreement per user and agency

**Status.** Built on the Automations branch at `d7e4944` for review. This work used disposable PostgreSQL, PostgREST, Chromium and simulated email/SMS providers. Production inspection was read-only.

**Product and files.** The account gate, public terms, AuthContext, CRM provider mounting and Supabase RPCs enforce acceptance by the real account before CRM access. Contact views, Conversations, the dialer, manual email/SMS, voice admission, the legacy and V2 workflow senders, Gmail sync, verified provider callbacks and authenticated Edge handlers now use the applicable agreement or contact restrictions. The dialer email composer uses the connected Google inbox. Lead intake is unchanged across manual entry, referrals, CSV and Sheets. The [release packet](docs/plans/2026-11-28-communications-agreement/release.md) lists the five migrations, Edge packages and rollback requirements. The [integration fixture](scripts/tests/communications-agreement/README.md) documents the runnable tests.

**Verification.** A browser reached Contacts only after acceptance, persisted one receipt across reload and performed zero protected reads while the agreement was pending. Mobile keyboard flows passed in both themes. SQL and PostgREST covered account and agency changes, stale tokens, separate channel opt-outs, manual/CSV/Sheets intake, and duplicate destinations. The real worker skipped a queued opt-out and carried out its following task. Three isolated worker ticks produced one Gmail send without a lead opt-in, one authorized Resend send and zero duplicates. A signed Twilio STOP persisted without a user session. Tested five rollback/reinstall scripts, including preservation of old unsubscribe links. Three native SQL suites, seven integration groups and 68 Deno checks passed. Root TypeScript and the production build passed. The stricter app-project compiler showed the same 78 diagnostics as the base.

**Release state and next step.** Review the draft change and confirm the exact coordinated release before activating it for existing accounts. Preserve signed inbound handling and accumulated opt-outs during any rollback. The provider integrations were exercised locally. Actual delivery and the hosted access gate are production release checks.

## November 28, 2026 — Connected email sender labels and signed workflow receipts

Prepared clearer workflow email selection using the agent's connected inbox. The message step and review show one address when From and Reply-To match. The empty picker links to email settings. The four frontend files are `SenderField.tsx`, `ReviewSteps.tsx`, the shared `emailSenderLabel.ts` formatter and `connectedEmailAuthoring.test.tsx`. The remaining production frontend files match the released `f06686f` tree. The backend sender option and actual email transport must be in place before frontend promotion.

Production now has `automation-provider-receipt` v1, function ID `6f267282-f206-4b88-b293-6a489c977d28`. Its 13 deployed source files matched the reviewed package. An unsupported GET returned 405 and an unsigned Resend callback with signing unconfigured returned 503. Neither request sent a message. The handler verifies Twilio signatures for SMS status updates. The callback deployment and the UI candidate did not activate a workflow.

A separate local integration test used the actual Deno worker and HTTP calls through PostgREST 13.0.4 to PostgreSQL 17.6. One eligible lead generated one task in the intended agency. A second agency's matching event stayed pending. Replaying the request created zero new tasks. The test used only synthetic leads and credentials. Related release details are in the [runtime release plan](docs/plans/automations-v2/release-plan.md).

## November 28, 2026 — Prepare the agency-scoped Automations schedule

The new worker accepts a time-limited signed request for Family First Life - Chris Garness. Its event admission, claims and repair calls operate on that agency. Legacy paused executions continue to use the existing worker. The operator SQL creates a single once-per-minute job that checks enrollment and outstanding requests before enqueueing a tick.

**Files.** The organization worker directory, shared runtime and runtime tests, Supabase function configuration, `20261129000100_automation_organization_sweep.sql`, its two-agency SQL test, the scheduler operation and the current implementation plan.

**Verification.** The two-agency regression passed on native PostgreSQL 17.6 with the 117 application migrations in the release fixture. The fixture used offline substitutes for platform services. All 15 worker checks passed. An actual PostgreSQL-generated signature was accepted by the Deno handler. The scheduler fixture suppressed duplicate requests and stopped issuing them when enrollment was off. The root TypeScript command passed. This entry records the candidate. Production deployment and subsequent messaging work are recorded separately.

## November 28, 2026 — Verified the Automations V2 worker and enabled pilot enrollment

Production `workflow-resume-paused` advanced from v44 to v45 on the reviewed `f06686f3` source. All 22 files returned by Supabase matched the release bytes and the existing authentication settings were preserved. Before enrollment was enabled, authenticated request `188475` returned HTTP 200 with `success: true`, zero resumed, enrolled, claimed, repaired or failed claims, and no failed stages.

**Family First Life - Chris Garness** is the only agency with enrollment enabled. Delivery remains off for every agency. The pilot has one draft and zero published versions, active workflows, activation intervals, automation events, runs, tasks, callbacks or messages. An isolated V2 worker is required before recurring pilot execution. This step made no database schema or Vercel changes. [Runtime receipt](docs/plans/automations-v2/release-plan.md#production-runtime-receipt--november-28-2026)

## November 28, 2026 — Released Automations V2 for Family First Life - Chris Garness

Production now serves the refreshed builder at [Automations](https://www.fflagent.com/automations) from commit `f06686f353391d24ec0312660c2b1b7fc2882bc3`, which passed all 35 GitHub Actions jobs. The primary Vercel deployment is `dpl_6ubJbwNpws9wABrGp4VzMzuvYuXL`. The previous production deployment is `dpl_AZc2iNcS9XTY2nZ6p8hpqs3MeZ5Z`. The project’s automatic domain assignment was restored to On after the three production aliases were verified.

Chris confirmed nobody was dialing. The live database recorded zero calls that day, no recent active dialer sessions and no conflicting locks. The pilot builder was temporarily hidden. All seven forward migration files matched their production ledger entries byte for byte. After the exact staged build was promoted, the builder was shown for the pilot organization alone. At 22:31 UTC enrollment and delivery were off everywhere, with one existing draft and zero published versions, events, runs, automated messages, automated task receipts or callbacks. The separate evening release task was disabled, and no execution service was enabled.

**Release records and verification.** Reconciled seven forward filenames to their assigned ledger versions, updated the install-state probe and its test/harness paths, and added the deployment and database receipts to the [release plan](docs/plans/automations-v2/release-plan.md) and [context snapshot](docs/plans/automations-v2/context-snapshot.md). The renamed files passed isolated PostgreSQL verification of all eight install prefixes, and both rollback files retained their original bytes. The public Automations route and its new JavaScript and CSS served correctly. The available AgentFlow browser session was signed out, so the signed-in pilot canvas still needs a visual check.

## November 28, 2026 — Clear the integrated builder's documentation whitespace checks

The Onboarding emails and Twilio account balance jobs on PR #534 reported the same 82 whitespace warnings. 75 came from the design PDF's internal format. The other seven were single-space context lines in three saved unified diffs. Updated `.gitattributes` to mark the PDF as binary and allow those context lines in the three patch files. All four file contents are unchanged. The exact PR-base `git diff --check` and TypeScript passed. The related release scope is recorded in `implementation_plan.md`. Production release and readback are tracked separately.

## November 28, 2026 — Fix two appointment reminder stop rules on draft PR #536

A qualifying reply can reach AgentFlow before an appointment moves and be verified afterward. The reply handler now records that stop against the booking run that covered the original receive time. A later reply can advance the contact's reply history without erasing the earlier decision.

When an appointment returns to a previous time, the final SMS or email authorization checks the earlier run's stop and the move's processing status together. While the move is pending, the reminder waits. Once it is processed, a qualifying stop suppresses the reminder and an eligible reminder can still go out. This requires no new builder setting.

**Files.** Unreleased V2 events and runtime migrations (2 and 7), both guarded rollbacks, the dependency check, the three appointment stop regression fixtures/scripts, the local harness and its install-stop verification, and the plan, rules, release packet and context snapshot. Both rollbacks now cover 26 functions and restore all 18 first-release bodies. The dependency query now includes the version-one reply handler as its 42nd function. The earlier production reading covered 41.

**Verification.** Against the previous PR head `7da848d`, the real worker sent one unwanted hour-before text in each of four cases. On the candidate, the real worker and an independent database check agreed on all eight cases:

| Hour-before reminder at the original time | Before | After |
| --- | --- | --- |
| Qualifying reply during the original time, verified after the move and followed by a newer reply (1c) | 1 | 0 |
| A qualifying stop discovered on move back, with the move pending (2a), the final authorization blocked on its transaction (2b), or the send check finishing before its commit (2c) | 1 in each case | 0 in each case |
| The reply was already recorded (1a, 1b), or the stop committed before the send check (2d) | 0 in each case | 0 in each case |
| Same move with no qualifying stop, including an extra worker pass | New control | 1, first attempt |

The real-worker tests used local Supabase Postgres 17.6.1.085, GoTrue, PostgREST and Deno with a simulated provider. PostgreSQL confirmed the final handoff was waiting on the open event transaction in 2b. The tests also counted the reminder records after commit. The 55 worker unit tests, both concurrency scripts, the populated legacy-upgrade check, the populated full rollback and all seven interrupted-install positions passed. The rollback restored the original behavior in all six first-release SQL suites. The 35 interrupted-install targets matched across all 35 schema fingerprint families. TypeScript, the Deno check for the native regression, release-plan checksums and `git diff --check` passed.

**Release status.** Draft-branch fix only. This work used isolated synthetic databases and simulated deliveries. No production system was accessed or changed. The complete production-schema rehearsal was waived by Chris and was not run. The pilot remains Family First Life - Chris Garness. Merge, production migrations, deployment and live activation still require separate approval.

## November 28, 2026 — Automations V2: reminders remembered across runs for the same appointment time · draft, nothing released

Chris approved this change on November 28 for [draft pull request 536](https://github.com/cgarness/agentflow-life-insure/pull/536). A merge, deployment, production migration, enrollment, schedule, live workflow or message each still needs its own approval. Production was only read.

**Commit.** The code is in `efb732d` ("Automations V2: remember the reminders given for an appointment time across runs"). Everything below was tested on a clean checkout of that commit. The approved plan and its two scope notes are in `b23de61`, `2e10369` and `2751f5c`. The commit that adds these records changes documentation only.

**What changed**
- **The reminder record.** `private.automation_given_steps` is a new table in the unreleased file 7. It keeps one row for each text, email or task a booking run gave, keyed by agency, automation, appointment, appointment start and step. Row-level security is on, with no policy and no grant; every lookup is filtered by `organization_id`; rows are never deleted. It is written at the final handoff and when a task is created. There is no builder setting.
- **What was given is not given again.** A later run at the same time skips a step already given ("Already sent for this appointment time", or "Already created" for a task), and the worker records the skip and goes on. A reminder wait whose time passed is passed when another run already gave that reminder for the time ("Already reached for this appointment time"), so the still-due 1-hour text is not lost.
- **One retry, texts only.** A text gets at most one retry across all runs for that step and time, on a qualifying new run. It needs either a Twilio 20429 or HTTP 429 rejection at least 60 seconds earlier, or a signed failed or undelivered callback with 30001 or 30003. Nothing else is retried: not 30008, not a missing or unlisted code, not any email failure, not a timeout, pending result or missing receipt.
  - **Window:** the retry goes out only before the next reminder is due and before the appointment starts.
  - **Opt-out:** a confirmed opt-out skips the retry and the run goes on. That is a suppression or do-not-call entry, or the consent service's SMS_SUPPRESSED or NO_CONSENT. A consent check that cannot complete holds the step, as today.
  - **History:** both attempts stay in history. The first failure a provider reports is kept whole. A new service-role function, `automation_record_provider_receipt`, stores the callback's status and code.
- **A stop for that time holds it.** A person's stop, or a stop rule's end (a verified reply, a reached contact, another booking), holds that time for later runs after the appointment moves away and back. A genuinely new time starts over.
  - The move-back carry-on keeps a stop rule's end in a new nullable column, `automation_runs.replaced_stop_reason`. That includes an end it finds only then: one hidden by a cancellation, by a move made during the call, or by a wait for the provider's answer.
  - A cheap check under the handoff lock makes a stop committed before the final handoff win.
- **Two workers at once.** The worker that loses a duplicate-send race asks the send check again, records the step as skipped and advances. It sends nothing and does not use the retry.

**Review.**
- **First review:** five reviewers with separate lenses reported 19 findings, 1 critical, 9 minor and 9 nits. The critical one, which a skeptic confirmed, was that the move-back carry-on rewrote a later run's stop-rule reason, so that time's reminders came back. All 19 were addressed. Each was fixed, or documented where no code change was needed; for example, the record's foreign key needs no extra index because no run is ever deleted.
- **Rechecks:** two rechecks found older paths where a stop rule that applies only when work is leased was lost before it was recorded, and one regression of that fix: a kept end also held the time the run was moved to. Both are fixed.
- **Tests:** each fix has a check that fails without it.
- **Scope:** both scope changes (the column, and the carry-on's new step) were recorded in the plan before the files were edited.

**Verification at `efb732d`**
- **SQL:** all 11 suites pass. The appointment suite has 89 new checks (56 fix, 33 pin) and two informational lines. Nine existing checks were changed on purpose: leads 262, 269, 273 (two), 278 to 285 (two), 289, 294 and 295.
- **Other suites:**
  - the rollback suite passes, and the record's rows survive the full rollback;
  - Deno: 55 passed, 13 of them new;
  - race checks: the 12 existing ones, checks 13 to 18 and 18b all pass.
- **`run.sh` builder:** passes, including the six real-worker sign-off demonstrations:
  1. **Friday at 2 PM, moved away and back:** one 24-hour text in total and one still-due 1-hour text.
  2. **A corrected No Show or Completed:** the same.
  3. **Two workers:** one provider call. The loser is skipped and advances without sending or using the retry. In the retry race there is exactly one second attempt.
  4. **Stops:** a stop committed before the final handoff wins. This covers a person's stop, a verified reply and another run's stop.
  5. **Receipts:** late and duplicate signed receipts cannot authorize a third attempt.
  6. **A carried-on run:** it does not rewind, and it still sends the still-due 1-hour text.
- **Other modes:** install-stops, release, backend-first and `release-full-synthetic.sh` pass.
  - The builder, release and backend-first modes first failed before any check. Chromium could not start because the harness's temporary directory path was too long for its socket. They passed when rerun on the same commit with the default temporary directory.
- **Type checks:** `npx tsc --noEmit` exits 0. The root config is solution-style; the app project's existing errors are unchanged. The A2P type check passes.
- **CI on `efb732d`:** 25 of 25 jobs pass; the Supabase Preview is skipped as usual.

**Migrations**
- **Files:** file 2 (`20261124100100_automation_v2_events.sql`) and file 7 (`20261124100600_automation_v2_runtime.sql`) are edited in place; there is no eighth file.
- **New objects:** the record table, nine functions and `automation_runs.replaced_stop_reason`.
- **Checked functions:** of the 25 the rollbacks check, only `automation_finish_node`, `automation_authorize_handoff` and a comment in `automation_admit_event` changed.
- **Rollbacks:** both were regenerated. The full rollback keeps the record, its rows and the column.
- **sha256:**
  - file 2: `4bca95f33fb1acb0004c0ff3bd5a97b26a284ddc82820873da452bbafb93f069`
  - file 7: `0682ea83025fe1434366bde86df4d034a02bae2b29e7dc407fa5dfca3e117da4`
  - full rollback: `73777d6b2e20036d984cf0dde8eff904db4186ff6944f0c251a1c61bfff75459`
  - stopped-install rollback: `45c68703a917102979d3f91475d18bf116e36670bca6d1abd9dfb04dbcaaa4ce`
  - dependency check: `a95d811495a92f7a5b55cdb1c621eae27ae8133d43331ba721c3445c5291be8f`
  - the other five V2 files: unchanged.

**Production, read-only (both checks approved).**
- **11:37 UTC:**
  - ledger: 396 entries ending `20261123231917 contact_first_sms_sender`, with no `automation_v2_…` entry;
  - no record table and no `replaced_stop_reason` column;
  - one draft definition, and zero published versions, events, runs, steps and intents.
- **16:04 UTC:** the updated dependency check, read twice with identical results. The server's digest of the query it received matched the committed file.
  - All 41 functions are identical to the fixture.
  - All 39 relations are unchanged since November 27.
  - None of the 83 names V2 creates exists in production.

**Known limitations** (listed in the release plan):
- a carried-on or resumed run never rewinds, and a reopening on the same slot starts no new run, so neither sends a retry;
- the next reminder after a skipped retry follows its own late rule;
- a call still in progress through the move back is not attributed;
- the reply watermark keeps only the latest reply;
- the cross-run guard may hold one message once;
- S16 961 and N4 472 are unchanged.

The Google Calendar cancellation overwrite is cgarness/agentflow-life-insure#542.

**Blockers.** None for the draft. A release still needs Chris's separate approvals and the complete-schema rehearsal on his bundle.

**Next step.** Chris reviews draft pull request 536.

## November 24, 2026 (second approval) — Automations V2: verified complete-schema rehearsal, reopened bookings, retryable late answers, send-time appointment check · draft, nothing released

Chris approved five items of isolated branch work and synthetic verification for [draft pull request 536](https://github.com/cgarness/agentflow-life-insure/pull/536). Production actions, enrollment, scheduling and delivery stay under separate approval. Production was read only.

- **Pilot and tracking.**
  - Issuance confirmation, the callback list and the phone contact pan stay on the builder flag. Family First Life - Chris Garness was the only agency with it at the time of that read, and the release preflight now stops if another agency has it.
  - The 768 to 1023 px clipping is cgarness/agentflow-life-insure#538.
  - The three teardown timers are cgarness/agentflow-life-insure#539 to #541. Their reproduction and proposed patches are kept in `docs/plans/2026-11-24-test-teardown-timers` (`6653b09`).
- **A booking first seen cancelled.** When the appointment is reopened at a time still to come, each automation that followed it starts one reminder run, paced from the recorded reopening, in two saves or in one that moves and reopens it. A second worker seeing the same reopening, or a reopening committed while a worker waits to admit the booking, starts nothing more and paces nothing from a moment while it was cancelled.
  - Such a booking is judged as the run that followed the appointment would have been, from the latest booking the automation followed while the appointment stood (an ordinary move counts from itself), else from when it began following the appointment. That basis is kept on the run (`stops_from`), so a reply, a conversation or another booking since then ends it whichever order the worker saw the changes in and whenever the fact is recorded: a call under way at the reopening, or a reply verified late.
  - A pause keeps the booking for when the automation resumes, unless the version published by then no longer follows bookings, or a run that does not start over still follows the appointment. A run that already finished for an earlier time does not block a new time's reminders.
  - On a reopening, nothing starts again at a time a run of the automation already holds (`private.automation_time_held`): a completed run holds the time it ended at, and a failed one does too once it gave something besides the message that failed; a person's stop holds every time its run followed, each time the run handed a message to a provider or created a task included; the stop after seven days on hold holds the same while its run is the automation's latest, or once it gave something. The cancellation carry-on and the move back read the same rule, and at most one run of an automation carries on. After a person's stop or the seven-day hold's stop, a new time starts over. A time a finished run passed through and then left is one exception: a reopening there, or the take-back after the seven-day hold, gives what was given there again (a known limitation). Another is a run with no appointment wait that follows an ordinary move back to a time another run gave, or where a person stopped it: it gives those steps again there (a known limitation, as before).
  - A calendar sync's save takes back only a cancellation such a save recorded on the current slot; a person's cancellation, No Show or Completed on that slot stands over it (a decision in the release plan).
- **Late answers retried.**
  - A cleanup a busy task or callback holds up is recorded, and the worker finishes it at the end of each event pass. The call write is never held up or aborted.
  - An accepted, bridged phone leg counts as an answer even before the call row catches up.
  - The callback list, its counts and claiming use the same answer rule. Records that disagree stay claimable.
- **The last check before a provider.**
  - A lease records the appointment slot it describes. The final authorization share-locks the appointment, waiting out saves in progress for half a second in all. It refuses a message whose run would stop or whose appointment was deleted, a deletion the slot record missed included. For a run a booking started it also refuses one whose appointment moved or whose reminder was for another time, a cancellation the slot record missed after an earlier one was taken back, and, once the appointment has started, one timed before it or for an appointment that now begins at or before its booking; a follow-up timed after the start still goes out. A no-show or held follow-up is refused only when its run would stop. The worker asks the same question before it reserves an SMS request. While the appointment is still ahead, a booking's message is held when its current slot holds No Show or Completed, and a person's outcome stands over a later sync save; taken back before the start, the message goes out once, also after the seven-day hold ended the run, which the cancellation carry-on then takes up at a time it followed once the take-back reaches the worker as a change. Once the appointment has started, the started rule decides.
  - A text refused before its handoff no longer leaves its step unable to send, in any texting mode: the attempt cancels its own unsent reservation, and the next lease releases it and reserves again, as the reminder is written then. A text the provider accepted while its run was stopped is finished from that receipt when the run carries on. A refusal minutes before the appointment is retried before it starts.
  - A reminder whose appointment moved with no restart pending is skipped, and the run goes on to its next step. Moved away and back to the same time after the worker saw the move away, across a cancellation too, the run following that time carries on and no reminder goes twice (the case the worker did not see is a known limitation below). A move back made while the appointment was cancelled counts its stop rules as a reopened booking does. A message held past the appointment's start, by its slot record and calendar alike, is skipped, and so is a confirmation for an appointment moved to before its booking, or, for a reopened booking, to before its reopening.
  - `automation_authorize_handoff` is now the seventeenth first-release function V2 replaces. Production's copy was confirmed identical to the first release before the rollbacks were regenerated.
- **Complete-schema rehearsal, verified target.**
  - `release-full` takes the bundle and, separately, receipts read through another channel within two hours of the dump.
  - Every migration and rollback target is a faithful copy checked against the receipt, or against the database it was copied from, in every family of the format 3 fingerprint (it defines 50; production's reading on November 26 at 03:04 UTC holds 36). That includes the managed schemas and their privileges, casts, disabled foreign-key triggers, and the system schemas themselves: what initdb created there, by definition (all but the collations it imports from ICU and the operating system's locales and the version of the built-in ICU collation, comments, initial privileges, the statistics settings of system columns and server settings), anything created there since (`pg_toast` included, apart from its TOAST tables and the indexes on them; a TOAST table's storage settings are read with the table that owns it), and any other schema named `pg_…`.
  - A restored copy must match the receipt exactly in every family except the seven holding parsed expressions, which may match on PostgreSQL's precedence-aware printing, because a restore flattens nested AND and OR chains. Definitions are recorded field by field, so a policy's USING and WITH CHECK stay apart.
  - Every receipt must name the Management API's own connection (`mgmt-api`) as its reading reports it, and the schema and canonical receipts must be taken at another moment than the bundle's matching readings.
  - What a restore cannot carry is read with the dump (`extension-ownership.json`, format 2) and reproduced between two restore passes, before the comparison: who owns each extension and its members, the initial privileges extension scripts recorded, those privileges on the schemas graphql and graphql_public that production's removed pg_graphql left behind, and the shared dependencies PostgreSQL keeps for them, checked against the reading (production's pgcrypto, uuid-ossp and pg_stat_statements belong to postgres).
  - `release-full-synthetic.sh` refuses eighteen wrong inputs, among them four archives edited after their readings (a regrouped policy, a policy condition moved to WITH CHECK, a built-in cast, a `pg_catalog` function and a disabled foreign key added, built-ins changed) and two extension readings changed after they were taken (an owner, and a shared dependency left out), and passes the full run. The operator's part is scripted for Linux or a Mac ([handoff](docs/plans/automations-v2/complete-schema-handoff.md)).

- **Independent review (round 6).** Five reviewers reported 23 findings (3 high), and the verifiers they had confirmed 10 of 12. The `release-full` and packet verifiers were stopped by a usage limit, so those 11 findings were reproduced again before they were fixed. Fixed in `5252eca`, `e076ade` and `ac64770`:
  - stop on reply bypassed by one save that moves and reopens;
  - the pilot's sticky SMS mode losing a refused text for good;
  - a regrouped policy passing the target check;
  - a pause or a finished run losing the reopened time's reminders;
  - an unrelated save refusing a reminder;
  - a reminder sent after its appointment started;
  - receipts made from the bundle passing;
  - the Mac path failing on bash 3.2 and missing GNU tools;
  - stale checksums.
- **Kept, as a decision.** After a reply, a conversation or another booking ended the reminders, an ordinary reschedule of an appointment that stood starts them again for the new time. That is the established behavior; the tests pin it and the release plan lists the decision.
- **Independent review (round 7).** Five reviewers tried to break round 6's fixes, then three more and three verifiers tried to break round 7's own; a restart of this session stopped the first workflow before its verifiers ran, so those 17 findings were reproduced again here before they were fixed. 29 findings in all, every one confirmed or partly confirmed. Fixed, each with a check that fails on an earlier version:
  - reopened bookings: one save that moves and reopens while paused started nothing; the stop basis could leave out an ordinary move or a fact recorded after admission; a reopening committed while admission waited paced the run from a moment while cancelled; a republished automation ran its superseded version; a moved-back run was revived without its stop rules, or missed after a cancellation, so a reminder could go twice; an index the lookups could not use;
  - send time: a cancellation the slot record missed after a retraction was sent; a held message was skipped or held wrongly around a capture gap, and a confirmation sent for an appointment moved before its booking; an accepted text was handed out again; outside sticky mode a changed text could never be reserved; the lock wait could reach a second; a refusal minutes before the appointment dropped the reminder;
  - `release-full`: a policy's USING moved to WITH CHECK passed (high), as did a built-in cast, a function in `pg_catalog` or a disabled foreign key; a receipt read through the operator's own login passed; a rollback refusal stopped install-stops with no message.
- **Decided this round, for Chris to confirm** (release plan): a person's stop lasts for its own run, as every stop does, so a new time starts the reminders over; an appointment entered as cancelled is judged from that entry; a message for a reopened booking counts from the reopening, so one moved to a time between the booking and the reopening is skipped; any recorded reopening counts, one after the start included, so an appointment cancelled after its start and put back gets no further text or email, whether or not the worker saw the cancellation (a task step after the start is still created when the worker did not see it).
- **Known, not fixed:** a booking a paused automation kept, then moved during the pause, is not followed after the resume; an appointment moved away and back, with a conversation or reply in between, all before the worker saw the move away, starts its reminders over and gives the first again, as before; a cancellation the worker never saw stops no run, so a plain wait that ended while the appointment was cancelled keeps that end and the task after it is due then, as before; and a reply received after the booking and before a move back (between the moves, or before the move away) but verified only after the worker processed the move back (an email synced late) ends the run the move back carried on, so its later reminders are lost (for a reply between the moves, as in every earlier version). The last is decided by the first release's reply cancellation, which V2 does not replace. Found in round 7c's second pass, as in every earlier version: a no-show or held follow-up is still sent when a later outcome correction, or a move until the appointment's next save, was missed by the slot record (a capture gap); counting a calendar status that differs needs a decision on status saves made by background processes.
- **A flaky check fixed.** One run of the appointment suite failed its check that an automation republished while paused keeps nothing for its resume. By then the suite has 26 automations on at once, one more than the worker visits per event in a pass, in an order that differs from run to run. In about one run in 26 the booking was finished only after the pause, and was kept for the resume as documented; nothing started after the resume. Each step of the suite now repeats the worker's pass until no due event remains. Forcing that order fails the old suite and passes the new one.
- **Independent review (round 7c).** Three reviewers and three verifiers tried to break round 7's second pass, and a fourth pair checked the packet: 16 findings, 15 confirmed and one in part. Two were high, both regressions in round 7: a move back made while the appointment was cancelled ignored a reply or conversation since the move away, so the second reminder went out; and a person's stop or a 7-day hold stop did not hold when a cancelled appointment was moved away and back and reopened at the same time. Fixed, each with a check that fails on the code they reviewed (round 7's second pass), except the domain-key fix, which was checked on two scratch databases:
  - reopened bookings: the move back's stop basis, a later run a cancellation stopped no longer blocking the move back, the same-time stop on another slot, and the replaced run relabelled when a paused automation resumes;
  - send time: an appointment deleted while its slot record was not written got its reminder (the record still stood and the final check read the missing calendar time as the slot's); a reopened booking moved to before its reopening was sent;
  - `release-full`: built-ins and most objects in the system schemas went unread although the documents said otherwise (now read as `builtins` and `catalog_objects`), and two domains' same-named checks could be swapped unseen;
  - documents: family and refusal counts, the final authorization's lock wording (AGENT_RULES and the comment on `automation_authorize_handoff` said a calendar save never waits for it), a missing row in the operator's table of stops, and the round's own account.
  Production's three receipt queries, as they stood after this pass, were read on November 25 from 05:55 to 05:57 UTC through the Management API (read-only, digests only): production's built-ins equal a fresh cluster of either image, and it has nothing of its own in the system schemas.
- **Independent review (round 7c, second pass).** Three reviewers and three verifiers tried to break those fixes, and a fourth pair checked the packet: 11 findings (one found by two reviewers); nine confirmed, one in part, one refuted. One was high, the rest of round 7's same-time stop regression, which the first pass had fixed only in part (round 7's second pass failed the same cases): the run a move back carried on still looked replaced by a later run a stop rule or a cancellation had ended, so a person's or a 7-day hold stop did not hold at its time, and a cancellation taken back lost the second reminder (not a regression: earlier versions gave the first reminder twice there, or also lost the second). Fixed, each appointment fix with a check that fails on the first pass (leads 151 to 153 and 155 to 158):
  - the move back records every later run it replaced as replaced, one already ended included;
  - a reopening at another time that a stop rule refuses still records the cancelled run as rescheduled, so a later ordinary move back carries it on;
  - a deletion the slot record missed also ends a run started by an outcome, so a no-show follow-up is refused;
  - `builtins` also reads the collations built into PostgreSQL, the rules on system views and an aggregate's parallel marking, and the fingerprint reads grants on `pg_toast` and any other `pg_…` schema: six edits that passed before now differ (checked on scratch databases, not by a committed refusal);
  - the packet: the handoff's exact families, a local commit cited and a check claimed for the domain-key fix, the collation wording, the release plan's known limitations and three phrases.
  Refuted, and pinned by a check on leads 154, 159 and 160: a follow-up text for an appointment cancelled after its start and put back is not sent whether or not the worker saw the cancellation (unseen, it is skipped as begun before its reopening; seen, the cancellation ends the run, which is not carried on after the start), as the decision above says. Production's fingerprint was read again at 16:44 UTC: `builtins` (9,864 objects) still equals both images'.
- **Independent check of the packet (round 7d).** Four reviewers and four verifiers checked the revised packet against the code, the tests, the evidence and the readings: 24 findings (one high, five medium): 22 confirmed, one in part and one refuted. The high one: the release plan's checksum table still gave round 6's values for five files; it is now filled from the files as committed. Two medium findings were in the code, and are fixed with checks that fail on round 7c's code:
  - a run a move back carried on after a cancellation kept a plain wait's end, or a late reminder's time, from while the appointment was cancelled, so the task after it was due before the reopening. The move back now counts such a run from the recorded reopening, as a cancellation taken back does; an ordinary move away and back still keeps the wait's end (leads 161 to 166);
  - `builtins` read only an aggregate's owner, parallel marking and aggregate definition, and nothing created in `pg_toast` was read. It now reads an aggregate's arguments, result and function attributes (so a replaced built-in aggregate differs), the settings of range types, the access method, tablespace and replica identity of system relations and the clustering, replica identity and validity of system indexes; `catalog_objects` reads `pg_toast` apart from its TOAST tables and each one's own index, and the aggregates family reads the same attributes for user aggregates, apart from language and source. 23 edits of the system catalogs and four of a user aggregate that passed before now differ (on scratch databases); the built-in ICU collation's version and initial privileges stay unread, as documented.
  The other findings corrected the documents: the final authorization's scope (a no-show or held follow-up is checked only for what ends its run), the conditions of two known limitations (a move the slot record missed; a reply received before the move away), a task step after the start, the round's own account, and times and counts. Production's fingerprint was read again at 19:39 UTC with the new coverage: `builtins` (9,870 objects) equals both images', and `catalog_objects` is still empty.
- **Independent review of round 7d's code.** Two reviewers and two verifiers tried to break those two fixes: 11 findings (two high, three medium), nine confirmed and two in part. Fixed, each appointment fix with a check that fails on the code they reviewed (leads 167 to 173; lead 174 guards the reopening's recorded time):
  - high, found in earlier versions too: when the worker saw a cancellation, then a reopening and a move to another time together, the run the cancellation stopped stayed "cancelled", so a move back started over and gave the first reminder again (a second copy of a reminder text, shown on a scratch database), or, when the passed reminder is skipped, lost the run's later steps; the same followed a pause between the saves and the worker. Admission now records the replaced run as rescheduled whenever a run starts for a booking at another time. `automation_admit_event` is one of the replaced first-release functions, so both rollbacks were regenerated; only its pinned digest changed;
  - high, introduced in this round: an interrupted `REINDEX CONCURRENTLY` leaves a copy of a TOAST index, which `catalog_objects` read, so `release-full` would refuse a faithful copy. Every index on a TOAST table is now left out (PostgreSQL refuses to create any other);
  - the move back's pacing depended on when the worker saw the move away: it now compares the reopening with the recorded close of the slot the run followed, so a late worker gets the same floor;
  - a No Show or Completed taken back counted as a reopening and moved the plain wait's end with no cancellation: only a retraction that took back a cancellation counts now, also one changed to another outcome first;
  - an operator family member recorded its access method as a number, which changes on a restore for an extension's access method: it now records the name. Production has none such today;
  - `make-schema-bundle.sh` now stops before the dump when an index pg_dump would leave out exists (an invalid one), printing a count only, and the handoff says what to do;
  - documents: the fingerprint's aggregate and index wording, the plain wait's and the task's floor wording in AGENT_RULES, the handoff's note that `builtins` alone differing means a changed system catalog, and a cancellation the worker never saw, now listed as a known limitation.
  Production was read again at 21:12 UTC with that text: 36 families, `builtins` (9,870 objects) equal to both images', `opfamilies` (with `opclasses` and `operators`) equal to a fresh database of either image with `ltree` 1.3 and `pg_trgm` 1.6, as on the stand-in, no `catalog_objects`; at 21:14 UTC no invalid index, and nothing in `pg_toast` but its 280 TOAST tables and their indexes.
- **Independent review of round 7d's second pass.** Two reviewers and two verifiers tried to break those fixes and checked the packet: nine findings (four medium, two of them the same regression), all confirmed. Fixed, each appointment fix with a check that fails on the code they reviewed (leads 175, 176 and 178 to 180; lead 177 guards against counting too much):
  - medium, introduced in the second pass: a cancellation that reached the slot by a move while cancelled, changed to No Show or Completed and then taken back, no longer counted as a reopening, because that slot's outcome record holds no cancellation. The task after a plain wait was then due before the reopening, or a late worker moved it. A move back after the same detour kept a wait end from while the appointment was cancelled, and a booking first processed while cancelled, then marked No Show and reopened, never started its reminders (both as in earlier versions). A reopening is now read from the appointment's change log alone, in the one function every caller uses (`private.automation_stood_again`): a save that leaves the appointment open when it was cancelled after the save that last left it open. That also stops a No Show taken back after a calendar sync reopened the appointment from counting, and it removes a recursive walk that could take minutes on a slot with thousands of outcomes. The observer that records a reopening asks the same function, so a sync's save that reopens from No Show is seen; its pinned digest changed in both rollbacks, and nothing else did;
  - the fingerprint read no TOAST table's storage settings, which pg_dump writes on the table that owns it (in earlier versions too): `relations` now records them where a TOAST table has some, so readings without any are unchanged;
  - medium: a pg_net updated in place keeps initial privileges a restore cannot reproduce, and the packet did not say so. Production was read: its pg_net holds none. Reading every extension's initial privileges and owners found a larger gap: production's pgcrypto, uuid-ossp and pg_stat_statements, with all their members, belong to postgres, which no restore carries, so `release-full` would have refused a faithful copy of production in acls, extensions, functions, relations and types (shown on a scratch copy). The bundle now reads extension owners and the initial privileges extension scripts recorded (`extension-ownership.sql`), and `restore-full.sh` reproduces them before the comparison, which still decides. The synthetic source now has production's ownership, and a reading changed after it was taken is refused;
  - documents: the plain wait's wording in the context snapshot and the refresh's comment, a qualification of "a late worker never moves the deadline", the TOAST and index wording in two accounts and the pull request, two fixes missing from the round's account, and `opfamilies` described against the stand-in it was compared with.
  Production was read again on November 25 at 23:43 UTC with the new fingerprint text: all 36 families equal the 21:12 reading, so no TOAST table there has storage settings. On November 25 at 23:49 UTC and November 26 at 01:09 and 01:15 UTC, read-only and digests or counts only: pg_net's initial privileges grant postgres nothing, every extension's initial privileges but pg_stat_statements' equal a fresh install's, and the owners and member privileges above.
- **Independent review of round 7d's third pass.** A ninth workflow sent reviewers and verifiers at the third pass and at the packet: 14 findings (two high, three medium), 13 confirmed and one in part. Fixed, each appointment fix with a check that fails on the code they reviewed (leads 181 to 191, 194 and 195):
  - medium: one save that moved the appointment and opened it from No Show, Completed or a status the outcome record ignores, after a cancellation, was judged as an ordinary move, so its stop rules counted from itself and a reply since the booking the automation last followed no longer ended the reminders. Such a save is now judged as one made while cancelled;
  - medium: a calendar sync's save that opened an appointment the sync itself had cancelled never resumed the reminders, because such a save records no retraction. A save with no signed-in person now takes back a cancellation such a save recorded, and a person's cancellation, No Show or Completed stands over it. That is a decision, for a defect inherited from the calendar sync: the inbound Google sync writes Scheduled over every changed Google event that is not cancelled in Google, and the CRM's own update after a CRM cancellation does not cancel the Google event, so a person's cancellation comes back as Scheduled on the next sync. A person's cancellation followed by a move while cancelled and the sync's Scheduled on the new slot still resumes, a choice left to Chris (release plan);
  - a status the outcome record ignores, saved after a cancellation, read as open: it reads as cancelled until the appointment stands again. Two checks pin the observer for a cancellation changed to No Show, moved while No Show and reopened by a person or by the sync;
  - `release-full`, high: production's GraphQL schemas hold initial privileges outside any extension (pg_graphql was dropped there), which a restore lost, and the restore's GraphQL path required pg_graphql. The restore now runs in two passes: everything but privileges, then the ownership step, which also gives objects in no extension their initial privileges, then the archive's privileges in archive order. The GraphQL path is taken only when pg_graphql itself is in the archive;
  - `release-full`, medium and low: prefix operators were not matched (members are now matched by address); owned sequences, multirange and standalone composite types; the shared dependencies PostgreSQL keeps for extension owners and initial privileges (read with the dump in a format 2 reading, rebuilt and checked); initial privileges in system schemas (compared, never replaced); a TOAST table's settings pg_dump would not carry (the bundle stops before the dump); a member's grant to the restoring superuser (the archive's privileges now run after the owners are set);
  - documented rather than changed: an outcome change the slot record missed (a capture gap), and a booking first processed while No Show or Completed.
  The synthetic stand-in now follows production's extension history (pg_graphql dropped; pgcrypto, uuid-ossp and pg_stat_statements created by postgres), and `release-full-synthetic.sh` refuses eighteen inputs, a shared-dependency reading changed after it was taken among them. Production was read on November 26 at 03:04 UTC with the current fingerprint and at 04:41 UTC for the shared dependencies, read-only and counts and digests only. The fingerprint still holds 36 families, but seven changed after 23:43 UTC with no migration recorded: Realtime's midnight partition rotation, and two columns added outside this repository's migrations; every family that holds only owners and privileges is unchanged. The shared dependencies are 14 rows (3 owner rows, 11 initial-privilege rows), exactly what the restore rebuilds.
- **Independent check of round 7d's fourth pass.** Two verifiers tried to break the fourth pass: eight findings (one medium). Fixed, each appointment fix with a check that fails on the code they checked (leads 196 to 218):
  - medium: the sync's take-back let a sync's cancel and reopen reach a duplicate known on a person's path: an automation with a plain wait and no appointment wait, whose run followed an ordinary move and finished, gave its follow-up twice, and after a person's stop a new run started (the person's path as in this round's earlier passes). The refresh's first-processed loop now skips an automation whose booking run already followed the current slot;
  - a person's retype restated the sync's cancellation as the person's, so the reminders stopped while the appointment read Scheduled. A retype is judged by the outcome it restates, found by walking its chain;
  - comments and the rules text said the change log does not record who saved, and missed two behaviours; no check covered the first-processed admission the take-back opens;
  - `release-full`: the operator documents no longer matched what the scripts print; a privilege outside any extension that a role other than the owner granted and later revoked cannot be reproduced (the run stops; production has none); running the ownership step a second time on a finished copy would undo the archive's privileges outside extensions (it runs once, between the passes).
- **Independent check of round 7d's fifth pass.** Three verifiers tried to break the fifth pass: 18 findings (four medium, two of them introduced by the fifth pass's guard). Fixed, each appointment fix with a check that fails on the code they checked (leads 219 to 250):
  - medium, introduced: the first-processed guard blocked a reopened new time after an Admin stopped a run the worker had not yet seen cancelled, and when the automation was paused during a move made while cancelled it skipped the restart of the carried-on run, so the new time lost its first reminder. The guard now counts only booking runs that ended after the appointment first stood at the current slot, leaving runs a cancellation stopped to the carry-on and live runs to admission;
  - medium: a finished run was given again when the appointment was moved away and back while cancelled to the time it followed, then reopened, by a person or by the sync's single save; and a person's stop of a run with no appointment wait did not hold after such a move back. On a reopening, admission now starts nothing at a time that a finished run, a person's stop or the hold stop followed, over every booking run of the automation;
  - low: the guard and the carry-on counted a run another trigger started (a no-show run after a republish), so a reopened booking got no run or a booking run was passed over; they and the move back now count only runs a booking started. A person's stop made before the worker processed a save that moved and cancelled no longer holds the new slot;
  - the suite's booking helper read the clock twice, so a booking across a minute boundary could record a start one minute late; it reads it once. Comments and the rules text were corrected, and lead 211 now refreshes again, as its label says.
  Documented rather than changed: an Admin's stop sent while a refresh carries the run on fails and must be retried; the outcome table has no index on `occurrence_id` (a follow-up); an ordinary move processed after a run with no appointment wait finished starts a second run, which follows the ordinary-move decision; the retype walk is linear in chain length; a person's stop made after the sync wrote Scheduled over a save that moved and cancelled the appointment, before the worker processed any of it, holds the new slot (as in the fifth pass); and a No Show or Completed taken back by a save that also moves the appointment repeats what a finished run gave there, as before.
- **Independent check of round 7d's sixth pass.** Three verifiers tried to break the sixth pass: 20 findings (six medium, two of them introduced by the sixth pass). Fixed, each appointment fix with a check that fails on the code they checked (leads 251 to 273):
  - medium, introduced: a paused automation whose run a reopening carried on kept the new slot's booking for its resume, so the resume started the reminders over after a person had stopped that run. The first-processed guard now also counts a live booking run that does not start over for the current time;
  - medium, introduced: a run the seven-day hold stopped before anything went out held its time across a later run for another time, so a reminder that was never delivered was never sent. Such a run holds its time only while it is the automation's latest booking run, or once it gave something;
  - medium, in scope of item 5: the final send check let a booking's reminder out while the appointment was still ahead and marked No Show or Completed. Such a message is now held: taken back before the start, it goes out once; after the start, the started rule decides;
  - medium: the cancellation carry-on carried a run to a time another run of the automation had finished at or a person had stopped at, so that time's remaining reminders went out again; after reopenings brought the appointment back to a time, a run replaced for another time was not carried on there because a later run had passed a step elsewhere, so a new run repeated its reminder; and a person's stop did not hold a time where the run had given a step after a plain wait. Admission's reopening path, the carry-on and the move back now decide by one rule for the times a booking run holds (`private.automation_time_held`): a completed or failed run holds the time it ended at; a person's stop every time its run followed, which includes the time the appointment stood at when it was stopped and each time it stood at when the run gave something; and the seven-day hold's stop the same, while it is the latest booking run or once it gave something;
  - low: the sixth pass's same-time check read every slot of the agency, and each refresh of a reopened appointment ran one admission per automation with a live run. The check is an index lookup now, and the guard above skips that admission; the refresh takes 34 ms against 49 ms at 100,000 slots. The change-log readers' two branches for a status the outcome record ignores are pinned, and comments and the rules text no longer claim more than the code does.
  Documented rather than changed, as decided: a completed or failed run does not hold a time it passed through and then left, so a reopening there starts that time's sequence over and repeats what was given there. Holding it would leave the current time without reminders it is still owed; the follow-up design is a record of what was given for which time. Also documented: a finished run with no appointment wait holds its booking's time (a decision); runs are compared per automation across republished versions; and a first reminder sent late goes out twice after an ordinary move back (the ordinary-move decision).
- **Independent check of round 7d's seventh pass.** Three verifiers tried to break the seventh pass: 20 findings (four medium, all introduced by the seventh pass). Fixed, each with a check that fails on the code they checked (leads 274 to 296):
  - medium, introduced: the carry-on recorded a cancelled run whose reminders were for no slot (it had given a plain-wait text or task, but no appointment-timed reminder) as rescheduled, so when the appointment came back to that run's time the automation started over and gave the text or task again. Such a run now stays stopped by the cancellation, and the carry-on takes it up at a later reopening or move to a time it followed, or to one no other booking run of the automation holds, where it gives only the steps it has left;
  - medium, introduced: after a reopening, the move back could carry on two runs of one automation, so a reminder went out twice (3 of 8 runs). A later run recorded as rescheduled for the current time now keeps an earlier one from carrying on, so exactly one carries on;
  - medium, introduced: the hold stop's rule ignored later runs a move back had replaced, so a hold stop that gave nothing kept its time and the reopened time got no reminders. Every later booking run now counts;
  - medium, introduced (item 5): after the seven-day hold ended a run for a No Show or Completed recorded before the start, taking the outcome back never resumed it, so that time lost its remaining reminders. The cancellation carry-on now takes up such a run once the outcome is taken back, still before the start;
  - low: a run whose first message the provider rejected held its time, so when the appointment came back to that time on another slot and was reopened, that time got none of its reminders; a failed run now holds its time only once it gave something besides the message that failed (reopened on the same slot, nothing starts again, as before). A message held across an ordinary move was dated by its first lease, so a person's stop did not hold the time it went out at; it is now dated by its handoff (`private.automation_messages.authorized_at`). Comments and the rules text no longer claim more than the code does, and five rule parts no check pinned are pinned.
  Documented rather than changed: a person's stop made after an ordinary move was saved but before the worker processed it does not hold the new time (admission's ordinary path, which this round does not change); a person's No Show or Completed keeps a booking's message held after the calendar sync writes Scheduled over it, as admission reads it. Admission, the 25 pinned digests and both rollback files are unchanged.
- **Independent check of round 7d's eighth pass.** Three verifiers tried to break the eighth pass: 16 findings, with no regression against the seventh pass's build and one gap (medium, in scope of item 5): after the seven-day hold ended a run with no appointment wait that had followed an ordinary move, for a No Show or Completed recorded before the start, taking the outcome back still resumed nothing. Fixed, with a check that fails on the eighth pass's build (leads 297 to 308, 21 checks; the appointment suite now has 793):
  - the cancellation carry-on also takes up such a run at the time the appointment stood at when the hold ended it, but only when no other booking run of the automation holds that time. The verifiers' tested fix alone gave a time its texts twice where an earlier run had already given them; that guard keeps them to once (lead 308);
  - lead 306 drives the real final send check and the real seven-day path and pins the reason text the take-back depends on; ten more leads pin behaviour no check pinned. Of 40 mutations run through the full suite, 38 are killed; a race guard and the move back's key on the reminder slot survive.
  Three more verifiers then checked the ninth pass: 12 findings, none blocking (one medium, as before this round). Documented rather than changed: like a reopening, the take-back gives a step again that an earlier run gave at a time it passed through and then left, or that a stop rule ended (low, introduced by this fix: the eighth pass's build gave that step once but never resumed the run; rule (d); a stricter take-back that refuses such a time was tested and passes the suite, a decision); and a run with no appointment wait that follows an ordinary move back to a time another run gave, or where a person stopped it, gives those steps again there (as before this round). Also documented: a time where the hold also ended an earlier run after it gave part of the sequence keeps only what that run gave (as before this round); and, from the eighth pass's verifiers, a message the provider accepted and then reported failed or undelivered is sent again when the appointment comes back to that time on another slot (a decision), and an outcome the slot has no record of, taken back after the seven-day hold, resumes nothing (a known limitation). A last check of the wording against the code found that the release preflight's dependency check did not list the seventh pass's three helpers among the names V2 creates; it now lists all 73, and production, read again on November 27 at 06:33 UTC (read-only, digests only), has none of them, with every digest the check reads unchanged since November 24. Of the migrations only the refresh changed (the 25 pinned digests and both rollback files are unchanged), and the verifiers' wording corrections are applied to comments, the rules text and the release plan.
- **Verified at `0e589bd`.**
  - Root and app TypeScript (78 diagnostics, as on the base) and the build pass.
  - Full Vitest: 7,473 passed, 40 skipped, 1 failed, in the nine files that fail on the base.
  - Deno 42 passed.
  - All 14 automation SQL suites pass (the appointment suite's 793 checks among them), plus the install-stop suite at every stopping point.
  - Twelve two-connection checks pass.
  - The harness passes: builder 738 s, install-stops 134 s, release 145 s, backend-first 125 s.
  - `release-full-synthetic.sh` passes in 300 s (eighteen refusals; 34 of 35 families exact).
  - GitHub Actions: all 25 jobs passed, the Dashboard browser check on its single re-run after the runner could not install its browser.
  - Production, read-only and digests only: the committed dependency check (November 27, 06:33 UTC, with the 73 names it now lists; every digest unchanged since November 24); the three receipt queries as they now stand (the Auth and canonical queries on November 25 at 05:56 and 05:57 UTC, the final fingerprint on November 26 at 03:04 UTC); an index check on November 25 at 21:14 UTC; and the extension readings on November 25 at 23:49 UTC and November 26 at 01:09, 01:15 and 04:41 UTC. The server's digest confirmed the text of the dependency check, the fingerprint, the canonical query and the four extension readings; the Auth query was sent unchanged and reports no digest.

## November 24, 2026 — Automations V2 brought up to date with production, six approved fixes, stopped-installation rehearsal · draft, nothing released

Chris approved branch fixes, synthetic testing and an isolated rehearsal against the complete production schema for [draft pull request 536](https://github.com/cgarness/agentflow-life-insure/pull/536). Production release, enrollment, scheduling and sending stay under separate approval. Production was read only.

- **Up to date with production.** Rechecked both primary domains (`2128bb6` on `dpl_AZc2iNcS9XTY2nZ6p8hpqs3MeZ5Z`) and the ledger (396 entries ending `20261123231917`), then merged the released contact work as `5faa6ac`. `TwilioContext.tsx` is byte-identical to the release, and AI Local Presence, the From selector and the first agency text are unchanged. The seven V2 files were renumbered to `20261124100000`–`100600`, after production's tail.
- **Task deadlines from the event.** A task is due its offset after the event that started the run, or after the end the last wait was given, so a 9:00 entry with a five-minute offset is due 9:05 even when the worker first reaches it at 9:12, and a replay changes nothing. A task after an explicit Wait counts from that wait. The builder says so.
- **Only genuinely unanswered calls.** Callbacks and tasks are made only when nobody claimed the call, no forward was answered and the agent's phone never connected. Unresolved or conflicting phone evidence holds the step with a plain reason. An answer confirmed later dismisses the shared callback and closes a still-open automated task, including one being created at that moment. The callback list can no longer be emptied of open callbacks by newer claims, or of the agent's own claim by many open callbacks, and its counts come from the server.
- **Cancel, move while cancelled, reopen.** Reminders resume exactly once at the new time. When the first reminder had already gone out for the old time, the automation starts over for the new time, whatever order the worker sees the changes in. A task made after the reopening is never due in the past, and a reply in between keeps a stop-on-reply run ended. Texts and emails stay lead-only; the builder preview shows when a client's or recruit's message would be skipped, and internal tasks still run for them.
- **Phones and the pilot.** For the pilot agency, Family First Life - Chris Garness, the contact screen on a phone opens as before, with Call and Schedule, and pans sideways to the policies, where the agent taps the policy row and Confirm issuance. Every other agency keeps the production layout. Issuance confirmation and the callback list are pilot-only on the server and in the browser. The mobile builder reports a save once, so the steps start 62 px higher (496 to 434 px below the saved-state line at 375 px).
- **Installation that stops part way.** Rehearsed after each of 0 to 6 files: CRM saves keep working, a failed file leaves nothing, resuming reaches exactly a clean installation and its rollback, and a new back-out file restores the first release and records itself so the probe and the files refuse a resume. The release plan now hides the builder for the installation. The complete production schema could not be rehearsed: it needs the operator's schema-only archive, which this session cannot produce; the dependency comparison and what is missing are in the release plan.
- **Independent review.** Five reviewers tried to break this round's fixes and five verifiers checked each finding: 17 findings, all confirmed, all fixed or (one, the 768 to 1023 px contact-screen clipping that predates V2) reported for a decision. Each code fix has a check that fails on the previous code.
- **CI follow-up.** Tracing the Reports check's intermittent failure found one cause in this branch's own code: a callback claim, release or done answered after the Inbounds work area closed read the list again and updated the closed hook. `345d773` stops that, with two tests that fail on the previous code. The other causes predate this branch (below). Re-running the builder harness after 06:00 UTC also exposed a harness check that counted workflow E's earlier issuance confirmation whenever its Chicago date matched the browser's UTC date; `a12f73a` counts only the row the phone adds.

**Verification.** At `b9bcde6`, the last code commit before the CI follow-up: root and app TypeScript (78 diagnostics, as on the base), the build, the 39 Automations Deno tests, all 14 Automations SQL suites, both concurrency scripts, and the builder (379 s), install-stops (66 s), release (119 s) and backend-first (112 s) harness modes passed with synthetic contacts and in-memory transports. The full Vitest suite at `7a027ee` passed 7,471 tests with 1 failure and 40 skipped; the nine failing files fail identically on the base. GitHub Actions passed all 25 jobs at `ce843d0`, the same code with a clearer failure message in the Reports check, and at `7e33280` (Supabase Preview skipped; at `7e33280` the UV profile browser job passed on its one re-run, after its first run stopped while `apt` waited on the Ubuntu mirror, before any test). The Reports check had failed twice on `b9bcde6` with "New unhandled runtime error". The cause predates this branch: `src/pages/DialerPage.tsx` never clears its delayed stats refreshes (3 s after a save, 4 s after a hang-up) when the page unmounts, so after `src/pages/__tests__/dialerAppointmentSave.test.tsx` finishes one can fire once the test environment is gone and throw `ReferenceError: window is not defined`. Both files are identical on `main`, the base and production, and the base's own head failed the check the same way on November 22. One of four full two-core local runs caught it, and a scratch environment that waits after the jsdom teardown reproduces it every time. A fix that clears those timers on unmount removes it; it changes the production Dialer page, so it is proposed as a separate change rather than made here. With the worker held open after teardown, the same error also comes from `TwilioContext.tsx`'s call-duration interval, which is not cleared when the provider unmounts mid-call (after `twilioProviderLifecycle.test.tsx` and `teamOpenRevealIntegration.test.tsx`), and from the floating dialer's search timer (after `floatingDialerRecentStates.test.tsx`), on the base and on this branch alike. TwilioContext stays as released here, so both are listed for separate changes too. After the follow-up, at `a12f73a`: the full Vitest suite passed 7,473 tests (1 failure and 40 skipped, as on the base) with no unhandled error; root and app TypeScript, the build and all four harness modes (builder 456 s, install-stops 78 s, release 146 s, backend-first 120 s) passed; and ESLint on the changed files reported only the warning `useInboundCallbacks.ts` already had. Production was read only, nothing was deployed or migrated, no switch was changed and no message was sent. The release packet, context snapshot, screenshot gallery and pull request are updated; the PR stays in draft.

## November 23, 2026 — Full Contact View local presence and first agency text · live

Chris approved the primary release. Applied `contact_first_sms_sender` as Supabase history version `20261123231917`, deployed the complete `twilio-sms` v64 package, and then released reviewed frontend `2128bb641afecae1bf45e6a3ce9b3e8b2e04b15b` to the primary Vercel project. Both production domains serve READY deployment `dpl_AZc2iNcS9XTY2nZ6p8hpqs3MeZ5Z`. The previous frontend is `dpl_BD2R2C2bBUWc1aiW3Zu6gRXvKGR7`.

Verified the installed SQL checksum, five function bodies and grants, two enabled triggers, all 15 Edge files and the live contact-route assets. All 21 GitHub jobs passed before release and the production advisor findings matched preflight. The authenticated browser smoke remains pending sign-in. No test calls or texts were sent and no contact records were changed by verification. This entry and the [implementation plan](docs/plans/2026-11-23-contact-local-presence/implementation_plan.md) record the release and recovery details.

## November 23, 2026 — Full Contact View first agency text · verified branch candidate

Chris approved remembering the manually selected agency number on a verified unassigned contact. When SMS first-use routing is enforced, the first provider-accepted text can establish that eligible number. A personal number is an explicit, owner-only, one-time selection. The contact view hides the permanent-assignment checkbox for it. A definitive provider rejection restores the draft when safe. An uncertain receipt retains the original request identity.

The increment updates the From control, Full Contact View, its hook, pending SMS storage and send-result handling, the twilio-sms endpoint and shared dispatcher, their regression tests, and the branch rules and plan. It adds a service-only SQL preparation/start path, protection for late provider receipts, a guarded rollback and native database tests. The [implementation checklist and release instructions](docs/plans/2026-11-23-contact-local-presence/implementation_plan.md) list the exact files and hashes.

Verification passed on runtime commit [2128bb6](https://github.com/cgarness/agentflow-life-insure/commit/2128bb641afecae1bf45e6a3ce9b3e8b2e04b15b). Counts were 402 frontend tests, six Chromium scenarios, 15 new and 66 existing native database groups, 29 Edge unit tests, six Edge integration suites and one live-version compatibility test run locally. Root TypeScript, Edge type checking and Vite passed. App TypeScript matched all 78 baseline diagnostics. Scoped lint had zero errors and seven existing warnings.

The Reports V2 check caught the previous Twilio provider fingerprint. A separate review of the complete provider diff verified that call admission, SDK and reporting paths were preserved. Updated the exact fingerprint test and ran the GitHub dialer command locally, with all 618 tests passing across 48 suites. The focused boundary and provider run passed 41 tests.

Production inspection was read-only. All 17 SQL dependency definitions and the full 15-file live Edge package were accounted for. No migration, Edge deployment, Vercel rollout or customer communication took place. The draft PR is ready for review. Production migration, full Edge package and primary frontend promotion await explicit release approval.

## November 23, 2026 — Full Contact View local presence · frontend candidate

An unassigned lead, client or recruit now defaults to AI Local Presence in the candidate. Agents can switch to a named number or back to automatic during the visit. The contact view preserves confirmation for existing assignments. Automatic calls use the eligible agency pool and geographic matcher. Texts use the existing SMS sender and readiness checks. Geographic selection and visiting the contact do not create assignments.

Files touched include the contact From control and controller, contact-number state helpers, a narrow caller-routing context and its Twilio provider, three focused test files, the feature plan, this log and the feature-branch deployment exclusion.

Verification: 387 focused tests passed across 21 suites, including mounted full-contact, voice admission/status, disposition and SMS cases. Four isolated Chromium scenarios passed on desktop and mobile. Root TypeScript, scoped lint and Vite build pass. The same 78 app-level TypeScript diagnostics and seven scoped lint warnings remain as on the base.

No migrations, Edge deployments, production data changes or frontend releases. Automatic first SMS uses the normal qualifying path; a manually selected alternative first agency SMS sender still has one-time semantics. Its proposed server change and receipt/race tests need explicit scope approval. See the [implementation checklist](docs/plans/2026-11-23-contact-local-presence/implementation_plan.md).
## November 23, 2026 — Automations V2 hardened through four review passes; nothing released

Independent reviewers tried to break [draft pull request 536](https://github.com/cgarness/agentflow-life-insure/pull/536) on scratch databases in four passes. Each pass after the first checked the fixes from the round before:

- First pass: 42 findings, 12 major.
- Second pass: 15 more.
- Third pass: 10.
- Fourth pass: 4, against the redesigned reschedule logic.

Every confirmed finding from those four passes was reproduced and fixed on `claude/cool-maxwell-15hyq7`, each code fix with a test that fails on the earlier code; findings in documents and code comments were corrected in the text. No production migration, Edge function, Vercel deployment, release control or schedule was changed, and production was not read again.

Behaviour that changed:

- Appointments. After a reminder went out, a reschedule starts the automation again only when that gives the new time every reminder, and only when the new time is admitted. Until then the worker leaves the old run alone. Otherwise the run moves to the new time in place. Taking back a cancellation revives the runs it stopped, and a cancelled appointment moved to a new time starts nothing.
- Tasks and holds. Turning enrollment off holds task steps. Holds back off and end after seven days.
- Missed calls. A known caller's missed-call task goes to the contact's own agent. A callback whose call was later proven answered cannot be claimed. A contact's details in a callback are hidden from people who cannot see that contact.
- Sign-in. A super admin session the server cannot verify cannot claim callbacks or confirm issuance, and is told to sign in again.
- Builder. A reopened draft waits for its current record, unsaved changes are protected on every way out, and Save & review saves an incomplete draft and says so. A step's name and description stay within their limits as they are typed.

The rollback file no longer drops triggers, because on Supabase that locks the sign-in and storage tables. It judges each version once from stored data, and holds its locks on runs and workflows only for the moment before it commits. It stops itself on a refusal even without psql's flags. Three guards keep anything that needs V2 from starting again, and each refusal says what the author can do. The release plan now covers migration locks, open callbacks, and turning the worker schedule off after a database rollback.

A new browser check, `v2-crm.mjs`, opens the CRM screens V2 changed at 1440 and 375 px in both themes. Insert field is checked by touch. The contact screen is a fixed desktop layout everywhere, which V2 did not change. On a phone its policies column is off screen, so Confirm issuance cannot be reached there; this is recorded as inherited.

A last review checked all 27 committed screenshots against the design standard. It found capture problems in the harness, now fixed: dark screenshots taken mid theme-switch, buttons captured in their hover colour, and an Inbounds capture cut at both edges. It also found ten small issues in screens this branch adds or changes, all fixed. The status panel names its switches as the agency's again, the Canvas/List toggle marks the open view, and review badges keep their shape. A task's type and a callback's state use the shared badges. A callback row stacks on a phone, and the list says it covers missed calls to any agency number. A second check of the regenerated screenshots found three more small issues, also fixed: Automation activity's times now use the agency's format, Step details lines up with the rest of the step settings, and a wrapped run rule label has line spacing. Screens taller than the window are now captured whole. A third check found the publish review's button flush against the bottom of the page, now padded, and two captures taken slightly scrolled, now retaken. The inherited issues the two checks found are recorded in the context snapshot.

The builder mode passed at the final code in 389 s, including a new case for workflow A as the request words it: a lead added to a selected campaign gets a call task due in five minutes, and the same event replayed creates one task. The backend-first mode passed in 126 s at `d40f552`, whose application code is the same, and the release mode in 135 s at `d6be5cc`, before the second and third screenshot reviews, which changed only Automation activity's time format, three styling details and how screenshots are taken. All 14 native SQL suites passed inside those runs. At `d40f552` root TypeScript and the production build passed, app TypeScript diagnostics stayed at 78 with zero new, ESLint found 0 errors, and the Vitest suites for workflows, settings and contacts passed with only an inherited failure. The full Vitest suite last passed locally at `28394a2`, 7,410 tests with the nine failing files failing identically on the base; GitHub Actions runs it against the base on every push and passed all 18 jobs at `0bc4dd8`. Deno passed 67 tests at `28394a2` and the 38 Automations tests again at `d6be5cc`. With 100,000 unfinished runs the rollback took about 1 second. Every provider was an in-memory transport.

Execution still needs its own approvals: a worker release, an owned schedule, the receipt endpoint, a verified email sender, recipient eligibility evidence, enrollment and message delivery. The complete production schema was not rehearsed.

[Context snapshot](docs/plans/automations-v2/context-snapshot.md) · [Release and rollback plan](docs/plans/automations-v2/release-plan.md) · [Screenshots](docs/plans/automations-v2/evidence/)

## November 22, 2026 — Automations V2 built and verified locally; nothing released

Automations V2 is ready for review as [draft pull request 536](https://github.com/cgarness/agentflow-life-insure/pull/536), from `claude/cool-maxwell-15hyq7` into `feat/self-service-automations`. No production migration, Edge function, Vercel deployment, release control or schedule was changed. Production was read only: the ledger still holds 395 entries ending `20261122001044`, one agency sees the builder, and no agency is enrolling or delivering.

The builder opens on a blank unsaved canvas with Canvas and List views on desktop and a timeline on phones. Saving is three separate actions: Save draft, Save & review, Publish version. Messages are written directly, with Use saved message and Insert field as helpers. The server now decides each text's consent requirement at publish. Every step can carry an optional name and description, and a run shows the name from the version it executed.

Six new triggers, a Create task action and an appointment wait build five workflows: new lead callback, no-answer follow-up, appointment reminders and no-show recovery, missed inbound callback, and policy follow-through. Contact tasks show a real due time, Inbounds lists claimable callbacks, and each policy has Confirm issuance. Nothing dials automatically. `TwilioContext.tsx` and `DialerPage.tsx` are unchanged.

Seven migrations (`20261122100000` through `20261122100600`) and one guarded, data-preserving rollback file are prepared and unapplied. Two new public tables, `inbound_callbacks` and `policy_issuance_confirmations`, need their access rules approved. A stale save, publish or session change now answers HTTP 409; before, the request never answered.

The three harness modes passed from scratch: builder, release, and a new backend-first mode. In that mode the first release's own acceptance script passed unchanged on the V2 database with its own frontend and worker, and the rollback was checked from the first-release frontend. Root TypeScript and the production build passed. App TypeScript diagnostics stayed at 78 with zero new. Vitest passed 7,381 tests; the nine failing files fail identically on the base. Deno passed 63 tests. All 14 native SQL suites passed. Every provider was an in-memory transport.

Execution still needs its own approvals: a worker release, an owned schedule, the receipt endpoint, a verified email sender, recipient eligibility evidence, enrollment and message delivery. The complete production schema was not rehearsed.

[Context snapshot](docs/plans/automations-v2/context-snapshot.md) · [Release and rollback plan](docs/plans/automations-v2/release-plan.md) · [Screenshots](docs/plans/automations-v2/evidence/)

## November 21, 2026 — CG Financial pilot browser check and production readback

Chris confirmed that Back returned him to the empty Automations list. An aggregate database check confirmed a fresh CG Financial session after the visibility cutoff. At 8:44 p.m. PST, both production domains still served `666387b06236281a1e61b1d0fc765284bc63cd99` on `dpl_BD2R2C2bBUWc1aiW3Zu6gRXvKGR7`.

The installation and first-visibility audits each counted zero workflow definitions. The post-Back audit found one at CG Financial, created at 8:42 p.m. PST after the release window. It was an unpublished, first-revision draft with a name and connected blocks. The other ten measures were zero. CG Financial was the only visible agency. Enrollment and dispatch were off everywhere.

Chris confirmed he created the draft while testing and was unaware it had been saved. Installation met its empty-state check. His draft accounts for the one definition in the post-Back audit and was preserved. In an isolated rerun on the shipped SHA, Create → Choose trigger → Back returned to the list with zero calls to the mocked save API. All nine tests passed.

[Production counts and release evidence](docs/plans/2026-11-21-automations/context-snapshot.md)

## November 21, 2026 — Approved single-agency builder pilot window

Chris approved frontend `666387b06236281a1e61b1d0fc765284bc63cd99`, the four migrations and shared grants from release packet `f94ff6c09a9af2a83e5f2eca721b257a21285e07`, and show/hide for agency `a0000000-0000-0000-0000-000000000001`. The authorized window is November 21, 4:00–5:00 p.m. PST (November 22, 00:00–01:00 UTC). Chris confirmed that the Supabase dashboard for `jncvvsvckxhqgqvkppmj` showed a restorable physical backup dated November 21 at 10:25:41 UTC. The scoped full-schema waiver and the separate hold on live execution still apply.

At 4:00 p.m. PST both primary aliases served deployment `dpl_4ep4y3sDxcb4kuUpEqgey9fX9ZNU`, source `b1a1d31f4330c750af73b2817f40b5234ab96ad1`. The production ledger held 391 entries through `20261121045526`. All four pilot entries, the new run and message tables, and the channel attribution columns were absent. Global workflow, active workflow, legacy run and legacy step counts were each zero. The four migration hashes matched the packet on the clean release checkout. The 3:45 p.m. security advisor check matched the 317 baseline findings by identity.

The official Vercel CLI staged the approved SHA with `--skip-domain`. Vercel marked `dpl_BD2R2C2bBUWc1aiW3Zu6gRXvKGR7` READY and recorded the exact Git commit. Both primary domains served that deployment after promotion. The production source-file listing matched the checkout for all 3,588 uploaded files. Another read before the first migration found the same four zero counts and ledger.

The four migrations brought the ledger to 395 entries. Each installed statement matched its approved SHA-256. Before first visibility, the production audit counted zero across all eleven workflow, execution and message measures, zero activation intervals and zero events. All three release controls were off globally. The grant audit matched 25 tables and 28 function signatures. The installed workflow grants and Settings routing changes also apply outside the pilot.

The managed advisor identified 18 new informational findings on restricted tables and 15 warnings on approved authenticated RPCs. Four previous warnings resolved, with zero new errors. All four builder RPC names and two legacy controls were present in the live API cache. At 4:12:59 p.m. PST the reviewed show operation sealed the fresh-sign-in cutoff. Its independent readback counted one visible agency, CG Financial, and zero agencies enrolling or dispatching. All eleven counts remained zero. The post-Back audit appears above.

[Builder-only release packet](docs/plans/2026-11-21-automations/builder-only-release.md)

## November 21, 2026 — Automations pilot candidate corrected for the live contact and dialer release

Draft PR #534 now includes the named From production frontend at `b1a1d31f4330c750af73b2817f40b5234ab96ad1` and its documentation closeout. Proposed frontend `666387b06236281a1e61b1d0fc765284bc63cd99` preserves the live phone paths. The contact screen adds its gated Automation Activity section. All four feature migrations and both operator files retain the original reviewed hashes.

A fresh authorized user in the isolated pilot saw one Create automation action, opened an unnamed, empty canvas and left via Back. The second agency was hidden. Both execution switches were off globally and all eleven database counts were zero before and after. Both the native builder and cutover runs passed, including server-enforced View As, stable legacy graph history, synthetic authoring/receipts and hide rollback. Root TypeScript and Vite passed, with the same 78 app TypeScript diagnostics on base and candidate. The full Vitest run retained one known voicemail-retention assertion failure after native subprocess reruns. The focused phone and CRM suites passed. All 15 GitHub Actions workflows and their 33 jobs passed on the proposed immutable frontend; Supabase Preview was skipped.

Chris waived the complete-schema rehearsal gap solely for the builder-only pilot at `a0000000-0000-0000-0000-000000000001`. Read-only production preflight found zero workflows, active workflows, legacy runs and legacy steps and none of the four candidate migrations. The approval package names the primary frontend predecessor, verified artifacts, proposed Pacific window, installation-wide Settings/grants effect and hide procedure. Live execution remains gated. Production deployment, migration receipts, agency visibility and live signed-in verification remain pending explicit approval and a protected primary-project staging identity.

[Builder-only release packet](docs/plans/2026-11-21-automations/builder-only-release.md) · [Context snapshot](docs/plans/2026-11-21-automations/context-snapshot.md)

## November 21, 2026 — Contact From number names released on fflagent.com

Chris approved the primary AgentFlow frontend release of `b1a1d31f4330c750af73b2817f40b5234ab96ad1` from PR #535. Vercel marked deployment `dpl_4ep4y3sDxcb4kuUpEqgey9fX9ZNU` ready at 12:57 PM Pacific. Both `fflagent.com` and `www.fflagent.com` resolved to this deployment. The live contacts page and its JavaScript bundle `/assets/index-CkKQiRdM.js` returned HTTP 200.

On a signed-in test contact, the From dropdown contained 22 choices. **Denver, CO** appeared next to its formatted phone number. Opening and closing the list kept the same sender. Choosing Denver opened the confirmation with that same phone number and the permanent-assignment checkbox clear. Cancel restored the original selection. Verification ended there without placing a call, sending a text or saving an assignment.

All eight GitHub Actions workflows passed on the released commit. The two runtime files were `src/components/contacts/FullScreenContactView.tsx` and `src/components/contacts/ContactFromNumberControl.tsx`. This release required only a frontend deployment. This closeout updates `WORK_LOG.md` and `implementation_plan.md`. The primary release and live verification are complete. The previous primary deployment was `dpl_Ces2SKbmdQrjHJ3XyYwopGZebt7U`.

---

## November 21, 2026 — Restore saved names in the contact From dropdown (review candidate)

Chris reported that the sticky-number selector hid names such as Denver, CO. The contact screen already requested friendly names, but the sticky path rendered only the formatted phone number. A read-only count confirmed all 22 active numbers in Chris's agency had saved names. The page now shows the agency's label beside the formatted number in the selected value and the list. Blank or unmatched names fall back to the formatted sender number.

The existing phone inventory read now includes row ID and organization. The selector uses a matching agency row ID and normalized number for display. Its underlying option values and eligible choices still come from the contact-number model. The inventory is scoped to the contact, actor, viewer and organization, including empty responses. The native control has more room for the name. The legacy dropdown continues to use phone numbers as its option values.

Verification covered both selection modes, blank and missing names, equal digits on a different row, a saved number absent from the options, late inventory across agency switches, and call and SMS sender identity. Three label assertions failed on the previous implementation. The corrected candidate passed 302 tests across 20 files. All 298 corresponding tests passed on the base. Root TypeScript, scoped ESLint, the Vite build and the whitespace check passed. The separate application type-check produced the same 78 existing diagnostics on base and candidate.

Four Chromium scenarios passed with synthetic inventory. The full contact screen showed the complete label on light and dark desktop layouts and in legacy mode. The isolated selector also fit at 390 pixels. Keyboard selection, cancellation and temporary confirmation preserved the expected number. The browser recorded zero external requests and zero page errors.

The first PR run exposed two expectations that predated the live selector. The SMS browser fixture now supplies a synthetic labeled inventory row and eligible option. Its ready-contact assertion verifies that the correct labeled ID is selected, Send is actionable and no request is dispatched. The Conversations readiness assertion and both negative controls remain in the same test. The dialer byte-hash check now pins the approved primary `553f89d` source. Live, PR base and label candidate all have the same `TwilioContext.tsx` blob `be0964b2753b03cd3985ce58f7d50aadcd93ccf0`. The 23 contact integration tests and four dialer-boundary tests passed together after this test-only update.

The two runtime files are `src/components/contacts/FullScreenContactView.tsx` and `src/components/contacts/ContactFromNumberControl.tsx`. Verification changes are in `src/components/contacts/__tests__/fullScreenContactViewFromNumber.test.tsx`, `scripts/tests/sms-responsiveness/stubs/supabase.ts`, `scripts/tests/sms-responsiveness/verify-number-preview.mjs` and `src/pages/__tests__/dialerPageReportsV2Exceptions.test.ts`. Documentation changed in `implementation_plan.md` and this log. The candidate is based on `f459ae7` on the PR #531 branch. The primary frontend release awaits Chris's approval. This change requires no migrations.

---

## November 21, 2026 — Simplified contact FROM released on primary AgentFlow

Chris approved exact frontend commit `553f89d3a647770a6c722e4ae4ba89b15b2a3b09`. Primary production deployment `dpl_Ces2SKbmdQrjHJ3XyYwopGZebt7U` became READY at **10:53:12 AM Pacific** with no alias error; both `fflagent.com` and `www.fflagent.com` point to it. The connected Git build used the approved source and existing primary configuration. Complete source/tree preflight preserved all backend, dependency, configuration, workflow and automatic number setup files. Main remains unmerged.

Assigned Number now presents the saved default without the phone icon, routine channel caption or separate Change action. FROM is the active number for both calls and texts. Selecting an alternate opens the compact confirmation with Make this the assigned number unchecked. Unchecked confirmation is temporary for the contact visit; checked confirmation uses existing permanent-both authorization. The exact expected caller and immutable SMS request protections remain.

Live verification: build completion and READY/source/primary-domain readbacks pass. Public HTML and `/assets/index-gu6ID7rJ.js` return HTTP 200; the emitted asset contains the new confirmation and caller guard plus retained automatic phone setup markers. The signed-in synthetic contact shows the new saved field and matching FROM. Selecting another number opened the expected unchecked confirmation; Cancel restored the prior choice. No Call, Send, Use number or permanent assignment action was submitted. Captured error entries were browser-extension metadata errors, not AgentFlow errors. No production media/delivery test is claimed.

Retained isolated verification: 235 focused tests and ten grouped browser scenarios pass; zero isolated browser page errors or external requests. Root TypeScript, scoped lint and Vite build pass. Application TypeScript retains the exact same 78 diagnostic messages after source-position normalization. Full-contact phone-width clipping is inherited and remains out of scope. Exact-head hosted workflow lookup returned no runs; no CI-green claim is made.

Files in this release closeout: root `implementation_plan.md`, `WORK_LOG.md`, focused `docs/plans/2026-11-21-contact-from-dropdown/implementation_plan.md`, and new `production-release.md` in that folder. Runtime source remains the approved pin; the later closeout commit is documentation only. No migration, Supabase mutation, Edge deployment, sticky-mode/assignment/number/provider change, real call/text, main merge or secondary-project operation occurred. Backend advisors were not required for this frontend-only release. No rollback was needed; the previous primary deployment `dpl_5J1GgpEXDLdY1n4Pu3qQy2G2HNf4` remains the recorded recovery target. PR #531 remains draft and unmerged. Next: refresh the full contact view; no release blocker remains for this change.

---

## November 21, 2026 — Contact FROM dropdown simplified (verified candidate)

Chris approved the simpler shared FROM flow and removal of the phone icon. Assigned Number now shows saved identity without an icon, routine Calls & texts caption or separate Change button. The header FROM drives both calls and texts. Selecting an alternate opens one compact confirmation with an unchecked Make this the assigned number checkbox; confirming never starts communication. An unchecked choice lasts for the current contact visit. A checked choice uses the existing server-authorized permanent-both operation; failures preserve the prior selection and saved identity.

The active choice is scoped to contact/type/phone, real actor, organization, View As and visit, including late A → B → A responses. It never writes the global caller preference. Ordinary first actions remain eligible to found identities; explicit temporary actions carry the existing override IDs. Quick-call/Floating Dialer preserve the expected caller, and TwilioContext rejects a different server-bound caller before call-row creation or device.connect. The real pending SMS store retains unresolved snapshots when FROM changes. Existing telephony, permissions, cap, readiness and no-fallback protections remain.

Base is verified PR #531 head `8782695928e19991a82349faa441a81cb57e2152`, whose runtime matches current primary production `eaf83fa9fb946bec94a3f6c646ae8aaeb17fd68b`. All 3,479 tracked files matched the complete remote tree before edits. Read-only primary catalog review confirmed 16 backend function bodies match source; no backend changes are needed. Independent review caught and closed absent-preview fallback, stale temporary readiness and overbroad per-channel review blocking. Final review is clear.

Runtime files: `FullScreenContactView.tsx`, `ContactNumberControl.tsx`, new `ContactFromNumberControl.tsx`, new `useContactFromNumber.ts`, new `contact-from-number.ts`, `useContactNumberAffinity.ts`, `number-affinity.ts`, `quick-call.ts`, new `useQuickCallNumberSelection.ts`, `FloatingDialer.tsx`, and `TwilioContext.tsx`. Seven test files and five documentation files complete the 23-path manifest in `docs/plans/2026-11-21-contact-from-dropdown/implementation_plan.md`. No dependency, lockfile, backend or workflow changes; automatic phone setup and unrelated work are preserved.

Verification: 235 focused candidate tests pass, including real screen/hooks/sender/pending-store integration, mounted Floating/TwilioProvider guards and retained SMS behavior; all 163 corresponding pre-existing tests pass on the exact base. Root TypeScript and Vite build pass. App TypeScript retains the same 78 diagnostic messages after source-position normalization. Scoped lint has zero errors/new warnings, seven inherited warnings versus eight on base. Ten grouped isolated browser scenarios pass with zero page errors; the narrow Escape-focus timing check waits for Radix's close callback. Light/dark layout, exact sender selection, confirmation/cancellation, permanent success/refusal, split identities, unreadiness, keyboard and narrow controls are covered. The full contact page's inherited phone-width clipping remains outside scope. No real call/text was made.

Migrations/deployments: none. The next step is exact publication to the existing draft PR with expected-head protection and primary-only frontend release approval. Do not merge main, touch the secondary project, mutate Supabase, change provider/numbers or deploy a synthetic local bundle. Source, verification and the release boundary are in the focused plan and `verification.md`.

---

## November 21, 2026 — Assigned Number UI released on primary AgentFlow

Chris approved exact frontend commit `eaf83fa9fb946bec94a3f6c646ae8aaeb17fd68b`. At 9:35:23 AM Pacific, primary deployment `dpl_5J1GgpEXDLdY1n4Pu3qQy2G2HNf4` became READY; both `fflagent.com` and `www.fflagent.com` resolve to it with no alias error. It was built from the connected Git repository using the existing production configuration. The prior primary deployment was `dpl_Ew8mAsZojSs5MbbTAJd8etB1okCE` at `7914faefc750aaf38d3659a71d9a01b3298f9107`. Fresh complete-tree comparison found only the two approved TSX presentation changes and four documentation changes, preserving automatic phone setup and every other runtime file.

The signed-in production contact screen was inspected read-only: Assigned Number and Change appear in left details, the existing synthetic contact displays Not assigned, and the old Calls / Texts strip above the composer is absent. The served HTML and JavaScript returned HTTP 200; the actual bundle contains Assigned Number, This text only, the details mount and retained automatic setup markers. Vercel source-file retrieval returned 404, so source identity is established by the verified Git tree/blobs and deployment SHA, with independent served-asset evidence. No deployed-source byte comparison is claimed. The production build passed with its existing chunk-size warning.

Verification before release: root TypeScript, scoped lint, 51 existing full-contact tests, Vite build and 23 isolated browser checks passed. Application TypeScript retains the same 78 diagnostics as the exact base, byte for byte. Whole-contact mobile clipping remains an inherited limitation; the new field and Change dialog fit 375 px in isolated checks. No new broad regression or mobile acceptance claim is made.

Runtime files: `src/components/contacts/ContactNumberControl.tsx` and `src/components/contacts/FullScreenContactView.tsx`. This closeout changes only root/focused implementation plans, this Work Log and `docs/plans/2026-11-21-assigned-number-ui/production-release.md`. No Supabase operation, migration, Edge deployment, mode/assignment/number/provider change, real call/text, main merge or secondary-project operation occurred. No rollback was needed. PR #531 remains draft and unmerged. Next: Chris can refresh the contact screen to see the new layout; no release blocker remains for this UI change.

---

## November 21, 2026 — Assigned Number moved into contact details (candidate)

Chris requested an Assigned Number field in the left contact details with emphasis similar to Assigned Agent, and removal of the Calls / Texts strip above the full-contact message composer. The field now uses a muted full-width treatment, formatted number and the existing Change action. Matching voice/text assignments appear once; differing channels retain separate values. Unassigned, pending and review states stay explicit, unavailable assigned numbers stay visible, and a one-text choice remains labeled This text only with Clear.

The source is based on PR #531 head `1536db4d957f256b5706d948545409cac2e1cfe1`, whose runtime exactly matches production `7914faefc750aaf38d3659a71d9a01b3298f9107`; automatic number setup is preserved. Only ContactNumberControl and the placement in FullScreenContactView change at runtime. The same parent affinity hook, Change dialog, send guards, pending store and call callbacks remain. Conversations and the main Dialer retain their existing presentation. An independent review caught that unresolved previews can contain cross-channel candidates; the field no longer presents those as saved assignments, and the rule is documented.

Files: `src/components/contacts/ContactNumberControl.tsx`, `src/components/contacts/FullScreenContactView.tsx`, root and focused implementation plans, `AGENT_RULES.md`, this log. Final root TypeScript, scoped lint, 51 existing full-contact tests and production build pass. App TypeScript matches all 78 inherited diagnostics exactly. All 23 isolated browser checks pass with zero page errors, covering light/dark desktop placement, number states, temporary choices, Change and focus restoration; two are base desktop comparisons. The real field and settled Change dialog fit 375 px in both themes. The full contact screen's inherited three-column phone-width clipping remains on base and candidate and is not passed mobile acceptance. No backend source, dependency or lockfile changes. The disposable browser sandbox and local test server are stopped.

Migrations/deployments: none. No main merge, secondary-project work, provider change or real call/text. The primary-only frontend release remains a separate exact approval. Next: publish only these six paths to the existing draft branch with expected-head protection and provide the release pin. Build production from the exact source using primary project settings; local bundles contain synthetic verification configuration. See `docs/plans/2026-11-21-assigned-number-ui/implementation_plan.md`.

---

## November 21, 2026 — PR #534 builder visibility rehearsal

The release application at `2631ea7fd7ae8a53a273b4302c3e7672887474fa` shows separate enrollment and provider dispatch settings in publish review, confirmation and workflow status. Publication requires the reviewed setting pair. A change during review aborts the transaction. First visibility seals the trusted session cutoff. A pre-cutover session must sign in again for Automations, including after refresh or a role change. Its ordinary CRM access and human Conversations history remain available.

The isolated PostgreSQL 17 rehearsal starts with a populated legacy graph and execution history and switches from the deployed frontend to the new one with real sessions open. A separate catalog inspection found 24 differences between the historical prerequisite fixture and the current production schema families. The full-copy rehearsal requires the reviewed native schema-only archive. Production builder visibility is on hold pending that proof. Live execution also needs an attributable scheduler with a measured cadence and integrations that supply and refresh verified recipient facts, time zones, sender identities and reply-feed health. The isolated prep and draft PR are the only release actions in this entry.

[Builder-only artifact manifest, verification and rollback](docs/plans/2026-11-21-automations/builder-only-release.md) · [Live execution decision](docs/plans/2026-11-21-automations/live-execution-decision.md) · [Full schema source and reproduction](docs/plans/2026-11-21-automations/schema-only-rehearsal.md)

## November 21, 2026 — Self-service Automations · isolated review candidate

Chris approved isolated Milestones 1–4, including scoped migration and RLS testing. The feature branch starts at `1536db4d957f256b5706d948545409cac2e1cfe1`. Its first commit prepends the approved plan. The builder uses the existing workflow IDs and canvas, a local blank graph, explicit draft saves, versioned publication, organization-scoped event intake and a worker-only ledger. Server-owned View As sessions fence Automations writes and bind activity reads to the effective viewer. Four candidate migrations are local. The release packet records verification, rollout controls, prerequisites, outstanding operational checks and data-preserving rollback.

The candidate installs zero presets and ships all three release controls disabled. Production catalog inspection preceded this build. External scheduling remains unconfirmed. No live customer communication, production SQL, Edge deployment, Vercel release or merge was part of this work. See `docs/plans/2026-11-21-automations/context-snapshot.md` for the review evidence.

## November 20, 2026 — Standing design reference for CRM builds

Saved the AgentFlow v1 written standard and visual palette under `docs/design/`. Root `AGENTS.md` directs coding agents to the standard for signed-in CRM interface work, `CLAUDE.md` imports those instructions, and the existing component standards in `AGENT_RULES.md` link to the same document. Verified the instruction paths and three-page visual reference. Scope is repository documentation.

## November 20, 2026 — Automatic setup for purchased agency numbers is live

At 8:55 PM Pacific, AgentFlow enabled background Trust Hub linking and eligible SMS registration for new agency number purchases. PR #532 passed all eight GitHub Actions workflows. Its approved candidate `7914faefc750aaf38d3659a71d9a01b3298f9107` and the release-branch merge `c862233d949deaa2a4888d4654f136e42df693d4` have identical file contents.

Production recorded the following migrations. The SHA-256 of each recorded SQL statement matched the approved source. The database contained 391 migration records after activation. When reconciling migration history, use these mappings and skip reapplying the SQL.

| Source migration | Hosted version | Approved SHA-256 |
|---|---|---|
| `20261121040200_phone_number_setup` | `20261121045201` | `bd40985108364270fc8763c0dd5ab0d2632b69097fdc43870e6fbe69b472055f` |
| `20261121040202_phone_number_setup_sms_intent` | `20261121045212` | `b38b37010f130c8c954739d855c5cf79b76d460b1637956c1617856feaceafc3` |
| `20261121040203_enable_phone_number_setup` | `20261121045526` | `d3b0f68f007ea90d1aa2426a93ee5d15c5ba18c2a1fcf6f7e85f627391a1e817` |

All seven Edge Functions reported ACTIVE with their prior gateway JWT settings. The deployed versions were `twilio-sms` v63, `workflow-executor` v52, `sms-consent-worker` v28, `clearpath-lead-alert` v26, `a2p-registration` v26, `twilio-trust-hub` v61 and `a2p-reconcile` v26. Readback verified all 95 executable modules. The provider removed a type-only module from two bundles. At 8:54 PM Pacific, the regular reconciliation job returned HTTP 200 with zero setup jobs processed or retried. At 8:56:01 PM Pacific, after activation, the scheduled run again returned HTTP 200 with zero failures and zero jobs processed, retrying or superseded.

Vercel production deployment `dpl_Ew8mAsZojSs5MbbTAJd8etB1okCE` reported READY at the approved candidate. Both `www.fflagent.com` and `fflagent.com` pointed to it. The production Settings shell and JavaScript returned HTTP 200, and the deployed bundle contained the setup status, retry and SMS-ready UI. The production frontend is ahead of `main`. Future production deployments from `main` must carry both this release and its sticky-number prerequisites.

At cutover the new-purchase trigger was enabled (`O`), the queue held zero jobs, and existing numbers received no backfill. CG Financial's brand was approved and its campaign verified. All 22 active numbers remained registered, in the sender pool and selected for texting. Security advisors added two informational notices for RLS with no policy and two warnings for scoped functions callable by signed-in users. Direct client table access was absent, and the error count did not increase.

The next legitimate purchase provides the first live end-to-end check of agency ownership, automatic linking, registration and the final SMS status. Release verification used read-only production checks and did not purchase a number or send a text. This closeout changes only `WORK_LOG.md`.

---

## November 20, 2026 — Automatic setup for agency phone numbers (review branch)

The first hosted phone check passed its database, Edge, TypeScript and build stages. Its Playwright install stopped before browser launch because the new default Ubuntu 26.04 image is unsupported by the pinned Playwright 1.56.1. The browser job now uses Ubuntu 24.04, matching the existing UV browser job. The same desktop/mobile checks passed locally on Chromium.

Chris authorized the implementation after reviewing the purchase and A2P findings. A completed agency purchase can now record independently leased Trust Hub and SMS jobs. The scheduled reconciler can handle provider approval, existing membership, retry and review after the browser closes. US local senders use the agency's verified brand, campaign, Messaging Service and signed number registration. A provider-specific SMS write intent prevents duplicate submissions on ambiguous responses; the job never re-enters the purchase path. The approved agency SMS policy enrolls an eligible sender once, preserving subsequent admin changes. Phone Numbers shows voice and SMS status independently and supports scoped setup retries. Toll-free messaging uses its separate verification policy.

Files touched include the numbered setup migrations, isolated SQL fixture and native runner, A2P sender/attachment helpers, Trust Hub provisioning, the existing reconcile worker, manual/workflow sender selection, Phone Numbers UI, browser/component tests, phone-number CI, project rules and plans. See [the implementation plan](docs/plans/2026-11-20-automatic-phone-number-setup/implementation_plan.md) for the user flow, verification and release sequence.

Read-only production inspection confirmed the existing minute scheduler, CG Financial's approved brand and campaign, 22 active registered numbers, sticky-specific deployed dispatch logic, and a provider identifier shared across distinct Messaging Services. Tests exercise native purchase contention, per-agency setup isolation, signed registration and membership order, subsequent admin removal, provider failures, preserved sticky paths, and desktop/mobile behavior with synthetic data. This entry records branch implementation only. Compatibility migrations, trigger activation, Edge deployments, frontend production release and any real purchase remain separately gated.

---

## November 20, 2026 Pacific — manual-dial sticky guard corrected and installed

- Authority: Chris approved the exact Revision 2 one-function manual-dial hotfix. Applied to primary AGENTFLOW CRM as `20261120230232_sticky_unsaved_reconciled_call` at 3:02:32 PM Pacific; history is 388 records. Voice/SMS stay enforced for Chris's agency and off for the other five.
- Cause/change: the original unsaved-call guard rejected reconciled empty history and established pins without a saved contact, producing a misleading refresh toast. Replace only its history/channel-state predicate in private.affinity_voice_scope. Existing authorization/admission now reuse unsaved-number pins; saved/hidden contacts, review/reservations, DNC, campaign, actor, ownership/readiness, binding and telemetry checks remain. The cap correction is unchanged.
- Verification: 38 focused corrected checks, 66 existing native, 20 cap and eight release/rollback checks pass on PostgreSQL17.6 managed NOSUPERUSER, including actual unsaved callback/provider evidence -> recovery -> pinned repeat admission. Installed and earlier local candidate failures reproduced; that first candidate was never deployed. Independent SQL review passes; exact nine function records, three NOT NULL/ten CHECK constraints and 21 populated tables verified; disposable sandbox stopped. JS syntax and pinned TypeScript5.8.3 root check pass; prior full-app/mobile limitations remain.
- Live readback: exact stored SQL and all nine postimages match, exact mode/settings/enforcement fingerprints unchanged, history advances once. Fresh advisors have zero added/resolved findings; the two existing public-RLS ERROR findings remain separate work. No real call/text or provider request initiated by this release.
- Files: new migration20261120230232 and guarded rollback; scripts/sticky-numbers/manual-dial-tests.mjs; focused manual-dial-hotfix-2026-11-20.md; focused plan and this log. CLI source20261120224127 was renamed to the recorded execution identity with identical bytes. ForwardSHA2563e2045e812bd36b80b07143077a2564f9a3ecbd185ddb06d2f8c7520e7060f6b; inverseSHA256ace9014fc6e785eaf5e13fe3f584c8f8cba8f260c2567651dac681dd01f1220c.
- Scope/next: exact six-file publication to existing draftPR531 with expected-head protection; no main merge, secondary operation, frontend/Edge redeployment, seed, mode/number/provider change or customer-data repair. Existing frontend can retry immediately. Chris/agent owns real-call acceptance.

## November 20, 2026 Pacific — sticky pinned voice cap corrected and installed

- Authority: Chris requested “Ok correct the cap behavior and then I will run tests.” Applied only the approved database correction to primary AGENTFLOW CRM at 11:31:09 AM Pacific; voice/SMS modes remain enforced for Chris's agency and off for the other five.
- Change: add private STABLE invoker helper `affinity_voice_number`; one callsite substitution each in affinity_view, authorize_contact_call and admit_twilio_outbound. Exact established voice/SMS-fallback pins ignore only daily_limit. Strict rotation/SMS readiness, all original admission, DNC/ownership/group/binding/telemetry checks remain. Actual frontend campaign pool already retains pinned numbers at cap; no frontend/Edge change.
- Verification: old release reproduces six failures; corrected cap20/20, existing native66/66, release/rollback5/5 on PostgreSQL17.6 managed NOSUPERUSER role. Rollback/replay preserves exact 21-table contents. Root tsc5.8.3 and JS syntax pass; existing app/mobile limitations retained. Independent exact-SQL forward/inverse review passes. Disposable sandbox stopped.
- Production: new history387/head20261120193109; nine expected function hash/security records and stored SQL bytes match. Fresh pre/post modes, 3,183 assignments/events, 2 established SMS/44 review/3,137 unassigned, 76 messages/18 dispatches/four existing bindings match. No real communication initiated here. Advisors add no findings; existing2securityERROR retained, one unused-index INFO resolved.
- Files: root/focused plans; AGENT_RULES pool/cap invariant; this log; focused ACCEPTANCE_TRACKER, verification, release-approval, new cap-correction-2026-11-20.md; new scripts/sticky-numbers/cap-tests.mjs; new migration20261120193109_sticky_pinned_voice_cap.sql and guarded rollback. CLI initial version20261120192402 renamed to the applied version with identical bytes.
- Hashes: forward13,897bytes/SHA2566e88a3472e554ff38c98daa254bea4744dac98a7be82c637b43b6182de2a1bd4; inverse14,589bytes/SHA2569e5b46e296cd0f47f53f0bd6d57c6f899a856e23db42f3593ab1e90399271803. Existing migrations untouched.
- Exclusions/next: no main merge, secondary change, provider/number change, assignment reset, reseed or runtime deployment. Publish these exact files to existing draftPR531 with expected-head protection. Chris can refresh and run real-call/text acceptance; historical review resolution remains deliberate and separate.

## November 20, 2026 Pacific — Sticky voice/SMS enabled for Chris's agency

- Authority/outcome: Chris instructed “Let’s enable the sticky behavior.” One guarded native transaction activated both channels at 11:01:17 AM Pacific (`2026-11-20T19:01:17.442423+00:00`) for Family First Life - Chris Garness, organization `a0000000-0000-0000-0000-000000000001`. All other five organizations remain off; no other-org affinities were created.
- Data: native dry run and seven bounded reconciliation pages agree on 3,183 endpoints: two established SMS identities, 44 needs-review, 3,137 unassigned. No historical voice identity or provider/binding proof was invented. All 22 agency numbers passed current database readiness checks. Applied the six settled disposition mappings and exactly two existing fixed ClearPath alert routes; intended-route/wrong-purpose/wrong-recipient checks pass without a send.
- Verification: post-UI readback retains the same modes/states/counts, 76 messages, 18 dispatches, zero call bindings/bound dispatches. Authenticated contact screen shows Calls/Texts/Change/Ready after reload; no Call/Send/Change/Save action. Nineteen preview RPC POSTs returned HTTP 200. No activation-turn console or real-media/delivery check is claimed. Advisors show no new findings; one unused-index INFO resolved, baseline errors/warnings retained.
- Files: root/focused implementation-plan prefixes, this newest-first log, focused release-approval prefix, new `production-activation-2026-11-20.md`, and applied operations receipt `supabase/ops/sticky_numbers_activate_cg_financial_20261120.sql` (25,396 bytes; SHA-256 `ba41c860604f745cb5c8be07d33ed9cf7396aac87979e360c33bf6262f07a8a1`). Runtime source and migration history unchanged: 386 records/head `20261120060345`; frontend `f49e55b` on READY primary deployment `dpl_56mpNPZEL3gNBBAqbHga3Es5Gq7f`; Edge 62/51/27/48/73, ClearPath 25.
- Limits: direct off-to-enforced passed the installed native gate; no idle shadow pass claimed. Installed voice daily caps still block at cap; none was at cap before activation. Prior verification/mobile limitations remain.
- Exclusions retained: no real communication, provider/number change, secondary work, main merge, runtime redeployment, schema change, consent/suppression change or resend. Prior all-off installation records below remain historical. Next: refresh normal-use tabs and resolve the 44 review endpoints deliberately; no automatic guessed sender. Protective rollback preserves identities with guard_only.

---

## Historical installation records

All older all-off checkpoints below are preserved as history and are superseded only for Chris's agency by its authorized November 20 activation. The other five organizations remain off. These older records do not authorize repeating completed installation or activation operations.

## November 20, 2026 Pacific — Sticky Contact Numbers installed on primary; inactive

- Status: the explicitly approved managed-role amendment and primary-only DB/Edge/frontend installation succeeded. Sticky voice/SMS remain off for all six organizations; no identity, disposition, reconciliation or internal-alert seed was run.
- Database: corrected installer SHA-256 `1d2d1a4d0a7872f6bc1e5c37e940fd37e8f4758c1ced56cda8df24017a9175b9` applied once. History is 386 records/head `20261120060345`; all five source records are exact and the prior 381-record history digest is unchanged. Production readbacks match 55 functions, 11 tables and one restricted role; approved postgres membership is present, temporary schema CREATE is revoked, and application roles cannot assume or directly execute the private helper.
- Edge: deployed and retrieved complete SMS v62, workflow v51, confirmation worker v27, SMS webhook v48 and inbound voice v73; all ACTIVE with `verify_jwt=false`. Every runtime source byte matches. Inbound provider bundling removed only the erased `_shared/a2p/types.ts` type-only dependency. ClearPath v25 is unchanged.
- Frontend: exact approved `f49e55b770b97155fac46f3e5eeae949ad9f3047` deployed directly to primary agentflow as `dpl_56mpNPZEL3gNBBAqbHga3Es5Gq7f`, READY. Both primary domains point to it and the apex-to-www redirect is preserved. No main merge; main remains `2129fa8`.
- Verification: drift/activity checks, exact DB/source/role/mode readbacks, every Edge closure/config readback, primary source/domain verification and authenticated read-only contact preview passed. No application console error; six unrelated extension metadata errors were observed. Advisors add zero ERROR; six intended authenticated-definer WARN, twelve new-role enumerations of pre-existing permissive-policy combinations, eleven private-RLS INFO and ten new unused-index INFO are documented. Existing baseline findings and inherited CI/mobile limitations remain.
- Files: only root/focused implementation plans, focused release-approval, new `production-installation-2026-11-20.md`, and this newest-first log entry. Runtime code and approved package bytes are unchanged. Production receipts/evidence are preserved in the November 20 closeout.
- Exclusions honored: no secondary inspection/change, seed, activation, number/provider change or real call/text. No broad migration push or historical replay.
- Final checkpoint: 18:38:51 UTC / 10:38 AM Pacific readback again passes every history/postimage/mode check; all eleven private feature tables are empty and classification/bound-dispatch counts are zero. During the authenticated preview window, 17 POST and one OPTIONS request to the read-only `preview_contact_numbers` RPC returned HTTP 200. Production verification is complete. Next: publish documentation/closeout and prepare an exact pilot scope; installation does not authorize activation.

## November 19, 2026 Pacific — Sticky installation rolled back; managed-role correction verified

- Approved production attempt: primary only, five migrations/five Edge packages/pinned frontend, all modes off. Fresh source/primary/six DB/six complete Edge preflights passed. Installer was attempted once and PostgreSQL42501 refused the first restricted-owner transfer. Verified atomic rollback:381 migrations/head20261113152433, no sticky role or objects. No Edge/frontend deployment, seed, activation, main merge, secondary/provider change or real communications.
- Cause: isolated superuser rehearsal missed production postgres NOSUPERUSER role-SET and target-schema-CREATE requirements.
- Isolated correction: three statements in the never-applied foundation, matching existing commission operator/writer migrations: scope membership to postgres, temporary private CREATE around OWNER transfer, immediate CREATE revoke. No application grants, owner changes or RLS bypass. Four later migration sources and all frontend/Edge runtime bytes unchanged. Pinned frontend remainsf49e55b.
- Verification: actual non-superuser postgres PostgreSQL17.11 reproduces old failure/rollback; corrected exact installer passes55function/11table/1role postimages, five history hashes,66 functional groups and7 atomic/replay cases. Scope has no final schema CREATE; clients have no scope membership/direct execution; postgres wrappers work. No ineffective-REVOKE warnings. Zero mode/enforcement/assignment/event rows.
- Files: foundation migration; new local-only scripts/sticky-numbers/managed-role-rehearsal.mjs; AGENT_RULES managed-role invariant; root/focused plans; this log; focused production-installation/release-approval/verification/ACCEPTANCE_TRACKER/candidate-manifest. Original frozen release artifact remains preserved.
- Revised installer:191807bytes SHA2561d2d1a4d0a7872f6bc1e5c37e940fd37e8f4758c1ced56cda8df24017a9175b9. Foundation:18474bytes SHA2563730a454e79acd793324ba1cc08e3a8a0d05f270b5b0af399f9842675937ed4c. Postimages unchanged.
- Next: publish verified amendment on existing draftPR531 and request only the changed installer/role-grant approval; prior primary Edge/frontend approval persists. Do not retry old installer or treat this correction as production-installed.

## November 19, 2026 Pacific — Sticky Contact Numbers permission correction; primary-only release

- Scope: Chris directed continuation on the primary `agentflow` project serving `fflagent.com`; the secondary Vercel project is outside this release and is not a gate. Existing implementation and draft-PR publication approval persist. Production installation, deployment, activation and main merge remain separately held.
- Changes: new CLI migration `20261120060345_sticky_contact_numbers_edit_permissions.sql` requires the existing type-specific Contacts edit permission for permanent changes/resets and every shared endpoint contact; preserves actor/org/ownership/hierarchy; rejects NULL/invalid channels and NULL/blank/out-of-range audit reasons. Only two function definitions are replaced; their owners, ACLs and security metadata remain unchanged. Four earlier migration sources and all frontend/Edge runtime code are unchanged.
- Verification: PostgreSQL17.11 baseline85 functions/45tables exact; both new defect checks fail the old4 migrations as expected; corrected full native suite66/66 (52 retained+14new). Five-migration transaction/history/security/replay rehearsal7/7; native postimages55functions/11tables/1role, only the two intended definition hashes differ. Root TypeScript, changed-test syntax/scoped ESLint and whitespace pass. Application TypeScript retains exactly the same78 base/previous-candidate diagnostics. Read-only Supabase Splinter delta:0new ERROR,6expected authenticated-definer WARN,11private-RLS INFO and12unused-index INFO on the fresh unexercised schema; existing2ERROR retained.
- Fresh read-only production checks: main2129fa8 and backend head20261113152433 unchanged,6DB preimages and6complete live Edge packages match; primary frontend uses the expected production Supabase project and public anon credential. Agency now has22/22active numbers registered/in pool/policy. No enrollment or membership work was performed by this task.
- Files: root/focused plans, AGENT_RULES, this log, focused permission-hardening/release-approval/verification/ACCEPTANCE_TRACKER/candidate-manifest; new migration; `scripts/sticky-numbers/database-tests.mjs`. Regenerated release/evidence artifacts and reproducible helpers are delivered separately. Historical release artifacts remain historical.
- Package: install.sql SHA256 `8fc2e2f9822829e55496570d0c1ade708a969e3937e4de73f153ad0bbcf35bfc`; expected-postimages SHA256 `663c58170e02358f2dd82c8bd39460b2fc88674aad11961703e567528f504814`. The prior four-migration install hash is superseded. All five migrations install with every sticky mode off; no recipient/disposition/allowlist seed is included.
- Migrations/deployments: isolated database only; no production SQL write, provider operation, settings change, real call/text, main merge or production deployment. Publish only existing draftPR531 with an expected-head check. The11hosted PR workflows will be checked against the final commit; they do not execute the66-group native suite.
- Next: finish exact-head hosted CI and deliver the concrete primary-only release approval packet. A later approved frontend release can target the primary project by exact Git SHA without merging main or releasing another project.

## November 14, 2026 Pacific — approved review publication

Chris approved the three exact preview pauses and one draft PR. Saved and reloaded: Preview Branch Tracking OFF on both agentflow Vercel projects; Supabase Automatic branching OFF, Deploy to production remains OFF, Supabase changes-only ON and branch limit3 retained. No credentials, production mappings, existing branches or protection settings changed. Main remains2129fa8; all78 frozen source files match. Publish only prereq/sticky-numbers-baseline-20261113, open one draft PR, inspect isolated CI. Production installation/merge/deployment, preview restoration, activation and real communication remain held. Documentation changes only: root/focused plans, WORK_LOG and focused release approval/publication record; source and migrations remain frozen.

## 2026-11-14 — Sticky Contact Numbers: read-only release preflight complete; publication held

- Changes: release-preflight report, approval packet and plans; no executable or migration bytes changed. All78 source-manifest files match the frozen candidate.
- Decisions: exact-base main remains2129fa8; preserve all other open work. Dashboard fallback identified the precise publication prerequisite: pause Preview Branch Tracking on both Vercel projects and Supabase Automatic branching before a draft PR. Those settings/publication are proposed, not authorized by Proceed to read-only checks.
- Verification: fresh85-function/45-table security/catalog and381-migration fingerprints match; all six complete live Edge packages match. Read17 open PR file lists and40 checked-in workflows. Both production Vercel deployments READY at2129fa8. Live advisors captured as inherited baseline, not a clean claim. Relation sizes/activity reviewed; retain3s lock/60s statement guards and recheck at an approved quiet window.
- Findings: primary Vite backend keys use All Environments; secondary project shows no required Vite keys and requires build/runtime reconciliation before its frontend release. Supabase auto-production isOFF, preview branchingON. No production-key value revealed; dashboard URL verification request cancelled without sending a code.
- Files: root/focused implementation_plan.md; WORK_LOG.md; focused release-approval.md/release-preflight.md; evidence/release-preflight and recoverable follow-up artifact. Original frozen ZIP remains unchanged.
- Migrations/deployments: none. No push/PR/preview/merge, service-setting save, DB write, Edge deployment, seed, activation or real call/text.
- Blockers/next: obtain approval only for the new concrete preview-pause/publication scope; verify saved states, publish one draft PR, inspect isolated CI. Production installation and pilot remain separately held in the same exact packet. Preserve #429/#444 exclusions and newer #530 closeout records.

## 2026-11-14 — Sticky Contact Numbers: isolated verification complete; release held

- Changes: completed Phases 1–5 and test/recovery tooling. Existing accepted receipts now replay before changed send readiness; attempted/uncertain sends remain held. Added keyboard focus return and scope-bound temporary choices; updated existing test fixtures for the new off-mode dependency without removing their assertions. All 88 acceptance IDs remain tracked; the final evidence/release documents distinguish local proof from live gates.
- Decisions: no merge UI is introduced; existing distinct endpoints remain separate. The six deployed source captures stay independent, and the unchanged ClearPath consumer was tested rather than redeployed. No automatic enrollment or number setup.
- Files: focused plan's exact manifest and local diff, four new migrations, shared sender/UI/call integration, isolated native/Edge/browser/scale runners, and two held operations SQL files. Applied historical sources remain byte-identical.
- Verification: fresh baseline replay matches 85 functions and 45 tables. 52 native role/concurrency/recovery/rollback scenarios pass; five Edge integration suites include all four actual legacy dispatchers and both confirmation-worker generations. Eight real-component Chromium flows pass. Full Vitest: 7,170 passed, one inherited assertion failure, eight pending, and the same eight environment-dependent file-load failures; zero new failing tests. Root tsc passes; app tsc matches all 78 base diagnostics. Scoped lint matches base (0 errors/18 warnings); five Edge entrypoints typecheck with the documented npm substitution. Vite build passes. Final warm 100-concurrent added p95 is 93.00 ms; mixed-agency added p95 22.29 ms and serial added p95 1.77 ms, with 50,000 + 5,000 stored endpoint assignments. Initial scale results are retained too.
- Security: local Supabase advisors yield zero new ERROR findings. Six authenticated definer warnings are reviewed against actual positive/negative role tests; private no-policy tables deliberately deny direct access. No independent human security sign-off is implied.
- Migrations/deployments: four new migrations applied only to disposable native databases. Production remains read-only. No publication, PR, preview, merge, deployment, registration, live backfill/activation or real call/text.
- Release artifact: source a57ea11168fff51156b8d624b4966c10869d8dcd; install transaction SHA-256 7dddbdc515012a144829f5e089dcadf9831b57fc8c941250c460d69a04414578. Five transaction/history/preimage/postimage checks and the 52-case suite pass against that generated package. All 88 original acceptance IDs/descriptions are retained. The packet installs the complete feature off by default; no pilot cohort or real recipient is assumed.
- Blockers/next: publication isolation, exact live preflight/review and separately approved production/pilot scope remain held. Deliver the frozen code, offline recovery proof and one approval packet; await explicit authorization before any external action.

## 2026-11-14 — Sticky Contact Numbers: isolated implementation checkpoint (publication HELD)

- Changes: endpoint-scoped voice/SMS identity, immutable existing-ledger binding and CAS, exact readiness adapter, reviewed voice outcomes with separate inbound provenance and late-evidence recovery, shared number controls and real Dialer SMS, history reconciliation and durable guard-only behavior. Four new migrations; none applied remotely.
- Decisions: retain deleted number IDs/snapshots; no readiness copied onto identity; no automatic setup; unchanged ClearPath remains undeployed. Full original dispatch/admission/ingestion/claim bodies retained privately behind scoped wrappers. New migration preimage hashes refuse drift.
- Files: exact source/test manifest in `docs/plans/2026-11-12-sticky-contact-numbers/implementation_plan.md`; generated migrations `20261114003115`, `20261114003337`, `20261114003652`, `20261114004102`; source paths in local diff.
- Verification at checkpoint: 38 initial native role/concurrency scenarios passed; expanded authorization suite in progress. Four downloaded legacy outbound dispatchers passed actual local PostgREST compatibility. Three real React messaging surfaces produced local accepted receipts with the same sender. 140 scoped unit tests and 20 existing Edge tests passed; root tsc passed; application tsc matches all 78 inherited diagnostics. Production Vite build passed. Warm 100-concurrent added p95 98.65 ms; serial added p95 5.81 ms on 50,000 + 5,000 endpoints, with cold timings recorded separately.
- Security: official Supabase Splinter SQL run against native baseline and candidate. New authenticated definer warnings require documented review; private RLS/no-policy findings are deliberate default denial. No production advisor or write was executed.
- Blockers/gates: global regression comparison, expanded native cases, final screenshot check, recoverable package and release packet still open at this checkpoint. Publication/preview isolation remains unverified (Vercel env metadata 403). No push, PR, merge, deployment, backfill, registration or real communication.
- Next: close isolated verification, export verified Git recovery artifacts and exact release gates. Continue already-authorized work without another approval round.

## November 13, 2026 — Sticky numbers prerequisite reconstruction (LOCAL; PUBLICATION HELD)

- Changes: verified takeover package; restored exact `20261002203426` and `20261113152433` as-applied source; updated root/focused plans and 88-case tracker. Claude commit `d070707` was unavailable; this is a new reconstruction.
- Files: root implementation_plan.md, this log, focused sticky-number documents, the two historical SQL files.
- Decisions: main `2129fa8` plus verified prerequisite source; no #429/#444 integration. Independent live packages retained. Production SELECT-only.
- Migrations/deploys: disposable native PostgreSQL replay only. No publication, deployment, registration, activation or real communication.
- Verification: all 85 relevant function and 45 table catalogs match live exactly; 9 package entries verified. Exact-base root tsc/build pass; app tsc/lint/Vitest inherited failures recorded.
- Blockers/next: Vercel environment metadata 403 leaves publication isolation unproved. Continue authorized isolated Phases 1–5. See focused prerequisites.md and manifest.

## November 12, 2026 — Team Commissions bounded request budgets approved; verification in progress

Chris approved proceeding after the 40-second proposal and the clarification that the stress case is one agency with 1,000 sellers and 50,000 policies. Only three new readers receive the approved 40-second setting: Overview, Installments and Policy List. Breakdown retains 20 seconds; existing My APIs, helpers, role/database settings, RLS and authorization remain unchanged. Broader multi-agency concurrency work is deferred, not verified. Production migration, merge and deployment remain unauthorized.

Previous published head `fccb074f3aa79680321a4f510b48e8c3c9e9de0a` passed hosted browser 49/49 and the full exact-base frontend comparison: 7,136 passed versus 7,085, zero new failing tests/files or unhandled errors, unchanged 78 app TypeScript diagnostics. One inherited failed test and nine failing files remain in that hosted environment; the global suite is not clean. Local global lint matches base (11 errors/144 warnings), scoped lint/root TypeScript/build pass. Additional local focused run retained one five-second timeout; unchanged test file passed on base and head on rerun. Original scale timeout failures remain preserved.

The subsequent hosted native run at `fccb074` completed the 36-case scale assertion, actual 20-/eight-second HTTP proofs and final database proof marker. Its workflow conclusion is **cancelled**, rather than green, because the 20-minute job wall-clock allowance was exhausted around cleanup. This differs from the original head's real request-timeout failures, which remain recorded. The current native job allows 35 minutes for all seven warm samples plus the new 40-/20-/eight-second probes and additional Policies HTTP checks; no financial or authorization assertion is removed. Completion under one runner does not establish production capacity or invalidate the earlier slower-run observations.

Current prepared migration SHA-256 `0118728fde1d70d45c6595745a15109f997674e3801b608e037fd7f618debff1`; apply transaction `750d5c13a56d1a2b59e942d5fba2e7dcd68b4681535d107bbcd72a50c5ef8f5d`; rollback source `6c6a6cb2cc61d903624a91f1e65c5433dfeae0f887a164d5d530bf31b2cf34d0`; rollback transaction `6e4665af865fb5b70250ce3e3742c32a4ba46425bd008b3bc6bd55e96e1ebb2f`. Native catalog pins were refreshed from all 29 actual function postimages. Only the three approved new headers change; all function bodies and existing helper/legacy metadata remain unchanged. Full verification is pending.

Files: existing CLI-ordered migration/rollback and generated packages/manifest, native HTTP/scale assertions and runner/CI wall-clock allowance, root/focused plans, release/evidence documentation, narrow AGENT_RULES budget invariant and this log. Actual catalog pins and deterministic packages are refreshed. Historical regressions passed in the first attempt; the stale A17 expected-settings list was corrected to the exact approved settings. A duplicate run was explicitly interrupted and the remaining scoped/package/parity/scale/HTTP proofs are running separately. No single complete local pass is claimed. Final exact-head hosted full-runner results will be recorded on PR #527 before release approval. No new authority, customer-data change or production action. Next: finish all approved budget verification and publish the exact tested candidate, then request the single concrete backend-first/frontend-second production approval with hashes and guarded rollback.

---

## November 12, 2026 — Team Commissions resumed; hosted verification corrections in progress

Resumed PR #527 at `8e64259553a5b04989e3dc294d2aed68e4a8bfb2` without repeating implementation approval. Seven original-head workflows passed; the commission workflow passed frontend tests but failed the browser readiness interaction and hosted 50,000-policy request budgets. The earlier local passes remain evidence, not a claim of clean hosted CI. Preserve the failed measurements and assertions while correcting the causes.

Current main is `713aa48d2c71de7da595d74bee878324654e3255`, including the released Carriers directory and its permission defaults. Integrated it locally and preserved both tasks' plan/log history. `usePermissions.ts` must match this new base exactly. Hosted head advanced to `20261111192142`; 28 relevant function preimages/security metadata remain unchanged, and the scoped schema is absent. Generate a new CLI-ordered migration and rebuild exact guards/packages; never replay the carrier migration. Production rollback references must preserve Carriers.

Files in this follow-up: existing Team Commissions migration/rollback and generated release package/manifest, generator, native tests/runners/workflow as justified by measured failures, isolated browser runner, root/focused plans, release/evidence documentation and this log. Current implementation authority covers these corrections. No production mutation, merge or deployment is authorized or performed. Repeated browser checks passed49/49 in allfourruns. Refreshed native package rehearsal exited0 with all authorization/reconciliation/parity/drift/rollback tests; the distinct hosted scale blocker remains. The unimplemented proposal is40-second caps on three affected new read APIs, preserving existing roles/helpers/eight My readers. Next: finish current-base checks and publish the reviewable correction, resolve that performance tradeoff, then validate final-head CI before a concrete production release request.

---

## November 10, 2026 Pacific — Team Commissions review candidate complete; NOT RELEASED

Completed the explicitly approved Team Commissions implementation on `feat/team-commissions-20261110` from exact main `e07d28bdef1d8a9a21f0eee408b181b625389527`. All 51 acceptance scenarios passed. The final native PostgreSQL 17.11/PostgREST 12.2.3 runner exited 0 in about 13m12s, including current hierarchy/RLS authorization, financial reconciliation, all eight legacy APIs before/after/rollback/reapply, existing security/handoff/tracking/Center/Insights/Fidelity regressions, exact release-history guards and preservation of financial history. Thirty-six scale cases, seven warm calls each plus cold calls (288 samples),36 plans, zero unexpected benchmark errors. No new index or RLS/auth/writer/role/database setting change.

The large-book run exposed cached-plan/join amplification; fixed bound SQL, exact joins, typed composite projections and equivalent date/kind narrowing corrected it. Full 50,000-policy Overview and all-time Scheduled still require more than eight seconds under current RLS. Only three NEW public aggregate RPCs carry a prepared 20-second statement budget; existing role/database/legacy/helper metadata remains unchanged. Actual HTTP requests proved complete ledger results,20-second enforcement and restoration of the eight-second default on one pooled connection. These exact function settings are explicit in the pending production approval, not a silently relaxed test threshold. No production capacity/concurrency guarantee.

Frontend: 163 focused tests and48 actual Chromium checks passed, including 390-pixel mobile, open-picker accessibility, keyboard/draft/reload behavior, every drill-down, read-only team drawers, hidden amounts, stale responses, detected revocation and unresolved personal retry IDs. Full suite: 7,110 passed versus base 7,059; same one voicemail-retention assertion failure and ten pending tests. Actual app TypeScript output is byte-identical to the base’s 79 diagnostics; global ESLint likewise matches 11 errors/145 warnings after path normalization. Root TypeScript, scoped lint, syntax checks and final Vite build pass. Synthetic browser sandbox stopped. No production mock data, service-role keys or unrelated dependency changes.

Files: exact manifest in root/focused plans, scoped frontend/API/UI/tests, native/HTTP/browser harnesses and isolated CI, migration and rollback, release generator/packages/evidence, narrow AGENT_RULES invariants, this log. `usePermissions.ts`, telephony, Fidelity matching and package files match base. Reports-only test adjustment preserves immutable package content/order/security while permitting later migrations; Reports implementation remains unchanged. A separate read-only AI review passed SQL, dynamic bindings, financial domains, grants, ten exact rollback preimages and deterministic package generation; this is not a human reviewer sign-off.

Migration `20261111015438_policy_commission_scoped_reads.sql` SHA-256 `553cf6d61c93cbe12de16e0c080b1cd58256b5d6ae659fc32dbd1d4fed346917`; rollback `043a07e09acef78a6b229f471640a0e21944baaccca1a544deafd7489766b079`; apply transaction `484aa30fe53e958f19cc51b2ca3d02c9e04753353da6a82acd124009749c827f`; rollback transaction `88146d1ca1205f30e178e0d75988df4ddb072b405f01e361acc3132dad45879c`. Complete 51-row evidence, timings, screenshots,29 postimage/security pins and release/rollback actions are under `docs/plans/2026-11-08-team-commissions/`.

Prepared and locally verified; not applied, merged or deployed. Hosted production remains head `20261110205228` and no scoped schema; main unchanged. PR publication/hosted results are recorded on the review PR with the exact final head, followed by one concrete production approval request. Both linked Vercel projects are affected by a main merge. Preview database isolation remains unverified, so no real-user preview test. Secure release preflight must inspect Supabase production automation and PostgREST settings; any conditional production-auto-deploy OFF action is included explicitly in the approval packet. PR #486/backfills/customer corrections are excluded. Next: exact-head CI/review, then Chris's consolidated production approval; no repeated implementation approval.

---

## November 10, 2026 Pacific — Team Commissions implemented; final scale verification in progress

Chris explicitly approved the complete reference scope, isolated verification, feature branch publication and PR preparation. Production changes, merge and deployments remain separately gated. Branch `feat/team-commissions-20261110` uses exact main `e07d28bdef1d8a9a21f0eee408b181b625389527`; refreshed hosted head is `20261110205228`. Released Fidelity alias/correction and Reports cleanup remain intact; PR #486 is not imported. Root/focused plans list the intended files and preserve prior task history.

Implemented server-validated Me/Selected/All reads and compact draft/apply agent selection across Overview, Payments, Policies and every drill-down. Non-Me drawers/actions are read-only, client details use the actual caller's visibility, scope/cache identities and cancellation isolate delayed responses, detected authority loss clears financial data, and personal unknown-write recovery keeps original IDs/inputs. Calculator and Hide amounts stay outside the keyed reporting subtree; View As makes no protected requests. The new invoker-only schema/readers share definitions with all eight compatible personal APIs and two self-only helpers. No production writer, RLS, permission, customer-data or telephony change.

Meaningful frontend verification: full equivalent-base run 7,109 passed versus base 7,059, with the same one pre-existing voicemail-retention assertion failure and ten pending tests; not a globally clean suite. Application TypeScript output is byte-identical to the base's 79 diagnostics; root TypeScript passes. Global lint retains exactly 11 existing errors/145 warnings; scoped lint is clean. Focused final suite 163/163. Real Chromium isolated synthetic browser 48/48 checks, including 1440/390 layout, open/closed picker accessibility, keyboard selection, read-only drawers, hidden amounts, cancellation, revocation and zero protected View As requests. Screenshots are synthetic; no real-user preview session or customer financial write. The bounded browser sandbox was stopped. Build passed before the final selector color-only change; final candidate build/CI remains required.

Native current-hierarchy authorization, reconciliation, HTTP PostgREST and exact legacy parity passed on synthetic data. Exact transaction-package apply/history/replay/drift/hash/rollback/restoration/reapply proofs passed. The largest scale case exposed repeated RLS evaluation through join-plan amplification; profiling and scoped-query optimization remain in progress. Do not mark performance or the complete candidate ready until final scale and whole-runner verification pass. Native harness-only actor issuance was corrected for restored real profiles RLS; production authorization is unchanged.

Files: the exact manifest in `implementation_plan.md`, scoped frontend/API/UI/tests, the new `20261111015438_policy_commission_scoped_reads.sql` and guarded rollback, native/browser fixtures/runners, isolated commission CI, focused plan/verification/release artifacts, this log and the narrow AGENT_RULES invariant. Historical Reports contract tests now allow later independent migrations while retaining their immutable contiguous package, predecessor, enable/content/security assertions; Reports implementation is untouched. No applied migration is modified or replayed.

Next: finish scale optimization and rerun native gates; regenerate/review release hashes; finalize all 51 evidence rows and documentation; publish a reviewable PR and inspect hosted CI; then present one exact backend-first/frontend-second production approval request including both linked Vercel projects and guarded rollback. No production action is authorized by this entry.

---

## November 11, 2026 — Expandable Carriers directory released

Chris approved the exact pending migration and PR #528 frontend release. Applied `carrier_resource_links` through the migration API as hosted version `20261111192142`. Reviewed source SHA-256: `6809e2be65dd77835251edd069b85e043ac6793d9dfce6266f6954401e3ce97d`; stored statement MD5: `e44199916cd206b7fcc33104c247ab91`; validator body MD5: `54f8118072bffb64086fdc3c2d0b0843`. The source at `supabase/migrations/pending/carrier_resource_links.sql` is now immutable applied evidence despite its historical PENDING comment; never replay it.

Readback confirms the default-empty non-null JSON column, enabled private invoker trigger, fixed search_path and owner-only direct execution. All 12 existing carrier rows retain the same complete pre-existing-field fingerprint (`808ac3666569a24f9cd44e05df654ac5`); extra links start empty. Existing columns, constraints, indexes, raw table ACL, RLS, old update trigger, private-schema ACL and existing public/private function inventory are unchanged. Raw ACL includes the pre-existing PG17 MAINTAIN privilege omitted by the original information_schema fixture; no ACL hardening was bundled. Security/performance advisors have no new findings (only observed_at timestamps changed), and health is empty. No resources were seeded or real carrier records edited.

PR #528 merged as `144151f556977c3b89dac83c3b2c3edf409256cf`, exactly the reviewed tree `4761ed2d6056e24ec9532888edea78a8558b8f60`. The feature production builds are READY: agentflow `dpl_5vXiWy8kFXLexKTfFHqH8HSGBtVZ`; agentflow-life-insure `dpl_7kPBBYjjCTQSwzfdfr225pZH8T91`. Canonical `www.fflagent.com/carriers`, its JS and CSS return HTTP 200; the served bundle contains the new directory/editor and the correct Supabase host. The live unauthenticated browser reaches the expected sign-in page. Signed-in interactions were proved in isolated CI, not by production edits.

The separate legacy Vercel project serves a bundle with undefined Supabase URL/key initialization despite its successful build. The PR did not change client.ts, vite.config.ts or vercel.json. Historical onset is unconfirmed: its previous immutable URL requires Vercel sign-in, and environment metadata reads are denied. Canonical AgentFlow is correctly configured. No legacy settings, credentials, protection or environment values were changed; that configuration investigation is separate from this released feature.

All eleven final-head workflows passed. Carrier verification: 281 tests, native PostgreSQL 17.6 including 168 malformed-write rejection checks, nine browser scenarios and ten inspected screenshots. Hosted full comparison: 7,085 candidate tests pass versus 6,958 on base, with no new failing tests/files, zero unhandled runtime errors and 78 inherited app TypeScript diagnostics (one fewer than base). One failed test and nine failed files remain inherited in that hosted environment. Required root TypeScript, scoped lint and production build pass.

Closeout files: this WORK_LOG, root implementation_plan, and the focused carrier verification document only. No application, migration or workflow bytes change in closeout. Context snapshot: canonical Carriers is live; admins maintain additional links in Settings → Carriers; database-first/frontend-second release is complete; the legacy-project configuration issue is separate. Team Commissions #527, age/backfill #486 and underwriting #398 remain independent work.

---

## November 11, 2026 — Carriers hosted verification follow-up; release pending

The corrected feature workflow passes all three hosted jobs: 281 focused tests/build, PostgreSQL 17.6 and nine real Chromium scenario groups with ten screenshots. The wider exact type-baseline gate flagged the inherited Sidebar impossible-root-path comparison because adding `/carriers` changed its diagnostic union. Removed that unreachable comparison in `Sidebar.tsx` without changing active-route behavior or weakening the gate. The unmodified strict comparator now reports base=79, candidate=78, new=0; all 56 Sidebar/View As tests pass. This existing navigation file is in the original manifest.

PR #528 is open on the reviewed feature branch. Hosted frontend verification passes 281/281 focused tests and the production build. Hosted PostgreSQL 17.6 passes all 168 malformed-write checks plus actual-role isolation and metadata/legacy-row preservation; the pending SQL checksum remains unchanged. The completed broad local run has 7,186 passing tests, ten skipped and only the inherited voicemail-retention byte-contract assertion, reproduced on clean `e07d28b`; no unhandled errors. That broad run preceded the scoped follow-up corrections described here; final hosted outcomes are recorded in the PR.

The first actual Chromium run passed keyboard/single-open behavior and exact links/contact/clipboard checks, then caught a reduced-motion selector-specificity bug. Corrected the local Tailwind utilities in `CarrierAccordionCard.tsx` to override the shared Accordion state animation; compiled CSS confirms the important reduced-motion rules, and all 14 directory/page tests plus scoped lint pass. The browser verifier now waits for real expansion animations before body actions/screenshots. Final hosted browser outcome and artifact are recorded in PR #528; no result is inferred from the local browser build. The automatic Supabase Preview was cancelled by the existing concurrent-branch limit; no setting was changed and no production-connected preview writes were used.

Screenshot review found a long unbroken carrier name clipping the mobile expand arrow. Added `min-w-0` to the trigger and strengthened the verifier to check trigger/header bounds and intrinsic overflow. Screenshots now await real finite document animations, preserving all earlier assertions and actual animation behavior. Scoped lint, verifier syntax and whitespace checks pass; final hosted rerun and screenshot inspection are recorded in the PR.

Files in this follow-up: `src/components/carriers/CarrierAccordionCard.tsx`, `src/components/layout/Sidebar.tsx`, `scripts/tests/carriers/browser/verify.mjs`, this log, root/focused plans and the focused verification record. No database/schema bytes, permission model, data, merge or deployment action changed. Production release still requires Chris's exact approval of the pending migration and frontend release, in that order.

---

## November 11, 2026 — Expandable Carriers directory built; release pending

Chris selected expandable carrier cards and said “Proceed with the build.” Implementation is on `feat/carrier-directory-20261111` from `e07d28bdef1d8a9a21f0eee408b181b625389527`; a plan and exact file manifest were written before edits. Main was rechecked unchanged. Team Commissions PR #527, age/backfill #486 and underwriting #398 remain separate work.

Added the authenticated Carriers page beside Training/Resources: name-only search, initially collapsed single-open cards, existing logos/names/portal/contacts, grouped Quick links and Guides & training, safe new-tab URLs, native phone/email actions and awaited copy feedback. Settings → Carriers adds controlled link label/URL/group/reorder/remove editing. Agent controls remain read-only. No production sample resources, personal appointment badge, separate carrier pages, embedded training, policy/commission changes or telephony work.

Resource-only edits send only changed fields, scoped by organization and carrier identity, with the exact loaded updated_at revision and confirmed row acknowledgement. Failed saves preserve drafts; conflicts refresh the backing list for reopen recovery. Identity/org/access changes reset views and drafts and suppress late responses. Directory reads are invalidated after acknowledged edits. Carriers permissions share one append-only legacy default; explicit flags win, malformed explicit flags deny, and saving the new toggle preserves denials for unrelated missing pages. Only the two documented Reports permission-file hashes were refreshed; other contracts and the View As allowlist remain unchanged.

Database: generated through Supabase CLI 2.84.5 as version `20261111182547`, then authored only at `supabase/migrations/pending/carrier_resource_links.sql`. SHA-256 `6809e2be65dd77835251edd069b85e043ac6793d9dfce6266f6954401e3ce97d`. Adds the default-empty JSON link array and a private invoker validation trigger; existing carrier fields, RLS, table grants, indexes, update trigger and Super Admin exception stay intact. No hosted migration, data mutation, merge or deployment occurred.

Verification: **281 focused frontend tests pass across 17 files**, required root TypeScript/build/scoped lint/whitespace checks pass, and actual application type-check retains exactly the 79 baseline diagnostics after line/path-union normalization. Native PostgreSQL 17.11 passes 168 malformed INSERT/UPDATE rejection checks plus valid boundaries, real-role isolation and before/after metadata/legacy-row preservation. Independent read-only review found and resolved the conflict-recovery and unrelated-permission-default issues. The inherited voicemail-retention byte-contract failure was reproduced on clean main; final broader-suite results are recorded in the PR. The new workflow pins PostgreSQL 17.6 and Playwright 1.56.1 with isolated synthetic browser adapters. Local fixture build passes, but Chromium is blocked by workspace socket restrictions before page creation, so actual browser acceptance remains the hosted CI gate. No preview-connected production write is used for testing.

Files: app route/sidebar and permission defaults/hook/editor; directory page/components/hook/helpers; existing carrier Settings/schema and pending-column types; focused carrier/permission/View As tests and two Reports pins; pending migration/native fixture/tests/runner; isolated browser fixture/verifier and workflow; this log and root/focused plans. Full exact manifest: [implementation plan](docs/plans/2026-11-11-carrier-directory/implementation_plan.md). Evidence and exact pending production sequence: [verification](docs/plans/2026-11-11-carrier-directory/verification.md).

Context snapshot: code and reviewable migration prepared; backend-first/frontend-second chosen; no migration/deploy performed; hosted checks and Chris's exact production release approval remain. Recheck main and production metadata/history before any approved release. Ordinary frontend rollback may leave the additive backend intact; do not casually drop a column containing saved resources.

---

## November 10, 2026 Pacific — Fidelity existing-policy estimate completed

Chris confirmed the actual whole-life product and authorized continuing the one-policy correction. After secure sign-in, the existing Record commission estimate dialog was used under Chris's authenticated admin account, with the original credited seller and sale premium snapshot. The displayed estimate matched the read-only evaluator check before the single submit. No service-role bypass, invented JWT actor, direct financial-table insert or sale writer was used.

The UI shows the saved estimate. Private database readback verified exactly one active recorded_later estimate, one original sale, zero sale-time captures, four correct installments, zero receipts and one estimate_recorded event carrying the app-generated stable request ID. Seller, product, age/term, grid/revision, contract level, rate, premium source and amounts exactly match the reviewed inputs. The save was confirmed, so no unnecessary production retry was sent; identical-request retry protection was already proven by the isolated native suite. No immutable history or historical carrier string was rewritten.

Files: WORK_LOG.md and implementation_plan.md only, as release closeout. No application, migration, workflow, rate or permission change. Customer identifiers, private product/rate values, premium, amounts and the private request manifest are excluded from Git and PR text. The released alias migration and Settings rename remain as previously verified. No remaining blocker or next implementation step for this task.

---

## November 10, 2026 Pacific — Fidelity carrier alias fix released

Chris explicitly approved the reviewed production migration, PR #524 release and one-row Settings rename. Applied policy_commission_fidelity_alias as hosted version 20261110205228; source SHA-256 fd42cbf91f9f59585752bd09a663babeddf4b3bf1ee0f05e939394b8439627c5. Stored history SQL MD5 5258e4444daf5e0bead0d6b981a288d2 exactly matches the reviewed source. The file supabase/migrations/pending/policy_commission_fidelity_alias.sql is now immutable applied evidence, not an unapplied action; never replay it.

Readback verified evaluator MD5 74e05e9bcab074d959c9ed6896bf0f20, unchanged full function metadata/owner/ACL/security/search_path, unchanged other public/private function inventory and unchanged RLS policies. Security/performance advisors have no new findings compared with the immediate preflight (observation timestamps excluded); health remains empty. Existing advisor findings remain outside this fix.

PR #524 merged as 7757984bc04455d2564b7b1b6e397b3c39c187de, with the exact tested tree 29391ffe2817b2476739259c728438e09a2a4410. Both production deployments READY: agentflow dpl_GUCiXMcDC8Az7AgLBvoVt54M79dN and agentflow-life-insure dpl_D5CdPqs7dC29Gs26Tsb1QCHjH9Dp. Both production /commissions documents returned HTTP 200 (the apex redirects to www). The production JavaScript contains the exact trimmed/case-insensitive three-name normalization, and the commission component asset returned HTTP 200. No authenticated live-user sale submission was exercised; flow acceptance comes from the isolated synthetic tests.

Executed the separately approved forward Settings operation, rendered SHA-256 4a880f08fdb69b23349b60387c61fe532ffc3d74a4042cae295ea82d721e4984. Exactly the existing home-agency carrier now displays Fidelity. Readback preserved its ID, organization, portal, contact and appointment fields with the same business-field fingerprint. No duplicate carrier, historical policy rewrite, sale, estimate, financial-table insertion or fabricated sale-time capture was created.

All seven final-head workflows passed: hosted PostgreSQL 17.6/PostgREST 12.2.3 native alias/authorization/retry/recovery proofs; 800 commission/contact tests; full frontend comparison with 6,958 passing tests versus 6,946 on base, no new failing tests/files, zero unhandled runtime errors and unchanged 79 app TypeScript diagnostics. Root TypeScript, scoped lint and Vite build passed. The full suite retains one pre-existing failed test and nine failing files; do not describe it as globally clean. Automatic Supabase preview creation was cancelled by the concurrent-branch limit; its setting was not changed, and isolated native verification passed independently.

Closeout files: WORK_LOG.md and implementation_plan.md only. PR #486 remains independent and unmerged; its age-optional and five-sale correction scope is excluded. The affected existing policy still has one sale, zero captures and zero estimates. Whole-life category is confirmed, but the specific product and exact authenticated record_policy_commission_estimate_later action remain pending. No rollback is authorized or executed. Next: confirm the actual product privately, prepare the exact one-policy inputs/request ID and obtain that action's approval; active agents can refresh their carrier lists.

---

## November 10, 2026 Pacific — Fidelity carrier aliases prepared; NOT released

Chris approved the exact 13-file plan. Branch fix/fidelity-carrier-alias-20261110 starts at main f9c8a24402cc5a9f70adc8135270daecacf8422b. Draft #486 remains independent at 2de28c320547983f68bed5f77d8ec9684ea3643d; no age-optional or historical-batch code imported.

Frontend candidateProducts now treats only trimmed/case-insensitive Instabrain, Fidelity and Fidelity Life as one Fidelity Life identity. Fidelity & Guaranty and every unrelated name retain exact comparison. The new pending migration changes only the evaluator carrier operands using exact preimage/postimage and full metadata guards; no historical migration, sale writer, eligibility rule, calculation, permission or policy is changed. Definition MD5 f1e6cbc2e17d2ca2c2b8652ce8a5e6d1 → 74e05e9bcab074d959c9ed6896bf0f20. Supabase CLI 2.84.5 generated source version 20261110201839 before it moved to the approved pending path. No migration history entry was created.

Prepared an independently gated one-row Settings rename and inverse operation preserving the row id/org, portal, contacts, appointment and other business fields. Collision and full-field fingerprint guards run under a short table lock; only the normal updated_at trigger may also change. The rollback restores only the evaluator and never deletes financial history. Pending migration SHA-256 fd42cbf91f9f59585752bd09a663babeddf4b3bf1ee0f05e939394b8439627c5; rename script SHA-256 9547554502c084b60529f9341f9a0392daff574625570babc505bd232fc715f0.

Files: src/lib/commission/policyPreview.ts and its existing unit test; src/components/commission/preview/__tests__/PolicyCommissionEstimate.test.tsx; src/components/contacts/__tests__/policyCommissionPreviewModals.test.tsx; supabase/migrations/pending/policy_commission_fidelity_alias.sql; supabase/tests/policy_commission_fidelity_alias.sql; scripts/run_policy_commission_tests.sh; .github/workflows/policy-commission-tracking.yml; supabase/ops/policy_commission_fidelity_alias_rollback.sql; supabase/ops/rename_home_agency_fidelity_carrier.sql; implementation_plan.md; WORK_LOG.md; narrowly amended AGENT_RULES.md carrier invariant.

Verification: 336 focused frontend tests passed, two existing skips; final modal recheck 23/23. Vite build, root TypeScript, scoped ESLint and whitespace checks passed. Application TypeScript has exactly main's 79 diagnostics (full output identical), not a clean global typecheck. Isolated local PostgreSQL 17.11/PostgREST 12.2.3 ran the existing native suite through all prior checks and passed the new alias matrix, unrelated-carrier/category/validation controls, record-later permissions and exact retry, all four sale companions, unchanged function/security inventory and recovery preservation. The Settings script's missing-action exit initially returned success in psql; replaced it with an explicit SQL refusal, then the complete focused native section passed rename/no-op/recovery and missing/incorrect target, fingerprint and collision refusals. Earlier test-only unsupported query option and SQL CASE parentheses errors were corrected, not waived. Hosted PostgreSQL 17.6 and final-head workflow checks remain pending at this entry.

No production mutation, merge, frontend release, RLS change, new sale, estimate or fabricated capture. The affected existing policy has one sale and no commission rows; the specific whole-life product is not stored. Chris confirmed the whole-life category, but actual product confirmation and exact authenticated record-later approval remain required. Next: publish draft/verify hosted checks; request exact backend/rename/frontend-release approval. Do not execute #486's unrelated backfill.

---

## November 10, 2026 Pacific — Reports cleanup released

Chris approved database application and frontend release. Exact reviewed migration SHA-256 f3616e0d341e3e88c91df8df0f4971c9995d1b74e0b47f1cf92ccbb03e443462 applied through Supabase migrations as version 20261110191037 (name reports_initiated_attempts_and_required_premium); 377 history rows, Reports contract 3.4.0. The prepared source remains at supabase/migrations/pending/20261109062059_reports_initiated_attempts_and_required_premium.sql as immutable reviewed evidence, not an unapplied action. Do not replay it. Matching full readback a86162bbaf247f70e285e3dd5a8d07e528f44d8aa46cc791e478c6cbbcdd7b91 passed, including closure, ACLs, scoped readers, consistency and premium guard. Security advisors found no new findings; existing advisor items remain outside this release. Performance advisors also inspected.

PR #522 merged as 1b3ab9f6a6e50ff22343fb0785aa2cc02bc9672d, identical tree to tested d1cbbeb. All eight workflows passed, 517 browser checks, 6,946 passing frontend tests with no new baseline failures, and zero fixture/scale/bounded differential mismatches. Both production deployments READY: agentflow dpl_D4GY6ywZVvSD9jfgPKivTkbkTPJt; agentflow-life-insure dpl_4ghqNuE9bqXo7fqpx5FkAoqYgCRb. Production /reports returned HTTP 200 on both aliases. No production synthetic writes, prospect calls, historical corrections, RLS changes or dialer transport changes. No authenticated live-user UI session was exercised; UI acceptance is the isolated 517-check run plus production asset verification.

Calls is the display label, valid initiated attempts are included, Partial badges are removed, and new canonical policy sales require positive finite premiums. Known appointment outcome denominators and usable historical calculations remain intact. Closeout files: WORK_LOG.md, AGENT_RULES.md, implementation_plan.md, docs/plans/2026-11-09-reports-cleanup/release.md. No remaining feature or release blocker. Rollback is prepared but not authorized or executed.

---

## November 8, 2026 Pacific — Cleanup loading-label regression corrected

Hosted full frontend comparison 42575783277 found one new failing suite: reportsPage.test.tsx still expected the old accessible loading label Calls made. Updated that expectation to Calls; the failure/loading-not-zero assertion remains intact. Native hosted browser/database job 129023163782 passed all 517 browser checks at 913ec3f, matching the independent local run. No application, migration or production change in this correction. Full comparison rerun required.

---

## November 8, 2026 Pacific — Cleanup disclosure browser timing

Local desktop/mobile inspection confirms Calls, no Partial badges and no overflow. The new calculation-sheet keyboard test initially checked visibility during Radix's exit animation; it now waits for the dialog to become hidden after Escape before asserting closure. The product behavior is unchanged. At 9be51d7, cleanup native, reporting integrity, dialer DNC, policy/commission, SMS and UV workflows pass; both Vercel previews built successfully. Full Reports verification must finish on the final browser-test commit. No production mutation.

---

## November 8, 2026 Pacific — Cleanup database acceptance passed

At hosted head 05964e2, isolated PostgreSQL 17.6 workflow 42574839515 passed the complete 3.4.0 migration, classifier cases, required-premium trigger, pinned enable/readback, exact rollback and original 3.3.0 enable/readback. Separate canonical-writer database passed create, update-first-policy, additional policy and conversion refusals/successes/retries with exactly four new events. No production access used.

The original browser gate waited for the intentionally removed Partial chip and timed out. Updated its declared scenario to verify no Partial badges, keyboard-accessible How it's calculated with excluded-record details, unchanged maturity-chip keyboard behavior, and simplified Calls heatmap text. Final hosted frontend/browser checks pending. No merge, production SQL or deployment.

---

## November 8, 2026 Pacific — Reports cleanup release preparation (draft PR #522)

Initial hosted native PostgreSQL apply/classifier/premium test passed (run 42573399350, head b07c183). Hosted form checks exposed old fixtures that omitted newly required premiums; fixed fixtures preserve carrier-selection, retry and appointment assertions and add invalid-premium refusal cases. All 35 affected form tests pass; root TypeScript and whitespace checks pass.

Prepared contract 3.4.0 marker, exact 97-function enable/readback pins, guarded rollback restoring 3.3.0, and dedicated release notes. New isolated checks exercise admitted/refused/not-sent/unconfirmed/repeated call classifications and all four canonical policy writers with retries. Full release/rollback and writer checks are pending hosted verification. Existing original A–D packages stay immutable. Files listed before editing in implementation_plan.md; no production mutation, merge or deployment.

---

## November 8, 2026 Pacific — Reports cleanup implementation (local, NOT RELEASED)

Chris approved Calls as the simplified label and proceeding with eligible-record reporting and premium validation. Base 40e2a962; separate branch fix/reports-eligible-records-20261109. Exact scope recorded in implementation_plan.md before edits. Report tiles/charts no longer repeat Partial; excluded-record details remain in How it's calculated and raw backend evidence remains intact. Usable appointment denominators and older-record exclusions are preserved. Record Policy, conversion rows and explicit client-sale forms require a positive valid premium; ordinary contacts and calculator drafts remain supported.

Pending migration 20261109062059 uses exact live preimage guards to revise only the two v3 call/journey classifiers: include recorded attempts with an attempt ID, retain admitted and valid legacy attempts, exclude explicit refusals and not-sent records. Adds a private BEFORE INSERT premium guard on canonical policy wins; no historical writes. Not applied. No dialer, Twilio, RLS, customer correction or Dashboard/Leaderboard definition change. New isolated PostgreSQL 17.6 workflow exercises pending SQL against synthetic fixtures. Release/recovery closure pins and production deployment remain pending; do not ship frontend basis copy before the matching backend.

Local verification: root npx tsc --noEmit passes; 452 focused tests pass, two existing skips across 31 files. Initial failures were the approved display-label override and the generated migration entering the frozen A–D order test; migration moved to pending, historic ordering assertion retained. Native execution not yet complete. Complete diff/file inventory in the implementation plan. No production mutation or deployment.

---

# AgentFlow Work Log

## November 8, 2026 Pacific — PR #521 hosted whitespace correction

Published frontend head f27c0b9ecb8db8eff006f2e8464c22826c308138 (tree 909cb2e9b1cc2d94b3351611009e82d765ec514d) exactly matched verified local commit 5097a270. Both Vercel previews are READY at that head. Preview /reports and the actual lazy Reports bundle return HTTP 200; the bundle contains the v3 summary/state readers and approved calculation/appointment labels. This is asset verification, not signed-in live-user acceptance. Supabase Preview is cancelled because its concurrent branch limit is reached; no preview DB pass or settings change.

The onboarding workflow 42563655073 passed its database, 43 tests, lint and TypeScript, then failed only on the preserved frozen test's extra EOF blank line. Remove exactly one final newline from `src/components/reports/__tests__/reportsDialerIntelligence.test.tsx`; assertions and runtime application bytes are unchanged. All 170 prepared source/support paths still match the frozen candidate except this test-only whitespace normalization. Existing 6,958-pass comparison, 86 contract checks and 504 visual checks retain validity; rerun the affected test and required whitespace/root-type checks, then observe all exact-final-head hosted results. This supersedes earlier claims of complete source/support byte equality by the explicitly named one-byte test exception.

Total PR scope remains 214 paths. No production deployment, merge, SQL execution or settings change. Final frontend merge/release still requires Chris's approval after hosted verification. Initial failed workflow evidence is retained; no gate is skipped or weakened.

Verification completed: affected test 12/12, root TypeScript and full main-to-candidate whitespace check all pass.

## November 8, 2026 Pacific — Frontend dependency completion

Resumed local preparation commit `052b1d90af044dfc0146b8a6debc0bab314251ae` after Chris's “Proceed.” Base main remains `3865fa9783c3743354d750fbfe36ed8f87c2c193`; open #486 and #514 retain their previously recorded heads. The approved frontend source and visual presentation remain frozen. No new feature, production SQL execution, deployment or merge.

The original 36-path dependency list omitted four SQL source references required by the contract/fixture harness. Recorded the additional paths before restoring their exact frozen bytes: `supabase/ops/appointment_evidence_disable.sql`, `supabase/ops/appointment_evidence_enable.sql`, `supabase/ops/reporting-accuracy/appointment_evidence_preflight.sql`, and `supabase/ops/reporting-accuracy/check_sale_correction_manifest.sql`. These are source-only restorations for verification, not approval to execute operational scripts in production. Of the original 36 paths, four Havana fixture files already contain approved newer corrections and were preserved verbatim. The resulting candidate changes 214 paths from main (178 prepared paths plus 36 actual dependency changes).

Verification so far: Reports contract 86/86; focused Reports tests 447 pass/two skip across 30 files; root `npx tsc --noEmit` pass; app TypeScript matches all 79 baseline diagnostics by identity/multiplicity. Shell/Node/Python syntax, fixture construction for policy/booking/appointments and complete v3 setup/rollback/retained-package variants, and all pinned differential reference source/generated hashes pass. No new native database execution or performance claim. Existing native 17/17 and corrected C/D regression evidence retain their original limits. Full frontend comparison completed: exact-main baseline 6,831 passing tests; candidate 6,958 passing tests, same one failed assertion and same nine failed suite files (eight missing-supabaseUrl collections plus recordingRetentionVoicemail). No new test/suite failures and zero unhandled runtime errors, verified with the existing comparator and explicit runtime reporter. Baseline was reused from the saved exact-main run with identical dependency lockfile; candidate was freshly rerun. Root TypeScript passes; app TypeScript remains exactly 79 diagnostic identities. Focused Reports 447 pass/two skips; contract 86/86. Previous build and 504 visual checks remain valid for unchanged application/dependency bytes. Full-suite initial attempt was stopped because the runtime-report output variable was omitted, then rerun with it configured; no test was skipped or weakened. Fixture-construction probe corrected an invalid requested stage name to the runner's existing payloads/correction-payloads stages. Historical reference blobs were retrieved from the exact pinned commit and verified; no source replacement or reference-pin relaxation.

Exact continuation scope is the 36 actual dependency changes plus six existing documentation updates; total frontend PR 214 paths. All functional application bytes remain unchanged from the approved prepared commit. Publication/hosted verification may proceed under Chris's current instruction; final merge, production rebuilds and live frontend release are not authorized by this preparation. No production SQL, customer data changes, role simulation, setting changes or manual dispatch occurred.

Evidence: local `checks/summary.json`, contract/Reports/full-suite logs and explicit runtime evidence; the saved original frontend preparation evidence remains the visual/CSV source. Native functional/scale CI will be reported only after actual hosted completion; no fresh native/performance claim here.

Preservation checks: all 170 approved application/support paths still match the frozen candidate; all deployed migrations, release runner/workflow, corrected C/D guard tests, TwilioContext and main's Sheets readiness fix match main. Map checksum remains `8743d131d5dc8833a9459fd2ab89a112eeeee346e957d628dd22719b5d858ea2`. Prior 504 browser checks, 44 screenshots and 37 CSV comparisons cover unchanged UI bytes; not represented as a new live-user test. Backend A–D completion, owner visual/CSV/map acceptance, bounded B6 deferral, confirmed Pacific zones and reviewer waiver remain recorded and are not reopened.

Publication will trigger 12 matching PR workflows: onboarding emails, hierarchy stabilization, SMS consent, lead conversion preservation, Reports backend, Reports frontend, Reporting integrity, policy commission tracking, Dialer DNC, A2P registration, policy sale recording and UV profile sync. Reports backend adds its existing isolated native functional/browser and differential jobs; optional performance, long journey cases and release rehearsal remain manual only. Supabase may attempt preview migrations; both Vercel projects may build previews. No integration settings change, manual dispatch or production stage is included. Final frontend merge and production release still require Chris's separate approval of the verified candidate.

## November 8, 2026 Pacific — Approved frontend preparation (local, not published)

Branch `prep/reports-frontend-20261108`, base main `3865fa9783c3743354d750fbfe36ed8f87c2c193`. Root implementation_plan.md records the approved exact 178-path allowlist before editing: 163 src paths plus seven support paths from frozen `38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c`, and eight documentation reconciliations. Frozen application/support bytes are preserved. Main's Sheets readiness fix and all backend/runner/workflow bytes are preserved; no wholesale integration merge. FullScreenContactView adds only the existing single onPolicyRecordChanged prop; DialerPage forwards only type and sourceCallId; TwilioContext remains unchanged.

Backend A–D completed in separately approved stages: …42 42506389088; pause 42508342475; …43 42508670513; enable …44 42509009748; read-back 42545080496; history 42547496397. Independent verification: 376 history rows/head …44, all 20 Reports records, contract 3.3.0, exact five D statement digests; prior history and function definitions/ACLs unchanged. These actions are recorded, not replayed here.

Chris accepted the 44 screenshots, 37 CSVs and map provenance in Reports_V2_D_Correction_Review_2026-11-08.zip and explicitly accepted launch with both B6 events' premium and Sold Date discrepancies unchanged/unclassified until business evidence is available. No clean manifest claim; no corrections or classification. Human independent reviewer is waived, not signed off. The three previously confirmed Pacific zones remain valid. Existing three 366-day performance exceptions remain accepted exceptions, not passes.

Local verification complete, with a release blocker retained. Root npx tsc --noEmit and npm run build pass. App typecheck has the same 79 diagnostics by file/code/message/multiplicity as exact main. Whole-repository lint retains the same 11 error identities; 142 baseline warnings become 145, adding only three frozen react-refresh/only-export-components warnings in ReportBreakdowns.tsx, SectionRenderer.tsx and reportSectionMap.tsx. No application bytes were changed to remove these warnings.

Full Vitest comparison: main 6,831 passed / 1 failed / 5 skipped (6,837 tests); candidate 6,872 passed / 1 failed / 8 skipped (6,881 tests). The failing recordingRetentionVoicemail test and eight missing-supabaseUrl collection failures are identical baseline failures. Both runs report zero unhandled runtime errors. One additional candidate collection failure, reportsV3Contracts.test.ts, is caused by the absent supabase/tests/reports_v3_performance.sql and its existing frozen fixture/runner/CI dependencies. The existing verification script correctly stops at this new suite failure. Targeted imported tests: 419 passed, 4 skipped, zero failed assertions, with that same collection blocker. No test was weakened or skipped to obtain a pass.

Fresh isolated browser evidence: 474/474 primary and 30/30 supplementary checks pass, with 44 actual screenshots and 37 actual CSV exports. All 37 CSVs match the retained 3.3.0 review archive excluding generation timestamp rows. The frozen UI ran against retained native A+B+C+D synthetic payloads; no fresh production read or database execution occurred. Mobile export controls were visually inspected. Map module SHA-256 remains 8743d131d5dc8833a9459fd2ab89a112eeeee346e957d628dd22719b5d858ea2. The sole diff-check warning is the frozen reportsDialerIntelligence.test.tsx trailing blank line at EOF, retained to preserve exact bytes.

Scope audit: all 170 source/support paths match the frozen candidate exactly (including intended removals); all 178 changed paths are approved. Backend SQL, release runner, workflows, TwilioContext and main's newer Sheets test remain unchanged. Current remote main rechecked at 3865fa9783c3743354d750fbfe36ed8f87c2c193.

Next approval: the exact 36-file local test/harness/CI scope amendment listed in root implementation_plan.md. None of those paths is modified here. This is required by the explicit file allowlist, not a new architecture project. Publication effects, exact-head PR/hosted execution approval and final frontend release remain later gates. No push, PR, hosted preview, dispatch, backend mutation, settings change, merge or deployment occurred. Frontend availability is not claimed. Actual fresh review evidence is packaged as Reports_V2_Frontend_Preparation_2026-11-09.zip.

## November 8, 2026 Pacific — Package D nullable checks fixed and verified; unpublished

Chris approved the targeted …42 correction, tests, checksums and plan/work-log updates. Root plan listed exactly 11 paths first. Branch fix/reports-d-null-guards-20261108 starts from the same tree as main 401f758d884677eae0e85ac1acb22adabb393ccd; #486/#514 heads unchanged. Reject nullable contact membership and root-none supersession unless explicitly TRUE. Canonical attribution tests plus authenticated NULL/mismatch/valid lineage/seller/assignee/admin/retry controls pass; independently restored original predicates each fail. No application or RLS changes.

Files: root implementation_plan.md, WORK_LOG.md; Reports focused implementation_plan.md, release-proposal.md, production-release.md, verification.md, context-snapshot.md; …42_policy_appointment_attributions.sql; scripts/reports_release.py; supabase/tests/policy_appointment_attributions.sql; scripts/test_policy_appointment_null_guards.sh. Migration …42 is 19,047 bytes, SHA-256 dea3c83cf242304fb1559050bbbb2c0b997a8cea2f65a94532cab406957bc296; CLI 34 statements, digest 4b71a769746331ee19f2e0c3b6f98a27c2c00077a39091e8e4688f32e282a2e8. Exactly three of the original 36 release files differ (prior …31, …42, runner); original frozen candidate preserved. Closure/enable/read-back/rollback/workflow bytes unchanged.

Verification: PostgreSQL 17.6 TLS / CLI 2.121.0 synthetic API suite, two original-guard negative controls, complete non-performance v3 fixture, 17/17 release rehearsal and E12 concurrency pass. Root TypeScript/build, syntax/whitespace and 34 source pins pass. Reports library tests 187 pass/one skip. Fresh baseline comparison: same 79 app TypeScript errors and 11 lint errors/142 warnings by identity. Native logs retained in verification.md and actual review package; isolated VM stopped. New test runner is manual with frozen HARNESS_ROOT, not newly wired into CI. No new performance claim.

Prior separately authorized C history run 42478370891 and D …40/category-baseline/…41 runs 42494385667/42494725586/42495034013 are recorded, not replayed. Fresh read-only metadata confirms history 371/head …33, D category/occurrence objects present and …42 absent. Three orgs each have one Active user and saved/resolved America/Los_Angeles per Chris's prior Pacific confirmation. No production mutation, impersonation, dispatch, PR, push, merge or deployment during this work.

Next: exact commit publication and draft PR approval including four matching Actions workflows, Supabase preview/migration attempt and two possible Vercel previews. Merge and production …42–…44/history remain separate; full frontend unreleased. Human reviewer waived, not signed off. B6 remains two discrepant events (separate premium/Sold Date flags), unclassified/uncorrected; owner visual/CSV/map acceptance pending.

## November 7, 2026 Pacific — Package C nullable buyer identity fixed and rehearsed (not deployed)

Chris instructed proceeding and finishing the build after blocker disclosure and publication of draft PR #519. Root implementation_plan.md recorded the exact 14 paths before implementation. Branch fix/reports-c-buyer-identity-20261108; unchanged main e2739c26e21f8e159b783ccf59046fed55560b16; existing PR #519 will carry this continuation. #486/#514 heads unchanged; no unrelated changes or merges.

Changed unapplied …31 to reject its buyer predicate unless explicitly TRUE. Imported canonical policy_sale_call_links.sql and sale-call-link-failure-boundaries.mjs; added authenticated record/conversion NULL, mismatch, valid-lineage, sale-preservation and retry regressions. Appended only the canonical C section to the commission runner and added four CI path filters. Updated …31 source pin (18,167 bytes, SHA-256 4bfb733eaefd6bffffd1c6c759e592611eabe78c0157146d9774633f5cfda6d9) and CLI statement pin (21, SHA-256 6cc671fa5fda16dec6ecaaf69a99642f13231a8ae8e10f3eb4d972d154a4d6a0). Exactly two of 36 frozen release files differ; original candidate remains intact. Other SQL, report closure, enable/read-back and history pins unchanged.

Files: root implementation_plan.md / WORK_LOG.md / AGENT_RULES.md; focused implementation_plan.md / release-proposal.md / production-release.md / verification.md / context-snapshot.md; supabase/migrations/20261105120031_policy_sale_call_link_capture.sql; scripts/reports_release.py; supabase/tests/policy_sale_call_links.sql; scripts/tests/sale-call-link-failure-boundaries.mjs; scripts/run_policy_commission_tests.sh; .github/workflows/policy-commission-tracking.yml.

Verification: native PostgreSQL 17.6 / Supabase CLI 2.121.0 full commission harness, C guards/L1–L16/rollback, six multi-session boundaries and existing handoff/tracking regressions pass. Original exact SQL fails the new missing-identity assertion; corrected SQL passes. Full release-runner rehearsal 17/17, 34 source pins, exact two-file deviation, root TypeScript, bash/node syntax and whitespace pass. Logs and setup/fixture corrections retained in verification.md. Optional native PostgREST/performance branches not run; final-head hosted CI remains to be observed, not presumed green.

Production migrations/deploys: none. No production sales, corrections, role simulation, real calls/messages, frontend/telephony changes or settings changes. Original frozen …31 must not deploy. Next: publish/verify PR #519 continuation, then exact merge/backend release decision. B5/B6, owner acceptance, C/D/F and frontend gates remain open; independent human review waived, not signed off.


## November 7, 2026 Pacific — Package B backend closed; Package C preparation found release blocker

Chris approved the eight-file local documentation scope. Base main e2739c26e21f8e159b783ccf59046fed55560b16; new branch docs/reports-package-c-preparation-20261107; base tree matches main. Root plan/file list recorded first. Files: implementation_plan.md, WORK_LOG.md, AGENT_RULES.md, and focused implementation_plan.md, release-proposal.md, production-release.md, verification.md, context-snapshot.md. No SQL/app/test/runner/workflow edits.

Consolidated separately approved B runs through record-history 42418318571: 367 history rows, all 11 A/B records, contract 3.1.0 enabled, ledger zero, exact history digests and unchanged prior rows/functions/ACLs. New UI not released. Fresh C preimages match; link/failure tables and seven functions absent. Advisors 279/463/0. Current #486/#514 heads unchanged; shared docs/commission basis require coordination.

Found C-NULL-IDENTITY in frozen …31: IF NOT(nullable buyer-match predicate) can skip rejection. Synthetic read-only VALUES reproduced two NULL cases; trigger only verifies same-org sale/call, not buyer identity. No production sale or role simulation. C release blocked, frozen bytes preserved. Proposed A-618/A-591 clearly not deployed; B rules now accurately deployed. Inspected lineage writers/mapping and current telephony/sale integration read-only; source line numbers in old plan are stale.

Verification: root `npx tsc --noEmit`, whitespace, exact eight-file scope, 34 SQL pins and all 36 frozen-byte comparisons pass. No production change/publication this turn. Next: separately approve documentation publication, then exact correction/test/pin scope and rehearsal. B5/B6, owner visual/CSV/map and later frontend/backend gates remain open; human review waived, not signed off.


## November 7, 2026 Pacific — Reports Package A verified; Package B documentation prepared

Chris approved the exact eight-file documentation scope and read-only Package B review. Base main 15d967320af7a0bd9774e09bc57e0dd31f97900c; isolated branch docs/reports-package-b-preparation-20261107. Root implementation_plan.md listed the files before edits. Changed only root implementation_plan.md, WORK_LOG.md, AGENT_RULES.md, and focused implementation_plan.md, release-proposal.md, production-release.md, verification.md, context-snapshot.md under docs/plans/2026-10-31-reports-v2/. AGENT_RULES contains only prepared/not-deployed A-40/A-34/A-851 and the associated snapshot sentence clarification.

Package A was completed in separately approved earlier turns: eight migrations ...10–...17 applied once, enabled, read-back passed, history recorded by run 42400253012. Independent verification: history 364/head 20261105120017; exact eight records; prior history and all ordinary public/private function definitions/ACLs unchanged by history recording; 15 readers/30 executable pairs/zero mismatches. Production-release.md preserves run links, source/history digests and coverage limits. No production mutation in this preparation turn.

Fresh Package B read-only checks: five expected preimage hashes match; ledger/two RPCs/three helpers absent; contract 3.0.0; nine v3 readers enabled. Advisors 276 security/463 performance/0 health. Source review covered home-org Active actor checks, Admin writer, scoped history, RLS/no table grants, append-only audit, revision/request locking, book conflicts, value identity and non-destructive recovery. Current #486 at 2de28c3 does not modify/pin the shared premium function; older direct-overlap warning corrected. Its independent commission-premium logic and shared docs still need coordination; #514 remains separate.

Verification: root `npx tsc --noEmit`, whitespace, exact eight-file scope, all 34 SQL source pins and all 36 frozen-byte comparisons pass. Current GitHub push/pull_request workflow path filters do not match this documentation scope; external integrations must still be observed after separately approved publication. Existing native 17/17 and security/concurrency evidence is retained, not newly rerun. Human independent review remains waived, never signed off. Owner visual/CSV/map acceptance and B6 decisions remain open. Next approval: publish this documentation commit and open a draft Package B PR; merge, all SQL stages and frontend remain separately gated.

## November 7, 2026 Pacific — Approved Sheets test readiness fix

Chris approved `src/components/settings/google-sheets/__tests__/googleSheetsV2Ui.test.tsx` and the existing plan/log updates after final-head CI failed twice in its unchanged mapping suite. The helper previously returned when the Phone control appeared, before the later automatic-mapping effect completed. It now waits for that control to contain its mapped Phone value. All loading, City/ZIP/value, retry, save and acknowledgement assertions and timeouts remain unchanged; legacy and v2 paths stay covered. No production application change.

Exact follow-up files: the test above, root `implementation_plan.md`, `WORK_LOG.md`, focused `docs/plans/2026-10-31-reports-v2/implementation_plan.md` and `evidence/release-readiness-2026-11-06.md`. The root plan/file list was recorded first. Total PR scope is 49 paths. Starting head ae693f791f1a0f6901d56f8f96e34fe5dab3a819; main remains 09ec29a4e6a22f9679d1cfa44b2f1cf57c874e2d. #486 and #514 work remains separate.

Verification: Sheets 26/26 pass on both base and candidate; root TypeScript, scoped ESLint, build and whitespace checks pass. All 36 frozen release files remain byte-identical to 38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c. Native 17/17 and security/concurrency evidence remains valid and was not redundantly rerun for a test-helper change. Existing app-type/lint debt is unchanged. Final hosted CI and previews will be verified and recorded on PR #517 after publication; no premature green claim. Prior failed attempts and the diagnosis remain retained in the linked evidence.

Migrations/deploys: no production mutation, merge, release dispatch, configuration change or deployment. Owner visual/CSV/map acceptance, B6 disposition and exact merge/backend/frontend approvals remain separate. The independent reviewer requirement is waived by Chris, not signed off; Pacific zones are already saved. Next: verify exact new-head CI, then request the separately controlled merge/release decision.

## November 6 Pacific / November 7, 2026 UTC — Reports native preparation complete; release approvals pending

**Result:** completed the fresh assembled native rehearsal for PR #517 implementation head `62a5430251113b0bd6fb93c9811dda8773371fbf`. All 36 release files remain byte-equal to frozen candidate `38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c`; the unchanged frozen harness uses only the four previously approved Havana test overlays. PostgreSQL 17.6 + TLS + pinned CLI 2.121.0 passes **17/17 release checks**, full non-performance v3 security/contract/seal/index suites, premium correction races and appointment-link concurrency. Initial engine XML-support failure was corrected by a clean libxml-enabled engine rebuild, without source changes. Actual hashed logs were retrieved before stopping the disposable VM. Frozen contract unit suite passes 86/86. No new scale/performance claim.

**Verification:** fresh root TypeScript/build pass; Reports/stat-computation tests 384 pass/1 skip. App TypeScript 79 errors and lint 11 errors/142 warnings match main by diagnostic identity. All six implementation-head automatic workflows passed. Fresh unchanged production preflight passes 27 function/ACL guards, history 356/head 20261105051037, B/C preimages and 36 locked/0 custom appointment types; no v3 migrations. Saved Pacific zones and resolver outputs reverified; four active-user organizations/zero invalid zones. Advisors retain the same 267 findings; no unrelated fix.

**Files:** exactly `implementation_plan.md`, `WORK_LOG.md`, `docs/plans/2026-10-31-reports-v2/implementation_plan.md`, `docs/plans/2026-10-31-reports-v2/release-proposal.md`, and its `evidence/security-review-2026-11-06.md` / `evidence/release-readiness-2026-11-06.md`. Six existing docs; total PR scope stays 48 paths. Plan/file list was recorded before edits. No app/test/SQL/runner/workflow change.

**Decisions/migrations/deploys:** recorded Chris's independent-review waiver as waived, never signed off; three separately approved Pacific settings were already saved and are not replayed. Main/both READY production deployments remain `09ec29a4e6a22f9679d1cfa44b2f1cf57c874e2d`. No production mutation, impersonation, migration, release dispatch, merge, integration change or production deployment. Publish this closeout to the existing review PR and observe automatic hosted results there.

**Next:** owner visual/CSV/map acceptance and B6 disposition remain open. Propose preserving the two discrepant sale events unchanged and deferring their separate premium/Sold Date classifications only with Chris's acceptance; no invented classification/correction or manifest pass. Request exact backend-only merge (including existing-frontend rebuilds), then separately approved production stages, read-back and final frontend release. Recheck current main, #486 premium overlap, #514 shared docs and Supabase production auto-deploy OFF before merge. No conflicting work incorporated. Full native evidence and release boundaries are in the updated readiness/proposal records.

## November 6, 2026 — Remaining Havana test correction approved; PR #517 release gates OPEN

Chris approved `supabase/tests/reports_integrity.sql` and `supabase/tests/performance_sold_date.sql`, plus the existing root plan/work log/readiness updates, validation and publication with automatic CI/preview attempts. The T-1 integrity edge samples, windows and buckets now use November 2, 2025. The performance Sold Date samples now genuinely exercise both historical midnight occurrences. Existing T-2 session evidence, assertions/counts, application code and frozen release bytes are preserved. Total PR scope is 48 paths; this follow-up changes exactly those two tests, `implementation_plan.md`, `WORK_LOG.md` and `docs/plans/2026-10-31-reports-v2/evidence/release-readiness-2026-11-06.md`.

**Verification:** root TypeScript/build pass; configured Reports/dialer selection 974 pass/1 skip/no failures. App TypeScript 79 errors and lint 11 errors/142 warnings match main by identity. All 36 frozen files match candidate 38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c. Existing disposable counts/recovery harness verification is detailed in the readiness addendum. Final-head native CI results are recorded on PR #517 after publication; embedded success alone is not native acceptance.

**State:** base 9b673e06a7157e51066862e8b1079a1d17ccc929; main unchanged at 09ec29a4e6a22f9679d1cfa44b2f1cf57c874e2d. Prior head had five passing workflows and DNC failing at the now-corrected T-1 assertion; both Vercel previews passed and Supabase Preview was skipped (no associated branch after the initial branch-limit failure). No production migration/write, dispatch, settings change, merge or release stage. Independent reviewer/sign-off, owner visual/CSV/map acceptance, confirmed reporting zones and native assembled-v3 rehearsal remain open. Completed B6 result remains 2 distinct discrepancies; no classification/correction.

## November 6, 2026 — PR #517 Havana historical fixture correction; release gates OPEN

Chris approved two additional test files and updates to the existing plan, work log and readiness record, including publication with automatic CI/preview attempts. The inherited T9 assertion predicted a November 2026 Havana fall-back removed by IANA tzdb 2026f. Use the historical November 2, 2025 transition instead: k30 precedes the day; k31 and new k39 exercise both midnight-hour occurrences. Preserve 25-hour bounds, first-midnight selection, bucket/total parity, Los Angeles, spring-forward and calendar-day property checks. The fixture completeness guard now expects 39 calls.

**Files:** `supabase/tests/reports_fixtures.sql`, `supabase/tests/reports_rpc.sql`, `implementation_plan.md`, `WORK_LOG.md`, `docs/plans/2026-10-31-reports-v2/evidence/release-readiness-2026-11-06.md`. Total PR scope is now 46 files, including the original 44; all 36 frozen release files remain byte-identical to 38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c.

**Verification:** configured Reports/dialer Vitest selection passes 974 tests, 1 skipped, zero failed suites. Initial runs without the CI synthetic environment produced the same two missing-Supabase-URL suite failures on main and candidate; supplying the existing loopback-only CI values resolved them. Root TypeScript and build pass. App TypeScript has 79 baseline errors; lint has 11 errors/142 warnings; both match main by diagnostic identity. Embedded PostgreSQL counts/regression/recovery validation is recorded in the readiness addendum. Native final-head CI remains pending publication. No claim of fresh assembled v3 native release rehearsal.

**Migrations/deploys:** no production action, workflow dispatch, merge, settings change or release stage. Existing PR #517 is draft at 7400de623f96737f84dd638220dc1e564e173392 before this follow-up; five initial workflows and both Vercel checks passed, while DNC failed on the corrected fixture and Supabase preview hit the concurrent-branch limit. Main remains 09ec29a4e6a22f9679d1cfa44b2f1cf57c874e2d. Draft #486 and #514 remain open; their work was not incorporated.

**Gates:** independent reviewer unappointed/sign-off OPEN; owner visual/CSV/map acceptance OPEN; three organization zones require confirmation; native assembled-release rehearsal outstanding. B6 remains the completed approved read-only result: 2 distinct discrepancies with separate premium/Sold Date observations; no classification or correction. Observe automatic final-head checks after publication. No integration setting changes or production actions authorized.

## November 5, 2026 Pacific / November 6 UTC — Reports V2 review preparation COMPLETE; release gates OPEN

**Scope:** local `docs/reports-v2-review-20261105` from main `09ec29a4`; frozen candidate `38bd32dbddc21ec6c3d4adbcc8489f06cb64bb7c` preserved. Exactly 44 approved files: 34 pinned SQL, unchanged runner/workflow and eight docs, enumerated in the focused release-readiness record. Root AGENT_RULES stages only Package A clauses. Package B FullScreenContactView exception is limited to the existing single onPolicyRecordChanged prop; no extra mount/refactoring.

**Verification:** all 36 frozen files byte-equal; local 34-pin runner check passes. Root tsc and build pass. App typecheck 79 errors; lint 11 errors/142 warnings: identical to main by identity. Reports tests on both: 384 pass/1 skip. B6 approved hash passed 55 isolated checks, then unchanged read-only production execution returned 44 events and 2 distinct discrepancies, each with separate premium/Sold Date flags; redacted output only, classification pending. Contract-3.3.0 A+B+C+D synthetic evidence contains 44 screenshots/37 actual exports, 474/474 browser checks and 30/30 supplemental checks. Embedded visual DB uses a non-concurrent index and skips eight native index negative controls; not a new native release rehearsal. Prior frozen 17/17 native evidence retained.

**Migrations/deploys:** NONE in production; no schema/data/category/policy/zone write, impersonation, dispatch, push, PR, merge or deployment. Three one-active-user organizations have missing company_settings rows and need confirmed IANA reporting zones. Independent reviewer unappointed; security and owner visual/CSV/map acceptance remain open. Draft #486 premium overlap and shared docs work must be rechecked. Next approval is publication of the exact prepared commit and a draft PR, explicitly accepting Supabase preview, six matching Actions workflows and possible Vercel previews. See the release-readiness record and attached actual review files.

## 2026-11-04 Pacific / November 5 UTC — P0 Dialer frontend RELEASED AND VERIFIED

Chris approved PR #515 at `1e98c55ad8d10f88dbc5f62b6d9c4c4405b94cc5` after the database gate. Merged through the PR with expected-head protection as `c9713060949b431ca49b884869165f39e7065666`; the merged tree exactly matches the approved tree `0003afb4957ff3efd0c932d40ad829a06ec6eef4`. No direct main push. Both Vercel production builds are READY; agentflow deployment `dpl_BoEcDFmvef9oFmLBmJNwP6zTyPga` serves www.fflagent.com at that commit.

**Changes:** Skip commits one membership-ID transition and ignores stale queue/URL/async results. Navigation preserves unsaved outcomes and queue locks; calling-hours refusal pauses Auto Dial without persistent automatic skips. Call uses visible shared gates and one action owner, revalidates after async work, retains browser Voice.js re-entrancy guards and records truthful failed/unconfirmed dispatches. Signed admission controls new call totals; new session mode metadata matches the campaign/current runtime toggle. Single-leg Voice.js, DNC, cooldowns, callback/queue locks, disposition history, organization_id and RLS remain preserved.

**Verification:** All six workflows passed on exact head 1e98c55, including 606 dialer tests/47 files, native PostgreSQL 16.15 contention in both admission/failure orders, DNC/claim/save races, drift/replay/rollback and report-reader checks. Full repository comparison: 6,765 base / 6,801 candidate passing tests, zero new failures or unhandled runtime errors; existing one failed test/nine failed files and type/lint debt remain documented. Root tsc, scoped lint and build pass. Immediately before merge, all eight live backend postimages/authorization metadata still matched. Production bundle `/assets/index-BIiTv98T.js` is HTTP 200, SHA-256 `f0f32a6d5bf741173ae6a1a6c4ab5a6451ea6817090fb73acefa153e82f3e870`, with the new gating/mode/admission markers. Public/login browser smoke passes with no captured application errors; Vercel returned no error/fatal runtime groups in the scoped observation. These do not prove live Voice.js audio.

**Migrations/deploys:** Database versions 20261105051018 and 20261105051037 were already applied and verified; neither was replayed. No Edge/RLS change, historical repair, production fixture or real call. This release-record follow-up touches only WORK_LOG.md, root/focused implementation_plan.md, AGENT_RULES.md release status, focused verification.md/manifest.json and new frontend-release.json. Application, SQL, tests and workflow bytes are unchanged.

**Conflicts/next:** Reports head is bfa6ff9627b435a73c48b8c1572a2609b16a93e6; its newer unattributed-display fix adds no dialer/SQL overlap. Preserve the existing appointment type/sourceCallId/API forwarding mounts and coordinate the updated call-facts/recovery pin before Reports release. Live microphone/carrier/full disposition acceptance still needs an authorized synthetic endpoint; no prospect is to be used. Will's historic failed click remains uncorrelated. See focused verification.md and frontend-release.json for evidence and limits.

## 2026-11-04 Pacific / November 5 UTC — P0 Dialer backend RELEASED AND VERIFIED; frontend pending

Chris approved the exact database-only release from PR #515 at a7c8f74. Applied payloads once through Supabase migrations, in order: `20261105051018_dialer_reliability` and `20261105051037_dialer_admitted_call_counts`. These are the previously approved `20261104233202` and `20261104234307` payloads with identical SHA-256/SQL bytes; renamed repository files to the actual recorded versions to prevent replay. History has one exact SQL statement per migration, with matching payload MD5.

**Verification:** All eight function body postimages/owners/security/search paths/ACLs match. Two columns, admission projection trigger and three new functions match the reviewed source; authenticated-only RPC grants and actor refusal verified. All 605 unrelated functions, 371 policies, 170 table security/ACL configurations, seven original call/session triggers and original call columns are unchanged. All 3,537 existing signed-admission projections agree (3,534 admitted, three refused, zero mismatches). Read-only synthetic nil-ID checks proved both RPCs reject a missing actor before writes. Advisors 265→267: only the two intentional actor/org-scoped authenticated SECURITY DEFINER RPC warnings; existing app_config/webhook_debug_log issues remain in the separate security scope. No real call or production test row.

**Files/decisions:** SQL filenames and only their paths in the two synthetic runners; root/focused plans, this log, verification/manifest, new production-release.json and the existing dialer rule's release status. Application, Edge, RLS, test assertions and SQL bodies are unchanged. Main/production stays at 2b6f5ce; Reports overlap head remains f7ff977. No frontend merge/deploy, history repair, rollback or real media test. Prior a7c8f74 CI: all six workflows green; 606 dialer tests and native concurrency/rollback pass, full-repository comparison has no new failures. Final follow-up checks must complete after filename reconciliation.

**Next:** Finish final branch checks, obtain separate exact frontend merge/release approval, verify Vercel and an authorized synthetic-contact call/disposition lifecycle. Do not replay either migration. Backend rollback remains separately gated and retains all history/additive metadata. See focused production-release.json and verification.md for hashes, installed state and advisor delta.

## 2026-11-04 Pacific / November 5 UTC — P0 Dialer PR #515 published; native CI passed; PRODUCTION RELEASE NOT APPROVED

**Approval/publication:** Chris approved publishing the reviewed branch/PR, CI and possible previews. Draft [PR #515](https://github.com/cgarness/agentflow-life-insure/pull/515) publishes commit `2fc8dce8bbf2293d454c219d810e72fb184c6337`; its tree `52ee2f3b44a2289241ae21c8f45262ed40d19ac1` exactly matches reviewed local `87c1582a8cdf70d6bde5758842b1624f6e3f0d70`. Main/production remains `2b6f5ce`, Reports overlap head remains `f7ff977`. No main push, merge or production mutation.

**Verification:** Native PostgreSQL 16.15 CI run `41943152769` passed both actual migrations, eight existing function ACL/security/search-path checks, forged admission and cross-tenant refusals, new session-mode/failure-receipt/count semantics, exact rollback/drift/replay checks, report readers and recovery pin. Failure/admission row-lock contention passed in both orders; existing DNC/claim/stale-admission/duplicate-save/SKIP LOCKED concurrency passed. All 606 dialer tests in 47 files passed again. SMS, Reporting integrity, Reports backend and all three UV jobs passed; the full Reports frontend exact-base comparison was still running when this evidence update was prepared. Final-head checks remain required. Existing app type/lint debt and real-media limits are unchanged.

**Files/decisions:** Documentation-only follow-up: root implementation_plan.md and WORK_LOG.md; focused implementation_plan.md, verification.md, test-results.json, manifest.json and new publication.json. No application, migration, rollback, workflow or test bytes change. Workspace transport became unavailable during this follow-up; the original published documents were read back and checked against their recorded byte counts/SHA-256 before updating through GitHub. Exact implementation stays on the already-published review branch.

**Migrations/deploys:** Both automatic preview deployments are READY (`dpl_ArzDNSPo6fG9ZLGsXR73T75ijjX7`, `dpl_hQL5EbiDw94woubs51Pvtmz58ZWM`). They are previews, not production. The two SQL candidates `20261104233202_dialer_reliability.sql` and `20261104234307_dialer_admitted_call_counts.sql` remain unapplied, with unchanged hashes in the verification record. No Edge change, production fixture or real call.

**Next gates:** Finish final-head CI, separately approve those exact production migrations, recheck live preimages/ACLs and apply/verify in order, then obtain the separate frontend merge/release approval. Full signed-in acceptance requires the matching backend; real media/provider callbacks need an authorized synthetic-contact test. The specific failed-click cause remains unconfirmed. Production is unchanged.

## 2026-11-04 Pacific / November 5 UTC — P0 Dialer reliability implemented locally; RELEASE NOT APPROVED

**Approval/baseline:** Chris approved the reviewed isolated implementation and synthetic tests. Branch `hotfix/dialer-reliability-20261104` is based on production/main `2b6f5cefe4f4d7980ab670067a5634e320cd20fd`; Vercel production remains READY at that SHA. No publication, merge, deployment or production mutation. Reports V2 advanced to `f7ff977992a873f23ac9bbe27eeadd878a3f83be` with two Work Log-only commits; its appointment type/source-call mounts and live Reports reader/recovery pin remain explicit integration overlaps.

**Diagnosis/fixes:** Separate queue/index/URL writers, timer-owned unlocks and effect-driven hours Skip created confirmed transition risks. Added atomic membership-ID selection, unique scope/action ownership, stale-response rejection, navigation draft protection and a pause instead of automatic Skip. Call now shares visible readiness/lock gates, owns preflight before awaits, joins identical pending session starts and preserves all Voice.js re-entrancy/DNC/authorization/caller-ID guards. Mic errors explain denied/missing/busy recovery. Failed dispatch keeps one attempt UUID and a truthful not-sent/unconfirmed receipt; business call counts require signed admission rather than optimistic dispatch. Sessions initialize/synchronize current Auto Dial metadata without rewriting historical sessions. Read-only Will Harrison campaign evidence confirms campaign false/session true metadata; the 32 sampled calls had signed admission, and no particular failed click has a confirmed cause.

**Files:** DialerPage, DialerActions and new DialerPrimaryActions; useDialerNavigation/dialer-navigation, useDialerStateMachine, useDialerSession, dialerCallGate, TwilioContext, dialer-api and session API; focused page/hook/provider/control tests; synthetic browser/SQL/native-contention runners; existing DNC CI workflow; two candidate migrations and SQL suite; Reports recovery pin/historical fixture; focused plan/preimages/metadata/rollback/manifest/verification, root plan and proposed AGENT_RULES invariant. Full exact file list and hashes are in `docs/plans/2026-11-04-dialer-reliability/manifest.json`. `queue-manager.ts` and canonical claim/disposition/DNC functions were inspected and preserved.

**Verification:** 606/606 tests across 47 dialer-related Vitest files pass. Chromium actual-hook/control integration passes with external traffic blocked. Disposable PostgreSQL (PGlite) applies both exact migrations; existing DNC/disposition/security suites, new receipts/mode/tenancy/counting checks, five report readers, drift/replay guards and exact rollback pass. Reports V2 recovery accepts only the new reviewed pin. Required `npx tsc --noEmit` and build pass; meaningful application typecheck is baseline 79/candidate 79/new 0, full lint baseline 11 errors/candidate 11/new 0 (warnings 152→142). No unrelated fixes hidden. Native multi-connection tests are prepared but NOT run here; synthetic SDK tests do not establish real media/carrier delivery. See focused verification for commands and limits.

**Migrations/deploys:** `20261104233202_dialer_reliability.sql` and `20261104234307_dialer_admitted_call_counts.sql` are LOCAL CANDIDATES ONLY. Three-second lock/60-second statement limits, exact source/ACL/security drift guards, additive metadata projection and actor-scoped RPCs; existing permissions/policies/telephony functions preserved. Projection sizing was 3,487 matching admission rows (3,484 admitted, three refused). No Edge deployment, provider call, DNC/cooldown/queue change, historical session repair or production test row. Guarded rollback retains all audit data and pairs with the archived Reports recovery pin.

**Next gates:** approve branch/PR publication and CI (may create a preview); require native PostgreSQL contention green; separately approve the exact two migration hashes and then frontend release. Backend precedes the new frontend readers. Verify an authorized synthetic full call/disposition lifecycle and correlate any fresh failed click. No implementation blocker remains; production remains unchanged.

## 2026-11-03 Pacific — Toll-Free purchasing backend released and verified (frontend CI pending)

**Approval:** Chris approved the concrete release package from local candidate `393e7d199cbb3bfa961d080e5af2d80e5d742562`, including exact SQL, six full Edge payloads and frontend release. Published PR #513 through the connected GitHub account as `4e0a18ad`, with identical tree `64d67aed19339e49e3662388176f2700d7495de1`. Main and all six live baselines were rechecked before production changes; no direct code conflict was found.

**Database:** Applied once as `20261104041151_phone_number_purchase_operations`. One 19,224-byte statement; approved SQL SHA-256 `faa9910d421f86cd107f954b41586ceb9149ccaab09eaf8031172331db94e1e8` and recorded raw MD5 `abb94ea6f7df6b1b9fbb14c6fdcb548e` match. Renamed the pending file to its recorded migration path without changing bytes; updated the isolated runner/assembler path and workflow migration trigger. All 8 functions, 18 columns, 12 constraints and 5 indexes match; RLS/no-direct-access and service-only RPCs verified. Existing 605 function definitions/ACLs, 13 policies, Inbounds guards and phone ownership fingerprints remain unchanged. Ledger 0 rows; 21 existing phones, 0 toll-free, 0 Inbounds. Advisors 264→265 with only the expected private-ledger no-policy INFO; no new WARN/ERROR. Never replay the migration or erase attempted barriers.

**Edge:** Deployed the four SMS guards first, then search/buy: twilio-sms v61, workflow-executor v50, sms-consent-worker v26, clearpath-lead-alert v25, twilio-search-numbers v59, twilio-buy-number v65. Every one of 71 source files matches its approved payload; all 52 unrelated module copies and verify_jwt=false/no-import-map settings remain intact. All ACTIVE. Seven unsigned rejection requests passed with 401/403/409, including new-protocol search and buy status. No quote, number purchase, room assignment, call or SMS was executed.

**CI corrections and files:** First native job stopped before SQL because Docker's forwarded connection reported a bridge address. The workflow now executes the unchanged strict-loopback runner inside its disposable PostgreSQL 17.6 service; 131 assertions plus 12 concurrency scenarios and 11 observed lock waits passed. The browser checker now verifies the actual fixture over HTTP instead of matching ANSI-colored Vite output. The full browser suite passed with CI color settings and zero external requests; all interaction, permission and recovery assertions remain unchanged. Changes are limited to the verification workflow/checker, migration-path references, root/focused plans, focused verification/manifest/new production-release.json, this log and the toll-free rule. No application/deployed payload bytes changed.

**Next:** Finish final-head CI, merge PR #513 under the recorded frontend approval, verify the Vercel production commit/served bundle and append release evidence. Any real number purchase, Inbounds designation or media test remains separately authorized. Full installed-object and advisor evidence is in `docs/plans/2026-11-03-toll-free-number-purchasing/production-release.json`.

## 2026-11-04 — Toll-Free Number Purchasing implemented and verified (NOT released)

**Approval/status:** Chris approved the reviewed branch implementation plan and isolated verification. Built on `feat/toll-free-number-purchase-20261103` from `0e74428259275c9281518832747a627a4f635a80`; final read-only checks found main and the remote feature branch still at that baseline. The 15 reviewed open PRs had no direct purchase-file overlap. Related SMS/START work and already-live ClearPath differences were preserved. Candidate remains local; no push, main merge, frontend release or production operation was triggered.

**Changes:** Added Local/Toll-Free selection with 800 preferred and 888 support, exact selected-number/current-price review, expiring quotes, active database-backed Admin/Super Admin and original-org checks, and safe protocol/version handling. Local retains its subaccount inventory path; toll-free inventory, quotes and all provisioning use master. Purchase requests carry quote/request identities rather than legacy raw-number payloads. A private ledger atomically claims the paid attempt, stores a matching PN receipt, and finalizes the phone row and receipt together. Replays and ambiguous outcomes cannot create another paid attempt. Saves are explicitly agency-owned, unassigned, nondefault and non-Inbounds with pending Trust Hub status. Existing authenticated Inbounds assignment is reused; a narrow final caller-ID fallback correction closes the all-dedicated-input gap. Toll-free SMS is denied before the legacy A2P bypass in all four deployed sending consumers.

**Files:** `NumberManagementSection.tsx`, `numberSearchSchema.ts`, new `NumberPurchase{Dialog,Results,Review}.tsx` and `useNumberPurchase.ts`; `src/lib/{phone-number-purchase,caller-id-selection}.ts`; search/buy Edge entrypoints and five `_shared/phoneNumbers` modules; `_shared/a2p/sending.ts`; the pending migration below; focused frontend/caller-ID/Edge/SMS/SQL tests; isolated native concurrency and six-file actual-dialog browser fixtures; `scripts/prepare-phone-number-release.mjs`; `.github/workflows/phone-number-purchases.yml`; root/focused implementation plans, focused verification/release manifest, `AGENT_RULES.md`, one-line caller-ID ownership correction in `VISION.md`, and this log. The complete intended path manifest is in `docs/plans/2026-11-03-toll-free-number-purchasing/implementation_plan.md`. No package/lockfile, Voice.js, live routing/telemetry or existing migration edit.

**Migration/release package:** CLI-generated `supabase/migrations/pending/20261104005554_phone_number_purchase_operations.sql`, SHA-256 `faa9910d421f86cd107f954b41586ceb9149ccaab09eaf8031172331db94e1e8`, applied only to fresh synthetic databases. Six complete Edge packages assembled from live search v58, buy v64, SMS v60, workflow v49, consent worker v25 and ClearPath v24. Preserved all 52 unrelated bundled module copies byte-for-byte, including live callback/dispatch/signature/alert differences and `verify_jwt=false`. Every payload/file/frontend/migration hash matches the manifest; altered source, version or JWT flags are rejected before package writes. No production migration, deploy, purchase, assignment, call or SMS.

**Verification:** 68 frontend/caller-ID/Inbounds tests, 44 search/shared/purchase tests, 55 SMS/A2P/ClearPath regression tests, and 24 additional gate runs against four full live-derived SMS packages pass. All six assembled Edge packages compile under Deno 2.5.6 with the original frozen lock. Native PostgreSQL 18.6 passes 131 SQL assertions and 12 contention/independence scenarios with 11 proven lock waits; PGlite independently passes the 131 assertions. The real existing Inbounds RPC and outbound guards accept/deny the synthetic 800/888/local fixtures correctly. Desktop/mobile, exact pricing, keyboard, recovery, role/View As and old-protocol browser checks pass with zero external requests. `npx tsc --noEmit`, scoped lint, build and whitespace checks pass. Actual application diagnostics remain base 79/candidate 79/new 0; existing bundle warnings and two unchanged legacy sending lint annotations remain. A test-only lint issue was corrected. Independent review also corrected the v2 pricing field to `destination_number` and expired unattempted status recovery; final suites cover both. The nonpersistent test VM was explicitly stopped. GitHub CI is configured but not claimed as run.

**Decisions/remaining:** Current account rental and inbound voice usage prices must be available and valid; no retail estimate can authorize buying. An unknown provider result keeps a permanent attempted barrier and requires reviewed support recovery. No toll-free SMS verification/enablement was added. Existing paid receipts survive actor changes and rollback. No implementation blocker remains, but actual Twilio inventory/account pricing access and real provisioning/media are unverified. Refresh live baselines, review the exact migration and six packages, and obtain separate database/Edge/frontend release authorization. Any real purchase, Inbounds designation and controlled media test require their own transaction approval. See focused `verification.md` for commands, limits and release order.

## 2026-11-03 — Inbounds full-width metrics, hover color and motion

**Request/change:** Chris requested full-width metrics and disposition counts below the enter-room section, colored button hovers and livelier animation. Moved stats out of the script column; admin metrics use four columns, agents two, and outcome tiles automatically fill each row. Added metric accent borders, blue neutral/emerald primary/rose call-action hover feedback, gentle panel entrances, count-update emphasis, ready/incoming pulses and script-chevron transitions. All motion respects reduced-motion preferences; counts remain the exact server values.

**Files:** `src/components/inbounds/{RoomWorkspace,RoomStats,RoomStatus,RoomCallStation,RoomScripts,RoomRecords}.tsx`, `styles.ts`; `scripts/tests/inbounds/browser/check.mjs`; focused `implementation_plan.md`; this log.

**Verification:** Nine existing room/voice/disposition tests pass. Isolated actual-component browser flow passes enter/answer/hang-up/mandatory wrap-up/save, full-width ordering and outcome distribution, agent two-card width, real button hover color change, 390px no-overflow layout and reduced-motion checks. Desktop/mobile screenshots reviewed with synthetic data only. `npx tsc --noEmit`, scoped ESLint, production build and whitespace checks pass. Existing bundle-size warning remains. React review: no new fetches, timers, subscriptions or dependencies; handlers/keys/focus retained; presentation only.

**Delivery/boundaries:** Frontend-only PR and linked Vercel production delivery; exact commit/deployment evidence recorded in the PR. No backend migration/deploy, env/routing change, number assignment or real calls. A successful synthetic phone flow is not live media acceptance.

## 2026-11-03 — Inbounds navigation moved to the bottom

**Request/change:** Chris requested moving the Inbounds button to the bottom of navigation. Moved the existing item after the other main/admin links, immediately before the collapse footer; the shared sidebar covers desktop, collapsed and mobile navigation. Flag/permission/View As checks and new-tab behavior are unchanged.

**Files:** `src/components/layout/Sidebar.tsx`, `docs/plans/2026-11-03-inbounds-room/implementation_plan.md`, this log. One existing JSX item moved; no new production logic or tests introduced.

**Verification:** Existing sidebar and room suites pass (26 tests, flag enabled), `npx tsc --noEmit`, scoped ESLint and the production build pass. The existing large-bundle warning remains. Frontend-only delivery through a PR and the linked Vercel production build; release commit/deployment evidence belongs in the PR. No database migration, Edge deployment, environment-variable change, number assignment or real call.

## 2026-11-03 — Inbounds frontend released (PR #509; numbers not assigned)

**Approval:** Chris approved the frontend release and Vercel dashboard fallback. Created only `VITE_INBOUNDS_ROOM=true` in AgentFlow Production; dashboard confirmed the save. Merged reviewed head `01a30ba3b886df9472d1004ddc0d1e55572c0218` as `afe309723d8a50b1e58466cf7bbd3816c43cfb68`, with identical tree `a5840f3df3fd3a68cf956c362deaa396e054c01d`.

**Deployment:** `agentflow`, Vercel `dpl_FSuKKb5L3x98tKYFUbduCQRakKE7`, READY and aliased to `www.fflagent.com`/`fflagent.com`. Public `/inbounds` returns HTTP 200 and the browser reaches the expected authenticated sign-in boundary. Served entry `/assets/index-Ev2y2KNa.js` SHA-256 `070672d0d25e7031d441064fe0a012ea159e5ad4d12626f7e692374f207fd967` contains the room and enabled separate-document boundary; the flag-disabled message is compiled away.

**Verification:** All ten cloud workflows passed on the exact reviewed head. Reports frontend run `41703378175`: base 6,694 / branch 6,707 passing tests, one pre-existing failed test, zero new failures, 79 existing application type diagnostics with no new diagnostics, zero unhandled errors, lint/build pass. No CI rule relaxed. Root `npx tsc --noEmit` passes. Backend migration and Edge bundles were already verified; none were replayed.

**Documentation files:** `WORK_LOG.md`, `AGENT_RULES.md`, focused Inbounds `implementation_plan.md`, `verification.md`, and `frontend-release.json`. This release-record follow-up changes documentation only.

**Remaining:** No numbers designated, real calls placed, or media tested. Signed-in room walkthrough needs a secure AgentFlow sign-in; public route/authentication and enabled served bundle are verified. Select an eligible dedicated agency number and authorize controlled calling separately. Do not infer audio/ringing acceptance from a successful build.

## 2026-11-03 — Inbounds backend released and verified (frontend/number activation pending)

**Approval and scope:** Chris explicitly approved the backend-only package from PR #509 source `fddab04f8a57e340d8ec84a3588334469edc7cdf`: the exact SQL and four full Edge bundles. Executed only on AGENTFLOW CRM `jncvvsvckxhqgqvkppmj`. No main merge, Vercel flag/deployment, number designation or real call test.

**Database:** Applied once through the migration API as history `20261103191631 / inbounds_room_v1`. Approved SQL SHA-256 `cf5ad21d7f262309de451610de73be18b3d13428df9a4339cbd4e6a81c1ef8e1`; recorded full statement MD5 `a36745c9836f3e1f22e468659bf84eb5` matches. Renamed the authored pending file to `supabase/migrations/20261103191631_inbounds_room_v1.sql`, unchanged SQL bytes, and updated the isolated test reference. Its original NOT APPLIED comment is authoring history, not current state; never replay it.

**Edge:** Deployed and read back every source byte: `twilio-token` v58 (1 file), `inbound-call-claim` v63 (3), `twilio-voice-webhook` v61 (2), `twilio-voice-inbound` v72 (11). All ACTIVE, `verify_jwt=false`, no import map, matching the approved manifest.

**Verification:** All 15 installed function bodies, owners, search paths and execution grants match the expected package. Three tables have RLS and no anonymous/authenticated direct access; three triggers enabled, index ready/valid, dedicated-number constraint validated, new flag NOT NULL/default false. All 21 phone numbers remain non-Inbounds; zero room sessions/calls/targets. Unsigned HTTP checks return token 401 and three webhook 403 responses, with no real call. Advisors add only the expected three RPC-only/no-policy INFO findings and five intentional authenticated, organization-scoped DEFINER RPC warnings; pre-existing unrelated findings are unchanged. Details/remediation links: `docs/plans/2026-11-03-inbounds-room/backend-release.json`.

**Files:** Migration rename, `scripts/tests/inbounds/run.mjs`, focused plan/verification/manifest/release record, this log and the Inbounds invariant in `AGENT_RULES.md`. Runtime application/Edge bytes are unchanged by this reconciliation.

**Frontend gate follow-up:** Full Reports comparison on `fddab04f` passed its type/test/runtime-error baseline comparisons and build, then stopped on seven broad `Function` annotations in the room voice test fixture. Replaced them with an explicit `(...args: unknown[]) => void` test listener in `src/hooks/__tests__/useInboundsVoice.test.tsx`. No runtime or approved backend bytes changed; no CI rule was relaxed. Rerun the gate on the reconciled head before frontend merge.

**Next:** Complete frontend comparison/merge gate, obtain separate frontend activation approval, then designate an explicitly selected dedicated agency number and perform controlled real-call/media acceptance. Backend deployment is not evidence of real ringing/audio.

## 2026-11-03 — Inbounds release preparation and CI type correction (PR #509; NOT released)

**Status:** Chris said “proceed” after review-branch publication. Continued branch verification and read-only production preflight; no merge, migration, Edge deployment, flag change, number designation or real call.

**Remaining build check:** Added `.github/workflows/inbounds-room.yml` cloud compilation for all four full Edge handlers using pinned Deno 2.5.2 and the frozen dependency lock, because the local remote import was refused. Also covers token/outbound-handler path changes. This is a secret-free source check, not a deployment. Result required before backend release.

**Cloud follow-up:** Fixed two Deno nullable-type mismatches in `twilio-voice-inbound/request.ts` and refreshed its release-manifest hash; 39 request-deadline/stage tests pass. Audited both CDN versions of `tslib@2.8.1`: six redundant parentheses differ; parsed normalized output is identical. Because the CDN serves both versions, `deno.lock` remains identical to base. The A2P, SMS and Inbounds CI workflows use a narrowly scoped import map to the original ESM module of the existing npm-locked tslib 2.8.1, with an explicit version check. All 33 exports match the CDN module; no stub or production import-map change. Additional files: `request.ts`, `release-hashes.json`, `scripts/{deno-ci-import-map.json,verify-deno-ci-dependency.mjs}`, and three CI workflows. Final cloud results remain required.

**Dashboard test correction:** The broader dashboard gate exposed the same failure on clean base `e02342f`: October 29 fixture calls had expired from the widget's real-time lookback. `src/lib/__tests__/dashboardMissedCalls.test.ts` now freezes only Date to the fixture day and restores it after each test; an explicitly expired call still must be excluded. No dashboard production behavior changed. This test-only correction is part of completing the existing release checks.

**Correction:** Final broader CI exposed a pre-existing `NumberReputation` cast error whose diagnostic text changed when the generated phone row gained `inbounds_only`. Raw database rows do not yet contain calculated `calls_today` or `last_outbound_shaken_stir`. Removed the premature assertion and typed the final query result as `Promise<PhoneNumber[]>`; calculations, queries and UI are unchanged. Neither baseline comparison was relaxed. Files: `src/components/settings/NumberReputation.tsx`, `implementation_plan.md`, this log and the Inbounds verification record.

**Verification:** Root TypeScript and scoped ESLint pass. Exact-base application comparison: base 80, candidate 79, new 0. Inbounds PostgreSQL concurrency/build CI passed on `ba3150e` (run `41694451928`); cloud rerun on the correction is required. The separate SMS job hit an upstream `tslib@2.8.1` integrity mismatch; a fresh download again matches the unchanged tracked SHA-256 `c38da5dd6da6281964435002ce204cd586634fe3bdfb24a0ee116f48cf3292e9`. No dependency or lockfile edits.

**Production preflight:** All three guarded SQL definitions match their expected md5; no room schema exists. All 15 live Edge source files match the reviewed base (token v57, inbound v71, claim v62, outbound v60; `verify_jwt=false`). All 17 unique release-manifest files match their SHA-256. Vercel production is READY on main `e02342f`. Pending migration/Edge approval, full cloud results and controlled Twilio testing remain release gates. Do not infer activation from this record.

## 2026-11-03 — Inbounds room V1 (approved build; branch only)

**Status:** Chris approved the bright-font concept and requested the build. Implemented on `feat/inbounds-room-20261103` and published as PR #509 after explicit approval; production migration, Edge deployment, frontend activation and number designation remain separate exact release gates. Nothing was merged or applied live.

**Behavior:** The Inbounds sidebar entry opens a separate document with its own receive-only phone identity. Dedicated DIDs bypass CRM owner/group routing and ring all eligible room participants, first Twilio-confirmed answer wins. Shared database locks exclude agents occupied by an ordinary call or a room reservation. Canonical disposition receipts keep answered agents unavailable after hang-up, refresh or rejoin. Collapsible agency scripts, configured outcomes, required notes/callback/appointment behavior and existing conversion/policy flows are reused. Agents see their own counts/recipient records; admins see room totals, agent breakdown and missed/voicemail records. New phone-number settings designate active, nondefault agency DIDs. UI uses white text and green/blue/violet/amber accents.

**Integrity:** No browser ownership or call-duration writes; signed callbacks retain authority. Frozen per-call room targets survive reconnects. RPCs derive the organization/actor and deny cross-tenant access; new tables have RLS and no direct browser grants. Provider ingestion owns room tags. Outbound number selection and bridge-time checks exclude dedicated DIDs. New explicit caller-details RPC updates contact fields only. The pending SQL guards the three modified live-function preimages; full Edge baselines were compared read-only.

**Validation:** Production frontend build and 288 routing/UI/hook/disposition tests pass. The local SQL fixture passes; true PostgreSQL contention is separately checked in CI. Actual components passed an isolated synthetic browser flow and mobile-width check. Root TypeScript passes; application TypeScript retains the base's 80 known diagnostics. See `docs/plans/2026-11-03-inbounds-room/verification.md` for exact evidence, limits and release sequence. No real calls or customer data were used.

## 2026-11-03 — SMS/Email editable template preview and expanding composer (branch-only, CI pending)

**Status:** Implemented on `fix/editable-template-preview-composer-20261103`. Chris explicitly approved the revised template workflow and requested direct fixes. **No merge, production deployment, backend commands, migrations, schema/RLS change, outbound SMS/email or telephony modification.**

**What changed:** Manual template selection is now list → editable preview → explicit Use Template; includes personalized real contact/agent values, separate email subject editing, a missing-merge-field alert and existing-draft replacement notice. Back/Cancel never replace the compose draft. Templates themselves are unchanged. The shared SMS field is multiline; both SMS and email auto-grow with a bounded height, internal scroll and expand/collapse. SMS Enter still sends, Shift+Enter enters a newline, IME composition does not send. The formerly inactive Conversations Templates action now opens the scoped picker, with true first/last names passed through the existing authorized contact projection rather than a new cross-tenant query. View As read-only, contact-scope draft isolation, pending SMS protections, Gmail/Twilio dispatch and the Dialer's known coming-soon send behavior remain unchanged.

**Files touched:** `implementation_plan.md`, `WORK_LOG.md`; `src/components/messaging/{MessageTemplatesPickerModal,MessageTemplatePickerList,MessageTemplateEditPreview,MessageComposePanel}.tsx`; `src/lib/supabase-messages.ts`; `src/pages/{Conversations,DialerPage}.tsx`; `src/components/conversations/ConversationThread.tsx`; `src/components/contacts/FullScreenContactView.tsx`; `src/components/messaging/__tests__/messageTemplatesPickerModal.test.tsx`; `src/components/messaging/smsConsent.test.tsx`; `src/components/conversations/__tests__/conversationThreadPendingSms.test.tsx`; `src/pages/__tests__/{conversationsSendContract,conversationsViewAs}.test.tsx`; `scripts/tests/sms-responsiveness/measure.mjs`.

**Verification:** Added/updated tests for edit-before-apply, Back/Cancel, missing merge fields, channel switch, multiline email/SMS, Enter/Shift+Enter/IME handling, and Conversations template access. GitHub Actions **Starter SMS and Email Templates V1.1** run `41663776579` passed focused template tests, `npx tsc --noEmit`, scoped ESLint and Vite build. **SMS consent integration** run `41663776346` passed 12 frontend test files / **283 tests**, including the real Conversations/Contact View send and View As regression suites, plus its browser and synthetic native backend checks. Reporting integrity, Dialer DNC, UV, hierarchy and commission CI also passed. Both Vercel Git preview builds for commit `61aa8e2` are READY (project `agentflow`: `dpl_3urw2GJEreKPQgDmKnsMmQa8SdzC`; `agentflow-life-insure`: `dpl_E6EP6Yv16YcRYT2uhiUSg2QNnAGj`). Reports frontend parity check remains in progress at this entry. **No signed-in manual browser walkthrough is claimed.**

**Deployment/gates:** No database migration needed. Draft PR for review; merge and production release require separate approval. No real messages sent.


## 2026-10-30 — Prebuilt SMS and Email Templates V1.1 branch build (NOT merged, seeded or deployed)

**Status:** Branch-only implementation in `claude/sharp-johnson-2ojnub`, continuing Claude's plan using the source ZIP previously supplied in ChatGPT. **Production database seed is NOT approved or run.** No schema/RLS, Twilio/Edge Function, workflow-executor, dialing, Vercel or frontend production changes.

**What changed:** Committed reviewed V1.1 library (12 SMS + 6 email) and exactly matching insert-only home-organization SQL under docs/ and supabase/ops/, plus a read-only fingerprint/collision report. The existing manual template picker now issues one warning toast for absent or unrecognized merge fields while preserving the editable draft and existing manual send logic. Workflow action choices exclude incompatible manual-merge templates, and re-saving such a selected template is refused rather than sending blank automation text. Existing agency/personal template editing and permissions remain in place; no new data fields were needed.

**Files touched:** `implementation_plan.md`, `AGENT_RULES.md`, `WORK_LOG.md`; `docs/plans/2026-10-30-starter-templates/agentflow_starter_templates_v1_1.json`; `supabase/ops/starter_templates_v1_1_{seed_home_agency,report}.sql`; `src/lib/messageTemplateMerge.ts`; `src/components/messaging/MessageTemplatesPickerModal.tsx`; `src/components/workflows/panels/ActionConfigPanel.tsx`; focused tests in `src/lib/__tests__/`, `src/components/messaging/__tests__/`, and `src/components/workflows/panels/__tests__/`.

**Migrations/deploys:** None. All new SQL is review-only; no production writes, emails or SMS were sent.

**Verification:** Data integrity validation (12/6, five supported categories, valid merge fields, STOP on seven marketing SMS drafts, matching SQL) staged in focused Vitest. Browser, TypeScript, lint, build and PR checks will be verified before recommending the separate frontend release gate. The production pre-seed audit checks only counts/fingerprints without changing data.

**Remaining gates:** Review source/CI in draft PR; explicitly approve frontend merge/release separately; explicitly approve the exact home-org seed SQL separately. After an authorized seed, independently compare pre-existing row fingerprints and verify 18 new agency rows. Personal templates must be unchanged.


## 2026-10-30 — Calling Settings teammate picker fits short viewports (follow-up; branch `claude/zen-cerf-tjf1gq`; PR open, NOT merged, NOT released)

**Status:** Chris approved the follow-up from the entry below. Same branch and PR as the modal fix. No merge or deploy.

**What changed:** One class in `src/components/dialer/CampaignUserPicker.tsx`. The teammate list (`CommandGroup`) cap went from `max-h-60` to `max-h-[min(15rem,calc(var(--radix-popover-content-available-height)-3.5rem))]`: still 240px where there is room, otherwise the space Radix reports on the open side minus the search row. Tailwind compiles it to `max-height:min(15rem,calc(var(--radix-popover-content-available-height) - 3.5rem))` (checked in the build CSS). `CommandList`'s 300px cap stays as the fallback. Search, filtering, selection toggling, chips, same-org profile list, permissions and keyboard navigation are unchanged. The picker is only used by the Calling Settings modal.

**Files touched:** `src/components/dialer/CampaignUserPicker.tsx`, `implementation_plan.md`, `WORK_LOG.md`.

**Migrations/deploys:** None.

**Verification:**
- **Browser, picker:** real Chromium, the same harness and 12 combinations as the entry below (320×568, 390×844, 1366×768, 1440×900, 200% zoom at 683×384 and 720×450, light and dark). The popover and its search box are fully on screen at every size. At 683×384 the popover went from top −37px (search box off-screen) to 17px, 241px tall.
- **Browser, rest of the modal:** search and Enter select, ArrowDown+Enter selects, Enter again deselects with the menu staying open; arrow keys scroll the list; Escape closes only the picker. All earlier modal checks still pass.
- **TypeScript:** root `npx tsc --noEmit` passes. The app project has 80 errors, identical to base `245f4b3`.
- **Lint and build:** ESLint on touched dialer files is clean; `vite build` passes.
- **Tests:** dialer Vitest 135/135. The full suite has the same 10 pre-existing failing files as on base.

**Correction to the entry below:** its "wheel-scroll" result was a false pass. Playwright `hover()` scrolled the list itself. Measured correctly, mouse-wheel scrolling over the teammate list does not work in the **original production modal either** (scroll position stays 0); it is not caused by this branch. The Dialog's scroll lock blocks wheel events on this dropdown, which renders outside the dialog. Arrow keys and typing to filter still work (verified). Not changed here, to keep existing behaviour as approved. Fixing it is a separate decision.

## 2026-10-30 — Dialer Calling Settings modal fits the viewport (branch `claude/zen-cerf-tjf1gq`; NOT merged, NOT released)

**Status:** Approved by Chris and implemented. Frontend layout only. Pushed to `claude/zen-cerf-tjf1gq`; no PR, merge or production release. Plan: top entry of `implementation_plan.md`.

**Problem:** Dialer → Campaign Selection → Settings ("Calling Settings", `CampaignSettingsModal`) used `DialogContent` with only `max-w-md`. Measured before the fix, the dialog was 1,087–1,207px tall, so the title, Close X, Save and Cancel were off-screen at every tested size, including 1440×900.

**What changed:** The modal frame (local classes only; shared `ui/dialog.tsx` untouched) is now `max-h-[calc(100dvh-2rem)]` × `w-[calc(100vw-1.5rem)] max-w-md`, `flex-col`.
- **Fixed header:** the title is padded clear of the Close X; long campaign names wrap, with the full name in a `title` tooltip.
- **Scroll body:** only the settings scroll (`min-h-0 flex-1 overflow-y-auto overscroll-contain`).
- **Pinned error:** the save/validation error moved above the buttons as `role="alert"`, so it is never scrolled out of view.
- **Footer:** Cancel and Save always visible, side by side with a gap.
- **Keyboard:** a control that gets focus inside the scroll body is scrolled into view. Radix wraps Tab with `preventScroll`, which otherwise left the wrapped-to field hidden.
- **320px wrapping:** time inputs, Retry Interval and Ring Timeout rows wrap; toggle switches `shrink-0`.
- **Line limit:** Max Call Attempts and Calling Window moved verbatim into `campaignSettingsControls.tsx`, keeping both files under 200 lines (191 / 189).

Values, Zod validation, `handleSaveCallingSettings`, `canEditSettings` / licensed-state gating, Settings Access options, same-org teammate list, `update_campaign_settings` RPC, `organization_id` and RLS are all unchanged.

**Files touched:**
- `src/components/dialer/CampaignSettingsModal.tsx`
- `src/components/dialer/campaignSettingsControls.tsx`
- `src/components/dialer/__tests__/campaignSettingsModal.test.tsx` (new, 13 tests)
- `implementation_plan.md`
- `WORK_LOG.md`

No `DialerPage.tsx`, schema, permissions, Twilio, queue, Edge Function or Vercel changes.

**Migrations/deploys:** None.

**Verification:**
- **TypeScript:** root `npx tsc --noEmit` passes. The app project (`-p tsconfig.app.json`) has 80 errors, an identical set to base `245f4b3`.
- **Lint and build:** ESLint on touched files is clean; `vite build` passes.
- **Focused tests:** Vitest on `src/components/dialer/__tests__` passes, 135/135.
- **Full suite:** 10 files fail (1 test, plus 9 files that cannot load without `VITE_SUPABASE_URL` in this container). The same 10 fail identically on the unchanged base, so they are not regressions.
- **Browser QA:** real Chromium on a git-ignored `scratch/` harness rendering the real modal with app CSS and stub props (no Supabase or network). Sizes: 320×568, 390×844, 1366×768, 1440×900, and 200% zoom (683×384, 720×450), each in light and dark.
  - Every check passed at each size: dialog inside the viewport; header, X, Save and Cancel visible; all eight sections reachable by scrolling; no horizontal overflow.
  - Interactions checked: Settings Access Select, teammate picker (search, select, wheel-scroll, Escape closes only the picker), custom retry input, toggles.
  - Tab and Shift+Tab stay in the dialog and the focused control stays visible; Save, Cancel and Escape work.
  - Loading, saving and error states checked, with the error visible with the body scrolled to top and bottom; long campaign name and long teammate chips checked.

**Follow-up (needs separate approval):** At 683×384, `CampaignUserPicker`'s popover (~280px) opens upward with its search box just above the viewport; list, selection and typing still work. Before this fix the picker was not reachable at all at that size. Proposed one-class fix: on its `CommandGroup`, `max-h-60` → `max-h-[min(15rem,calc(var(--radix-popover-content-available-height)-3.5rem))]`. Validated in the browser by injecting the CSS: the popover fits at 683×384, 720×450, 320×568 and 1366×768.

## 2026-10-29 — Dashboard Polish V2 G3 production complete; G4 reconciliation staged on draft PR #504

**Status:** G3 BACKEND COMPLETE. Protected GitHub Actions runs `40967614726` (check), `40968145912` (apply-migration), and `40968675025` (record-history) succeeded for production `jncvvsvckxhqgqvkppmj`. Supabase independently confirms **352 migration-history entries**, version `20261029200000_dashboard_attention_clearances`, **24 statements**, recorded digest `43769e1677e2a218021e7f8bc146f92e86b1154ae00aa1d3c63e8d1515f07693`. The table, 3 RLS policies, 3 indexes, guard trigger and 2 SECURITY INVOKER RPCs are installed. Security advisor 256 findings (unchanged); performance 465 (+1 informational unused-index notice on the new empty table).

**G4 branch-only reconciliation:** Draft PR #504 `claude/upbeat-cannon-uy6fpg` moves the approved 16,396-byte SQL Git blob `4ab80696278eb8a0bf2b6731b0d8c64e708a52da` unchanged from `supabase/migrations/pending/20261029200000_dashboard_attention_clearances.sql` to `supabase/migrations/20261029200000_dashboard_attention_clearances.sql`. Approved SHA-256 remains `85ac2ff7dcd435bd48718311b05704e4e7d96293abf9b47fd062ce30610cb8e8`. Rollback Git blob `647e78d16ba39480da5e7ec754f1f43598f9c3d6` is unchanged. Protected release runner, rehearsal path guards and workflow comments follow the new path; recorded-state gates still refuse apply/history replay and rollback with existing clearance records. **No production SQL executed during reconciliation.**

**Live-generated TypeScript types:** `dashboard_attention_clearances`, `clear_dashboard_attention_item` and `undo_dashboard_attention_clear` declarations already on PR #504 match live Supabase-generated definitions byte-for-byte. No `types.ts` edit or wholesale regeneration required.

**Files touched:** migration path move (same Git blob), `scripts/dashboard_attention_release.py`, `scripts/tests/dashboard_attention_release_test.py`, `.github/workflows/dashboard-attention-release.yml` (comments), `AGENT_RULES.md`, `WORK_LOG.md`, Dashboard Polish V2 and G3 release plans. No frontend `src/`, Twilio, Dialer or Edge Function edits.

**Verification:** Production G3 history/advisors verified. New PR #504 CI (PostgreSQL 17.6 rehearsal, Dashboard regression/typecheck/lint/build, desktop/mobile dark/light browser and KPI parity) is pending after this reconciliation. The frontend is NOT released; `VITE_DASHBOARD_ATTENTION_CLEARANCES` remains unverified in production.

**Next:** Review all PR #504 checks and Vercel preview, resolve any new failures on draft branch only, then request Chris's separate **G5 production frontend release approval**. No merge, Vercel configuration or deployment until then.

## 2026-10-29 — Private homepage V2 production test-route release approved

Chris authorized merging PR #503 to production for testing before replacing the current homepage. Release only the existing Super Admin-gated `/homepage-v2`; keep `/` and `/homepagetest1` unchanged. Incorporate current main without changing its CRM/backend files. No migration dispatch, environment change, auth change or public-homepage replacement is authorized. Deployment and production-route verification are recorded in PR #503.

## 2026-10-29 — Private homepage V2 authentic demos and review candidate (PR #503)

**Status:** The earlier secure-login blocker is resolved. The test account signed
in through browserAuth; rendered UI confirms Super Admin access to private V2.
Branch-only review candidate; PR remains unmerged and production approval is
still required. Shared real agency names were excluded from every recording.

**What changed:** Replaced all four V2 concept/illustrative panels with actual
shipped dashboard, dialer, AP board and messaging component recordings. Each
approximately six-second loop uses synthetic fixtures in an isolated capture
workspace, with real numeric/rank/glow animations, local call/message simulation,
explicit demo disclosure, blocked backend access and no real calls or sends.
Authorized AgentFlow imagery consists of existing brand assets and genuine
product frames. Removed the illustrative component module and stale pending
labels. Optimized H.264 MP4/VP9 WebM/WebP set totals 656,701 bytes; every encoded
frame decodes, with no audio and stripped source metadata. Added reproducible capture/encoding
tools, provenance, budgets and hashes. No runtime dependency was added.

**Files touched:** V2 page, DemoShell/ProductSections/media and page tests;
`public/marketing-v2/*`; non-production `scripts/tests/homepage-v2/capture/*`;
private V2 plan, claims/capture evidence and media manifest; this work log.

**Verification:** 22 focused Vitest checks; scoped ESLint, including capture
tools with zero warnings (entry component exported for development hot refresh); root TypeScript;
meaningful app types versus exact base `7a03033492c55fd16ea1bacd049934102fe340e4`
(80 baseline, zero added errors); Vite production build. Actual footage checked
on desktop 1440/mobile 390 CSS viewports with no horizontal overflow, muted
viewport autoplay, deferred offscreen sources, offscreen pause, manual pause
retained on resize, mobile menu and FAQ. Capture fixtures remain outside dist.
Both Git-linked preview outcomes and the final signed-in walkthrough are
recorded in PR #503 after push, along with protection/production read-back.

**Migrations/deploys:** No backend/data write, schema/RLS/auth/telephony change,
Vercel configuration change, main update, merge or production release. Only
protected branch previews. Live homepage and CRM functionality are unchanged.

**Review:** See PR #503 and its protected `/homepage-v2` URL. Separate user
approval is required before merging or releasing the homepage.

## 2026-10-29 — Private homepage V2 playback/access polish (PR #503; capture BLOCKED)

**Status:** Explicitly requested by Chris on `feat/private-homepage-v2-20261029`.
Branch-only preparation; draft PR remains open, not merged or released.
**Not complete:** secure AgentFlow sign-in returned `Invalid login credentials`;
authentic dashboard/dialer/AP board/messaging clips and authenticated preview QA
remain pending. No footage is represented as real and no real prospect was
called or messaged.

**What changed:** Preserved the approved dark navy/sky layout; split V2 into
small components; lazy-loaded only V2 behind the unchanged SuperAdminRoute.
Player attaches sources near the viewport, plays only in view/active tab, honors
reduced motion, Save-Data and slow networks, preserves manual pause, handles
blocked autoplay and per-source format failure, and reserves media space.
Added accessible navigation, FAQ relationships and private metadata cleanup.
Removed V2 links to unsupported pricing/trial promises and the contact form
that only shows a local success toast. Get started uses the existing `/signup`
setup flow; no purchase, trial or immediate-access promise.

**Files touched:** `src/pages/LandingPageV2.tsx`; V2 lazy import/route wrapper in
`src/App.tsx`; `src/components/marketing-v2/*` and focused tests;
`scripts/tests/homepage-v2/*` (isolated, non-production visual/playback harness);
`docs/plans/2026-10-29-private-homepage-v2/{implementation_plan,claims-and-capture}.md`;
`WORK_LOG.md`.

**Migrations/deploys:** No backend commands, data writes, Edge deploys, RLS,
telephony changes, Vercel settings or production release. Only the existing
Git-linked protected branch previews may build from this update. `/`,
`/homepagetest1`, SuperAdminRoute, live pricing/contact and CRM functionality
remain byte-identical.

**Verification:** 21 focused Vitest checks; scoped ESLint; root TypeScript;
meaningful app TypeScript against exact base `7a03033492c55fd16ea1bacd049934102fe340e4`
(80 baseline errors, 0 added); Vite production build. Browser QA on isolated
1440/390px viewports: no horizontal overflow, mobile navigation/FAQ, real video
loading/autoplay/manual pause/offscreen pause with an explicitly technical
six-second color-pattern fixture. Fixture/harness excluded from dist. Both
Vercel projects retain SSO protection `all_except_custom_domains`. Final deployed
branch SHA/URL and Ready state are recorded in the PR, not assumed here.

**Blockers / next:** Secure sign-in via browser handoff; locate a safe synthetic
capture workspace; record/review/encode all four authentic loops, replace the
legacy concepts, complete signed-in protected-preview review. See the capture
document for exact boundaries and provenance requirements. Separate approval is
still required before merge or production release.

## 2026-10-29 — Dashboard attention G3 protected backend release PR prepared (NOT applied)

**Status:** Chris approved exact Gate 3 migration and RLS bytes with separately controlled protected workflow stages. This change is release-only, staged on `release/dashboard-attention-g3-20261029`, and **does not apply any database migration or merge Dashboard PR #504**. No Vercel flag, production frontend, CRM source row or Twilio/telephony change.

**Files:** New `.github/workflows/dashboard-attention-release.yml`, `scripts/dashboard_attention_release.py`, `scripts/tests/dashboard_attention_release_test.py`, `docs/plans/2026-10-29-dashboard-polish-v2/g3-release/implementation_plan.md`; extended `.github/workflows/dashboard-attention-backend.yml`; copied byte-identically from PR #504 the forward SQL, rollback, 2 SQL tests and `scripts/run_dashboard_attention_tests.sh`. This newest-first `WORK_LOG.md` entry. No `src/` changed.

**Pinned files:** forward 16,396 bytes SHA-256 `85ac2ff7dcd435bd48718311b05704e4e7d96293abf9b47fd062ce30610cb8e8`, rollback 2,338 bytes SHA-256 `9250e2e7cedc8d8e6476838d84e1bc924b869b79248a0e982f68dd267393db55`; Git blobs match approved PR #504.

**Read-only production preflight:** PostgreSQL 17.6, 351 migration history rows, latest `20261029120000`, all new objects absent, `get_org_id` MD5 `fb1d12f537aac3b3ed18c9e0628f2251`, advisors 256 security / 464 performance findings. The protected release workflow uses manual stage+confirm, main-only, existing `google-sheets-production` environment with reviewer, a protected stage, pinned CLI 2.121.0, and 2 existing database secrets. Never `db push` or automatically execute migrations.

**Verification/next:** Existing 69-test SQL suite passed in PR #504. The release-only PR must pass PostgreSQL 17.6 rehearsal, verify the pinned 24-statement CLI digest 43769e1677e2a218021e7f8bc146f92e86b1154ae00aa1d3c63e8d1515f07693, and check protected environment settings before a separate merge approval. Then read-only `check`, separately approved production `apply-migration`, read-back/advisors, separately approved `record-history`, and later distinct G5 frontend approval. No production work executed in this task.

## 2026-10-29 — Dashboard Polish V2: G2 built on the feature branch (Clear / Dismiss, visual polish, Team-mode context); migration PREPARED, NOT applied

**Status:**
- G1 plan approved by Chris (D1–D16 as recommended, including the narrow protected `dashboard-callbacks.ts` edit).
- G2 is implemented on `claude/upbeat-cannon-uy6fpg` only.
- **Not merged, not deployed. No production SQL. No Vercel variable changed.**
- `VITE_DASHBOARD_ATTENTION_CLEARANCES` is unset everywhere real.
- Plan and evidence: `docs/plans/2026-10-29-dashboard-polish-v2/implementation_plan.md`.

**Correction to the entry below (stale):**
- G3 is no longer branch-only: PR #502 was merged as `7a03033`, and Vercel production deployment
  `dpl_EDZ4obVUw3dgB8fwxPi7PnbgkoUq` is READY.
- Whether `VITE_DASHBOARD_MILESTONE_REVIEWS=true` is set in production could not be read from this session (Vercel env
  listing returned 403).

**What changed:**
- **Clear (Missed Calls, Callbacks):**
  - Per-viewer, occurrence-specific alert state in the new `dashboard_attention_clearances`, written only by two
    SECURITY INVOKER RPCs.
  - A visible Clear button on widget and modal rows; Undo (toast and history); the Cleared view; "N cleared" links.
  - Persists across refresh and login (database, not the browser).
  - A rescheduled callback has a new due time, so it returns on its own.
  - Source records are never written: calls, voicemails, notifications, campaign leads (due, owner, status, queue),
    appointments.
- **Exact counts:**
  - Cleared items are excluded inside the paging math: each branch reads `K` rows deeper, then the merge and slice.
  - Totals subtract only clearances that still match under the same branch filters.
  - Widget rows, modal pages, active totals and "View All N" agree, including when campaign and appointment callbacks
    interleave.
- **Dismiss (Client Milestones):** a visible Dismiss button (stored as the existing `reviewed`); Pending · Snoozed ·
  Dismissed history; a "View dismissed" link. No schema change.
- **Missed Calls:**
  - One shared contract (`dashboard-missed-calls.ts`) for the widget and the modal. The modal can now call back linked
    contacts.
  - An explicit organization filter closes a latent Agency-Group peer exposure (0 groups exist today).
- **Visual polish:**
  - Shared status badges with text labels, in the approved colors.
  - A primary Calls-blue call action; Clear / Dismiss as secondary actions.
  - Blocked actions stay focusable and state their reason (`aria-disabled`).
  - Focus moves to the next row after a removal.
  - Rows wrap on narrow screens (no horizontal scroll at 390 px).
  - Normal-case typography; exact or "N+" callback bucket counts.
- **Team-mode context** (an Admin's Team view; the Team Leader list scope is unchanged):
  - owner, campaign, assignee, client agent and writing-agent names, from batched organization-scoped reads;
  - missed-call recipients from routing metadata, never `calls.agent_id`, and never one agent for a call that rang
    several;
  - initials only.
- **Unchanged:** the four KPI cards (pixel-identical), telephony, Twilio, the Dialer, the scope rules, contact identity
  and RLS on existing tables.

**Files touched:**
- **Backend package (not applied):**
  - `supabase/migrations/pending/20261029200000_dashboard_attention_clearances.sql`;
  - `supabase/migrations/rollback/20261029200000_dashboard_attention_clearances.rollback.sql`;
  - `supabase/tests/dashboard_attention_clearances{,_harness}.sql`;
  - `scripts/run_dashboard_attention_tests.sh`;
  - `.github/workflows/dashboard-attention-backend.yml`.
- **New frontend:**
  - `src/lib/dashboard-attention{,-config,-sources}.ts`, `dashboard-missed-calls.ts`, `dashboard-people.ts`,
    `dashboard-widget-loads.ts`;
  - `src/hooks/useAttentionClearActions.ts`, `useAttentionDetailFeed.ts`, `useRowFocusRecovery.ts`;
  - `src/components/dashboard/DashboardAttentionModal.tsx`, `DashboardMissedCallsModal.tsx`,
    `attention/AttentionModalLayout.tsx`, `callbacks/CallbackRow.tsx`, `missed-calls/MissedCallRow.tsx`;
  - `ui/DashboardActionButton.tsx`, `ui/DashboardPersonChip.tsx`, `ui/DashboardAttentionSummary.tsx`.
- **Modified frontend:**
  - `src/lib/dashboard-callbacks.ts` (approved exception), `dashboard-milestones{,-data}.ts`;
  - `src/hooks/useDashboardDetailFeed.ts`, `useMilestoneActions.ts`;
  - `src/pages/Dashboard.tsx`;
  - `DashboardCallbacksModal.tsx`, `DashboardDetailModal.tsx`, `DashboardMilestonesModal.tsx`, `DashboardRecordRow.tsx`,
    `DashboardRecordsModal.tsx`, `dashboardRecordText.ts`;
  - `milestones/MilestoneRow.tsx`, `milestoneCopy.ts`;
  - `ui/dashboardTones.ts`, `DashboardListRow.tsx`, `DashboardRowActions.tsx`, `DashboardModalShell.tsx`,
    `DashboardFilterChips.tsx`, `DashboardWidgetFrame.tsx`;
  - all six widgets and `LeaderboardPreviewRow.tsx`;
  - `src/integrations/supabase/types.ts` (surgical: one table and two RPCs).
- **Tests:**
  - new: `dashboardCallbacksClearances`, `attentionClearActions`, `dashboardMissedCallsModal`, `dashboardTeamContext`,
    `dashboardStatusBadges`, `src/lib/__tests__/dashboardAttention`, `dashboardMissedCalls`, `dashboardPeople`, and
    `src/test/fakePostgrest.ts`;
  - updated: `dashboardCallbacks`, `dashboardCallbacksModal`, `dashboardDetailModalVoicemail`,
    `clientMilestonesWidget`, `dashboardMilestonesModal`;
  - `scripts/tests/dashboard-ui/verify.mjs`;
  - `.github/workflows/dashboard-g3-frontend.yml`.
- **Docs:** `AGENT_RULES.md` (new attention-clearance invariant, #22 amendment, milestone wording and status), the plan,
  root `implementation_plan.md`, this log.

**Migrations/deploys:**
- None applied or deployed.
- Read-only production catalog / aggregate reads during G1 only.
- Migration SHA-256 `85ac2ff7dcd435bd48718311b05704e4e7d96293abf9b47fd062ce30610cb8e8` (16,396 bytes).
- Rollback SHA-256 `9250e2e7cedc8d8e6476838d84e1bc924b869b79248a0e982f68dd267393db55`.

**Verification (local; CI not yet run):**
- **SQL** (disposable PostgreSQL 16.15, `plpgsql.variable_conflict = error`):
  - 69 behaviour checks, plus the replay guard, the concurrency check, three negative controls and the rollback proof;
  - all passed.
- **Vitest:** 492 passed and 12 skipped across the 33 Dashboard and milestone files (base: 440).
  - The new tests include an exclusion property test against a brute-force oracle, 40 seeded scenarios × 2 scopes ×
    4 page sizes.
  - The milestone engine passed under America/Los_Angeles, Pacific/Auckland and UTC.
- **Full Vitest:** 6,637 passed. The 10 failing files fail identically on untouched `main` `7a03033`: 9 need
  `VITE_SUPABASE_URL`, 1 is a recording-retention byte check. None is caused by this change.
- **Type checks:** `npx tsc --noEmit` clean. App typecheck against `7a03033`: base 80, candidate 80, new 0.
- **ESLint:** clean on all 59 touched TypeScript files.
- **Build:** `npm run build` passed (the existing chunk-size warning only).
- **Browser** (`verify.mjs`, mocked Supabase, 1440/390 px, light/dark, reduced motion): 80/80 checks.
  - Covered: Clear, Undo and the Cleared view on Callbacks; Clear on Missed Calls; keyboard Dismiss and the Dismissed
    history; focus after a removal; no horizontal overflow.
  - KPI cards are pixel-identical to `main` in all four captures (0 changed pixels).

**Blockers / next (each separately approved):**
1. Chris reviews the G2 package. A PR for CI (G4 checks) only on request.
2. **G3:** approval of the exact migration bytes and RLS. Then the apply through the approved route (recommended: a
   protected-workflow release-only PR), catalog read-back, advisors against the 256 / 466 baseline, the history record,
   a byte-identical move out of `pending/`, and a regenerated-types diff.
3. **G4:** CI and Vercel preview, plus visual verification.
4. **G5:** frontend merge, then Chris sets `VITE_DASHBOARD_ATTENTION_CLEARANCES=true`.
5. Confirm `VITE_DASHBOARD_MILESTONE_REVIEWS` in production (Dismiss needs it).
6. Follow-ups needing their own approval: `get_performance_details` agent / carrier fields; Team Leader downline lists.

**Context snapshot:** frontend and migration package on the branch only. Production database, Vercel and flags
unchanged.

## 2026-10-29 — G2 production closeout; G3 Dashboard release candidate prepared on current main

**Status:** G2 PRODUCTION COMPLETE. Protected PR #501 merged at `78d532b` (release workflow only). `check` [#40925336827], `apply-migration` [#40925926281], and `record-history` [#40926621789] succeeded; independently verified in production on project `jncvvsvckxhqgqvkppmj`. G3 visual release is **branch-only**, not merged, not activated or deployed.

**Production database and history:** `20261029120000_dashboard_milestone_reviews` recorded as history #351, 28 statements, approved digest `07cabc94f4a42c2c0d9a7c1265c9aa622eee65af14bb26dc9889b878d9765ec7`. Table, two SECURITY INVOKER RPCs and guard trigger exist; RLS enabled with four authenticated-only policies, 12 columns, five indexes, 3 cascading FKs, five checks. No client/policy/call data migration; review table initially empty. Security advisors remain 256 findings (no new milestone finding); performance 466 versus 464 baseline (two new unused-index INFO notices on the empty milestone table).

**G3 candidate changes (not production):** New branch `claude/dashboard-g3-finalize-20261029` based on production `main` `78d532b`; copied only approved G1 dashboard source, tests and `AGENT_RULES.md` from `claude/great-clarke-c1gpw6`. Four existing KPI cards remain untouched. Reconciled approved migration blob (SHA-256 `e673749357f7612991cccf7405aa0f5f0a9ac49c798bfbd13b006d34f78d8806`) from `pending/` to `supabase/migrations/20261029120000_dashboard_milestone_reviews.sql`, unchanged bytes. Re-pinned protected G2 runner/workflow/rehearsal to the new path. Generated live Supabase TS types, added **only** milestone table and two RPC signatures to `src/integrations/supabase/types.ts`, and switched milestone read/write queries to the typed client instead of `as any`. Existing unrelated live-schema type drift was deliberately not copied.

**Files touched:** Approved G1 `src/pages/Dashboard.tsx`, dashboard widgets, detail modals, UI components, hooks, milestone engine, tests, browser harness; `AGENT_RULES.md`; `src/integrations/supabase/types.ts`; `src/lib/dashboard-milestones-data.ts`; G2 migration path (move only); `scripts/dashboard_milestones_release.py`; `scripts/tests/dashboard_milestones_release_test.py`; `.github/workflows/dashboard-milestones-release.yml`; Dashboard plan and G2 release-design docs; `WORK_LOG.md`.

**Migrations/deploys:** G2 production applied/recorded through the previously approved protected workflow. **No additional production backend writes or G3 Vercel changes** during this preparation.

**Verification:** Prior G1 branch: 440 focused Dashboard tests, 44 browser checks, byte-identical KPI captures and no new app type errors; G2 protected runner/SQL suite passed on PostgreSQL 17.6. Current G3 branch CI / typecheck / browser verification still needs fresh runs and PR review. Do not describe G3 as ready for merge until those pass.

**Blockers / next:** Open a G3 draft PR, run full applicable CI and browser verification, resolve any new failures, confirm final activation date and Vercel flags, then request Chris's distinct **G3 production release approval**. Do not merge, change Vercel env vars, or deploy until that approval.


## 2026-10-29 — G2 protected release workflow for Dashboard milestone reviews (release-only PR; NOT merged, NOT dispatched)

**Status:** Chris approved the G2 release-workflow design with safeguards.
- Implemented and rehearsed on an isolated PostgreSQL.
- Proposed to `main` as a release-only PR, with no `src/` change.
- **Not merged. No stage has been dispatched. The G2 migration is NOT applied** (production read back: 350 history rows, head `20261028040215`, none of the objects).
- No Vercel variable changed. The Dashboard frontend (G3) is not released.
- Design and evidence: `docs/plans/2026-10-29-dashboard-premium-redesign/g2-release-workflow-design.md`.

**What changed:**
- **New `.github/workflows/dashboard-milestones-release.yml`:**
  - dispatch only, main only, behind the protected `google-sheets-production` environment (reviewer cgarness, admin bypass off);
  - four typed, confirmed stages: `check` → `apply-migration` → `record-history` → `rollback-migration`;
  - only `SUPABASE_DB_PASSWORD` / `SUPABASE_POOLER_HOST`, a pinned checkout and CLI 2.121.0.
- **New `scripts/dashboard_milestones_release.py`.**
  - It executes only the approved migration, fed from its checksummed bytes (16,405 B, SHA-256 `e6737493…`), in one psql transaction.
  - It records history with `migration repair` from a temporary workdir that holds only that file. Never `db push` or `migration up`.
  - **Rollback refuses while any milestone review row exists:** a pre-check, then a re-check under `ACCESS EXCLUSIVE` inside the rollback transaction.
  - **CRM activity can't cause a false failure:** the invariants are a schema-only fingerprint and the migration history. No CRM rows are read.
- **New `scripts/tests/dashboard_milestones_release_test.py`:** the rehearsal (real CLI, TLS loopback, synthetic data).
- `dashboard-milestones-backend.yml` gains two jobs: `release-runner` (`postgres:17.6` pinned by digest) and a live, secret-free `environment-guard`.

**Unchanged:**
- the migration and rollback bytes;
- the Google Sheets and hierarchy release workflows;
- unrelated migrations: 12 local files drift from production history; they are listed in the design and untouched.

**Migrations/deploys:** none.
- Read-only production checks only: the state classifier, the `get_org_id` digest, and the fingerprint query (5,892 entries).

**Verification:**
- Rehearsal (local PostgreSQL 16.15, TLS, port 5432; pinned CLI 2.121.0, release checksum verified): `ALL PASSED: 38 checks`.
  - Security failures: refs, confirmations, bytes, copies, CLI, hosts, identity, environment settings, drifted states.
  - The full release under live CRM traffic: about 1,400 committed client write cycles.
  - Interrupted-stage recovery: lock timeout, watchdog, SIGTERM, a lost runner, a lost CLI, a lost rollback.
  - Rollback refusal with review rows, including the race.
  - 13 read-back tamper cases, decoy migrations never run, and no secret in any output.
- SQL suite: 45 checks, both negative controls and the rollback proof pass.
- CI on PostgreSQL 17.6: see the PR.

**Blockers / next (each separately approved):**
1. Chris's merge decision on the release-only PR.
2. Dispatch `check` → `apply-migration` → independent read-back and advisors → `record-history`.
3. Follow-up: move the file out of `pending/` byte-identically, re-pin the runner, regenerate types.
4. G3.

**Context snapshot:** the release machinery is ready for review; production is unchanged; G2 and G3 are still gated.

## 2026-10-28 — Google Sheets v2 source-column UI cleanup (approved, PR candidate)

**Status:** Branch-only frontend refactor `refactor/sheets-map-source-labels-20261028` from `c707bd7cc3e6800ceb82840889f5f62bb9e37a3a`; not merged to `main`, not released to production. Chris explicitly approved removing column letters and sample captions on the mapping screen, retaining the full source header, New indicators and all mapping/Preview behavior.

**What changed:** The source side of each mapping row is now a single ellipsized, full-header-tooltip label vertically aligned with its 36px target dropdown. The source-letter and `e.g.` captions are no longer shown in the mapping step. The Preview step and its server-provided values remain unchanged, as do field options, mapping targets, duplicate confirmation, ignored-column acknowledgments and access checks.

**Files touched:**
- `src/components/settings/google-sheets/MappingColumnRow.tsx`
- `src/components/settings/google-sheets/MappingStepV2.tsx`
- `src/components/settings/google-sheets/__tests__/googleSheetsV2Ui.test.tsx`
- `scripts/tests/google-sheets-ui/verify.mjs`
- `docs/plans/2026-10-28-sheets-map-source-labels/implementation_plan.md`
- `WORK_LOG.md`

**Migrations/deploys:** None; no Supabase queries or mutations; no Edge, Twilio, Google Sheets source or Vercel production changes.

**Verification:** Focused Vitest, ESLint, `npx tsc --noEmit`, meaningful app typecheck against the exact PR base, Vite build, SQL/Edge and 1440px/390px browser CI are **pending on the PR head**. Browser fake provider now supplies a nonempty sample row to verify the mapping step does not display that sample, while Preview values remain intact. Confirm CI results before requesting release.

**Blockers / next:** Open a review PR; obtain Chris's separate explicit merge approval. Teo's mapping correction and Alexa's intentionally retained v1 mapping remain out of scope.

**Context snapshot:** The change only touches frontend presentation and regression tests plus its plan/log; no tenant-data writes, schema changes, new integrations, or backend deployments. Existing imports and mappings remain governed by the original v2 preview/save validation.
## 2026-10-28 — Google Sheets mapping v2 production release closeout and picker polish (PR #499 CI verified; awaiting merge approval)

**Status:** Production R2–R7 live/verified, R8 owner opt-in 3/4; documentation + frontend polish prepared **only on `chore/sheets-v2-closeout-picker-20261028`**, [PR #499](https://github.com/cgarness/agentflow-life-insure/pull/499). **Google Sheets CI passed all 5 jobs** on tested code SHA `9d30a8c2`; merge still needs separate Chris approval. Do **not** describe the new A–Z dropdown as live until the PR is merged and production deployment verified.

**Production history (prior approved actions, not actions of this branch):**
- PR #498 merged to main at `f870755586a94f16caf1af631391de0237d82f31`. Vercel v2 deployment `dpl_ApDSmKFJtJTnfNy4mwdzqLsQk58X` READY, flag `VITE_GOOGLE_SHEETS_MAPPING_V2=true` in production.
- M1 actual version `20261028034425_google_sheets_context_field_types`; M2 actual version `20261028040215_standard_lead_fields`; both bytes matched the exact production statements (MD5 `e93a8f1e3904fa5c6da6cf3843fe2ad4`, `d8a405763974cdccd616b800e4314883` respectively).
- Sheets API v12, Push v6, Worker v11 ACTIVE with `verify_jwt=false`. R7 conversion approved exact Address, City, Zip Code IDs in Chris's organization; 3 audits, no existing lead-value changes, provisioning complete.
- 4 connected sources healthy: 3 v2 (Chris Pilot B, Alexa FEX Real Time, Teo Goat Leads), 1 retained v1 (Alexa FEX Aged). Big Test automatic v2 import succeeded with one receipt and no duplicate. Latest audit had 2,046 leads and 15 import receipts (a snapshot, not a permanent target).

**This branch changes (no Supabase/Vercel data or deployment writes):**
- Renames the two forward migration files from `pending/` to `supabase/migrations/` with their actual history versions, **without changing any as-applied SQL byte**; renames the two never-applied rollback files. Updates runner, CI path filters, and unit test's migration path.
- Updates historical release runbook, `AGENT_RULES.md` mapping v2 status, adds `docs/plans/2026-10-28-sheets-v2-closeout/implementation_plan.md`.
- UI-only: `MappingFieldPicker.tsx` now displays fields A–Z in one searchable list, with no group headings; missing standard field choices are sorted in, and compact In use/Unavailable labels retain tooltips, screen-reader reasons, disabled states and Move confirmation. Updates focused UI tests.

**Files touched:** `AGENT_RULES.md`, `WORK_LOG.md`, `docs/plans/2026-10-27-sheets-mapping-reliability/release.md`, `docs/plans/2026-10-28-sheets-v2-closeout/implementation_plan.md`, `scripts/run_google_sheets_tests.sh`, `.github/workflows/google-sheets.yml`, `src/lib/google-sheets/__tests__/mappingV2.test.ts`, `src/components/settings/google-sheets/MappingFieldPicker.tsx`, `src/components/settings/google-sheets/__tests__/googleSheetsV2Ui.test.tsx`, the two renamed forward SQL files and two renamed rollback SQL files.

**Verification:** Re-read production migration history and original GitHub source checksums; source SQL matched production bytes at reconciliation. Google Sheets CI [run 40751281029](https://github.com/cgarness/agentflow-life-insure/actions/runs/40751281029) completed **SUCCESS (5/5 jobs)** on code SHA `9d30a8c2`: SQL/PostgREST/e2e, Deno Edge, real isolated pg_cron/pg_net, frontend focused Vitest (190 passing tests), ESLint, `npx tsc --noEmit`, app type-check against exact PR base, Vite build, and desktop/mobile (1440/390 px) browser flow. Vercel preview checks passed; no production deployment. Root `npx tsc --noEmit` is vacuous by itself, while the app type baseline check was meaningful. The final commit only updates plan/log test evidence, not tested application code.

**Risks and follow-ups:** Teo owner to fix Beneficiary Name → Full Name and review ignored address fields; Alexa FEX Aged remains v1 by choice; Alexa FEX Real Time ignores Trusted Form URL/OTP/IP (review consent-evidence implications separately). Nine historical Pilot B receipts point to absent leads; no deletion, repair or inferred cause. Do not change mapping JSON or release backend. Review PR CI, obtain Chris's distinct approval for merge and automatic Vercel production build, then verify deployment and signed-in desktop/mobile picker behavior.

**Context snapshot:** No new migrations applied, Edge deployed, Vercel config changed, or production data mutated in this task. Changes are branch-only; next action is CI review and separate merge approval.
