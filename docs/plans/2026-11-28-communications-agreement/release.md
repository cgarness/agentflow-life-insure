# AgentFlow communications agreement

## Product behavior

Every real agent accepts the current Communications Terms once for their own account and agency before CRM access. Existing users encounter the same screen as new users. Terms can be read before sign-in. The acceptance records the version, exact attestation and server time. A change of agency needs a new acceptance. Stale browser sessions must refresh before they can access the new agency. The attestation does not create recipient consent records.

Manual additions, word-of-mouth referrals, CSV imports and Google Sheets use the normal intake flow. For each valid address and phone number, manual outreach checks current agency restrictions and the selected sending route. Email unsubscribe blocks email. SMS STOP blocks SMS. Agency DNC blocks calls and texts. A broad request records all applicable destinations. Existing explicit DNC lead/recruit pipeline statuses are promoted to the agency DNC list. Imports, reassignment and duplicate contact rows cannot remove a destination restriction.

Manual Gmail and workflow emails include a recipient unsubscribe link. For workflow Gmail, the publisher can use their connected inbox without an affirmative lead record. Verified Resend senders still require address-specific recipient evidence. The SMS route still applies its existing sender eligibility and purpose-specific recipient authorization where required. Quiet hours are calculated conservatively from the contact's verified timezone or the supported state/location facts. Stored agreement, eligibility and verified consent are separate facts.

The workflow worker rechecks the accountable user and current destination immediately before handoff. A confirmed opt-out skips the message step and allows other eligible steps to continue. Missing authorization/verification or a provider configuration problem holds the affected action. Saving a lead or accepting the agreement creates no outreach by itself.

## Production release receipt · November 28, 2026

Chris approved commit `cd02cefdf3c781487a6ef069bb282bd6713ecc50`. All 33 GitHub Actions jobs across 15 workflows passed on that commit. Vercel project `agentflow` promoted the production-configured deployment `dpl_HP32X5rfS4bCZbxdzoEopVqmSAeo`. All three domains resolved to it after automatic domain assignment was restored to On. The previous production deployment was `dpl_6ubJbwNpws9wABrGp4VzMzuvYuXL`. Chromium rendered the public terms at version `2026-11-28.1` and redirected a signed-out visit to Automations to sign-in. No acceptance was made on behalf of a user. As of 9:32 p.m. Pacific, production had recorded zero acceptances. The signed-in draft flow passed twice against isolated databases.

Supabase applied the six files listed in the database receipt below. Both the agreement hook and the 11 restrictive policies were present, and the live Data API loaded the agreement RPC and refused an anonymous call. All 15 previously marked lead phone numbers blocked both calls and texts. Zero health alerts were returned. The advisor comparison added four policy-free private tables with no application grants, six authenticated security-definer RPCs with fixed search paths and no anonymous execute grant, one search-path notice on the invoker pre-request hook, and one unused index on normalized email suppressions. Public tables flagged for disabled RLS and anonymous security-definer notices held at their previous counts.

Supabase activated the new agency worker and replaced 43 existing packages. Full readback across all 50 reviewed packages confirmed all 301 returned files from the changed packages matched the approved source, and all six retained packages matched their baselines. The provider omitted five submitted type-only files. Entrypoints, import maps and JWT settings matched the reviewed package manifest. The final SHA-256 over 306 submitted files and deployment metadata was `27873b99d78317027b8b49986107845d372299a7a9093bd87b0e4075f0cde8a5`. The legacy workflow-executor preserves its live SMS helper with the reviewed final authorization callback. Verification on the staged production bytes recorded zero provider requests for a late denial and exactly one for an allowed handoff plus replay.

Authenticated request `189322` to `automation-organization-worker` v1 returned HTTP 200 with zero enrolled, claimed, repaired or failed claims and no failed stages. Only after that receipt, the reviewed SQL installed cron job `16`, `automations-ffl-chris-garness-minute`, owned by `postgres`. Its stored command matched SHA-256 `83f92245f9803119cb8ee0425b5b6580eb5e405f5eb6f3c862a429842f2cde38`. Scheduled runs `559895` and `559902` each succeeded and had a distinct HTTP 200 response with the exact pilot ID and zero work. Edge logs confirmed both responses came from v1. Production readback at 9:32 p.m. Pacific showed enrollment enabled only for Family First Life - Chris Garness, zero agencies with delivery enabled, one pilot draft, zero published versions, active workflows, runs, automated tasks, callbacks and messages. No outbound delivery test was performed on a real recipient.

<details>
<summary>Verified Edge deployments</summary>

| Package | Production version | Gateway verifies JWT | Hosted bundle SHA-256 |
| --- | ---: | --- | --- |
| `a2p-registration` | 27 | false | `8120fec81bcb1647a0f36585305e53316bf9f1e30797337bb4547b8897cdbbec` |
| `accept-agency-group-invite` | 46 | false | `6ea47c1f21c169cb606677868f569976f44bc027d7c41f38db0ee4ed6aff7203` |
| `ai-testing-end-call` | 44 | false | `49c2231817b9634d6bb31f15241ecedab807ecff02b45dd4a6a05092159c645e` |
| `ai-testing-place-call` | 56 | false | `ca076016a8289c80c7eecf40970ed6cb74eae56e5b98e8c322a7af44ebc24405` |
| `ai-testing-start-browser-session` | 28 | false | `f3cb874ff5513a9336dd0321ad9e4ba3d1dc2190d090c17fbf6b161c55ced7ad` |
| `automation-organization-worker` | 1 | false | `c3cdc608e0f4e6a60740afb263501a35ccd4a0d50dd79ec150edbe120d4d38cc` |
| `automation-provider-receipt` | 2 | false | `b00765cae5569d6ab3544b3397fc28985a1ec543741113d5b26e3e2a26722bfa` |
| `daily-briefing` | 480 | false | `ce5a8ea662f7647e7f0ebc0e60aac4c9d7aaeb1c1e27070b6159bdc19cdd3f8c` |
| `daily-tip` | 303 | false | `4bf2821732e87a16ed9250e99b66b9529f02030d2faef3d7dbf5be7e6b33c11e` |
| `email-connect-start` | 54 | false | `113aaa3932051ba0f655dbcaee14fedab89e39333b915a69fc1f15c9da191ce5` |
| `email-disconnect` | 52 | false | `318b91d4f5a24df216a99d51b1b05434bd1fb11e65f2278c6ab95b0295bfad27` |
| `email-send-contact-message` | 54 | false | `cde9990aac7b07ae6838365d51761a3d656f3263c5aa50e5bf94376d4a6742c1` |
| `get-active-calls` | 42 | true | `158343afe8159508eee05adb1e2e90849a4382c22ab7aaccdd98593a6cc863a3` |
| `google-calendar-configure` | 510 | false | `a5d85e2aabc48d6f5fd7bb8182ccea8a3d30234816ea9cf2d90590f7bdd98c1d` |
| `google-calendar-disconnect` | 516 | false | `7d2176877d242a007b01d2001c211abba7536ad313cbdb97422fdbd5d4b24e8e` |
| `google-calendar-inbound-sync` | 517 | false | `2df99697733ff083c4e47710bd0bf427d6f2c4a70eda86c02368a180fa46f084` |
| `google-calendar-list` | 511 | false | `1d870556cb82371b529f07afe698c4ad668380e3bb3fbea616de883109c896c7` |
| `google-calendar-status` | 510 | false | `c994882a5faa2dddb8b16556d8ebc70a1065a5e4eca78cecbf1a1a9248ff1b2d` |
| `google-calendar-sync-appointment` | 515 | false | `9a71804256edc84d1013a0478eb41e855ca04afa741c01a474a0de10045a6a0c` |
| `google-oauth-start` | 515 | false | `03d791d342a2a498dc502102a3c98758a397c5fef100889fbd7eb0003bced4dd` |
| `google-sheets-api` | 13 | false | `fff00e8945b91bd14a28c39c9cd21df998aa693d4b114ce31443f3fcf9ec6097` |
| `google-sheets-oauth-start` | 11 | false | `4bfba0e789c8fc412cdd51fee9e8615fce9b6b58b3645efbba828a19e87ef678` |
| `import-contacts` | 68 | false | `5a87cd693c25ec63f1c72c46e8c7261bc3034e1f849f65050def2bb5cefb481b` |
| `invite-to-agency-group` | 48 | false | `8e5c06f769b3b7b6a80c9d8363b88652aeb9699769fb158299834debcc468acb` |
| `invite-user` | 249 | false | `2a5529f3a087201f56d4f78fab5f50c534bec372b8e704f25a3adff0eb39129f` |
| `leave-agency-group` | 45 | false | `c97e1eccbf038ec34f5a8e931fb28213a76171625aa777ada4c96d0f43e8f7a4` |
| `provision-twilio-subaccount` | 46 | false | `d32a242bfcf50c223b6132df31c7effc1a1543765ad077db71b954a1e64eeea4` |
| `remove-from-agency-group` | 45 | false | `0929c3a881f31e213c352018ccfd94978bf28b3ebbf73d905b6ae5827d7ebecb` |
| `retry-twilio-provisioning` | 45 | false | `82740a0c6b4c1b0b1d9ab3ef019adc6dc1921da2d2e93a21d4bd9da5c96d055b` |
| `send-email-previews` | 49 | false | `e94d1bb54c90c60aa9df00dce54a63c949c8f2f5f608492955f9d8b63fdfd2b0` |
| `send-invite-email` | 253 | false | `568b0daca5b9a5206202cdce6111036a1489c3582b03dd3810a50e0a41c16f9d` |
| `sms-consent-status` | 26 | false | `83140fc33bc17c9ba39b23683ae03d618e7e75ac4a89297ee145b8829d93f986` |
| `sms-consent-worker` | 29 | false | `9c26d3b5064df3f8ceb15049cbd7f157f358e7a6e2be6343de1a592e22d0dfd9` |
| `twilio-account-balance` | 26 | false | `23ce0b139db19b94bcc523d49adb8896a291fb90bf7eda19eebe3d0d43b7f36f` |
| `twilio-buy-number` | 66 | false | `e97682333273c213b2323b4cf02c74a5cd0c08367271092e4703ffbb06092645` |
| `twilio-reputation-check` | 62 | false | `d0b179874b182d76f8f5f297cb6d04cdefdbcbffc3a89f7784e7e5cdb1c2331a` |
| `twilio-search-numbers` | 60 | false | `5d2af39478b2be7692b1121627be7f8e121f492051194c2ffdb0d607976667c6` |
| `twilio-sms` | 65 | false | `cbb822810977da2f6add904ac77fa4439330e8e75278fd15e73a88957fc5f70e` |
| `twilio-sms-webhook` | 49 | false | `cafdc969b8f4f12303f9b1bcdeb425376ed4e977765ecc3ed707cf6f1d2b9103` |
| `twilio-token` | 59 | false | `292607aeade36a854a111453d84194540c6efeb3fae826520c948c2fe6b387f5` |
| `twilio-trust-hub` | 62 | false | `b4ff72e424f160d00bf5ec02a08e83a371bf5a70cb165f6db7b9bb67b00fe36d` |
| `update-sms-urls` | 51 | false | `46594a3cafc32c460d573045a4231166555ee16516f7dee1f2f627735568ee36` |
| `workflow-executor` | 53 | false | `5ef38903d7a96fa45b7315fc69a7780e1b2c5ef4abb6a9818b531384bba9768b` |
| `workflow-resume-paused` | 46 | false | `ddd90df8eee341e7673b9cc47cd7b5b892da0030a65387b61e5d775787eb3ed3` |

</details>

## Release preparation (historical)

The base for this change is the Automations builder branch at `d7e4944410a215054d7dcc819a44874c0e2379c9`. Before release, compare its required migrations, live functions and auth settings with the intended production revision. Rehearse the full release on a copy, including the PostgREST authenticator configuration. Confirm an independently configured pre-request handler, if any, will be preserved. Read-only checks during development matched all five incumbent messaging fingerprints, found no database/role pre-request hook, and found 15 existing leads and zero recruits with an exact DNC status. Counts can change before release.

1. Coordinate the frontend, database and Edge cutover. Keep dispatch paused during the change and use a synthetic account for the signed-in smoke check. A browser running the old assets may need to reload once the API starts requiring acceptance.
2. Verify the six installed migrations against the database receipt below. Retrieve current deployed Edge source before replacing a package, retain its authentication configuration and preserve provider callbacks and public preference endpoints. Verify database advisors and pre-request activation in the hosted instance. The gate also covers authenticated Storage and Realtime row access. Supabase Postgres Changes can expose the primary key of a deleted row to a raw subscription, a platform limitation separate from signing into the CRM.
3. Promote the frontend, verify access to the published terms, sign-in, opt-out receipt, account switching and manual/queued denials. Check the synthetic signed-in UI and the direct Data API before reopening dispatch. Existing published workflows remain subject to their existing controls and provider credentials. Production promotion is a separate approval.

## Production database receipt

On November 28, 2026 from 9:27:51 to 9:29:33 p.m. Pacific (November 29, 05:27:51–05:29:33 UTC), Supabase project `jncvvsvckxhqgqvkppmj` recorded all six migrations from `cd02cefdf3c781487a6ef069bb282bd6713ecc50`. Each ledger entry contains one statement. Its SHA-256 matches the SQL bytes in that commit and in the current file. Forward filenames use the production version followed by the migration name and `.sql`. The five rollback scripts retain their prepared filenames.

| Migration name | Prepared version | Production version (UTC) | SHA-256 | Purpose |
| --- | --- | --- | --- | --- |
| `automation_organization_sweep` | `20261129000100` | `20261129052751` | `00c8b825329d80ca761e5c8875a4c571c9484715e307810cce4092e741a72d46` | Agency-scoped worker RPCs. Its recurring job has separate activation. |
| `automation_crm_messaging` | `20261129003200` | `20261129052901` | `5c3a2c2eafce15a8ce2e6696ace9a5041ac093544604fcf7c9ac89b96bb271cb` | Connected inbox routing, recipient-hour checks and CRM delivery history |
| `communications_agreement` | `20261129010000` | `20261129052927` | `a7779117d7b571716b95ca1df7a79b80e60bbdc6a3c45a1e66f5abab55fe4a5d` | Agreement history, current-user RPCs and access enforcement |
| `manual_contact_channels` | `20261129010200` | `20261129052929` | `6943336f931955093a5a73b6b41cb1cf2b03a9156e3c7d35adcd7b75996711a8` | Manual destination restrictions, DNC capture, signed SMS and voice admission |
| `communications_automation_channels` | `20261129011000` | `20261129052931` | `a4adfaaae14935101d568130ae020269b40f977e31f76b4248e45730e63565b8` | Queued V2 and legacy authorization and unsubscribe resolution |
| `manual_email_unsubscribe` | `20261129011100` | `20261129052933` | `b08d41e3dd784e1810ff90ea4893e7501ae021dcca1d43a47a50ae41f4303e4b` | Service-only recipient link issuance for manual Gmail |

The sender needs the agency's existing Google connection with send and applicable read scopes, or its verified Resend route, and its configured Twilio route. Keep the existing Google OAuth configuration, email sync and worker secrets, verified Twilio sender information, and Resend signing secret for the corresponding integrations. Signed STOP, unsubscribe and provider receipt processing continue independently of an agent's session.

## Deployment units

Ship the Vite frontend and review the following Supabase functions. This inventory includes entry points importing a changed shared dependency. A package that only imports an additive helper may retain its current version when a verified source comparison confirms identical behavior for its entry point.

`a2p-registration`, `accept-agency-group-invite`, `ai-testing-end-call`, `ai-testing-place-call`, `ai-testing-start-browser-session`, `automation-organization-worker`, `automation-provider-receipt`, `clearpath-lead-alert`, `daily-briefing`, `daily-tip`, `email-connect-callback`, `email-connect-start`, `email-disconnect`, `email-send-contact-message`, `email-sync-incremental`, `get-active-calls`, `google-calendar-configure`, `google-calendar-disconnect`, `google-calendar-inbound-sync`, `google-calendar-list`, `google-calendar-status`, `google-calendar-sync-appointment`, `google-oauth-callback`, `google-oauth-start`, `google-sheets-api`, `google-sheets-oauth-start`, `import-contacts`, `invite-to-agency-group`, `invite-user`, `leave-agency-group`, `provision-twilio-subaccount`, `remove-from-agency-group`, `retry-twilio-provisioning`, `send-email-previews`, `send-invite-email`, `sms-consent-events`, `sms-consent-status`, `sms-consent-worker`, `twilio-account-balance`, `twilio-buy-number`, `twilio-reputation-check`, `twilio-search-numbers`, `twilio-sms`, `twilio-sms-webhook`, `twilio-token`, `twilio-trust-hub`, `twilio-voice-inbound`, `update-sms-urls`, `workflow-executor`, `workflow-resume-paused`.

### Hosted source comparison on November 28, 2026

Compared all 50 entries above against Automations base `d7e4944` and communications candidate `a420059`. Supabase returned 277 source files from 49 existing packages. Nineteen packages contained at least one file that differed from both Git revisions. The new `automation-organization-worker` and its minute job were absent. None of the six migration versions above was in the hosted ledger. All five scheduler and all five messaging SQL preimages matched. The managed `postgres` role had the authenticator admin membership and explicit Supautils policy grants for Storage and Realtime. It owned or inherited ownership of the published public tables covered by the migration. Database and role settings had no prior PostgREST hook. Hosted hook activation, full-copy rehearsal and signed-in smoke remain release checks.

| Disposition | Hosted packages and required behavior |
| --- | --- |
| Keep these six versions | `clearpath-lead-alert` v26 sends its internal alert to a fixed canonical US number. Its only shared change concerns normalization on suppression, with the same result for that number. Retain its live alert formatter, validation and dispatch. `email-connect-callback` v53 and `google-oauth-callback` v515 use the unchanged token encoder. `email-sync-incremental` v55 already has the candidate entrypoint and uses the default Google refresh call. `sms-consent-events` v26 and `twilio-voice-inbound` v73 only reach the unchanged `checked` export of the affected consent helper. |
| Wrap four deployed entrypoints | Keep `get-active-calls` v41's `{ calls: [...] }` envelope, agent IDs and stored-duration fallback. Check the Settings consumer separately, as the candidate's existing reader handles only arrays. Keep `import-contacts` v67's CSV handling and state normalization, `invite-to-agency-group` v47's invitation checks and rendered email, and `send-email-previews` v48's super-admin check, recipient allowlist and rendered templates. Add the agreement check around each live handler. All four wrappers parsed offline and removing the wrapper restored the original handler bytes exactly. Runtime verification with simulated dependencies is still required for the composed packages. |
| Apply reviewed changes to full live packages | `google-sheets-oauth-start` v10, `invite-user` v248, `send-invite-email` v252, `sms-consent-status` v25, `sms-consent-worker` v28, `twilio-buy-number` v65, `twilio-search-numbers` v59, `twilio-sms-webhook` v48, `twilio-trust-hub` v61, `update-sms-urls` v50 and `workflow-executor` v52 have differing bundled dependencies. Preserve each deployed dependency unless this feature changes it. For `workflow-resume-paused` v45, preserve the existing unscoped caller and verify the scoped runtime from the scheduler prerequisite separately. |
| Remaining 27 existing packages and one new worker | The returned files in each of these 27 packages matched the base. Apply the reviewed change and include its newly imported files. Prepare the new agency worker from the reviewed source with its signed-request check and `verify_jwt = false`. Its first authenticated empty tick, recurring schedule and delivery have separate operating controls. |

Before promotion, retrieve the full packages again. Record their live versions, entrypoints, import maps, gateway authentication and source digests. On this reading only `get-active-calls` used `verify_jwt = true` among the 49. To repeat the source fingerprint, strip `supabase/` and `functions/` prefixes from returned package-relative filenames, prefix a bare filename with the slug, and compute Git's blob SHA-1 for each file's exact UTF-8 contents. Sort tab-separated rows of slug, decimal version, lowercase `verify_jwt`, normalized path and blob hash in byte order. The SHA-256 of these 277 newline-terminated rows was `1170c15f7bce2d78131b49728291884dafb4c3ad5a983af05aa790d23cb4c977`. Reconcile changed rows before composing the full package. Compare the deployed files and auth settings again after an approved cutover. Keep real-recipient delivery closed during these checks.

## Back-out and evidence

Pause new handoffs and reconcile pending deliveries. Coordinate the compatible frontend and worker packages, then use the matching rollback scripts in reverse migration order. Keep public unsubscribe, signed inbound processing and outstanding unsubscribe tokens operational. The manual-channel rollback deliberately stops if its local SMS ledger contains a restriction. Retain the restriction enforcement or move those entries to a verified equivalent before proceeding. Receipt history survives the agreement rollback. Google handoffs must finish projecting into history before removing the connected-inbox migration.

Disposable integration test instructions are in [the verification README](../../../scripts/tests/communications-agreement/README.md). They exercise real PostgreSQL and PostgREST authorization, the worker and signed inbound handlers with synthetic recipients. Browser checks use a synthetic signed session. Hosted Google authentication, live carrier delivery and production cutover require the approved target environment.
