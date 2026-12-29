// Standalone Node + Playwright. Requires the disposable stack described in
// docs/operations/agentflow-09-acceptance.md. No login stubs, saved sessions or sender calls.
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { text } from "node:stream/consumers";
import type { Browser, Page, Response } from "playwright-core";

const app = "http://127.0.0.1:8089";
const api = "http://127.0.0.1:54340";
// run.sh independently verifies this client input tree before building the app.
const revision = "2c6e13a357eb0988bf2ac30fb3d590531ad57afe";
const roles = { admin: "Admin", leader: "Team Leader", owner: "Agent", receiver: "Agent" } as const;
type Role = keyof typeof roles;
const actors = Object.keys(roles) as Role[];
const agencies = ["cedar", "harbor"] as const;
type Agency = typeof agencies[number];
type User = { id: string; password: string };
type Fixture = { org: string; lead: string; control: string; users: Record<Role, User> };
type Input = { revision: string } & Record<Agency, Fixture>;
const label = (agency: Agency, role: Role) => "af09-" + agency + "-" + role + "@example.invalid";
const marker = (agency: Agency, kind: string) => "AF09-" + agency + "-" + kind;
let stage = "isolation";
// Only allowlisted operation names, methods and status codes may reach the log.
const observations = new Map<string, number>();
const activeRole = new WeakMap<Page, Role>();
const observed = new Map([
  ["/rest/v1/rpc/get_my_communications_agreement", "agreement"],
  ["/rest/v1/profiles", "profile"], ["/rest/v1/role_permissions", "permissions"],
  ["/rest/v1/rpc/automation_session_context", "session"],
  ["/rest/v1/rpc/preview_contact_numbers", "numbers"],
  ["/auth/v1/token", "login"], ["/auth/v1/logout", "logout"],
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
  for (const agency of agencies) {
    const x = data[agency];
    add(x.org); add(x.lead); add(x.control);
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

function permit(address: string, method: string) {
  if (!URL.canParse(address)) return false;
  const url = new URL(address);
  if (url.username || url.password || url.protocol !== "http:") return false;
  if (url.origin === app) return ["GET", "HEAD"].includes(method);
  if (url.origin !== api) return false;
  if (/^\/rest\/v1\/(messages|sms_dispatches)(?:\/|$)/.test(url.pathname)) return ["GET", "HEAD", "OPTIONS"].includes(method);
  if (url.pathname.startsWith("/rest/v1/")) return ["GET", "POST", "HEAD", "PATCH", "OPTIONS"].includes(method);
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

async function open(browser: Browser, problems: Set<string>, fixture: Fixture, role: Role) {
  const context = await browser.newContext({
    // Give Chromium a known network state on a loopback-only host. The browser
    // still has no interface to the outside. Only the two local sockets work.
    offline: true, viewport: { width: 1440, height: 1000 }, acceptDownloads: false, serviceWorkers: "block",
  });
  await context.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "PATCH" && url.pathname === "/rest/v1/leads") {
      let valid = false;
      try { valid = role === "admin" && assignment(url, request.postDataJSON(), fixture); }
      catch { /* Refuse an unreadable assignment. */ }
      if (!valid) {
        problems.add("unexpected lead update");
        return route.abort("blockedbyclient");
      }
    }
    if (permit(request.url(), request.method())) return route.continue();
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

async function login(page: Page, agency: Agency, role: Role, user: User) {
  activeRole.set(page, role);
  // The second sign-in uses the still-mounted login page after normal logout.
  if (page.url() === "about:blank") await page.goto(app + "/login", { waitUntil: "domcontentloaded" });
  await page.waitForURL(u => u.origin === app && u.pathname === "/login");
  await page.locator("#login-email").fill(label(agency, role));
  await page.locator("#login-password").fill(user.password);
  await Promise.all([
    page.waitForResponse(r => isApi(r, "/auth/v1/token") && new URL(r.url()).searchParams.get("grant_type") === "password"),
    page.getByRole("button", { name: /^sign in$/i }).click(),
  ]);
  stage = agency + " " + role + " dashboard and account";
  await page.waitForURL(u => u.origin === app && u.pathname === "/dashboard");
  const menu = page.getByRole("button", { name: /^Account menu,/ });
  await menu.click();
  await page.getByText(label(agency, role), { exact: true }).first().waitFor();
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
  await preview(page, marker(agency, kind === "history" ? "latest" : kind)).waitFor();
}

async function absent(page: Page, agency: Agency, kinds = ["history", "latest", "draft"]) {
  const text = await page.locator("body").textContent();
  assert(text !== null && kinds.every(k => !text.includes(marker(agency, k))));
  assert.equal(await page.locator("textarea").evaluateAll((nodes, v) => nodes.some(n => (n as HTMLTextAreaElement).value === v), marker(agency, "draft")), false);
}

async function denied(page: Page, agency: Agency) {
  await page.getByRole("heading", { name: "Conversation not available", exact: true }).waitFor();
  // A loading, missing or failed sidebar is not evidence of successful denial.
  await page.locator("button").filter({ hasText: /AF09-(?:cedar|harbor)-(?:latest|control)/ })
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
      stage = agency + " " + role + " permitted thread";
      await navigate(page, fixture, role, role === "receiver" ? fixture.control : fixture.lead, true);
      await allowed(page, agency, role === "receiver" ? "control" : "history");
      await absent(page, other, ["history", "latest", "control"]);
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
    console.log(agency + " alert read, transfer, open draft, owner, leader and alert removal passed");
    stage = agency + " reconnect";
    await Promise.all([
      scopedLead(receiver, fixture, fixture.lead, true),
      verifiedRead(receiver, fixture, "receiver"),
      receiver.context().setOffline(false),
    ]);
    await allowed(receiver, agency);
    assert.equal(await composer(receiver).inputValue(), "");
    await verifiedRead(owner, fixture, "owner");
    await denied(owner, agency);
    await navigate(owner, fixture, "owner", fixture.lead, false);
    await denied(owner, agency);
    stage = agency + " sign-out and account change";
    await signOut(receiver, agency);
    await login(receiver, agency, "owner", fixture.users.owner);
    await navigate(receiver, fixture, "owner", fixture.lead, false);
    await denied(receiver, agency);
    assert.equal(problems.size, 0);
    console.log(agency + " login, cross-agency denial, transfer, reconnect and account change passed");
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

async function main() {
  if (process.argv[2] === "--self-test") {
    assert(permit(app + "/login", "GET"));
    assert(permit(api + "/auth/v1/token?grant_type=password", "POST"));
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
    assert.throws(() => validate({} as Input));
    // In-memory parser controls only. There are no user records or sessions.
    let serial = 0;
    const syntheticId = () => "09001000-0000-4000-8000-" + String(++serial).padStart(12, "0");
    const sample = { revision } as Input;
    for (const agency of agencies) {
      const users = {} as Record<Role, User>;
      for (const role of actors) users[role] = { id: syntheticId(), password: syntheticId() };
      sample[agency] = { org: syntheticId(), lead: syntheticId(), control: syntheticId(), users };
    }
    validate(sample);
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
  assert(process.argv[2] === "--run" && process.env.AF09_DISPOSABLE_STACK === revision);
  assert(!process.env.DEBUG && !process.env.PWDEBUG && !process.stdin.isTTY);
  // The disposable Auth process may still be creating users at browser startup.
  const data: Input = JSON.parse(await text(process.stdin));
  validate(data);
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
    for (const agency of agencies) await exercise(browser, data, agency, problems);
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
