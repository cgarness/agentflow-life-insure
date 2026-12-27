# Communications integration checks

Run from the repository root with Node 22+, Deno 2.5.6, PostgreSQL 17 and PostgREST 13. Install the repository dependencies with `npm ci`. The HTTP suite creates synthetic organizations, users, leads and workflows and updates the test database’s automation session cutover. Use a fresh disposable database for each run.

1. Prepare the synthetic PostgreSQL fixture from `e2e/automations-local/upgrade.sh` through its `prerequisites`, `pilot` and `v2` stages. Create a disposable copy named `agentflow_communications_test`. Its Supabase roles, auth tables and schema migrations through `20261128222736` must be present. Use local authentication, disable scheduled jobs, and leave Twilio provisioning unconfigured. The test uses no real provider credentials.
2. If the fixture does not already include it, apply the scoped scheduler migration `20261129052751_automation_organization_sweep.sql` to the copy. Apply the communications migrations, inbound receipt migration and agreement subject check below in order. The signed STOP check needs both the number observer and the service-only receipt writer available to local PostgREST.
3. Start PostgREST against that same database as the local `authenticator` role. It must have membership in `anon`, `authenticated` and `service_role`. Leave its database configuration enabled so the agreement pre-request hook loads.
4. Run the SQL and HTTP checks. The HTTP suite uses a synthetic JWT, sends a signed STOP to the real inbound handler on loopback, and runs the real organization worker. Provider handoffs are isolated.

```bash
export PGHOST=127.0.0.1 PGUSER=postgres PGPORT=54322 PGDATABASE=agentflow_communications_test
export PGRST_DB_URI="postgres://authenticator@127.0.0.1:${PGPORT}/${PGDATABASE}"
export PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon
export PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT=54080
export PGRST_JWT_SECRET="$(openssl rand -hex 32)"
export COMMUNICATIONS_TEST_REST_URL="http://127.0.0.1:${PGRST_SERVER_PORT}/"
# Supply your disposable fixture's local password or PGPASSFILE if it uses password authentication.

for version in 20261129052901 20261129052927 20261129052929 20261129052931 20261129052933; do
  psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/"${version}"_*.sql || exit 1
done
psql -X -1 -v ON_ERROR_STOP=1 -f supabase/migrations/20261224203000_inbound_sms_receipt.sql || exit 1
psql -X -1 -v ON_ERROR_STOP=1 -f supabase/migrations/20261224205000_communications_agreement_subject.sql || exit 1
for suite in communications_agreement manual_contact_channels communications_automation_channels; do
  psql -X -v ON_ERROR_STOP=1 -f "supabase/tests/${suite}.sql" || exit 1
done

postgrest >"${TMPDIR:-/tmp}/agentflow-communications-postgrest.log" 2>&1 &
postgrest_pid=$!
trap 'kill "$postgrest_pid" 2>/dev/null || true' EXIT
curl --fail --silent --output /dev/null --retry 15 --retry-delay 1 --retry-all-errors "$COMMUNICATIONS_TEST_REST_URL" || exit 1
node scripts/tests/communications-agreement/postgrest.mjs
```

The HTTP suite checks the persisted agreement and access gate, manual and bulk lead inserts, a Google Sheets import through its claim and ingest RPCs, independent organizations, and shared address/number opt-outs. It verifies the send service’s unsubscribe token and the subsequent suppression, a signed Twilio STOP with nobody signed in, and a queued email skipped before its provider handoff while the next internal task completes. The agreement suite checks missing and conflicting identities, normal acceptance and refresh, Storage object visibility and access to campaign rows in the Realtime publication. These are database policy tests. They do not open a Realtime subscription. The SQL suites cover the ordinary Gmail, provider-specific consent and final outbound call admission paths.

## Chromium deep-link check

Keep the local PostgREST process running with the variables above. With Python Playwright and Chromium installed, build the real Vite client for the fixture origin and run the browser check. A synthetic signed-in agent opens Contacts and Automations before accepting the agreement. After accepting, the agent creates a draft, adds a new-lead trigger, saves it and reopens it from the Automations list. PostgreSQL verifies the draft and confirms the agency has zero published versions, runs, task receipts or messages. The agent can also return to Contacts and reload it with the same agreement receipt. Google sign-in, carrier deliveries and hosted Edge deployments are outside this check.

```bash
export COMMUNICATIONS_TEST_BUILD_DIR="$(mktemp -d)"
VITE_SUPABASE_URL=http://127.0.0.1:8888 VITE_SUPABASE_ANON_KEY=fixture-local-anonymous-key \
  npx vite build --outDir "$COMMUNICATIONS_TEST_BUILD_DIR"
# Set CHROMIUM to a local browser executable if using a system Chromium.
python3 scripts/tests/communications-agreement/browser.py
```
