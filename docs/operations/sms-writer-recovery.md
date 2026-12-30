# December 30 · Independent archive and recovery rehearsal

Use the existing Deno 2.9.6 command below on a disposable host. The verified local process configuration now includes an archive URL and a separate request secret. The archive runs on loopback with its own private directory and key. Start it before intake. Only the offline recovery command may open the encrypted bodies for restoration. See the executable example in `scripts/tests/automations/sms-intake-archive.ts`. Reserve a new empty restore location and use a fresh journal key. Do not replace a surviving journal. Recover the archive key from a separately controlled source. Refuse a wrong key and retain both copies until reconciled.

The signed supervisor option asks the assignments service to approve the boot ID, inventory revision, inventory signature and exact callback. A signed response must arrive in two seconds and may authorize up to 30 seconds. Changes require fresh verification. In this mode there is no fallback to a permission file. A missing or invalid decision pauses handoff. The explicit .pause file takes precedence in both modes. A verified addition, reactivation or reconnect does not require manually rewriting a grant. The decision service here is synthetic. An external line cannot be covered until routed.

On loss of the archive, hold handoff and reconcile pending copies from the surviving journal. Confirm both stored events and attempted handoffs before opening admission. Restore STOP and ordinary bodies from independently encrypted records. Process opt-outs first. Never submit an uncertain attempted delivery to obtain a new receipt. Missing evidence, a stale copy, an unidentified owner, an unresolved attempt or a conflicting callback leaves the affected scope paused.

The outage job uses a new isolated database, a copy of the receipt and STOP evidence, a real database shutdown, a fresh REST readiness check and restoration into a separate schema. It checks the older writer refusal and the active writer, then explicitly returns to paused on conflicting evidence. The snapshot contains four proof tables and a sentinel. This is not a complete production backup. Preserve the earlier full database restore exercise as separate evidence. Time each step and distinguish synthetic controls from actual provider confirmation.

In the existing dedicated rehearsal project, the first 13 draft changes matched. Only the retention SQL was installed. The service-only SQL suite ended in rollback. A separate rollback-only test returned four authenticated encrypted deliveries for offline verification. Both STOPs and both replies were recovered. Wrong keys and wrong agency bindings failed. All queue, writer gate, receipt, dispatch and message counts returned to zero. No recording migration was applied there.

The 23 current numbers still point to the original receiver without a backup destination. Startup, supervision, key custody, independent storage, confirmation of current provider routes and a measured production pause remain deployment decisions. Do not transfer test keys, test URLs or fixture claims to a live environment.

# Recovering manual and inbound SMS across releases

## Standalone process rehearsal · December 29, 2026 Pacific

**Local testing only. S1 stays blocked.** The rehearsal starts a private SMS receiver as a child process and uses three synthetic HTTP sources on the same machine. No production service is running here. Do not give this command real tokens or customer records.

From the repository root with existing dependencies, a populated local cache and Deno 2.9.6 on Linux, run the following in an isolated shell. The fixture creates test keys, approvals and disposable files, then removes only its own temporary directory.

```bash
DENO_BIN="$(realpath "$(command -v deno)")"
PGOPTIONS='-c agentflow.synthetic_channels=on' "$DENO_BIN" run \
  --no-lock --cached-only --node-modules-dir=manual --import-map=e2e/automations-local/import-map.json \
  --allow-env=PGOPTIONS --allow-net=127.0.0.1 --allow-run="$DENO_BIN" \
  --allow-read --allow-write=/tmp --allow-sys scripts/tests/automations/sms-intake-service.ts
```

The isolated GitHub runner checks the service tree and test file identities and continues to run the existing contract, recovery and browser cases. Its older runtime does not execute this SQLite process drill.

### Startup and observation

- The fixture launches `services/sms-intake/main.ts` with the absolute private JSON path. Use `--init` only for a brand-new journal. A missing or wrong journal, unsafe permissions or concurrent owner must stop startup. The child receives no inherited environment, network access beyond loopback or file access outside its private test directory at runtime.
- The fixture is the configuration example. Use version `local-09`, a directory with mode 0700 and files with mode 0600. Keep the journal in that directory. Use four separate random 32-byte base64 keys for journal encryption, signed handoff, route control and source requests. Resolve test provider tokens per account. Configure four distinct loopback ports for the receiver, assignments, provider and primary. Only the callback includes the path `/v1/inbound`.
- The worker serializes refresh, signed route changes and recovery. It polls both paginated inventories at the configured interval after a sweep. The fixture uses 500 ms. A simulated SMS-only correction requires a new comparison of both sources, a conditional write and readback. Refresh continues during the recovery pause. A purchase is never repeated.
- Poll `GET /health` for process identity, revision, pause state, inventory freshness, verified line count, held agency count and journal totals. Watch for growing queue age, reader errors, unresolved claims, review entries and conflicts. A 200 response proves only that the process answers. Each agency still needs fresh writer and receipt evidence. The test limits are 1,024 rows per inventory, 4,096 receipts per response and 512 KiB per source body. Larger or incomplete results block the affected checks.

### Independent record of arrivals

A STOP may have reached the receiver after a cold backup while the primary was down. Both copies can then agree on an empty history. A grant alone cannot clear this hold.

- The simulator independently retains the fingerprint and STOP flag for each distinct signed delivery before sending it to the receiver. Its private `GET /v1/captures` test contract returns complete per-agency records for the requested revision. This endpoint is a fixture. It makes no assumption that Twilio provides this record.
- Compare those identities and flags with the journal, including conflicts, on every recovery and admission check. The independent list and primary evidence must both be complete, unique and at most two seconds old. Missing, partial or mismatched evidence keeps that agency on hold. Monitor the cumulative `evidenceHolds` and `errors` counters as well as queue age.
- The comparison detects missing entries. It cannot recover a missing body. Before release, prove that the independent record and original encrypted deliveries can both be recovered even if a disk or process is lost. Reconcile using the intact original in isolation. Never clear a STOP because an older copy lacks it.

### Pause, restore and rollback

1. Start paused. Require complete matching inventories, verified ownership and current primary evidence. The fixture writes a private file beside the configuration with the suffix `.permit`, containing the current `boot`, `revision` and `expiresAt` in Unix milliseconds within five minutes of writing. A restart or new revision requires a new decision for this entire lab process. The test supplies the grants automatically. The global pause and short expiry are rehearsal controls. Unattended production enrollment still needs a supervised release design. Removing the grant stops new handoffs and admission. Wait for any existing claim to settle.
2. Keep accepting authenticated replies on known bindings while paused. A saved event alone does not justify a success acknowledgment. An unconfirmed reply receives 503. The primary must independently confirm the exact receipt and any STOP action. Preserve unknown outcomes for review. Never clear an opt-out or transfer a queued event because the same digits reappeared.
3. For a cold copy, isolate the test traffic, pause, send SIGTERM and wait for clean exit. Preserve the original journal. Copy the closed database to a new private path and recover the matching key independently. Stop on a missing key, incorrect identity, an unclean copy or any unexplained difference. Never use `--init` to recover. Restore the last verified compatible version against a separate copy for rollback.
4. Compare the full event and receipt inventories, including unresolved claims and STOP records, before authorizing recovery. The fixture deliberately supplies a grant to an older copy to verify it cannot replay already committed events. Confirm STOP first, exactly one effect per verified delivery and no extra handoff on duplicate callbacks. Keep affected agencies paused if counts or identities differ.
5. Maintain the production hold until independently hosted sources, durable storage, monitoring, key custody, fresh provider readback, an integrated timed restore and rollback and the remaining signed-in checks are proven. Follow the separate approval process for any hosted work. An outside number must be routed before its first reply can be protected.

## Automatic enrollment · Local only over 6420a850 · December 29, 2026 Pacific

**S1 remains blocked.** The procedures below describe prerequisites for a separate, approved rehearsal. This version supplies the inventory logic and interfaces. Its simulated sources, private journal and two local processes do not establish an independent production service. Older instructions referring to startup lists apply only to the original loopback fixture.

### What must be in place

1. Provide a separate fault domain, private durable journal, backup and key recovery, clock monitoring, a supervised scheduler and alerting for missing pages, stale evidence, holds, route changes and receipt differences. Keep credentials server-side. Obtain an independent signing credential resolver by provider account. Persist no provider token in the journal.
2. Implement the two trusted, paginated readers in `InventorySource`. Compare complete agency assignments against provider records at a coordinated, increasing revision with accurate observation times. Include every account, agency, number ID, phone number, SMS capability, service or explicit absence of service, ownership period UUID and acquisition receipt. Check effective service routing and POST settings even if the number’s own callback matches. Supply a conditional SMS-only `install` adapter for external additions or reactivation. Revalidate the expected owner and revision immediately before writing. Use `noWrite` only for a definitive, matching terminal record of no change. An unavailable receipt cannot settle an operation.
3. The proposed server configuration requires `SMS_INTAKE_GATE=v1`, the exact HTTPS `SMS_INTAKE_CALLBACK_URL` ending in `/v1/inbound` with any signed query preserved, the same origin at `/v1/admit` for `SMS_INTAKE_GATE_URL`, and `SMS_INTAKE_SECRET` for forwarding and admission. Only setup writers and the intake service need the separate `SMS_INTAKE_CONTROL_SECRET` for signed POST requests to `/v1/routes`. Use distinct private 32-byte keys encoded in canonical base64. Keep `SMS_INBOUND_RETENTION=v1` and its independent `SMS_INBOUND_RETENTION_KEY` for the primary queue. Use separate journal key material. Partial protection settings must stop protected operations. The fully unconfigured direct route is a compatibility path, never a recovery strategy.
4. Construct `RouteInventory(journal, exactCallback, source)`, await `inventory.start()` and pass the same instance to `receiver` and the `reconcileOne` handoff. Supply the receiver with the exact callback, admission secret, control secret and authoritative evidence. Enable the capture hook only when the primary is ready. Startup and change checks are supplemented by refreshes every ten seconds by default. Evidence expires after thirty seconds. Validate readiness independently of process health.

### Operation and recovery

- Verify the entire current inventory before cutover. The earlier 23 lines are a historical count. Require zero unexplained discrepancies across active, disconnected, transferred and service-managed lines. Keep voice-only controls out of SMS. Review every dependent Edge bundle, including setup, attachment, repair, URL maintenance, inbound handling and all senders. Preserve voice, caller ID, status handling, dialer behavior and telemetry.
- Reserve capture before a managed purchase, targeted ownership repair, fleet repair or bulk SMS URL update. Include automatic and manual service attachment. Require a bound receipt and independent readback after every change. Refresh the evidence between writes. A lost response must never lead to another purchase. Bulk SMS maintenance requires a current Super Admin profile. No user receives an additional role.
- Pre-register outside additions before use if the first reply must be covered. Periodic discovery can identify changes later. A receiver cannot retain a callback that never reached it. Retain signed early deliveries privately until the correct organization, period and receipt are verified. Quarantine ambiguity, including events from an old account or service. Never transfer earlier holds or customer history based on a reused number alone.
- Verify the selected sender, account, agency, effective service and recipient before authorization and again immediately before submission. Hold affected sends while evidence is incomplete. Prioritize verified STOP requests, including when an older event is quarantined. Never automatically opt a recipient back in. Maintain existing consent, A2P, quiet hours, DNC, contact ID and request ID controls.
- Keep all senders paused on restore or rollback until ownership, journal entries, suppression, receipts and primary history reconcile. Preserve the receiver through cutover and version overlap. Drain verified events once. Investigate conflicting or missing receipts without replaying uncertain effects. Repeat the independent timed restore and rollback drill before release.

### Local outage evidence

PostgreSQL 17.6 and PostgREST 12.2.12 used synthetic records in two agencies. Four messages arrived during a database outage, plus a new line’s first reply and STOP. Four more arrived while the primary HTTP receiver was down. All ten recovered. A ready control and paused-writer control brought the total to twelve unique receipts, histories, activities and inbound alerts, with twelve inert workflow observations. Five opt-out requests suppressed three contacts. Eighteen repeated acknowledgments produced no duplicate effects. A lost receipt recovered and two workers produced one claim winner. An older restore lacked eight receipts and retried none. Calls, dispatches and unexpected external requests were all zero.

## Item 09 · Local intake rehearsal over e9fc3d9a · December 29, 2026 Pacific

**Keep S1 on hold.** The private intake adapter has only run in isolation. Its separate encrypted SQLite journal was on the same machine as the primary database. It cannot protect a callback that never reaches it. The earlier queue alone also depends on a reachable primary receiver and database. No live line has been redirected. The older procedure below still applies to direct traffic.

### Conditions for a future rehearsal

1. Use a separately operated receiver and persistent volume with monitored storage, backups, restore tests, key custody and an approved retention period. Supply an independent, complete map of account, service, line, credential and organization. Confirm the exact signed callback URL, including any query. Check all 23 existing lines and the provisioning and URL update paths for future lines. Stop on a missing, duplicated or ambiguous route.
2. Supply a trusted reader for the full receipt and opt-out inventory per organization and active revision. Reconcile all instances against the same pause. The lab used synthetic routes and local evidence. The adapter is not a hosted listener or a scheduled worker. A second host, inventory service, operator and provider routing remain outstanding.
3. Keep gate configuration together. With all four intake values absent, the old sender behavior remains. For the isolated gate use `SMS_INTAKE_GATE=v1`, `SMS_INTAKE_CALLBACK_URL` on the exact HTTPS path `/v1/inbound`, `SMS_INTAKE_GATE_URL` on the same origin at `/v1/admit`, and a distinct base64 32-byte `SMS_INTAKE_SECRET`. Keep `SMS_INBOUND_RETENTION=v1`, its separate `SMS_INBOUND_RETENTION_KEY` and a third journal key independent. Keep keys off clients and out of logs. Reject partial settings. Never remove the gate to clear a hold.
4. Inventory the six senders before any later rollout. Check `twilio-sms`, `workflow-executor`, `clearpath-lead-alert`, `sms-consent-worker`, `automation-organization-worker` and `workflow-resume-paused` including shared imports. Pair the webhook and recovery worker with the same reviewed revision. Cover all old processes, queued work and manual, first-use, shadow, managed and legacy paths. Neither an inactive gate nor a successful build proves these are paused.

### Pause and reconcile in isolation

- Disable outbound work and drain outstanding submissions. Keep contact and request IDs. Record attempts, in-flight counts and independent outcomes. Omit `onCaptured` while writers are unavailable. Keep the receiver and journal running. Validate the exact provider request before durable capture. Protect opt-outs immediately by organization and sender. A journal entry alone does not authorize a successful callback response. Require current proof of the matching committed receipt and any applicable suppression.
- Record total, pending, active, review, confirmed, conflicts, stops and oldest outstanding age per agency. Inspect storage health and the evidence source. Escalate any conflict, missing receipt, lost key, stopped listener, failed write or unexplained backlog to the release operator. Keep sending paused through uncertain outcomes. Preserve the journal, keys and snapshots.
- After validating the primary inventory, the operator can run `reconcileOne` for one pending delivery in one organization. Process opt-outs first. A single claim expires after 30 seconds. The relay request times out after eight seconds. A missing or mismatched acknowledgment goes to review. Only matching independent committed evidence can clear uncertainty through operator reconciliation. No automatic retry, automatic opt-in or re-creation from a missing row. Check the primary worker separately for paused writes.
- After a restore compare both inventories, suppression state, timelines, dismissed alerts and the independent provider record. Keep every unresolved intent held. Verify zero pending, active, review and conflicting items before reopening. Require complete evidence no more than two seconds old and a fresh decision for the destination immediately before each handoff. A STOP remains binding after a healthy check. Never test with a real send. Reopening any live path requires Chris's separate approval.

### Local evidence and limits

In the isolated harness, `checkIntakeRecovery(lab)` ran with both local SQL and PostgREST transports. For each run, four requests arrived during database shutdown and four with the primary listener absent. Two agencies recovered eight histories plus two controls, with receipts, activities and alerts. Four opt-out requests suppressed two contacts before ordinary processing. Sixteen repeats after transfer did not expand alerts. A lost acknowledgment was resolved from committed evidence. A conflicting delivery and an invalid proof were held. Restoring a snapshot missing eight entries prevented admission and caused zero automatic retries. Zero calls or live dispatches. Two intake restarts preserved all eight deliveries. A separate race had one claim winner. Two expired claims were refused.

The sender exercise checked nine variants with 27 holds and nine allowed controls at a fake destination. Sixteen repeat attempts added no submissions. Eight late or uncertain results stayed held. The admission unit check held 45 invalid or unavailable decisions and passed two valid controls and one unconfigured path. The original direct recovery test still produced eight histories, eight activities, eight alerts, three review holds and zero dispatches.

These checks cover process failures on one machine. A host outage, simultaneous real provider traffic, an independent operational inventory, timed disaster recovery and live drain remain unverified. Existing rollback requirements below continue to apply.

Local review for V1 item 09. This is not authorization to change a hosted service. Keep S1 and paid rollout on hold. Never send a message to discover whether an earlier send succeeded.

## Item 09 local retention candidate · December 29, 2026

**Release hold.** The receipt writer can pause while a verified request waits in a private queue. Capture requires the webhook, account lookup, suppression path and database to stay available. The queue shares the database with history. If the receiver or database is unavailable, or that database is restored to an older point, later arrivals can be lost. Prove uninterrupted capture before replacing a receiver or closing an older writer. Require a separately verified durable route outside any outage or restore boundary. Do not rely on Twilio redelivery or a non-success response.

### Boundaries

- The proposed migration adds two private tables. Both have row security enabled, no direct client policies and no table grants to anonymous, authenticated or service roles. The four public functions grant execution only to the service role. SQL validates the envelope format. Trusted server code authenticates the callback, verifies its contents and performs encryption.
- The Twilio endpoint retains its signed-provider entry point with platform JWT verification off. The new internal recovery endpoint requires platform JWT verification and forwards the caller's authorization to the database. It never upgrades the caller. Only the approved service identity may recover. The only accepted input is one organization UUID in the field `organization_id`. No operator-supplied text, destination, receipt, callback or user impersonation.
- Both settings absent selects the existing receipt path before activation. Active capture requires `SMS_INBOUND_RETENTION=v1` and `SMS_INBOUND_RETENTION_KEY`, a server-only, standard Base64 encoding of 32 random bytes. Store key material separately from the data and restrict it to the receiver and recovery worker. Partial setup refuses processing. Losing both settings selects the pre-activation path, so independently attest both on every instance and revision before the switch and throughout recovery. Never remove settings as a rollback. Retain the correct key until all pending and review copies are resolved and their backup obligations are met. This revision has no key rotation procedure.
- Missing or disabled agency gates prevent claims. Only the database owner controls gates. Every change invalidates prior leases, including after reopening. An enabled gate covers only this consumer. Other ingress, previous handlers, direct writes and manual sends must be controlled separately.

### What a result means

1. Validate an unambiguous destination, account, managed service when required and original provider signature. Use the original URL, query and signed form. Apply STOP independently using its original source ID. On a transient STOP failure attempt encrypted retention but withhold acknowledgement. Keep outbound admission closed if suppression is uncertain. This queue cannot shut off other senders.
2. Capture the original form, URL, signature, content type and delivery token in an AES-GCM envelope. Bind the agency, provider message ID and signed-content fingerprint. Never persist the key with it. Form ordering and attempt IDs do not change identity. A different signed context cannot replace an original. A pending conflict moves to review. A conflicting retry after commit is refused and the original stays committed.
3. Recheck the agency, signature, account and STOP when consuming. Confirm observation, history and queue completion in one transaction. Only a matching committed receipt or its matching replay permits success. Unconfirmed capture, paused work, review and suppression failures do not qualify. Investigate a failed capture immediately using independent evidence. There may be nothing in the queue to recover.
4. The internal worker takes at most one eligible item per call. It has no scheduled poller. A 409 may mean no eligible item, a closed gate or review. A 503 is unconfirmed. Inspect aggregate counts by agency, state, age and active lease before deciding whether work is complete. An empty claim alone proves nothing. Do not log payloads, raw identifiers, credentials, bodies or envelopes.
5. Each claim lasts 90 seconds. An orphaned attempt waits an additional 30 seconds to 30 minutes before normal retry. Exhausted work moves to review on the next eligible claim after eight attempts or 24 hours. Check at least daily for unresolved or aged work, including while paused. The 24-hour limit caps automatic processing. It does not delete an unresolved copy. A committed match clears the active ciphertext and retains its deduplication record. Set a separate approved review, disposal and backup retention policy before activation. Never purge an unconfirmed request or regenerate its ID.

### Isolated rehearsal and release criteria

- Use a fresh, synthetic loopback stack with outbound delivery disabled. Preserve the exact first 13 changes. Apply `20261230010000_inbound_sms_retention.sql` in a bounded transaction in the isolated candidate. Verify cancellation leaves the previous state intact. Exercise `supabase/tests/inbound_sms_retention.sql` with the synthetic guard enabled. Run `scripts/tests/automations/inbound-sms-retention.ts` in a new process with the repository's disposable fixture. Its ordinary entry point requires the internal Docker test network and the generated local settings. It creates persistent synthetic records and requires a fresh fixture.
- Separately prove pause, restart, STOP failure, account reassignment, duplicate and conflicting delivery, interrupted acknowledgement, observer or history failure, transfer and replay. Check one matching receipt, activity, original alert state and workflow trigger per committed message. Verify zero dispatches and no history for held work. Check the signed-in scenarios in [the browser runbook](agentflow-09-acceptance.md).
- The normal additive test installed the queue after the receipt changes. The local ordering experiment also verified early capture with no writer and a rollback of the 13 earlier inputs. That experiment did not register a supported out-of-order migration. A release plan must establish capture **before** retiring any old writer, with an approved compatible installation order, explicit rollback, zero untracked ingress and all five routes reconciled as described below. Do not run a blanket push or assume a later migration protects an earlier switch.
- Preserve committed STOP, receipts, capture settings and the single compatible writer on rollback. Recheck the gate, pending and review totals, age, original effect counts and all five route inventories before reopening. Do not release on the strength of local tests. No hosted deployment, settings change or live operation is authorized here.

## What must remain true

Only one writer may handle inbound history. Record a verified STOP independently before observing the number or committing history. An acknowledgement requires a committed, matching private receipt. A public message alone cannot establish that receipt. A replay must leave history, workflow triggers, prior recipients, read state and dismissals alone.

Require a current, authorized typed contact and one stable request UUID per manual intent. The supported earlier client generated UUIDv4 keys. The current client creates a UUIDv8 for a new intent and places text or first-use details under manual_v2. The old endpoint sees no top-level text and refuses the new request. The current endpoint holds old IDs and old or mixed bodies for review. The version identifies the wire format. It grants no permissions. Do not rewrite old keys, mint replacement IDs, transform a held request into a new intent, or forward it to another sender.

The transition assumes the supported clients. Check each integration before release. If a caller could already issue the new envelope and ID format, quarantine its pending work and stop until verified. A second send created by a person under a different ID cannot be proven to be a retry.

## Before any change of writers

1. Verify the exact old and candidate deployments, database versions, ownership, grants, migration history and all traffic paths. Keep the reviewed previous packages. Do not restore a standalone legacy writer as a fallback.
2. Close manual admission across every route and instance. Keep verified opt-outs operational. Retain all arriving signed callbacks through a previously tested durable mechanism, with their original delivery context, or stop the release. Provider redelivery is not guaranteed. A 503 response is not a queue. Stop if routing or retention cannot be proved.
3. Drain old invocations, including callbacks between number observation and insert, direct and shadow calls after authorization, and managed and first-use calls. Include requests in transit, retries, alternate URLs, previous revisions and background continuations. Use the same freeze identifier in every source. Verify zero remaining eligible workers or old ingress, a stable complete inventory and no unexplained gaps. The dispatch table omits older direct and shadow attempts. Time elapsed alone cannot prove a drain.
4. Account for every prior submission with independent request and provider evidence. An accepted attempt stays accepted even when history is missing. A missing response, incomplete worker inventory, an unresolved direct request, or an outstanding manual dispatch in prepared, attempting or uncertain state blocks activation. Preserve the hold. Neither a new request ID nor empty history resolves an unknown outcome.
5. While admission is closed, compare all route totals and the pending dispatch count against the same freeze. The offline check below is a consistency check on supplied evidence. It does not collect evidence, control routing, verify a service or approve deployment. Keep admission closed if evidence is incomplete, inconsistent or stale.

Run from the project root in a review environment. The input contains aggregate counts only. Supply an independently recorded pause ID and an inventory from that same pause. Use target paused to verify a fully drained stop or receipts to check the planned handoff.

~~~sh
deno run --no-config --no-lock scripts/tests/automations/sms-cutover.ts "$PAUSE_ID" receipts < "$INVENTORY_FILE"
~~~

The JSON object requires pauseId, ingressClosed, allInstancesAccountedFor, legacyRoutingDisabled, callbacksRetained, pendingDispatches and routes. The four flags must be true. The pending count must be zero. Include inbound, direct, shadow, managed and first_use. For every route require integer started and finished counts that match and zero unresolved outcomes. Never fill unknown values with zeros.

## Upgrade and rollback

- Reconfirm the freeze immediately before each approved step. Install the reviewed prerequisites first. Apply the writer migration atomically with bounded lock waits. A failed transaction must leave the prior grants and schema intact. If the outcome is unclear, inspect it while paused. Do not retry automatically.
- Verify the new service observer and receipt RPC, retired legacy grants, three stale-write guards, STOP, agreement and access controls. Keep JWT settings as reviewed. Route only the compatible writer and client after a separate release decision. Check one committed effect per verified callback using authorized evidence. Count committed workflow triggers separately from downstream delivery.
- On rollback close admission first. Keep the receipt writer and data protections in place or stay paused with independent callback retention. Never re-enable the old observation grant, restore broad reads, remove receipt history or route to the old sender. Freeze and reconcile again before reopening. A worker already past the old observation can return HTTP 200 even when every subsequent write was refused. Check the provider and commit records for every overlap.
- Do not infer a missing receipt from a timeout. Resolve manual attempts by agency, real actor, request ID and immutable intent. A result can be disclosed only after access is checked again. No fallback sends are permitted.

## Resolving a held inbound receipt

Keep the hold unless independent records establish both the signed callback and the original committed database entry. A matching public row, a phone match or two values derived from that row are insufficient. An operator must verify provenance, the original effects and recipients, and obtain a separate approval for any live correction.

The private owner-only review function accepts the agency, SID, original message ID, account and two independently established digests. Use PostgreSQL JSONB array text encoded in UTF-8, then SHA-256, with order and nulls preserved.

- Provider record fields are version 1, agency UUID, SID, account, normalized source, normalized destination and exact stored body, including the empty-body convention.
- Commit record fields are version 1, agency UUID, SID, original message UUID, contact type, contact UUID, lead UUID and the creation timestamp as integer microseconds since the Unix epoch.

Compare only in a short, bounded transaction while writes are paused. The function locks the held receipt and requests a SHARE lock on messages without waiting. A conflict, false result, ambiguity, missing proof or changed data leaves the case unresolved. Bind parameters privately. Do not log phone numbers, message content or tokens. An exact match links only the private receipt. Verify the resulting ID and unchanged public effects before resuming. The function cannot authenticate the source of an operator-supplied digest.

## Deferred lookup index

The release candidate excludes the optional provider lookup index. Do not build or drop it during writer recovery. The earlier experiment is preserved in commit 344cb864. At 169 messages the paced median preview improvement was under one millisecond on both synthetic histories. Reassess at representative future volume with a separate write-load review, an autocommit-capable runner and an independently approved recovery plan.
