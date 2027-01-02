// Fresh 136-history stages of run.sh only. Output is a private pipe to
// Playwright or the service test. Neither Auth responses nor the pipe are logged.
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { fstatSync, readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { AuthClient } from "@supabase/auth-js";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";

const revision = "e9fc3d9a730e336b967ad70334e2de52eb412927";
const roles = { admin: "Admin", leader: "Team Leader", owner: "Agent", receiver: "Agent" };
const extended = process.env.AF09_EXTENDED === "1";
const [host, member] = extended ? ["harbor", "cedar"] : ["cedar", "harbor"];
const title = key => key[0].toUpperCase() + key.slice(1);
const address = (agency, key) => `af09-${agency}-${key}@example.invalid`;
const sid = prefix => prefix + randomUUID().replaceAll("-", "");
let stage = "isolation";
function requireFixture(ok) {
  if (!ok) throw Error("Unexpected disposable fixture state");
}

// fixture.mjs checks the Docker label, internal network and local key roles.
// Also carry run.sh's synthetic flag into psql. Capture stderr on failure so
// neither a server response nor a query with fixture identifiers reaches CI.
function sql(statement) {
  return execFileSync("docker", [
    "exec", "-i", "-e", "PGPASSWORD", "-e", "PGOPTIONS", process.env.AUTOMATIONS_DB_CONTAINER,
    "psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres",
  ], { input: statement, encoding: "utf8", stdio: "pipe", timeout: 30000 }).trim();
}

async function createActor(settings, agency, key, org, upline) {
  const role = key === "platform" ? "Admin" : roles[key];
  const email = address(agency, key);
  const password = randomBytes(30).toString("base64url");
  // Trusted app metadata is separate from the fields read by handle_new_user.
  // Only GoTrue issues identities. Reserve the local constraint's UUID for the
  // sole owner. Ordinary users always create their first session in Chromium.
  const id = key === "platform" ? process.env.AF06_OWNER_ID : undefined;
  if (key === "platform") requireFixture(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id));
  const response = await fetch(settings.API_URL + "/auth/v1/admin/users", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json", apikey: settings.SERVICE_ROLE_KEY,
      Authorization: "Bearer " + settings.SERVICE_ROLE_KEY },
    body: JSON.stringify({
      id, email, password, email_confirm: true,
      app_metadata: { organization_id: org, role },
      user_metadata: { organization_id: org, role, first_name: title(agency),
        last_name: title(key), upline_id: upline, needs_app_wizard: false, app_wizard_completed: true },
    }),
  });
  requireFixture(response.ok);
  const user = await response.json();
  requireFixture((!id || user.id === id) && user.email === email && typeof user.id === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(user.id));
  return { id: user.id, password };
}

// These are historical rows in a separate disposable stack. They never enter
// an outbound worker. Use two durations so credit cannot swap unnoticed.
function reportAndLinkRows(agency, {org, lead, control, users, contacts}) {
  const area = agency === "cedar" ? "202" : "206";
  return `
    INSERT INTO public.calls(id,organization_id,agent_id,direction,contact_id,contact_type,
      contact_phone,created_at,started_at,duration,status,dialer_admission_required,duration_source,duration_conflict)
    VALUES ('${randomUUID()}','${org}','${users.owner.id}','outbound','${lead}','lead',
              '${area}5550111',now(),now(),60,'completed',false,'provider',false),
           ('${randomUUID()}','${org}','${users.receiver.id}','outbound','${control}','lead',
              '${area}5550112',now(),now(),90,'completed',false,'provider',false);
    -- All five share the primary's destination. Only a resolved, typed parent
    -- or a historical lead without a current ID can grant a read.
    INSERT INTO public.messages(organization_id,contact_id,contact_type,lead_id,direction,body,
      from_number,to_number,sent_at,created_at)
    SELECT '${org}',current_id,kind,prior_id,'outbound','AF09-${agency}-'||marker,
      '+1${area}5550190','+1${area}5550111',now()-interval '8 minutes',now()-interval '8 minutes'
    FROM (VALUES
      (NULL::uuid,NULL::text,'${lead}'::uuid,'legacy'),
      ('${contacts[1]}'::uuid,'client','${lead}'::uuid,'client'),
      ('${contacts[3]}'::uuid,'recruit',NULL::uuid,'recruit'),
      ('${lead}'::uuid,NULL::text,'${lead}'::uuid,'untyped'),
      ('${lead}'::uuid,'client','${lead}'::uuid,'wrongtype')
    ) AS fixture(current_id,kind,prior_id,marker);`;
}

// Generate codes only for the local Auth service's own disposable factors.
// Seeds stay in host memory. No login, code or response in arguments or logs.
function code(factor) {
  const value = execFileSync("python3", ["-c", "import sys,pyotp; print(pyotp.TOTP(sys.stdin.read()).now())"],
    { input: factor.totp.secret, encoding: "utf8", stdio: "pipe", timeout: 5000 }).trim();
  requireFixture(/^\d{6}$/.test(value));
  return value;
}

async function prepareVerification(settings, actor, service = false) {
  stage = "owner enrollment";
  const client = new AuthClient({
    url: settings.API_URL + "/auth/v1", headers: { apikey: settings.ANON_KEY },
    autoRefreshToken: false, persistSession: false, detectSessionInUrl: false,
    fetch: (url, options) => {
      requireFixture(new URL(url).origin === "http://127.0.0.1:54340");
      return fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(20000) });
    },
  });
  const ok = result => { requireFixture(!result.error); return result.data; };
  const login = async () => {
    const signed = ok(await client.signInWithPassword({ email: address("cedar","platform"), password: actor.password }));
    requireFixture(signed.user.id === actor.id);
    requireFixture(ok(await client.mfa.getAuthenticatorAssuranceLevel()).currentLevel === "aal1");
  };
  const prove = async factor => {
    const used = ok(await client.mfa.challengeAndVerify({ factorId: factor.id, code: code(factor) }));
    requireFixture(used.user.id === actor.id);
    requireFixture(ok(await client.mfa.getAuthenticatorAssuranceLevel()).currentLevel === "aal2");
  };
  await login();
  const factors = [];
  for (const friendlyName of ["Primary", "Backup"]) {
    const factor = ok(await client.mfa.enroll({ factorType: "totp", friendlyName }));
    requireFixture(factor.totp.secret && factors.every(f => f.id !== factor.id && f.totp.secret !== factor.totp.secret));
    if (Date.now() % 30000 > 25000) await delay(30500 - Date.now() % 30000);
    await prove(factor);
    factors.push(factor);
  }
  ok(await client.signOut({ scope: "local" }));
  requireFixture(sql(`SELECT count(*) FROM auth.mfa_factors WHERE user_id='${actor.id}'
    AND factor_type='totp' AND status='verified'`) === "2");
  stage = "isolated verification enforcement";
  sql(readFileSync("supabase/migrations/20270101211037_item06_require_verification.sql", "utf8"));
  // A new time window prevents reuse of either enrollment code. A fresh
  // password-only login must be denied before an independent primary proof.
  await delay(30500 - Date.now() % 30000);
  await login();
  const agreement = async () => {
    const { session } = ok(await client.getSession());
    return fetch(settings.API_URL + "/rest/v1/rpc/get_my_communications_agreement", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
      headers: { apikey: settings.ANON_KEY, Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
      body: "{}",
    });
  };
  const denied = await agreement();
  requireFixture(denied.status === 401 && (await denied.json()).code === "PT401");
  stage = "owner primary verification";
  await prove(factors[0]);
  requireFixture((await agreement()).ok);
  ok(await client.signOut({ scope: "local" }));
  requireFixture(sql(`SELECT count(*) FROM auth.sessions WHERE user_id='${actor.id}'`) === "0");
  if (service) {
    // Two independent, active Auth sessions for one disposable identity.
    // The backup is verified before starting the password-only session.
    stage = "owner backup verification";
    await login();
    if (Date.now() % 30000 > 25000) await delay(30500 - Date.now() % 30000);
    await prove(factors[1]);
    requireFixture((await agreement()).ok);
    const verified = ok(await client.getSession()).session.access_token;
    await login();
    const passwordOnly = ok(await client.getSession()).session.access_token;
    const blocked = await agreement();
    requireFixture(verified && passwordOnly && verified !== passwordOnly &&
      blocked.status === 401 && (await blocked.json()).code === "PT401");
    return { id: actor.id, verified, passwordOnly };
  }
  // The browser has its own fresh sign-in. Send only a short-lived backup
  // code through the existing private pipe, with ample time to enter it.
  if (Date.now() % 30000 > 6000) await delay(30500 - Date.now() % 30000);
  return code(factors[1]);
}

async function createOwner(settings, org) {
  stage = "isolated owner creation";
  const actor = await createActor(settings,"cedar","platform",org,null);
  sql(`BEGIN;
    UPDATE public.profiles SET onboarding_complete=true, is_super_admin=true
      WHERE id='${actor.id}' AND organization_id='${org}' AND status='Active' AND role='Admin'
        AND email='${address("cedar","platform")}' AND NOT is_super_admin;
    INSERT INTO private.communications_agreement_acceptances(actor_id,organization_id,version,terms_text)
      SELECT '${actor.id}','${org}',version,terms_text FROM private.current_communications_agreement();
    DO $$ BEGIN
      IF (SELECT count(*) FROM public.profiles WHERE is_super_admin)<>1
        OR NOT EXISTS(SELECT FROM public.profiles WHERE id='${actor.id}' AND is_super_admin)
        OR EXISTS (SELECT FROM auth.sessions WHERE user_id='${actor.id}')
        THEN RAISE EXCEPTION 'Isolated owner setup failed'; END IF;
    END $$;
    COMMIT;`);
  return actor;
}

// Called in-process after the eight ordinary service sign-ins. Only return
// short-lived access tokens to the local Realtime clients, never to stdout.
export async function prepareServiceOwner() {
  const env = process.env;
  requireFixture(env.AF09_STAGE === "services" && !extended && env.AF09_DISPOSABLE_STACK === revision &&
    env.PGOPTIONS === "-c agentflow.synthetic_channels=on" && env.PGPASSWORD &&
    /^af-auto-test-[0-9]+-db$/.test(env.AUTOMATIONS_DB_CONTAINER) && fstatSync(0).isFIFO() &&
    !env.DEBUG && !env.NODE_DEBUG && !env.NODE_USE_ENV_PROXY && !env.DOCKER_HOST && !env.DOCKER_CONTEXT);
  const { settings } = await import("./fixture.mjs");
  requireFixture(settings.API_URL === "http://127.0.0.1:54340" && settings.DB_CONTAINER === env.AUTOMATIONS_DB_CONTAINER);
  const org = sql(`
    SELECT id FROM public.organizations WHERE slug='af09-cedar'
      AND current_database()='postgres' AND current_user='postgres'
      AND current_setting('agentflow.synthetic_channels',true)='on'
      AND current_setting('cron.launch_active_jobs',true)='off'
      AND EXISTS (SELECT FROM private.twilio_provisioning_gate WHERE singleton AND NOT enabled)
      AND NOT EXISTS (SELECT FROM private.workflow_engine_config WHERE supabase_url<>'')
      AND (SELECT count(*) FROM public.profiles)=8
      AND (SELECT count(*) FROM auth.users)=8
      AND (SELECT count(*) FROM auth.users WHERE last_sign_in_at IS NOT NULL)=8
      AND NOT EXISTS (SELECT FROM public.profiles WHERE is_super_admin)
      AND NOT EXISTS (SELECT FROM public.sms_dispatches);`);
  requireFixture(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(org));
  return prepareVerification(settings, await createOwner(settings, org), true);
}

// This is a second pipe after the ordinary runs are complete. No service or
// database credential goes to the browser. No real owner account is used.
async function platformExercise(settings) {
  stage = "isolated owner prerequisites";
  const [org, target] = sql(`
    SELECT p.organization_id,p.id FROM public.profiles p
    JOIN public.organizations o ON o.id=p.organization_id
    WHERE o.slug='af09-cedar' AND p.email='${address("cedar","receiver")}' AND p.role='Agent'
      AND current_database()='postgres' AND current_user='postgres'
      AND current_setting('agentflow.synthetic_channels',true)='on'
      AND current_setting('cron.launch_active_jobs',true)='off'
      AND EXISTS (SELECT FROM private.twilio_provisioning_gate WHERE singleton AND NOT enabled)
      AND NOT EXISTS (SELECT FROM private.workflow_engine_config WHERE supabase_url<>'')
      AND NOT EXISTS (SELECT FROM public.profiles WHERE is_super_admin OR role='Team Leader')
      AND (SELECT count(*) FROM auth.users)=8
      AND (SELECT count(*) FROM public.profiles)=8
      AND (SELECT count(*) FROM public.calls)=4
      AND (SELECT count(*) FROM public.messages)=16
      AND (SELECT count(*) FROM public.leads WHERE user_id=p.id AND organization_id=p.organization_id)=2
      AND NOT EXISTS (SELECT FROM public.sms_dispatches);
  `).split("|");
  requireFixture([org,target].every(id => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)));
  const actor = await createOwner(settings, org);
  const backupCode = await prepareVerification(settings,actor);
  process.stdout.write(JSON.stringify({revision,org,target,actor,backupCode}));
}

const prepare = `
BEGIN;
DO $$ BEGIN
  IF current_database() <> 'postgres' OR current_user <> 'postgres'
    OR current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on'
    OR current_setting('cron.launch_active_jobs',true) IS DISTINCT FROM 'off'
    OR NOT EXISTS (SELECT FROM private.twilio_provisioning_gate WHERE singleton AND NOT enabled)
    OR EXISTS (SELECT FROM private.workflow_engine_config WHERE supabase_url <> '')
    OR EXISTS (SELECT FROM auth.users) OR EXISTS (SELECT FROM auth.sessions)
    OR EXISTS (SELECT FROM public.profiles) OR EXISTS (SELECT FROM public.leads)
    OR EXISTS (SELECT FROM public.clients) OR EXISTS (SELECT FROM public.recruits)
    OR EXISTS (SELECT FROM public.agency_groups) OR EXISTS (SELECT FROM public.agency_group_members)
    OR EXISTS (SELECT FROM public.agency_group_resources)
    OR EXISTS (SELECT FROM public.messages) OR EXISTS (SELECT FROM public.contact_emails)
    OR EXISTS (SELECT FROM public.sms_dispatches) OR EXISTS (SELECT FROM public.calls)
    OR to_regclass('private.inbound_sms_writer_gates') IS NOT NULL
    OR to_regclass('private.inbound_sms_retention') IS NOT NULL
    OR to_regclass('private.inbound_sms_receipts') IS NOT NULL
    OR NOT has_function_privilege('service_role','public.observe_contact_inbound_sms(uuid,text,text,text,text,text)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.conversation_inbox_revision(uuid,uuid,uuid,text)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.preview_contact_numbers(uuid,text,uuid)','EXECUTE')
    OR NOT EXISTS (SELECT FROM pg_db_role_setting WHERE setrole='authenticator'::regrole
      AND setdatabase=(SELECT oid FROM pg_database WHERE datname=current_database())
      AND 'pgrst.db_pre_request=public.require_communications_agreement'=ANY(setconfig))
    THEN RAISE EXCEPTION 'Fresh isolated browser database required'; END IF;
END $$;
-- An empty destination makes the existing workflow trigger inert. Leave all
-- delivery settings disabled. Historical UV pilot organizations are unrelated.
INSERT INTO private.workflow_engine_config DEFAULT VALUES ON CONFLICT (id) DO NOTHING;
UPDATE private.automation_session_cutover SET visibility_cutover_at=clock_timestamp()
  WHERE singleton AND visibility_cutover_at IS NULL;
`;

function actors(agency, { org, users }) {
  return Object.entries(roles).map(([key, role]) => `(
    '${users[key].id}'::uuid, '${org}'::uuid, '${address(agency, key)}',
    '${title(agency)}', '${title(key)}', '${role}',
    ${key === "owner" ? "'"+users.leader.id+"'::uuid" : "NULL::uuid"})`).join(",\n");
}

function history(agency, { org, users, lead, control, contacts }) {
  const area = agency === "cedar" ? "202" : "206";
  const phone = n => `+1${area}55501${n}`;
  const account = sid("AC");
  const latest = sid("SM");
  function inbound(kind, from, messageId) {
    const body = `AF09-${agency}-${kind}`;
    const parent = kind === "control" ? control : lead;
    // Exercise the original observer. Seed the current webhook's resulting
    // rows, including its raw preview and legacy link. No provider is called.
    return `
      IF public.observe_contact_inbound_sms('${org}','${phone(from)}','${phone(90)}',
        '${messageId}','${account}','${body}') IS DISTINCT FROM false
        THEN RAISE EXCEPTION 'Unexpected affinity change'; END IF;
      INSERT INTO public.messages(organization_id,contact_id,contact_type,lead_id,direction,body,
        from_number,to_number,status,provider_message_id,created_by,sent_at)
      VALUES ('${org}','${parent}','lead','${parent}','inbound','${body}',
        '${phone(from)}','${phone(90)}','received','${messageId}',NULL,now());
      INSERT INTO public.notifications(user_id,organization_id,type,title,body,action_url,
        action_label,metadata,read,event_key)
      SELECT assigned_agent_id,organization_id,'inbound_sms','New Text Message',
        first_name||' '||last_name||': ${body}','/contacts?contact='||id,'View Contact',
        jsonb_build_object('contact_id',id,'contact_type','lead'),false,'inbound_sms:${messageId}'
      FROM public.leads WHERE organization_id='${org}' AND id='${parent}' AND phone='${phone(from)}'
      ON CONFLICT (user_id,event_key) DO NOTHING;
      INSERT INTO public.contact_activities(organization_id,contact_id,contact_type,activity_type,description)
        VALUES ('${org}','${parent}','lead','sms','Received SMS: ${body}');`;
  }
  return `
    INSERT INTO public.company_settings(organization_id,company_name,timezone)
      SELECT '${org}','AF09 ${title(agency)}','America/Los_Angeles'
      WHERE NOT EXISTS (SELECT FROM public.company_settings WHERE organization_id='${org}');
    UPDATE public.company_settings SET timezone='America/Los_Angeles' WHERE organization_id='${org}'
      AND timezone IS DISTINCT FROM 'America/Los_Angeles';
    -- Seven search records per agency. Only the primary lead will change owners.
    -- The same two fictional phone numbers across agencies exercise typed search.
    INSERT INTO public.clients(id,organization_id,assigned_agent_id,first_name,last_name,phone)
      VALUES ('${contacts[0]}','${org}','${users.owner.id}','${title(agency)}','ClientA','2025550141'),
             ('${contacts[1]}','${org}','${users.receiver.id}','${title(agency)}','ClientB','2025550142'),
             ('${contacts[2]}','${org}','${users.leader.id}','${title(agency)}','Personal','${phone(43)}');
    INSERT INTO public.recruits(id,organization_id,assigned_agent_id,first_name,last_name,phone)
      VALUES ('${contacts[3]}','${org}','${users.owner.id}','${title(agency)}','RecruitA','${phone(44)}'),
             ('${contacts[4]}','${org}','${users.receiver.id}','${title(agency)}','RecruitB','${phone(45)}');
    INSERT INTO public.phone_numbers(organization_id,phone_number,twilio_sid,status,assignment_type,is_default,inbounds_only)
      VALUES ('${org}','${phone(90)}','${sid("PN")}','active','agency',true,false);
    INSERT INTO private.contact_number_settings(organization_id,voice_mode,sms_mode) VALUES ('${org}','off','off');
    INSERT INTO public.leads(id,organization_id,user_id,assigned_agent_id,imported_by_user_id,first_name,last_name,phone,state)
      VALUES ('${lead}','${org}','${users.owner.id}','${users.owner.id}','${users.owner.id}',
              '${title(agency)}','Primary','${phone(11)}','WA'),
             ('${control}','${org}','${users.receiver.id}','${users.receiver.id}','${users.receiver.id}',
              '${title(agency)}','Control','${phone(12)}','WA');
    DO $$ BEGIN
      IF NOT public.is_ancestor_of('${users.leader.id}','${users.owner.id}')
        OR public.is_ancestor_of('${users.leader.id}','${users.receiver.id}')
        THEN RAISE EXCEPTION 'Unexpected team'; END IF;
      ${inbound("history", 11, sid("SM"))}
      ${inbound("control", 12, sid("SM"))}
      ${inbound("latest", 11, latest)}
    END $$;
    -- Give the browser deterministic ordering, including at millisecond precision.
    UPDATE public.messages SET sent_at=stamp,created_at=stamp FROM
      (VALUES ('AF09-${agency}-history',now()-interval '3 minutes'),
              ('AF09-${agency}-control',now()-interval '2 minutes'),
              ('AF09-${agency}-latest',now()-interval '1 minute')) AS seed(marker,stamp)
      WHERE organization_id='${org}' AND body=seed.marker;
    UPDATE public.notifications SET read=true,dismissed_at=now()
      WHERE organization_id='${org}' AND type='inbound_sms' AND event_key<>'inbound_sms:${latest}';
    DO $$ BEGIN
      IF (SELECT count(*) FROM public.messages m JOIN private.contact_number_inbound_sms r
        ON (m.organization_id,m.provider_message_id,m.from_number,m.to_number)=
          (r.organization_id,r.provider_sid,r.phone_e164,r.number_snapshot)
        WHERE m.organization_id='${org}' AND m.contact_type='lead' AND m.lead_id=m.contact_id
          AND r.account_sid='${account}' AND r.ordinary AND NOT r.one_off_reply
          AND m.contact_id=CASE WHEN m.body='AF09-${agency}-control' THEN '${control}'::uuid ELSE '${lead}'::uuid END)<>3
        OR (SELECT count(*) FROM private.contact_number_inbound_sms WHERE organization_id='${org}')<>3
        OR (SELECT count(*) FROM public.contact_activities WHERE organization_id='${org}'
          AND activity_type='sms' AND description LIKE 'Received SMS: AF09-${agency}-%')<>3
        OR (SELECT count(*) FROM public.notifications WHERE organization_id='${org}' AND type='inbound_sms')<>3
        OR NOT EXISTS (SELECT FROM public.notifications WHERE organization_id='${org}'
          AND user_id='${users.owner.id}' AND event_key='inbound_sms:${latest}'
          AND body='${title(agency)} Primary: AF09-${agency}-latest' AND action_url='/contacts?contact=${lead}'
          AND NOT read AND dismissed_at IS NULL AND metadata->>'contact_id'='${lead}')
        THEN RAISE EXCEPTION 'Incorrect conversation fixture'; END IF;
    END $$;`;
}

// Run on the fixture side of the Docker pipe. The browser cannot supply SQL,
// actor IDs, network addresses or paths. Each marker can advance only one
// predetermined step on the fresh fixture after its normal UI transfer.
function transition(agency) {
  return `
    BEGIN;
    SET LOCAL lock_timeout='3s';
    DO $$ DECLARE lab uuid; expected uuid; BEGIN
      SELECT id INTO STRICT lab FROM public.organizations WHERE slug='af09-${agency}';
      SELECT id INTO STRICT expected FROM public.profiles WHERE organization_id=lab
        AND email='${address(agency,"receiver")}' AND role='Agent' AND NOT is_super_admin;
      IF current_database()<>'postgres' OR current_user<>'postgres'
        OR current_setting('agentflow.synthetic_channels',true) IS DISTINCT FROM 'on'
        OR current_setting('cron.launch_active_jobs',true) IS DISTINCT FROM 'off'
        OR NOT EXISTS (SELECT FROM private.twilio_provisioning_gate WHERE singleton AND NOT enabled)
        OR EXISTS (SELECT FROM private.workflow_engine_config WHERE supabase_url <> '')
        OR (SELECT count(*) FROM auth.users)<>8 OR (SELECT count(*) FROM public.profiles)<>8
        OR (SELECT count(*) FROM public.profiles WHERE organization_id=lab AND NOT is_super_admin)<>4
        OR (SELECT count(*) FROM public.leads WHERE organization_id=lab
              AND assigned_agent_id=expected AND user_id=expected)<>2
        OR EXISTS (SELECT FROM public.sms_dispatches) OR (SELECT count(*) FROM public.calls)<>${extended ? 4 : 0}
        THEN RAISE EXCEPTION 'Unexpected transition state'; END IF;
      ${extended ? `
        IF (SELECT count(*) FROM public.calls c JOIN public.profiles p
            ON p.id=c.agent_id AND p.organization_id=c.organization_id
            JOIN public.leads l ON l.organization_id=c.organization_id AND l.id=c.contact_id
            WHERE c.organization_id=lab AND l.user_id=expected AND c.contact_type='lead'
              AND ((l.last_name='Primary' AND p.email='${address(agency,"owner")}' AND c.duration=60)
                OR (l.last_name='Control' AND p.id=expected AND c.duration=90)))<>2
        THEN RAISE EXCEPTION 'Transfer changed call attribution'; END IF;
      ` : ""}
      UPDATE public.profiles SET role='Agent' WHERE organization_id=lab AND role='Team Leader'
        AND email='${address(agency,"leader")}' AND NOT is_super_admin RETURNING id INTO STRICT expected;
      IF NOT EXISTS (SELECT FROM auth.users WHERE id=expected AND raw_app_meta_data->>'role'='Agent')
        THEN RAISE EXCEPTION 'Role update did not propagate'; END IF;
      ${agency === member ? `
        UPDATE public.agency_group_members SET status='left'
          WHERE organization_id=lab AND role='member' AND status='active' RETURNING id INTO STRICT expected;
      ` : ""}
    END $$;
    COMMIT;`;
}

async function watch() {
  const remaining = [host, member];
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    if (!line.startsWith("AF09-transition ")) { console.log(line); continue; }
    const agency = remaining.shift();
    requireFixture(agency && line === "AF09-transition " + agency);
    stage = "isolated membership change " + agency;
    sql(transition(agency));
  }
  requireFixture(remaining.length === 0);
}

async function main() {
  const env = process.env;
  const watching = process.argv.length === 3 && process.argv[2] === "--watch";
  const platform = extended && process.argv.length === 3 && process.argv[2] === "--platform";
  requireFixture((watching || platform || process.argv.length === 2) && env.AF09_DISPOSABLE_STACK === revision &&
    env.PGOPTIONS === "-c agentflow.synthetic_channels=on" && env.PGPASSWORD &&
    /^af-auto-test-[0-9]+-db$/.test(env.AUTOMATIONS_DB_CONTAINER) && fstatSync(watching ? 0 : 1).isFIFO() &&
    !env.DEBUG && !env.NODE_DEBUG && !env.NODE_USE_ENV_PROXY && !env.DOCKER_HOST && !env.DOCKER_CONTEXT);
  const { settings } = await import("./fixture.mjs");
  requireFixture(settings.API_URL === "http://127.0.0.1:54340" &&
    settings.DB_CONTAINER === env.AUTOMATIONS_DB_CONTAINER);
  if (watching) return watch();
  if (platform) return platformExercise(settings);
  const agencies = ["cedar", "harbor"];
  const input = { revision, group: randomUUID() };
  for (const agency of agencies)
    input[agency] = { org: randomUUID(), lead: randomUUID(), control: randomUUID(), contacts: Array.from({length: 5}, () => randomUUID()), users: {} };

  stage = "fresh database";
  sql(prepare + agencies.map(key => `
    INSERT INTO public.organizations(id,name,slug)
      VALUES ('${input[key].org}','AF09 ${title(key)}','af09-${key}');`).join("\n") + "COMMIT;");
  for (const agency of agencies) {
    const { org, users } = input[agency];
    for (const key of Object.keys(roles)) {
      stage = `local Auth ${agency} ${key}`;
      users[key] = await createActor(settings, agency, key, org, key === "owner" ? users.leader.id : null);
    }
  }
  stage = "profile and history verification";
  sql(`BEGIN;
    DO $$ BEGIN
      IF (SELECT count(*) FROM auth.users)<>8 OR EXISTS (SELECT FROM auth.sessions)
        OR (SELECT count(*) FROM public.profiles)<>8
        OR NOT EXISTS (SELECT FROM private.automation_session_cutover WHERE singleton AND visibility_cutover_at<clock_timestamp())
        OR (SELECT count(*) FROM (VALUES ${agencies.map(key => actors(key,input[key])).join(",\n")})
           AS expected(id,org,email,first_name,last_name,role,upline)
           JOIN public.profiles p ON p.id=expected.id
           JOIN auth.users u ON u.id=p.id
           WHERE u.email=expected.email AND u.email_confirmed_at IS NOT NULL AND u.role='authenticated'
             AND u.raw_app_meta_data->>'organization_id'=expected.org::text
             AND u.raw_app_meta_data->>'role'=expected.role
             AND p.organization_id=expected.org AND p.email=expected.email AND p.status='Active'
             AND p.first_name=expected.first_name AND p.last_name=expected.last_name
             AND p.role=expected.role AND p.is_super_admin IS FALSE
             AND p.upline_id IS NOT DISTINCT FROM expected.upline)<>8
        THEN RAISE EXCEPTION 'Unexpected fixture identities'; END IF;
    END $$;
    UPDATE public.profiles SET onboarding_complete=true
      WHERE organization_id IN ('${input.cedar.org}','${input.harbor.org}');
    INSERT INTO private.communications_agreement_acceptances(actor_id,organization_id,version,terms_text)
      SELECT p.id,p.organization_id,t.version,t.terms_text
      FROM public.profiles p CROSS JOIN private.current_communications_agreement() t
      WHERE p.organization_id IN ('${input.cedar.org}','${input.harbor.org}');
    ${agencies.map(key => history(key,input[key])).join("\n")}
    ${extended ? agencies.map(key => reportAndLinkRows(key,input[key])).join("\n") : ""}
    INSERT INTO public.agency_groups(id,name,master_organization_id,created_by)
      VALUES ('${input.group}','AF09 Shared','${input[host].org}','${input[host].users.admin.id}');
    INSERT INTO public.agency_group_members(agency_group_id,organization_id,role,status)
      VALUES ('${input.group}','${input[host].org}','leader','active'),
             ('${input.group}','${input[member].org}','member','active');
    -- A private, synthetic listing only. No Storage service is in this history.
    INSERT INTO public.agency_group_resources(agency_group_id,uploaded_by_org_id,uploaded_by_user_id,title,file_url)
      VALUES ('${input.group}','${input[host].org}','${input[host].users.admin.id}',
              'AF09 Practice Sheet','${input.group}/practice.pdf');
    DO $$ BEGIN
      IF (SELECT count(*) FROM public.profiles WHERE onboarding_complete)<>8
        OR (SELECT count(*) FROM public.clients)<>6 OR (SELECT count(*) FROM public.recruits)<>4
        OR (SELECT count(*) FROM public.agency_group_members WHERE status='active')<>2
        OR (SELECT count(*) FROM private.communications_agreement_acceptances)<>8
        OR (SELECT count(*) FROM public.messages)<>${extended ? 16 : 6}
        OR EXISTS (SELECT FROM public.sms_dispatches) OR (SELECT count(*) FROM public.calls)<>${extended ? 4 : 0}
        OR EXISTS (SELECT FROM private.twilio_provisioning_operations)
        THEN RAISE EXCEPTION 'Unexpected browser fixture state'; END IF;
    END $$;
    COMMIT;`);
  process.stdout.write(JSON.stringify(input));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(() => {
  console.error("AgentFlow 09 fixture failed during " + stage);
  process.exitCode = 1;
});
