# Foundation verification matrix

## SEC-02e local verification

December 11, 2026 Pacific. Chris approved 24 repository paths on the verified SEC-02d tree `623a1f4d20606bbf736e42735c576bfb111681d5`. Migration `20261212042848` and both email handlers were exercised together. Each runtime used a fresh PostgreSQL 17.12 database, GoTrue v2.177.0, PostgREST and Supabase Edge Runtime on loopback. Synthetic profiles, controlled provider responses and a locally captured email allowed verification without external delivery.

| Check | Observed result |
| --- | --- |
| Roles, tenants and sessions | Two Team Leaders in one agency saw their own direct Agent invitations. An upline transfer took effect on the next request. A home Admin managed an older invitation with no issuer. A second agency stayed separate. Agent, Control Center-only, inactive, downgraded, View As, stale-revision and revoked sessions were refused. A new session could not inherit an earlier browser request. |
| Platform owner and first Admin | Chris’s platform flag allowed a specific ordinary cross-agency resend. The target agency and outcome were audited. Cross-agency copy and revoke were refused. The first-Admin invitation was excluded from ordinary operations. The protected provisioning, receipt, cooldown, signup and confirmation tests also passed. |
| Copy, send and retry | Four concurrent Copy requests created one invitation and caused zero email handoffs. Four sends with one operation ID caused one handoff. Three competing resends at the same displayed version caused one handoff. Provider refusal allowed an explicit retry. Missing, conflicting or interrupted acknowledgment held further sends. A held request stayed held on replay after its earlier handoff settled. |
| Grants and response data | Direct table and column privileges were absent for anonymous and authenticated roles, including inherited privileges. The table remained outside publications. List responses contained only 14 display and action fields. A single explicit Copy released a link. Public display returned seven fields. Accepted, expired and revoked links masked personal and agency details. |
| Signup and pause | Ordinary Agent, Team Leader and Admin invitations completed the protected signup and one-use confirmation flow. A pending email could settle exactly once during the management pause. An existing invitation remained usable for signup, confirmation and login. Expired signup confirmations were replaced through both local Auth mail configurations and redeemed once with the original password. |
| Runtime results | 92 named checks passed with local SMTP and 94 passed with a signed local email hook. Each environment closed its six listeners and removed its private fixtures. |
| Historical behavior | The original W13 direct-writer assertions passed on all seven historical schema states, plus their environment check. The other 182 historical test cases were unselected. The original eight invitation SQL assertions passed in each of S2 and S3, including the administrative status transition. The candidate separately enforced signup-bound acceptance and accepted a valid same-agency upline through the supported issuer. |
| Mixed versions | An older client received a refresh/error response for its direct list, issue and ID-only resend. The old issue handler rejected the new command without storing an invitation or dispatching email. The retired acceptance endpoint retained its read-only lookup and 410 refusal. The release still requires draining the old privileged writer. |
| Browser | Chromium rendered the actual modal and list at 375 × 812 and 1280 × 800 in light and dark themes with synthetic transport. Keyboard copy and revoke worked. Focus reached the first field, returned to the opener and moved to Refresh after revoke. All four layouts had zero horizontal overflow and zero email handoffs. |
| Automated suites | 489 assertions passed across 28 Vitest files. Deno passed 73 signup, 56 retired acceptance and 63 mail-template cases. Both changed handlers passed type checking against the pinned SDK with the existing typed HTTP boundary and passed lint with the existing URL-import convention. |
| TypeScript and build | `npx tsc --noEmit` and the production build passed. The application-level check returned 72 inherited diagnostics in 44 files, down from 73 in 45. ESLint reported 10 inherited errors and 138 warnings, down from 10 and 147. Normalized comparisons found no new diagnostics. |
| Database advisors | The disposable database had 15 warnings and 26 informational findings before the migration, then 15 warnings and 27 informational findings afterward. The extra informational finding was the new private receipt index, which had no recorded use when advisors ran immediately after migration. |

The fixture included the schema and services used by these operations. A full hosted-schema rehearsal, real mail delivery and a production rollout remain separate. The review packet includes the per-suite counts, both runtime receipts, four browser configurations, file hashes and Git replay results.


## SEC-02d local verification

December 11, 2026 Pacific. Chris approved 23 local paths on SEC-02c commit `7220bfe505bce7461f6e9d84ae095792f31079be`, tree `868fe1fb2e151380c398ca3d4cd29ccf04c351f6`. The CLI generated migration `20261212031911` after `20261212001623`. Each native run started fresh with only loopback, two synthetic agencies, GoTrue migrations, the prior signup fixture and the repository’s organization seed functions. The existing HTTP-queue stub has no transport. All six listeners closed and each temporary service directory was removed.

| Contract | Observed result |
| --- | --- |
| Sole platform owner | Production read-only inspection found Chris Garness as the only flagged or Super Admin-labeled profile. The local profile check prevents assigning the flag or label to another UUID. New issue, direct insert and resend refuse Super Admin invitations. |
| Eligibility | A valid anonymous request and signed-in Agent, Team Leader and agency Admin were refused. The isolated SQL cases covered an expired access token, stale session revision, revoked session, inactive or unconfirmed owner, missing agreement, home-agency mismatch, View As, missing platform claim, flag downgrade and Control Center role alone. A post-save downgrade refused the send. Private receipts deny direct client access. |
| One commit | Four simultaneous submissions of the same operation yielded one newly created receipt and three replays. Two live sessions of the sole operator used distinct keys for the same slug and only one succeeded. Duplicate or incompatible details failed. A missing-request reconciliation closed the key against late arrival. |
| Committed effects | Exactly one organization, branding row, Pending Admin invitation, inert Twilio queue item and agency-created notice. Six dispositions, six appointment types, eleven pipeline stages, eight lead sources and three standard lead fields were seeded. The operator remained in their home agency. The Auth user count stayed level until the invitee signed up. |
| Atomic failures | Nine injected storage failures and four silently skipped inserts rolled back. This included failures caught by inherited seed triggers. Replays and receipt lookup returned the original identifiers. Reconciliation survived deletion of a fixture invitation and reported its unavailable state. |
| Email handoff | Three simultaneous sends produced one provider attempt. Tests covered explicit acceptance with an ID, rejection, missing configuration, malformed or conflicting acknowledgments, lost transport, and a missing reply before or after receipt settlement. Indeterminate handoffs held further attempts. A definite decline required an explicit retry, the current attempt number and a 60-second cooldown. The stored limit is three total claims. |
| Signup and pause | The first Admin accepted via SEC-02c, confirmed a single-use link, signed in with the original password and could read only their agency. Receipt status reflected acceptance. The populated SEC-02d pause held existing first-Admin sends and new provisioning, preserved reconciliation, and allowed an outstanding confirmation and existing account sign-in. The two retired operations remained at 410 and non-invite signup at 403. |
| Existing callers | The original W13 callback ran against the candidate with the actual `usersSupabaseApi.createInvitation` helper, PostgREST and an ordinary Admin JWT. The deleted and foreign uplines were refused and the active same-agency upline succeeded. The historical multi-state hierarchy suite was not rerun. Ordinary Admin, Team Leader direct-downline and flagged staff resend scopes were checked separately. |
| Confirmation recovery | GoTrue v2.177.0 returned 429 for an immediate signup resend. With the original link demonstrably expired and public signup disabled, signup resend returned 200 and generated one message in each of two configurations. Local SMTP and the signed local email hook each yielded one successful redemption, rejection on reuse, and sign-in with the existing password. The expired original remained unusable. A repeated signed hook event resulted in one local handoff. An unsigned event was refused. |
| Password reset | A separate unconfirmed fixture account received one password-recovery message per transport. Redeeming it once established a session and confirmed the account. The old password still signed in. A confirmation recovery feature must use the signup-confirmation operation. |
| Browser | Production-built styles and the actual wizard ran in isolated Chromium 149 with a synthetic transport. Desktop 1280 × 800 and phone 375 × 812 passed in light and dark. Error focus, keyboard submission, focus restoration and zero horizontal overflow passed in all four combinations. The full hosted dashboard was outside the rehearsal. |

### Commands and receipts

| Verification | Outcome |
| --- | --- |
| Fenced Vitest, invitation, signup, confirmation, session authority, View As and provisioning suites | 494 passing tests in 27 files. |
| Fenced Deno handler regressions and mail renderer | 73 signup tests, 56 retirement tests and 63 mail tests passed. Native Edge v1.73.0 executed the protected invitation send. Static Deno checking of both changed handlers passed with the pinned SDK and a typed boundary for the legacy server and mail imports. Direct Deno 2 checking of the entire legacy Deno 1 HTTP library produces upstream runtime-type diagnostics. |
| `npx tsc --noEmit`, `npm run build` | Passed. |
| `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint` | 73 application diagnostics in 45 files. Lint found 10 errors and 147 warnings. Full normalized output matched the SEC-02c baseline after ignoring worktree prefixes and shifted line numbers. |
| Supabase CLI 2.84.5 `db advisors` on the disposable database, before and after the candidate | Identical sets of 40 findings, 25 informational and 15 warnings. The fixture has a different schema inventory from production. |
| Git checks | The delivery receipt lists all 23 paths, exact commit and tree, patch SHA-256, whitespace check and an independent patch replay from the SEC-02c tree. |

| File or receipt | SHA-256 |
| --- | --- |
| Candidate migration | `f4be9455aa7dead1a4259a5b0263ff9d8a10958b801194edbfafe8921a6d3c8f` |
| Pause SQL | `c79fd08ba41464914add65762659ba5cdd223e1283443c95d8e762ac5acd7ca2` |
| Rollback-only SQL tests | `de4de856065f99d4aee7ccb7c60a4b66c70d29162a8c583056e6e64436b062b1` |
| Native SMTP rehearsal | `5bce0128953070f070b5144a9bd49b4d317ca69a535dc6a78c786352b4add87e` |
| Native signed-hook rehearsal | `5e0b04fdb4dc39d64142b443d703fa11682a31150b5bf46414322fb02c450874` |
| Browser geometry and keyboard checks | `4f5ee8a38f52ef6d15d75241052d19a385facc6340dbc2411c80eb9e54b3a134` |

The two local sender tests use synthetic delivery adapters. Provider acceptance describes the handoff. Inbox placement, real Twilio provisioning, the hosted Auth mail route and full database replay require separate evidence. No hosted configuration or product data was changed. [Release decisions](checkpoint.md)

## SEC-02c local verification

**December 12, 2026 UTC · December 11 Pacific.** The approved local batch covers 18 paths on the PR #559 merge tree. No remote CI or hosted change. See the [checkpoint](checkpoint.md) for release blockers. All numbers below refer to isolated runs.

### Transaction, access and recovery

| Test | Observed result |
| --- | --- |
| Isolation | Fresh PostgreSQL 17.12, GoTrue 2.177.0 with 54 Auth migration versions, PostgREST 13.0.7, Edge Runtime 1.73.0 and Supabase JS 2.98.0. Two synthetic agencies. Only loopback, nonlocal route unreachable, no cron or network extension, no real secrets, HTTPS links handled locally, mail captured or refused. All four runs shut down, all six ports closed per run and temporary data directories removed. Zero unexpected proxy requests. |
| Upgrade | The pre-migration Auth probe returned and stored the supplied UUID. The migration preserved fingerprints of all 23 original tables and added one private table. The fixture uses 43 selected excerpts from five migrations. SQL assertions rolled back with matching snapshots. The candidate had 11 read-only windows and the prior writer had seven. Each compared 24 relations without differences. This measures a populated subset only. |
| Database guards | Verified RPC and table privileges, RLS enabled, exact email including literal wildcard, finite expiry, expired and superseded grants, wrong user or address, premature confirmation, forged acceptance by insert or update, skipped insert and outer rollback. No account, profile, acceptance or registration notice survived an aborted signup. A normal delete could not erase an unresolved committed receipt. Deletion after resolution and a synthetic organization cascade both worked. |
| Authorization | Six unauthenticated or user RPC calls denied. Direct Auth signup returned 422, self-service returned 403, unbound Auth admin creation returned 500 without a write. Agent and Team Leader from different agencies could sign in only after local verification. Each redeemed a link once, replay produced no session, and JWT, authority and agency reads matched. The Admin row without issuer or upline produced no platform privilege. Unknown role, Super Admin invitation and inactive upline were refused. |
| Issuing invitations | A supplemental transaction temporarily granted the fixture its baseline authenticated INSERT and DELETE on invitations. With synthetic Admin and Super Admin claims, a dashboard-style INSERT returning ID and token plus Pending DELETE worked in the actor's own agency. RLS rejected the other agency with 42501 on both sides of the migration. All changes rolled back and data fingerprints matched. This models the database policy separately from real Auth and dashboard UI. No hosted issuer result is inferred. |
| Concurrency | Synchronized submissions returned 200 and 409, one user and one captured message. After grant, separate changes to revocation, token, email, expiration in the past or future, role, upline, issuer, agency, licenses and commission all failed. Expiry while waiting under lock also failed. Stale grants could neither create an account nor cancel a replacement. |
| Interrupted writes | Duplicate email, forced profile failure and a dropped request before Auth insertion left Pending. Profile failure and the dropped request both permitted a later retry. Forced cleanup failure gave an unknown result with zero sends, then busy. After cleanup the late insert failed and a fresh attempt succeeded. A lost Auth response after commit resolved once. A dropped resolution request or response gave an unknown result without automatic mail. |
| Delivery and effects | A failed link or refused send kept the unconfirmed account and consumed invitation. Login failed while unconfirmed. Nine messages captured, one refused. Fifteen distinct registration subjects matched 15 users, including two seeds. The test HTTP queue remained empty. Legacy direct acceptance returned 410 on 81 candidate and 41 previous-writer requests. |
| Transition and pause | The unmodified v79 writer read the invitation and its PATCH failed with 400. No account, message or data change. The pause removed uncommitted proof, stopped new admissions and late Auth writes and preserved first resolution of a committed attempt. The second resolution returned unknown. Existing login returned 200. A pre-pause Admin link redeemed with 303 followed by login 200. |

### Automated checks

| Check | Result |
| --- | --- |
| Toolchain | Node 22.16.0, npm 10.9.2, TypeScript 5.8.3, Vitest 3.2.4, Deno 2.5.6, esbuild 0.21.5, Supabase CLI 2.84.5 for the migration filename. Reused installed lockfile dependencies in a separate checkout. No dependency or lockfile change. |
| Edge | Deno check and lint passed. Test formatting passed at width 110. `create-user` passed 73 cases including preflight, six 403 refusals and transport, grant, resolution and provider failures. All 20 deliberate regressions detected. `accept-invite` passed 56 with all 12 negative controls detected. Neither suite recorded unexpected transport. |
| Mail | 62/62 passed. First invocation passed 61 and failed to read two entrypoints required for a source assertion. Granted local read of only the invite-user and send-invite-email entrypoints in addition to the synthetic site variable. No production change or assertion removal. |
| Browser components | Vitest passed 487/487 in 25 files with no reported unhandled errors. Includes 23 signup payload, 27 signup screen and 19 confirmation screen tests. The five-file regression command passed 102/102 and overlaps the 25 files. React Router future warnings remain. Tests exercise components and routing in jsdom. No real browser, inbox or production sign-in was exercised. |
| Types and lint | Root `npx tsc --noEmit` exited 0. Application `npx tsc -p tsconfig.app.json --noEmit` exited 2 with 73 diagnostics across 45 files. Its log was byte-identical to the preceding integration baseline. `npm run lint` exited 1 with the same 10 errors and 147 warnings. After path normalization only three existing AuthContext warning line numbers moved. |
| Build | `npm run build` exited 0, 58 output files, large chunk warning. Git whitespace and exact path checks are required before handoff. Full Vitest, historical SQL suites, hosted advisors, full schema replay, restore and remote checks remain outside these results. |

### Evidence and reproduction

The native receipt SHA-256 is `0fe53143ab84e03dd28e3267f640181628c0fdd6afb0fad31f30d3f40d654afe`. Extract separately, check `SHA256SUMS` and run `python3 scripts/verify.py --archived` offline. Its reproduction guide identifies local inputs and hashes. With those inputs prepared, use only the disposable harness, never a linked project.

```bash
# Inside the isolated native kit
bash run.sh probe
bash run.sh sql
bash run.sh v79
bash run.sh repo
python3 scripts/verify.py
```

For Deno use the [offline SDK setup](#reproducing-the-local-signup-check) and the updated mail adapter. Run the supplied socket-denying runner from the checkout as described in the verification archive. The previous-writer test needs the pinned v79 bundle. No service credentials, provider responses, product source files or service binaries are required to verify the archived native receipts.

| Input | SHA-256 |
| --- | --- |
| Forward migration | `90a364d3ba9ae454f2f6991c06021febf25b536c209c1129f8a36e4330b5dd01` |
| Pause | `7d58e1ad66518342b2ffafc717476790062613bf9f57eb2591331e424f2dca11` |
| SQL test | `edd8e62f749d4e685f1dffbe535702f5ce99725fd4afb058990fe0c3a00fcf1e` |
| create-user entrypoint | `3ea30170e223c2f2d040d85c321df86e1af7d292857fc034bc529556efcf3f54` |
| Application diagnostic log | `3ebfe6dbe21f2dceb218bb94826abd0bcf64e3048cdd3a3d9a1bbb0677b48580` |

## SEC-02b production verification

**December 11, 2026, Pacific.** Chris accepted possible interruption to external clients of direct invitation acceptance, then approved one Supabase deployment, two non-writing requests, advisor reads and a 30-minute observation. Website invitation lookup and signup remain separate. No GitHub publication, merge, frontend promotion, migration, customer invitation or real communication.

| Check | Result and limits |
| --- | --- |
| Source | Main `4067d6206c305646710374fa8259fa233ae03781` and production v68 matched before release. Local commit `524649abcd8819d007ac9f23366055c3de312378`, blob `fccac6824299ebc0f04dddd0b17fe1a52d45fa1a`, supplied the only uploaded file. The 2,718-byte source SHA-256 is `e1c9a296884458f7472f5462adc02d8c5187f52f93ea0b7b373d98daac94c86d`. |
| Upload | The payload utility verified the 2,918-byte files array with SHA-256 `f61b9fe504cd3c2fbd19c6a45b8aac7cf37531a42a997ce662923483a7878f9d`. It was parsed directly. Entrypoint `functions/accept-invite/index.ts`, JWT verification enabled, no import map. The hosted SDK import uses major version 2. Local checks used 2.98.0. |
| Activation | Supabase activated v69 at 20:42:52.492 UTC on the existing function ID `fab1e39d-c20a-4ec6-996d-c8c5edab7bef`. Provider bundle SHA-256 `8d2b9ce37f8915a092f1ae677429dee8554c8df6c8f1ba75cbbb3ae9838e4607`. Deployment, complete source and list reads agreed. The first literal path comparison flagged a file URI versus an absolute path. Removing only the URI scheme produced identical full paths. The returned filename was relative to functions/. |
| Hosted requests | Bodyless OPTIONS returned 200 and `ok`. A POST with the public anonymous JWT and only `{"action":"accept"}` returned 410, the exact generic instruction to open the original link and Cache-Control no-store. Both CORS checks passed. No invitation token, password, identity, redirects or retries. No live lookup, signup, delivery or authenticated user test. |
| Isolation | The native receipt SHA-256 is `4d2eb2e151f28f136292290df08871cd8c75adbcfacfe68aa705e6849e8e6366`. The repository and locally copied create-user v79 stacks each returned 81 expected 410s. Each had 23 unchanged table fingerprints during refusal windows. The two stacks each confirmed and signed in an Agent and Team Leader in separate synthetic agencies. No external delivery. |
| Concurrency and recovery | One winner and one 409 per two simultaneous claims. A revocation before claim blocked creation. An already rotated token failed. Injected release and mail failures exposed separate [recovery gaps](findings.md). These experiments do not prove the behavior of all live grants or post-lookup changes to invitation authority. |
| Observation | 20:42:52.492–21:12:52.492 UTC. The first complete read counted 1,445 gateway records. Two delayed reads agreed on 1,447. Both additional records were unrelated to the monitored routes. The 114 function-edge records included only two target matches, v69 OPTIONS 200 and POST 410 within the two request intervals. Of 12 Auth records, none matched the selected signup or invite events. The three sources can overlap. No organic signup or real delivery was verified. |
| Closeout | At 21:14:02 UTC the entire v69 singleton still matched. Only accept-invite changed among 85 functions. The two adjacent refusal bundles matched byte for byte. The 416-entry migration ledger was unchanged through `20261206033345`. Security, performance and health retained 6, 7 and 0 advisor groups respectively, with identical names, levels and counts. The existing main branch MIGRATIONS_FAILED record remains open. |
| Checks | Root TypeScript passed. Application TypeScript reproduced 73 diagnostics in 45 files. Its log was byte-identical to the candidate. The release changed only the hosted handler and local documentation. |

The earlier local verification below records the state before native and production work.

## SEC-02b local verification

**December 11, 2026 Pacific.** Base [PR #558 merge](https://github.com/cgarness/agentflow-life-insure/commit/4067d6206c305646710374fa8259fa233ae03781). The candidate only changes the legacy Edge handler at runtime. It has not been deployed.

| Check | Result and limits |
| --- | --- |
| Source | Deployed v68 and main matched byte for byte, 4,435 bytes, SHA-256 `1437b13d558b49ef7401a700462e570ae8f767a0cac3b05999977d6050734f1c`. JWT verification on, no import map. The 2,718-byte local index has SHA-256 `e1c9a296884458f7472f5462adc02d8c5187f52f93ea0b7b373d98daac94c86d`. The production gateway was not invoked. |
| Legitimate path | Main and the serving revisions `6a6a4ea1` and `d47ecc8e` use the website invitation page, RPC and create-user. The 84 other deployed slugs and versions match the December 10 review of 504 bundled files. That prior scan found three website link builders and no direct legacy API call. No literal accept-invite match in 15 active cron jobs or 964 public/private routines. Zero unexpired Pending invitations at the 11:15 a.m. snapshot. No identity or invitation token was retrieved. |
| Traffic | Seven daily aggregate windows through December 11 at 11:10 a.m. Pacific contained 360,919 gateway and 38,003 function-edge records. No match on function ID or accept-invite path. Streams can overlap. Retention limits, dynamically assembled requests and rare external clients remain unknown. No successful onboarding was established. |
| Handler | 56/56 cases passed using two synthetic agencies. One preflight 200. All 32 legacy requests returned the same no-store 410, including 16 concurrent requests, replay, revoked, expired, used, rotated, replacement and forged-claim cases. No environment reads or fetch attempts in this phase. No profile, invitation, provider or notification writer remains in the handler. |
| Read path | Six missing or invalid token requests returned 400 before service access. Sixteen verified SDK GETs gave eleven 200 and five 404 outcomes including a simulated service rejection. The old token failed and its replacement resolved. One configuration exception returned a sanitized 500 without transport. All JSON is non-cacheable. Only string body tokens are considered. Query tokens still take precedence. Query-only action text remains lookup-only. HEAD was checked on the callback before HTTP framing. |
| Failure controls | The unmodified candidate passed in the disposable runner. Twelve controls exited 1 for their expected reasons. These cover the v68 handler, attempted update, caught transport, early secret access, lost refusal, wrong status, shared caching, reflected token, missing Pending or expiry checks, extra response fields and raw exception leakage. No tracked source was mutated for these controls. |
| Onboarding | The separate SEC-02a Deno harness passed 31/31. The offline system email and template suites passed 62/62. The five focused Vitest files passed 74/74 on each tree, including the 13 invite modal tests. No real accounts, mail or provider calls. |
| Tooling and debt | Deno check, lint and test formatting passed. Root TypeScript exited 0. Application TypeScript exited 2 with 73 unchanged diagnostics in 45 files and identical output SHA-256 `3ebfe6dbe21f2dceb218bb94826abd0bcf64e3048cdd3a3d9a1bbb0677b48580`. Lint exited 1 with the same 10 errors and 147 warnings after normalizing checkout paths. Both builds exited 0 and all 58 generated files matched. No full Vitest or hosted CI run for this package. |

### Reproducing SEC-02b

Use the [SEC-02a setup](#reproducing-the-local-signup-check) with Node 22.16.0, npm 10.9.2, Deno 2.5.6, the local SDK bundle, synthetic values, isolated cache and process-level network denial. Start this test in a fresh process. Both handler imports and test imports must resolve to the same local HTTP dispatcher. The map is test infrastructure only. Never deploy it.

```bash
entry=supabase/functions/accept-invite/index.ts
testfile=scripts/tests/security/accept-invite-retirement.ts
flags=(--no-remote --no-config --no-lock --node-modules-dir=manual --import-map="$MAP")
deno check "${flags[@]}" "$entry" "$testfile"
deno lint --no-config "$entry" "$testfile"
deno fmt --no-config --line-width=110 --check "$testfile"
deno run --no-prompt --cached-only "${flags[@]}" --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY "$testfile"
```

The SDK used intercepted in-memory transport. This proves handler-level refusal and request shape. It does not exercise a live Edge worker, Auth, PostgreSQL, RLS, delivery or database concurrency. Before release, require isolated before-and-after state checks for two agencies, legitimate confirmation and login, and zero writes on legacy refusal. The [findings register](findings.md) keeps issuer controls, token visibility, metadata trust and canonical claim recovery open.

## SEC-02a local verification

**December 10, 2026 Pacific.** The reviewed base is PR #557 merge `5dd7d2c0386ef58b8f992383e60ac502582605ad`. This package changes only the invitation-only guard at runtime. Deployment, database authorization and delivery are separate gates.

| Check | Result and limits |
| --- | --- |
| Direct signup containment | Separate approved dashboard save. At 20:44:31 PST the reloaded AGENTFLOW CRM production panel showed public signup OFF. Of 30 visible entries, only that switch changed. Email sign-in and confirmation stayed on, anonymous access and manual linking stayed off. All advisor checks completed with unchanged groups (6 security, 7 performance, 0 health). No live identity or message test. |
| Current source | The management read returned ACTIVE create-user v79, `verify_jwt=true`, no import map, bundle `2dc286da9fe29ef6a107e74cf05f4167ee520313e33be9bcd1a045489e086c44`. All four source hashes matched the pre-approval inventory. The normalized entrypoint runtime syntax matched the candidate. Removing the guard restored the base's emitted JavaScript byte for byte with comments omitted. The shared email modules differ. No whole-bundle equivalence claim. |
| Handler | 31/31 local Deno scenarios passed against the candidate. Repeating the same harness on a local copy of the four v79 files produced the same case transcript. One OPTIONS returned 200 with the existing CORS contract. Six credentialed non-invite cases returned the exact 403 JSON without downstream work. The other 24 POSTs covered 12 responses with 200, 11 with 400 and one lost claim with 409. Assertions checked the failure payloads even on HTTP 200. |
| Authority and delivery | Two synthetic agencies, Agent and Team Leader. Explicit and token-only invitations, padded tokens, normalized email in both directions, wildcard mismatches, conflicting roles, agency, upline, states, commission and privilege fields. Checked required lookup columns, claim order, unconfirmed creation, failed-create release request, redirect, link failures and both message formats. 52 simulated SDK requests, seven simulated mail attempts, zero unexpected requests per run. No external transport. |
| Mutation checks | All eight disposable copies exited 1 for their intended reasons. Removed refusal, caught unexpected fetch, wrong status, caller-supplied role, missing role projection, altered claim predicate, wrong redirect and incorrect delivery status. No tracked file was used as a mutation target. |
| Native checks | Deno 2.5.6 check and lint passed for the entrypoint and three test files. Formatting passed for the three new files. The bundled SDK uses the installed declaration file. Remote modules, real providers and sockets were disabled. No hosted gateway, Auth service, database transaction, genuine confirmation link or concurrency proof in this run. |
| Browser | Baseline and candidate each passed 61/61 cases. signupPayload 4, acceptInvitePage 15, signupPage 18, onboardingInviteFlow 24. The standard signup UI still assumes success in mocked cases. A dedicated browser review must cover the non-invite invitation-only message and avoid false success. |
| TypeScript and lint | Root check exited 0 on both trees. Application check exited 2 on both with identical 73 diagnostics in 45 files. Output SHA-256 `3ebfe6dbe21f2dceb218bb94826abd0bcf64e3048cdd3a3d9a1bbb0677b48580`. Lint exited 1 on both. All 10 errors and 147 warnings matched after normalizing the checkout directory only. |
| Build | Both Vite builds exited 0. SHA-256 matched for all 58 files using the same synthetic configuration. Existing bundle-size and browser data warnings remain. |

### Reproducing the local signup check

Use Node 22.16.0 and npm 10.9.2 in a disposable checkout. Install with `npm ci --no-audit --no-fund`. Use an isolated environment with no production credentials. For verification, block network sockets at the operating system boundary including subprocesses. The evidence runner uses Linux seccomp and verifies IPv4, IPv6 and Unix socket denial. Use Deno 2.5.6. Do not grant network access.

Generate an import map outside the tree. Use absolute file URLs for these three specifiers. Keep the real relative handler and shared imports.

| Module | Local target |
| --- | --- |
| `https://deno.land/std@0.190.0/http/server.ts` | `scripts/tests/security/support/create-user-http.ts` |
| `https://esm.sh/resend@3.2.0` | `scripts/tests/security/support/create-user-mail.ts` |
| `https://esm.sh/@supabase/supabase-js@2` | Bundle `node_modules/@supabase/supabase-js/dist/index.mjs` (2.98.0) with installed esbuild 0.21.5, browser platform and ESM output. Include a `// @ts-self-types` directive pointing to the sibling `index.d.mts` file URL so Deno checks the real SDK types. The original remote major import is floating. |

Set only the four synthetic values checked by the harness for Edge configuration. Use a scratch Deno cache. The verification archive supplies the map generator, fence, checks and disposable mutation runner. With `MAP` set to the generated path, the Deno commands inside the fence are

```bash
testfile=scripts/tests/security/create-user-invitation-only.ts
flags=(--no-lock --no-config --no-remote --node-modules-dir=manual --import-map="$MAP")
deno check "${flags[@]}" "$testfile" supabase/functions/create-user/index.ts
deno lint --no-config supabase/functions/create-user/index.ts "$testfile" scripts/tests/security/support/create-user-{http,mail}.ts
deno run --no-prompt --cached-only "${flags[@]}" --allow-env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,PUBLIC_SITE_URL,RESEND_API_KEY "$testfile"
```

The harness records forbidden requests outside the handler's exception boundary. Exits on invalid transport are part of acceptance. Never relax this to a successful HTTP response alone. FND-02 owns the durable CI gate.

## SEC-01 production verification · December 6, 2026 UTC

| Check | Evidence and scope |
| --- | --- |
| Candidate custody and single submission | Exact array and handler digests matched the approved packet. The operator used the decoded verified array and recorded a single deployment marker. Supabase returned ACTIVE v79 at 17:13:57.415. |
| Management identity and complete source | Deploy result, project list and two full function reads agreed on the ID, version, settings, provider digest and exact entrypoint. The only returned file matched all 466 handler bytes. The release record explains the functions-relative filename. |
| Live Control Center compatibility | One anonymous, bodyless OPTIONS returned `200` and `ok`, with `Access-Control-Allow-Origin: *` and the original four allowed headers. Curl exited 0 and followed zero redirects. |
| Live refusal | One anonymous, bodyless GET returned `410`, the expected JSON error and `Cache-Control: no-store`. Curl exited 0 and followed zero redirects. Both checks used the query-free canonical project URL and disabled retries. No production signup ran. |
| Privileged side effects | The live handler bytes match the locally instrumented denial handler. The 56-request native matrix, local role tests and DB fingerprints belong to the prior rehearsal. The live checks demonstrate hosted responses to two methods. |
| TypeScript | Node 22.16.0, npm 10.9.2, TypeScript 5.8.3. `npx tsc --noEmit` exited 0. `npx tsc -p tsconfig.app.json --noEmit` exited 2 with the same 73 diagnostics in 45 files, output SHA-256 `3ebfe6dbe21f2dceb218bb94826abd0bcf64e3048cdd3a3d9a1bbb0677b48580`. Existing compiled source, lockfile and native test candidate matched the rehearsal. The full Vitest/build results below belong to their original revisions. |

**30-minute production observation completed.** The exact baseline was 16:43:57.415–17:13:57.415 UTC. The post-release window was 17:13:57.415–17:43:57.415 UTC, sampled every five minutes. The first and delayed final reads agreed, and both gateway and function streams had later records. The fixed-window reread finished at 17:45:00 UTC.

| Source | Prior 30 min | Post-release 30 min | Matched traffic |
| --- | ---: | ---: | --- |
| Gateway | 712 | 889 | Zero target or monitored onboarding route matches. All post-release rows carried method, status and route key. |
| Function edge | 105 | 104 | One v79 OPTIONS 200 and one v79 GET 410, each within its corresponding smoke interval. Zero additional target or monitored onboarding events. All rows carried the fields used for matching. |
| Auth | 8 | 3 | Zero matching signup, invitation or admin-create path or signup-action entries. |

No additional caller-impact signal appeared in these sources. They count different stages and may overlap. Caller attribution rests on method, status, version and time. Organic onboarding success and effects on infrequent callers remain unobserved. A 17:44:17 UTC management read independently confirmed ACTIVE v79 and the exact approved source. The observation summary SHA-256 is `af7fe41aa2ca8fe2ddd8958d88ed68675396ec1c1df252477ed0129911627925`.

See the [production manifest](release-plan.md) for exact artifacts and recovery. Machine receipts include management comparisons, sanitized curl results, query definitions and per-window counts. All readiness gates outside the measured release scope retain their prior status.

## Historical FND-00/FND-01 local verification

December 6, 2026 · local FND-00/FND-01 · integration owner Codex · **NOT READY**. The [baseline](baseline.md) identifies the source, environment and service readbacks. The [findings register](findings.md) owns remediation. Commands in this record used Node 22.16.0 and npm 10.9.2 against the checked-in lockfile.

**Final local integration result.** 535 files, 7,771 passing assertions, zero failed collections or assertions, 38 pending and zero reported unhandled errors. All 38 pending identities match the original CI artifact. The nine targeted files executed 153 assertions. Application TypeScript still has 73 diagnostics and whole-repository lint still has 10 errors and 147 warnings. Native database, provider, recovery, release and final product evidence remain open.

## Test and tool receipts

The original CI artifact 15972204064 from run 47612367812 has SHA-256 `0404a92c148be71bfc133c4d8e63b26e03a7f44dca13b5addfcab55c99a7e56d`. It recorded 535 file results, 7,697 passing assertions, one failed assertion, eight collection failures, 38 pending cases and zero reported unhandled errors. The nine failed files are listed below. Application TypeScript had 73 diagnostics across 45 paths. Root TypeScript and the build exited zero. CI used scoped lint.

The detached local baseline and local edited worktree share base `3a53e40bcee557063c2b822e61cd986404921855` and locked dependencies. Receipts reside outside Git under `/workspace/agentflow-evidence/`. The base/candidate full runs exposed a local subprocess-capture restriction and missing historical objects. The base-ipc/candidate-ipc measurements use the corrected, network-fenced runner and verified history. Only the individually measured rows below are asserted. Local test commands ran with UTC, CI, offline npm resolution and the existing runtime-error reporter. The runner counted files via JSON `testResults` and cases via each file’s `assertionResults`. The reporter records unhandled errors separately.

| Tree | Check | Exit | Measured result | SHA-256 of primary evidence |
|---|---|---:|---|---|
| base | root | 0 | Root project-reference protocol check | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| base | app | 2 | 73 diagnostics | `3ebfe6dbe21f2dceb218bb94826abd0bcf64e3048cdd3a3d9a1bbb0677b48580` |
| base | lint | 1 | 157 problems (10 errors, 147 warnings) | `c2e38514da9a0c086dae1f3af6ce243d72cce6add429cb3a8da1641265f5fd99` |
| base | build | 0 | Vite production build | `bb19666b703f9255c2851093a962098b2671a5c2c60e1d3b9cac8198fd32f2c8` |
| base | full | 1 | 535 files, 15 failed files, 7663 passed, 13 failed, 60 pending/skipped, 0 todo, 0 unhandled | `59cc354615ead7b3ca996d9ca8af774bd3fe0af377065b13d089547076b366ab` |
| candidate | root | 0 | Root project-reference protocol check | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| candidate | app | 2 | 73 diagnostics | `3ebfe6dbe21f2dceb218bb94826abd0bcf64e3048cdd3a3d9a1bbb0677b48580` |
| candidate | lint | 1 | 157 problems (10 errors, 147 warnings) | `43ece059cf4609e7817ca1f6aa44ac4c7380affe8bca359d7984b3510b058dff` |
| candidate | build | 0 | Vite production build | `599314247966f174eba4af98f164e0f575125b6dc80685772f8410e5ebd6916e` |
| candidate | focused | 0 | 9 files, 0 failed files, 153 passed, 0 failed, 0 pending/skipped, 0 todo, 0 unhandled | `8fe946fd57bf623c99a1163566e4bba0094d01800a12e448ff147704bcf9fe6b` |
| candidate | full | 1 | 535 files, 4 failed files, 7740 passed, 9 failed, 60 pending/skipped, 0 todo, 0 unhandled | `ccf39638ba67a490e62fcc19ae3661f90e729f7186517e45c78b42972aff9901` |
| base-ipc | recovery | 1 | 8 files, 1 failed files, 172 passed, 1 failed, 0 pending/skipped, 0 todo, 0 unhandled | `6a1e05eb6dc3a51690839f66f63513d9178cb66a6772a739dbfec9ecce49db24` |
| candidate-ipc | recovery | 0 | 5 files, 0 failed files, 49 passed, 0 failed, 0 pending/skipped, 0 todo, 0 unhandled | `4d2f0c42369a93675231155b6b9e1415bde523faee558cb367a5d140c4579e6a` |
| candidate-ipc | full | 0 | 535 files, 0 failed files, 7771 passed, 0 failed, 38 pending/skipped, 0 todo, 0 unhandled | `d2e886f596e8b5c4ce54bf8a7c67c03fa2835d316d5fe02bbc2dc170610882ba` |

### Exact execution

Paths below refer to the local evidence layout. Each receipt also stores UTC start/end, execution directory, exit and reporter path. Check commands were run from the corresponding worktree. For the -ipc runs the outer process loaded a Linux seccomp filter inherited by all test descendants. It returned EPERM for socket, connect, bind, listen and io_uring_setup while permitting standard streams and worker IPC.

~~~bash
# base/app.receipt · 2026-12-06T06:51:25.285120+00:00 → 2026-12-06T06:53:32.715516+00:00 · exit 2
npx tsc -p tsconfig.app.json --noEmit
# base/build.receipt · 2026-12-06T06:55:18.816233+00:00 → 2026-12-06T06:56:38.344826+00:00 · exit 0
npm run build
# base/full.receipt · 2026-12-06T06:51:19.300585+00:00 → 2026-12-06T07:08:41.768533+00:00 · exit 1
VITEST_RUNTIME_ERROR_FILE=/workspace/agentflow-evidence/base/full-runtime.json npx --no-install vitest run --maxWorkers=2 --minWorkers=1 --reporter=json --reporter=/tmp/agentflow-baseline/scripts/vitest-runtime-error-reporter.mjs --outputFile=/workspace/agentflow-evidence/base/full.json
# base/lint.receipt · 2026-12-06T06:53:32.727855+00:00 → 2026-12-06T06:55:18.803567+00:00 · exit 1
npm run lint
# base/root.receipt · 2026-12-06T06:51:24.212569+00:00 → 2026-12-06T06:51:25.283929+00:00 · exit 0
npx tsc --noEmit
# candidate/app.receipt · 2026-12-06T06:52:41.508411+00:00 → 2026-12-06T06:55:55.015256+00:00 · exit 2
npx tsc -p tsconfig.app.json --noEmit
# candidate/build.receipt · 2026-12-06T06:57:32.992311+00:00 → 2026-12-06T06:58:37.323919+00:00 · exit 0
npm run build
# candidate/focused.receipt · 2026-12-06T06:51:24.212151+00:00 → 2026-12-06T06:51:36.600186+00:00 · exit 0
VITEST_RUNTIME_ERROR_FILE=/workspace/agentflow-evidence/candidate/focused-runtime.json npx --no-install vitest run --maxWorkers=2 --minWorkers=1 --reporter=json --reporter=/workspace/agentflow-foundation/scripts/vitest-runtime-error-reporter.mjs --outputFile=/workspace/agentflow-evidence/candidate/focused.json src/components/contacts/__tests__/addLeadAssignmentGate.test.ts src/hooks/__tests__/dialerCampaignPresenceHook.test.ts src/lib/__tests__/contactName.test.ts src/lib/__tests__/contactScope.test.ts src/lib/__tests__/leadDisposition.test.ts src/lib/__tests__/userLocalDayBounds.test.ts src/lib/control-center/runtimeEventLogger.test.ts src/lib/custom-fields-settings.test.ts src/lib/__tests__/recordingRetentionVoicemail.test.ts
# candidate/full.receipt · 2026-12-06T06:51:51.035760+00:00 → 2026-12-06T07:08:56.605857+00:00 · exit 1
VITEST_RUNTIME_ERROR_FILE=/workspace/agentflow-evidence/candidate/full-runtime.json npx --no-install vitest run --maxWorkers=2 --minWorkers=1 --reporter=json --reporter=/workspace/agentflow-foundation/scripts/vitest-runtime-error-reporter.mjs --outputFile=/workspace/agentflow-evidence/candidate/full.json
# candidate/lint.receipt · 2026-12-06T06:55:55.035470+00:00 → 2026-12-06T06:57:32.971645+00:00 · exit 1
npm run lint
# candidate/root.receipt · 2026-12-06T06:52:37.314521+00:00 → 2026-12-06T06:52:41.507362+00:00 · exit 0
npx tsc --noEmit
# base-ipc/recovery.receipt · 2026-12-06T07:10:44.403914+00:00 → 2026-12-06T07:11:05.569867+00:00 · exit 1
VITEST_RUNTIME_ERROR_FILE=/workspace/agentflow-evidence/base-ipc/recovery-runtime.json npx --no-install vitest run --maxWorkers=2 --minWorkers=1 --reporter=json --reporter=/tmp/agentflow-baseline/scripts/vitest-runtime-error-reporter.mjs --outputFile=/workspace/agentflow-evidence/base-ipc/recovery.json src/lib/__tests__/edgePayloadVerification.test.ts src/lib/__tests__/recordingRetentionHandler.test.ts src/lib/__tests__/voicemailOwnership.test.ts src/lib/__tests__/voicemailOwnershipRecovery.test.ts src/lib/__tests__/recordingRetentionBaseline.test.ts src/lib/__tests__/recordingRetentionVoicemail.test.ts src/components/contacts/__tests__/fullScreenContactViewSaveFailure.test.tsx src/components/settings/google-sheets/__tests__/googleSheetsV2Ui.test.tsx
# candidate-ipc/full.receipt · 2026-12-06T07:10:55.242961+00:00 → 2026-12-06T07:21:17.974874+00:00 · exit 0
VITEST_RUNTIME_ERROR_FILE=/workspace/agentflow-evidence/candidate-ipc/full-runtime.json npx --no-install vitest run --maxWorkers=2 --minWorkers=1 --reporter=json --reporter=/workspace/agentflow-foundation/scripts/vitest-runtime-error-reporter.mjs --outputFile=/workspace/agentflow-evidence/candidate-ipc/full.json
# candidate-ipc/recovery.receipt · 2026-12-06T07:10:37.735201+00:00 → 2026-12-06T07:10:42.433990+00:00 · exit 0
VITEST_RUNTIME_ERROR_FILE=/workspace/agentflow-evidence/candidate-ipc/recovery-runtime.json npx --no-install vitest run --maxWorkers=2 --minWorkers=1 --reporter=json --reporter=/workspace/agentflow-foundation/scripts/vitest-runtime-error-reporter.mjs --outputFile=/workspace/agentflow-evidence/candidate-ipc/recovery.json src/lib/__tests__/edgePayloadVerification.test.ts src/lib/__tests__/recordingRetentionHandler.test.ts src/lib/__tests__/voicemailOwnership.test.ts src/lib/__tests__/voicemailOwnershipRecovery.test.ts src/lib/__tests__/recordingRetentionBaseline.test.ts
~~~

### Previously failing files

| Relative path | Historical execution | Focused candidate passed |
|---|---|---:|
| `src/components/contacts/__tests__/addLeadAssignmentGate.test.ts` | 0 collected, missing Supabase URL | 5 |
| `src/hooks/__tests__/dialerCampaignPresenceHook.test.ts` | 0 collected, missing Supabase URL | 3 |
| `src/lib/__tests__/contactName.test.ts` | 0 collected, missing Supabase URL | 24 |
| `src/lib/__tests__/contactScope.test.ts` | 0 collected, missing Supabase URL | 19 |
| `src/lib/__tests__/leadDisposition.test.ts` | 0 collected, missing Supabase URL | 5 |
| `src/lib/__tests__/recordingRetentionVoicemail.test.ts` | 79 passed, 1 failed | 80 |
| `src/lib/__tests__/userLocalDayBounds.test.ts` | 0 collected, missing Supabase URL | 11 |
| `src/lib/control-center/runtimeEventLogger.test.ts` | 0 collected, missing Supabase URL | 5 |
| `src/lib/custom-fields-settings.test.ts` | 0 collected, missing Supabase URL | 1 |

The retention comparison pins the inclusive authentication/conversation region of `supabase/functions/recording-retention-purge/index.ts` in commit `1b93f89f990b1482d90bf935633594c2851b8da8`, full-file Git blob `6742882905812ca569b35917c9d189f501a55700`. The 3,487-byte fixture has SHA-256 `0de994f14c9bc147c672e10c82efce801cf39eda9c52085e6d45938350cf1f77`. Its origin is repository history. Evidence for deployed v29 would require separate deployment provenance.

### Application diagnostics

The following identities give the CI coordinates and code for each diagnostic. The SHA-256 of the complete historical `branch-app-tsc.log`, including diagnostic text and continuation lines, is `3ebfe6dbe21f2dceb218bb94826abd0bcf64e3048cdd3a3d9a1bbb0677b48580`.

| Path | Line, column, TS code |
|---|---|
| `src/components/calendar/AppointmentModal.tsx` | `239,61 TS2345` |
| `src/components/contacts/AddTaskModal.tsx` | `85,34 TS2345` |
| `src/components/contacts/AgentModal.tsx` | `87,17 TS2353` |
| `src/components/contacts/ContactsFilterModal.tsx` | `121,21 TS2367` |
| `src/components/contacts/ConvertLeadModal.tsx` | `188,7 TS2322` |
| `src/components/contacts/KanbanCard.tsx` | `129,66 TS2339` |
| `src/components/dashboard/__tests__/dashboardDateBounds.test.ts` | `148,13 TS2869` |
| `src/components/settings/CallScripts.tsx` | `263,17 TS2769` |
| `src/components/settings/ContactManagement.tsx` | `541,28 TS2339` |
| `src/components/settings/CustomMenuLinks.tsx` | `143,28 TS2339` |
| `src/components/settings/Permissions.tsx` | `309,42 TS2769`, `643,16 TS2769` |
| `src/components/settings/phone/CarrierReputationPanel.tsx` | `44,84 TS2322` |
| `src/components/settings/templateAttachmentUtils.ts` | `13,29 TS2345` |
| `src/components/settings/useTemplateModalForm.ts` | `179,71 TS2339` |
| `src/components/workflows/NewFolderModal.tsx` | `36,22 TS2345` |
| `src/constants/trainingData.ts` | `9,5 TS2353`, `21,5 TS2353`, `31,5 TS2353`, `43,5 TS2353`, `55,5 TS2353` |
| `src/contexts/TwilioContext.tsx` | `1423,9 TS2367`, `1553,13 TS2367`, `1561,17 TS2367`, `1575,11 TS2367`, `1627,5 TS2322`, `1631,11 TS2367` |
| `src/contexts/__tests__/impersonationAuthority.test.tsx` | `120,17 TS2352`, `167,26 TS2352` |
| `src/contexts/__tests__/sessionIdentityAuthority.test.tsx` | `1190,54 TS2345` |
| `src/hooks/useLeadLock.ts` | `101,21 TS2352`, `105,15 TS2352` |
| `src/hooks/useResources.ts` | `26,7 TS2322`, `70,7 TS2322` |
| `src/hooks/useTraining.ts` | `25,7 TS2322`, `52,57 TS2339`, `52,72 TS2339` |
| `src/lib/__tests__/contactsAgentsScope.test.tsx` | `228,67 TS2339` |
| `src/lib/__tests__/contactsGatingRender.test.tsx` | `52,129 TS2339` |
| `src/lib/__tests__/contactsRender.test.tsx` | `39,129 TS2339` |
| `src/lib/__tests__/impersonationProfile.test.ts` | `126,67 TS2322` |
| `src/lib/__tests__/voicemailCleanupStarvation.test.ts` | `545,27 TS2339` |
| `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` | `307,5 TS2353` |
| `src/lib/supabase-messages.ts` | `240,37 TS2589`, `415,17 TS2352`, `422,19 TS2589`, `463,7 TS2345` |
| `src/lib/supabase-recruits.ts` | `192,5 TS2741` |
| `src/lib/supabase-users.ts` | `774,23 TS2551` |
| `src/lib/twilio-voice.ts` | `249,7 TS2353` |
| `src/pages/LandingPageTest1.tsx` | `47,5 TS2322`, `257,15 TS2322`, `288,15 TS2322`, `312,15 TS2322`, `336,15 TS2322` |
| `src/pages/SuperAdminDashboard.tsx` | `385,20 TS2352`, `425,20 TS2352` |
| `src/pages/SuperAdminOrgDetail.tsx` | `120,22 TS2352` |
| `src/pages/Training.tsx` | `147,53 TS2345` |
| `src/pages/__tests__/contactsAgentsRenderIsolation.test.tsx` | `64,76 TS2339` |
| `src/pages/__tests__/contactsImportHistoryTab.test.tsx` | `89,79 TS2339` |
| `src/pages/__tests__/contactsViewAsFailClosed.test.tsx` | `78,79 TS2339` |
| `src/pages/__tests__/contactsViewAsPreferences.test.tsx` | `78,79 TS2339` |
| `src/pages/__tests__/conversationsViewAs.test.tsx` | `73,76 TS2339` |
| `src/pages/__tests__/onboardingFounderFlow.test.tsx` | `122,57 TS2493`, `170,57 TS2493` |
| `src/pages/__tests__/onboardingInviteFlow.test.tsx` | `126,57 TS2493` |
| `src/pages/__tests__/onboardingLicensedStates.test.tsx` | `101,48 TS2493` |
| `supabase/functions/recording-retention-purge/voicemail.ts` | `901,48 TS2339`, `903,52 TS2339`, `905,50 TS2339`, `940,73 TS2322`, `1004,24 TS2339` |

### Pending cases

The historical full run left the following cases pending. Preserve each until its required environment or native fixture produces a named result on the reviewed candidate. Thirty-one cases depend on Pacific local-date/DST behavior. Seven depend on isolated native services or generated PostgreSQL payloads. The reason in the last column is the required verification context.

| Path | Pending test name | Required verification |
|---|---|---|
| `src/components/contacts/__tests__/addTaskModalDueDate.test.tsx` | Los Angeles day boundaries at 9:30 PM PDT the default due date is still TODAY (the UTC date is already tomorrow) | TZ=America/Los_Angeles |
| `src/components/contacts/__tests__/addTaskModalDueDate.test.tsx` | Los Angeles day boundaries at noon PDT today's date validates and is stored as PDT midnight (07:00Z), not UTC midnight | TZ=America/Los_Angeles |
| `src/components/contacts/__tests__/fullScreenContactViewSchedule.test.tsx` | Schedule → stored instants in the viewer's zone (America/Los_Angeles only) a PDT afternoon is stored as the matching UTC instant | TZ=America/Los_Angeles |
| `src/components/contacts/__tests__/fullScreenContactViewSchedule.test.tsx` | Schedule → stored instants in the viewer's zone (America/Los_Angeles only) a late-evening slot lands on the next UTC day without shifting the local date | TZ=America/Los_Angeles |
| `src/components/contacts/__tests__/fullScreenContactViewSchedule.test.tsx` | Schedule → stored instants in the viewer's zone (America/Los_Angeles only) the day after DST ends uses the PST offset | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | America/Los_Angeles FALL BACK — 2026-11-01 (25-hour day) +1 day ACROSS the transition is 2026-11-02 00:00 local | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | America/Los_Angeles FALL BACK — 2026-11-01 (25-hour day) +1 day from 2026-10-31 midnight is 2026-11-01 00:00 local, not 23:00 on 10-31 | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | America/Los_Angeles FALL BACK — 2026-11-01 (25-hour day) a +4 day window keeps BOTH ends at 00:00 local across the transition | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | America/Los_Angeles FALL BACK — 2026-11-01 (25-hour day) the naive fixed-millisecond approach DRIFTS the other way | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | America/Los_Angeles SPRING FORWARD — 2026-03-08 (23-hour day) +1 day ACROSS the transition is 2026-03-09 00:00 local | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | America/Los_Angeles SPRING FORWARD — 2026-03-08 (23-hour day) +1 day from 2026-03-07 midnight is 2026-03-08 00:00 local, not 01:00 | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | America/Los_Angeles SPRING FORWARD — 2026-03-08 (23-hour day) a +4 day window keeps BOTH ends at 00:00 local across the transition | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | America/Los_Angeles SPRING FORWARD — 2026-03-08 (23-hour day) a -30 day overdue lookback stays local midnight across the transition | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | America/Los_Angeles SPRING FORWARD — 2026-03-08 (23-hour day) the naive fixed-millisecond approach DRIFTS — the bug being fixed | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | a 7-day window spans 7 calendar days even across a transition fall: elapsed time is 7 days PLUS one hour | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | a 7-day window spans 7 calendar days even across a transition spring: 7 calendar days, not 6 or 8 | TZ=America/Los_Angeles |
| `src/components/dashboard/__tests__/localCalendar.test.ts` | addLocalDays preserves wall-clock time keeps 09:00 as 09:00 across the spring transition | TZ=America/Los_Angeles |
| `src/components/leaderboard/__tests__/correctedPremiumSurfaces.test.tsx` | corrected premium surfaces (RL-17) a payload file without the correction bundles fails | REPORTS_SQL_PAYLOADS with correction bundles |
| `src/components/leaderboard/__tests__/correctedPremiumSurfaces.test.tsx` | corrected premium surfaces (RL-17) the Leaderboard row, Dashboard AP card, Goal progress and Recent Wins move from $1,200.00 to $1,440.00 | REPORTS_SQL_PAYLOADS with correction bundles |
| `src/lib/__tests__/contactFollowUps.test.ts` | viewerTimeZoneLabel follows DST at the given instant: PDT before Nov 1 2026, PST after | TZ=America/Los_Angeles |
| `src/lib/__tests__/reportsIntegrity.test.ts` | Reports v2 integrity accepts all six actual PostgreSQL responses through runtime contracts | generated REPORTS_SQL_PAYLOADS |
| `src/lib/__tests__/reportsV3Schemas.test.ts` | real SQL payloads (REPORTS_V3_PAYLOADS) parses every reader at agency, team and personal scope | generated REPORTS_V3_PAYLOADS |
| `src/lib/__tests__/saveAppointmentPayload.test.ts` | saveAppointment payload PDT: 2:30 PM on 2026-10-15 is stored as 21:30Z, not the naive 14:30 | TZ=America/Los_Angeles |
| `src/lib/__tests__/saveAppointmentPayload.test.ts` | saveAppointment payload PST: 2:30 PM on 2026-12-15 is stored as 22:30Z | TZ=America/Los_Angeles |
| `src/lib/__tests__/taskDates.test.ts` | getTaskDueStatus — TasksPanel's rule on the local day a date picked for 9/28 and stored as local midnight is 'today' on 9/28 in LA | TZ=America/Los_Angeles |
| `src/lib/__tests__/taskDates.test.ts` | parseLocalDateInput / localDateInputToIso in Los Angeles the persisted instant is 07:00Z (PDT midnight), not UTC midnight | TZ=America/Los_Angeles |
| `src/lib/__tests__/taskDates.test.ts` | today / validation at 9:30 PM PDT the default is still today (the UTC date is already tomorrow) | TZ=America/Los_Angeles |
| `src/lib/__tests__/taskDates.test.ts` | today / validation at noon PDT the default is the LOCAL date and today validates | TZ=America/Los_Angeles |
| `src/lib/calendar/__tests__/localDateTime.test.ts` | localDateTimeToIso 12:00 AM and 12:45 PM edges in LA | TZ=America/Los_Angeles |
| `src/lib/calendar/__tests__/localDateTime.test.ts` | localDateTimeToIso DST gap: 2027-03-14 2:30 AM does not exist and rolls forward to 3:30 AM PDT (10:30Z) | TZ=America/Los_Angeles |
| `src/lib/calendar/__tests__/localDateTime.test.ts` | localDateTimeToIso DST overlap: 2026-11-01 1:30 AM resolves to the first (PDT) occurrence (08:30Z) | TZ=America/Los_Angeles |
| `src/lib/calendar/__tests__/localDateTime.test.ts` | localDateTimeToIso PDT summer: 2026-09-30 2:30 PM Los Angeles → 21:30Z (UTC−7) | TZ=America/Los_Angeles |
| `src/lib/calendar/__tests__/localDateTime.test.ts` | localDateTimeToIso PST winter: 2026-12-15 2:30 PM Los Angeles → 22:30Z (UTC−8) | TZ=America/Los_Angeles |
| `src/lib/calendar/__tests__/localDateTime.test.ts` | localDateTimeToIso day after fall-back uses PST: 2026-11-02 9:00 AM → 17:00Z | TZ=America/Los_Angeles |
| `src/lib/calendar/__tests__/localDateTime.test.ts` | localDateTimeToIso late evening crosses the UTC day: 2026-10-31 11:30 PM → 2026-11-01T06:30Z | TZ=America/Los_Angeles |
| `src/lib/commission/__tests__/changeSetServer.integration.test.ts` | editor change sets against the real server operation refuses a change set built on a stale revision and changes nothing | isolated local COMP_DB_URL with server operations |
| `src/lib/commission/__tests__/changeSetServer.integration.test.ts` | editor change sets against the real server operation saves an edited draft as one change set and reads back exactly that draft | isolated local COMP_DB_URL with server operations |
| `src/test/integration/hierarchyFrontendCompat.integration.test.ts` | hierarchy frontend ↔ database compatibility (R2) has PostgREST and every state database | HIERARCHY_COMPAT=1 with native state databases and PostgREST |

### Isolation controls exercised

Out-of-tree Vitest probes used synthetic hosts and the candidate setup. One positive case supplied a dedicated transport double. Four negative cases attempted fetch after restoring globals, window fetch after restoring a spy, XMLHttpRequest and WebSocket. Every negative case failed the probe even when the test caught the immediate error. A nested suite with a passing body also failed at teardown after a caught fetch. The dedicated hierarchy probe permitted its test-local loopback fake and rejected an external target. A separate configuration probe verified the synthetic URL and key override ambient values. Logs are checksums of the original local evidence.

| Probe | Result evidence | SHA-256 |
|---|---|---|
| config | `agentflow-config-probe.log` | `31b840f8932d07533bddb16966766e043c75d28d4a9975e1d029fc843469cc90` |
| hierarchy | `agentflow-hierarchy-probe.log` | `4889fc8f2af14b36939a186f7aff4d7dd77682b1e6723e6898821c55368ed6ca` |
| transport | `agentflow-transport-probe.log` | `940a09ab6e27a73b2d4c345a433d1798d7db0c858fea079139c703656d5a750a` |

## Product and recovery acceptance

These rows remain **unverified on a final release candidate**. Codex owns execution and evidence collection. Chris owns business targets, production approval and feature acceptance. Each receipt must identify the source tree, fixture revision, runner versions, effective actor, expected durable effects and any omitted conditions. The named files are starting points for the relevant suites.

| Surface | Starting fixture or evidence source | Proof still required |
|---|---|---|
| Session and View As | `src/contexts/__tests__/sessionIdentityAuthority.test.tsx`, `src/contexts/__tests__/impersonationAuthority.test.tsx` | Sign-out, expiration, downgrade and agency/view switch invalidate cached capabilities. A delayed response cannot restore prior authority. |
| Invitations, provisioning and profiles | `src/contexts/__tests__/signupPayload.test.tsx`, `supabase/tests/p0_profile_authorization.sql` | Native invite-only signup, concurrent one-time claim, exact normalized email, trusted role/org/upline, rollback and zero duplicate notifications. Verify the separate SEC-01 containment packet. |
| Contacts, imports and hierarchy | `supabase/tests/hierarchy_stabilization_rls.sql`, `supabase/tests/import_campaign_attachment.sql` | Allowed downline read/write, two-agency denial, optional missing records, import and undo with stable IDs, preserved history on conversion. |
| Campaign claims and queues | `e2e/team-open-local/scenarios.mjs`, `supabase/tests/dialer_dnc_concurrency.sql` | Personal/Team/Open eligibility, contention, heartbeat, lock loss, DNC, one advancement, counters against canonical rows. |
| Outbound dialer | `scripts/tests/dialer-reliability/check.mjs`, `e2e/team-open-local/fakeTwilioVoice.ts` | Defer row creation and Voice.js connect across cancellation. Check late callbacks, navigation, retry, timeout, redial, Auto Dial and dispositions against original identity, timestamps and recording ownership. |
| Inbound and voicemail | `supabase/tests/automation_v2_inbound.sql`, `src/lib/__tests__/recordingRetentionVoicemail.test.ts` | Isolated signed callbacks in duplicate and reversed order, inbound eligibility, voicemail ownership, recording retention and refusal with exact row/intent counts. |
| SMS, email and OAuth | `supabase/tests/communications_agreement.sql`, `supabase/tests/communications_automation_channels.sql` | Authorized sender, mailbox, recipient window, refusal at final handoff, attachment scope, OAuth refresh, ambiguous acceptance held for reconciliation. |
| Existing Automations | `e2e/automations-local/README.md`, `supabase/tests/automation_upgrade.sql` | Fenced local leases, preview without enrollment, immutable published versions, authorized authoring, existing resume/exit and receipt reconciliation across retries and rollback. |
| Appointments and tasks | `supabase/tests/automation_v2_appointments.sql`, `supabase/tests/automation_v2_tasks.sql` | DST, concurrent reschedule, cancel and retry, callback scheduling, creator/automation attribution and deadline. |
| Policies, reports, leaderboards | `supabase/tests/policy_sale_recording.sql`, `supabase/tests/reports_v3_differential.sql`, `supabase/tests/group_leaderboard_access_matrix.sql` | Reconcile actual call, disposition and sale receipts to each surface's date/cohort rules. Preserve deliberate group peer-metric limits and scoped drilldowns. |
| Commissions | `supabase/tests/policy_commission_tracking.sql`, `supabase/tests/policy_commission_security.sql` | Money precision, immutable estimates, append-only receipts and corrections, scoped visibility and idempotency. |
| Sheets and imports | `supabase/tests/google_sheets_push.sql`, `supabase/tests/google_sheets_import.sql` | Agency-owned authorization, ordered and duplicate retries, stable row identity, checkpoint recovery and no null overwrite. |
| Training, resources and templates | `src/components/training/__tests__/resourceCardMeta.test.tsx`, `src/hooks/useTraining.ts`, `src/hooks/useResources.ts` | Correct payload and scoped insert/upload, preserved drafts, duplicate prevention, two-agency read/write/move/copy/delete and existing URL compatibility. |
| Settings, Admin and UI | `src/components/settings/Permissions.tsx`, `docs/design/AgentFlow_Design_Standard.md` | Data-only permission serialization and native enforcement. Check changed routes at desktop/tablet/mobile sizes in both themes, keyboard/focus, loading/empty/error and failed-save states. |
| Synthetic workday | `e2e/team-open-local/README.md` and `e2e/automations-local/README.md` | Combine import, contested calls, dispositions, tasks, communications, appointment, policy and reporting across bounded agents, slow responses and interrupted sessions. Reconcile each actor's totals, no duplicate external intent, and repeated-operation memory/latency. |
| Clean replay and populated upgrade | `supabase/migrations/20260806000000_baseline_production_schema.sql`, `supabase/seed_reference/bootstrap_reference_data.sql` | Independently compare effective schema, policies, grants, indexes, triggers, publications, fixtures and authoritative writers after both paths. Reconcile the failed Supabase branch record separately. |
| Recovery | `docs/plans/2026-10-17-uv-profile-sync/recovery.md`, `supabase/ops/cron_definitions.md` | Verify backup/PITR inventory and owner, restore in isolation with outbound effects fenced, recover Storage bytes, compare hashes and scope, preserve newer refusals and reconcile provider outcomes, measure duration/point against Chris's approved objectives. |
| Performance, operations and release | `supabase/tests/reports_v3_performance.sql`, `docs/plans/automations-v2/release-plan.md` | Measure agency-size p95, queue/lock timings, backlog age and provider receipts. Verify owner-routed alerts in an approved test route, alias readback, complete Edge bundle/ledger, mixed-version recovery and independent review. |

### Native actor and tenant matrix

Use real disposable Auth/PostgREST/Storage roles for the following cases. For each denied operation, compare pre/post durable row counts, identity, object bytes where applicable, outbox/intents and provider fake receipts. Legitimate global data and Agency Group peers need explicit positive cases.

| Principal or transition | Allowed proof | Denial or race proof |
|---|---|---|
| Signed out, expired, revoked, inactive | Public and explicitly allowed lookup paths | Protected user, agency, storage and admin operations yield zero side effects |
| Agent A, Agent B in a second agency | Own permitted rows and actions with canonical actor/org | Cross-agency IDs, paths, stale cached identity and forged ownership fail |
| Team Leader A | Current authorized downline and cohort metrics | Outside downline, downgraded database profile, peer agency detail |
| Admin A and Admin B | Agency-owned provisioning/materials according to signed-off semantics | Other agency objects, overwrite and unauthorized platform privileges |
| Super Admin, platform admin, View As | Independently verify documented platform-global, home-org and read-only views | Viewed identity cannot acquire acting authority. Stale callbacks cannot write under a new actor. |
| Scheduled and provider principals | Verified signatures/secrets, exact configured tenant and idempotent acceptance | Invalid/replayed request, lease expiry, duplicate callback and ambiguous provider receipt |

## Evidence comparison

The complete base and candidate TypeScript output matches the CI diagnostic log byte for byte, including message text, positions, continuation lines and multiplicity.

All 58 production build output paths and file bytes matched across baseline and candidate. The SHA-256 of the path-sorted UTF-8 manifest (SHA-256, two spaces, relative path, LF) is `2656ee7f95362a439bfedcef05b8e559a4be053ba8db269b6815f7b7079c05ac`.

Whole-repository ESLint comparison grouped by relative file, row, column, severity, rule and message. Parsed 157 baseline and 157 candidate entries. Candidate-only 0, baseline-only 0.

| Candidate lint severity and rule | Count |
|---|---:|
| warning · `Unused eslint-disable directive` | 82 |
| warning · `react-hooks/exhaustive-deps` | 34 |
| warning · `react-refresh/only-export-components` | 31 |
| error · `no-useless-escape` | 7 |
| error · `react-hooks/rules-of-hooks` | 1 |
| error · `prefer-const` | 1 |
| error · `no-control-regex` | 1 |

| Inherited lint error location | Rule | Message |
|---|---|---|
| `src/components/dialer/LockTimerArc.tsx:29:3` | `react-hooks/rules-of-hooks` | React Hook "useEffect" is called conditionally. React Hooks must be called in the exact same order in every component render |
| `src/components/settings/useTemplateFileAttachments.ts:50:48` | `no-useless-escape` | Unnecessary escape character: \- |
| `src/hooks/useBrandingUpload.ts:38:50` | `no-useless-escape` | Unnecessary escape character: \- |
| `src/lib/control-center/runtimeEventLogger.ts:63:48` | `no-useless-escape` | Unnecessary escape character: \- |
| `src/lib/control-center/runtimeEventLogger.ts:63:65` | `no-useless-escape` | Unnecessary escape character: \- |
| `src/lib/control-center/runtimeEventLogger.ts:63:82` | `no-useless-escape` | Unnecessary escape character: \- |
| `src/lib/control-center/runtimeEventLogger.ts:89:38` | `no-useless-escape` | Unnecessary escape character: \? |
| `src/lib/control-center/runtimeEventLogger.ts:94:56` | `no-useless-escape` | Unnecessary escape character: \. |
| `src/utils/dobUtils.ts:66:7` | `prefer-const` | 'c' is never reassigned. Use 'const' instead |
| `supabase/functions/_shared/systemEmail.ts:43:14` | `no-control-regex` | Unexpected control character(s) in regular expression: \x00, \x1f |

The pending identity multiset consists of relative file path, full test name and multiplicity. Its comparison covers skipped, pending and todo statuses.

| Run | Pending case count | SHA-256 of sorted compact JSON identity triples |
|---|---:|---|
| CI artifact | 38 | `313892fb368ebe0ecf56f04b525170b50d300576d8b59c5cd9adb2576a3b6549` |
| base | 60 | `53735cdf4b76b1c990cb8901e68b60d43f99396598628cdce733badaa66dfcb5` |
| candidate | 60 | `53735cdf4b76b1c990cb8901e68b60d43f99396598628cdce733badaa66dfcb5` |

The local base and candidate had 22 new pending identities and executed or omitted 0 formerly pending cases.

- New pending `src/lib/__tests__/recordingRetentionBaseline.test.ts` · baseline fixture fidelity is byte-identical to 411faf4 after the credential prologue (×1)
- New pending `src/lib/__tests__/recordingRetentionHandler.test.ts` · the real handler, executed BASELINE 0707038: the same 120 s first read still issued a provider DELETE (×1)
- New pending `src/lib/__tests__/recordingRetentionHandler.test.ts` · the real handler, executed CONTROL: with a fast first read the cleanup phase runs and issues a provider DELETE (×1)
- New pending `src/lib/__tests__/recordingRetentionHandler.test.ts` · the real handler, executed REPRODUCTION: a 120 s first read exhausts the admission limit, so NO new voicemail work starts (×1)
- New pending `src/lib/__tests__/recordingRetentionHandler.test.ts` · the real handler, executed registers a handler and answers an authenticated cron request (×1)
- New pending `src/lib/__tests__/recordingRetentionHandler.test.ts` · the real handler, executed rejects an unauthenticated request without touching anything (×1)
- New pending `src/lib/__tests__/recordingRetentionHandler.test.ts` · the real handler, executed the invocation clock is captured before the first await, not after it (×1)
- New pending `src/lib/__tests__/voicemailOwnership.test.ts` · the deployed v35 substitution, pinned is present in the source this pass corrects (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · callback-to-worker ownership recovery (purged row) BASELINE 42b48df: the same sequence never persists B, and the worker is stuck (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · callback-to-worker ownership recovery (purged row) persists and verifies B before deleting, leaves cleanup owed, and the worker then completes (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · callback-to-worker ownership recovery (stored row) BASELINE 42b48df: the same sequence never persists B, and the worker is stuck (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · callback-to-worker ownership recovery (stored row) persists and verifies B before deleting, leaves cleanup owed, and the worker then completes (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · ownership write outcomes CONTROL: an already-known matching owner needs no write and deletes straight away (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · ownership write outcomes CONTROL: an unresolved owner issues no DELETE and persists nothing (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · ownership write outcomes a THROWN write failure issues NO DELETE and stays recoverable (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · ownership write outcomes a concurrent writer that stored a DIFFERENT owner is a conflict: no DELETE, stored owner kept (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · ownership write outcomes a concurrent writer that stored the SAME owner is acceptable and the DELETE proceeds (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · ownership write outcomes a returned write error issues NO DELETE and stays recoverable (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · ownership write outcomes a stored owner that disagrees with the callback is rejected before any write (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · signature validation is genuinely exercised an unsigned callback is rejected and writes nothing (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · the initial upsert's authoritative owner decides CONTROL: when our owner does win, the DELETE proceeds against it (×1)
- New pending `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · the initial upsert's authoritative owner decides when a concurrent insert's owner wins the coalesce, no DELETE is attempted against ours (×1)

The December 6 local run encountered subprocess capture errors in the verification tooling. Both source trees reported them. A standalone Node 22.16.0 process also returned EPERM from captured child-process execution in this local command sandbox. History-based tests additionally require the commit objects below. Failure of a before-all hook can mark individual cases skipped. A missing or blocked prerequisite leaves the affected behavior unverified.

| Required historical revision | Dependent suite |
|---|---|
| `0707038262c8e6480647cd8f9c7c0a58c0d79afb` | Recording retention handler, voicemail ownership |
| `411faf46854cb0900bfc7e4d5a0ac926eebd1ce4` | Recording retention baseline |
| `42b48df103b6cc8f3526c98d1459b9ef5151377f` | Voicemail ownership recovery |

Base failed file identities

- `src/components/contacts/__tests__/addLeadAssignmentGate.test.ts` · 0 cases collected, file failed outside its assertions
- `src/components/contacts/__tests__/fullScreenContactViewSaveFailure.test.tsx` · FullScreenContactView.handleSave — a refused save is reported, not swallowed falls back to a safe message when the rejection carries no usable one / FullScreenContactView.handleSave — a refused save is reported, not swallowed stays recoverable — a retry that succeeds completes normally
- `src/components/settings/google-sheets/__tests__/googleSheetsV2Ui.test.tsx` · mapping v2 editor a created personal field retries a failed catalog read without creating twice or using cached data
- `src/hooks/__tests__/dialerCampaignPresenceHook.test.ts` · 0 cases collected, file failed outside its assertions
- `src/lib/__tests__/contactName.test.ts` · 0 cases collected, file failed outside its assertions
- `src/lib/__tests__/contactScope.test.ts` · 0 cases collected, file failed outside its assertions
- `src/lib/__tests__/edgePayloadVerification.test.ts` · edge payload: offline serialization survives every shape that has broken a deployment (leading/trailing newlines, blank lines, quotes, repeated Unicode rules) / edge payload: supabase/functions/recording-retention-purge builds a payload that verifies byte-for-byte against the repository source / edge payload: supabase/functions/recording-retention-purge REGRESSION (the v30 defect): one dropped U+2500 is REFUSED, with the differing line named / edge payload: supabase/functions/recording-retention-purge refuses a payload that is missing a file, has an extra file, or is not valid JSON / edge payload: supabase/functions/twilio-recording-status builds a payload that verifies byte-for-byte against the repository source / edge payload: supabase/functions/twilio-recording-status REGRESSION (the v30 defect): one dropped U+2500 is REFUSED, with the differing line named / edge payload: supabase/functions/twilio-recording-status refuses a payload that is missing a file, has an extra file, or is not valid JSON
- `src/lib/__tests__/leadDisposition.test.ts` · 0 cases collected, file failed outside its assertions
- `src/lib/__tests__/recordingRetentionHandler.test.ts` · 6 cases collected, file failed outside its assertions
- `src/lib/__tests__/recordingRetentionVoicemail.test.ts` · handler wiring the authentication and conversation-recording purge are byte-identical to deployed v29
- `src/lib/__tests__/userLocalDayBounds.test.ts` · 0 cases collected, file failed outside its assertions
- `src/lib/__tests__/voicemailOwnership.test.ts` · the deployed v35 substitution, pinned the working tree no longer substitutes the platform account / what the callback persists the SQL coalesces an existing owner over an incoming null, so a null can never erase one
- `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · 14 cases collected, file failed outside its assertions
- `src/lib/control-center/runtimeEventLogger.test.ts` · 0 cases collected, file failed outside its assertions
- `src/lib/custom-fields-settings.test.ts` · 0 cases collected, file failed outside its assertions

Candidate failed file identities

- `src/lib/__tests__/edgePayloadVerification.test.ts` · edge payload: offline serialization survives every shape that has broken a deployment (leading/trailing newlines, blank lines, quotes, repeated Unicode rules) / edge payload: supabase/functions/recording-retention-purge builds a payload that verifies byte-for-byte against the repository source / edge payload: supabase/functions/recording-retention-purge REGRESSION (the v30 defect): one dropped U+2500 is REFUSED, with the differing line named / edge payload: supabase/functions/recording-retention-purge refuses a payload that is missing a file, has an extra file, or is not valid JSON / edge payload: supabase/functions/twilio-recording-status builds a payload that verifies byte-for-byte against the repository source / edge payload: supabase/functions/twilio-recording-status REGRESSION (the v30 defect): one dropped U+2500 is REFUSED, with the differing line named / edge payload: supabase/functions/twilio-recording-status refuses a payload that is missing a file, has an extra file, or is not valid JSON
- `src/lib/__tests__/recordingRetentionHandler.test.ts` · 6 cases collected, file failed outside its assertions
- `src/lib/__tests__/voicemailOwnership.test.ts` · the deployed v35 substitution, pinned the working tree no longer substitutes the platform account / what the callback persists the SQL coalesces an existing owner over an incoming null, so a null can never erase one
- `src/lib/__tests__/voicemailOwnershipRecovery.test.ts` · 14 cases collected, file failed outside its assertions

- `base/full-runtime.json` · 0 unhandled · SHA-256 `ffa8887959d80b18987a524a9d5f3f5ba02d74ece8c45e52156a5cd32cab1abd`
- `candidate/focused-runtime.json` · 0 unhandled · SHA-256 `1872c241ea57e9ff9afc130664881064d3d5d6cc16d18511a3f694ef3de797e3`
- `candidate/full-runtime.json` · 0 unhandled · SHA-256 `ffa8887959d80b18987a524a9d5f3f5ba02d74ece8c45e52156a5cd32cab1abd`

base-ipc/recovery targeted 8 previously limited suites. It measured 172 passed, 1 failed, 0 pending cases and 0 unhandled.

- Retained failure `src/lib/__tests__/recordingRetentionVoicemail.test.ts` · handler wiring the authentication and conversation-recording purge are byte-identical to deployed v29
- `base-ipc/recovery-runtime.json` · SHA-256 `ffa8887959d80b18987a524a9d5f3f5ba02d74ece8c45e52156a5cd32cab1abd`

candidate-ipc/recovery targeted 5 previously limited suites. It measured 49 passed, 0 failed, 0 pending cases and 0 unhandled.

- `candidate-ipc/recovery-runtime.json` · SHA-256 `1872c241ea57e9ff9afc130664881064d3d5d6cc16d18511a3f694ef3de797e3`

Final candidate full run pending identities: `313892fb368ebe0ecf56f04b525170b50d300576d8b59c5cd9adb2576a3b6549`.
All pending paths, full test names and multiplicities match the 38 original CI cases listed above.

- `candidate-ipc/full-runtime.json` · SHA-256 `1872c241ea57e9ff9afc130664881064d3d5d6cc16d18511a3f694ef3de797e3`

## Clean reproduction of FND-01

The SEC-01 handoff includes a portable `fnd-repro/` kit. It carries the exact original `runner.py`, `no-network.py`, `offline-runner-probe.py`, exact receipts and named pending cases. The kit checks the runner, socket fence and probe against their respective SHA-256 digests `865b333575ce55b9f4a50b5cdcb19686cfa1a88073b476e24f4250dbc4887b8e`, `ab2496b3d2d772609be74f5e2cf903a726d90834de7cb513f0fc94f666fb0fd8` and `f10ccb121653e8ce438a00ecf4e003ab896bc69576222fdaaf7b5f790ace2d1b`. The original December 6 invocation was `python3 /tmp/agentflow-tools/no-network.py python3 /tmp/agentflow-tools/check.py candidate-ipc full`. Its exact child command and receipt are in the table above.

From the extracted kit, on disposable Linux x86-64 with Bash, Python 3.9+, Git, curl, tar/xz, sha256sum and `libseccomp.so.2`:

~~~bash
sha256sum -c SHA256SUMS
bash bootstrap.sh /tmp/agentflow-fnd-replay /path/to/fnd-00-01.patch
python3 -I replay.py /tmp/agentflow-fnd-replay focused
python3 -I replay.py /tmp/agentflow-fnd-replay full
~~~

Bootstrap uses a new directory. It pins local origin/main at `3a53e40bcee557063c2b822e61cd986404921855`, explicitly fetches `0707038262c8e6480647cd8f9c7c0a58c0d79afb`, `411faf46854cb0900bfc7e4d5a0ac926eebd1ce4` and `42b48df103b6cc8f3526c98d1459b9ef5151377f`, verifies the FND patch and the resulting Git tree `64eb1990f661ce50f6cf261116ddc5e371759f36`. Node 22.16.0 Linux x64 archive SHA-256 is `f4cb75bb036f0d0eddf6b79d9596df1aaab9ddccd6a20bf489be5abe9467e84e`. Its bundled npm 10.9.2 runs `npm ci` against lockfile SHA-256 `0679bb6486217825466ed9bd9061382e6fdd30dc5748ed0ca47c578eef250df2`. The locked CLI postinstall downloads its release and checksum; it reads `npm_config_https_proxy` for a configured proxy. Bootstrap requires repository/package access or a provisioned mirror.

During test execution, the archived runner clears unrelated environment variables, selects the pinned Node binary, sets UTC, CI and offline npm resolution, and writes separate JSON file results and runtime-error receipts. The OS fence denies `socket`, `connect`, `bind`, `listen` and `io_uring_setup` in the runner and children. Unix socket pairs, pipes and captured subprocess stdout remain available. The recorded probe verifies denied IPv4/IPv6/Unix socket creation and working local IPC before replay. Portability changes only four machine-specific path prefixes in runner/probe copies. The replay compares file counts, all pending identities, the child exit stored by the archived runner, and runtime-error evidence. FND-01c stays open for the two intermittent unchanged-baseline UI files.

SEC-01's new native evidence and its separate release conditions are maintained in the [SEC-01 release packet](release-plan.md). Its verification scope is independent of FND-01's archived full frontend results.

The portability check reconstructed the FND tree from the patch in a new checkout, reused the original locked dependencies and verified Node binary, and ran the kit's focused command with its OS fence. It passed 153 cases in nine files, with zero pending, failed or unhandled. The new receipt is `fnd-repro/receipts/portable-focused-validation.json`. The full-run result remains the original final FND receipt.
