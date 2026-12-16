// Use the disposable database built by prepare-quick-call-test-db.mjs. Everything is rolled back.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const target = new URL(process.env.STICKY_TEST_URL);
assert.equal(target.hostname, "127.0.0.1");
assert.equal(target.pathname, "/quick_call_candidate");
assert.equal(target.search, "");
const db = postgres(target.href, { max: 1, onnotice() {} });
const load = path => readFileSync(new URL("../../supabase/migrations/" + path, import.meta.url), "utf8");
const file = "20261215234500_answered_call_contact";
const forward = load(file + ".sql"), reverse = load("rollback/" + file + ".rollback.sql");
const done = new Error("roll back synthetic rows");
const org = randomUUID(), outside = randomUUID(), agent = randomUUID(), peer = randomUUID();
const manager = randomUUID(), other = randomUUID(), ani = "+12025550121", did = "+12025550123";
const sid = () => "CA" + randomUUID().replaceAll("-", "");
const signature = "public.get_answered_call_contact(uuid,uuid,uuid)";
let reads = 0;
try {
  await db.begin(async sql => {
    await sql.unsafe(forward).simple();
    const [acl] = await sql`select p.prosecdef, p.provolatile,
      has_function_privilege('anon',p.oid,'execute') as anon,
      has_function_privilege('authenticated',p.oid,'execute') as signed_in,
      has_function_privilege('service_role',p.oid,'execute') as service
      from pg_proc p where p.oid=to_regprocedure(${signature})`;
    assert.deepEqual(acl, { prosecdef: false, provolatile: "s", anon: false, signed_in: true, service: false });


    async function contact(type, owner, phone = "(202) 555-0121", organization = org) {
      const row = { id: randomUUID(), organization_id: organization, assigned_agent_id: owner,
        first_name: "Taylor", last_name: "Example", phone };
      if (type === "lead") row.user_id = owner;
      await sql`insert into ${sql("public." + type + "s")} ${sql(row)}`;
      return row.id;
    }
    async function call(overrides = {}) {
      const row = { id: randomUUID(), direction: "inbound", organization_id: org, status: "ringing",
        agent_id: null, contact_type: null, twilio_call_sid: sid(), contact_phone: ani, caller_id_used: did,
        routed_agent_ids: [agent, peer, manager], ...overrides };
      await sql`insert into public.calls ${sql(row)}`;
      return row;
    }
    async function read(actor, row, expected, organization = org, expectedActor = actor) {
      const claims = { sub: actor, role: "authenticated", app_metadata: {
        organization_id: actor === other ? outside : org, role: actor === manager ? "Admin" : "Agent" } };
      await sql`select set_config('request.jwt.claims',${JSON.stringify(claims)},true)`;
      await sql`set local role authenticated`;
      const [response] = await sql`select public.get_answered_call_contact(${row.id},${organization},${expectedActor}) as contact`;
      await sql`reset role`;
      await sql`select set_config('request.jwt.claims','{}',true)`;
      reads++;
      if (!expected) return assert.equal(response.contact, null, "unexpected link on read " + reads);
      const [id, type] = expected;
      assert.deepEqual(response.contact, { id, type, first_name: "Taylor", last_name: "Example", phone: "(202) 555-0121" });
    }
    // Only synthetic fixture setup suppresses third-party triggers. The claim and all reads use real code.
    await sql`set local session_replication_role = replica`;
    for (const id of [org, outside]) {
      await sql`insert into public.organizations(id,name,slug) values (${id},'Example',${id})`;
    }
    for (const id of [agent, peer, manager, other]) {
      const email = id + "@example.invalid";
      await sql`insert into auth.users(id,email) values (${id},${email})`;
      await sql`insert into public.profiles(id,email,organization_id,role,status,hierarchy_path,twilio_client_identity)
        values (${id},${email},${id === other ? outside : org},${id === manager ? "Admin" : "Agent"},
          'Active',${id.replaceAll("-", "_")}::public.ltree,${"test_" + id})`;
    }
    const own = await contact("lead", agent);
    const hidden = await contact("lead", peer);
    await contact("lead", null);
    const managerLead = await contact("lead", manager);
    await contact("lead", other, ani, outside);
    const answered = { agent_id: agent, status: "connected" };
    const outbound = await call({ ...answered, direction: "outbound" });
    const absent = await call({ ...answered, contact_phone: null, caller_id_used: ani });
    const short = await call({ ...answered, contact_phone: "5550121" });
    const linked = await call({ ...answered, contact_id: own, contact_type: "lead" });
    const forbidden = await call({ ...answered, contact_id: hidden, contact_type: "lead" });
    const invalid = await call({ ...answered, contact_id: own });
    const privileged = await call({ ...answered, agent_id: manager });
    const unrelated = await call({ ...answered, contact_phone: "+12025550199" });
    await contact("client", peer, unrelated.contact_phone);
    const noOwn = await call({ ...answered, agent_id: manager, contact_phone: unrelated.contact_phone });
    await sql`set local session_replication_role = origin`;
    const [resolution] = await sql`select public.resolve_inbound_contact(${org},${ani}) as match`;
    assert.equal(resolution.match.resolution, "ambiguous");
    assert.equal(resolution.match.match_count, 4);
    const parent = sid();
    const [ingest] = await sql`select public.ingest_inbound_call(${parent},${org},${ani},${did},true) as result`;
    assert.equal(ingest.result.resolution, "ambiguous");
    const incoming = { id: ingest.result.call_row_id, twilio_call_sid: parent };
    const [wave] = await sql`select public.append_call_routed_agents(${incoming.id},${org},${[agent, peer]}::uuid[]) as ok`;
    assert.equal(wave.ok, true);
    await read(agent, incoming, null);
    await read(peer, incoming, null);
    const [claim] = await sql`select public.claim_inbound_call(${agent},${incoming.id},${sid()},${incoming.twilio_call_sid}) as result`;
    assert.equal(claim.result.claimed, true);
    const snapshot = () => sql`select to_jsonb(c) as row from public.calls c where id=${incoming.id}`;
    const [before] = await snapshot();
    assert.equal(before.row.contact_id, null);
    await read(agent, incoming, [own, "lead"]);
    await read(peer, incoming, null);
    await read(other, incoming, null, outside);
    await read(agent, incoming, null, outside);
    await read(agent, incoming, null, org, peer);
    await read(agent, { id: randomUUID() }, null);
    for (const row of [outbound, absent, short, forbidden, invalid, unrelated]) await read(agent, row, null);
    await read(manager, privileged, [managerLead, "lead"]);
    await read(manager, noOwn, null);
    assert.deepEqual((await snapshot())[0], before);

    await sql`set local session_replication_role = replica`;
    const second = await contact("lead", agent);
    await sql`set local session_replication_role = origin`;
    await read(agent, incoming, null);
    await read(agent, linked, [own, "lead"]);
    await sql`set local session_replication_role = replica`;
    await sql`delete from public.leads where id=${second}`;
    const client = await contact("client", agent);
    await sql`set local session_replication_role = origin`;
    await read(agent, incoming, null);
    await sql`set local session_replication_role = replica`;
    await sql`update public.leads set phone=${did} where id=${own}`;
    await sql`set local session_replication_role = origin`;
    await read(agent, incoming, [client, "client"]);
    await read(agent, linked, null);
    await sql`set local session_replication_role = replica`;
    await sql`delete from public.clients where id=${client}`;
    const recruit = await contact("recruit", agent);
    await sql`set local session_replication_role = origin`;
    await read(agent, incoming, [recruit, "recruit"]);
    await sql`insert into public.role_permissions(organization_id,role,permissions)
      values (${org},'Agent',${sql.json({ contacts: { "contacts.recruits.view": false } })})
      on conflict(organization_id,role) do update set permissions=excluded.permissions`;
    await read(agent, incoming, null);
    await sql`update public.role_permissions set permissions=${sql.json({ p: [{ name: "Contacts", agent: false }] })}
      where organization_id=${org} and role='Agent'`;
    await read(agent, incoming, null);
    assert.deepEqual((await snapshot())[0], before);
    await sql.unsafe(reverse).simple();
    assert.equal((await sql`select to_regprocedure(${signature}) as fn`)[0].fn, null);
    await sql.unsafe(forward).simple();
    throw done;
  });
} catch (err) {
  if (err !== done) throw err;
  console.log("Passed", reads, "role-scoped reads, real answer claim, unchanged call, ACL, rollback and reapply");
} finally {
  await db.end();
}
