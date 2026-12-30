# Recovering manual and inbound SMS across releases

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
