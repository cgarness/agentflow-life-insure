// Disposable history 136 only. Keeps the current PostgREST agreement hook and
// runs the unchanged candidate tests without loading old deployed packages.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createConnection, createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { settings, sql } from './fixture.mjs';

const host = '127.0.0.1';
const org = '10000000-0000-4000-8000-000000000001';
const actor = '20000000-0000-4000-8000-000000000002';
const tests = 'supabase/functions/_shared/sms/affinity.test.ts';
const fixtures = 'scripts/sticky-numbers/fixtures.sql';
const source = 'http://127.0.0.1:54340';
let stage = 'isolation';
function check(ok) { if (!ok) throw Error('Disposable sender check failed'); }
function verify(file, hash) {
  check(execFileSync('git', ['hash-object', file], { encoding: 'utf8' }).trim() === hash);
}
async function api(path, key, token, body) {
  const res = await fetch(source + path, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  });
  check(res.ok);
  return res.json();
}

async function prepare() {
  check(settings.API_URL === source && settings.DB_CONTAINER === process.env.AUTOMATIONS_DB_CONTAINER);
  check(process.env.SMS_TEST_HISTORY === '136' && process.env.AF03_SENDER_CASES === '1');
  verify(tests, 'e5059796920633bbc5997f3fef8d590069d5afdb');
  verify(fixtures, 'e501d29c2b9a7335054fd5fe194b95ae808c997c');
  check(sql("select current_setting('cron.launch_active_jobs')='off' and " +
    "not exists(select from auth.users) and not exists(select from public.sms_dispatches) and " +
    "exists(select from pg_db_role_setting where setrole='authenticator'::regrole and " +
    "setdatabase=(select oid from pg_database where datname=current_database()) and " +
    "'pgrst.db_pre_request=public.require_communications_agreement'=any(setconfig))") === 't');
  stage = 'PostgREST readiness';
  let ready = false;
  for (let i = 0; i < 50 && !ready; i++) {
    try {
      const response = await fetch(source + '/rest/v1/messages?select=id&limit=0', {
        headers: { authorization: 'Bearer ' + settings.SERVICE_ROLE_KEY },
        redirect: 'error', signal: AbortSignal.timeout(2500),
      });
      ready = response.ok && JSON.stringify(await response.json()) === '[]';
    } catch { /* The local API is restarting. */ }
    if (!ready) await delay(300);
  }
  check(ready);

  // Reuse the pinned organization and contact SQL. Provide the four original
  // fixture identities through local GoTrue so the Agent has a real session.
  stage = 'synthetic agencies';
  const seed = readFileSync(fixtures, 'utf8').split('\n');
  const runSQL = statement => sql("BEGIN; SET LOCAL agentflow.synthetic_channels='on';\n" + statement + "\nCOMMIT;");
  runSQL(seed.slice(0, 4).join('\n'));
  let login;
  stage = 'fixture accounts';
  for (const row of seed.slice(5, 9)) {
    const [, id, email, raw] = row.match(/^ \('([^']+)','([^']+@example\.invalid)','([^']+)'\)[,;]$/);
    const user = JSON.parse(raw);
    const password = randomBytes(30).toString('base64url');
    const created = await api('/auth/v1/admin/users', settings.SERVICE_ROLE_KEY, settings.SERVICE_ROLE_KEY, {
      id, email, password, email_confirm: true, user_metadata: user,
      app_metadata: { organization_id: user.organization_id, role: user.role },
    });
    check(created.id === id && created.email === email);
    if (id === actor) login = { email, password };
  }
  stage = 'synthetic sender and enrollment';
  runSQL(seed.slice(9).join('\n') + "\nINSERT INTO public.sms_enrollments" +
    "(organization_id,phone_e164,informational_confirmed) VALUES " +
    "('10000000-0000-4000-8000-000000000001','+12025550101',true);");
  stage = 'agent sign-in';
  check(login);
  const session = await api('/auth/v1/token?grant_type=password', settings.ANON_KEY, settings.ANON_KEY, login);
  check(session.user?.id === actor && session.user?.app_metadata?.organization_id === org && session.access_token);
  stage = 'agent agreement';
  const rpc = (name, body = {}) => api('/rest/v1/rpc/' + name, settings.ANON_KEY, session.access_token, body);
  const first = await rpc('get_my_communications_agreement');
  check(first.actor_id === actor && first.organization_id === org && first.accepted === false && !first.refresh_required);
  await rpc('accept_communications_agreement', {
    p_version: first.version, p_expected_actor: actor, p_expected_organization: org,
  });
  const current = await rpc('get_my_communications_agreement');
  check(current.accepted === true && current.version === first.version && current.refresh_required === false);
  return session.access_token;
}

async function run(token) {
  // These tests require port 55475. Both sides of the forward are loopback.
  stage = 'isolated loopback gateway';
  const forward = createServer(client => {
    const upstream = createConnection(54340, host);
    client.on('error', () => upstream.destroy()).on('close', () => upstream.destroy());
    upstream.on('error', () => client.destroy()).on('close', () => client.destroy());
    client.pipe(upstream).pipe(client);
  });
  forward.listen(55475, host);
  await once(forward, 'listening');
  try {
    stage = 'Deno sender cases';
    const child = spawn(process.env.DENO_BIN, [
      'test', '--cached-only', '--node-modules-dir=manual', '--no-lock',
      '--import-map=e2e/automations-local/import-map.json', '--allow-env', '--allow-read',
      '--allow-net=127.0.0.1:55475', '--filter=/^(native Edge:|F13 guard )/', tests,
    ], { stdio: ['ignore', 'pipe', 'pipe'], env: {
      PATH: process.env.PATH, HOME: process.env.HOME, DENO_DIR: process.env.DENO_DIR, NO_COLOR: '1',
      SUPABASE_URL: 'http://127.0.0.1:55475', SUPABASE_SERVICE_ROLE_KEY: settings.SERVICE_ROLE_KEY,
      SUPABASE_ANON_KEY: settings.ANON_KEY, STICKY_ACTOR_TOKEN: token,
      TWILIO_MASTER_ACCOUNT_SID: 'AC00000000000000000000000000000001',
      TWILIO_MASTER_AUTH_TOKEN: 'synthetic-provider-token', TWILIO_AUTH_TOKEN: 'synthetic-provider-token',
    } });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', chunk => { output += chunk; });
    }
    const [status] = await once(child, 'close');
    // No response bodies, credentials or generated identities in CI output.
    const names = [
      'native Edge: pure description, authoritative serialized From, replay and no retry',
      'native Edge: preview action returns before send even with body; View As and legacy bypass refused',
      'F13 guard read errors, missing data and invalid modes never grant legacy fallback',
    ];
    if (status !== 0) {
      // Only recognize fixed diagnostic classes and source locations. Never print provider payloads.
      const tags = ['AssertionError', 'TypeError', 'NotCapable', 'PermissionDenied', 'Unknown argument',
        'unexpected argument', 'not found', 'not cached', 'Module not found', 'Type checking failed',
        'No matching', 'npm package', 'error sending request', 'Connection refused', 'scope',
        'not enrolled', 'already has an attempt', 'invalid', 'unauthorized', 'not allowed'];
      const marks = [...new Set(output.match(/(?:TS\d{4}|affinity\.test\.ts:\d+:\d+|\d+ passed|\d+ failed|\d+ filtered out|HTTP [45]\d\d)/g) ?? [])];
      console.log('Sender diagnostics', status, tags.filter(t => output.includes(t)), marks);
    }
    for (const name of names) {
      console.log(output.includes(name) ? 'Collected' : 'Missing', name);
      check(output.includes(name));
    }
    check(status === 0 && /3 passed \| 0 failed \| 3 filtered out/.test(output));
    stage = 'synthetic receipt reconciliation';
    check(sql("SELECT string_agg(state::text,',' ORDER BY state::text) FROM public.sms_dispatches") === 'accepted,failed,uncertain');
    console.log('PASS 3 sender cases. Synthetic accepted, failed and uncertain receipts only. 3 historical comparisons excluded.');
  } finally { forward.close(); }
}

try { await run(await prepare()); }
catch { console.error('FAIL sender fixture at ' + stage); process.exitCode = 1; }
