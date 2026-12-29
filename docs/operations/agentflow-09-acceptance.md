# AgentFlow 09 signed-in and recovery checks

These checks belong to the existing SMS eligibility job for [draft #566](https://github.com/cgarness/agentflow-life-insure/pull/566). They use the client, migrations and recovery code pinned to [2c6e13a3](https://github.com/cgarness/agentflow-life-insure/commit/2c6e13a357eb0988bf2ac30fb3d590531ad57afe). They provide partial evidence for item 09. Production remains on hold.

## Execution

The pull request job runs both original SMS histories, 128 and 136. After both succeed it starts two more independent 136-history environments. Each adds the 14 draft migrations in order. The first exercises the holding queue. The second uses the actual compiled app and local Supabase Auth. Each stage has its own database and internal network. A failure in either stage fails the job.

The existing workflow installs the pinned dependencies. To reproduce the job on an equivalent disposable Linux worker with a clean checkout of this test revision, use the workflow's Node 22, Deno 2.5.6, Playwright 1.56.1 and local Docker setup. Keep the workflow's PLAYWRIGHT_MODULE path. Use no shared configuration, credentials, customer records or live services.

```sh
AF09_RUN_ISOLATED=1 bash e2e/automations-local/run.sh sms-eligibility
```

The extra stages run automatically on the merge reference for draft #566 only. Elsewhere the explicit flag is required. Never force the history, stage or revision variables. A changed input requires review before changing any pin. A green result on another branch without both item 09 stage markers supplies no evidence for these checks.

## Isolation

- Check the reviewed Git objects, working files, historical manifest and local Docker endpoint before creating the extra fixtures. Keep scheduled jobs off and all delivery destinations inert. Stop if the internal network, database identity or local credentials cannot be verified.
- Use the test app at `http://127.0.0.1:8089` and the Auth and REST gateway at `http://127.0.0.1:54340`. The build uses a synthetic anonymous key and a fake voice implementation. Refuse the real Voice SDK, hosted Supabase URLs or another JWT in the compiled JavaScript.
- Chromium runs without a network interface other than loopback. Two local socket relays reach only the app and gateway. Block Edge calls, row events, service workers and off-site browser requests. No trace, video or persisted sign-in state. Only the local fixture process handles administrative access. Random passwords pass directly to the browser runner through a pipe.
- The scripts dispose of their own temporary resources on exit. Repeat with fresh fixtures after any failure. Preserve only the revision, workflow run, sanitized stage results and counts.

## Required evidence

**Recovery.** Require the retention SQL suite and the callback and recovery scenario to finish. Verify eight committed histories with corresponding receipts, activities and alerts, three held for review and zero dispatches. The automated runner restarts PostgREST for schema readiness. The separate local database restart exercise is additional evidence. Neither demonstrates capture if the receiver or its database is unreachable.

**Browser.** Cedar and Harbor each have one Admin, one Team Leader, one Agent on that team and a receiving Agent outside it. Each agency starts with a two-message thread and a control lead. The fixture verifies all eight ordinary accounts, no Super Admin, six messages and no existing sessions before browser sign-in.

1. Sign in through the normal form for all four roles in each agency. Verify the expected identity, scope and inbox revision. Confirm an authorized thread and require a successful scoped read that returns no rows for the other agency's lead. A failed API call cannot count as an access denial.
2. Open the owner's unread SMS alert, follow the lead link and confirm the read state persists. Verify thread and preview visibility for the Admin, leader and owner. The receiver sees a control conversation and cannot open the original.
3. Type an unsent draft. Take the receiver offline. Save the transfer in the Admin editor and confirm both ownership fields in the saved record. Require the owner and leader to lose access without a reload. Check the former owner's alert, preview, thread, draft and composer disappear.
4. Reconnect the receiver. Require the prior thread, latest preview and empty composer. Check former-owner denial again on direct navigation and after signing out and switching accounts in the receiver's browser. Require both agencies to finish, eight signed-in identities, six messages, zero calls and zero dispatches.

## Evidence limits

The offline guard, SQL fixture rehearsal and sign-in screen smoke check passed locally on December 29, 2026. Actual signed-in results must be read from the job for the exact test revision. Require both `PASS item 09 recovery` and `PASS item 09 browser` in the final SMS step. Earlier green jobs predate these stages.

The browser test covers parts of C01–C03, C12, C14 and their Harbor counterparts. Keep the 44-case matrix open for independent evidence across all surfaces, roles and counts, including search, files, recordings, exports, group access, role changes, View As and real-time events. Independent capture of incoming texts and opt-outs during an outage, release review, rollback readiness and Chris's live decision remain separate.
