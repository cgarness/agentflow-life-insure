// Supplemental comparison on disposable history 136 using public Git revisions only.
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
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
  // Reproduce the pinned sticky-number fixtures in the same disposable history.
  verify('scripts/sticky-numbers/edge-tests.mjs', '1fcc0260275a6ef5545ce0d2316dafa98d56929f');
  runSQL(seed.slice(9).join('\n'));
  stage = 'synthetic historical workflow';
  const oldHash=createHash('sha256').update(JSON.stringify(['+12025550101','+12025551111','Old accepted receipt','informational',actor,'30000000-0000-4000-8000-000000000001','lead',null])).digest('hex');
  runSQL(`
insert into public.workflows(id,organization_id,name,trigger_type) values('90000000-0000-4000-8000-000000000001','${org}','Synthetic legacy test','manual');
insert into public.workflow_executions(id,organization_id,workflow_id,contact_id,contact_type) values('90000000-0000-4000-8000-000000000002','${org}','90000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','lead');
insert into private.contact_number_internal_alerts(organization_id,key_prefix,actor_id,sender,recipient) values('${org}','clearpath:lead:','${actor}','+12025551111','+12025557777');
insert into public.sms_enrollments(organization_id,phone_e164,informational_confirmed) values('${org}','+12025550101',true),('${org}','+12025557777',true);
insert into public.sms_dispatches(organization_id,request_key,payload_hash,phone_e164,from_number,body,purpose,evidence_ids,state,provider_sid,provider_status,message_id,actor_id,contact_id,contact_type) values('${org}','old-accepted','${oldHash}','+12025550101','+12025551111','Old accepted receipt','informational',array[]::uuid[],'accepted','SM00000000000000000000000000000099','delivered','90000000-0000-4000-8000-000000000003','${actor}','30000000-0000-4000-8000-000000000001','lead');
`);
  stage = 'synthetic campaign and sender readiness';
  // The migration snapshots existing campaigns only. These synthetic accounts
  // were created afterwards, so supply their matching website campaign fixture.
  runSQL(`
    UPDATE public.a2p_registrations SET campaign_sid='QE'||repeat('0',32)
      WHERE organization_id='${org}' AND campaign_sid IS NULL;
    INSERT INTO private.automation_sms_campaign_sources(organization_id,campaign_sid,source)
      VALUES ('${org}','QE'||repeat('0',32),'website');
  `);
  check(sql(`SELECT count(*) FROM public.phone_numbers
    WHERE organization_id='${org}' AND public.automation_legacy_sms_website_route(organization_id,phone_number)`) === '2');
  console.log('PASS disposable website fixture and both sender routes');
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
      '--allow-net=127.0.0.1:55475', tests,
    ], { stdio: ['ignore', 'pipe', 'pipe'], env: {
      PATH: process.env.PATH, HOME: process.env.HOME, DENO_DIR: process.env.DENO_DIR, NO_COLOR: '1',
      STICKY_LEGACY_ROOT: '/workspace/v1-03-packages',
      SMS_BRIDGE_SECRET: 'synthetic-consent-secret-that-is-not-a-real-credential',
      SMS_CONSENT_WORKER_TOKEN: 'synthetic-local-worker-token-never-production',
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
      'full contact first selected SMS: actual endpoint, immutable sender, receipt, rejection and uncertainty',
      'native legacy packages: all four deployed outbound dispatchers, old hashes, stale candidates and internal exemption',
      'E09 E10 actual new and deployed confirmation workers share server binding with customer workflows',
      'F13 guard read errors, missing data and invalid modes never grant legacy fallback',
    ];
    if (status !== 0) {
      // Only recognize fixed diagnostic classes and source locations. Never print provider payloads.
      const tags = ['AssertionError', 'TypeError', 'NotCapable', 'PermissionDenied', 'Unknown argument',
        'unexpected argument', 'not found', 'not cached', 'Module not found', 'Type checking failed',
        'No matching', 'npm package', 'error sending request', 'Connection refused', 'scope',
        'campaign', 'supabase', 'endpoint', 'No such file', 'invalid input', 'not enrolled', 'already has an attempt', 'invalid', 'unauthorized', 'not allowed'];
      const marks = [...new Set(output.match(/(?:TS\d{4}|(?:affinity\.test|dispatch|index|readiness|consent)\.ts:\d+:\d+|\d+ passed|\d+ failed|\d+ filtered out|HTTP [45]\d\d)/g) ?? [])];
      console.log('Sender diagnostics', status, tags.filter(t => output.includes(t)), marks);
    }
    for (const name of names) {
      console.log(output.includes(name) ? 'Collected' : 'Missing', name);
      check(output.includes(name));
    }
    const counts = sql(`SELECT count(*), count(*) FILTER (WHERE state='accepted'),
      count(*) FILTER (WHERE state='failed'), count(*) FILTER (WHERE state='uncertain'),
      count(*) FILTER (WHERE request_key LIKE 'workflow:%'), count(*) FILTER (WHERE request_key LIKE 'confirmation:%')
      FROM public.sms_dispatches WHERE organization_id='${org}'`);
    console.log('Ledger total | accepted | failed | uncertain | workflow | confirmation', counts);
    check(status === 0 && /\b6 passed \| 0 failed\b/.test(output) && !/\b[1-9]\d* (?:ignored|filtered out)/.test(output));
    stage = 'synthetic receipt reconciliation';
    check(counts === '17|11|2|4|5|2');
    check(sql('SELECT count(*) FROM public.sms_dispatches') === '17');
    check(sql("SELECT count(*) FROM private.contact_number_affinities WHERE phone_e164='+12025557777'") === '0');
    console.log('PASS 6 sender cases. Internal alert created no customer binding. Loopback only.');
  } finally { forward.close(); }
}

try { await run(await prepare()); }
catch { console.error('FAIL sender fixture at ' + stage); process.exitCode = 1; }
