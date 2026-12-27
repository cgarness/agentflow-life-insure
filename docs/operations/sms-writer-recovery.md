# Recovering manual and inbound SMS across releases

Local review for V1 item 09. This is not authorization to change a hosted service. Keep S1 and paid rollout on hold. Never send a message to discover whether an earlier send succeeded.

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

## Separate lookup index

The nonunique organization and provider-ID index excludes null IDs and preserves collisions for review. Confirm disk, transaction age, representative write load and runner support before any hosted decision. The isolated test showed a higher outbound insert tail on one history.

Serialize DDL and verify the name is free. Run the build alone in an autocommit session with a two-second lock timeout and a bounded statement timeout. Verify the exact definition, readiness, validity and live state using supabase/tests/sms_provider_lookup.sql. Hold on an invalid or mismatched object. For a separately approved normal rollback, verify the installation record and repeat the catalog check immediately before the standalone concurrent drop. Confirm absence afterward. Never drop an unknown object or retry a failed build automatically. The index can be reversed without weakening the writer safeguards.
