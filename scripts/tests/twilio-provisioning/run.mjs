// Requires Node 24, postgrest on PATH, a disposable empty PG17 on the fixed
// loopback address below with pg_net, pgcrypto and supabase_vault, and an
// outbound deny rule for every process (PG may only reach 127.0.0.1:55438).
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import postgres from 'postgres';
import { base, rest, serve, sign } from './provider.mjs';

const url = 'postgres://postgres@127.0.0.1:55437/postgres';
const read = path => readFile(new URL('../../../supabase/' + path, import.meta.url), 'utf8');
const version = '20261213174637_twilio_provisioning_guard';
const db = postgres(url, { max: 1, ssl: false, onnotice() {}, connect_timeout: 3 });
const secret = randomBytes(32).toString('hex');
const native = globalThis.fetch;
let gateway, api, phase = 'preflight';
function pass(name) { console.log('PASS', name); }
async function until(probe, reason, limit = 5000) {
  const end = Date.now() + limit;
  while (Date.now() < end) {
    if (await probe()) return;
    await delay(25);
  }
  throw new Error(reason);
}
async function agency(name, prepare = async () => {}, request = randomUUID()) {
  const slug = 'synthetic-' + request;
  return db.begin(async tx => {
    await tx`set local role authenticated`;
    const [{ receipt }] = await tx`select public.provision_first_agency_admin(
      ${request}::uuid,1,${name},${slug},'Demo','Admin',${slug + '@example.invalid'}) as receipt`;
    assert.equal(receipt.state, 'committed');
    await tx`reset role`;
    await prepare(receipt.organization_id, tx);
    return receipt.organization_id;
  });
}
async function state(id) {
  const [row] = await db`select o.twilio_subaccount_status status, o.twilio_subaccount_sid sid,
      o.twilio_provisioned_at is not null as provisioned,
      o.twilio_subaccount_auth_token_vault_key = 'twilio_subaccount_token_' || o.id::text as key_ok,
      op.attempt_id, op.provider_sid, op.failure_code, op.completed_at is not null as completed,
      op.consumed_at is not null as consumed, op.proof_digest is null as cleared,
      (select count(*)::int from vault.secrets where name='twilio_subaccount_token_'||o.id::text) as secrets
    from public.organizations o left join private.twilio_provisioning_operations op
      on o.id=op.organization_id where o.id=${id}`;
  return row;
}
async function active(id, name) {
  const row = await state(id);
  assert(row?.completed && row.provisioned && row.key_ok && row.cleared);
  assert.equal(row.status, 'active');
  assert.equal(row.secrets, 1);
  assert(row.sid && row.sid === row.provider_sid && row.attempt_id);
  assert.equal(api.counts.get(name), 1);
  const [{ matches }] = await db`select public.get_twilio_subaccount_token(${id})=${api.tokens.get(name)} as matches`;
  assert(matches, 'Vault readback must return the provider value');
}
async function waitDispatch(id, expected, limit) {
  await until(() => api.dispatches.has(id), 'missing dispatch response', limit);
  assert.equal(api.dispatches.get(id).status, expected);
}
async function oldPermissions() {
  return db`select c.oid, c.relacl::text, c.relrowsecurity from pg_class c
    where c.relnamespace in ('private'::regnamespace, 'public'::regnamespace)
    and c.relkind='r' and c.relname not in ('twilio_provisioning_gate','twilio_provisioning_operations')
    union all select p.oid,p.proacl::text,p.prosecdef from pg_proc p
    where p.proname in ('handle_new_organization_provisioning','get_twilio_subaccount_token',
      'provision_first_agency_admin') order by 1`;
}
async function setup() {
  console.log('LOCAL ONLY', url);
  assert(!url.includes('jncvvsvckxhqgqvkppmj'));
  const [r] = await db`select host(inet_server_addr()) as host, inet_server_port() port, current_database() as name,
      (select count(*)::int from pg_class c join pg_namespace n on c.relnamespace=n.oid
        where n.nspname in ('private','public','auth') and c.relkind in ('r','p','f','v','m')) relations,
      (select count(*)::int from pg_extension where extname in ('pg_net','supabase_vault','pgcrypto')) extensions`;
  assert.deepEqual({ ...r }, { host: '127.0.0.1', port: 55437, name: 'postgres', relations: 0, extensions: 3 });
  pass('empty isolated database, synthetic records only');
  phase = 'bootstrap';
  await db.unsafe(`
    create role anon; create role authenticated; create role supabase_auth_admin;
    create role service_role bypassrls; create schema private;
    revoke all on schema private from public;
  `);
  const baseline = await read('migrations/20260806000000_baseline_production_schema.sql');
  function section(start, end) {
    const i = baseline.indexOf(start), j = baseline.indexOf(end, i);
    assert(i >= 0 && j > i);
    return baseline.slice(i, j + end.length);
  }
  for (const name of ['"public"."organizations"', '"public"."provisioning_errors"', '"private"."twilio_provisioning_config"']) {
    await db.unsafe(section('CREATE TABLE IF NOT EXISTS ' + name + ' (', '\n);'));
  }
  for (const fn of ['get_twilio_subaccount_token','handle_new_organization_provisioning']) {
    await db.unsafe(section('CREATE OR REPLACE FUNCTION "public"."' + fn + '"(', '\n$$;'));
  }
  await db.unsafe(section('CREATE OR REPLACE TRIGGER "on_organization_created_provision_twilio"', ';'));
  await db.unsafe(`
    alter table public.organizations add primary key (id), add unique(twilio_subaccount_sid);
    alter table private.twilio_provisioning_config add primary key(id);
    alter table public.organizations enable row level security;
    alter table public.provisioning_errors enable row level security;
    revoke all on function public.get_twilio_subaccount_token(uuid) from public;
    grant execute on function public.get_twilio_subaccount_token(uuid) to service_role;
    grant execute on function public.handle_new_organization_provisioning() to authenticated,anon,service_role;
  `);
  const fixture = (await read('tests/twilio_provisioning_guard.sql')).split('-- APPLY SEC-02 HERE');
  assert.equal(fixture.length, 2);
  await db.unsafe(fixture[0]);
  await db.unsafe(await read('migrations/20261212031911_first_agency_admin.sql'));
  await db.unsafe(fixture[1]);
  await db.unsafe('grant select on public.profiles, public.organizations to service_role; grant update(twilio_client_identity,updated_at) on public.profiles to service_role');
  const [owner] = await db`select id,organization_id as org from public.profiles where is_super_admin`;
  const [linked] = await db`select * from public.organizations where id=${owner.org}`;
  assert(linked?.twilio_subaccount_sid);
  return { owner, linked };
}
async function main() {
  const { owner, linked } = await setup();
  phase = 'legacy setup';
  const manual = await agency('Synthetic recovery');
  const admin = { id: randomUUID(), org: manual };
  await db`insert into public.profiles(id,organization_id,role,status,is_super_admin)
    values(${admin.id},${manual},'Admin','Active',false)`;
  const before = await oldPermissions();
  phase = 'migration';
  await db.unsafe(await read('migrations/' + version + '.sql'));
  assert.deepEqual(await oldPermissions(), before);
  const funcs = await db`select p.proname,has_function_privilege('authenticated',p.oid,'execute') a,
    has_function_privilege('anon',p.oid,'execute') b,has_function_privilege('service_role',p.oid,'execute') s
    from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
    ('consume_twilio_dispatch','claim_twilio_provisioning','record_twilio_provisioning_sid',
      'finish_twilio_provisioning','hold_twilio_provisioning')`;
  assert.equal(funcs.length, 5);
  assert(funcs.every(f => !f.a && !f.b && f.s));
  const tables = await db`select relrowsecurity as rls,has_table_privilege('anon',oid,'select') a,
    has_table_privilege('authenticated',oid,'update') b,has_table_privilege('service_role',oid,'select') s
    from pg_class where relnamespace='private'::regnamespace and relname in
    ('twilio_provisioning_gate','twilio_provisioning_operations')`;
  assert.equal(tables.length, 2);
  assert(tables.every(t => t.rls && !t.a && !t.b && !t.s));
  pass('five service-only functions, two private RLS tables and unchanged existing grants');
  phase = 'postgrest';
  gateway = spawn('postgrest', [], { env: {
    PATH: process.env.PATH, PGRST_DB_URI: url, PGRST_SERVER_HOST: '127.0.0.1',
    PGRST_SERVER_PORT: '55439', PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon',
    PGRST_JWT_SECRET: secret, PGRST_LOG_LEVEL: 'error', PGRST_DB_POOL: '14',
  }, stdio: 'ignore' });
  gateway.on('error', () => { process.exitCode = 1; });
  await until(async () => (await native(rest + '/').catch(() => null))?.ok, 'PostgREST failed to start');
  for (const role of ['anon','authenticated']) {
    const response = await native(rest + '/rpc/claim_twilio_provisioning', {
      method: 'POST', headers: { Authorization: 'Bearer ' + sign(secret,{role}), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_org_id: manual }),
    });
    assert([401,403,404].includes(response.status), 'client RPC must be inaccessible');
    await response.body?.cancel();
  }
  assert(!(await state(manual)).attempt_id);
  pass('direct anonymous and authenticated PostgREST claims denied');
  api = await serve(secret, owner, admin);
  await db`insert into private.twilio_provisioning_config(id,supabase_url,service_role_key)
    values(1,${base},'<synthetic-unusable-value>')`;
  phase = 'denial';
  assert.equal((await api.worker(manual, false)).status, 401);
  assert.equal((await api.retry(manual, false)).status, 403);
  assert.equal((await api.worker(manual)).status, 503);
  assert.equal((await api.phone()).status, 503);
  assert.equal(api.calls(), 0);
  await db`update private.twilio_provisioning_gate set enabled=true,destination=${base} where singleton`;
  pass('paused by default, invalid worker auth, ordinary Admin denied, pending phone 503');
  phase = 'auto';
  const request = randomUUID();
  const name = 'Synthetic Auto ' + 'A'.repeat(55);
  const auto = await agency(name, async (id, tx) => {
    const [proof] = await tx`select count(*)::int n from net.http_request_queue
      where url=${base + '/functions/v1/dispatch-twilio-provisioning'}
      and (headers->>'Authorization') ~ '^Bearer [a-f0-9]{64}$'
      and (convert_from(body,'UTF8')::jsonb->>'organization_id')=${id}`;
    assert.equal(proof.n, 1);
    assert.equal(api.calls(), 0);
  }, request);
  await waitDispatch(auto, 204);
  await active(auto, name.slice(0, 64));
  assert((await state(auto)).consumed);
  assert.equal(await agency(name, undefined, request), auto);
  assert.equal((await api.retry(auto)).status, 200);
  assert.equal((await api.worker(auto)).status, 200);
  assert.equal(api.calls(), 1);
  pass('SEC-02 transaction → insert trigger → pg_net → dispatcher → worker → single provider POST → encrypted Vault + link, wizard replay');
  phase = 'recovery';
  const all = await Promise.all(Array.from({length: 8}, () => api.retry(manual)));
  assert(all.some(r => r.status === 200) && all.every(r => [200,409].includes(r.status)));
  await active(manual, 'Synthetic recovery');
  const response = await api.phone();
  assert.equal(response.status, 200);
  const token = (await response.json()).token;
  assert(typeof token === 'string' && token.split('.').length === 3);
  assert((await db`select twilio_client_identity is not null as ok from public.profiles where id=${admin.id}`)[0].ok);
  pass('eight concurrent owner retries, one creation, signed-in synthetic Admin phone 503 → 200 + persisted identity');
  phase = 'dispatch proof';
  const capture = async id => api.modes.set(id, 'capture');
  const locked = await agency('Synthetic Proof', capture);
  const other = await agency('Synthetic Expiry', capture);
  await until(() => api.dispatches.has(locked) && api.dispatches.has(other), 'proof capture failed');
  const proof = api.dispatches.get(locked).captured;
  assert.equal((await api.replay(other, proof)).status, 401);
  await db`update private.twilio_provisioning_operations set expires_at=now()-interval '1 minute' where organization_id=${other}`;
  assert.equal((await api.replay(other, api.dispatches.get(other).captured)).status, 401);
  assert.equal((await api.replay(locked, 'Bearer ' + '0'.repeat(64))).status, 401);
  assert.equal(api.calls(), 2);
  api.modes.set('Synthetic Proof','delayed');
  const pending = api.replay(locked, proof);
  await until(() => api.counts.has('Synthetic Proof'), 'did not reach simulated provider');
  assert.equal((await api.replay(locked, proof)).status, 401);
  assert.equal((await api.retry(locked)).status, 409);
  assert.equal((await pending).status, 204);
  await active(locked, 'Synthetic Proof');
  pass('wrong, expired, cross-organization and repeated proof denied, manual retry during automatic creation blocked');
  phase = 'eligibility';
  const fixtures = await db`insert into public.organizations(name) values('No receipt') returning id`;
  await waitDispatch(fixtures[0].id,401);
  assert.equal((await api.retry(fixtures[0].id)).status,409);
  const orphan = await agency('Orphan', async (id, tx) => {
    await tx`select vault.create_secret(${randomUUID()},'twilio_subaccount_token_'||${id}::text)`;
  });
  await waitDispatch(orphan,409);
  assert.equal((await state(orphan)).secrets,1);
  const existing = await agency('Existing error', async (id, tx) => {
    await tx`insert into public.provisioning_errors(organization_id,attempt_number,error_message) values (${id},1,'synthetic')`;
  });
  await waitDispatch(existing,409);
  assert.equal(api.calls(),3);
  pass('no first-agency receipt, orphan Vault name and pre-existing error block creation');
  phase = 'races';
  const delayed = 'Synthetic competing link';
  api.modes.set(delayed,'delayed');
  const changed = await agency(delayed);
  await until(() => api.counts.has(delayed), 'missing competing link request');
  const prior = 'AC' + randomBytes(16).toString('hex');
  await db`update public.organizations set twilio_subaccount_sid=${prior},twilio_subaccount_status='active'
    where id=${changed}`;
  await waitDispatch(changed,503);
  const preserved = await state(changed);
  assert(preserved.sid===prior && preserved.status==='active' && !preserved.completed && preserved.secrets===0);
  assert.equal((await api.retry(changed)).status,200);
  assert.equal(api.counts.get(delayed),1);
  pass('a competing link during provider latency is never overwritten');
  const dropped = randomUUID();
  await assert.rejects(agency('Cancelled synthetic agency', async () => {
    throw new Error('intentional rollback');
  },dropped),/intentional rollback/);
  assert.equal((await db`select count(*)::int n from public.organizations where name='Cancelled synthetic agency'`)[0].n,0);
  await db`update private.twilio_provisioning_config set supabase_url=${base + '/unapproved'} where id=1`;
  const mismatch = await agency('Unpinned synthetic destination');
  await db`update private.twilio_provisioning_config set supabase_url=${base} where id=1`;
  assert(!api.dispatches.has(mismatch) && !(await state(mismatch)).attempt_id);
  pass('mismatched destination and rolled back insert cause no automatic submission');
  phase = 'fault setup';
  await db.unsafe(`
    create function private.synthetic_fault() returns trigger language plpgsql as $$
    begin
      if tg_table_schema='vault' then
        if exists(select from public.organizations o where o.name='Fault vault'
          and new.name='twilio_subaccount_token_'||o.id::text) then raise exception 'injected vault fault'; end if;
      elsif tg_table_name='organizations' then
        if new.name='Fault save' and new.twilio_subaccount_status='active' then raise exception 'injected save fault'; end if;
      elsif tg_table_name='twilio_provisioning_operations' then
        if new.provider_sid is not null and exists(select from public.organizations o
          where o.id=new.organization_id and o.name='Fault receipt') then raise exception 'injected receipt fault'; end if;
      end if;
      return new;
    end $$;
    create trigger synthetic_fault before insert on vault.secrets for each row execute function private.synthetic_fault();
    create trigger synthetic_fault before update on public.organizations for each row execute function private.synthetic_fault();
    create trigger synthetic_fault before update on private.twilio_provisioning_operations for each row execute function private.synthetic_fault();
  `);
  for (const mode of ['vault', 'save', 'receipt', 'invalid', 'incomplete', 'wrong-parent', 'error', 'lost', 'timeout']) {
    phase = 'fault ' + mode;
    const name = 'Fault ' + mode;
    api.modes.set(name, mode);
    const id = await agency(name);
    await waitDispatch(id, 502, 15000);
    const held = await state(id);
    assert(held.attempt_id && held.failure_code && !held.sid && !held.completed && !held.secrets);
    assert.equal(held.status, 'pending_manual');
    assert.equal(!!held.provider_sid, ['incomplete','vault','save'].includes(mode));
    assert.equal((await api.retry(id)).status,409);
    assert.equal((await api.worker(id)).status,409);
    assert.equal(api.counts.get(name),1);
    pass(mode + ' failure → durable hold, no partial link and no second provider request');
  }
  phase = 'lost database responses';
  api.modes.set('Lost claim', 'lost-claim');
  const lost = await agency('Lost claim');
  await waitDispatch(lost,503);
  assert.equal((await api.retry(lost)).status,409);
  assert(!api.counts.has('Lost claim') && (await state(lost)).attempt_id);
  const saved = await agency('Lost finish', async id => api.modes.set(id,'lost-finish'));
  await waitDispatch(saved,503);
  assert.equal(api.losses(),2);
  await active(saved,'Lost finish');
  assert.equal((await api.retry(saved)).status,200);
  assert.equal(api.counts.get('Lost finish'),1);
  pass('lost commit responses before and after provider creation preserve claim and final state');
  phase = 'pause';
  await db.unsafe(await read('migrations/rollback/' + version + '.rollback.sql'));
  const paused = await agency('After pause');
  assert.equal((await api.retry(paused)).status,503);
  assert(!(await state(paused)).attempt_id && !api.dispatches.has(paused));
  assert.deepEqual((await db`select * from public.organizations where id=${owner.org}`)[0],linked);
  await active(auto,name.slice(0,64));
  assert.equal((await db`select count(*)::int n from public.profiles where is_super_admin`)[0].n,1);
  assert.equal((await db`select count(*)::int n from public.provisioning_errors`)[0].n,1);
  assert(!api.counts.has('Cancelled synthetic agency') && !api.counts.has('Unpinned synthetic destination'));
  assert.equal(api.issues.length,0);
  assert([...api.counts.values()].every(n => n===1));
  pass('containment keeps links, no unapproved routes or secret echoes, no new public error payloads, sole owner preserved');
}
try { await main(); } catch (err) {
  console.error('FAILED',phase,err.code || err.name,err.code === 'ERR_ASSERTION' ? err.message : '',
    err.stack?.split('\n').filter(s => s.includes('/run.mjs:')).join('\n'));
  process.exitCode = 1;
} finally {
  await api?.close();
  gateway?.kill();
  await db.end({timeout:2});
}
