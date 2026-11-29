// See README.md in this directory for the local PostgreSQL, PostgREST and Deno fixture.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';

const rest = new URL(process.env.COMMUNICATIONS_TEST_REST_URL);
assert.equal(rest.hostname, '127.0.0.1');
assert.equal(rest.protocol, 'http:');
assert.equal(process.env.PGHOST, '127.0.0.1');
assert.equal(process.env.PGDATABASE, 'agentflow_communications_test');
assert.ok(process.env.PGPORT && process.env.PGUSER);
const secret = process.env.PGRST_JWT_SECRET;
assert.ok(secret?.length >= 32);

function sql(statement) {
  return execFileSync(process.env.PSQL || 'psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1'], {
    input: statement, encoding: 'utf8',
  }).trim();
}

const org = randomUUID(), otherOrg = randomUUID();
function actor(organization) {
  return { id: randomUUID(), organization, session: randomUUID() };
}
const agent = actor(org), colleague = actor(org), outside = actor(otherOrg);
const actors = [agent, colleague, outside];
const mail = 'referral@example.invalid';
const phone = '+12025550106';

function token(user) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = user ? {
    role: 'authenticated', aud: 'authenticated', sub: user.id, session_id: user.session,
    app_metadata: { organization_id: user.organization, role: 'Admin' },
  } : { role: 'service_role' };
  payload.exp = Math.floor(Date.now() / 1000) + 600;
  const encoded = [header, payload].map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.');
  return encoded + '.' + createHmac('sha256', secret).update(encoded).digest('base64url');
}

async function request(user, path, body, expected = 200) {
  const headers = { Authorization: 'Bearer ' + token(user) };
  if (body !== undefined) Object.assign(headers, { 'Content-Type': 'application/json', Prefer: 'return=representation' });
  const response = await fetch(new URL(path, rest), {
    method: body === undefined ? 'GET' : 'POST', headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.text();
  assert.equal(response.status, expected, path + ': ' + result);
  return result ? JSON.parse(result) : null;
}

const rpc = (user, name, args = {}, expected) => request(user, 'rpc/' + name, args, expected);
const status = user => rpc(user, 'get_my_communications_agreement');
const accept = (user, version, expected) => rpc(user, 'accept_communications_agreement', {
  p_expected_actor: user.id, p_expected_organization: user.organization, p_version: version,
}, expected);
const contact = (user, id) => ({ p_org: user.organization, p_contact: id, p_type: 'lead' });
const channels = (user, id) => rpc(user, 'get_contact_communication_channels', contact(user, id));
const optOut = (user, id, channel) => rpc(user, 'record_contact_communication_opt_out', {
  ...contact(user, id), p_channel: channel,
}, 204);
const open = { email: null, sms: null, call: null };
const lead = (user, props = {}) => ({
  user_id: user.id, organization_id: user.organization, first_name: 'Referral', last_name: 'Test',
  email: mail, phone, ...props,
});

async function sheetImport(user) {
  // These are the production service RPCs used by Sheets. The fixture never contacts Google.
  const owner = { p_user: user.id, p_org: user.organization };
  const [connection] = await rpc(null, 'google_sheets_store_connection', {
    ...owner, p_expected_generation: 0, p_google_sub: 'fixture-' + user.id,
    p_google_email: 'sheets@example.invalid', p_scopes: ['openid','email','https://www.googleapis.com/auth/drive.file'],
    p_refresh_token: 'fixture-only',
  });
  assert.equal(connection.outcome, 'connected');
  const [source] = await rpc(null, 'google_sheets_save_source', {
    ...owner, p_source: null, p_expected_version: null, p_payload: {
      spreadsheet_id: 'SYNTHETIC_SHEET_FOR_COMMUNICATIONS', sheet_id: 1, display_name: 'Referrals',
      identity_mode: 'row_position', mapping: { v: 1 }, include_existing: true,
    },
  });
  const sourceId = { p_source: source.source_id };
  const [activation] = await rpc(null, 'google_sheets_activate', {
    ...owner, ...sourceId, p_expected_version: source.config_version,
    p_generation: connection.auth_generation, p_rows: [], p_row_count: 0,
  });
  assert.equal(activation.outcome, 'activated');
  const lease = { p_lease: randomUUID() };
  const [claim] = await rpc(null, 'google_sheets_claim', { ...owner, ...sourceId, ...lease, p_limit: 1 });
  const batch = await rpc(null, 'google_sheets_ingest', {
    ...sourceId, ...lease, p_version: claim.config_version, p_generation: claim.auth_generation,
    p_rows: [{ k: 'pos:2', n: 2, f: 'row-2', lead: {
      first_name: 'Sheet', last_name: 'Referral', phone: '+12025550107', email: 'sheet@example.invalid',
    } }], p_pending: [],
  });
  assert.equal(batch.imported, 1, JSON.stringify(batch));
  return batch.rows[0].lead_id;
}

sql(`
  INSERT INTO public.organizations(id,name,slug)
    VALUES ('${org}','Agreement fixture','${org}'), ('${otherOrg}','Other fixture','${otherOrg}');
  INSERT INTO auth.users(id,email) VALUES ${actors.map(u => `('${u.id}','${u.id}@example.invalid')`).join(',')};
  INSERT INTO public.profiles(id,email,organization_id,role,status,onboarding_complete) VALUES
    ${actors.map(u => `('${u.id}','${u.id}@example.invalid','${u.organization}','Admin','Active',true)`).join(',')}
    ON CONFLICT(id) DO UPDATE SET organization_id=excluded.organization_id,role=excluded.role,
      status=excluded.status,onboarding_complete=true;
  INSERT INTO auth.sessions(id,user_id,created_at) VALUES
    ${actors.map(u => `('${u.session}','${u.id}',now())`).join(',')};
`);

const initial = await status(agent);
assert.equal(initial.accepted, false);
assert.equal(initial.accepted_at, null);
assert.equal(initial.actor_id, agent.id);
assert.equal(initial.organization_id, org);
assert.ok(initial.terms_text.length > 20);
await request(agent, 'leads?select=id&limit=1', undefined, 403);
await accept(agent, 'outdated-client-version', 400);
assert.equal((await status(agent)).accepted, false);
const receipt = await accept(agent, initial.version);
assert.equal(receipt.accepted, true);
assert.ok(Number.isFinite(Date.parse(receipt.accepted_at)));
assert.deepEqual(await accept(agent, initial.version), receipt);
assert.deepEqual(await status(agent), receipt);
await request(agent, 'leads?select=id&limit=1');
for (const user of [colleague, outside]) {
  assert.equal((await status(user)).accepted, false);
  await request(user, 'leads?select=id&limit=1', undefined, 403);
  await accept(user, initial.version);
}
console.log('PASS agreement access, stale terms, exact receipt, retries and independent accounts');

const [manual] = await request(agent, 'leads?select=id', lead(agent), 201);
const sheet = await sheetImport(agent);
assert.deepEqual(await channels(agent, manual.id), open);
assert.deepEqual(await channels(agent, sheet), open);
await optOut(agent, manual.id, 'email');
assert.deepEqual(await channels(colleague, manual.id), { ...open, email: 'email_opt_out' });
const csv = await request(agent, 'leads?select=id', [
  lead(agent, { email: mail.toUpperCase(), phone: '(202) 555-0106' }),
  lead(agent, { email: '', phone: '+12025550108' }),
], 201);
const [tenantLead] = await request(outside, 'leads?select=id', lead(outside), 201);
assert.deepEqual(await channels(agent, csv[0].id), { ...open, email: 'email_opt_out' });
assert.deepEqual(await channels(agent, csv[1].id), { ...open, email: 'missing_destination' });
assert.deepEqual(await channels(outside, tenantLead.id), open);
console.log('PASS manual, CSV batch and Google Sheets ingestion, duplicate destinations, missing email and independent agencies');

await rpc(null, 'sms_record_suppression', {
  p_org: org, p_phone: phone, p_reason: 'stop', p_source: 'fixture-stop-' + randomUUID(),
}, 204);
assert.deepEqual(await channels(colleague, csv[0].id), { ...open, email: 'email_opt_out', sms: 'sms_opt_out' });
await optOut(agent, manual.id, 'call');
assert.deepEqual(await channels(colleague, csv[0].id), { email: 'email_opt_out', sms: 'dnc', call: 'dnc' });
assert.deepEqual(await channels(outside, tenantLead.id), open);
const preference = { ...contact(agent, sheet), p_actor: agent.id, p_destination: 'sheet@example.invalid' };
const issuer = 'prepare_manual_email_unsubscribe';
const link = await rpc(null, issuer, preference);
assert.match(link, /^[0-9a-f-]{36}$/);
assert.equal(await rpc(null, issuer, preference), link);
await rpc(agent, issuer, preference, 403);
assert.equal(sql(`SELECT has_function_privilege('anon','public.prepare_manual_email_unsubscribe(uuid,uuid,uuid,text,text)','EXECUTE')`), 'f');
await rpc(null, 'automation_unsubscribe', { p_token: link }, 204);
assert.deepEqual(await channels(agent, sheet), { ...open, email: 'email_opt_out' });
assert.equal(await rpc(null, issuer, preference), null);
const [reimport] = await request(agent, 'leads?select=id', lead(agent, { email: 'SHEET@EXAMPLE.INVALID' }), 201);
assert.deepEqual(await channels(agent, reimport.id), { email: 'email_opt_out', sms: 'dnc', call: 'dnc' });
await optOut(agent, sheet, 'all');
assert.deepEqual(await channels(agent, sheet), { email: 'email_opt_out', sms: 'dnc', call: 'dnc' });
console.log('PASS provider STOP, manual DNC, email unsubscribe, all-channel opt-out and destination normalization');

// Enroll first, then record the opt-out before a worker picks up the queued message.
const workflow = randomUUID(), start = randomUUID(), message = randomUUID(), task = randomUUID();
const inbox = randomUUID();
sql(`
  UPDATE private.automation_session_cutover SET visibility_cutover_at=installed_at WHERE visibility_cutover_at IS NULL;
  INSERT INTO private.automation_release_controls(organization_id,builder_visible,enrollment_enabled,dispatch_enabled)
    VALUES ('${org}',true,true,true);
  INSERT INTO public.user_email_connections(id,organization_id,user_id,provider,provider_account_email,
      access_token_encrypted,status,scope,last_sync_at)
    VALUES ('${inbox}','${org}','${agent.id}','google','fixture-inbox@example.invalid','local-only','connected',
      'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly',now());
`);
const { revision } = await rpc(agent, 'automation_session_context');
const graph = {
  format: 1, settings: { reentry: 'once', stop_on_reply: true },
  nodes: [
    { id: start, type: 'lead_created', version: 1, config: {} },
    { id: message, type: 'send_email', version: 1, config: { sender_id: inbox, subject: 'Referral', body: 'Hello' } },
    { id: task, type: 'create_task', version: 1, config: {
      title: 'Review referral', task_type: 'Follow Up', due_amount: 5, due_unit: 'minutes',
    } },
  ],
  edges: [{ id: randomUUID(), source: start, target: message }, { id: randomUUID(), source: message, target: task }],
};
await rpc(agent, 'save_automation_draft', {
  p_workflow_id: workflow, p_name: 'Queued opt-out test', p_graph: graph, p_expected_revision: 0, p_session_revision: revision,
});
await rpc(agent, 'publish_automation', {
  p_workflow_id: workflow, p_expected_revision: 1, p_session_revision: revision,
  p_expected_controls: { enrollment_enabled: true, dispatch_enabled: true },
});
const [queuedLead] = await request(agent, 'leads?select=id', lead(agent, {
  assigned_agent_id: agent.id, email: 'queued@example.invalid', phone: '+12025550109', state: 'CA',
}), 201);
await rpc(null, 'automation_process_events_for_org', { p_organization_id: org, p_limit: 25 });
assert.equal(sql(`SELECT status FROM private.automation_runs WHERE contact_id='${queuedLead.id}'`), 'queued');
await optOut(agent, queuedLead.id, 'email');
function runDeno(file, ...args) {
  execFileSync(process.env.DENO || 'deno', [
    'run', '--no-lock', '--node-modules-dir=manual', '--import-map=e2e/automations-local/import-map.json',
    '--allow-read', '--allow-env', '--allow-net=127.0.0.1', 'scripts/tests/communications-agreement/' + file, ...args,
  ], { env: { ...process.env, COMMUNICATIONS_TEST_SERVICE_JWT: token(null) }, stdio: 'inherit' });
}
runDeno('queued-step.ts', org);
assert.equal(sql(`SELECT status FROM private.automation_runs WHERE contact_id='${queuedLead.id}'`), 'completed');
assert.equal(sql(`SELECT status FROM private.automation_steps WHERE node_id='${message}'`), 'skipped');
assert.equal(sql(`SELECT count(*) FROM private.automation_task_receipts WHERE workflow_id='${workflow}' AND node_id='${task}'`), '1');
assert.equal(sql(`SELECT count(*) FROM private.automation_messages WHERE contact_id='${queuedLead.id}'`), '0');
console.log('PASS queued opt-out skips provider handoff, creates the next internal task and completes the run');

// Isolated agency with a configured inbound number and no users, JWT sessions or acceptance receipts.
const unattended = randomUUID();
sql(`
  INSERT INTO public.organizations(id,name,slug) VALUES ('${unattended}','Unattended agency','${unattended}');
  INSERT INTO public.phone_numbers(organization_id,phone_number,status,assignment_type,twilio_sid)
    VALUES ('${unattended}','+12025550110','active','agency','PN00000000000000000000000000000110');
`);
runDeno('signed-stop.ts');
assert.equal(sql(`SELECT reason FROM private.communications_local_sms_restrictions
  WHERE organization_id='${unattended}' AND phone_e164='+12025550111'`), 'stop');
console.log('PASS signed inbound Twilio STOP is recorded in an unattended agency');

const rollback = spawnSync(process.env.PSQL || 'psql', [
  '-Xq', '-1', '-v', 'ON_ERROR_STOP=1', '-f',
  'supabase/migrations/rollback/20261129010200_manual_contact_channels.rollback.sql',
], { encoding: 'utf8' });
assert.notEqual(rollback.status, 0);
assert.match(rollback.stderr, /Keep contact suppression enforcement active/);
assert.equal((await channels(agent, sheet)).email, 'email_opt_out');
console.log('PASS rollback protects existing opt-outs');

sql(`UPDATE public.profiles SET organization_id='${otherOrg}' WHERE id='${colleague.id}'`);
const transferred = await status(colleague);
assert.equal(transferred.organization_id, otherOrg);
assert.equal(transferred.accepted, false);
assert.equal(transferred.refresh_required, true);
await rpc(colleague, 'accept_communications_agreement', {
  p_expected_actor: colleague.id, p_expected_organization: otherOrg, p_version: transferred.version,
});
await request(colleague, 'leads?select=id&limit=1', undefined, 403);
const refreshed = { ...colleague, organization: otherOrg };
assert.equal((await status(refreshed)).refresh_required, false);
await request(refreshed, 'leads?select=id&limit=1');
console.log('PASS agency transfer requires a new agreement and a refreshed agency claim');
