// Install with prepare-quick-call-test-db.mjs. All requests use a fresh loopback gateway and synthetic JWTs.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import postgres from 'postgres';

const target = new URL(process.env.STICKY_TEST_URL);
assert.equal(target.hostname, '127.0.0.1');
assert.equal(target.pathname, '/quick_call_candidate');
assert.equal(target.search, '');
const db = postgres(target.href, { max: 1, onnotice() {} });
const gatewayUrl = new URL(target);
gatewayUrl.username = 'authenticator';
gatewayUrl.password = '';
const port = Number(process.env.QUICK_CALL_TEST_REST_PORT || 55474);
const origin = new URL('http://127.0.0.1:' + port);
const secret = randomBytes(40).toString('hex');
const gateway = spawn(process.env.STICKY_POSTGREST || 'postgrest', [], {
  env: {
    PATH: process.env.PATH, PGRST_DB_URI: gatewayUrl.href, PGRST_DB_SCHEMAS: 'public',
    PGRST_DB_ANON_ROLE: 'anon', PGRST_SERVER_HOST: '127.0.0.1', PGRST_SERVER_PORT: String(port),
    PGRST_JWT_SECRET: secret,
    // A complete scalar JSON result must survive even when PostgREST caps row-returning endpoints.
    PGRST_DB_MAX_ROWS: '5',
  },
  stdio: ['ignore', 'ignore', 'pipe'],
});
let gatewayError, diagnostics = '';
gateway.on('error', error => { gatewayError = error; });
gateway.stderr.on('data', chunk => { diagnostics = (diagnostics + chunk).slice(-2000); });

const org = randomUUID(), otherOrg = randomUUID();
function profile(role, organization, upline) {
  const id = randomUUID();
  const label = id.replaceAll('-', '_');
  return { id, role, organization, upline, path: upline ? upline.path + '.' + label : label };
}
const admin = profile('Admin', org);
const leader = profile('Team Leader', org, admin);
const agent = profile('Agent', org, leader);
const peer = profile('Agent', org, admin);
const outside = profile('Agent', otherOrg);

function jwt(actor) {
  const payload = { sub: actor.id, role: 'authenticated', aud: 'authenticated',
    exp: Math.floor(Date.now() / 1000) + 600,
    app_metadata: { organization_id: actor.organization, role: actor.role } };
  const data = [{ alg: 'HS256', typ: 'JWT' }, payload]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.');
  return data + '.' + createHmac('sha256', secret).update(data).digest('base64url');
}
async function rpc(actor, name, body, expectedStatus = 200) {
  const response = await fetch(new URL('/rpc/' + name, origin), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(actor && { Authorization: 'Bearer ' + jwt(actor) }) },
    body: JSON.stringify(body),
  });
  const result = await response.text();
  assert.equal(response.status, expectedStatus, name + ': ' + result);
  return result ? JSON.parse(result) : null;
}
const endpoint = 'quick_call_visible_phone_matches';
const query = (user, phone, organization = user.organization) => rpc(user, endpoint, { p_phone: phone, p_organization_id: organization });
const ids = rows => rows.map(row => row.id).sort();

try {
  for (let i = 0; i < 100; i++) {
    if (gatewayError) throw gatewayError;
    assert.equal(gateway.exitCode, null, diagnostics);
    if ((await fetch(origin).catch(() => null))?.ok) break;
    if (i === 99) throw new Error('Local PostgREST did not start: ' + diagnostics);
    await delay(50);
  }

  const [acl] = await db`select p.prosecdef as definer,
    has_schema_privilege('authenticated','private','USAGE') as private_access,
    has_function_privilege('authenticated','private.phone_digits_e164ish(text)','EXECUTE') as normalize,
    has_function_privilege('authenticated',p.oid,'EXECUTE') as agent_execute,
    has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
    has_function_privilege('service_role',p.oid,'EXECUTE') as service_execute,
    (select rolbypassrls or rolsuper from pg_roles where rolname='authenticated') as bypass
    from pg_proc p where p.oid='public.quick_call_visible_phone_matches(text,uuid,text)'::regprocedure`;
  assert.deepEqual(acl, { definer: false, private_access: false, normalize: true,
    agent_execute: true, anon_execute: false, service_execute: false, bypass: false });

  const rows = [];
  const phone = '2025550101';
  // Fixture creation alone uses the owner. The actor reads below go over HTTP.
  await db.begin(async sql => {
    await sql`set local session_replication_role = replica`;
    for (const id of [org, otherOrg]) {
      await sql`insert into public.organizations(id, name, slug) values (${id}, 'Quick Call fixture', ${id})`;
    }
    for (const user of [admin, leader, agent, peer, outside]) {
      const email = user.id + '@example.invalid';
      await sql`insert into auth.users(id, email) values (${user.id}, ${email})`;
      await sql`insert into public.profiles(id, email, organization_id, role, status, upline_id, hierarchy_path)
        values (${user.id},${email},${user.organization},${user.role},'Active',${user.upline?.id ?? null},${user.path}::public.ltree)`;
    }
    for (const user of [agent, peer, outside]) {
      for (const [type, storedPhone] of [['lead','(202) 555-0101'], ['client','+1 202.555.0101'], ['recruit','1-202-555-0101']]) {
        const id = randomUUID();
        rows.push({ id, user, type });
        const contact = { id, first_name: 'Test', last_name: type, organization_id: user.organization,
          assigned_agent_id: user.id, phone: storedPhone };
        if (type === 'lead') contact.user_id = user.id;
        await sql`insert into ${sql('public.' + type + 's')} ${sql(contact)}`;
      }
    }
  });
  const args = { p_organization_id: org, p_phone: phone };
  await rpc(null, endpoint, args, 401);
  await rpc(agent, endpoint, args, 403); // communications agreement pre-request hook
  for (const user of [agent, leader, admin]) {
    const status = await rpc(user, 'get_my_communications_agreement', {});
    await rpc(user, 'accept_communications_agreement', {
      p_expected_actor: user.id, p_expected_organization: user.organization, p_version: status.version,
    });
  }

  const own = rows.filter(row => row.user === agent);
  for (const input of ['+12025550101', '202-555-0101', '(202) 555.0101']) {
    const matches = await query(agent, input);
    assert.deepEqual(ids(matches), ids(own));
    for (const match of matches) {
      assert.deepEqual(Object.keys(match).sort(), ['first_name','id','last_name','phone','type']);
      assert.equal(match.type, own.find(row => row.id === match.id).type);
    }
  }
  assert.deepEqual(ids(await query(leader, phone)), ids(own)); // downline visible, manager's peer excluded
  assert.deepEqual(ids(await query(admin, phone)), ids(rows.filter(row => row.user.organization === org)));
  assert.deepEqual(await query(agent, '+12025550199'), []);
  assert.equal(await query(agent, phone, otherOrg), null);
  assert.equal(await query(agent, 'unfinished'), null);
  assert.deepEqual(ids(await rpc(agent, endpoint, { p_phone: '', p_organization_id: org, p_search: 'Tes' })), ids(own));

  // Compare each exact identity against the existing Contacts grid's mine scope.
  for (const row of own) {
    const grid = await rpc(agent, 'search_contacts_' + row.type + 's', {
      p_filters: { scope: 'mine', assigned_agent_ids: [agent.id] },
    });
    assert.deepEqual(ids(grid.rows), [row.id]);
  }

  for (const importer of [agent, peer]) {
    await db`insert into public.leads(organization_id,first_name,phone,imported_by_user_id)
      values (${org},'Unassigned','202-555-0108',${importer.id})`;
  }
  await db`insert into public.role_permissions(organization_id,role,permissions)
    values (${org},'Agent',${db.json({ contacts: { 'contacts.leads.view_unassigned': true } })})
    on conflict(organization_id, role) do update set permissions=excluded.permissions`;
  const unassigned = await rpc(agent, 'search_contacts_leads', { p_filters: { scope: 'unassigned' } });
  assert.equal(unassigned.rows.length, 1);
  assert.deepEqual(ids(await query(agent, '1 (202) 555-0108')), ids(unassigned.rows));
  // Reproduce the original authorization rejection, then submit a resolved client
  // through the real authorization, admission and disposition writers on loopback.
  const clientOnly = randomUUID(), hidden = randomUUID(), call = randomUUID(), disposition = randomUUID();
  const destination = '+12025550111';
  const identity = 'quick_' + agent.id.replaceAll('-', '');
  await db`insert into public.clients(id,organization_id,first_name,phone,assigned_agent_id) values
    (${clientOnly},${org},'Client only','(202) 555-0111',${agent.id}),
    (${hidden},${org},'Private client','202.555.0112',${peer.id})`;
  await db`update public.profiles set twilio_client_identity=${identity} where id=${agent.id}`;
  const [number] = await db`insert into public.phone_numbers(organization_id,phone_number,status,assignment_type,is_default)
    select ${org},n,'active','agency',true from
      (select '+13125550'||to_char(i,'FM000') n from generate_series(100,199) i) numbers
    where not exists (select from public.phone_numbers where phone_number=n)
    order by n limit 1 returning id,phone_number`;
  await db`insert into private.contact_number_reconciliation(organization_id,complete) values (${org},true)`;
  await db`select public.set_contact_number_modes(${org},'enforced','off')`;
  await db`insert into public.dispositions(id,organization_id,name,affinity_class) values
    (${disposition},${org},'Synthetic no answer','excluded')`;
  assert.deepEqual(await query(agent, '+12025550112'), []);
  const denied = await rpc(agent, 'authorize_contact_call', {
    p_call: randomUUID(), p_phone: '+12025550112', p_contact: null, p_type: null, p_unsaved: true,
    p_candidate: number.phone_number,
  }, 403);
  assert.equal(denied.message, 'affinity_select_contact');

  const matches = await query(agent, destination);
  assert.deepEqual(ids(matches), [clientOnly]);
  const [client] = matches;
  const authorization = await rpc(agent, 'authorize_contact_call', {
    p_call: call, p_contact: client.id, p_type: client.type, p_phone: destination, p_candidate: number.phone_number,
  });
  assert.equal(authorization.enabled, true);
  assert.equal(authorization.number_id, number.id);
  assert.equal(authorization.number, number.phone_number);

  const insert = await fetch(new URL('/calls', origin), {
    method: 'POST', headers: { Authorization: 'Bearer ' + jwt(agent), 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: call, attempt_id: call, organization_id: org, agent_id: agent.id,
      contact_id: client.id, contact_type: client.type, contact_phone: destination,
      caller_id_used: authorization.number, direction: 'outbound', status: 'ringing' }),
  });
  assert.equal(insert.status, 201, await insert.text());
  await db.begin(async sql => {
    await sql`set local role service_role`;
    await sql`select set_config('request.jwt.claims','{"role":"service_role"}',true)`;
    const parentSid = 'CA' + randomUUID().replaceAll('-', '');
    const [receipt] = await sql`select public.admit_twilio_outbound(
      ${call},${identity},${destination},${authorization.number},${parentSid}) as result`;
    assert.equal(receipt.result.admitted, true);
    await sql`update public.calls set status='completed' where id=${call}`;
  });
  const saved = await rpc(agent, 'save_disposition_with_booking', {
    p_appointment: null, p_input: { p_campaign_lead_id: null, p_call_id: call, p_operation_id: call,
      p_disposition_id: disposition, p_action: 'disposition', p_notes: '', p_release_lock: false },
  });
  assert.equal(saved.call_id, call);
  assert.equal(saved.contact_id, client.id);
  assert.equal(saved.contact_type, 'client');
  const [persisted] = await db`select contact_id,contact_type,caller_id_used,disposition_id,status from public.calls where id=${call}`;
  assert.deepEqual(persisted, { contact_id: clientOnly, contact_type: 'client', caller_id_used: number.phone_number,
    disposition_id: disposition, status: 'completed' });

  await db`update public.role_permissions set permissions=${db.json({ p: [{ name: 'Contacts', agent: false }] })}
    where organization_id=${org} and role='Agent'`;
  assert.equal(await query(agent, phone), null); // inaccessible page is never interpreted as no match
  console.log('Passed authenticated PostgREST visibility, Contacts parity and ACLs, hidden-client denial, and resolved-client authorization, admission and disposition');
} finally {
  gateway.kill();
  await db.end();
}
