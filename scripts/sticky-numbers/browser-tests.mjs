import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const root = 'http://127.0.0.1:55477/scripts/sticky-numbers/browser.html';
const contactId = '30000000-0000-4000-8000-000000000001';
const surfaceUrl = (surface, extra = '') => `${root}?surface=${surface}&contactId=${contactId}${extra}`;
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const results = [], errors = [];

async function newContext(viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport });
  await context.addInitScript(token => {
    if (location.origin === 'http://127.0.0.1:55477') sessionStorage.setItem('sticky-test-token', token);
  }, process.env.STICKY_ACTOR_TOKEN);
  await context.route('**/*', route => {
    const { hostname } = new URL(route.request().url());
    return ['127.0.0.1', 'localhost'].includes(hostname) ? route.continue() : route.abort();
  });
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
  return context;
}

async function savedDialerNumber(page) {
  const details = page.getByRole('complementary', { name: 'Lead details' });
  const group = details.getByRole('group', { name: 'Contact numbers' });
  await group.waitFor();
  assert.match((await group.innerText()).replace(/\D/g, ''), /2025551111/);
}

try {
  const desktop = await newContext();
  const page = await desktop.newPage();
  for (const surface of ['dialer', 'conversations', 'contact']) {
    await page.goto(surfaceUrl(surface));
    const numbers = page.getByRole('group', { name: 'Contact numbers' });
    await numbers.waitFor({ timeout: 30000 });
    if (surface === 'dialer') {
      await page.getByRole('complementary', { name: 'Lead details' }).getByText('Assigned Number').waitFor();
      await page.getByRole('combobox', { name: 'From number' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Change', exact: true }).count(), 0);
    } else {
      assert.match((await numbers.innerText()).replace(/\D/g, ''), /2025551111/);
    }
    const editor = page.getByRole('textbox', { name: 'SMS message', exact: true });
    await editor.fill('Synthetic browser ' + surface);
    await page.getByTitle('Send SMS', { exact: true }).click({ trial: true });
    const response = page.waitForResponse(r => r.url().endsWith('/functions/v1/twilio-sms') && r.status() === 200);
    await editor.press('Enter');
    assert.equal((await (await response).json()).success, true);
    assert.equal(await page.getByText('Not confirmed', { exact: true }).count(), 0);
    await page.screenshot({ path: `../evidence/browser-${surface}.png`, fullPage: true });
    results.push({ test: `A04 real ${surface} component submits through shared sender`, status: 'passed' });
  }

  await page.goto(surfaceUrl('dialer'));
  const change = page.getByRole('button', { name: 'Manage', exact: true });
  await change.click();
  await page.getByRole('dialog').waitFor();
  await page.getByLabel('Action', { exact: true }).selectOption('reset');
  assert.equal(await page.getByLabel('Number', { exact: true }).count(), 0);
  await page.getByLabel('Reason', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Confirm choice' }).click();
  assert.match(await page.getByRole('alert').innerText(), /reason/i);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await change.evaluate(el => el === document.activeElement), true);
  results.push({ test: 'F07 keyboard modal dismissal, focus return and reset validation', status: 'passed' });

  await page.goto(surfaceUrl('dialer'));
  await savedDialerNumber(page);
  await page.reload();
  await savedDialerNumber(page);
  results.push({ test: 'A05 reload retains server identity', status: 'passed' });
  await page.getByTestId('test-sign-out').click();
  await page.getByTestId('test-sign-in').waitFor();
  assert.equal(await page.getByLabel('Contact numbers').count(), 0);
  await page.getByTestId('test-sign-in').click();
  await savedDialerNumber(page);
  results.push({ test: 'A05 synthetic sign-out/sign-in with cleared client cache retains server identity', status: 'passed' });

  const mobile = await newContext({ width: 390, height: 844 });
  const narrow = await mobile.newPage();
  await narrow.goto(surfaceUrl('dialer'));
  await savedDialerNumber(narrow);
  const from = narrow.getByRole('combobox', { name: 'From number' });
  await from.selectOption('40000000-0000-4000-8000-000000000002');
  const dialog = narrow.getByRole('dialog');
  await dialog.waitFor();
  await dialog.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  await narrow.screenshot({ path: '../evidence/browser-mobile-modal.png', fullPage: true });
  const overflow = await dialog.evaluate(el => [el, ...el.querySelectorAll('select,input,button,p,h2')].filter(x => {
    const r = x.getBoundingClientRect();
    return r.width > 0 && (r.left < 0 || r.right > window.innerWidth + 1);
  }).map(x => x.tagName));
  assert.deepEqual(overflow, []);
  await narrow.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await from.evaluate(el => el === document.activeElement), true);
  results.push({ test: 'A05 F07 dialer From confirmation fits mobile and returns focus', status: 'passed' });

  await narrow.goto(surfaceUrl('dialer', '&viewAs=1'));
  await narrow.getByText('Read-only while viewing as another user.').waitFor();
  assert.equal(await narrow.getByRole('textbox', { name: 'SMS message', exact: true }).count(), 0);
  results.push({ test: 'D04 View As has no send controls', status: 'passed' });
  assert.deepEqual(errors, []);
} catch (error) {
  results.push({ test: 'browser flow', status: 'failed', error: error.message, errors });
  throw error;
} finally {
  await fs.writeFile('../evidence/browser-results.json', JSON.stringify(results, null, 2));
  await browser.close();
}
