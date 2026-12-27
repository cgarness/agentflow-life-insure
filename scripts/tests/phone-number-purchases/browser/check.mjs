import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../../..');
const screenshots = process.env.PHONE_PURCHASE_SCREENSHOTS || '/tmp/phone-number-purchase-browser';
await fs.mkdir(screenshots, { recursive: true });
const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), '--config', path.join(here, 'vite.config.mjs')], { stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => server.kill());
let stdout = '', stderr = '', serverFailure;
server.stdout.on('data', (chunk) => { stdout = (stdout + String(chunk)).slice(-8192); });
server.stderr.on('data', (chunk) => { stderr = (stderr + String(chunk)).slice(-8192); });
server.on('error', (error) => { serverFailure = error.message; });
server.on('exit', (code, signal) => { serverFailure = `Fixture server exited ${code ?? signal}.`; });
const readinessDeadline = Date.now() + 20000;
let ready = false, readinessFailure = 'Fixture server did not respond.';
while (Date.now() < readinessDeadline && !serverFailure) {
  try {
    const response = await fetch('http://127.0.0.1:4177', {
      signal: AbortSignal.timeout(Math.max(1, Math.min(1000, readinessDeadline - Date.now()))),
      redirect: 'error',
    });
    const html = await response.text();
    if (response.ok && html.includes('<title>Phone numbers · synthetic verification</title>')) {
      ready = !serverFailure;
      break;
    }
    readinessFailure = `Fixture readiness returned HTTP ${response.status} without the expected title.`;
  } catch (error) { readinessFailure = error.message; }
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, Math.min(100, readinessDeadline - Date.now()))));
}
if (!ready) {
  server.kill();
  throw new Error(`Fixture server did not start: ${serverFailure || readinessFailure}\nstdout (tail):\n${stdout}\nstderr (tail):\n${stderr}`);
}
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [], external = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    if (route.request().url().startsWith('http://127.0.0.1:4177')) return route.continue();
    external.push(route.request().url()); return route.abort();
  });
  const actions = () => page.evaluate(() => window.phoneFixtureEvents.map((event) => event.body.action));
  await page.goto('http://127.0.0.1:4177');
  assert.equal(await page.getByRole('button', { name: 'Local', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.getByLabel('Area code', { exact: true }).fill('213');
  await page.getByRole('button', { name: 'Search available numbers' }).click();
  await page.getByRole('button', { name: 'Add to cart +12135550100', exact: true }).click();
  await page.getByRole('button', { name: 'Toll-Free', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Prefer 800', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Search available numbers' }).click();
  await page.getByRole('button', { name: 'Add to cart +18005550100', exact: true }).click();
  const offered = await page.getByRole('list', { name: 'Available numbers' }).getByRole('listitem').allTextContents();
  assert.ok(offered[0].includes('+1800') && offered[1].includes('+1888'), '800 precedes 888');
  await page.getByRole('button', { name: 'Add to cart +18885550100', exact: true }).click();
  await page.getByRole('button', { name: 'Review purchase', exact: true }).click();
  const confirm = page.getByRole('button', { name: 'Confirm purchase of 3 numbers', exact: true });
  await confirm.waitFor(); await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Confirm purchase of 3 numbers' && !b.disabled));
  const review = page.getByRole('region', { name: 'Purchase review' });
  assert.equal(await review.getByRole('listitem').count(), 3);
  assert.ok((await review.textContent()).replace(/\s+/g, ' ').includes('USD 5.45'), 'Every selected rental is included in the monthly total');
  assert.equal((await actions()).filter((action) => action === 'purchase').length, 0, 'Review is not billable');
  await page.screenshot({ path: path.join(screenshots, 'desktop-review.png'), fullPage: true });
  await confirm.focus(); await page.keyboard.press('Space');
  await page.getByText('Setup continues automatically.', { exact: false }).waitFor();
  assert.equal((await actions()).filter((action) => action === 'purchase').length, 3);
  assert.equal(await page.evaluate(() => window.phoneFixtureEvents.some((event) => event.name === 'twilio-buy-number' && 'phone_number' in event.body)), false);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal(await page.getByRole('dialog').count(), 0, 'Keyboard closes a completed purchase');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:4177/?scenario=timeout');
  await page.getByRole('button', { name: 'Toll-Free', exact: true }).click();
  await page.getByRole('button', { name: '888 only', exact: true }).click();
  await page.getByRole('button', { name: 'Search available numbers' }).click();
  await page.getByRole('button', { name: 'Add to cart +18885550100', exact: true }).click();
  await page.getByRole('button', { name: 'Review purchase', exact: true }).click();
  const mobileConfirm = page.getByRole('button', { name: 'Confirm purchase of 1 number', exact: true });
  await mobileConfirm.waitFor(); await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Confirm purchase of 1 number' && !b.disabled));
  assert.equal(await page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth), true, 'No narrow-screen dialog overflow');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'No document overflow');
  await page.screenshot({ path: path.join(screenshots, 'mobile-review.png'), fullPage: true });
  await mobileConfirm.click();
  await page.getByText('Purchase status is not confirmed. Check status before continuing.', { exact: true }).waitFor();
  assert.deepEqual((await actions()).filter((a) => ['purchase', 'status'].includes(a)), ['purchase', 'status'], 'A lost response triggers status only');
  assert.equal(await page.getByRole('button', { name: 'Confirm purchase', exact: true }).isDisabled(), true);
  await page.screenshot({ path: path.join(screenshots, 'mobile-needs-review.png'), fullPage: true });
  await page.getByRole('button', { name: 'Check purchase status', exact: true }).click();
  await page.getByText('Setup continues automatically.', { exact: false }).waitFor();
  assert.deepEqual((await actions()).filter((a) => ['purchase', 'status'].includes(a)), ['purchase', 'status', 'status']);

  for (const query of ['agent=true', 'viewAs=true']) {
    await page.goto(`http://127.0.0.1:4177/?${query}`);
    await page.getByRole('alert').waitFor();
    assert.deepEqual(await actions(), [], 'Read-only identities do not reach the service');
    assert.equal(await page.getByRole('button', { name: 'Search available numbers' }).count(), 0);
  }
  await page.goto('http://127.0.0.1:4177/?scenario=old');
  await page.getByRole('button', { name: 'Toll-Free', exact: true }).click();
  await page.getByRole('button', { name: 'Search available numbers' }).click();
  await page.getByText('Phone-number purchasing has changed. Refresh the page before continuing.', { exact: true }).waitFor();
  assert.deepEqual(await actions(), ['search'], 'An old backend never enables purchase');
  for (const [width, theme] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [375, 'dark']]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`http://127.0.0.1:4177/?scenario=setup&theme=${theme}`);
    const directoryRows = page.getByRole('row');
    const rowFor = name => directoryRows.filter({ has: page.getByRole('button', { name: `Details for ${name}` }) });
    const denver = rowFor('Denver, CO'), phoenix = rowFor('Phoenix, AZ'), tampa = rowFor('Tampa, FL');
    const buy = page.getByRole('button', { name: 'Buy number', exact: true });
    const search = page.getByRole('searchbox', { name: 'Search numbers' });
    const sections = page.getByRole('navigation', { name: 'Phone System sections' });
    const mobileSections = page.getByRole('combobox', { name: 'Phone System section', exact: true });
    // Exercise the populated table. A stretched Details button intercepted unrelated clicks in WebKit.
    await tampa.waitFor();
    await search.click();
    assert.ok(await search.evaluate(input => input === document.activeElement), 'Search receives the click');
    await buy.click();
    await page.getByRole('dialog', { name: 'Purchase number' }).waitFor();
    await page.getByRole('dialog', { name: 'Purchase number' }).getByRole('button', { name: 'Local', exact: true }).click({ trial: true });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    if (width < 1024) {
      await mobileSections.selectOption('state-licenses');
      assert.equal(new URL(page.url()).searchParams.get('section'), 'state-licenses');
      await mobileSections.selectOption('phone-numbers');
      assert.equal(await sections.isVisible(), false);
    } else {
      await sections.getByRole('link', { name: 'Call routing' }).click();
      assert.equal(new URL(page.url()).searchParams.get('section'), 'inbound-routing');
      await sections.getByRole('link', { name: 'Numbers' }).click();
      const tools = page.getByRole('button', { name: 'Number tools', exact: true });
      await tools.focus();
      await page.keyboard.press('Enter');
      const reputation = page.getByRole('menuitem', { name: 'Reputation', exact: true });
      assert.equal(new URL(await reputation.getAttribute('href'), page.url()).searchParams.get('section'), 'number-reputation');
      await reputation.focus();
      await page.keyboard.press('Enter');
      assert.equal(new URL(page.url()).searchParams.get('section'), 'number-reputation');
      await sections.getByRole('link', { name: 'Calls & recordings' }).click();
      assert.equal(new URL(page.url()).searchParams.get('section'), 'recordings');
      await sections.getByRole('link', { name: 'Numbers' }).click();
      assert.equal(await mobileSections.isVisible(), false);
    }
    await denver.getByText('Voice active', { exact: true }).waitFor();
    await denver.getByText('SMS registering', { exact: true }).waitFor();
    await tampa.getByText('SMS needs attention', { exact: true }).waitFor();
    await phoenix.getByRole('cell', { name: /Personal.*Sam Lee/ }).waitFor();
    await phoenix.getByText('Texting unknown', { exact: true }).waitFor();
    assert.equal(await phoenix.getByText('SMS ready', { exact: true }).count(), 0, 'Legacy lines never inherit texting readiness');
    assert.equal(await buy.count(), 1, 'The inventory exposes a single purchase action');
    const buyRect = await buy.boundingBox();
    const firstRect = await denver.boundingBox();
    const cells = await denver.getByRole('cell').evaluateAll(elements => elements.map(element => {
      const { x, right, y } = element.getBoundingClientRect();
      return { x, right, y };
    }));
    assert.ok(cells.every(cell => cell.x >= 0 && cell.right <= width), 'Every number field fits within the viewport');
    if (width < 768) assert.ok(cells[2].y > cells[0].y, 'Mobile stacks voice status below the number');
    else assert.equal(cells[2].y, cells[0].y, 'Desktop aligns number and voice in the same table row');
    assert.ok(buyRect.y + buyRect.height <= 900 && firstRect.y + firstRect.height <= 900, 'Purchase and the first line fit in the first viewport');
    for (const [value, name] of [['Denver', 'Denver, CO'], ['(602) 555-0168', 'Phoenix, AZ'], ['Sam Lee', 'Phoenix, AZ']]) {
      await search.fill(value);
      await rowFor(name).waitFor();
      assert.equal(await directoryRows.getByRole('button', { name: /^Details for / }).count(), 1, `Search ${value}`);
    }
    await search.fill('No matching agency line');
    assert.equal(await directoryRows.getByRole('button', { name: /^Details for / }).count(), 0);
    await page.getByRole('button', { name: 'Clear filters' }).click();
    assert.equal(await search.inputValue(), '');
    await denver.waitFor();

    const needsAttention = page.getByRole('button', { name: 'Needs attention' });
    await needsAttention.click();
    await tampa.waitFor();
    assert.equal(await denver.count(), 0, 'A registering line alone does not need intervention');
    assert.equal(await needsAttention.getAttribute('aria-pressed'), 'true');
    await needsAttention.click();
    const details = denver.getByRole('button', { name: 'Details for Denver, CO' });
    // A real text click must reach the cell, even on engines that contain overlays within the row.
    await denver.getByText('Denver, CO', { exact: true }).click({ timeout: 5000 });
    const panel = page.getByRole('region', { name: 'Number details for Denver, CO' });
    await panel.getByRole('button', { name: 'Rename' }).click();
    await panel.getByRole('textbox', { name: 'Number name' }).waitFor();
    await panel.getByRole('button', { name: 'Cancel' }).click();
    assert.equal(await details.getAttribute('aria-expanded'), 'true');
    const otherDetails = phoenix.getByRole('button', { name: 'Details for Phoenix, AZ' });
    await otherDetails.click();
    assert.equal(await details.getAttribute('aria-expanded'), 'false');
    assert.equal(await otherDetails.getAttribute('aria-expanded'), 'true');
    await otherDetails.click();
    assert.equal(await otherDetails.getAttribute('aria-expanded'), 'false');
    await details.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('region', { name: 'Number details for Denver, CO' }).waitFor();
    assert.equal(await details.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Number details fit mobile and desktop widths');
    await details.focus();
    await page.keyboard.press('Space');
    await page.getByRole('region', { name: 'Number details for Denver, CO' }).waitFor({ state: 'detached' });

    assert.equal(await denver.getByText('SMS ready', { exact: true }).count(), 0);
    await page.evaluate(() => { window.numberSetupFixture.ready = true; });
    // The normal production polling operation observes the status transition from the synthetic service.
    await denver.getByText('SMS ready', { exact: true }).waitFor({ timeout: 25000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Directory fits without horizontal scrolling');
    await page.screenshot({ path: path.join(screenshots, `setup-ready-${width}-${theme}.png`), fullPage: true });
    await page.getByRole('button', { name: 'Switch fixture agency' }).click();
    await denver.getByText('SMS ready', { exact: true }).waitFor({ state: 'detached' });
    assert.equal(await buy.count(), 0);
    assert.equal(await page.evaluate(() => new Set(window.numberSetupFixture.queries).size), 1);
  }
  for (const identity of ['agent=true', 'viewAs=true']) {
    await page.goto(`http://127.0.0.1:4177/?scenario=setup&${identity}`);
    const row = page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Details for Denver, CO' }) });
    await row.getByText('Voice active', { exact: true }).waitFor();
    await row.getByText('Texting unknown', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Buy number', exact: true }).count(), 0);
    assert.equal(await page.evaluate(() => window.numberSetupFixture.queries.length), 0);
    assert.deepEqual(await actions(), [], 'Agency sender and setup details stay behind their existing authorized views');
  }
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  console.log('PASS: actual Local/Toll-Free dialog, 800 order, mixed cart, exact prices, keyboard confirmation, mobile layout, timeout status-only recovery, Admin/View As, version skew, city/number/agent search, attention filters, keyboard details, light/dark 1440/390/375 layouts, per-number SMS readiness polling and agency switching. Zero external requests.');
} finally { await browser.close(); server.kill(); }
