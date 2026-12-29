// Standalone Node + Playwright. Requires the disposable stack described in
// docs/operations/agentflow-09-acceptance.md. No login stubs, saved sessions or sender calls.
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import type { Browser, Page, Response } from "playwright-core";

const app = "http://127.0.0.1:8089";
const api = "http://127.0.0.1:54340";
const revision = "2b1d3b79f29dcc8785ce4252c485c60acd61d27d";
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
  const url = new URL(address);
  if (url.username || url.password || url.protocol !== "http:") return false;
  if (url.origin === app) return ["GET", "HEAD"].includes(method);
  if (url.origin !== api) return false;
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
    viewport: { width: 1440, height: 1000 }, acceptDownloads: false, serviceWorkers: "block",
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
  page.setDefaultTimeout(15000);
  return page;
}

async function login(page: Page, agency: Agency, role: Role, user: User) {
  await page.goto(app + "/login", { waitUntil: "domcontentloaded" });
  await page.locator("#login-email").fill(label(agency, role));
  await page.locator("#login-password").fill(user.password);
  await Promise.all([
    page.waitForResponse(r => isApi(r, "/auth/v1/token") && new URL(r.url()).searchParams.get("grant_type") === "password"),
    page.getByRole("button", { name: /^sign in$/i }).click(),
  ]);
  await page.waitForURL(u => u.origin === app && u.pathname !== "/login");
  const menu = page.getByRole("button", { name: /^Account menu,/ });
  await menu.click();
  await page.getByText(label(agency, role), { exact: true }).first().waitFor();
  await menu.click();
}

function verifiedRead(page: Page, fixture: Fixture, role: Role) {
  return page.waitForResponse(r => {
    if (!isApi(r, "/rest/v1/rpc/conversation_inbox_revision")) return false;
    const body = r.request().postDataJSON();
    return body.p_actor === fixture.users[role].id && body.p_viewer === body.p_actor &&
      body.p_org === fixture.org && body.p_role === roles[role];
  });
}

async function navigate(page: Page, fixture: Fixture, role: Role, id: string) {
  await Promise.all([
    verifiedRead(page, fixture, role),
    page.goto(app + "/conversations?contactId=" + id, { waitUntil: "domcontentloaded" }),
  ]);
}

const preview = (page: Page, value: string) => page.locator("button").filter({ hasText: value });
const thread = (page: Page, value: string) =>
  page.locator("div.whitespace-pre-wrap").and(page.getByText(value, { exact: true }));
const composer = (page: Page) => page.getByPlaceholder("Type SMS message…", { exact: true });

async function allowed(page: Page, agency: Agency, kind = "history") {
  await thread(page, marker(agency, kind)).waitFor();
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

async function transfer(admin: Page, fixture: Fixture) {
  await admin.goto(app + "/leads/" + fixture.lead, { waitUntil: "domcontentloaded" });
  await admin.getByRole("button", { name: /^edit$/i }).click();
  const field = admin.locator("label").filter({ hasText: /^Assigned Agent$/ }).locator("..").locator("select");
  const next = fixture.users.receiver.id;
  assert.equal(await field.inputValue(), fixture.users.owner.id);
  await field.selectOption({ value: next });
  const [saved] = await Promise.all([
    admin.waitForResponse(r => isApi(r, "/rest/v1/leads", "PATCH") &&
      new URL(r.url()).searchParams.get("id") === "eq." + fixture.lead),
    admin.getByRole("button", { name: /^save$/i }).click(),
  ]);
  assert(assignment(new URL(saved.url()), saved.request().postDataJSON(), fixture));
  await field.waitFor({ state: "detached" });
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
  try {
    for (const role of actors) {
      stage = agency + " " + role + " sign-in";
      const page = pages[role] = await open(browser, problems, fixture, role);
      await login(page, agency, role, fixture.users[role]);
      stage = agency + " " + role + " scope";
      await navigate(page, fixture, role, role === "receiver" ? fixture.control : fixture.lead);
      await allowed(page, agency, role === "receiver" ? "control" : "history");
      await absent(page, other, ["history", "latest", "control"]);
      await navigate(page, fixture, role, data[other].lead);
      await denied(page, other);
      await navigate(page, fixture, role, fixture.lead);
      if (role === "receiver") await denied(page, agency);
      else await allowed(page, agency);
    }
    const { admin, leader, owner, receiver } = pages;
    stage = agency + " open draft";
    await owner.waitForFunction(() => {
      const draft = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="SMS message"]');
      return !!draft && !draft.disabled;
    });
    await composer(owner).fill(marker(agency, "draft"));
    await verifiedRead(owner, fixture, "owner");
    assert.equal(await composer(owner).inputValue(), marker(agency, "draft"));
    stage = agency + " offline";
    await receiver.context().setOffline(true);
    await receiver.waitForFunction(() => !navigator.onLine);
    assert.equal(problems.size, 0);
    stage = agency + " assignment";
    await transfer(admin, fixture);
    stage = agency + " revocation without reload";
    await denied(owner, agency);
    await denied(leader, agency);
    stage = agency + " reconnect";
    await Promise.all([verifiedRead(receiver, fixture, "receiver"), receiver.context().setOffline(false)]);
    await allowed(receiver, agency);
    assert.equal(await composer(receiver).inputValue(), "");
    await verifiedRead(owner, fixture, "owner");
    await denied(owner, agency);
    await navigate(owner, fixture, "owner", fixture.lead);
    await denied(owner, agency);
    stage = agency + " sign-out and account change";
    await signOut(receiver, agency);
    await login(receiver, agency, "owner", fixture.users.owner);
    await navigate(receiver, fixture, "owner", fixture.lead);
    await denied(receiver, agency);
    assert.equal(problems.size, 0);
    console.log(agency + " login, cross-agency denial, transfer, reconnect and account change passed");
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
      assert.throws(() => assert(permit(destination, "POST")));
    }
    assert(!permit("http://example.invalid:8089/login", "GET"));
    assert(!permit("http://127.0.0.1:8089@example.invalid/login", "GET"));
    assert(!permit(api + "/rest/v1/leads", "DELETE"));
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
  const data: Input = JSON.parse(readFileSync(0, "utf8"));
  validate(data);
  stage = "launch";
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? "playwright") as typeof import("playwright-core");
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

main().catch(() => {
  // Avoid credentials, response payloads, identities, URLs and driver call logs.
  console.error("AgentFlow 09 failed at " + stage + ". No acceptance granted.");
  process.exitCode = 1;
});
