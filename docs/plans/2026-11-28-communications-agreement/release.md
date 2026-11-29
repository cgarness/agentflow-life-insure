# AgentFlow communications agreement

## Product behavior

Every real agent accepts the current Communications Terms once for their own account and agency before CRM access. Existing users encounter the same screen as new users. Terms can be read before sign-in. The acceptance records the version, exact attestation and server time. A change of agency needs a new acceptance. Stale browser sessions must refresh before they can access the new agency. The attestation does not create recipient consent records.

Manual additions, word-of-mouth referrals, CSV imports and Google Sheets use the normal intake flow. For each valid address and phone number, manual outreach checks current agency restrictions and the selected sending route. Email unsubscribe blocks email. SMS STOP blocks SMS. Agency DNC blocks calls and texts. A broad request records all applicable destinations. Existing explicit DNC lead/recruit pipeline statuses are promoted to the agency DNC list. Imports, reassignment and duplicate contact rows cannot remove a destination restriction.

Manual Gmail and workflow emails include a recipient unsubscribe link. For workflow Gmail, the publisher can use their connected inbox without an affirmative lead record. Verified Resend senders still require address-specific recipient evidence. The SMS route still applies its existing sender eligibility and purpose-specific recipient authorization where required. Quiet hours are calculated conservatively from the contact's verified timezone or the supported state/location facts. Stored agreement, eligibility and verified consent are separate facts.

The workflow worker rechecks the accountable user and current destination immediately before handoff. A confirmed opt-out skips the message step and allows other eligible steps to continue. Missing authorization/verification or a provider configuration problem holds the affected action. Saving a lead or accepting the agreement creates no outreach by itself.

## Release preparation

The base for this change is the Automations builder branch at `d7e4944410a215054d7dcc819a44874c0e2379c9`. Before release, compare its required migrations, live functions and auth settings with the intended production revision. Rehearse the full release on a copy, including the PostgREST authenticator configuration. Confirm an independently configured pre-request handler, if any, will be preserved. Read-only checks during development matched all five incumbent messaging fingerprints, found no database/role pre-request hook, and found 15 existing leads and zero recruits with an exact DNC status. Counts can change before release.

1. Coordinate the frontend, database and Edge cutover. Keep dispatch paused during the change and use a synthetic account for the signed-in smoke check. A browser running the old assets may need to reload once the API starts requiring acceptance.
2. Apply the reviewed migrations in order. Retrieve current deployed Edge source before replacing a package, retain its authentication configuration and preserve provider callbacks and public preference endpoints. Verify database advisors and pre-request activation in the hosted instance. The gate also covers authenticated Storage and Realtime row access. Supabase Postgres Changes can expose the primary key of a deleted row to a raw subscription, a platform limitation separate from signing into the CRM.
3. Promote the frontend, verify access to the published terms, sign-in, opt-out receipt, account switching and manual/queued denials. Check the synthetic signed-in UI and the direct Data API before reopening dispatch. Existing published workflows remain subject to their existing controls and provider credentials. Production promotion is a separate approval.

| Sequence | Migration | Purpose |
| --- | --- | --- |
| 1 | `20261129003200_automation_crm_messaging.sql` | Connected inbox routing, safe recipient-hour resolution and CRM delivery history |
| 2 | `20261129010000_communications_agreement.sql` | Agreement history, current-user RPCs and access enforcement |
| 3 | `20261129010200_manual_contact_channels.sql` | Manual destination restrictions, DNC capture, signed SMS and voice admission |
| 4 | `20261129011000_communications_automation_channels.sql` | Queued V2 and legacy authorization and unsubscribe resolution |
| 5 | `20261129011100_manual_email_unsubscribe.sql` | Service-only recipient link issuance for manual Gmail |

The sender needs the agency's existing Google connection with send and applicable read scopes, or its verified Resend route, and its configured Twilio route. Keep the existing Google OAuth configuration, email sync and worker secrets, verified Twilio sender information, and Resend signing secret for the corresponding integrations. Signed STOP, unsubscribe and provider receipt processing continue independently of an agent's session.

## Deployment units

Ship the Vite frontend and review the following Supabase functions. This inventory includes entry points importing a changed shared dependency. A package that only imports an additive helper may retain its current version when a verified source comparison confirms identical behavior for its entry point.

`a2p-registration`, `accept-agency-group-invite`, `ai-testing-end-call`, `ai-testing-place-call`, `ai-testing-start-browser-session`, `automation-organization-worker`, `automation-provider-receipt`, `clearpath-lead-alert`, `daily-briefing`, `daily-tip`, `email-connect-callback`, `email-connect-start`, `email-disconnect`, `email-send-contact-message`, `email-sync-incremental`, `get-active-calls`, `google-calendar-configure`, `google-calendar-disconnect`, `google-calendar-inbound-sync`, `google-calendar-list`, `google-calendar-status`, `google-calendar-sync-appointment`, `google-oauth-callback`, `google-oauth-start`, `google-sheets-api`, `google-sheets-oauth-start`, `import-contacts`, `invite-to-agency-group`, `invite-user`, `leave-agency-group`, `provision-twilio-subaccount`, `remove-from-agency-group`, `retry-twilio-provisioning`, `send-email-previews`, `send-invite-email`, `sms-consent-events`, `sms-consent-status`, `sms-consent-worker`, `twilio-account-balance`, `twilio-buy-number`, `twilio-reputation-check`, `twilio-search-numbers`, `twilio-sms`, `twilio-sms-webhook`, `twilio-token`, `twilio-trust-hub`, `twilio-voice-inbound`, `update-sms-urls`, `workflow-executor`, `workflow-resume-paused`.

## Back-out and evidence

Pause new handoffs and reconcile pending deliveries. Coordinate the compatible frontend and worker packages, then use the matching rollback scripts in reverse migration order. Keep public unsubscribe, signed inbound processing and outstanding unsubscribe tokens operational. The manual-channel rollback deliberately stops if its local SMS ledger contains a restriction. Retain the restriction enforcement or move those entries to a verified equivalent before proceeding. Receipt history survives the agreement rollback. Google handoffs must finish projecting into history before removing the connected-inbox migration.

Disposable integration test instructions are in [the verification README](../../../scripts/tests/communications-agreement/README.md). They exercise real PostgreSQL and PostgREST authorization, the worker and signed inbound handlers with synthetic recipients. Browser checks use a synthetic signed session. Hosted Google authentication, live carrier delivery and production cutover require the approved target environment.
