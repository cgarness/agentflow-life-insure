#!/usr/bin/env bash
# Bash 4.4 or newer (macOS ships 3.2: brew install bash, then open a new terminal so bash resolves to it).
if [ -z "${BASH_VERSINFO:-}" ] || [ "${BASH_VERSINFO[0]}" -lt 4 ] || { [ "${BASH_VERSINFO[0]}" -eq 4 ] && [ "${BASH_VERSINFO[1]}" -lt 4 ]; }; then
  echo 'Run this with bash 4.4 or newer. On macOS: brew install bash, then open a new terminal.' >&2; exit 2
fi
# Run from a checkout with npm ci, docker, node, Playwright, Chromium and Deno installed.
set -euo pipefail
cd "$(dirname "$0")/../.."
abspath() { python3 -c 'import os, sys; print(os.path.realpath(sys.argv[1]))' "$1"; }  # realpath, without coreutils
umask 077
mode=${1:-builder}
case "$mode" in
  builder|release|backend-first|install-stops|sms-eligibility) [[ $# -le 1 ]] ;;
  release-full) [[ $# -eq 3 && -d "$2" && -d "$3" ]] || {
    echo 'release-full needs the schema-only archive directory and, separately, the receipts read from the source in the same window.' >&2; exit 2; } ;;
  synthetic-source) [[ $# -eq 2 && ! -e "$2" ]] || { echo 'synthetic-source needs a new output directory.' >&2; exit 2; } ;;
  *) echo 'Choose builder, sms-eligibility, release, backend-first, install-stops, release-full ARCHIVE RECEIPTS, or synthetic-source NEW_DIRECTORY.' >&2; exit 2 ;;
esac
# Recreate each SMS history in a separate disposable network, never in a shared schema.
if [[ $mode == sms-eligibility && -z ${SMS_TEST_HISTORY:-} ]]; then
  SMS_TEST_HISTORY=128 bash e2e/automations-local/run.sh sms-eligibility
  SMS_TEST_HISTORY=136 bash e2e/automations-local/run.sh sms-eligibility
  # Item 09 is pinned to this draft's reviewed application, not to unrelated
  # future feature branches. A manual run still needs both full SMS histories.
  if [[ ${GITHUB_REF:-} == refs/pull/566/merge || ${AF09_RUN_ISOLATED:-} == 1 ]]; then
    SMS_TEST_HISTORY=136 AF09_STAGE=browser bash e2e/automations-local/run.sh sms-eligibility
  fi
  exit
fi
# Verify the inputs in a shallow Actions checkout without fetching another
# revision. A directory object covers every file name, mode and blob below it.
if [[ $mode == sms-eligibility && -n ${AF09_STAGE:-} ]]; then
  [[ $SMS_TEST_HISTORY == 136 && ( $AF09_STAGE == browser || $AF09_STAGE == services || $AF09_STAGE == extended ) ]]
  [[ -z ${LOCAL_POSTGRES_IMAGE:-} && -z ${DOCKER_HOST:-} && -z ${DOCKER_CONTEXT:-} ]]
  [[ $(docker context inspect --format '{{.Endpoints.docker.Host}}') == unix:///var/run/docker.sock ]]
  export AF09_DISPOSABLE_STACK=e9fc3d9a730e336b967ad70334e2de52eb412927
  paths=()
  while read -r expected path; do
    [[ $(git rev-parse "HEAD:$path") == "$expected" ]] || {
      echo "Unreviewed item 09 input: $path" >&2; exit 1;
    }
    paths+=("$path")
  done <<'PINNED09'
b67f659040cd5ab7a1da6dab5dea3c29aa907527 src
7be3de836d3c3ae91b27ad76621113b5b7aa1bff public
cef94e023a1762983c4aeef26e071f34572fa3fd index.html
cccba36e59908cb742b40a06156a58cb80d8e419 package.json
6ca66765b58c0c4ed6eb1698f8fff15a00d3bd54 package-lock.json
6b68d80b7d92d0c4a5d774897f2bedfa95b42669 tsconfig.json
932622ebd16c6e969172bfe52eb033c91b2db213 tsconfig.node.json
51f581dd91641b4c1f1219f646788e73cf6bf00c tsconfig.app.json
bd632c03c650e22960111b6e18e896d4b8b6db2e vite.config.ts
2aa7205d4b402a1bdfbe07110c61df920b370066 postcss.config.js
0c1e9907a59e7c7b032fecfd0b7ff91bf0b765cc tailwind.config.ts
98e689fb6cb8635b8e444fc2c6c27080bc8c1c56 e2e/team-open-local/fakeTwilioVoice.ts
f4a12d69d29f94182e06bb44674bcda20f551b76 e2e/team-open-local/vite.local.config.ts
987ae572059472b85d2016bb81b403f360bd7781 supabase/migrations
226273e1e0f4a456f8f9532ea8803eae48f8b8b1 supabase/functions
205def543b816b0750dbf25dea362a58c98cc6dc e2e/automations-local/import-map.json
40fb18fcb5586fa53881cf8dd4c482bf4ec5f6fc e2e/automations-local/fixture.mjs
b1ef5df3ad81c1740e847fd225d8f1ed66e68b4c e2e/automations-local/gateway.mjs
50081ccf35dfb37c2f4f84d57705ace8a0ebb0be e2e/automations-local/upgrade.sh
294906916351cb1c9416cd44db15115dcf4e14c0 e2e/automations-local/agentflow-09-fixture.mjs
04857fd617edbf241caabc69c0ece49b65d1deea e2e/automations-local/agentflow-09-acceptance.spec.ts
141bc7f2d4419495361ff9f601e52ef92bba69a7 e2e/automations-local/agentflow-09-services.sh
1ecf27b42139c5fcdb36cca4f864995412eaf2d3 e2e/automations-local/agentflow-09-services.mjs
ac8530f8ab11f180b12bf94c62e4b32244294f7e supabase/tests/recording_read_scope.sql
6312aadf360f70fb2e2e93c7ce7b3c05ba52071c supabase/tests/manual_sms_sender_preview.sql
9dcba19b9dd708c70b7435b0df713be1c91e1c06 supabase/tests/ordinary_sms_contact_scope.sql
d5e90c8a31d9c0c861217718c5260b86aa115570 supabase/tests/agency_group_privacy.sql
3fa56387297ef2c64c210538663fc4b2aa170fef supabase/tests/communications_agreement.sql
861b4e0b49cf437cbf5ad952d96cca5695ebfe5a supabase/tests/conversation_access_revision.sql
7e1a84c80d1019d9ccbda397c4f15176afcd25c2 supabase/tests/scoped_global_search.sql
04a71d7fb1283f477392f958628b9d3d3d2e721f supabase/tests/conversation_inbox_revision.sql
PINNED09
  paths+=(e2e/automations-local/run.sh)
  git diff --quiet HEAD -- "${paths[@]}"
  [[ -z $(git ls-files --others -- "${paths[@]}") ]]
  echo "AgentFlow 09 • $AF09_STAGE • reviewed client and migration objects confirmed"
fi
dir=$(mktemp -d)
prefix="af-auto-test-$$"
network="$prefix-net"
db="$prefix-db"
auth="$prefix-auth"
rest="$prefix-rest"
processes=()
created=()
cleanup() {
  for p in ${processes[@]+"${processes[@]}"}; do kill "$p" 2>/dev/null || true; done
  for c in ${created[@]+"${created[@]}"}; do docker rm -fv "$c" >/dev/null || true; done
  docker network rm "$network" >/dev/null || true
  rm -rf -- "$dir"
}
docker network create --internal --label agentflow-test=automations "$network" >/dev/null
trap cleanup EXIT
export PGPASSWORD=$(openssl rand -hex 32)
export POSTGRES_PASSWORD="$PGPASSWORD"
export GOTRUE_JWT_SECRET=$(openssl rand -hex 32)
export AUTOMATIONS_DB_CONTAINER="$db"
export AUTOMATIONS_LOCAL_SETTINGS="$dir/settings.json"
start() {
  local name="$1"
  shift
  docker run --detach --name "$name" --network "$network" --label agentflow-test=automations "$@" >/dev/null
  created+=("$name")
}
postgres_image=supabase/postgres:17.6.1.085
auth_image=supabase/gotrue:v2.177.0
if [[ $mode == release-full ]]; then postgres_image=supabase/postgres:17.6.1.063; fi
start "$db" -e POSTGRES_PASSWORD "${LOCAL_POSTGRES_IMAGE:-$postgres_image}" postgres -D /etc/postgresql -c cron.launch_active_jobs=off
ready() {
  for _ in {1..90}; do
    if docker exec -e PGPASSWORD "$db" psql -h 127.0.0.1 -U supabase_admin -d postgres -Atqc 'select 1' >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  echo 'The disposable database did not start.' >&2; exit 1
}
ready
if [[ $mode == release-full ]]; then
  bash e2e/automations-local/restore-full.sh "$2" "$3"
  bash e2e/automations-local/verify-canonical.sh "$2" "$3"
  auth_image=$(bash e2e/automations-local/restore-auth-state.sh prepare "$2" "$3")
  docker exec -i -e PGPASSWORD "$db" psql -XqAt -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -f - \
    <e2e/automations-local/schema-fingerprint.sql >"$dir/restored.json"
fi
docker exec -i -e PGPASSWORD "$db" psql -Xq -U supabase_admin -d postgres -v ON_ERROR_STOP=1 <<'SQL'
\getenv pw PGPASSWORD
ALTER ROLE postgres PASSWORD :'pw';
ALTER ROLE supabase_auth_admin PASSWORD :'pw';
ALTER ROLE authenticator PASSWORD :'pw';
SQL
if [[ $mode == synthetic-source ]]; then
  # Production's own extension history, which no migration holds (read on November 26), before Auth or any migration
  # uses the extensions. Production has no pg_graphql: dropping it lets the image's sql_drop event trigger leave the
  # placeholder graphql_public.graphql() and the initial privileges of the schemas graphql and graphql_public, which
  # belong to no extension. AUTOMATIONS_SYNTHETIC_PG_GRAPHQL=keep rehearses an archive that still holds pg_graphql.
  # pgcrypto, uuid-ossp and pg_stat_statements, and every member, belong to postgres, which created them while it was a
  # superuser (connected without supautils), so PostgreSQL itself keeps their owners, initial privileges and shared
  # dependencies. A restore cannot carry this; restore-full.sh reproduces it from the bundle's ownership reading.
  graphql_drop='DROP EXTENSION pg_graphql;'
  case ${AUTOMATIONS_SYNTHETIC_PG_GRAPHQL:-drop} in
    drop) ;; keep) graphql_drop= ;;
    *) echo 'AUTOMATIONS_SYNTHETIC_PG_GRAPHQL is drop (production) or keep.' >&2; exit 2 ;;
  esac
  docker exec -i -e PGPASSWORD "$db" psql -Xq -U supabase_admin -d postgres -v ON_ERROR_STOP=1 <<SQL
$graphql_drop
DROP EXTENSION pgcrypto; DROP EXTENSION "uuid-ossp"; DROP EXTENSION pg_stat_statements;
ALTER ROLE postgres SUPERUSER;
SQL
  docker exec -i -e PGPASSWORD -e PGOPTIONS='-c session_preload_libraries=' "$db" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
CREATE EXTENSION pgcrypto SCHEMA extensions;
CREATE EXTENSION "uuid-ossp" SCHEMA extensions;
CREATE EXTENSION pg_stat_statements SCHEMA extensions;
SQL
  docker exec -e PGPASSWORD "$db" psql -Xq -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -c 'ALTER ROLE postgres NOSUPERUSER'
fi
export GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:$PGPASSWORD@$db/postgres"
export PGRST_DB_URI="postgres://authenticator:$PGPASSWORD@$db/postgres"
export PGRST_JWT_SECRET="$GOTRUE_JWT_SECRET"
owner06=
mfa_auth=()
if [[ $mode == sms-eligibility && ( ${AF09_STAGE:-} == browser || ${AF09_STAGE:-} == extended || ${AF09_STAGE:-} == services ) ]]; then
  owner06=$(node -p "require('node:crypto').randomUUID()")
  mfa_auth=(-e GOTRUE_MFA_TOTP_ENROLL_ENABLED=true -e GOTRUE_MFA_TOTP_VERIFY_ENABLED=true
    -e GOTRUE_MFA_MAX_ENROLLED_FACTORS=10 -e GOTRUE_SESSIONS_ALLOW_LOW_AAL=15m)
fi
start "$auth" "${mfa_auth[@]}" -e GOTRUE_DB_DATABASE_URL -e GOTRUE_JWT_SECRET -e GOTRUE_DB_DRIVER=postgres \
  -e GOTRUE_SITE_URL=http://127.0.0.1:8089 -e API_EXTERNAL_URL=http://127.0.0.1:54340/auth/v1 \
  -e GOTRUE_API_HOST=0.0.0.0 -e PORT=9999 -e GOTRUE_JWT_ADMIN_ROLES=service_role \
  -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_ENABLED=true \
  -e GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_URI=pg-functions://postgres/public/custom_access_token_hook "$auth_image"
start "$rest" -e PGRST_DB_URI -e PGRST_JWT_SECRET -e PGRST_DB_ANON_ROLE=anon -e PGRST_DB_SCHEMAS=public postgrest/postgrest:v13.0.4
LOCAL_AUTH_CONTAINER="$auth" LOCAL_REST_CONTAINER="$rest" node e2e/automations-local/gateway.mjs &
processes+=("$!")
curl --retry 30 --retry-all-errors --retry-delay 1 --fail --silent http://127.0.0.1:54340/auth/v1/health >/dev/null
node --input-type=module <<'JS'
import {writeFileSync} from 'node:fs';
import {randomBytes,createHmac} from 'node:crypto';
function token(role) {
  const encode = x => Buffer.from(JSON.stringify(x)).toString('base64url');
  const body = encode({alg:'HS256',typ:'JWT'})+'.'+encode({iss:'supabase-demo',role,exp:Math.floor(Date.now()/1000)+7200});
  return body+'.'+createHmac('sha256',process.env.GOTRUE_JWT_SECRET).update(body).digest('base64url');
}
writeFileSync(process.env.AUTOMATIONS_LOCAL_SETTINGS, JSON.stringify({
  API_URL:'http://127.0.0.1:54340', ANON_KEY:token('anon'), SERVICE_ROLE_KEY:token('service_role'),
  PASSWORD:randomBytes(24).toString('base64url'),DB_CONTAINER:process.env.AUTOMATIONS_DB_CONTAINER,
}),{mode:0o600});
JS
fingerprint() {
  docker exec -i -e PGPASSWORD "$db" psql -XqAt -U supabase_admin -d "$1" -v ON_ERROR_STOP=1 -f - \
    <e2e/automations-local/schema-fingerprint.sql >"$2"
}
# Verify the complete ordered file list before applying the drafts. The 136-file
# variant also exercises hierarchy maintenance, quick calls and provisioning.
if [[ $mode == sms-eligibility ]]; then
  export PGOPTIONS="-c agentflow.synthetic_channels=on"
  sql=(docker exec -i -e PGPASSWORD -e PGOPTIONS "$db" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1)
  python3 - "$SMS_TEST_HISTORY" >"$dir/history" <<'PYHISTORY'
import hashlib,pathlib,re,sys
size=int(sys.argv[1])
pinned={128: '10ad2a904ea50fe3ce3ae0dc7bcf8035e2cef5029ccd86e0518d47616d72346f', 136: '299717d27a9486aba3cfcfbccc4762a7efc07432b4a5e7cd3700c2fec2a550eb'}
script=pathlib.Path('e2e/automations-local/upgrade.sh').read_text()
groups=re.findall(r'ids=\(([0-9\s]+)\)',script)
ids=groups[0].split()+groups[-1].split()
ids += """20261129052751 20261129052901 20261129052927 20261129052929 20261129052931 20261129052933
20261205120000 20261205230541 20261206004950 20261206033243 20261206033345""".split()
if size==136:
    ids += """20261019015242 20261019032157 20261020171244 20261023232435
    20261024045812 20261202044344 20261213174637 20261215234500""".split()
if len(set(ids))!=size or len(ids)!=size: sys.exit('Unexpected history')
manifest=hashlib.sha256()
for version in sorted(ids)+['20261224051000','20261224180000','20261224200000']:
    path,=pathlib.Path('supabase/migrations').glob(version+'_*.sql')
    manifest.update((str(path)+' '+hashlib.sha256(path.read_bytes()).hexdigest()+'\n').encode())
    print(path)
if manifest.hexdigest()!=pinned[size]: sys.exit('Changed migration inputs')
PYHISTORY
  sms_scope_test=supabase/tests/ordinary_sms_contact_scope.sql
  # Both histories first install the three access prerequisites from the
  # signed-off manifest. Never replace the live SMS writer in this suite.
  install_access() {
    local file
    for file in \
      20261224202000_manual_sms_number_preview \
      20261224204000_sms_session_read_guards \
      20261224205000_communications_agreement_subject \
      20261226204500_agency_group_privacy \
      20261228185000_conversation_access_revision \
      20261228190000_scoped_global_search \
      20261229031500_conversation_inbox_revision; do
      sha256sum "supabase/migrations/$file.sql"
      "${sql[@]}" -1 -f - < "supabase/migrations/$file.sql"
    done
    if [[ $SMS_TEST_HISTORY == 136 ]]; then
      "${sql[@]}" -1 -f - < supabase/migrations/20261230210000_recording_read_scope.sql
    fi
    "${sql[@]}" -1 -f - < supabase/migrations/20261230231500_guard_scoped_global_search.sql
    [[ $("${sql[@]}" -Atc "select to_regprocedure('public.observe_contact_inbound_sms(uuid,text,text,text,text,text)') is not null and to_regclass('private.inbound_sms_receipts') is null and to_regclass('private.inbound_sms_retention') is null") == t ]]
  }
  prepare_realtime_target() {
    # Schema-only browser fixture. The historical agreement attaches a policy
    # only if the relation already exists. The service test starts real Realtime.
    docker exec -i -e PGPASSWORD "$db" psql -Xq -U supabase_admin -d postgres -v ON_ERROR_STOP=1 <<'SQL'
CREATE SCHEMA IF NOT EXISTS realtime AUTHORIZATION postgres;
GRANT USAGE ON SCHEMA realtime TO postgres;
CREATE TABLE realtime.messages(id uuid PRIMARY KEY);
ALTER TABLE realtime.messages OWNER TO postgres;
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
SQL
  }
  run_access_checks() {
    local suite
    for suite in conversation_access_revision scoped_global_search conversation_inbox_revision \
      agency_group_privacy communications_agreement ordinary_sms_contact_scope manual_sms_sender_preview; do
      sha256sum "supabase/tests/$suite.sql"
      "${sql[@]}" -f - < "supabase/tests/$suite.sql"
    done
    # The recording fixture requires a clean history, before browser sign-in.
    if [[ $SMS_TEST_HISTORY == 136 ]]; then
      "${sql[@]}" -f - < supabase/tests/recording_read_scope.sql
    fi
    echo "PASS access on $SMS_TEST_HISTORY with the original SMS observer"
  }
  install_verification_status() {
    local owner06=$1
    # Historical SMS inputs omit the sole-owner constraint. Reuse the pinned
    # check verbatim except for the random identity in this disposable run.
    python3 - "$owner06" <<'OWNER06' | "${sql[@]}" -f -
import pathlib,re,sys,uuid
owner=uuid.UUID(sys.argv[1])
if owner.version!=4: raise SystemExit('Expected a disposable owner')
ddl=pathlib.Path('supabase/migrations/20261212031911_first_agency_admin.sql').read_text()
start='ALTER TABLE public.profiles ADD CONSTRAINT profiles_sole_super_admin CHECK ('
check=ddl.split(start,1)[1].split(';',1)[0]
check,n=re.subn(r'[0-9a-f-]{36}',str(owner),check)
if n!=1: raise SystemExit('Unexpected sole-owner constraint')
print(start+check+';')
OWNER06
    "${sql[@]}" -f - <supabase/migrations/20270101211033_item06_verification_status.sql
  }
  restart_access_api() {
    # Restart only this job's disposable API so it sees all grants, the
    # pre-request hook and the functions added above on its first request.
    docker restart "$rest" >/dev/null
    kill -0 "${processes[0]}"
    env -i PATH="$PATH" HOME="$dir" NO_PROXY='*' AUTOMATIONS_LOCAL_SETTINGS="$AUTOMATIONS_LOCAL_SETTINGS" \
      node --input-type=module <<'READY09'
import { settings } from './e2e/automations-local/fixture.mjs';
import { setTimeout as delay } from 'node:timers/promises';
if (settings.API_URL !== 'http://127.0.0.1:54340') throw Error('Loopback required');
for (let i = 0; i < 50; i++) {
  try {
    const result = await fetch(settings.API_URL + '/rest/v1/messages?select=id&limit=0', {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(2500),
      headers: { authorization: 'Bearer ' + settings.SERVICE_ROLE_KEY },
    });
    if (result.ok && JSON.stringify(await result.json()) === '[]') process.exit(0);
  } catch { /* Wait for the fresh schema cache without printing credentials. */ }
  await delay(300);
}
throw Error('Disposable API did not confirm access to the message schema');
READY09
  }
  # Serve a finished build before starting the editor's existing login deadline.
  # Only the network-isolated browser on history 136 needs the socket bridge.
  start_sms_preview() {
    local anon pid
    [[ $SMS_TEST_HISTORY == 128 || $SMS_TEST_HISTORY == 136 ]]
    anon=$(node -pe 'require(process.env.AUTOMATIONS_LOCAL_SETTINGS).ANON_KEY')
    env -i PATH="$PATH" HOME="$dir" NO_PROXY='*' VITE_SUPABASE_ANON_KEY="$anon" \
      VITE_SUPABASE_URL=http://127.0.0.1:54340 node --input-type=module - "$dir" "$SMS_TEST_HISTORY" <<'SITE09' &
import { build, preview } from 'vite';
import { createServer, createConnection } from 'node:net';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const dir = process.argv[2];
const bridge = process.argv[3] === '136';
// The local config substitutes the standard Voice wrapper. Also close the
// recorder's relative import and the direct SDK import in the inbounds room.
const fake = resolve('e2e/team-open-local/fakeTwilioVoice.ts');
const disabled = '\0agentflow-09-no-voice-sdk';
const noVoice = {
  name: 'af09-disable-voice', enforce: 'pre',
  resolveId(source, importer) {
    if (source === './twilio-voice' && importer?.endsWith('/src/lib/browser-recording.ts')) return fake;
    if (source === '@twilio/voice-sdk') return disabled;
  },
  load(id) {
    if (id === disabled) return 'export class Device { constructor() { throw Error("Voice disabled in test") } } export const Call = {};';
  },
  generateBundle(_, bundle) {
    const files = Object.values(bundle);
    const modules = new Set(files.flatMap(file => Object.keys(file.modules || {})));
    const js = files.map(file => file.code || '').join('\n');
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    if (!modules.has(fake) || [...modules].some(id => id.includes('@twilio/voice-sdk') || id.endsWith('/src/lib/twilio-voice.ts')) ||
        !js.includes(key) || !js.includes(process.env.VITE_SUPABASE_URL) ||
        /https?:\/\/[a-z0-9]{20}\.supabase\.co/.test(js) ||
        [...js.matchAll(/eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/g)].some(m => m[0] !== key)) {
      this.error('Unexpected provider, endpoint or client credentials in isolated build');
    }
  },
};
const config = {
  plugins: [noVoice],
  configFile: 'e2e/team-open-local/vite.local.config.ts',
  build: { outDir: dir + '/site', emptyOutDir: false, sourcemap: false },
  logLevel: 'error',
};
await build(config);
await preview({ ...config, preview: {
  host: '127.0.0.1', port: 8089, strictPort: true,
  headers: { 'Content-Security-Policy': "default-src 'self'; connect-src 'self' http://127.0.0.1:54340; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; frame-src 'none'; worker-src 'none'" },
} });
writeFileSync(dir + '/preview-' + process.pid + '.ready', '', { flag: 'wx' });
for (const port of bridge ? [8089, 54340] : []) {
  createServer(socket => {
    const local = createConnection(port, '127.0.0.1');
    local.on('error', () => socket.destroy());
    socket.on('error', () => local.destroy());
    socket.on('close', () => local.destroy());
    socket.pipe(local).pipe(socket);
  }).listen(dir + '/links/' + port + '.sock');
}
SITE09
    pid=$!
    processes+=("$pid")
    for _ in {1..150}; do
      kill -0 "$pid"
      if [[ -f $dir/preview-$pid.ready &&
            ( $SMS_TEST_HISTORY == 128 || ( -S $dir/links/54340.sock && -S $dir/links/8089.sock ) ) ]]; then
        curl --noproxy '*' --fail --silent http://127.0.0.1:8089/login >/dev/null
        kill -0 "$pid"
        return
      fi
      sleep 1
    done
    echo 'The isolated SMS preview did not become ready.' >&2
    return 1
  }
  run_item09() {
    local browser_pkg
    install_access
    if [[ -n $owner06 ]]; then
      install_verification_status "$owner06"
    fi
    [[ $("${sql[@]}" -Atc 'show cron.launch_active_jobs') == off ]]
    [[ $("${sql[@]}" -Atc 'select count(*) from public.sms_dispatches') == 0 ]]
    restart_access_api
    local clean=(env -i PATH="$PATH" HOME="$dir" NO_PROXY='*' PGOPTIONS="$PGOPTIONS"
      AUTOMATIONS_DB_CONTAINER="$db" AUTOMATIONS_LOCAL_SETTINGS="$AUTOMATIONS_LOCAL_SETTINGS"
      AF09_DISPOSABLE_STACK="$AF09_DISPOSABLE_STACK" PGPASSWORD="$PGPASSWORD")
    if [[ $AF09_STAGE == services ]]; then
      af09_run_services
    else
      # No privileged key in the app, browser or fixture output. The only
      # browser links to the host are two Unix sockets to fixed loopback ports.
      export AF09_EXTENDED=0
      if [[ $AF09_STAGE == extended ]]; then export AF09_EXTENDED=1; fi
      clean+=("AF09_EXTENDED=$AF09_EXTENDED")
      local spec=e2e/automations-local/agentflow-09-acceptance.spec.ts
      local image=mcr.microsoft.com/playwright:v1.56.1-noble
      browser_pkg=$(dirname "${PLAYWRIGHT_MODULE:?Install the pinned test browser}")
      [[ $(node -p "require(process.env.PLAYWRIGHT_MODULE+'/package.json').version") == 1.56.1 ]]
      [[ $(node -p "require('node:module').createRequire(process.env.PLAYWRIGHT_MODULE+'/index.js')('playwright-core/package.json').version") == 1.56.1 ]]
      env -i PATH="$PATH" HOME="$dir" AF09_EXTENDED="$AF09_EXTENDED" node --experimental-strip-types "$spec" --self-test
      docker pull --quiet "$image" >/dev/null
      mkdir "$dir/links"
      # Strip types on the same Node version that ran the offline checks.
      node --input-type=module - "$spec" >"$dir/links/check.mjs" <<'STRIP09'
import { stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
process.stdout.write(stripTypeScriptTypes(readFileSync(process.argv[2], 'utf8')));
STRIP09
      node --check "$dir/links/check.mjs"
      start_sms_preview
      cat >"$dir/links/local.mjs" <<'LOOPBACK09'
import { createConnection, createServer } from 'node:net';
import { once } from 'node:events';
import { networkInterfaces } from 'node:os';
if (Object.values(networkInterfaces()).flat().some(x => !x.internal)) throw Error('Network isolation required');
for (const port of [8089, 54340]) {
  const server = createServer(socket => {
    const local = createConnection('/test/' + port + '.sock');
    local.on('error', () => socket.destroy());
    socket.on('error', () => local.destroy());
    socket.on('close', () => local.destroy());
    socket.pipe(local).pipe(socket);
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  server.unref();
}
LOOPBACK09
      # The first pipe contains only the disposable sign-in fixture. The second
      # carries sanitized driver output and two fixed membership transition markers.
      # The browser never receives a privileged key, SQL connection or Docker socket.
      # Preserve npm sibling package lookup inside the read-only dependency mount.
      run_isolated_browser() {
        timeout --kill-after=20s 12m docker run --rm -i --init --network none --user "$(id -u):$(id -g)" --shm-size 1g \
          --cap-drop ALL --security-opt no-new-privileges --read-only --tmpfs /tmp:rw,mode=1777 \
          -v "$dir/links:/test:ro" -v "$browser_pkg:/deps/node_modules:ro" \
          -e HOME=/tmp -e PLAYWRIGHT_MODULE=/deps/node_modules/playwright-core -e AF09_DISPOSABLE_STACK -e AF09_EXTENDED \
          "$image" node --import /test/local.mjs /test/check.mjs "$1"
      }
      "${clean[@]}" node e2e/automations-local/agentflow-09-fixture.mjs |
        run_isolated_browser --run |
        "${clean[@]}" node e2e/automations-local/agentflow-09-fixture.mjs --watch
      [[ $("${sql[@]}" -Atc "select count(*) from public.profiles where role='Agent' and not is_super_admin") == 6 ]]
      [[ $("${sql[@]}" -Atc "select count(*) from public.profiles where role='Admin' and not is_super_admin") == 2 ]]
      [[ $("${sql[@]}" -Atc 'select count(*) from public.profiles where is_super_admin') == 0 ]]
      [[ $("${sql[@]}" -Atc 'select count(*) from public.clients') == 6 ]]
      [[ $("${sql[@]}" -Atc 'select count(*) from public.recruits') == 4 ]]
      [[ $("${sql[@]}" -Atc "select count(*) from public.agency_group_members where status='left'") == 1 ]]
      [[ $("${sql[@]}" -Atc "select count(*) from public.agency_group_members where status='active'") == 1 ]]
      [[ $("${sql[@]}" -Atc 'select count(*) from auth.users where last_sign_in_at is not null') == 8 ]]
      if [[ $AF09_STAGE == extended ]]; then
        [[ $("${sql[@]}" -Atc 'select count(*) from public.calls') == 4 ]]
        [[ $("${sql[@]}" -Atc 'select count(*) from public.messages') == 16 ]]
        "${clean[@]}" AF06_OWNER_ID="$owner06" node e2e/automations-local/agentflow-09-fixture.mjs --platform |
          run_isolated_browser --platform
        [[ $("${sql[@]}" -Atc "select count(*) from auth.sessions s join public.profiles p on p.id=s.user_id
          join auth.mfa_factors f on f.id=s.factor_id and f.user_id=p.id
          where p.is_super_admin and s.aal='aal2' and f.status='verified'
            and f.factor_type='totp' and f.friendly_name='Backup'") == 1 ]]
        [[ $("${sql[@]}" -Atc 'select count(*) from auth.users where last_sign_in_at is not null') == 9 ]]
        [[ $("${sql[@]}" -Atc 'select count(*) from public.profiles where is_super_admin') == 1 ]]
        [[ $("${sql[@]}" -Atc 'select count(*) from public.calls') == 4 ]]
        [[ $("${sql[@]}" -Atc 'select count(*) from public.messages') == 16 ]]
        echo 'PASS Stage B owner denial at password, primary and separate backup verification, then View As'
        echo 'PASS 8 ordinary users plus isolated owner, synthetic report records and reverse departure'
      else
        [[ $("${sql[@]}" -Atc 'select count(*) from public.calls') == 0 ]]
        [[ $("${sql[@]}" -Atc 'select count(*) from public.messages') == 6 ]]
        echo 'PASS 8 signed-in users, 6 unchanged message records by count, zero calls'
        echo 'PASS 2 leader demotions, 1 group departure, scoped search, reports and CSV checks'
        echo 'Not exercised here: Storage delivery, Realtime delivery, owner View As, or live traffic'
      fi
    fi
    [[ $("${sql[@]}" -Atc 'select count(*) from public.sms_dispatches') == 0 ]]
    echo "PASS item 09 $AF09_STAGE on the isolated 136 migration history, zero sends"
  }
  if [[ $SMS_TEST_HISTORY == 136 ]]; then
    [[ $(docker inspect -f '{{index .Config.Labels "agentflow-test"}}' "$db") == automations ]]
    [[ $(docker network inspect -f '{{.Internal}}' "$network") == true ]]
    [[ $("${sql[@]}" -Atc 'show cron.launch_active_jobs') == off ]]
    if [[ ${AF09_STAGE:-} == services ]]; then
      source e2e/automations-local/agentflow-09-services.sh
      af09_prepare_services
    else
    # Same empty storage schema as upgrade.sh. Only the migration fixture uses it.
    docker exec -i -e PGPASSWORD "$db" psql -Xq -U supabase_admin -d postgres -v ON_ERROR_STOP=1 <<'SQL'
CREATE TABLE IF NOT EXISTS storage.buckets(id text PRIMARY KEY, name text NOT NULL, public boolean, file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE IF NOT EXISTS storage.objects(id uuid PRIMARY KEY, name text NOT NULL, bucket_id text NOT NULL, owner uuid);
ALTER TABLE storage.objects OWNER TO postgres;
ALTER TABLE storage.buckets OWNER TO postgres;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
SQL
      if [[ -n $owner06 ]]; then
        prepare_realtime_target
      fi
    fi
    while read -r file; do
      if [[ $file == */20261019015242_* ]]; then
        # Reproduce only the inert scheduler metadata required by the next migration.
        # Never activate a profile, load a credential or run a job.
        python3 - <<'PYJOB' | "${sql[@]}" -1 -f -
import hashlib,pathlib
text=pathlib.Path('supabase/migrations/20261019013824_uv_agency_profile_activation.sql').read_text()
command=text.split('$job$')[1]
if hashlib.md5(command.encode()).hexdigest()!='00cc7e5adf58d661d709c2df08a07196': raise SystemExit('Unexpected schedule')
print("SELECT cron.schedule('uv-profile-sync-every-minute','* * * * *',$job$"+command+"$job$);")
PYJOB
      fi
      "${sql[@]}" -1 -f - < "$file"
    done <"$dir/history"
    if [[ -n ${AF09_STAGE:-} ]]; then
      run_item09
    else
      install_access
      run_access_checks
      if [[ ${AF03_SENDER_CASES:-} == 1 ]]; then
        [[ -z ${LOCAL_POSTGRES_IMAGE:-} && -z ${DOCKER_HOST:-} && -z ${DOCKER_CONTEXT:-} ]]
        [[ $(docker context inspect --format '{{.Endpoints.docker.Host}}') == unix:///var/run/docker.sock ]]
        [[ ${DENO_BIN:?} == /* && ${DENO_DIR:?} == /* && -x $DENO_BIN ]]
        docker restart "$rest" >/dev/null
        kill -0 "${processes[0]}"
        env -i PATH="$PATH" HOME="$dir" NO_PROXY='*' PGPASSWORD="$PGPASSWORD" \
          AF03_SENDER_CASES=1 SMS_TEST_HISTORY="$SMS_TEST_HISTORY" \
          DENO_BIN="$DENO_BIN" DENO_DIR="$DENO_DIR" AUTOMATIONS_DB_CONTAINER="$db" \
          AUTOMATIONS_LOCAL_SETTINGS="$AUTOMATIONS_LOCAL_SETTINGS" \
          node e2e/automations-local/sender-local.mjs
      fi
    fi
    exit
  fi
fi
if [[ $mode != release-full ]]; then
  echo 'Historical prerequisite fixture (105 migrations).'
  bash e2e/automations-local/upgrade.sh prerequisites
else
  bash e2e/automations-local/restore-auth-state.sh verify "$2" "$3"
  # Booting the native Auth service must also preserve the independently attested schema.
  fingerprint postgres "$dir/after-auth.json"
  python3 e2e/automations-local/receipts.py compare "$dir/restored.json" "$dir/after-auth.json" 'The restored database after Auth started'
  python3 e2e/automations-local/receipts.py restored "$3/schema-fingerprint.json" "$dir/after-auth.json" 'The restored database after Auth started (against the receipt)'
fi
if [[ $mode == sms-eligibility ]]; then
  # upgrade.sh confirms the unique label, internal network and disabled scheduled jobs.
  bash e2e/automations-local/upgrade.sh feature
  export PGOPTIONS="-c agentflow.synthetic_channels=on"
  sql=(docker exec -i -e PGPASSWORD -e PGOPTIONS "$db" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1)
  forward=supabase/migrations/20261205120000_automation_sms_eligibility.sql
  inverse=supabase/migrations/rollback/20261205120000_automation_sms_eligibility.rollback.sql
  managed=supabase/migrations/20261205230541_agency_attested_automation_sms_eligibility.sql
  managed_inverse=supabase/migrations/rollback/20261205230541_agency_attested_automation_sms_eligibility.rollback.sql
  campaign_source=supabase/migrations/20261206004950_campaign_source_automation_sms_eligibility.sql
  campaign_inverse=supabase/migrations/rollback/20261206004950_campaign_source_automation_sms_eligibility.rollback.sql
  sender_runtime=supabase/migrations/20261206033243_workflow_sms_sender.sql
  sender_runtime_inverse=supabase/migrations/rollback/20261206033243_workflow_sms_sender.rollback.sql
  sender_authoring=supabase/migrations/20261206033345_workflow_sms_sender_authoring.sql
  sender_authoring_inverse=supabase/migrations/rollback/20261206033345_workflow_sms_sender_authoring.rollback.sql
  sms_scope=supabase/migrations/20261224051000_ordinary_sms_contact_scope.sql
  sms_previews=supabase/migrations/20261224180000_sms_preview_scope.sql
  sms_manual=supabase/migrations/20261224200000_manual_sms_contact_access.sql
  python3 - "$forward" "$inverse" "$managed" "$managed_inverse" "$campaign_source" "$campaign_inverse" \
      "$sender_runtime" "$sender_runtime_inverse" "$sender_authoring" "$sender_authoring_inverse" "$sms_scope" "$sms_previews" "$sms_manual" "$sms_scope_test" <<'PYHASH'
import hashlib,sys
expected = {
    sys.argv[-2]: '77769943bc46deabb193f2ec5b43d16fb30447c694aa47bdce0c3c4b2df707cd',
    sys.argv[-1]: '54c041d55e558f29dc544bdaa2641e8d3736dc305c172d03db65ecb6ee2172d0',
}
for name in sys.argv[1:]:
    with open(name, 'rb') as source:
        digest = hashlib.sha256(source.read()).hexdigest()
    print(name, digest, flush=True)
    if name in expected and digest != expected[name]:
        sys.exit('Unexpected manual SMS migration or fixture: ' + name)
PYHASH
  [[ $SMS_TEST_HISTORY == 128 ]]
  prepare_realtime_target
  for file in supabase/migrations/20261129{052751,052901,052927,052929,052931,052933}_*.sql "$forward" "$managed" \
      supabase/tests/automation_v2_authoring.sql supabase/tests/communications_automation_channels.sql; do
    "${sql[@]}" -f - < "$file"
  done
  node e2e/automations-local/bootstrap.mjs
  start_sms_preview
  export AUTOMATION_TEST_SETTINGS="$AUTOMATIONS_LOCAL_SETTINGS" AUTOMATION_TEST_ACCOUNT_SUFFIX=a1
  # Install with two already-enforced agencies so this is also a migration/backfill rehearsal.
  "${sql[@]}" -v sms_eligibility=true -f - < scripts/tests/automations/channel-fixture.sql
  "${sql[@]}" -f - < "$campaign_source"
  "${sql[@]}" -f - < "$sender_runtime"
  "${sql[@]}" -f - < "$sender_authoring"
  "${sql[@]}" -f - < supabase/tests/workflow_sms_sender_authoring.sql
  # Apply each migration atomically. The regression rolls back its own synthetic data.
  "${sql[@]}" -1 -f - < "$sms_scope"
  "${sql[@]}" -1 -f - < "$sms_previews"
  "${sql[@]}" -1 -f - < "$sms_manual"
  "${sql[@]}" -c "notify pgrst,'reload schema'"
  "${DENO_BIN:-deno}" run --node-modules-dir=manual --no-lock --import-map=e2e/automations-local/import-map.json \
    --allow-env --allow-read --allow-run=docker --allow-net=127.0.0.1:54340,127.0.0.1:54334 \
    scripts/tests/automations/channel-native.ts sms-eligibility
  receipts() {
    "${sql[@]}" -Atc "select md5(string_agg(to_jsonb(d)::text,'|' order by organization_id,request_key)) from public.sms_dispatches d"
  }
  original=$(receipts)
  # An installation with only historic step versions can roll back with all its dispatch receipts intact.
  "${sql[@]}" -f - < "$sender_authoring_inverse"
  "${sql[@]}" -f - < "$sender_runtime_inverse"
  [[ $("${sql[@]}" -Atc "select private.automation_block_fields('send_sms','4') is null") == t && $(receipts) == "$original" ]]
  sources() {
    "${sql[@]}" -Atc "select string_agg(concat_ws(':',organization_id,campaign_sid,source),'|' order by organization_id,campaign_sid)
      from private.automation_sms_campaign_sources"
  }
  original_sources=$(sources)
  guard_org=aacc0000-0000-4000-8000-000000000090
  guard_sid="'QE'||repeat('e',32)"
  "${sql[@]}" -c "insert into private.automation_sms_campaign_sources(organization_id,campaign_sid,source)
    values ('$guard_org',$guard_sid,'configured_only')"
  if "${sql[@]}" -f - < "$campaign_inverse" >"$dir/campaign-inverse.log" 2>&1; then
    echo 'Rollback unexpectedly accepted an added campaign restriction.' >&2
    exit 1
  fi
  grep -Fq 'Review and reconcile the workflow SMS campaign exceptions' "$dir/campaign-inverse.log"
  [[ $(receipts) == "$original" ]]
  "${sql[@]}" -c "delete from private.automation_sms_campaign_sources where organization_id='$guard_org' and campaign_sid=$guard_sid"
  [[ $(sources) == "$original_sources" ]]
  if "${sql[@]}" -f - < "$campaign_inverse" >"$dir/website-inverse.log" 2>&1; then
    echo 'Rollback unexpectedly accepted active sender overrides on a website campaign.' >&2
    exit 1
  fi
  grep -Fq 'Pause agency texting and review explicit sender rules' "$dir/website-inverse.log"
  [[ $(receipts) == "$original" ]]
  website_org=aacc0000-0000-4000-8000-000000000001
  "${sql[@]}" -c "update public.sms_agency_policies set send_enabled=false where organization_id='$website_org'"
  "${sql[@]}" -f - < "$campaign_inverse"
  [[ $("${sql[@]}" -Atc "select to_regprocedure('public.automation_legacy_sms_website_route(uuid,text,text)') is null") == t ]]
  [[ $(receipts) == "$original" ]]
  if "${sql[@]}" -f - < "$managed_inverse" >"$dir/managed-inverse.log" 2>&1; then
    echo 'Rollback unexpectedly accepted a configured marketing attestation.' >&2
    exit 1
  fi
  grep -Fq 'Retire agency-attested marketing routes' "$dir/managed-inverse.log"
  independent_org=aacc0000-0000-4000-8000-000000000090
  independent_sender=aacc0000-0000-4000-8000-000000000092
  managed_route="organization_id='$independent_org' and sender_id='$independent_sender'
    and campaign_sid='QE'||repeat('b',32) and purpose='marketing' and basis='agency_attested'"
  [[ $("${sql[@]}" -Atc "select count(*) from private.automation_sms_route_policies where $managed_route") == 1 ]]
  [[ $(receipts) == "$original" ]]
  "${sql[@]}" -c "delete from private.automation_sms_route_policies where $managed_route"
  "${sql[@]}" -f - < "$managed_inverse"
  "${sql[@]}" -f - <<'SQL'
DO $test$
BEGIN
  BEGIN
    INSERT INTO private.automation_sms_route_policies
      (organization_id,sender_id,campaign_sid,purpose,basis,verification_reference,valid_until,refusals_current_until)
      SELECT organization_id,sender_id,campaign_sid,'marketing','agency_attested','Rollback test',valid_until,refusals_current_until
      FROM private.automation_sms_route_policies WHERE organization_id='aacc0000-0000-4000-8000-000000000090' AND purpose='informational';
  EXCEPTION WHEN check_violation THEN RETURN;
  END;
  RAISE EXCEPTION 'Rollback failed to restore the original permission-source constraint.';
END $test$;
SQL
  [[ $(receipts) == "$original" ]]
  "${sql[@]}" -f - < "$inverse"
  [[ $("${sql[@]}" -Atc "select private.automation_block_fields('send_sms','3') is null and to_regprocedure('public.automation_sms_authorization(uuid,uuid,uuid,text,text,text,text)') is null") == t ]]
  [[ $(receipts) == "$original" ]]
  "${sql[@]}" -f - < "$forward"
  "${sql[@]}" -f - < "$managed"
  [[ $("${sql[@]}" -Atc "select count(*) from private.automation_sms_route_policies where purpose='marketing' and basis='agency_attested'") == 0 ]]
  [[ $("${sql[@]}" -Atc "select private.automation_block_fields('send_sms','3') is not null") == t && $(receipts) == "$original" ]]
  "${sql[@]}" -f - < "$campaign_source"
  [[ $(sources) == "$original_sources" && $(receipts) == "$original" ]]
  "${sql[@]}" -c "update public.sms_agency_policies set send_enabled=true where organization_id='$website_org'"
  "${sql[@]}" -f - < "$sender_runtime"
  "${sql[@]}" -f - < "$sender_authoring"
  [[ $("${sql[@]}" -Atc "select private.automation_block_fields('send_sms','4') is not null") == t && $(receipts) == "$original" ]]
  echo 'PASS: all releases rolled back and reinstalled with identical SMS receipts and campaign source restrictions.'
  # The current editor reads its caller's verification status before opening
  # the agreement. Install Stage A only after the historical rollback tests.
  # Reserve a random constraint ID without creating a privileged account.
  install_access
  install_verification_status "$(node -p "require('node:crypto').randomUUID()")"
  [[ $(receipts) == "$original" && $(sources) == "$original_sources" ]]
  restart_access_api
  node e2e/automations-local/v2-editor.mjs sms-eligibility
  "${sql[@]}" -f - < scripts/tests/automations/workflow-sender-fixture.sql
  "${DENO_BIN:-deno}" run --node-modules-dir=manual --no-lock --import-map=e2e/automations-local/import-map.json \
    --allow-env --allow-read --allow-run=docker --allow-net=127.0.0.1:54340,127.0.0.1:54334 \
    scripts/tests/automations/workflow-sender-native.ts
  with_sender_receipts=$(receipts)
  if "${sql[@]}" -f - < "$sender_authoring_inverse" >"$dir/active-senders.log" 2>&1; then
    echo 'Rollback unexpectedly accepted active published sender selections.' >&2
    exit 1
  fi
  grep -Fq 'A saved or published workflow uses the SMS sender selector' "$dir/active-senders.log"
  if "${sql[@]}" -f - < "$sender_runtime_inverse" >"$dir/active-sender-runs.log" 2>&1; then
    echo 'Runtime rollback unexpectedly accepted outstanding sender selections.' >&2
    exit 1
  fi
  grep -Fq 'Restore published workflows and resolve outstanding v4 workflow SMS' "$dir/active-sender-runs.log"
  [[ $("${sql[@]}" -Atc "select private.automation_block_fields('send_sms','4') is not null") == t && $(receipts) == "$with_sender_receipts" ]]
  echo 'PASS: rollback protects published sender choices and resulting receipts.'
  run_access_checks
  exit
fi
# The installation base: a faithful copy of the primary database (faithful-copy.sh), which nothing may be connected
# to while it is copied. The services stop, and the cluster restarts without the pg_cron and pg_net workers, which
# keep a session on postgres. The copy keeps their catalogs: only the background processes are left out.
faithful_base() {
  kill ${processes[@]+"${processes[@]}"} 2>/dev/null || true
  docker stop "$auth" "$rest" >/dev/null
  local keep
  keep=$(docker exec -e PGPASSWORD "$db" psql -XAtq -U supabase_admin -d postgres -c "select string_agg(quote_literal(btrim(x)),', ')
    from unnest(string_to_array(current_setting('shared_preload_libraries'),',')) x where btrim(x) not in ('pg_cron','pg_net')")
  docker exec -e PGPASSWORD "$db" psql -XAtq -U supabase_admin -d postgres -c "alter system set shared_preload_libraries = $keep" >/dev/null
  docker restart "$db" >/dev/null
  ready
  [[ $(docker exec -e PGPASSWORD "$db" psql -XAtq -U supabase_admin -d postgres -c \
    "select count(*) from pg_stat_activity where datname='postgres' and pid<>pg_backend_pid()") == 0 ]] || {
    echo 'Something is still connected to postgres; it cannot be copied faithfully.' >&2; exit 1; }
  bash e2e/automations-local/faithful-copy.sh postgres "$1"
  fingerprint postgres "$dir/primary.json"
  fingerprint "$1" "$dir/$1.json"
  python3 e2e/automations-local/receipts.py compare "$dir/primary.json" "$dir/$1.json" "The installation base $1 (against the primary database)"
  # The rehearsals then run with the same preloaded libraries as production. The workers serve only postgres, so
  # copies of the base are never held open by them.
  docker exec -e PGPASSWORD "$db" psql -XAtq -U supabase_admin -d postgres -c 'alter system reset shared_preload_libraries' >/dev/null
  docker restart "$db" >/dev/null
  ready
}
v2_files=(supabase/migrations/*_automation_v2_{authoring,events,tasks,appointment_timing,inbound_callbacks,policy_issuance,runtime}.sql)
if [[ $mode == install-stops ]]; then
  # Production's order up to today, then the seven V2 files stopped after each one, resumed and backed out.
  bash e2e/automations-local/upgrade.sh pilot
  faithful_base install_base
  bash e2e/automations-local/install-stops.sh install_base
  exit
fi
if [[ $mode == synthetic-source ]]; then
  # A stand-in for production (its migrations up to today), the bundle its operator would make, and the receipts read
  # separately afterwards, for testing release-full end to end without production. Kept in the directory given.
  bash e2e/automations-local/upgrade.sh pilot
  synthetic=$(abspath "$2")
  mkdir -m 700 -p "$synthetic"
  # PostgreSQL 17 client tools in the disposable cluster, used as the operator uses theirs, as the postgres role.
  mkdir "$dir/pg-bin"
  for tool in psql pg_dump pg_dumpall pg_restore; do
    printf '#!/usr/bin/env bash\nexec docker exec -i -e PGPASSWORD -e PGOPTIONS -e PGDATABASE -e PGCONNECT_TIMEOUT -e PGAPPNAME -e TZ -e PGSSLMODE=disable -e PGUSER=postgres %q %s "$@"\n' \
      "$db" "$tool" >"$dir/pg-bin/$tool"
    chmod +x "$dir/pg-bin/$tool"
  done
  PG_BIN="$dir/pg-bin" bash e2e/automations-local/make-schema-bundle.sh "$synthetic/bundle"
  # The stand-in takes production's path: no pg_graphql, and the two schemas' initial privileges outside any extension.
  python3 - "$synthetic/bundle/extension-ownership.json" "${AUTOMATIONS_SYNTHETIC_PG_GRAPHQL:-drop}" <<'PY'
import json, sys
reading, graphql = json.load(open(sys.argv[1])), sys.argv[2]
names = {row[0] for row in reading['extensions']}
schemas = {row[1][0] for row in reading['initial_privileges'] if row[0] == 'schema'}
members = {row[1][0] for row in reading['members'] if row[0] == 'schema'}
if graphql == 'drop' and ('pg_graphql' in names or not {'graphql', 'graphql_public'} <= schemas - members):
    sys.exit('The stand-in does not take production\'s path: pg_graphql is present, or the schemas graphql and '
             'graphql_public lack their initial privileges outside any extension.')
if graphql == 'keep' and 'pg_graphql' not in names:
    sys.exit('The stand-in was to keep pg_graphql.')
print(f"Stand-in reading: {len(reading['extensions'])} extensions ({'pg_graphql kept' if graphql == 'keep' else 'no pg_graphql'}), "
      f"{len(reading['members'])} members, {len(reading['initial_privileges'])} initial privileges, "
      f"{len(reading['shared_dependencies'])} shared dependencies on roles.")
PY
  mkdir -m 700 "$synthetic/receipts"
  # The receipts are read through another connection than the bundle's, as the Management API reads production's.
  reader=(docker exec -i -e PGPASSWORD -e PGAPPNAME=agentflow-receipt-channel "$db" psql -XqAt -U postgres -d postgres -v ON_ERROR_STOP=1 -f -)
  "${reader[@]}" <e2e/automations-local/schema-fingerprint.sql >"$synthetic/receipts/schema-fingerprint.json"
  python3 e2e/automations-local/canonical-receipt.py query | "${reader[@]}" >"$synthetic/receipts/canonical.json"
  # The same reading through a channel that kept its own search_path, as a connector might: it must not pass.
  mkdir -m 700 "$synthetic/variants"
  sed 's/SET LOCAL search_path=pg_catalog;/SET LOCAL search_path="$user",public,extensions;/' e2e/automations-local/schema-fingerprint.sql \
    | "${reader[@]}" >"$synthetic/variants/other-settings.json"
  "${reader[@]}" <e2e/automations-local/auth-receipt.sql >"$dir/auth-reading.json"
  docker exec "$auth" wget -Y off -q -T 5 -O - http://127.0.0.1:9999/health >"$dir/auth-health.json"
  python3 e2e/automations-local/receipts.py auth-receipt "$dir/auth-reading.json" \
    "$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"])' "$dir/auth-health.json")" \
    "$(docker image inspect --format '{{index .RepoDigests 0}}' "$auth_image" | cut -d@ -f2)" synthetic-release-full \
    "$synthetic/receipts/auth.json"
  # The target check finds a copy that is not faithful: a plain template copy loses the database's own privileges.
  faithful_base synthetic_base
  docker exec -e PGPASSWORD "$db" createdb -U supabase_admin -O postgres -T synthetic_base synthetic_plain
  fingerprint synthetic_plain "$dir/plain.json"
  if python3 e2e/automations-local/receipts.py compare "$dir/synthetic_base.json" "$dir/plain.json" 'A plain template copy' 2>"$dir/plain.err"; then
    echo 'A plain template copy passed the target check.' >&2; exit 1
  fi
  grep -q 'differs from the expected schema in: database' "$dir/plain.err"
  echo "PASS synthetic source: bundle and receipts written to $synthetic; a plain template copy is caught by the target check."
  exit
fi
if [[ $mode == release-full ]] && [[ $(docker exec -e PGPASSWORD "$db" psql -XAtq -U postgres -d postgres -c \
    "select to_regclass('private.automation_runs') is not null") == t ]]; then
  # The current production schema already holds the first release. Every migration and rollback target is a faithful
  # copy of the restored database, checked against the independent receipt before anything is applied to it.
  receipt=$(abspath "$3")/schema-fingerprint.json
  faithful_base install_base
  python3 e2e/automations-local/receipts.py restored "$receipt" "$dir/install_base.json" 'The migration and rollback target (install_base)'
  AUTOMATIONS_BASE_RECEIPT="$receipt" bash e2e/automations-local/install-stops.sh install_base
  # The guarded full rollback on real V2 work, on another faithful copy of the same verified target.
  bash e2e/automations-local/faithful-copy.sh install_base v2_work
  fingerprint v2_work "$dir/v2_work.json"
  python3 e2e/automations-local/receipts.py compare "$dir/install_base.json" "$dir/v2_work.json" 'The rollback rehearsal target before V2'
  python3 e2e/automations-local/receipts.py restored "$receipt" "$dir/v2_work.json" 'The rollback rehearsal target before V2 (against the receipt)'
  for file in "${v2_files[@]}"; do
    docker exec -i -e PGPASSWORD "$db" psql -Xq -U postgres -d v2_work -v ON_ERROR_STOP=1 -f - <"$file" >/dev/null
  done
  # A schema-only archive carries no rows. Production holds the one row the first release's session migration wrote,
  # which signing in to Automations needs, so the rehearsal target gets it the same way.
  docker exec -e PGPASSWORD "$db" psql -XAtq -U postgres -d v2_work -v ON_ERROR_STOP=1 -c \
    'insert into private.automation_session_cutover(singleton,installed_at) values (true,clock_timestamp()) on conflict do nothing' >/dev/null
  bash e2e/automations-local/rollback-rehearsal.sh v2_work
  fingerprint install_base "$dir/install_base-after.json"
  python3 e2e/automations-local/receipts.py compare "$dir/install_base.json" "$dir/install_base-after.json" 'The migration and rollback target after the rehearsals'
  python3 e2e/automations-local/receipts.py restored "$receipt" "$dir/install_base-after.json" 'The migration and rollback target after the rehearsals (against the receipt)'
  evidence=${AUTOMATION_UI_EVIDENCE:-/tmp/automation-ui-evidence}
  mkdir -p "$evidence"
  python3 - "$dir" "$receipt" "$evidence" "${LOCAL_POSTGRES_IMAGE:-$postgres_image}" <<'PY'
import hashlib, json, pathlib, sys
work, receipt, evidence, image = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3]), sys.argv[4]
stops = json.loads((evidence / 'automations-v2-install-stops.json').read_text())
families = json.loads(receipt.read_text())
target = {row['kind']: row for row in json.loads((work / 'install_base.json').read_text())['families']}
# Families the target matched only on PostgreSQL's precedence-aware printing (receipts.py restored allows that only for
# the families holding parsed expressions); every other family matched the receipt exactly.
reprinted = sorted(row['kind'] for row in families['families'] if row['sha256'] != target[row['kind']]['sha256'])
(evidence / 'automations-v2-release-full.json').write_text(json.dumps({
    'result': 'pass', 'postgres_image': image, 'receipt_sha256': hashlib.sha256(receipt.read_bytes()).hexdigest(),
    'receipt_captured_at': families['captured_at'], 'receipt_client': families['client']['application_name'],
    'fingerprint_families': len(families['families']),
    'families_matched_exactly': len(families['families']) - len(reprinted),
    'families_matched_on_precedence_aware_printing': reprinted,
    'matched_receipt': ['restored primary', 'after Auth start', 'install_base', 'rollback rehearsal target',
                        'install_base after the rehearsals'],
    'install_stop_targets_verified': stops['targets_verified'], 'install_stops': stops['result'],
    'rollback_rehearsal_on_v2_work': 'pass'}, indent=2) + '\n')
PY
  echo 'PASS release-full: the restored database, the installation base and the rollback rehearsal target matched the independent production receipt, and every migration and rollback target matched the database it was copied from.'
  exit
fi
if [[ $mode == backend-first ]]; then
  # The release order rehearsed end to end: the database first, the clients afterwards, then the rollback.
  first_release=d85434f635bbf2d4118781e6d254798eef699363
  git cat-file -e "$first_release^{commit}" || { echo 'The first-release commit is not in this checkout. Fetch feat/self-service-automations.' >&2; exit 2; }
  psql=(docker exec -i -e PGPASSWORD "$db" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1)
  bash e2e/automations-local/upgrade.sh pilot
  "${psql[@]}" -f - <e2e/automations-local/inflight-before.sql
  bash e2e/automations-local/upgrade.sh v2
  "${psql[@]}" -c "notify pgrst,'reload schema'"
  "${psql[@]}" -f - <e2e/automations-local/inflight-after.sql
  node e2e/automations-local/bootstrap.mjs
  anon=$(node -pe 'require(process.env.AUTOMATIONS_LOCAL_SETTINGS).ANON_KEY')
  mkdir "$dir/first-release"
  git archive "$first_release" | tar -x -C "$dir/first-release"
  ln -s "$PWD/node_modules" "$dir/first-release/node_modules"
  frontend=
  serve() { # One signed-in app at a time on the fixed loopback origin, built from the given checkout.
    if [[ -n $frontend ]]; then kill "$frontend" 2>/dev/null || true; wait "$frontend" 2>/dev/null || true; fi
    (cd "$1" && exec env -i PATH="$PATH" NO_PROXY='*' VITE_SUPABASE_ANON_KEY="$anon" VITE_SUPABASE_URL=http://127.0.0.1:54340 \
      node_modules/.bin/vite --config e2e/team-open-local/vite.local.config.ts) >>"$dir/vite.log" 2>&1 &
    frontend=$!
    processes+=("$frontend")
    curl --retry 30 --retry-all-errors --retry-delay 1 --fail --silent http://127.0.0.1:8089/login >/dev/null
  }
  export AUTOMATION_TEST_ACCOUNT_SUFFIX=b1
  # 1. The first release's own acceptance script, frontend and worker, unchanged, on the V2 database.
  serve "$dir/first-release"
  (cd "$dir/first-release"
    export AUTOMATION_IMPORT_MAP="$PWD/e2e/automations-local/import-map.json"
    "${DENO_BIN:-deno}" cache --node-modules-dir=manual --no-lock --import-map="$AUTOMATION_IMPORT_MAP" e2e/automations-local/worker.ts
    node e2e/automations-local/builder.mjs)
  echo 'PASS the first-release frontend and worker passed their own acceptance script on the V2 database.'
  # 2. The V2 frontend on the automations the first release just published.
  serve "$PWD"
  node e2e/automations-local/backend-first.mjs candidate
  # 3. Rollback in its order: fence every agency, restore the first-release frontend, apply the guarded file.
  "${psql[@]}" -c 'update private.automation_release_controls set enrollment_enabled=false,dispatch_enabled=false'
  serve "$dir/first-release"
  "${psql[@]}" -1 -f - <supabase/migrations/rollback/20261124100600_automation_v2.rollback.sql
  "${psql[@]}" -c "notify pgrst,'reload schema'"
  node e2e/automations-local/backend-first.mjs rolled-back
  exit
fi
if [[ $mode == release || $mode == release-full ]]; then
  if [[ $mode == release ]]; then bash e2e/automations-local/legacy-upgrade.sh; fi
  bash e2e/automations-local/release-builds.sh "$dir"
  export AUTOMATION_TEST_ACCOUNT_SUFFIX=b1 AUTOMATION_IMPORT_MAP="$PWD/e2e/automations-local/import-map.json"
  "${DENO_BIN:-deno}" cache --node-modules-dir=manual --no-lock --import-map="$AUTOMATION_IMPORT_MAP" e2e/automations-local/worker.ts
  node e2e/automations-local/release-cutover.mjs "$dir"
  for file in supabase/tests/automation_{messages,legacy_dispatch}.sql; do
    docker exec -i -e PGPASSWORD "$db" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1 -f - <"$file"
  done
  exit
fi
bash e2e/automations-local/legacy-upgrade.sh
bash e2e/automations-local/upgrade.sh feature
for file in supabase/migrations/*_automation_organization_sweep.sql \
    supabase/tests/automation_{organization_sweep,sessions,authoring,runtime,messages,backlog,legacy_dispatch}.sql \
    supabase/tests/automation_v2_{authoring,tasks,appointments,inbound,policies}.sql; do
  docker exec -i -e PGPASSWORD "$db" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < "$file"
done
python3 e2e/automations-local/concurrency.py
python3 e2e/automations-local/concurrency_v2.py
# The V2 rehearsal below deliberately stops before the communications agreement. Use the
# matching released builder and worker for these historical UI and provider assertions.
# sms-eligibility above exercises the current checkout and its migrations.
v2=45c6e02a5d202200daf583d5d48115b4d0f2486d
git cat-file -e "$v2^{commit}" || {
  echo "The historical builder needs its V2 commit. Fetch origin $v2 or use a full checkout." >&2
  exit 2
}
mkdir "$dir/v2"
git archive "$v2" | tar -x -C "$dir/v2"
ln -s "$PWD/node_modules" "$dir/v2/node_modules"
cd "$dir/v2"
node e2e/automations-local/bootstrap.mjs
anon=$(node -pe 'require(process.env.AUTOMATIONS_LOCAL_SETTINGS).ANON_KEY')
env -i PATH="$PATH" NO_PROXY='*' VITE_SUPABASE_ANON_KEY="$anon" VITE_SUPABASE_URL=http://127.0.0.1:54340 \
  node_modules/.bin/vite --config e2e/team-open-local/vite.local.config.ts >"$dir/vite.log" 2>&1 &
vite=$!
processes+=("$vite")
curl --retry 30 --retry-all-errors --retry-delay 1 --fail --silent http://127.0.0.1:8089/login >/dev/null
export AUTOMATION_TEST_ACCOUNT_SUFFIX=b1
export AUTOMATION_IMPORT_MAP="$PWD/e2e/automations-local/import-map.json"
"${DENO_BIN:-deno}" cache --node-modules-dir=manual --no-lock --import-map="$AUTOMATION_IMPORT_MAP" e2e/automations-local/worker.ts
node e2e/automations-local/builder.mjs
node e2e/automations-local/mobile-keyboard.mjs
node e2e/automations-local/session-tabs.mjs
# Automations V2: the five workflows through the CRM's own entry points, then the editor in both layouts and themes.
node e2e/automations-local/v2-workflows.mjs
node e2e/automations-local/v2-editor.mjs
# The CRM screens V2 changed. The Inbounds room is a build option, so the same checkout is served again with it on.
kill "$vite" 2>/dev/null || true
wait "$vite" 2>/dev/null || true
env -i PATH="$PATH" NO_PROXY='*' VITE_SUPABASE_ANON_KEY="$anon" VITE_SUPABASE_URL=http://127.0.0.1:54340 VITE_INBOUNDS_ROOM=true \
  node_modules/.bin/vite --config e2e/team-open-local/vite.local.config.ts >>"$dir/vite.log" 2>&1 &
processes+=("$!")
curl --retry 30 --retry-all-errors --retry-delay 1 --fail --silent http://127.0.0.1:8089/login >/dev/null
node e2e/automations-local/v2-crm.mjs
# Dedicated fixture tenants for exact SMS consent and signed receipt tests follow the UI acceptance.
export AUTOMATION_TEST_SETTINGS="$AUTOMATIONS_LOCAL_SETTINGS"
export AUTOMATION_TEST_ACCOUNT_SUFFIX=a1
export PGOPTIONS="-c agentflow.synthetic_channels=on"
docker exec -i -e PGOPTIONS -e PGPASSWORD "$db" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < scripts/tests/automations/channel-fixture.sql
native() {
  "${DENO_BIN:-deno}" cache --node-modules-dir=manual --no-lock --import-map="$AUTOMATION_IMPORT_MAP" "$1"
  "${DENO_BIN:-deno}" run --cached-only --node-modules-dir=manual --no-lock --import-map="$AUTOMATION_IMPORT_MAP" \
    --allow-env --allow-read --allow-net=127.0.0.1:54340,127.0.0.1:54334 "$@"
}
for script in scripts/tests/automations/{channel-native,receipt-native}.ts; do native "$script"; done
# Appointment reminders the worker has picked up, then moved or cancelled before the provider handoff.
docker exec -i -e PGOPTIONS -e PGPASSWORD "$db" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < scripts/tests/automations/appointment-handoff-fixture.sql
native scripts/tests/automations/appointment-handoff-native.ts
docker exec -i -e PGPASSWORD "$db" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < scripts/tests/automations/appointment-handoff-check.sql
# A reminder refused at its final authorization (outside sending hours) is held without spending its step: once the
# window opens, the next lease sends it exactly once.
refusal() { docker exec -i -e PGOPTIONS -e PGPASSWORD "$db" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1 -v phase="$1" -f - \
  < scripts/tests/automations/appointment-refusal.sql; }
refusal refuse
native scripts/tests/automations/appointment-refusal-native.ts refuse
refusal open
native scripts/tests/automations/appointment-refusal-native.ts send
refusal check
# The reminder record with the real worker: a booking's texts go out once per appointment time across runs, a text that
# failed for a temporary reason is retried at most once, and a stop committed before the final handoff wins. A move
# away and back, corrected outcomes, two workers at one reminder, late receipts after the retry and a run carried on.
docker exec -i -e PGOPTIONS -e PGPASSWORD "$db" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < scripts/tests/automations/appointment-record-fixture.sql
native scripts/tests/automations/appointment-record-native.ts
docker exec -i -e PGPASSWORD "$db" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < scripts/tests/automations/appointment-record-check.sql
# Verify a qualifying reply survives a newer watermark, and a move back cannot hand off a reminder before
# the event pass settles an older run's stop. The eligible control follows the same moves and sends once.
docker exec -i -e PGOPTIONS -e PGPASSWORD "$db" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < scripts/tests/automations/appointment-stops-fixture.sql
native scripts/tests/automations/appointment-stops-native.ts
docker exec -i -e PGPASSWORD "$db" psql -Xq -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < scripts/tests/automations/appointment-stops-check.sql
