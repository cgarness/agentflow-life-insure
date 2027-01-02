// Standalone Node + Playwright. Requires the disposable stack described in
// docs/operations/agentflow-09-acceptance.md. No login stubs, saved sessions or sender calls.
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { text } from "node:stream/consumers";
import type { Browser, Download, Page, Response } from "playwright-core";

const app = "http://127.0.0.1:8089";
const api = "http://127.0.0.1:54340";
// Shared disposable fixture identifier. run.sh verifies the actual inputs before build.
const revision = "e9fc3d9a730e336b967ad70334e2de52eb412927";
const roles = { admin: "Admin", leader: "Team Leader", owner: "Agent", receiver: "Agent" } as const;
type Role = keyof typeof roles;
const actors = Object.keys(roles) as Role[];
const agencies = ["cedar", "harbor"] as const;
const extended = process.env.AF09_EXTENDED === "1";
const order = extended ? [...agencies].reverse() : agencies;
type Agency = typeof agencies[number];
type User = { id: string; password: string };
type Fixture = { org: string; lead: string; control: string; contacts: string[]; users: Record<Role, User> };
type Input = { revision: string; group: string } & Record<Agency, Fixture>;
type Platform = { revision: string; org: string; target: string; actor: User; backupCode: string };
const label = (agency: Agency, role: Role | "platform") => "af09-" + agency + "-" + role + "@example.invalid";
const marker = (agency: Agency, kind: string) => "AF09-" + agency + "-" + kind;
let stage = "isolation";
// Only allowlisted operation names, methods and status codes may reach the log.
const observations = new Map<string, number>();
const activeRole = new WeakMap<Page, Role>();
const observed = new Map([
  ["/rest/v1/rpc/get_my_account_verification", "account verification"],
  ["/rest/v1/rpc/get_my_communications_agreement", "agreement"],
  ["/rest/v1/profiles", "profile"], ["/rest/v1/role_permissions", "permissions"],
  ["/rest/v1/rpc/automation_session_context", "session"],
  ["/rest/v1/rpc/preview_contact_numbers", "numbers"],
  ["/auth/v1/token", "login"], ["/auth/v1/logout", "logout"],
  ["/rest/v1/rpc/global_search", "search"], ["/rest/v1/agency_group_members", "membership"],
  ["/rest/v1/rpc/get_leaderboard_snapshot", "standings"], ["/rest/v1/rpc/get_report_scope_v3", "report scope"],
  ["/rest/v1/rpc/get_report_summary_v3", "summary"], ["/rest/v1/agency_group_resources", "resources"],
  ["/rest/v1/leads", "leads"], ["/rest/v1/notifications", "alerts"],
  ["/rest/v1/rpc/conversation_inbox_revision", "inbox"], ["/rest/v1/messages", "history"],
]);

function validate(data: Input) {
  assert.equal(data.revision, revision);
  const ids = new Set<string>();
  const secrets = new Set<string>();
  const add = (id: string) => {
    assert(typeof id === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id));
    assert(!ids.has(id) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(id));
    ids.add(id);
  };
  add(data.group);
  for (const agency of agencies) {
    const x = data[agency];
    add(x.org); add(x.lead); add(x.control);
    assert(Array.isArray(x.contacts) && x.contacts.length === 5);
    x.contacts.forEach(add);
    assert.deepEqual(Object.keys(x.users).sort(), [...actors].sort());
    for (const role of actors) {
      const user = x.users[role];
      add(user.id);
      assert(typeof user.password === "string" && user.password.length >= 16 && user.password.length <= 128);
      assert(!secrets.has(user.password));
      secrets.add(user.password);
    }
  }
}

const factorOperation = /^\/auth\/v1\/factors\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/(challenge|verify)$/;

function permit(address: string, method: string, platform = false) {
  if (!URL.canParse(address)) return false;
  const url = new URL(address);
  if (url.username || url.password || url.protocol !== "http:") return false;
  if (url.origin === app) return ["GET", "HEAD"].includes(method);
  if (url.origin !== api) return false;
  if (/^\/rest\/v1\/(messages|sms_dispatches)(?:\/|$)/.test(url.pathname)) return ["GET", "HEAD", "OPTIONS"].includes(method);
  if (url.pathname.startsWith("/rest/v1/")) return ["GET", "POST", "HEAD", "PATCH", "OPTIONS"].includes(method);
  if (platform && factorOperation.test(url.pathname)) return ["POST", "OPTIONS"].includes(method);
  if (url.pathname === "/auth/v1/user") return ["GET", "OPTIONS"].includes(method);
  return ["/auth/v1/token", "/auth/v1/logout"].includes(url.pathname) && ["POST", "OPTIONS"].includes(method);
}

function isApi(r: Response, path: string, method = "POST") {
  const u = new URL(r.url());
  return u.origin === api && u.pathname === path && r.request().method() === method && r.ok();
}

function assignment(url: URL, body: Record<string, unknown>, fixture: Fixture) {
  return url.searchParams.get("id") === "eq." + fixture.lead &&
    body.assigned_agent_id === fixture.users.receiver.id && body.user_id === fixture.users.receiver.id;
}

async function open(browser: Browser, problems: Set<string>, fixture: Fixture | null, role: Role | "platform") {
  const context = await browser.newContext({
    // Give Chromium a known network state on a loopback-only host. The browser
    // still has no interface to the outside. Only the two local sockets work.
    offline: true, viewport: { width: 1440, height: 1000 }, acceptDownloads: true, serviceWorkers: "block",
  });
  await context.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "PATCH" && url.pathname === "/rest/v1/leads") {
      let valid = false;
      try { valid = role === "admin" && !!fixture && assignment(url, request.postDataJSON(), fixture); }
      catch { /* Refuse an unreadable assignment. */ }
      if (!valid) {
        problems.add("unexpected lead update");
        return route.abort("blockedbyclient");
      }
    }
    if (permit(request.url(), request.method(), role === "platform")) return route.continue();
    // The pinned index links Inter. Block its stylesheet like every external request.
    if (url.origin === "https://fonts.googleapis.com" && url.pathname === "/css2" &&
        request.resourceType() === "stylesheet" && request.method() === "GET") return route.abort("blockedbyclient");
    // Background phone, preview and mail functions are not part of this exercise.
    if (url.origin !== api || !url.pathname.startsWith("/functions/v1/")) problems.add("unexpected destination");
    if (url.pathname === "/functions/v1/twilio-sms" && request.method() === "POST") {
      try {
        if (request.postDataJSON()?.action !== "preview") problems.add("unexpected send");
      } catch { problems.add("unexpected send"); }
    }
    return route.abort("blockedbyclient");
  });
  // No row notifications. The app must observe the transfer through authorized reads.
  await context.routeWebSocket(/.*/, socket => {
    if (!["ws://127.0.0.1:54340", "ws://127.0.0.1:8089"].includes(new URL(socket.url()).origin)) {
      problems.add("unexpected socket");
    }
    return socket.close();
  });
  const page = await context.newPage();
  page.on("download", download => {
    const file = download.suggestedFilename();
    const expected = download.url().startsWith("blob:" + app + "/") && (
      /^(?:leaderboard-today|report-summary-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2})\.csv$/.test(file) ||
      (extended && /^agent-performance-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/.test(file)));
    if (!expected) { problems.add("unexpected download"); void download.cancel().catch(() => {}); }
  });
  await context.setOffline(false);
  await page.waitForFunction(() => navigator.onLine && !document.hidden);
  const note = (key: string) => observations.set(key, (observations.get(key) ?? 0) + 1);
  page.on("pageerror", e => {
    const type = ["TypeError", "ReferenceError", "SyntaxError"].includes(e.name) ? e.name : "other";
    note(role + " page error " + type);
  });
  page.on("requestfailed", request => {
    const name = observed.get(new URL(request.url()).pathname);
    if (name) note((activeRole.get(page) ?? role) + " " + name + " transport failure");
  });
  page.on("response", response => {
    if (response.request().resourceType() === "document") note(role + " document " + response.status());
    const name = observed.get(new URL(response.url()).pathname);
    const method = response.request().method();
    if (!name || !["GET", "POST", "PATCH"].includes(method)) return;
    const key = (activeRole.get(page) ?? role) + " " + name + " " + method + " " + response.status();
    note(key);
  });
  page.setDefaultTimeout(30000);
  return page;
}

async function login(page: Page, agency: Agency, role: Role | "platform", user: User, backupCode?: string) {
  if (role !== "platform") activeRole.set(page, role);
  // The second sign-in uses the still-mounted login page after normal logout.
  if (page.url() === "about:blank") await page.goto(app + "/login", { waitUntil: "domcontentloaded" });
  await page.waitForURL(u => u.origin === app && u.pathname === "/login");
  await page.locator("#login-email").fill(label(agency, role));
  await page.locator("#login-password").fill(user.password);
  const decision = (step: string) => page.waitForResponse(async r => {
    if (!isApi(r, "/rest/v1/rpc/get_my_account_verification")) return false;
    const data = await r.json();
    return data.actor_id === user.id && data.active === true && data.owner === (role === "platform") && data.step === step;
  });
  await Promise.all([
    decision(role === "platform" ? "challenge" : "ready"),
    page.waitForResponse(r => isApi(r, "/auth/v1/token") && new URL(r.url()).searchParams.get("grant_type") === "password"),
    page.getByRole("button", { name: /^sign in$/i }).click(),
  ]);
  if (role === "platform") {
    stage = "owner backup verification before View As";
    assert(extended && typeof backupCode === "string" && /^\d{6}$/.test(backupCode));
    const field = page.getByLabel("Verification code", { exact: true });
    await field.waitFor();
    assert.equal(await page.getByRole("button", { name: /^Account menu,/ }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "View As", exact: true }).count(), 0);
    assert.equal(await page.getByRole("checkbox", { name: "Trust this device for 30 days" }).count(), 0);
    const [factor] = await page.getByLabel("Authenticator", { exact: true }).selectOption({ label: "Backup" });
    const path = "/auth/v1/factors/" + factor;
    await field.fill(backupCode);
    await Promise.all([
      page.waitForResponse(r => isApi(r, path + "/challenge")),
      page.waitForResponse(r => isApi(r, path + "/verify")),
      decision("ready"),
      page.getByRole("button", { name: "Verify code", exact: true }).click(),
    ]);
  }
  stage = agency + " " + role + " dashboard and account";
  await page.waitForURL(u => u.origin === app && u.pathname === "/dashboard");
  const menu = page.getByRole("button", { name: /^Account menu,/ });
  await menu.click();
  await page.getByText(label(agency, role), { exact: true }).first().waitFor();
  assert.equal(await page.getByRole("button", { name: "View As", exact: true }).count(), role === "platform" ? 1 : 0);
  await menu.click();
}

async function verifiedRead(page: Page, fixture: Fixture, role: Role) {
  const response = await page.waitForResponse(r => {
    if (!isApi(r, "/rest/v1/rpc/conversation_inbox_revision")) return false;
    const body = r.request().postDataJSON();
    return body.p_actor === fixture.users[role].id && body.p_viewer === body.p_actor &&
      body.p_org === fixture.org && body.p_role === roles[role];
  });
  assert.match(await response.json(), /^[a-f0-9]{32}:[a-f0-9]{32}$/);
}

// A failed deep-link request also shows the denial screen. Require a successful,
// org-filtered query with the expected rows before counting any result.
async function scopedLead(page: Page, fixture: Fixture, id: string, visible: boolean) {
  const response = await page.waitForResponse(r => {
    if (!isApi(r, "/rest/v1/leads", "GET")) return false;
    const search = new URL(r.url()).searchParams;
    return search.get("id") === "in.(" + id + ")" && search.get("organization_id") === "eq." + fixture.org;
  });
  const rows = await response.json();
  assert(Array.isArray(rows));
  assert.deepEqual(rows.map(row => row.id), visible ? [id] : []);
}

async function navigate(page: Page, fixture: Fixture, role: Role, id: string, visible: boolean) {
  const step = stage;
  stage = step + " / direct load";
  await Promise.all([
    scopedLead(page, fixture, id, visible),
    (async () => {
      const response = await page.goto(app + "/conversations?contactId=" + id, { waitUntil: "domcontentloaded" });
      assert(response?.ok());
      stage = step + " / profile";
      await page.getByRole("button", { name: /^Account menu,/ }).waitFor();
      stage = step + " / scoped read";
      assert(await page.evaluate(() => navigator.onLine && !document.hidden));
    })(),
  ]);
  stage = step + " / recheck";
  await verifiedRead(page, fixture, role);
}

const preview = (page: Page, value: string) => page.locator("button").filter({ hasText: value });
const thread = (page: Page, value: string) =>
  page.locator("div.whitespace-pre-wrap").and(page.getByText(value, { exact: true }));
const composer = (page: Page) => page.getByPlaceholder("Type SMS message…", { exact: true });

async function allowed(page: Page, agency: Agency, kind = "history") {
  await thread(page, marker(agency, kind)).waitFor();
  if (kind === "history") await thread(page, marker(agency, "latest")).waitFor();
  if (extended && kind === "history") {
    await thread(page, marker(agency, "legacy")).waitFor();
    await absent(page, agency, ["wrongtype", "untyped"]);
  }
  await preview(page, marker(agency, kind === "history" ? "latest" : kind)).waitFor();
}

// Copied destinations and old lead references cannot identify the audience.
// Observe successful thread reads, not a timeout or an empty/error screen.
async function typedHistory(page: Page, agency: Agency, fixture: Fixture, role: Role) {
  const cases = [
    { kind: "client", id: fixture.contacts[1], name: "ClientB", roles: ["admin","receiver"] },
    { kind: "recruit", id: fixture.contacts[3], name: "RecruitA", roles: ["admin","leader","owner"] },
  ];
  for (const { kind, id, name, roles: readers } of cases) {
    const item = preview(page, marker(agency, kind));
    if (!readers.includes(role)) {
      assert.equal(await item.count(), 0);
      continue;
    }
    await item.getByText(agencyTitle(agency) + " " + name, { exact: true }).waitFor();
    const [reply] = await Promise.all([
      page.waitForResponse(r => isApi(r, "/rest/v1/messages","GET") &&
        new URL(r.url()).searchParams.get("or") === "(lead_id.eq." + id + ",contact_id.eq." + id + ")"),
      item.click(),
    ]);
    const rows = await reply.json();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].contact_id, id);
    assert.equal(rows[0].organization_id, fixture.org);
    assert.equal(rows[0].contact_type, kind);
    assert.equal(rows[0].body, marker(agency, kind));
    await thread(page, marker(agency, kind)).waitFor();
    await absent(page, agency, ["wrongtype", "untyped"]);
  }
}

// Match the deployed request body and original intent ID format. The browser
// must not submit the shelved protocol even when the caller is authorized.
function currentIntent(data: Record<string, unknown>, f: Fixture, agency: Agency) {
  return data.organization_id === f.org && data.actor_id === f.users.owner.id && data.view_as === false &&
    data.contact_type === "lead" && data.contact_id === f.lead && data.lead_id === f.lead &&
    data.to === (agency === "cedar" ? "+12025550111" : "+12065550111") &&
    typeof data.request_id === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(data.request_id) &&
    data.body === marker(agency, "pending") && !("manual_v2" in data) && !("first_use" in data);
}

// Only a local browser request can reach this handler. Neither the synthetic
// request nor a response reaches an Edge function. The default route still
// blocks every other function request. Hold until the former owner loses access.
async function holdIntent(page: Page, agency: Agency, f: Fixture, problems: Set<string>) {
  const destination = api + "/functions/v1/twilio-sms";
  const body = marker(agency, "pending");
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let count = 0;
  await page.route(destination, async route => {
    const request = route.request();
    if (request.method() !== "POST") return route.fallback();
    const value = request.postDataJSON();
    if (value?.action === "preview") return route.fallback();
    if (++count !== 1 || !value || !currentIntent(value, f, agency)) {
      problems.add("unexpected local submission");
      return route.abort("blockedbyclient");
    }
    await held;
    return route.abort("failed");
  });
  await composer(page).fill(body);
  const [access, request] = await Promise.all([
    page.waitForResponse(r => {
      if (!isApi(r, "/rest/v1/rpc/manual_sms_contact_access")) return false;
      const args = r.request().postDataJSON();
      return args.p_id === f.lead && args.p_type === "lead" && args.p_org === f.org;
    }),
    page.waitForRequest(r => r.url() === destination && r.method() === "POST" &&
      r.postDataJSON()?.body === body),
    page.locator('button[title="Send SMS"]').click(),
  ]);
  assert.equal(await access.json(), true);
  assert(currentIntent(request.postDataJSON(), f, agency));
  await page.getByText(body, { exact: true }).first().waitFor();
  return async () => {
    const settled = page.waitForEvent("requestfailed", r => r === request);
    release();
    await settled;
    assert.equal(count, 1);
    await absent(page, agency);
  };
}

async function absent(page: Page, agency: Agency, kinds = ["history", "latest", "draft", "legacy", "wrongtype", "untyped", "pending"]) {
  const text = await page.locator("body").textContent();
  assert(text !== null && kinds.every(k => !text.includes(marker(agency, k))));
  assert.equal(await page.locator("textarea").evaluateAll((nodes, v) => nodes.some(n => (n as HTMLTextAreaElement).value === v), marker(agency, "draft")), false);
}

async function denied(page: Page, agency: Agency) {
  await page.getByRole("heading", { name: "Conversation not available", exact: true }).waitFor();
  // A loading, missing or failed sidebar is not evidence of successful denial.
  const ready = extended ? /AF09-(?:cedar|harbor)-(?:latest|control|recruit|client)/ : /AF09-(?:cedar|harbor)-(?:latest|control)/;
  await page.locator("button").filter({ hasText: ready })
    .or(page.getByText("No conversations found.", { exact: true })).first().waitFor();
  await absent(page, agency);
  assert.equal(await composer(page).count(), 0);
}

const drawer = (page: Page) => page.locator("#notifications-drawer");
const smsAlert = (page: Page) => drawer(page).locator("button").filter({ hasText: "New Text Message" });
const bell = (page: Page) => page.locator('button[aria-controls="notifications-drawer"]');

async function ownerAlert(page: Page, fixture: Fixture, read: boolean) {
  const [verified] = await Promise.all([
    page.waitForResponse(r => checkedAlerts(r, fixture)),
    bell(page).click(),
  ]);
  const rows = await verified.json();
  assert(Array.isArray(rows) && rows.length === 1);
  const row = rows[0];
  assert(!("body" in row) && !("action_url" in row) && !("event_key" in row));
  assert(row.metadata?.contact_id === fixture.lead && row.metadata?.contact_type === "lead" &&
    row.user_id === fixture.users.owner.id && row.organization_id === fixture.org && row.read === read);
  const item = smsAlert(page);
  await item.waitFor();
  assert.equal(await item.locator('[aria-label="Unread"]').count(), read ? 0 : 1);
  assert(!/AF09-|Cedar Primary|Harbor Primary/.test(await item.innerText()));
  return row.id as string;
}

function checkedAlerts(r: Response, fixture: Fixture) {
  if (!isApi(r, "/rest/v1/notifications", "GET")) return false;
  const params = new URL(r.url()).searchParams;
  return params.get("type") === "eq.inbound_sms" && params.get("organization_id") === "eq." + fixture.org &&
    params.get("user_id") === "eq." + fixture.users.owner.id && params.get("id")?.startsWith("in.(") === true;
}

async function readAlert(page: Page, fixture: Fixture) {
  const id = await ownerAlert(page, fixture, false);
  await Promise.all([
    page.waitForResponse(r => {
      if (!isApi(r, "/rest/v1/notifications", "PATCH")) return false;
      const params = new URL(r.url()).searchParams;
      return params.get("id") === "eq." + id && params.get("user_id") === "eq." + fixture.users.owner.id &&
        r.request().postDataJSON()?.read === true;
    }),
    page.waitForURL(u => u.origin === app && u.pathname === "/leads/" + fixture.lead),
    smsAlert(page).click(),
  ]);
  await drawer(page).waitFor({ state: "detached" });
  return id;
}

async function alertRevoked(page: Page, fixture: Fixture, id: string) {
  // The mounted drawer rechecks every 12 seconds. A failed or missing read cannot pass.
  await page.waitForResponse(async r => {
    if (!checkedAlerts(r, fixture) || new URL(r.url()).searchParams.get("id") !== "in.(" + id + ")") return false;
    const rows = await r.json();
    return Array.isArray(rows) && rows.length === 0;
  });
  await smsAlert(page).waitFor({ state: "detached" });
  await drawer(page).waitFor();
  await page.keyboard.press("Escape");
  await drawer(page).waitFor({ state: "detached" });
}

async function prepareTransfer(admin: Page, fixture: Fixture) {
  await admin.goto(app + "/leads/" + fixture.lead, { waitUntil: "domcontentloaded" });
  // The edit button appears before the editor finishes loading and resets its mode.
  const assignmentLabel = admin.locator("label").filter({ hasText: /^Assigned Agent$/ });
  await assignmentLabel.waitFor();
  await admin.getByRole("button", { name: /^edit$/i }).click();
  const field = assignmentLabel.locator("..").locator("select");
  const next = fixture.users.receiver.id;
  await field.locator('option[value="' + fixture.users.owner.id + '"]').waitFor({ state: "attached" });
  assert.equal(await field.inputValue(), fixture.users.owner.id);
  await field.selectOption({ value: next });
  return async () => {
    const [saved] = await Promise.all([
      admin.waitForResponse(r => isApi(r, "/rest/v1/leads", "PATCH") &&
        new URL(r.url()).searchParams.get("id") === "eq." + fixture.lead),
      admin.getByRole("button", { name: /^save$/i }).click(),
    ]);
    const url = new URL(saved.url());
    assert(assignment(url, saved.request().postDataJSON(), fixture));
    const row = await saved.json();
    assert(row.id === fixture.lead && row.organization_id === fixture.org && assignment(url, row, fixture));
    await field.waitFor({ state: "detached" });
  };
}

async function signOut(page: Page, agency: Agency) {
  await page.getByRole("button", { name: /^Account menu,/ }).click();
  await Promise.all([
    page.waitForResponse(r => isApi(r, "/auth/v1/logout")),
    page.getByRole("button", { name: "Logout", exact: true }).click(),
  ]);
  await page.locator("#login-email").waitFor();
  await absent(page, agency, ["history", "latest", "draft", "control"]);
}

const agencyTitle = (agency: Agency) => agency === "cedar" ? "Cedar" : "Harbor";
const searchBox = (page: Page) => page.getByPlaceholder("Search contacts, campaigns, conversations...", { exact: true });
const searchButtons = (page: Page) => page.locator("header button").filter({ hasText: /(?:Cedar|Harbor) (?:Primary|Control|Personal|(?:Client|Recruit)[AB])/ });

// An explicit ledger independent of both the current UI and database responses.
// Each actor must see *exactly* these rows including their IDs and types.
function expectedSearch(f: Fixture, role: Role, moved: boolean, reduced = false) {
  const records = [
    ["lead", f.lead, "Primary"], ["lead", f.control, "Control"],
    ["client", f.contacts[0], "ClientA"], ["client", f.contacts[1], "ClientB"],
    ["client", f.contacts[2], "Personal"], ["recruit", f.contacts[3], "RecruitA"],
    ["recruit", f.contacts[4], "RecruitB"],
  ];
  const indices = reduced ? [4] :
    { admin: [0,1,2,3,4,5,6], leader: moved ? [2,4,5] : [0,2,4,5],
      owner: moved ? [2,5] : [0,2,5], receiver: moved ? [0,1,3,6] : [1,3,6] }[role];
  return indices.map(i => records[i]);
}

async function search(page: Page, agency: Agency, query: string, expected: string[][], keep = false) {
  const box = searchBox(page);
  const [reply] = await Promise.all([
    page.waitForResponse(r => isApi(r, "/rest/v1/rpc/global_search") &&
      r.request().postDataJSON()?.search_query === query),
    box.fill(query),
  ]);
  const rows = await reply.json();
  assert(Array.isArray(rows));
  const wanted = expected.map(([type, id, name]) => [type, id, agencyTitle(agency) + " " + name]);
  assert.deepEqual(rows.map(r => [r.result_type, r.id, r.title]).sort(), wanted.sort());
  const results = searchButtons(page);
  if (!expected.length) {
    await page.getByText("No results for “" + query + "”", { exact: true }).waitFor();
  } else {
    for (const [, , name] of wanted) await results.getByText(name, { exact: true }).waitFor();
  }
  assert.equal(await results.count(), expected.length);
  if (!keep) await box.press("Escape");
}

async function report(page: Page, fixture: Fixture, role: Role | "demoted", agency: Agency) {
  assert.equal(activeRole.get(page), role === "demoted" ? "leader" : role);
  const go = () => page.goto(app + "/reports", { waitUntil: "domcontentloaded" });
  if (role === "owner" || role === "receiver" || role === "demoted") {
    await go();
    await page.getByRole("heading", { name: "Access Denied", exact: true }).waitFor();
    assert.equal(await page.locator("[data-reports-workspace]").count(), 0);
    assert.equal(await page.getByRole("button", { name: /^Export/ }).count(), 0);
    return;
  }
  const [scope, summary] = await Promise.all([
    page.waitForResponse(r => isApi(r, "/rest/v1/rpc/get_report_scope_v3")),
    page.waitForResponse(r => isApi(r, "/rest/v1/rpc/get_report_summary_v3")), go(),
  ]);
  const s = await scope.json();
  const totals = await summary.json();
  const allowed = (role === "admin" ? actors : ["leader", "owner"] as Role[]).map(k => fixture.users[k].id).sort();
  assert.equal(s.self_id, fixture.users[role].id);
  assert.equal(s.scope, role === "admin" ? "organization" : "team");
  assert.equal(s.can_export, true);
  assert.deepEqual(s.agents.map((v: {id:string}) => v.id).sort(), allowed);
  assert.equal(totals.scope, s.scope);
  const attempts = extended ? (role === "admin" ? 2 : 1) : 0;
  assert.equal(totals.call_population.attempts, attempts);
  assert.equal(totals.metrics.find((m: {id:number}) => m.id === 5)?.value, attempts);
  assert.deepEqual(totals.by_agent.map((v: {agent_id:string}) => v.agent_id).sort(), allowed);
  assert.equal(totals.metrics.find((m: {id:number}) => m.id === 2)?.value, 0);
  await page.locator("#reports-scope-panel").waitFor();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("menuitem", { name: "Report summary CSV", exact: true }).click(),
  ]);
  const csv = await readExport(download, /^report-summary-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/);
  assert(csv.includes('"Scope","' + (role === "admin" ? "Organization" : "Your team") + '"'));
  assert(csv.includes('"Time zone","America/Los_Angeles"'));
  assert(csv.includes('"Metric ID","Metric","Status","In progress","Value"'));
  assert.match(csv, /^2,"Policies sold","available","","0",/m);
  assert.match(csv, new RegExp('^5,"Calls","available","","' + attempts + '",', "m"));
  assert(!/AF09-|Cedar|Harbor|@example|[a-f0-9]{8}-[a-f0-9]{4}-/i.test(csv));
  if (!extended) return;
  const expected = (role === "admin" ? actors : ["leader", "owner"] as Role[]).map(key => {
    const seconds = key === "owner" ? 60 : key === "receiver" ? 90 : 0;
    const name = agencyTitle(agency) + " " + key[0].toUpperCase() + key.slice(1);
    const row = totals.by_agent.find((r: {agent_id:string}) => r.agent_id === fixture.users[key].id);
    assert.equal(row.name, name);
    const metric = (id:number) => row.metrics.find((m: {id:number}) => m.id === id)?.value;
    assert.equal(metric(5), Number(seconds > 0));
    assert.equal(metric(24), seconds);
    return [name, String(Number(seconds > 0)), String(seconds)];
  });
  const [byAgent] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("button", { name: "Export Agent performance CSV", exact: true }).click(),
  ]);
  const detail = await readExport(byAgent, /^agent-performance-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/);
  assert(!/AF09-|@example|Primary|Client[AB]|Recruit[AB]|recording|[a-f0-9]{8}-[a-f0-9]{4}-/i.test(detail));
  const lines = detail.trimEnd().split(/\r?\n/);
  const start = lines.findIndex(l => l.startsWith('"Agent","Policies sold","Annual premium (AP)","Calls",'));
  assert(start > 0);
  // This fixture's names and numeric values contain no separators.
  assert.deepEqual(lines.slice(start + 1).map(line => {
    const cells = line.split(",").map(c => c.replace(/^"|"$/g, ""));
    assert.equal(cells.length, 10);
    return [cells[0], cells[3], cells[9]];
  }).sort(), expected.sort());
}

// Playwright keeps these synthetic files inside the read-only container's tmpfs.
// Only the two UI-generated Blob downloads are allowed. No link is opened.
async function readExport(download: Download, name: RegExp) {
  try {
    assert.match(download.suggestedFilename(), name);
    assert(download.url().startsWith("blob:" + app + "/"));
    const stream = await download.createReadStream();
    assert(stream);
    const csv = (await text(stream)).replace(/^\uFEFF/, "");
    assert(csv.length > 0 && csv.length < 150000);
    return csv;
  } finally { await download.delete(); }
}

async function rankings(page: Page, data: Input, agency: Agency, joined: boolean) {
  const list = page.getByRole("table", {name: /^Full rankings by/});
  const count = joined ? 8 : 4;
  await list.getByRole("row").nth(count).waitFor();
  if (!joined) await list.getByRole("row").nth(count + 1).waitFor({state:"detached"});
  assert.equal(await list.getByRole("row").count(), count + 1);
  const [download] = await Promise.all([
    page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV", exact: true }).click(),
  ]);
  const csv = await readExport(download, /^leaderboard-today\.csv$/);
  const [header, ...rows] = csv.trimEnd().split(/\r?\n/);
  assert.equal(rows.length, count);
  assert(header.startsWith('"Rank","Agent","Agent ID","Organization","Organization ID","Calls Made"'));
  assert(!/AF09-|@example|Practice Sheet|2025550|(?:Client|Recruit)[AB]|recording/i.test(csv));
  // Fixture names and labels contain neither quotes nor commas.
  const expected = (joined ? agencies : [agency]).flatMap(a => actors.map(role => [data[a].users[role].id, data[a].org]));
  const ids = rows.map(line => {
    const cells = line.split(",").map(v => v.slice(1,-1));
    assert.equal(cells.length, 23);
    const hit = agencies.find(a => data[a].org === cells[4]);
    assert(hit);
    const seconds = extended ? (cells[2] === data[hit].users.owner.id ? 60 :
      cells[2] === data[hit].users.receiver.id ? 90 : 0) : 0;
    assert.deepEqual(cells.slice(5,11), [seconds ? "1" : "0","0","0.00","0","0",String(seconds)]);
    assert.equal(cells[18], joined ? data.group : "");
    assert.equal(cells[19], "current");
    return [cells[2],cells[4]];
  });
  assert.deepEqual(ids.sort(), expected.sort());
}

async function accessChanges(pages: Record<Role, Page>, data: Input, agency: Agency) {
  const { admin, owner, leader } = pages;
  const f = data[agency];
  const other = agency === "cedar" ? "harbor" : "cedar";
  stage = agency + " shared standings and exports";
  await owner.goto(app + "/leaderboard", { waitUntil: "domcontentloaded" });
  await rankings(owner, data, agency, false);
  const group = owner.getByRole("button", { name:"AF09 Shared", exact:true });
  const [snapshot] = await Promise.all([
    owner.waitForResponse(r => isApi(r,"/rest/v1/rpc/get_leaderboard_snapshot") &&
      r.request().postDataJSON().p_group_id === data.group),
    group.click(),
  ]);
  const board = await snapshot.json();
  assert(board.organization_id === f.org && board.group_id === data.group && board.rows.length === 8);
  assert(!/recording|contact_id|contact_name|campaign_id|coaching_notes/.test(JSON.stringify(board)));
  await rankings(owner, data, agency, true);
  stage = agency + " listed media and membership";
  await admin.goto(app + "/settings?section=agency-group", {waitUntil:"domcontentloaded"});
  const listing = admin.getByRole("button", { name:"AF09 Practice Sheet", exact:true });
  await listing.waitFor();
  const host = agency === order[0];
  for (const name of ["Rename", "Delete group", "Send Invite", "Leave Group"]) {
    const expected = name === "Leave Group" ? !host : host;
    assert.equal(await admin.getByRole("button", { name, exact: true }).count(), Number(expected));
  }
  assert.equal(await admin.locator("label").filter({hasText:/^\s*Upload\s*$/}).locator('input[type="file"]').count(), Number(host));
  console.log(agency + " group controls verified as " + (host ? "host" : "member"));
  stage = agency + " leader downgrade with open search";
  const term = agencyTitle(agency);
  await search(leader, agency, term, expectedSearch(f, "leader", true), true);
  // The tightly scoped fixture observer consumes this exact line on stdout.
  const revoked = leader.waitForResponse(async r => isApi(r,"/rest/v1/rpc/global_search") &&
    r.request().postDataJSON().search_query===term && (await r.json()).length===0);
  console.log("AF09-transition " + agency);
  await revoked;
  await leader.getByText("No results for “" + term + "”",{exact:true}).waitFor();
  assert.equal(await searchButtons(leader).count(),0);
  await searchBox(leader).press("Escape");
  await signOut(leader,agency);
  await login(leader,agency,"leader",f.users.leader);
  stage = agency + " demoted owner-only search after fresh login";
  await search(leader,agency,term,expectedSearch(f,"leader",true,true));
  await report(leader,f,"demoted",agency); // Newly demoted Agent lacks Reports.
  if (agency === order[1]) {
    stage = agency + " removal from active views";
    await listing.waitFor({ state: "detached" });
    await admin.getByText("Create an Agency Group", { exact:true }).waitFor();
    await group.waitFor({ state: "detached" });
    await rankings(owner, data, agency, false);
    assert(!(await owner.getByRole("table",{name:/^Full rankings by/}).innerText()).includes(agencyTitle(other)));
    await admin.reload({waitUntil:"domcontentloaded"});
    await admin.getByText("Create an Agency Group",{exact:true}).waitFor();
    assert.equal(await listing.count(),0);
  } else {
    await listing.waitFor();
  }
  console.log(agency + " signed-in search, Reports scope, synthetic CSVs, membership and role reduction checked");
}

async function exercise(browser: Browser, data: Input, agency: Agency, problems: Set<string>) {
  const fixture = data[agency];
  const other = agency === "cedar" ? "harbor" : "cedar";
  const pages = {} as Record<Role, Page>;
  let alertId: string | undefined;
  try {
    for (const role of actors) {
      stage = agency + " " + role + " sign-in";
      const page = pages[role] = await open(browser, problems, fixture, role);
      await login(page, agency, role, fixture.users[role]);
      if (role === "owner") {
        stage = agency + " unread alert and contact link";
        alertId = await readAlert(page, fixture);
      }
      // A working header alone does not prove that permissions have loaded.
      // Verify the inbox from the visible menu before exercising hard links.
      stage = agency + " " + role + " sidebar";
      await Promise.all([
        verifiedRead(page, fixture, role),
        page.locator('a[href="/conversations"]:visible').first().click(),
      ]);
      stage = agency + " " + role + " preview";
      await preview(page, marker(agency, role === "receiver" ? "control" : "latest")).waitFor();
      await absent(page, other, ["history", "latest", "control"]);
      if (extended) {
        stage = agency + " " + role + " typed history";
        await typedHistory(page, agency, fixture, role);
      }
      stage = agency + " " + role + " permitted thread";
      await navigate(page, fixture, role, role === "receiver" ? fixture.control : fixture.lead, true);
      await allowed(page, agency, role === "receiver" ? "control" : "history");
      await absent(page, other, ["history", "latest", "control"]);
      stage = agency + " " + role + " typed search and shared phone";
      const expected = expectedSearch(fixture,role,false);
      await search(page, agency, agencyTitle(agency), expected);
      await search(page, agency, agencyTitle(other), []);
      await search(page, agency, "2025550141", expected.filter(row => row[1] === fixture.contacts[0]));
      stage = agency + " " + role + " cross-agency denial";
      await navigate(page, fixture, role, data[other].lead, false);
      await denied(page, other);
      stage = agency + " " + role + " assigned scope";
      await navigate(page, fixture, role, fixture.lead, role !== "receiver");
      if (role === "receiver") await denied(page, agency);
      else await allowed(page, agency);
      console.log(agency + " " + role + " normal login, positive control and cross-agency denial passed");
    }
    const { admin, leader, owner, receiver } = pages;
    stage = agency + " lead editor";
    const save = await prepareTransfer(admin, fixture);
    stage = agency + " open draft";
    await composer(owner).waitFor();
    await owner.getByText("Texting unavailable.", { exact: true }).waitFor({ state: "detached" });
    const settle = extended ? await holdIntent(owner, agency, fixture, problems) : null;
    await composer(owner).fill(marker(agency, "draft"));
    await verifiedRead(owner, fixture, "owner");
    assert.equal(await composer(owner).inputValue(), marker(agency, "draft"));
    stage = agency + " offline";
    await receiver.context().setOffline(true);
    await receiver.waitForFunction(() => !navigator.onLine);
    await receiver.getByText("Couldn’t verify conversation access. Rechecking automatically.", { exact: true }).waitFor();
    stage = agency + " retained read state";
    assert(alertId && await ownerAlert(owner, fixture, true) === alertId);
    assert.equal(problems.size, 0);
    stage = agency + " transfer and revocation";
    await Promise.all([
      alertRevoked(owner, fixture, alertId),
      scopedLead(owner, fixture, fixture.lead, false),
      scopedLead(leader, fixture, fixture.lead, false),
      save(),
    ]);
    await denied(owner, agency);
    await denied(leader, agency);
    if (settle) {
      await settle();
      console.log(agency + " original SMS request format verified and held across transfer, no network handoff");
    }
    console.log(agency + " alert read, transfer, open draft, owner, leader and alert removal passed");
    stage = agency + " reconnect";
    await Promise.all([
      scopedLead(receiver, fixture, fixture.lead, true),
      verifiedRead(receiver, fixture, "receiver"),
      receiver.context().setOffline(false),
    ]);
    await allowed(receiver, agency);
    await absent(receiver, agency, ["pending","draft","wrongtype","untyped"]);
    assert.equal(await composer(receiver).inputValue(), "");
    await verifiedRead(owner, fixture, "owner");
    await denied(owner, agency);
    await navigate(owner, fixture, "owner", fixture.lead, false);
    await denied(owner, agency);
    for (const role of actors) {
      stage = agency + " " + role + " post-transfer search";
      await search(pages[role],agency,agencyTitle(agency),expectedSearch(fixture,role,true));
    }
    // Check each identity before the receiver's browser changes accounts.
    for (const role of actors) {
      stage = agency + " " + role + " report access and exports";
      await report(pages[role],fixture,role,agency);
    }
    stage = agency + " sign-out and account change";
    await signOut(receiver, agency);
    await login(receiver, agency, "owner", fixture.users.owner);
    await navigate(receiver, fixture, "owner", fixture.lead, false);
    await denied(receiver, agency);
    assert.equal(problems.size, 0);
    console.log(agency + " login, cross-agency denial, transfer, reconnect and account change passed");
    await search(receiver,agency,agencyTitle(agency),expectedSearch(fixture,"owner",true));
    await accessChanges(pages,data,agency);
    assert.equal(problems.size, 0);
  } catch (error) {
    if (problems.size) console.error("Isolation checks", [...problems]);
    for (const [key, page] of Object.entries(pages)) {
      // Never log the body, the query string or account details.
      const state = await page.evaluate(() => {
        const route = ["/login", "/dashboard", "/conversations", "/onboarding"].indexOf(location.pathname);
        const labels = ["Communications agreement", "verify your agreement", "verify your agency profile",
          "Conversation not available", "verify conversation access", "Access Denied", "No conversations found.",
          "Something went wrong", "Texting unavailable.", "Preparing your workspace"];
        const body = document.body.innerText;
        return { route, online: navigator.onLine, hidden: document.hidden,
          flags: labels.map(v => body.includes(v) ? 1 : 0).join("") };
      }).catch(() => null);
      console.error("Check state", key, state);
    }
    throw error;
  } finally {
    await Promise.all(Object.values(pages).map(p => p.context().close()));
  }
}

type ViewState = { actor_id: string; session_id: string; target_id: string | null; revision: number };

function restoredOwner(before: ViewState, after: ViewState) {
  assert(before.target_id && before.session_id && before.actor_id);
  assert(after.actor_id === before.actor_id && after.session_id === before.session_id);
  assert(after.target_id === null && Number.isSafeInteger(after.revision) && after.revision > before.revision);
}

// Only the isolated extension calls this with the dedicated ninth account,
// after the original eight sessions and both demotions have been verified.
async function platformExercise(browser: Browser, data: Platform, problems: Set<string>) {
  stage = "owner-only View As login";
  assert(extended && data.revision === revision);
  const ids = [data.actor.id,data.org,data.target];
  assert(new Set(ids).size === 3 && ids.every(id => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)));
  assert(typeof data.actor.password === "string" && data.actor.password.length === 40);
  const page = await open(browser, problems, null, "platform");
  try {
    const enter = async () => {
      const res = await page.waitForResponse(r => isApi(r,"/rest/v1/rpc/automation_session_transition")
        && r.request().postDataJSON().p_target_id === data.target);
      const result: ViewState = await res.json();
      assert.equal(result.actor_id, data.actor.id);
      assert.equal(result.target_id, data.target);
      assert(Number.isSafeInteger(result.revision) && result.revision > res.request().postDataJSON().p_expected_revision);
      return result;
    };
    await login(page, "cedar", "platform", data.actor, data.backupCode);
    stage = "owner-only View As selection";
    const menu = page.getByRole("button", { name: /^Account menu,/ });
    await menu.click();
    await page.getByRole("button", {name:"View As",exact:true}).click();
    const chooser = page.getByRole("dialog");
    const receiver = chooser.getByText(label("cedar","receiver"), {exact:true});
    await receiver.waitFor();
    assert.equal(await chooser.getByText(/af09-harbor-/).count(), 0);
    const [viewing] = await Promise.all([enter(), receiver.click()]);
    const exit = page.getByRole("button", {name:"Exit View As",exact:true});
    await exit.waitFor();
    await page.waitForURL(u => u.origin === app && u.pathname === "/contacts");
    stage = "owner actor and effective agent";
    const [read] = await Promise.all([
      page.waitForResponse(r => isApi(r,"/rest/v1/rpc/conversation_inbox_revision")),
      page.locator('a[href="/conversations"]:visible').first().click(),
    ]);
    const args = read.request().postDataJSON();
    assert.equal(args.p_actor, data.actor.id);
    assert.equal(args.p_viewer, data.target);
    assert.equal(args.p_org, data.org);
    assert.equal(args.p_role, "Agent");
    assert.match(await read.json(), /^[a-f0-9]{32}:[a-f0-9]{32}$/);
    await preview(page,marker("cedar","latest")).click();
    await page.getByTestId("thread-readonly-notice").waitFor();
    assert.equal(await composer(page).count(),0);
    assert.equal(await searchBox(page).count(),0);
    assert.equal(await bell(page).count(),0);
    assert.equal(await preview(page,marker("cedar","recruit")).count(),0);
    await absent(page,"harbor",["history","latest","control","client","recruit"]);
    stage = "View As exit and restored owner identity";
    // Exit replaces the document. Require the successful, revision-bound exit
    // and the persisted server read made by the newly loaded owner dashboard.
    const dashboard = (u: URL) => u.origin === app && u.pathname === "/super-admin";
    const [, context] = await Promise.all([
      page.waitForResponse(r => {
        if (!isApi(r,"/rest/v1/rpc/automation_session_transition")) return false;
        const body = r.request().postDataJSON();
        return body.p_target_id === null && body.p_expected_revision === viewing.revision;
      }),
      page.waitForResponse(r => isApi(r,"/rest/v1/rpc/automation_session_context") && dashboard(new URL(page.url()))),
      page.waitForURL(dashboard),
      exit.click(),
    ]);
    restoredOwner(viewing, await context.json());
    await menu.click();
    await page.getByText("Cedar Platform", {exact:true}).first().waitFor();
    await page.getByText(label("cedar","platform"), {exact:true}).first().waitFor();
    await page.getByRole("button", {name:"View As",exact:true}).waitFor();
    assert.equal(await exit.count(),0);
    console.log("PASS isolated owner, effective viewer, read-only conversation and verified exit");
  } finally {
    await page.context().close();
  }
}

async function main() {
  if (process.argv[2] === "--self-test") {
    assert(permit(app + "/login", "GET"));
    assert(permit(api + "/auth/v1/token?grant_type=password", "POST"));
    const factor = api + "/auth/v1/factors/12345678-abcd-4012-8000-123456789abc";
    for (const operation of ["/challenge", "/verify"]) {
      assert(permit(factor + operation, "POST", true));
      assert(permit(factor + operation, "OPTIONS", true));
      assert(!permit(factor + operation, "POST"));
      assert(!permit(factor + operation, "DELETE", true));
      assert(!permit(factor.replace(api, "https://example.invalid") + operation, "POST", true));
    }
    assert(!permit(api + "/auth/v1/factors", "POST", true));
    assert(!permit(api + "/auth/v1/factors/invalid/verify", "POST", true));
    assert(!permit(factor, "DELETE", true));
    assert(permit(api + "/rest/v1/leads?id=eq.fixture", "PATCH"));
    for (const destination of [app + ".invalid", "https://example.invalid", api + "/functions/v1/twilio-sms",
      api + "/auth/v1/signup", "http://127.0.0.1:8088/login", "http://user@127.0.0.1:8089/login"]) {
      assert(!permit(destination, "POST"));
    }
    assert(!permit("http://example.invalid:8089/login", "GET"));
    assert(!permit("http://127.0.0.1:8089@example.invalid/login", "GET"));
    assert(!permit(api + "/rest/v1/leads", "DELETE"));
    assert(!permit(api + "/rest/v1/messages", "POST"));
    assert(!permit(api + "/rest/v1/sms_dispatches", "PATCH"));
    assert(!permit("https://fonts.googleapis.com/css2", "GET"));
    assert(!permit(api + "/functions/v1/twilio-sms-webhook", "POST"));
    const viewing = {actor_id:"owner",target_id:"agent",session_id:"same",revision:7};
    const restored = {...viewing,target_id:null,revision:8};
    restoredOwner(viewing, restored);
    for (const change of [{actor_id:"other"},{session_id:"new"},{target_id:"agent"},{revision:7},{revision:0}]) {
      assert.throws(() => restoredOwner(viewing, {...restored, ...change}));
    }
    assert.throws(() => validate({} as Input));
    // In-memory parser controls only. There are no user records or sessions.
    let serial = 0;
    const syntheticId = () => "09001000-0000-4000-8000-" + String(++serial).padStart(12, "0");
    const sample = { revision, group: syntheticId() } as Input;
    for (const agency of agencies) {
      const users = {} as Record<Role, User>;
      for (const role of actors) users[role] = { id: syntheticId(), password: syntheticId() };
      sample[agency] = { org: syntheticId(), lead: syntheticId(), control: syntheticId(), contacts: Array.from({length:5},syntheticId), users };
    }
    validate(sample);
    for (const agency of agencies) {
      const f = sample[agency];
      const draft = { organization_id: f.org, actor_id: f.users.owner.id, view_as: false,
        contact_type: "lead", contact_id: f.lead, lead_id: f.lead,
        to: agency === "cedar" ? "+12025550111" : "+12065550111",
        request_id: syntheticId(), body: marker(agency, "pending") };
      assert(currentIntent(draft, f, agency));
      for (const change of [{view_as:true}, {actor_id:f.users.receiver.id}, {contact_id:f.control},
        {organization_id:"other"}, {manual_v2:{body:draft.body}}, {to:""}, {body:""},
        {request_id:draft.request_id.replace("-4000-","-8000-")}]) {
        assert(!currentIntent({...draft, ...change}, f, agency));
      }
    }
    assert.deepEqual(actors.map(role => expectedSearch(sample.cedar,role,false).length),[7,4,3,3]);
    assert.deepEqual(actors.map(role => expectedSearch(sample.cedar,role,true).length),[7,3,2,4]);
    assert.deepEqual(expectedSearch(sample.cedar,"leader",true,true),[["client",sample.cedar.contacts[2],"Personal"]]);
    assert.throws(()=>validate({...sample,cedar:{...sample.cedar,contacts:[]}}));
    const id = sample.cedar.users.receiver.id;
    const url = new URL(api + "/rest/v1/leads?id=eq." + sample.cedar.lead);
    const change = { assigned_agent_id: id, user_id: id };
    assert(assignment(url, change, sample.cedar));
    assert(!assignment(url, change, sample.harbor));
    assert(!assignment(url, { ...change, user_id: sample.cedar.users.owner.id }, sample.cedar));
    assert.throws(() => validate({ ...sample, revision: "unexpected" }));
    assert.throws(() => validate({ ...sample, harbor: sample.cedar }));
    sample.harbor.users.owner.password = sample.cedar.users.owner.password;
    assert.throws(() => validate(sample));
    console.log("Offline guard checks passed. No browser sign-in was attempted.");
    return;
  }
  const platform = extended && process.argv[2] === "--platform";
  assert((process.argv[2] === "--run" || platform) && process.env.AF09_DISPOSABLE_STACK === revision);
  assert(!process.env.DEBUG && !process.env.PWDEBUG && !process.stdin.isTTY);
  // The disposable Auth process may still be creating users at browser startup.
  const data = JSON.parse(await text(process.stdin));
  if (!platform) validate(data);
  stage = "driver resolution";
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? "playwright") as typeof import("playwright-core");
  stage = "launch";
  const browser = await chromium.launch({
    headless: true, executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
      "--disable-background-networking", "--use-fake-device-for-media-stream"],
  });
  const problems = new Set<string>();
  try {
    if (platform) await platformExercise(browser,data,problems);
    else for (const agency of order) await exercise(browser, data, agency, problems);
    assert.equal(problems.size, 0);
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  // Avoid credentials, response payloads, identities, URLs and driver call logs.
  const locations = error instanceof Error
    ? [...(error.stack ?? "").matchAll(/check[.]mjs:(\d+):\d+/g)].map(m => m[1]).slice(0, 5) : [];
  const message = error instanceof Error ? error.message : "";
  const kind = error instanceof Error && error.name === "TimeoutError" ? "timeout"
    : /Cannot find module/.test(message) ? "missing module"
    : /Executable doesn't exist/.test(message) ? "missing executable"
    : /Permission denied|EACCES/.test(message) ? "permission denied"
    : /Target .* closed/.test(message) ? "browser closed"
    : error instanceof Error && error.name === "AssertionError" ? "assertion" : "check";
  console.error("AgentFlow 09 failed at " + stage + ". No acceptance granted.", kind, locations);
  console.error("Observed API status counts", Object.fromEntries(observations));
  process.exitCode = 1;
});
