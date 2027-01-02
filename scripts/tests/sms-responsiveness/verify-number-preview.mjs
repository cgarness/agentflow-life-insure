// Real-screen negative controls for the synthetic number-preview contract.
// No send button is forced/enabled, no application hook is replaced, no provider traffic.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.SMS_PLAYWRIGHT_MODULE).href);
const base = process.env.SMS_FIXTURE_URL || "http://127.0.0.1:4189";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw new Error("Loopback fixture required");
const out = process.env.SMS_RESPONSIVENESS_OUT || "/tmp/sms-responsiveness-evidence";
await mkdir(out, { recursive: true });
const checks = [];
const browser = await chromium.launch({ headless: true });
try {
  for (const surface of ["conversations", "contact"]) {
    for (const scenario of ["error", "blocked", "denied", "ready"]) {
      const viewport = scenario === "denied" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
      const page = await browser.newPage({ viewport, serviceWorkers: "block" });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.route("**/*", (route) => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
      await page.goto(`${base}/?surface=${surface}&affinity=${scenario}`, { waitUntil: "networkidle" });
      assert.equal(await page.locator("[data-phone-pan]").count(), 0, "Only pilot agencies get the panning layout");
      if (surface === "conversations") await page.getByText("Jordan Rivera").first().click();
      const input = page.locator('textarea[placeholder="Type SMS message…"]');
      const draft = "Synthetic readiness control";
      const send = page.locator('button[title="Send SMS"]');
      if (scenario === "ready") {
        if (surface === "contact") {
          const from = page.getByRole("combobox", { name: "From number", exact: true });
          await from.getByRole("option", { name: "Denver, CO - (555) 000-2222", exact: true, selected: true }).waitFor({ state: "attached" });
          assert.equal(await from.inputValue(), "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
          await page.getByText("Texting unavailable.", { exact: true }).first().waitFor({ state: "hidden" });
        } else {
          await page.getByText("Ready · checked again when sending", { exact: true }).first().waitFor();
        }
      }
      // The composer discards input until SMS access is confirmed. Still try typing in every negative case.
      await input.fill(draft);
      if (scenario === "ready") {
        assert.equal(await input.inputValue(), draft, `${surface}: ready composer retains the draft`);
        await send.click({ trial: true, timeout: 3000 });
        assert.equal(await send.isEnabled(), true, `${surface}: valid preview enables ordinary send`);
      } else {
        if (scenario === "error") await page.getByRole("alert").filter({ hasText: "Numbers unavailable" }).first().waitFor();
        else if (scenario === "denied") {
          await page.getByText("Texting unavailable.", { exact: true }).first().waitFor();
          // Wait for history to arrive. No SMS may be in the DOM even after it has loaded.
          await page.getByText("Outbound Call", { exact: true }).first().waitFor({ state: "attached" });
          assert.equal(await page.getByText(/^Synthetic text /).count(), 0, "Denied SMS history must stay hidden");
          if (surface === "contact") await page.getByRole("button", { name: "Call", exact: true }).click({ trial: true });
          else await page.getByText(/Calls \+15550002222/).first().waitFor();
        } else await page.getByText("Texting setup required", { exact: true }).first().waitFor();
        assert.equal(await send.isDisabled(), true, `${surface}: ${scenario} must block Send`);
      }
      assert.equal(await page.evaluate(() => window.__smsFixtureTransport.requestCount()), 0, "Preview/trial never dispatches");
      assert.deepEqual(errors, [], "No unhandled application errors");
      checks.push({ surface, scenario, viewport, passed: true });
      await page.close();
    }
  }
  // The issuance pilot must still open on Call, Schedule and follow-ups, with a reachable thread.
  const viewport = { width: 390, height: 844 };
  const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  await page.goto(`${base}/?surface=contact&pilot=1`, { waitUntil: "networkidle" });
  const pan = page.locator("[data-phone-pan]");
  await pan.waitFor({ timeout: 3000 });
  assert.equal(await pan.evaluate((el) => el.scrollLeft), 0);
  for (const name of ["Call", "Schedule", "Activity"]) {
    const box = await page.getByRole("button", { name, exact: true }).boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= viewport.width && box.y >= 0 && box.y + box.height <= viewport.height,
      `${name} must be fully visible on the pilot's first view`);
  }
  await page.mouse.move(180, 105);
  await page.mouse.wheel(-340, 0);
  await page.waitForFunction(() => document.querySelector("[data-phone-pan]").scrollLeft < -300, null, { timeout: 3000 });
  await page.getByRole("textbox", { name: "SMS message", exact: true }).fill("Pilot navigation only");
  await page.locator('button[title="Send SMS"]').click({ trial: true, timeout: 3000 });
  assert.equal(await page.evaluate(() => window.__smsFixtureTransport.requestCount()), 0);
  assert.deepEqual(errors, []);
  checks.push({ surface: "contact", scenario: "pilot-pan", viewport, passed: true });
  await page.close();
} finally {
  await browser.close();
  await writeFile(`${out}/number-preview-checks.json`, JSON.stringify(checks, null, 2) + "\n");
}
console.log(`Number preview and pilot controls: ${checks.length}/9 passed. Inaccessible and unready sends remain blocked.`);
