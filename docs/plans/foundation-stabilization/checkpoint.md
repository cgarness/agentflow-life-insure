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
