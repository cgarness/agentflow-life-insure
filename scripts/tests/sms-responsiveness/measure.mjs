// Drives the synthetic SMS fixture with Playwright and reports send-feedback timings.
//
// Rules (2026-10-15 correction):
// - Only a real, actionable click on Send is timed: never Enter, a forced click or DOM insertion.
//   The separate short-height check uses a touch tap and is excluded from the timing sample.
// - A latency counts as user-visible only when the text is VISIBLE (see main.tsx): non-zero size,
//   CSS-visible, at least half inside the viewport and every clipping ancestor, and not covered.
//   RENDERED-only times are reported separately and are never a user-visible pass.
// - A surface/viewport whose layout makes Send unusable, or whose message never becomes visible,
//   is recorded as BLOCKED with its geometry and a screenshot. It is never skipped silently.
//
// Env: SMS_PLAYWRIGHT_MODULE (playwright index.mjs), SMS_FIXTURE_URL, SMS_BUILD_LABEL (base|candidate),
// SMS_SENDS (default 50), SMS_CPU_THROTTLE (default 1), SMS_EXPECT_PENDING (1 = candidate assertions),
// SMS_SURFACES (conversations,contact), SMS_VIEWPORTS (1440x900,390x844,375x812), SMS_RESPONSIVENESS_OUT,
// SMS_DEFERRED_HISTORY_MS (default 4000; blank = default; 0 = off, reported as a warning), SMS_DEFERRED_SENDS (default 3).
import assert from "node:assert/strict";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(process.env.SMS_PLAYWRIGHT_MODULE).href);
const url = process.env.SMS_FIXTURE_URL || "http://127.0.0.1:4189";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error("Loopback fixture required");
const out = process.env.SMS_RESPONSIVENESS_OUT || "/tmp/sms-responsiveness-evidence";
const label = process.env.SMS_BUILD_LABEL || "candidate";
const sends = Number(process.env.SMS_SENDS || 50);
if (!Number.isSafeInteger(sends) || sends < 1) throw new Error("SMS_SENDS must be a positive integer");
const throttle = Number(process.env.SMS_CPU_THROTTLE || 1);
const expectPending = process.env.SMS_EXPECT_PENDING !== "0";
const surfaces = (process.env.SMS_SURFACES || "conversations,contact").split(",");
const viewports = (process.env.SMS_VIEWPORTS || "1440x900,390x844,375x812").split(",").map((v) => v.split("x").map(Number));
const cases = viewports.flatMap(([width, height]) => ["light", "dark"].map((theme) => ({ width, height, theme })));
// The scroll containers holding each surface's messages (unchanged between base and candidate).
const REGION = { conversations: ".flex-1.overflow-y-auto.p-6", contact: ".flex-col-reverse.overflow-y-auto" };
const INPUT = 'textarea[placeholder="Type SMS message…"]';
const SEND = 'button[title="Send SMS"]';
const VISIBLE_WAIT_MS = 3_000;
// Deferred-history case: history reads slowed to this many ms, Send clicked while the first load is
// still pending (desktop, real clicks). 0 disables it.
// Unset or blank takes the default, as for the other variables; only a literal "0" turns it off.
const envInt = (name, fallback) => {
  const raw = (process.env[name] ?? "").trim();
  if (raw === "") return fallback;
  if (!/^\d+$/.test(raw)) throw new Error(`${name} must be a whole number, got "${raw}"`);
  return Number(raw);
};
const deferredMs = envInt("SMS_DEFERRED_HISTORY_MS", 4000);
const deferredSends = envInt("SMS_DEFERRED_SENDS", 3);
if (deferredMs > 0 && (deferredMs < 1000 || deferredMs > 600_000)) throw new Error(`SMS_DEFERRED_HISTORY_MS must be 0 (off) or 1000–600000, got ${deferredMs}`);
if (deferredSends < 1) throw new Error(`SMS_DEFERRED_SENDS must be >= 1, got ${deferredSends}`);
// Reconciliation is required to land before history only when history is slow enough to allow it
// (receipt 1,500 ms + targeted read 80 ms + page start-up).
const reconcileBeforeHistory = deferredMs >= 3000;

await mkdir(out, { recursive: true });

function summary(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return { n: 0 };
  const rank = (p) => v[Math.min(v.length - 1, Math.ceil((p / 100) * v.length) - 1)];
  return { n: v.length, p50: +rank(50).toFixed(1), p95: +rank(95).toFixed(1), max: +v[v.length - 1].toFixed(1) };
}

async function fixturePage(browser, viewport) {
  const mobile = viewport.width < 768;
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
  await page.route("**/*", (route) => route.request().url().startsWith(url + "/") ? route.continue() : route.abort());
  return page;
}

async function openSurface(page, surface, theme) {
  await page.goto(`${url}/?surface=${surface}&theme=${theme}`, { waitUntil: "networkidle" });
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), theme === "dark");
  if (surface === "conversations") await page.getByText("Jordan Rivera").first().click();
  await page.waitForFunction((sel) => (document.querySelector(sel)?.textContent ?? "").includes("Synthetic text"), REGION[surface]);
  if (surface === "contact") {
    // Load the 90-item window the measurement conditions call for.
    for (let i = 0; i < 2; i += 1) {
      const before = await page.locator(`${REGION.contact} > *`).count();
      await page.getByRole("button", { name: "Load earlier" }).click();
      await page.waitForFunction(([sel, n]) => document.querySelectorAll(`${sel} > *`).length > n, [REGION.contact, before]);
    }
  }
  await page.waitForTimeout(1_500); // let the initial scroll-to-newest finish on both builds
}

async function checkMobileNavigation(page, surface) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const input = page.locator(INPUT);
  await button("Details").press("Space", { timeout: 3000 });
  assert.equal(await input.isVisible(), false, "Details should hide the composer");
  if (surface === "conversations") {
    await button("View Contact").click({ trial: true, timeout: 3000 });
    await button("Back to conversations").click({ timeout: 3000 });
    await page.getByRole("button", { name: /Jordan Rivera/ }).press("Enter", { timeout: 3000 });
  } else {
    await button("Follow-ups").press("Space", { timeout: 3000 });
    await button("Activity").click({ trial: true, timeout: 3000 });
    await button("Messages").press("Space", { timeout: 3000 });
    for (const name of ["Call", "Schedule"]) await button(name).click({ trial: true, timeout: 3000 });
  }
  assert.equal(await input.inputValue(), "preflight", "Switching panes must preserve this contact's draft");
  await input.focus();
  for (let i = 0; i < 8 && !(await page.locator(SEND).evaluate((el) => document.activeElement === el)); i++) {
    await page.keyboard.press("Tab");
  }
  assert.equal(await page.locator(SEND).evaluate((el) => document.activeElement === el), true, "Tab must reach Send");
  assert.equal(await page.evaluate(() => window.__smsFixtureTransport.requestCount()), 0, "Navigation must not dispatch");
}

/** Chromium emulates the shorter viewport, not the operating system's software keyboard. */
async function checkShortViewport(page, surface, screenshot) {
  const input = page.locator(INPUT);
  const text = `Touch ${surface}`;
  await input.tap();
  await input.fill(text);
  await page.setViewportSize({ width: 375, height: 505 });
  // innerHeight changes before the animated contact sheet has finished resizing.
  // Wait for the layout itself, without a trial tap that could scroll the button into view.
  await page.waitForFunction((selector) => {
    const rect = document.querySelector(selector)?.getBoundingClientRect();
    return window.innerHeight === 505 && rect && rect.top >= 0 && rect.bottom <= window.innerHeight;
  }, SEND, { timeout: 3000 });
  assert.equal(await input.inputValue(), text, "Resizing must preserve the draft");
  const { sendButton: send, atSendCenter } = await geometry(page, surface);
  assert.ok(send && send.y >= 0 && send.y + send.height <= 505 && atSendCenter === "the Send button",
    "The keyboard-sized viewport must leave Send visible and reachable");
  const before = await page.evaluate(() => window.__smsFixtureTransport.requestCount());
  await page.evaluate(([t, r]) => window.__smsProbe.arm(t, r), [text, REGION[surface]]);
  await page.locator(SEND).tap({ timeout: 3000 });
  await page.waitForFunction(() => window.__smsProbe.marks.savedVisiblePaint !== undefined, null, { timeout: 8000 });
  const { outgoingVisiblePaint, receipt } = await page.evaluate(() => window.__smsProbe.marks);
  assert.ok(outgoingVisiblePaint < receipt, "The sent text must be visible before the receipt while the viewport is short");
  assert.equal(await page.evaluate(() => window.__smsFixtureTransport.requestCount()), before + 1);
  assert.equal(await page.locator(REGION[surface]).getByText(text, { exact: true }).count(), 1);
  assert.equal(await input.inputValue(), "");
  await page.screenshot({ path: `${screenshot}-short.png` });
}

/** Layout facts behind a BLOCKED verdict: region and Send geometry, and what covers Send. */
function geometry(page, surface) {
  return page.evaluate(([regionSel, sendSel]) => {
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const send = document.querySelector(sendSel);
    const r = send?.getBoundingClientRect();
    const hit = r ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
    const cls = (el) => (el ? `${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").split(/\s+/).slice(0, 4).join(".")}` : null);
    return {
      viewport: { width: innerWidth, height: innerHeight },
      documentScrollWidth: document.documentElement.scrollWidth,
      pageScroll: { x: scrollX, y: scrollY },
      messageRegion: rect(document.querySelector(regionSel)),
      sendButton: rect(send),
      atSendCenter: hit && send && (send === hit || send.contains(hit)) ? "the Send button" : cls(hit),
    };
  }, [REGION[surface], SEND]);
}

const runs = [];
const browser = await chromium.launch({ headless: true });
try {
  for (const surface of surfaces) {
    for (const { width, height, theme } of cases) {
      const key = `${surface}@${width}x${height}-${theme}`;
      const screenshot = `${out}/${label}-${surface}-${width}-${theme}`;
      const page = await fixturePage(browser, { width, height });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const run = { surface, viewport: `${width}x${height}`, theme, key, trigger: "click", status: "measured", sends: 0, raw: [] };
      try {
        await openSurface(page, surface, theme);
        if (throttle > 1) {
          const cdp = await page.context().newCDPSession(page);
          await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
        }
        const before = await geometry(page, surface);
        // Preflight: can a person click Send here at all? A trial click runs Playwright's
        // actionability checks (visible, stable, enabled, receives events) without clicking.
        try {
          await page.fill(INPUT, "preflight", { timeout: 3_000 });
          if (width < 768) {
            await checkMobileNavigation(page, surface);
            run.mobileNavigation = "passed";
          }
          const { sendButton: send, atSendCenter } = await geometry(page, surface);
          assert.ok(send && send.x >= 0 && send.y >= 0 && send.x + send.width <= width && send.y + send.height <= height,
            "The whole Send button must fit in the viewport");
          assert.equal(atSendCenter, "the Send button", "Send is covered");
          if (width < 768) assert.ok(send.width >= 44 && send.height >= 44, "Send must be a phone-sized target");
          await page.locator(SEND).click({ trial: true, timeout: 3_000 });
          await page.fill(INPUT, "", { timeout: 3_000 });
        } catch (error) {
          const lines = String(error.message).split("\n");
          run.status = "blocked";
          run.reason = `The composer or Send is not usable: ${(lines.find((l) => l.includes("intercepts pointer events")) ?? lines[0]).replace(/\x1b\[[0-9;]*m/g, "").trim()}`;
          run.geometry = await geometry(page, surface);
          await page.screenshot({ path: `${screenshot}-blocked.png` });
        }
        for (let i = 0; run.status === "measured" && i < sends; i += 1) {
          const text = `Probe ${label} ${surface} ${width} #${i} ${Math.random().toString(36).slice(2, 8)}`;
          // Each send starts with no toast on screen: the base build's previous success toast would
          // otherwise cover its Send spinner. Waiting (never removing a toast) keeps both builds equal.
          await page.waitForFunction(() => !document.querySelector("[data-sonner-toast]"), null, { timeout: 15_000 });
          await page.fill(INPUT, text);
          await page.evaluate(([t, r]) => window.__smsProbe.arm(t, r), [text, REGION[surface]]);
          await page.click(SEND, { timeout: 5_000 });
          if (i === 0) {
            // Rendered or visibly changed, whichever comes first; visibility is judged below.
            await page.waitForFunction(() => {
              const m = window.__smsProbe.marks;
              return m.firstChangeVisiblePaint !== undefined || m.outgoingRenderedPaint !== undefined;
            }, null, { timeout: 10_000 });
            await page.screenshot({ path: `${screenshot}-in-flight.png` });
            run.afterFirstClick = await geometry(page, surface);
          }
          await page.waitForFunction(() => window.__smsProbe.marks.savedRenderedPaint !== undefined, null, { timeout: 30_000 });
          const visibleInTime = await page
            .waitForFunction(() => window.__smsProbe.marks.savedVisiblePaint !== undefined, null, { timeout: VISIBLE_WAIT_MS })
            .then(() => true, () => false);
          const sample = await page.evaluate(([t, r]) => {
            const p = window.__smsProbe;
            const event = p.events.filter((e) => Math.abs(e.startTime - p.marks.click) < 5).pop() ?? null;
            const shownTimes = (document.querySelector(r)?.textContent ?? "").split(t).length - 1;
            const composer = document.querySelector('textarea[placeholder="Type SMS message…"]')?.value ?? null;
            return { marks: { ...p.marks }, event, shownTimes, composer, firstChange: p.firstChange, firstRenderVisibility: p.firstRenderVisibility, lastVisibility: p.lastVisibility };
          }, [text, REGION[surface]]);
          const m = sample.marks;
          if (!visibleInTime || m.outgoingVisiblePaint === undefined) {
            run.status = "blocked";
            run.reason = "The sent text rendered but never became visible to a person (size, clipping, viewport or covering element).";
            run.visibility = { firstRender: sample.firstRenderVisibility, last: sample.lastVisibility };
            run.geometry = await geometry(page, surface);
            await page.screenshot({ path: `${screenshot}-blocked.png` });
            break;
          }
          const problems = [];
          if (await page.evaluate(() => window.__smsFixtureTransport.requestCount()) !== i + 1) problems.push("expected one request per click");
          if (sample.shownTimes !== 1) problems.push(`the sent text showed ${sample.shownTimes} times`);
          if (sample.composer !== "") problems.push("the composer did not clear");
          if (expectPending && !(m.outgoingVisiblePaint < m.receipt)) problems.push("the outgoing text was not visible before the receipt");
          if (problems.length) {
            run.status = "failed";
            run.reason = `send #${i}: ${problems.join("; ")}`;
            break;
          }
          run.sends += 1;
          run.raw.push({
            clickToFirstChangeVisible: m.firstChangeVisiblePaint - m.click,
            clickToOutgoingVisible: m.outgoingVisiblePaint - m.click,
            clickToOutgoingRendered: m.outgoingRenderedPaint - m.click,
            clickToRequestStart: m.requestStart - m.click,
            requestRoundTrip: m.receipt - m.requestStart,
            receiptToSavedVisible: m.savedVisiblePaint - m.receipt,
            clickToSavedVisible: m.savedVisiblePaint - m.click,
            eventTimingDuration: sample.event ? sample.event.duration : null,
            firstChange: sample.firstChange,
          });
          await page.waitForFunction((s) => !document.querySelector(`${s} .animate-spin`), SEND);
          await page.waitForTimeout(100);
        }
        if (run.status === "measured" && throttle === 1) await page.screenshot({ path: `${screenshot}-after.png` });
        run.geometryBeforeSends = before;
        run.overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        assert.equal(run.overflow, false, "Horizontal page overflow");
        if (run.status === "measured" && width === 375 && height === 812) {
          await checkShortViewport(page, surface, screenshot);
          run.shortViewport = "375x505 touch passed";
        }
      } catch (error) {
        run.status = "failed";
        run.reason = String(error.message).split("\n")[0];
      }
      if (errors.length) {
        run.status = "failed";
        run.reason = `page errors: ${errors.join(" | ").slice(0, 300)}`;
      }
      if (run.raw.length) {
        run.metrics = {};
        run.firstChangeKinds = Object.fromEntries(["text", "spinner"].map((kind) => [kind, run.raw.filter((r) => r.firstChange === kind).length]));
        for (const k of Object.keys(run.raw[0]).filter((key) => key !== "firstChange")) {
          run.metrics[k] = k === "eventTimingDuration"
            ? { ...summary(run.raw.map((r) => r[k] ?? NaN)), under16ms: run.raw.filter((r) => r[k] === null).length }
            : summary(run.raw.map((r) => r[k]));
        }
      }
      runs.push(run);
      const m = run.metrics?.clickToOutgoingVisible;
      console.log(`${label} x${throttle} ${key}: ${run.status.toUpperCase()}${run.reason ? ` — ${run.reason}` : ""}${m ? ` — click → outgoing VISIBLE p50 ${m.p50} p95 ${m.p95} max ${m.max} ms over ${run.sends} sends` : ""}`);
      await page.close();
    }
  }

  // Deferred-history case (2026-10-15 review): each send opens the surface afresh and clicks Send
  // while its first history load is still pending. The candidate must show the outgoing text before
  // that history arrives; base cannot, and its time to visible is reported as measured.
  for (const surface of deferredMs > 0 ? surfaces : []) {
    const key = `${surface}@1440x900+history${deferredMs}ms`;
    const page = await fixturePage(browser, { width: 1440, height: 900 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const run = { surface, viewport: "1440x900", key, trigger: "click", status: "measured", sends: 0, raw: [], deferredHistoryMs: deferredMs };
    try {
      if (throttle > 1) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
      }
      for (let i = 0; run.status === "measured" && i < deferredSends; i += 1) {
        await page.goto(`${url}/?surface=${surface}&historyMs=${deferredMs}`, { waitUntil: "domcontentloaded" });
        if (surface === "conversations") await page.getByText("Jordan Rivera").first().click();
        // Wait for the composer and SMS permission within the same deadline, independently of history.
        const unavailable = page.getByRole("status").filter({ hasText: /^Texting unavailable\.$/ });
        await page.locator("body").filter({ hasNot: unavailable }).locator(INPUT).waitFor({ timeout: 10_000 });
        const text = `Probe ${label} ${surface} deferred #${i} ${Math.random().toString(36).slice(2, 8)}`;
        await page.fill(INPUT, text);
        assert.equal(await page.inputValue(INPUT), text, `${surface}: deferred composer retains the draft`);
        await page.evaluate(([t, r]) => window.__smsProbe.arm(t, r), [text, REGION[surface]]);
        // Shorter than the history delay: a Send that waits for history fails here, not as "clicked late".
        const clicked = await page.click(SEND, { timeout: Math.floor(deferredMs / 2) }).then(() => true, () => false);
        if (!clicked) { run.status = "failed"; run.reason = `send #${i}: Send could not be clicked while history was pending`; break; }
        const visible = await page
          .waitForFunction(() => window.__smsProbe.marks.outgoingVisiblePaint !== undefined, null, { timeout: deferredMs + 8_000 })
          .then(() => true, () => false);
        const sample = await page.evaluate(() => {
          const p = window.__smsProbe;
          return { marks: { ...p.marks }, historyAtClick: p.historyAtClick, historyAtVisible: p.historyAtVisible };
        });
        const m = sample.marks;
        if (!visible) { run.status = "failed"; run.reason = `send #${i}: the sent text never became visible`; break; }
        if (sample.historyAtClick) { run.status = "failed"; run.reason = `send #${i}: history had loaded before the click (scenario not exercised)`; break; }
        if (expectPending && sample.historyAtVisible) {
          run.status = "failed";
          run.reason = `send #${i}: the outgoing text was not visible until history loaded`;
          break;
        }
        await page.waitForFunction(() => window.__smsProbe.marks.receipt !== undefined, null, { timeout: 30_000 });
        const receipt = await page.evaluate(() => window.__smsProbe.marks.receipt);
        // Visible before history is not enough on its own: it must also come before the send's
        // receipt, or the text only appeared as the saved row.
        if (expectPending && !(m.outgoingVisiblePaint < receipt)) {
          run.status = "failed";
          run.reason = `send #${i}: the outgoing text was not visible before the send's receipt`;
          break;
        }
        // Stay until the send is the saved row AND history has landed, so reconciliation and the
        // history merge (same message_id) are checked in the browser and their page errors count.
        const settled = await page
          .waitForFunction(() => {
            const k = window.__smsProbe.marks;
            return k.savedVisiblePaint !== undefined && k.historyShown !== undefined;
          }, null, { timeout: deferredMs + 8_000 })
          .then(() => true, () => false);
        const after = await page.evaluate(([t, r]) => {
          const p = window.__smsProbe;
          return {
            marks: { ...p.marks },
            shownTimes: (document.querySelector(r)?.textContent ?? "").split(t).length - 1,
            composer: document.querySelector('textarea[placeholder="Type SMS message…"]')?.value ?? null,
            pendingLeft: !!document.querySelector('[data-testid="pending-sms"], [data-testid="pending-sms-status"]'),
          };
        }, [text, REGION[surface]]);
        const k = after.marks;
        const problems = [];
        if (!settled) problems.push("the saved row or history never became visible");
        if (after.shownTimes !== 1) problems.push(`after history landed the sent text showed ${after.shownTimes} times`);
        if (after.composer !== "") problems.push("the composer did not clear");
        if (after.pendingLeft) problems.push("a pending item was left after reconciliation");
        if (expectPending && reconcileBeforeHistory && !(k.savedVisiblePaint < k.historyShown)) {
          problems.push("the saved row was not reconciled before history landed");
        }
        if (problems.length) {
          run.status = "failed";
          run.reason = `send #${i}: ${problems.join("; ")}`;
          break;
        }
        run.sends += 1;
        run.raw.push({
          clickToOutgoingVisible: m.outgoingVisiblePaint - m.click,
          historyAtVisible: sample.historyAtVisible,
          visibleBeforeReceipt: m.outgoingVisiblePaint < receipt,
          savedBeforeHistory: k.savedVisiblePaint < k.historyShown,
        });
      }
      if (run.status === "measured" && run.sends !== deferredSends) {
        run.status = "failed";
        run.reason = `${run.sends} of ${deferredSends} sends measured`;
      }
    } catch (error) {
      run.status = "failed";
      run.reason = String(error.message).split("\n")[0];
    }
    if (errors.length) {
      run.status = "failed";
      run.reason = `page errors: ${errors.join(" | ").slice(0, 300)}`;
    }
    if (run.raw.length) {
      run.metrics = { clickToOutgoingVisible: summary(run.raw.map((r) => r.clickToOutgoingVisible)) };
      run.visibleBeforeHistory = run.raw.filter((r) => r.historyAtVisible === false).length;
      run.visibleBeforeReceipt = run.raw.filter((r) => r.visibleBeforeReceipt).length;
      run.savedBeforeHistory = run.raw.filter((r) => r.savedBeforeHistory).length;
    }
    runs.push(run);
    const dm = run.metrics?.clickToOutgoingVisible;
    console.log(`${label} x${throttle} ${key}: ${run.status.toUpperCase()}${run.reason ? ` — ${run.reason}` : ""}${dm ? ` — click → outgoing VISIBLE p50 ${dm.p50} p95 ${dm.p95} max ${dm.max} ms over ${run.sends} sends; visible before history in ${run.visibleBeforeHistory}, before the receipt in ${run.visibleBeforeReceipt}; saved row before history in ${run.savedBeforeHistory}` : ""}`);
    await page.close();
  }
} finally {
  await browser.close();
}

const conditions = {
  build: "vite production build of the fixture", browser: "Playwright headless Chromium", cpuThrottle: throttle, trigger: "real click on Send only", startState: "no toast on screen before each send (waited for, never removed)",
  thread: "100 SMS, 50 calls, 50 emails", contact: "90 history items loaded", deferredHistoryMs: deferredMs, deferredSends, receiptMs: 1500, rowReadMs: 80, listReadMs: 250,
  visible: "non-zero size, CSS-visible, >=50% inside viewport and clipping ancestors, not covered (elementFromPoint, where falling through a pointer-events:none target to its ancestor is not covering, plus toast rectangles)",
};
await writeFile(`${out}/${label}-x${throttle}.json`, JSON.stringify({ label, throttle, conditions, runs }, null, 2));

// No blocked surface or missing measurement is a pass.
const failed = runs.filter((r) => r.status !== "measured");
const lines = [`### SMS responsiveness fixture — ${label}, CPU x${throttle}`, "", "| Surface | Status | Click → outgoing visible p50 / p95 / max (ms) | Reason |", "|---|---|---|---|"];
for (const r of runs) {
  const m = r.metrics?.clickToOutgoingVisible;
  lines.push(`| ${r.key} | ${r.status} | ${m ? `${m.p50} / ${m.p95} / ${m.max} (n=${r.sends})` : "—"} | ${(r.reason ?? "").replace(/\|/g, "/")} |`);
}
if (deferredMs === 0) lines.push("| deferred-history case | **OFF** (SMS_DEFERRED_HISTORY_MS=0) | — | not run |");
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n\n`);
if (deferredMs === 0) console.log(`::warning title=SMS fixture deferred-history case OFF::${label}: SMS_DEFERRED_HISTORY_MS=0, so sending while history is pending was not checked.`);
for (const r of failed) console.log(`::error title=SMS fixture ${r.status}::${r.key} ${label}: ${r.reason}`);
if (failed.length) process.exitCode = 1;
