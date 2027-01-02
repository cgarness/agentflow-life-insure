// Run via item06-run.sh. No credentials or codes in command-line arguments or evidence.
// Real disposable Auth, same client and storage before and after a normal sign-out.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { AuthClient } from '@supabase/auth-js';

export function localClient(endpoint) {
  const base = new URL(endpoint);
  assert.equal(base.origin, endpoint);
  assert.equal(base.protocol, 'http:');
  assert.equal(base.hostname, '127.0.0.1');
  assert.ok(base.port);
  const store = new Map();
  return new AuthClient({
    url: endpoint, autoRefreshToken: false, persistSession: true, detectSessionInUrl: false,
    storage: {
      getItem: name => store.get(name) ?? null,
      setItem: (name, value) => store.set(name, value),
      removeItem: name => { store.delete(name); },
    },
    fetch: (url, opts) => {
      assert.equal(new URL(url).origin, endpoint);
      return fetch(url, { ...opts, redirect: 'error' });
    },
  });
}

export function ok(result, label) {
  if (result.error) throw new Error(label + ': ' + String(result.error.status ?? 'transport'));
  return result.data;
}

// The throwaway authenticator seed stays in memory and goes to a local library over stdin.
export async function proveFactor(client, factor) {
  if (Date.now() % 30000 > 26500) await wait(30500 - Date.now() % 30000);
  const proc = spawnSync('python3', ['-c', 'import sys,pyotp;print(pyotp.TOTP(sys.stdin.read()).now())'],
    { input: factor.totp.secret, encoding: 'utf8', timeout: 5000 });
  if (proc.status !== 0 || !/^\d{6}$/.test(proc.stdout.trim())) throw new Error('Disposable TOTP helper failed');
  ok(await client.mfa.challengeAndVerify({ factorId: factor.id, code: proc.stdout.trim() }), 'TOTP verification');
}

export async function trustProof(auth, long) {
  const client = localClient(auth);
  const account = { email: 'browser-' + randomBytes(8).toString('hex') + '@example.invalid',
    password: randomBytes(24).toString('base64url') + 'a9A!' };
  ok(await client.signUp(account), 'test signup');
  const device = ok(await client.mfa.enroll({factorType:'totp', friendlyName:'Test device'}), 'test enrollment');
  await proveFactor(client, device);
  const level = async () => ok(await client.mfa.getAuthenticatorAssuranceLevel(), 'read assurance');
  assert.equal((await level()).currentLevel, 'aal2');
  ok(await client.refreshSession(), 'ordinary verified refresh');
  assert.equal((await level()).currentLevel, 'aal2');
  console.log('PASS Google Authenticator-compatible TOTP and verified session refresh');
  ok(await client.signOut(), 'sign out');
  assert.ok(!ok(await client.getSession(), 'signed out').session);
  ok(await client.signInWithPassword(account), 'fresh sign-in');
  const fresh = await level();
  assert.equal(fresh.currentLevel, 'aal1');
  assert.equal(fresh.nextLevel, 'aal2');
  console.log('PASS same browser after sign-out requires another factor. 30-day trust UNAVAILABLE in this client and provider flow.');
  console.log('NOT RUN trust expiry, renewal, and revocation: provider issued no trusted-browser credential.');
  if (long) {
    console.log('Waiting beyond the isolated 15-minute incomplete-MFA limit.');
    await wait(905000);
    const refreshed = await client.refreshSession();
    if (!refreshed.error) {
      assert.equal((await level()).currentLevel, 'aal1');
      console.log('REVIEW incomplete login still refreshable past 15 minutes, no MFA elevation.');
    } else {
      assert.ok([400,401,403].includes(refreshed.error.status));
      console.log('PASS incomplete login refresh refused after 905 seconds, HTTP', refreshed.error.status);
    }
  }
  ok(await client.signOut({scope:'local'}), 'test sign-out');
}
if (process.argv[1]?.endsWith('/item06-trusted-browser.mjs')) {
  await trustProof(process.env.ITEM06_LOCAL_AUTH, process.argv.includes('--long'));
}
