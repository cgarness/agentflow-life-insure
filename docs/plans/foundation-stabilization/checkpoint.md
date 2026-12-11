# SEC-02b production closeout · December 11, 2026 Pacific

**Verified live. Source reconciliation awaits approval. AgentFlow remains NOT READY and the feature freeze continues.** This checkpoint supersedes the earlier local planning notes below.

Chris Garness accepted the risk to unknown direct callers, then approved one deployment of accept-invite, the two non-writing checks, advisor reads and 30 minutes of observation. Production activated v69 at 12:42:52 p.m. Pacific. The preflight and generic 410 checks passed. Only the two probes matched through 1:12:52 p.m. The full source and settings still matched after delayed log review. [Evidence and limitations](verification-matrix.md#sec-02b-production-verification)

## Resume here

1. Obtain separate authorization for source publication. GitHub main remained at [4067d620](https://github.com/cgarness/agentflow-life-insure/commit/4067d6206c305646710374fa8259fa233ae03781) with the old writer. Use the reviewed candidate `524649ab` plus these local records. Review the exact branch, workflow triggers, automatic deployments, settings and preview isolation before publishing. Keep merge and promotion decisions separate.
2. Preserve the 2,718-byte refusal, JWT verification and website signup. Never redeploy the v68 writer. Read back any uncertain state before further action. Additional deployment, new signup tests or account intervention require separate approval.
3. Scope the [open signup findings](findings.md) separately. A failed release can consume an invitation without creating an account. A mail refusal can strand an unconfirmed user behind a sent-message screen. Trusted profile creation, issuer restrictions, token access and claim ownership still need work. Keep FND-01c, FND-02, the database branch failure and other foundation gates open.

---

# Foundation checkpoint · December 11, 2026 Pacific

**SEC-02b verified locally. Production v68 remains open. AgentFlow is NOT READY. The feature freeze continues.** This section supersedes older next-action notes. Chris approved the eight-file local repair and tests only. No branch publication, PR, deployment, settings write, migration, live invocation or actual communication in this batch.

## Previous merge closed

[PR #558](https://github.com/cgarness/agentflow-life-insure/pull/558) merged on December 10 at 22:37:30 PST. Main `4067d6206c305646710374fa8259fa233ae03781` shares tree `c38d3c64bd3c954257f7d3f8a0c6e6a65469c9f2` with the tested head `7b6e1dcf6a0a79d582b40c27ce79025e4197f3b2`. Its seven PR jobs passed. Both Vercel builds staged under temporary controls. Both switches were restored. All four aliases stayed on the prior deployments. There was no promotion or Supabase write. The verified merge receipt SHA-256 is `5eb39d6fe27483fd65ae6307f086466c3dd7aac9145f25861cfc7c98ece9b66e`.

## Current candidate

The separate legacy acceptance action receives a generic 410 before secret access, client construction or token resolution. The candidate contains only the invitation read. Existing web links use the independent RPC, signup page and create-user. Preserve that route, the separate agency-group flow, the direct registration shutdown, the SEC-01 refusal and SEC-02a non-invite guard.

The [verification matrix](verification-matrix.md#sec-02b-local-verification) separates actual callback tests from future hosted proof. The live v68 provider digest is `bbb80ce1f8b5a92ce65b0fda4bc6b68c5df5b5a2a749aded28be3935922fe17b`. Preserve JWT verification and no deployed import map. No change to create-user or its two differing mail modules.

## Resume here

1. Confirm whether external clients still use the old action or obtain Chris's explicit acceptance that a release may interrupt them. Keep the tested web invitation path available. The current approval covers local work only.
2. Define a separate native rehearsal with isolated Auth and PostgreSQL, a real Edge worker, fake providers, stopped schedules and denied external egress. Exercise two agencies, concurrent refusals, account and invitation state, notifications and provider queues. Prove legitimate invited confirmation and login. Do not restore the old writer during recovery.
3. Obtain separate GitHub and production decisions. Recheck exact source, imports, settings, caller impact, readbacks and recovery before any release. The [findings](findings.md) for trusted creation, issuer permissions, token visibility and recovery in create-user remain open. Keep FND-01c, FND-02, the Supabase branch failure and remaining gates open.

---

# SEC-02a local checkpoint · December 10, 2026 Pacific

**NOT READY. The feature freeze continues.** Chris approved the ten-path local package. Codex prepared it on `local/sec-02a-invitation-only` from the exact PR #557 merge below. This checkpoint supersedes the next-action notes in the historical records. The prior local PR #557 closeout is preserved once in the plan, checkpoint and work log. Closeout patch SHA-256 `87794771b874bdaeb36c86b183c2049f9f487479ef3083f27807665d8d4490fb`.

**Separate production containment.** At 20:44 PST on December 10, Chris's earlier approval covered one Supabase Auth setting. The saved value of Allow new users to sign up was OFF after reload. Existing email login and confirmation remained enabled. No live invitation or delivery test ran. Receipt SHA-256 `715c689f1d7b52eeb3a380e9c90ce04a598e888b15bf0846e207181e67f80071`. Keep public signup off. The [open findings](findings.md) explain why the privileged routes and profile trigger still need work.

**Source and tests.** The 21:27 PST management read of create-user v79 matched the four-file inventory. Index SHA-256 `fd99c905522a1e99fbca3e565d95098978d6eeefe834313a9492d7dfa3d3104c`. Local candidate index SHA-256 `0d57dda3afac55dafec98094bfa49f000e009670e1f46113830e8c3acb771089`. The normalized entrypoint logic matches. A raw Edge deployment is out of scope. The two email modules differ, so require full bundle and recovery review before considering one.

The [verification matrix](verification-matrix.md#sec-02a-local-verification) records 31 Deno scenarios on each source, eight failure controls, 61 browser tests on each tree, identical app and lint diagnostics and 58 identical build files. Root TypeScript passed. Application TypeScript still exits 2 and lint exits 1. This package has no remote CI, PR, deployment, migration, new production setting, live endpoint invocation or provider traffic.

**Resume here.** Chris may authorize a dedicated D6 source publication after pre-push checks. Recheck the exact main tree and candidate, read deployment settings and ensure preview isolation before publishing. A branch exclusion for an earlier integration does not cover a new name. Do not deploy an Edge function to resolve source drift. Next isolate SEC-02b legacy acceptance, external caller impact, token and issuer privileges, trusted grants and claim recovery. Preserve the separate SEC-01 refusal. FND-02, FND-01c and all remaining foundation gates stay open.

---

# Foundation checkpoint · December 10, 2026 Pacific

**PR #557 merged. AgentFlow remains NOT READY. The feature freeze continues.** This entry supersedes the publication and integration steps in the historical checkpoints below. Chris Garness approved the controlled merge, temporary Vercel settings, limited recovery and closeout. [GitHub receipt](https://github.com/cgarness/agentflow-life-insure/pull/557#issuecomment-7609755529)

## Verified integration and checks

At 20:21:12 PST on December 10 (04:21:12 UTC on December 11), GitHub merged [`5dd7d2c0386ef58b8f992383e60ac502582605ad`](https://github.com/cgarness/agentflow-life-insure/commit/5dd7d2c0386ef58b8f992383e60ac502582605ad). The parents in order were `3a53e40bcee557063c2b822e61cd986404921855` and `18463173bfeea13f2ee2fd181dc3025a6a8b2ecd`. The 15-file candidate, tested integration commit `a25483212f7f9d73da0b137e48ac5b533d06ee6d` and actual merge share tree `8f8ce860867f20639a46463103efddd5cc60f5de`.

All 12 pull request Actions jobs in seven workflows passed on attempt one. Supabase Preview was skipped. The [Reports run](https://github.com/cgarness/agentflow-life-insure/actions/runs/47856577907) produced artifact `16077054101`, SHA-256 `22256de8873274fa28e41479e9cb3e695ab2b95fd47c4d12cf14d53b74b98c29`. All 535 Vitest files passed with 7,771 passing cases, 38 unchanged pending cases, zero failures and zero reported unhandled errors. Root `npx tsc --noEmit` exited 0. The application check exited 2 with the same 73 diagnostics in 45 files and byte-identical output. The 56-request retirement rehearsal remains local evidence. No Actions workflow ran on the resulting merge SHA. Both Vercel statuses succeeded.

## Production controls and readbacks

Both Vercel projects tracked `main` with Auto-assign Custom Production Domains initially ON. On December 11 UTC, dashboard reads confirmed both OFF at 04:20:53. Both merge-created builds were READY and staged by 04:21:55. With no pending production builds or active rollouts, Codex restored both settings to ON and verified them at 04:22:21. The 04:22:24 readback confirmed the same serving assignments and alias update times.

| Project | Staged build for the merge | Existing deployment still serving | Aliases |
| --- | --- | --- | --- |
| `agentflow` | `dpl_GHFxZwrznnqicWrMLXK2TboCoypU` | `dpl_FcHrhnPabhLCjmCevgSD5aLYuEi3` | `www.fflagent.com`, `fflagent.com`, `agentflow-eta.vercel.app` |
| `agentflow-life-insure` | `dpl_DDQ1hUZ88WZLTckSd4woWgibXUb9` | `dpl_AZJBP5RyxqPhDo28ua7u4hLvP2JF` | `agentflow-life-insure.vercel.app` |

Supabase Deploy to production and Automatic branching remained OFF. Management reads confirmed ACTIVE `create-organization` v79, identical to the merged 466-byte file with SHA-256 `9399323a815a1cfc9d8f1a7e7de41db727f88a8fa2c1069a6aa04de860e62b3e`, `verify_jwt=false` and no import map. The 85 active Edge functions and all 416 migration entries through `20261206033345` were unchanged. The default branch still reports `MIGRATIONS_FAILED`. No alias recovery, promotion, manual deployment, production endpoint request or Supabase mutation took place.

## Resume here

Keep the standalone refusal in place during recovery. Scope SEC-02 to reconcile the invitation-only `create-user` guard, then separately review legacy invitation acceptance. FND-02 owns durable application and native CI checks. Keep FND-01c, the pending test dispositions, existing type and lint debt, unmatched Edge names, dialer and Training reviews, migration replay, recovery and product proof open. Chris retains release and feature-unlock authority. These three local documentation additions are outside the merged tree.

---

# SEC-01 production checkpoint · December 6, 2026 UTC

**Source publication · December 6, 2026 Pacific.** Chris authorized the named `integration/foundation-sec01-reconciliation-20261206` branch, its exact Vercel exclusion and a draft PR against `main` from the verified release-record commit `1c22469780463d9940fdeb667fa38bb98aa9ae59`. After publication, record the resulting Git identities, CI conclusions and management readbacks against the draft PR. The integration decision remains with Chris. FND-02 owns durable CI coverage for the native retirement test.

**Production v79 serves the retired operation. AgentFlow remains NOT READY and feature implementation stays paused.** Chris Garness accepted the remaining unknown-caller impact and authorized one targeted deployment, two bodyless smokes and 30 minutes of observation. Codex used that deployment authority once. The approved project, function ID, file array, source and provider hashes are in the [release manifest](release-plan.md).

- **Changes and source.** The deployment used the exact reviewed source at `3bacce0feb3a5ec68b4c47fb460b561b8ec802bc`. Local release documentation is on `local/sec-01-retirement`, based on `ad89af0ca997494af4866bcd7dcca0ad3b4ecdbd`, tree `52d6ca7f9ed9641c0fb7d556f2e9efa503c804c7`. Remote main at preflight was `3a53e40bcee557063c2b822e61cd986404921855` and still contained the privileged preimage. Publication and integration were outstanding at release closeout.
- **Production verification.** Activated at 17:13:57.415 UTC. Two complete management reads verified the singleton, its exact source and entrypoint, ACTIVE v79, `verify_jwt=false`, no import map and the provider bundle hash. Anonymous bodyless OPTIONS 200 and GET 410 both passed once. No provisioning payload, migration, database or Storage mutation, signup test, other deployment or Vercel action was performed by the release operator.
- **Local verification.** Both required TypeScript commands ran on the pinned toolchain. Root exited 0. App exited 2 with byte-identical inherited diagnostics. Full product regression, recovery and final readiness are still open. FND-01c, the failed Supabase branch, unmatched Edge functions, SEC-02 and SEC-03 retain their previous scopes.
- **Monitoring and custody.** Completed 17:13:57.415–17:43:57.415 UTC. Only the two v79 smokes matched. No additional caller impact or organic signup appeared in the monitored sources. The delayed read agreed and a final management read still showed ACTIVE v79. The portable record is `observation/observation-summary.json` in `sec-01-production-receipt.zip`, SHA-256 `af7fe41aa2ca8fe2ddd8958d88ed68675396ec1c1df252477ed0129911627925` for that JSON member. The operator copy is under `/workspace/sec01-release-evidence/`. The private preimage is held separately. Deployment and smoke allowances have been used. [Verification matrix](verification-matrix.md)
- **Next action.** Finish the pre-push control readbacks and publish the approved draft PR. Obtain separate authorization before integrating the verified refusal into main. Keep the operation closed in any recovery. Continue SEC-02 as a separately scoped security package. Chris retains release and feature-unlock authority.

## Historical checkpoint before production approval

**Local verified retirement candidate. Production remains open at v78. AgentFlow is NOT READY.** Chris Garness approved local implementation and native rehearsal in his reply to the FND-00/FND-01 closeout. That approval includes management reads, synthetic native tests, FND runner documentation and downloadable handoff. Production retirement, unknown-caller disruption, publishing, merging, deployment, settings changes and real communications need separate authority. This entry supersedes the historical next action below.

- **Source and custody.** Local branch `local/sec-01-retirement` started at FND tip `57b965ebbad7b74189f8a624f5681955482b5899`; remote main rechecked at `3a53e40bcee557063c2b822e61cd986404921855`. Code/test commit `3bacce0feb3a5ec68b4c47fb460b561b8ec802bc`, tree `451edfca82a690827c0f739dfa46369b719fe0cf`. The branch's following documentation commit supplies this packet. FND's prior local branch, original patch and receipt archive are preserved.
- **Change.** Only production source changed is `supabase/functions/create-organization/index.ts`. The singleton source matches approved SHA-256 `9399323a815a1cfc9d8f1a7e7de41db727f88a8fa2c1069a6aa04de860e62b3e`. OPTIONS remains compatible; all other handler methods refuse with 410. Proposed production target, file-array hash, user impact, gates, readbacks and fail-closed recovery are in the [release packet](release-plan.md). Dated AGENT_RULES release note remains proposed upon verified release.
- **Evidence.** Deno 2.5.6 check/lint and native 56-request matrix passed. The independent database observer matched all 17 relation fingerprints. The genuine Supabase user-worker run passed seven method checks. Canonical signup and genuine local sign-ins were exercised in fenced GoTrue/PostgREST/Postgres services. Both signup sessions and five additional active, downgraded, inactive or revoked session scenarios returned OPTIONS 200 and operation 410. Four relevant frontend suites passed 61/61. Root tsc exited 0; app tsc exited 2 with the same 73 diagnostics in 45 files. Independent review verified the source, bundle and limits of each test layer. [Test records and FND bootstrap](verification-matrix.md#clean-reproduction-of-fnd-01)
- **Caller decision.** Seven days of sanitized logs contained one matching OPTIONS 200; production cron and routine catalog checks found no literal reference. Control Center's reachability display is a separate inventory follow-up. Dynamic, external and infrequent consumers remain unverified. Chris has not accepted disruption. No remote branch, PR, merge, migration, setting change, restore, Edge deployment, live function smoke, call or provider submission occurred.
- **Handoff and next action.** Save the owner-authenticated downloadable `agentflow-foundation-handoff.zip`. It contains both base-relative patches, standalone release packet, exact reproduction scripts, verification ZIPs and file checksums. Apply `fnd-00-01.patch` at the recorded main, then `sec-01.patch`. Chris/provisioning owner resolves caller impact; only then refresh the packet and seek exact approval for one targeted deployment. FND-01c, failed Supabase default branch, unmatched Edge functions, release controls and all remaining readiness gates stay open. Feature freeze stays in effect.

---

# Foundation stabilization checkpoint

**December 6, 2026 UTC · Local batch · NOT READY.** Chris Garness is the release authority. Codex is the integration owner. Feature implementation remains paused, including the Automations expansion. Existing provider delivery, enrollment and calling retain their operational settings.

## Resume here

Source branch `local/foundation-fnd00-fnd01` is local to `/workspace/agentflow-foundation`. Its base is `3a53e40bcee557063c2b822e61cd986404921855`, tree `eee1d4a279f409dfdd12f69c1b9f6bc3bddcbf62`. The disposable baseline checkout at `/tmp/agentflow-baseline` shares the locked dependency installation with the candidate. The inspection clone obtained full main history and a pinned origin/main so the original baseline retention comparison and other history-dependent cases could execute. GitHub main, the newest work log and the existing root plan were rechecked before editing. The first changed file was `implementation_plan.md`.

**Approval provenance.** Chris's reply following the December 6 Phase 0 proposal approved the exact FND-00/FND-01 file list, isolated worktree, Node 22.16.0, locked npm install, local baseline and candidate verification, and SEC-01 caller review and containment planning. Conditions include review before adding test paths, genuine assertion execution, synthetic controlled transport, immutable historical retention provenance and explicit reporting of inherited failures. Remote publication, PR creation, merges, configuration, production operations, real communications and native backend setup are outside this authorization. PR #556's earlier integration approval is recorded in the preceding work log. No additional approval is needed to finish this local batch.

**Evidence** — [Baseline and service readbacks](baseline.md) · [Findings and SEC-01 release packet](findings.md#sec-01-containment-and-release-packet) · [Verification matrix](verification-matrix.md). Machine receipts, exact invocations and SHA-256 evidence are under `/workspace/agentflow-evidence/` in this Cloud workspace. For resumption from another executor, use the local patch, verification record and pinned main revision together; confirm file hashes and current release controls before publishing.

## Local closeout

FND-00 records commit `55160ec49f60ba2b24f1d89e51ddaa4532908cc2`. FND-01 test inputs are recorded in `1623004d07c3c74015008f21f6ae8dff72274d31`, tree `1e72c88aaf474eb9cde5eaad5e3db36f5a77a7e6`. The four test/fixture files are byte-identical to those exercised by the final run. The final documentation commit on this branch follows that revision. PR, remote branch, migration, deployment and release IDs for this batch: none.

| Check | Local closeout |
| --- | --- |
| Focused FND-01 | 9 files, 153 passed including 73 newly executing cases and 80 retention cases. Exit 0. |
| Full candidate | Exit 0. 535 files, 7,771 passed, 0 failed files/assertions, 38 pending, 0 reported unhandled errors. All 38 pending names match the original artifact. Full JSON SHA-256 `d2e886f596e8b5c4ce54bf8a7c67c03fa2835d316d5fe02bbc2dc170610882ba`. |
| TypeScript and lint | Root tsc 0; app tsc 2 with 73 inherited diagnostics/45 paths, log identical to historical CI. Lint exit 1 on both trees, identical 10 errors / 147 warnings. |
| Production build | Exit 0 on both trees. All 58 built files match byte-for-byte. |
| Evidence | Local evidence archive `/workspace/agentflow-evidence/fnd-00-01-verification.zip`, SHA-256 `de2c30d9607eef63ff8137eb6fa4240f7c5c57e8a8cf432957f1989d62c5d0e8`. Review patch `/workspace/agentflow-evidence/fnd-00-01.patch` applies against the exact base. |

The first complete baseline and candidate attempts retain their exit-1 receipts. Child process pipes were denied and historical comparison objects were absent from main ancestry. Fetching the original objects and retaining an OS-level socket fence while enabling local subprocess IPC resolved those test prerequisites. All 49 cases in the five affected candidate files passed before the final complete rerun. Two baseline UI files additionally showed three intermittent failures; they passed on candidate and in the targeted baseline repeat. Track their cause in FND-01c. Whole-product readiness, dedicated-environment coverage of pending cases and production release remain open.

## Decisions

- The eight collection failures were removed by synthetic Vitest configuration. Real application modules and existing per-test doubles exercise the original assertions. The shared setup fails on unexpected browser fetch, XHR, WebSocket and available sendBeacon operations even when the application catches the error. The opt-in hierarchy integration test has a loopback HTTP exception with redirects disabled. Process-level isolation during these runs comes from the sandbox and the stripped runner environment.
- The mandatory retention comparison uses repository commit `1b93f89f990b1482d90bf935633594c2851b8da8`, blob `6742882905812ca569b35917c9d189f501a55700`; the 3,487-byte fixture has SHA-256 `0de994f14c9bc147c672e10c82efce801cf39eda9c52085e6d45938350cf1f77`. The test checks the digest, unique boundaries, exact allowed insertions and every remaining byte. This anchors the protected source independently of Git availability during test execution.
- SEC-01 has a known Control Center OPTIONS caller. The proposed compatibility-preserving retirement denies the provisioning operation while preserving the preflight. External and scheduler ownership evidence remains open. Chris owns the business decision if a legitimate provisioning consumer surfaces. See the release packet for the complete proposed source and native proof required.
- No native services were started. No production migration, Edge deployment, storage change, restore, release, alias movement or external communication occurred. Keep the failed default-branch migration status and the nine live-only/two source-only function names open. Preview isolation, current Vercel automatic domain assignment, Supabase Git controls, billing status, backup inventory and tested recovery remain release blockers.

## Next bounded work

First present the SEC-01 local implementation and native rehearsal scope for review. Obtain external caller ownership and scheduler/aggregate usage evidence, or an explicit emergency containment decision, before targeting production. The packet lists the future files, exact proposed one-file denial bundle, deployment target, expected effect and fail-closed recovery. The independent CI workstream is FND-02: propose a package script for the real app typecheck and reliable config/dependency trigger coverage with tested missing-evidence handling. Preserve comparison enforcement while inherited debt is repaired. Check the newest plan, log, checkpoint and remote head before either batch.
