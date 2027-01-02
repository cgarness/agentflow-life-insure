// Launched by item06-run.sh with isolated users over a private pipe.
// The same live PostgREST process and the same two agencies span both migrations.
import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { spawnSync } from 'node:child_process';
import { localClient, ok, proveFactor } from './item06-trusted-browser.mjs';

const reader = createInterface({ input: process.stdin });
const lines = reader[Symbol.asyncIterator]();
const { api, ids } = JSON.parse((await lines.next()).value);
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(api)) throw new Error('Local PostgREST required');
let client = localClient(process.env.ITEM06_LOCAL_AUTH);
const status = 'rpc/get_my_account_verification';
const agreement = 'rpc/get_my_communications_agreement';
const accept = 'rpc/accept_communications_agreement';
const ownerRead = 'rpc/item06_owner_read';
const rows = 'item06_rows';
const profile = 'profiles?select=id';
const say = label => console.log('PASS',label);
const token = async () => ok(await client.getSession(), 'current login').session.access_token;

async function checkpoint(name) {
  console.log(name);
  assert.equal((await lines.next()).value, 'continue');
}

async function call(resource, expected, data = resource.startsWith('rpc/') ? {} : null) {
  const res = await fetch(api + '/' + resource, {
    method: data ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined, redirect: 'error', signal: AbortSignal.timeout(5000),
  });
  if (res.status !== expected) {
    const code = await res.json().then(v => String(v.code || '')).catch(()=>'');
    throw new Error(resource+' expected '+expected+', got '+res.status+' '+(/^[A-Z0-9_]{1,32}$/.test(code)? code : ''));
  }
  if (expected !== 200) { await res.body?.cancel(); return; }
  return res.json();
}

async function login(role, expected) {
  const [email,password,id] = ids[role];
  assert.ok(email.endsWith('@example.invalid'));
  ok(await client.signInWithPassword({email,password}), 'local sign-in');
  const state = await call(status,200);
  assert.ok(state.actor_id===id && state.active && state.owner===(role==='owner'));
  assert.equal(state.step,expected);
  assert.deepEqual(Object.keys(state).sort(),['active','actor_id','owner','step']);
}

async function edge(expected) {
  // Test the real shared authorization helper against the actual caller-scoped RPC.
  const result = spawnSync('deno', [
    'eval','--no-config','--no-lock','--cached-only',
    `import {communicationsAgreementDenial} from './supabase/functions/_shared/communicationsAgreement.ts';
    const data=JSON.parse(await new Response(Deno.stdin.readable).text());
    const refusal = await communicationsAgreementDenial(
      new Request('http://127.0.0.1/',{headers:{Authorization:'Bearer '+data.access}}),{},
      {url:data.api,anonKey:'disposable',fetch:(_,o)=>fetch(data.api+'/rpc/get_my_communications_agreement',o)});
    console.log(refusal?.status ?? 200);`],
    {input: JSON.stringify({api,access:await token()}), encoding:'utf8', timeout:12000});
  assert.equal(result.status,0,'Deno agreement helper failed');
  assert.equal(Number(result.stdout.trim()),expected,'Edge agreement decision');
}

async function normal(role) {
  await call(profile,403);
  const current=await call(agreement,200);
  assert.ok(current.actor_id===ids[role][2] && !current.accepted && !current.refresh_required);
  const organization_id=current.organization_id;
  const response=await call(accept,200,{p_version:current.version,p_expected_actor:current.actor_id,
    p_expected_organization:organization_id});
  assert.equal(response.accepted,true);
  assert.ok((await call(profile,200)).map(x=>x.id).join()===ids[role][2]);
  const before=await call(rows,200);
  assert.ok(before.length && before.every(x=>x.organization_id===organization_id));
  await call(rows,201,{organization_id});
  assert.equal((await call(rows,200)).length,before.length+1);
  assert.equal(await call(ownerRead,200),role==='owner');
  await edge(200);
  say(role + ' first agreement, own profile, allowed tenant operations and RPC scope');
  return organization_id;
}

await login('owner','setup');
await call(profile,403);
const primary=ok(await client.mfa.enroll({factorType:'totp',friendlyName:'Primary'}),'primary');
await proveFactor(client,primary);
assert.equal((await call(status,200)).step,'ready');
await checkpoint('one');
const backup=ok(await client.mfa.enroll({factorType:'totp',friendlyName:'Backup'}),'backup');
await proveFactor(client,backup);
await checkpoint('two');
ok(await client.signOut(), "owner setup sign out");
client = localClient(process.env.ITEM06_LOCAL_AUTH);
await login('owner','challenge');
for(const route of [agreement,ownerRead,rows,profile]) await call(route,401);
await call(accept,401,{p_version:'test',p_expected_actor:ids.owner[2],p_expected_organization:null});
await call(rows,401,{organization_id:null});
await edge(401);
say('unverified owner receives 401 before agreement, reads, writes, definer RPC and Edge action');
// Wait for the next code interval on a reused disposable factor.
await new Promise(resolve=>setTimeout(resolve,30500-Date.now()%30000));
await proveFactor(client,primary);
assert.equal((await call(status,200)).step,'ready');
await edge(403);
const ownerOrg=await normal('owner');
ok(await client.refreshSession(),'refresh');
assert.equal((await call(status,200)).step,'ready');
ok(await client.signOut(),'sign out');
await login('owner','challenge');
await call(rows,401);
await edge(401);
await proveFactor(client,backup);
assert.equal(await call(ownerRead,200),true);
await edge(200);
say('new login requires verification even with agreement accepted, independent backup restores access');
client = localClient(process.env.ITEM06_LOCAL_AUTH);
await login('owner','challenge');
client = localClient(process.env.ITEM06_LOCAL_AUTH);
for(const role of ['admin','leader','agent']){
  await login(role,'ready');
  const other=await normal(role);
  assert.ok(other!==ownerOrg);
  await call(rows,403,{organization_id:ownerOrg});
  client = localClient(process.env.ITEM06_LOCAL_AUTH);
}
say('two agency boundaries, no additional MFA for three agency roles');
reader.close();
