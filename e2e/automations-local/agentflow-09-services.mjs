// Real isolated services. Read the disposable fixture once from the private
// pipe. Do not print credentials, signed links, object contents or event rows.
import { execFileSync, spawn } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import { fstatSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { RealtimeClient } from "@supabase/realtime-js";
import WebSocket from "ws";
import { prepareServiceOwner } from "./agentflow-09-fixture.mjs";

const revision = "e9fc3d9a730e336b967ad70334e2de52eb412927";
const env = process.env;
const agencies = ["cedar", "harbor"];
const roles = ["admin", "leader", "owner", "receiver"];
const connections = [];
const tunnels = [];
const sockets = new Set();
const id = () => randomUUID();
let stage = "isolation";
let settings, lab, storage, realtime;
const check = condition => { if (!condition) throw Error("Service verification failed"); };
const uuid = value => check(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value));

function sql(statement) {
  return execFileSync("docker", [
    "exec", "-i", "-e", "PGPASSWORD", "-e", "PGOPTIONS", settings.DB_CONTAINER,
    "psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres",
  ], { input: statement, encoding: "utf8", stdio: "pipe", timeout: 30000 }).trim();
}

// Use the same local Docker transport as gateway.mjs. No URL, host or port is
// obtained from an API response. Restrict the two extra relays to this job.
async function tunnel(service, port) {
  const prefix = settings.DB_CONTAINER.slice(0, -3);
  const target = prefix + "-" + service;
  const inspect = (name, format) => execFileSync("docker", ["inspect", "-f", format, name],
    { encoding: "utf8", stdio: "pipe" }).trim();
  for (const name of [prefix + "-auth", target]) {
    check(inspect(name, '{{index .Config.Labels "agentflow-test"}}') === "automations");
    check(inspect(name, "{{range $name, $conf := .NetworkSettings.Networks}}{{$name}}{{end}}") === prefix + "-net");
  }
  const server = createServer(socket => {
    sockets.add(socket);
    const pipe = spawn("docker", ["exec", "-i", prefix + "-auth", "nc", target, String(port)],
      { stdio: ["pipe", "pipe", "ignore"] });
    pipe.on("error", () => socket.destroy());
    socket.on("error", () => socket.destroy());
    pipe.stdin.on("error", () => socket.destroy());
    socket.on("close", () => { sockets.delete(socket); pipe.kill(); });
    socket.pipe(pipe.stdin);
    pipe.stdout.pipe(socket);
  });
  tunnels.push(server);
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  return "127.0.0.1:" + server.address().port;
}

async function request(origin, path, token, method = "GET", body, type = "application/json") {
  check(path.startsWith("/") && !path.startsWith("//"));
  return fetch(origin + path, {
    method, redirect: "error", signal: AbortSignal.timeout(15000),
    headers: {
      connection: "close", ...(body ? { "content-type": type } : {}),
      ...(token ? { authorization: "Bearer " + token, apikey: settings.ANON_KEY } : {}),
    },
    body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
}

async function api(user, path, method, body) {
  const response = await request(settings.API_URL, path, user?.token ?? settings.ANON_KEY, method, body);
  check(response.ok);
  return response.json();
}

async function signIn(agency, role) {
  const user = lab[agency].users[role];
  const email = "af09-" + agency + "-" + role + "@example.invalid";
  const login = await api(null, "/auth/v1/token?grant_type=password", "POST", { email, password: user.password });
  check(login.user.id === user.id && login.user.email === email && login.access_token);
  user.token = login.access_token;
  const read = await api(user, "/rest/v1/profiles?select=id,organization_id,is_super_admin&id=eq." + user.id);
  check(read.length === 1 && read[0].id === user.id && read[0].organization_id === lab[agency].org &&
    read[0].is_super_admin === false);
}

async function put(path, bytes, type) {
  const response = await request(storage, "/object/" + path, settings.SERVICE_ROLE_KEY, "POST", bytes, type);
  check(response.ok);
  await response.arrayBuffer();
}

async function expectDenied(response) {
  // Distinguish an absent or policy-hidden object from an invalid session,
  // missing service, timeout, malformed query or failed policy evaluation.
  check([400, 403, 404].includes(response.status));
  const error = await response.json();
  check([403, 404].includes(Number(error.statusCode)) &&
    /object not found|no such key|access denied|resource was not found/i.test(error.message));
}

async function read(user, path, bytes, allowed) {
  const response = await request(storage, "/object/authenticated/" + path, user.token);
  if (!allowed) return expectDenied(response);
  check(response.ok && bytes.equals(Buffer.from(await response.arrayBuffer())));
}

async function signing(user, path, allowed) {
  const response = await request(storage, "/object/sign/" + path, user.token, "POST", { expiresIn: 60 });
  if (!allowed) return expectDenied(response);
  check(response.ok);
  const { signedURL } = await response.json();
  check(signedURL.startsWith("/object/sign/" + path + "?token="));
  return signedURL;
}

async function readSigned(url, bytes) {
  const response = await request(storage, url);
  check(response.ok && bytes.equals(Buffer.from(await response.arrayBuffer())));
}

async function group(groupId, leader, member) {
  const path = "agency-group-resources/" + groupId + "/practice.pdf";
  const bytes = randomBytes(40);
  await put(path, bytes, "application/pdf");
  const departing = lab[member].users;
  const staying = lab[leader].users;
  for (const role of roles) {
    await read(departing[role], path, bytes, true);
    await read(staying[role], path, bytes, true);
  }
  const url = await signing(departing.owner, path, true);
  await readSigned(url, bytes);
  const expires = Date.now() + 63000;
  check(sql(`UPDATE public.agency_group_members SET status='left' WHERE agency_group_id='${groupId}'
    AND organization_id='${lab[member].org}' AND role='member' AND status='active' RETURNING 1`) === "1");
  for (const role of roles) {
    const actor = departing[role];
    await read(actor, path, bytes, false);
    await signing(actor, path, false);
    const listing = await api(actor, "/rest/v1/agency_group_resources?select=id&agency_group_id=eq." + groupId);
    check(Array.isArray(listing) && !listing.length);
  }
  await read(staying.owner, path, bytes, true);
  await readSigned(await signing(staying.owner, path, true), bytes);
  return async () => {
    await wait(Math.max(0, expires - Date.now()));
    const expired = await request(storage, url);
    check([400, 401, 403].includes(expired.status));
    const reason = await expired.json();
    check(/expired|exp.*timestamp/i.test(reason.message));
    // Same underlying object must still be accessible to the remaining user.
    await read(staying.owner, path, bytes, true);
    console.log("PASS " + member + " group departure, denied re-signing, 60-second link expiry");
  };
}

async function seedCalls(agency) {
  const fixture = lab[agency];
  const { org, lead, users } = fixture;
  const calls = [];
  for (const extension of ["webm", "mp3"]) {
    const call = id();
    const webm = extension === "webm";
    const sid = "CA" + id().replaceAll("-", "");
    const source = "RE" + id().replaceAll("-", "");
    const object = org + "/20261230/" + (webm ? call : sid + "-" + source) + "." + extension;
    const path = "call-recordings/" + object;
    const bytes = randomBytes(48);
    const token = "storage:" + (webm ? path : object);
    check(sql(`INSERT INTO public.calls(id,organization_id,agent_id,direction,contact_id,contact_type,contact_phone,
      created_at,started_at,duration,status,dialer_admission_required,duration_source,duration_conflict,
      recording_storage_path,recording_url,twilio_call_sid,recording_source_sid)
      VALUES ('${call}','${org}','${users.owner.id}','outbound','${lead}','lead','2025550111',
      now()-interval '60 seconds',now()-interval '60 seconds',60,'completed',false,'provider',false,
      '${object}','${token}',${webm ? 'NULL,NULL' : "'"+sid+"','"+source+"'"}) RETURNING 1`) === "1");
    await put(path, bytes, webm ? "audio/webm" : "audio/mpeg");
    calls.push({ call, path, bytes });
  }
  return calls;
}

async function recordings(agency, calls, demoted = false) {
  const { users } = lab[agency];
  const peer = lab[agencies.find(value => value !== agency)].users;
  for (const { call, path, bytes } of calls) {
    const route = "/rest/v1/calls?select=id,agent_id&id=eq." + call;
    for (const role of roles) {
      const permitted = role === "owner" || role === "admin" || (role === "leader" && !demoted);
      // A stale UI or a lead transfer must never authorize re-opening bytes.
      if (!(demoted && role === "leader")) {
        const rows = await api(users[role], route);
        check(Array.isArray(rows) && (permitted
          ? rows.length === 1 && rows[0].id === call && rows[0].agent_id === users.owner.id
          : rows.length === 0));
      }
      await read(users[role], path, bytes, permitted);
      await read(peer[role], path, bytes, false);
    }
  }
}

async function poll(test, timeMs = 25000) {
  const until = Date.now() + timeMs;
  while (Date.now() < until) {
    if (await test()) return;
    await wait(350);
  }
  throw Error("Service did not become ready");
}

async function subscribe(agency, role, user = lab[agency].users[role]) {
  class LocalSocket extends WebSocket {
    constructor(url) {
      check(new URL(url).host === realtime);
      // Like the self-hosted gateway, supply the fixed tenant Host without
      // resolving any off-machine name or exposing a public listener.
      super(url, { headers: { Host: "realtime-dev.supabase-realtime" }, followRedirects: false });
    }
  }
  const client = new RealtimeClient("ws://" + realtime + "/socket", {
    params: { apikey: settings.ANON_KEY }, transport: LocalSocket, vsn: "1.0.0", timeout: 20000,
  });
  const record = { agency, role, user, client, events: [], broken: false };
  connections.push(record);
  await client.setAuth(user.token);
  await new Promise((resolve, reject) => {
    client.channel("09-" + agency + "-" + role)
      // Deliberately leave out the client-side user filter. Each user should
      // receive exactly their own control and authorized SMS alerts.
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" },
        event => { record.events.push(event.new); })
      .subscribe(status => {
        if (status === "SUBSCRIBED") resolve();
        else { record.broken = true; reject(Error("Subscription failed")); }
      });
  });
  return record;
}

async function marker(actor, org) {
  const key = await api(actor, "/rest/v1/rpc/conversation_inbox_revision", "POST",
    { p_actor: actor.id, p_viewer: actor.id, p_org: org, p_role: "Agent" });
  check(typeof key === "string" && /^[a-f0-9]{32}:[a-f0-9]{32}$/.test(key));
  return key;
}

async function delivery(batch, assignments = new Map()) {
  const control = new Map();
  const expected = new Map();
  const records = [];
  for (const { user, agency } of connections) {
    const { users, org, lead } = lab[agency];
    control.set(user, id());
    records.push(`('${control.get(user)}','${user.id}','${org}','system','AF09','control')`);
    if (batch === "initial") continue;
    // A stale alert for the former owner is deliberately inserted with its
    // old recipient. The notification policy must drop it after the transfer.
    const sms = id();
    records.push(`('${sms}','${user.id}','${org}','inbound_sms','AF09','alert',
      jsonb_build_object('contact_type','lead','contact_id','${lead}'))`);
    if (user.id === users[batch].id) expected.set(user, sms);
  }
  const alerts = records.filter(x => x.includes("'inbound_sms'"));
  const controls = records.filter(x => x.includes("'system'"));
  sql(`BEGIN;
    ${alerts.length ? "INSERT INTO public.notifications(id,user_id,organization_id,type,title,body,metadata) VALUES " +
      alerts.join(",") + ";" : ""}
    INSERT INTO public.notifications(id,user_id,organization_id,type,title,body) VALUES ${controls.join(",")};
    COMMIT;`);
  // Positive controls follow all SMS alerts in the same transaction. Every
  // stream must advance. No timeout or disconnected channel counts as denial.
  await poll(() => connections.every(r => r.events.some(event => event.id === control.get(r.user))));
  for (const { events, user, agency, broken } of connections) {
    const allowed = new Map([[control.get(user), "system"]]);
    if (expected.has(user)) allowed.set(expected.get(user), "inbound_sms");
    if (assignments.has(user)) allowed.set(assignments.get(user), "lead_claimed");
    check(!broken && events.length === allowed.size && [...allowed].every(([key, type]) =>
      events.some(event => event.id === key && event.user_id === user.id &&
        event.organization_id === lab[agency].org && event.type === type)));
  }
  for (const stream of connections) stream.events.length = 0;
}

// The current webhook writes the message preview into the activity description.
// Check a real permitted response as well as successful, empty denied reads.
async function activityAccess(agency, authorized) {
  const { org, lead, users } = lab[agency];
  const path = "/rest/v1/contact_activities?select=description&activity_type=eq.sms" +
    "&contact_type=eq.lead&contact_id=eq." + lead + "&organization_id=eq." + org;
  for (const role of ["owner", "receiver"]) {
    const rows = await api(users[role], path);
    check(Array.isArray(rows) && (role === authorized
      ? rows.length === 2 && ["history", "latest"].every(k =>
        rows.some(row => row.description === "Received SMS: AF09-" + agency + "-" + k))
      : rows.length === 0));
  }
}

async function serviceChecks() {
  stage = "Realtime tenant startup";
  await poll(async () => {
    try {
      const health = await request("http://" + realtime, "/api/tenants/realtime-dev/health", settings.ANON_KEY);
      await health.arrayBuffer();
      return health.ok;
    } catch { return false; }
  }, 90000);
  stage = "Realtime subscription";
  for (const agency of agencies) for (const role of ["owner", "receiver"]) await subscribe(agency, role);
  await poll(() => execFileSync("docker", ["exec", "-e", "PGPASSWORD", settings.DB_CONTAINER,
    "psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", "postgres", "-c",
    "SELECT count(*) FROM realtime.subscription WHERE entity='public.notifications'::regclass"],
    { encoding: "utf8", stdio: "pipe", timeout: 10000 }).trim() === "4");
  stage = "Realtime initial controls";
  await delivery("initial");
  stage = "Realtime original alert audience";
  await delivery("owner");
  const assignments = new Map();
  for (const agency of agencies) {
    stage = agency + " transfer without message publication";
    const { org, lead, users } = lab[agency];
    await activityAccess(agency, "owner");
    const owner = await marker(users.owner, org);
    const receiver = await marker(users.receiver, org);
    check(sql(`UPDATE public.leads SET user_id='${users.receiver.id}',assigned_agent_id='${users.receiver.id}'
      WHERE id='${lead}' AND organization_id='${org}' AND user_id='${users.owner.id}' RETURNING 1`) === "1");
    // notify_lead_assignments emits its own event on an assignment change.
    // Count that exact row on the receiving stream only, alongside the SMS.
    const assignment = sql(`SELECT id FROM public.notifications WHERE organization_id='${org}'
      AND user_id='${users.receiver.id}' AND type='lead_claimed' AND metadata->>'lead_id'='${lead}'`);
    uuid(assignment);
    assignments.set(users.receiver, assignment);
    check(await marker(users.owner, org) !== owner && await marker(users.receiver, org) !== receiver);
    const route = "/rest/v1/messages?select=id,body&contact_id=eq." + lead;
    const permitted = await api(users.receiver, route);
    const denied = await api(users.owner, route);
    check(Array.isArray(denied) && denied.length === 0 && Array.isArray(permitted) && permitted.length === 2 &&
      ["latest", "history"].every(k => permitted.some(m => m.body === "AF09-" + agency + "-" + k)));
    await activityAccess(agency, "receiver");
  }
  stage = "Realtime reassigned alert audience";
  check(assignments.size === 2);
  await delivery("receiver", assignments);
  check(connections.every(c => !c.broken && c.events.length === 0));
  console.log("PASS 4 live subscriptions, 12 controls, 4 authorized SMS alerts, 2 assignment notices, both transfers and scoped message and activity rereads");
}

// Confirm that Realtime registered both live Auth sessions for this user.
// A missing subscription or a channel error can never pass as a denial.
function ownerSubscriptions(owner) {
  return execFileSync("docker", ["exec", "-i", "-e", "PGPASSWORD", settings.DB_CONTAINER,
    "psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", "supabase_admin", "-d", "postgres"], {
    input: `SELECT count(*)=2 AND count(DISTINCT sub.subscription_id)=2
        AND count(*) FILTER (WHERE s.aal='aal1')=1
        AND count(*) FILTER (WHERE s.aal='aal2' AND f.friendly_name='Backup'
          AND f.factor_type='totp' AND f.status='verified')=1
      FROM realtime.subscription sub JOIN auth.sessions s
        ON sub.claims->>'session_id'=s.id::text AND sub.claims->>'aal'=s.aal::text
          AND sub.claims->>'sub'=s.user_id::text
      LEFT JOIN auth.mfa_factors f ON f.id=s.factor_id AND f.user_id=s.user_id
      WHERE sub.entity='public.notifications'::regclass AND s.user_id='${owner}';`,
    encoding: "utf8", stdio: "pipe", timeout: 10000,
  }).trim() === "t";
}

async function ownerChecks() {
  stage = "isolated primary and backup verification";
  const controls = connections.slice();
  check(controls.length === 4 && lab.cedar.org !== lab.harbor.org);
  const owner = await prepareServiceOwner();
  uuid(owner.id);
  check(owner.id === env.AF06_OWNER_ID);
  stage = "owner Realtime subscriptions";
  const verified = await subscribe("cedar", "verified", { id: owner.id, token: owner.verified });
  const password = await subscribe("cedar", "password-only", { id: owner.id, token: owner.passwordOnly });
  await poll(() => ownerSubscriptions(owner.id));

  const expected = new Map(connections.map(stream => [stream, []]));
  async function batch(active) {
    const rows = [];
    function notice(stream, org, allow) {
      const key = id();
      rows.push(`('${key}','${stream.user.id}','${org}','system','AF06','control')`);
      if (allow) expected.get(stream).push(key);
    }
    // Both owner streams have the same subject and no client-side filter.
    // First try that subject in the wrong agency, then in the right agency.
    // Always follow both rows with ordinary deliveries in both agencies.
    notice(verified, lab.harbor.org, false);
    notice(verified, lab.cedar.org, active);
    for (const stream of controls) notice(stream, lab[stream.agency].org, true);
    check(sql(`WITH inserted AS (
        INSERT INTO public.notifications(id,user_id,organization_id,type,title,body)
        VALUES ${rows.join(",")} RETURNING id
      ) SELECT count(*) FROM inserted;`) === String(rows.length));
    await poll(() => controls.every(stream => stream.events.some(e => e.id === expected.get(stream).at(-1))) &&
      (!active || verified.events.some(e => e.id === expected.get(verified).at(-1))));
    check(ownerSubscriptions(owner.id));
    // Compare cumulative results across all phases to catch late delivery.
    for (const stream of connections) {
      const allowed = expected.get(stream);
      check(!stream.broken && stream.client.isConnected() && stream.client.getChannels().length === 1 &&
        stream.client.getChannels()[0].state === "joined" && stream.events.length === allowed.length &&
        allowed.every(key => stream.events.some(e => e.id === key && e.user_id === stream.user.id &&
          e.organization_id === lab[stream.agency].org && e.type === "system")));
    }
    check(password.events.length === 0);
  }

  stage = "owner Realtime access and agency boundaries";
  await batch(true);
  const changeStatus = (from, to) => check(sql(`UPDATE public.profiles SET status='${to}' WHERE
    id='${owner.id}' AND organization_id='${lab.cedar.org}' AND is_super_admin AND status='${from}' RETURNING 1`) === "1");
  stage = "suspended owner Realtime denial";
  changeStatus("Active", "Inactive");
  try {
    await batch(false);
  } finally {
    changeStatus("Inactive", "Active");
  }
  stage = "restored owner Realtime access";
  await batch(true);
  console.log("PASS item 06 Realtime, verified owner only, denied password-only and suspended sessions, agency boundaries, 12 ordinary controls");
}

async function main() {
  check(env.AF09_STAGE === "services" && env.AF09_DISPOSABLE_STACK === revision && env.PGOPTIONS === "-c agentflow.synthetic_channels=on" &&
    env.PGPASSWORD && /^af-auto-test-[0-9]+-db$/.test(env.AUTOMATIONS_DB_CONTAINER) &&
    fstatSync(0).isFIFO() && !env.DOCKER_HOST && !env.DOCKER_CONTEXT && !env.NODE_USE_ENV_PROXY &&
    !env.DEBUG && !env.NODE_DEBUG);
  ({ settings } = await import("./fixture.mjs"));
  check(settings.API_URL === "http://127.0.0.1:54340" && settings.DB_CONTAINER === env.AUTOMATIONS_DB_CONTAINER);
  lab = JSON.parse(readFileSync(0, "utf8"));
  check(lab.revision === revision);
  uuid(lab.group);
  check(sql(`SELECT current_setting('cron.launch_active_jobs')='off' AND
      current_setting('agentflow.synthetic_channels')='on' AND NOT EXISTS (SELECT FROM public.sms_dispatches)
      AND NOT EXISTS (SELECT FROM public.calls)
      AND NOT EXISTS (SELECT FROM public.profiles WHERE is_super_admin)
      AND (SELECT count(*) FROM auth.users)=8
      AND EXISTS (SELECT FROM pg_publication_tables WHERE pubname='supabase_realtime' AND
        schemaname='public' AND tablename='notifications')
      AND NOT EXISTS (SELECT FROM pg_publication_tables WHERE pubname='supabase_realtime' AND
        schemaname='public' AND tablename IN ('messages','contact_emails'))`) === "t");
  storage = "http://" + await tunnel("storage", 5000);
  realtime = await tunnel("realtime", 4000);
  for (const agency of agencies) {
    uuid(lab[agency].org);
    uuid(lab[agency].lead);
    for (const role of roles) {
      stage = agency + " signed-in " + role;
      uuid(lab[agency].users[role].id);
      await signIn(agency, role);
    }
  }
  stage = "Harbor member file access";
  const firstExpiry = await group(lab.group, "cedar", "harbor");
  const calls = {};
  for (const agency of agencies) {
    stage = agency + " recording files";
    calls[agency] = await seedCalls(agency);
    await recordings(agency, calls[agency]);
  }
  await serviceChecks();
  await ownerChecks();
  for (const c of connections) c.client.disconnect();
  for (const agency of agencies) {
    stage = agency + " playback after transfer";
    await recordings(agency, calls[agency]);
    stage = agency + " recording access after role change";
    const { users, org } = lab[agency];
    check(sql(`UPDATE public.profiles SET role='Agent' WHERE id='${users.leader.id}' AND organization_id='${org}'
      AND role='Team Leader' RETURNING 1`) === "1");
    await recordings(agency, calls[agency], true);
    await signIn(agency, "leader");
    await recordings(agency, calls[agency], true);
    console.log("PASS " + agency + " recording access, call credit, transfer and role change");
  }
  stage = "Harbor link expiration";
  await firstExpiry();
  // End the first temporary group only after measuring its active-member control.
  // Use a distinct group and reverse roles. The other organization's old link
  // must not authorize the new group's file.
  stage = "Cedar member file access";
  const second = id();
  const { cedar, harbor } = lab;
  sql(`BEGIN;
    UPDATE public.agency_group_members SET status='removed' WHERE agency_group_id='${lab.group}'
      AND organization_id='${cedar.org}' AND role='leader' AND status='active';
    INSERT INTO public.agency_groups(id,name,master_organization_id,created_by)
      VALUES ('${second}','AF09 Reverse','${harbor.org}','${harbor.users.admin.id}');
    INSERT INTO public.agency_group_members(agency_group_id,organization_id,role,status)
      VALUES ('${second}','${harbor.org}','leader','active'),('${second}','${cedar.org}','member','active');
    INSERT INTO public.agency_group_resources(agency_group_id,uploaded_by_org_id,uploaded_by_user_id,title,file_url)
      VALUES ('${second}','${harbor.org}','${harbor.users.admin.id}','AF09 Reverse','${second}/practice.pdf');
    COMMIT;`);
  const secondExpiry = await group(second, "harbor", "cedar");
  stage = "Cedar link expiration";
  await secondExpiry();
  check(sql("SELECT (SELECT count(*) FROM public.calls)=4 AND NOT EXISTS (SELECT FROM public.sms_dispatches)") === "t");
  console.log("PASS item 09 services, 8 signed-in users, 4 synthetic recording objects, 0 dispatches");
}

main().catch(() => {
  console.error("Isolated service check failed during " + stage);
  // Never log event contents, tenant IDs, tokens or private URLs.
  for (const { agency, role, events, broken } of connections) {
    const count = type => events.filter(event => event?.type === type).length;
    console.error(agency, role, "disconnected", broken, "total", events.length,
      "controls", count("system"), "SMS", count("inbound_sms"), "assignments", count("lead_claimed"));
  }
  process.exitCode = 1;
}).finally(() => {
  for (const c of connections) c.client.disconnect();
  for (const s of sockets) s.destroy();
  for (const t of tunnels) t.close();
});
