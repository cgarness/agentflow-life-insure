# Item 09 · Access and permissions

December 30, 2026 Pacific. Use the reviewed tree on draft #566 for signoff. A green check on the [earlier proposal](https://github.com/cgarness/agentflow-life-insure/commit/0fa50e505135cd8d412a305e465b90199377836a) describes different software. Keep isolated and production results separate.

## What to verify

Run the two histories in `bash e2e/automations-local/run.sh sms-eligibility` on a clean disposable runner. The 128-version case retains the existing populated automation exercise. The 136-version case includes all eleven new scripts and the recording suite. On draft #566 the browser, extended and services stages use fresh isolated databases. Verify the reviewed inputs in each stage. Use only synthetic people, loopback services and inactive schedulers. Never use real destinations or production accounts.

| Area | Expected behavior in both agencies |
| --- | --- |
| Identity | Sign in as Admin, Team Leader, original Agent and receiving Agent. Refuse cross-agency reads. Sign out, reconnect and verify the new session. Test the single synthetic platform owner separately, including read-only View As and exit. |
| Transfer | Persist both ownership fields. The receiving Agent sees linked history, including older lead links. Former agents and former leaders lose access unless separately authorized. A shared number or an ambiguous link grants nothing. Check open tabs, drafts, search, previews and read status. |
| Ordinary SMS | Keep the current manual request, initial-use fields and stable ID. Recheck typed access in the app before sending and presenting results. Preserve the current sender, receiver, STOP, number assignment and voice. Verify signed ordinary and STOP callbacks before and after transfer on existing and newly added synthetic lines. No provider traffic. |
| Alerts and updates | Confirm authorized alert counts, assignment controls and delivery of unrelated controls. Check scoped rereads when message events are absent. Hide legacy previews and refuse old links after access changes. Recheck both transfer orders. |
| Groups and reporting | Reverse leadership, remove membership, change roles, refresh sessions and test the agreement. Check group controls, rankings, report totals, CSV fields and denied exports. Call credit stays with the caller. |
| Recordings | Verify initial upload and both playback formats against the call, agency, agreement and current role. Check denial after departure and signed URL expiry. Lead ownership alone never grants playback. |

An already submitted SMS stays with the current handler. This change adds no independent delivery protection or change to provider retries. Any plan requiring an interruption or writer switch needs its own review.

## Release boundary

1. Recheck the draft, main, merge result, successful checks, production domains, secondary hold, automatic deployment settings, current service versions, recoverable backup and database prerequisites before any live action. Stop on differences or unverified recovery. Require Chris’s explicit production approval for the exact candidate and database scope.
2. Match all 161 historical ledger entries to the reviewed baseline. Preserve the 23 alternate timestamps and ten other historical entries. Record the decision about the December 1 containment evidence. The original standalone file was unavailable. Verify the recorded digest, current row security and grants again. Never replay earlier files, repair history or use a bulk migration push.
3. Limit database work to the eleven migrations listed in the [plan](../../implementation_plan.md), with matching hashes in ascending order. Use one reviewed transaction with its version records and bounded lock waits. Stop on a collision, drift, active conflict or failed check. Roll back before commit if any check fails. Keep incoming traffic on its existing path. Do not deploy Edge Functions, change Twilio or pause inbound handling.
4. Confirm the database receipts, policies, advisors and health. Release only the matching primary frontend after the database checks pass. Verify served code on the primary domains and preserve the secondary hold. Check current sessions, transferred history, denial, alerts, reports and recording behavior without triggering real messages. Track any pending verification.
5. After commit, keep tightened permissions in place. Hold promotion or return to a previously verified compatible frontend if necessary. Stop and review a targeted correction if the previous UI is incompatible. Never widen access or restore a stale database over newer messages. Confirm live evidence before closing item 09.
