// Node 24+. Run the actual four TypeScript entry points with loopback HTTP,
// local PostgREST, and simulated Auth/Twilio. No external network fallback.
import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { registerHooks } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';

export const base = 'http://127.0.0.1:55438';
export const rest = 'http://127.0.0.1:55439';
const sid = prefix => prefix + randomBytes(16).toString('hex');
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
export function sign(secret, claims) {
  const input = encode({ alg: 'HS256', typ: 'JWT' }) + '.' +
    encode({ ...claims, exp: Math.floor(Date.now() / 1000) + 600 });
  return input + '.' + createHmac('sha256', secret).update(input).digest('base64url');
}

export async function serve(secret, owner, admin) {
  const settings = {
    SUPABASE_URL: base,
    SUPABASE_ANON_KEY: sign(secret, { role: 'anon' }),
    SUPABASE_SERVICE_ROLE_KEY: sign(secret, { role: 'service_role' }),
    TWILIO_MASTER_ACCOUNT_SID: sid('AC'), TWILIO_MASTER_AUTH_TOKEN: randomUUID(),
    TWILIO_API_KEY_SID: sid('SK'), TWILIO_API_KEY_SECRET: randomUUID(), TWILIO_TWIML_APP_SID: sid('AP'),
  };
  const caller = p => sign(secret, { sub: p.id, role: 'authenticated', is_super_admin: p === owner });
  const sessions = new Map([[caller(owner), owner], [caller(admin), admin]]);
  const counts = new Map(), tokens = new Map(), modes = new Map(), dispatches = new Map();
  const issues = [], handlers = new Map(), native = globalThis.fetch;
  let current, intercepted = 0, calls = 0;
  const attempt = async req => {
    const auth = btoa(settings.TWILIO_MASTER_ACCOUNT_SID + ':' + settings.TWILIO_MASTER_AUTH_TOKEN);
    if (req.method !== 'POST' || req.redirect !== 'error' || req.headers.get('authorization') !== 'Basic ' + auth) {
      issues.push('unexpected provider transport');
      throw new Error('invalid test transport');
    }
    const name = new URLSearchParams(await req.text()).get('FriendlyName');
    calls++;
    counts.set(name, (counts.get(name) ?? 0) + 1);
    const mode = modes.get(name);
    const token = randomBytes(16).toString('hex');
    tokens.set(name, token);
    const payload = {
      friendly_name: name, owner_account_sid: settings.TWILIO_MASTER_ACCOUNT_SID,
      sid: sid('AC'), auth_token: token, status: 'active',
    };
    if (mode === 'delayed') await delay(300);
    if (mode === 'lost') throw new Error(token);
    if (mode === 'timeout') {
      await delay(12000, null, { signal: req.signal });
      issues.push('missing outbound timeout');
    }
    if (mode === 'incomplete') delete payload.auth_token;
    if (mode === 'invalid') return new Response('{' + token);
    if (mode === 'wrong-parent') payload.owner_account_sid = sid('AC');
    if (mode === 'error') return Response.json({ ...payload, message: token }, { status: 503 });
    return Response.json(payload, { status: 201 });
  };

  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (req.url === 'https://api.twilio.com/2010-04-01/Accounts.json') return attempt(req);
    if (url.origin !== base) {
      issues.push('unexpected nonlocal destination');
      throw new Error('nonlocal destination blocked');
    }
    const actor = sessions.get(req.headers.get('authorization')?.slice(7));
    if (url.pathname === '/auth/v1/user') {
      return actor ? Response.json({ id: actor.id, aud: 'authenticated' }) : new Response(null, { status: 401 });
    }
    if (url.pathname === '/rest/v1/rpc/get_my_communications_agreement') {
      return actor ? Response.json({ actor_id: actor.id, organization_id: actor.org,
        accepted: true, version: 'synthetic' }) : new Response(null, { status: 401 });
    }
    if (url.pathname.startsWith('/rest/v1/')) {
      const destination = rest + url.pathname.slice(8) + url.search;
      const forward = { method: req.method, headers: req.headers, redirect: 'error', signal: req.signal };
      if (req.body) forward.body = await req.text();
      const result = await native(destination, forward);
      if (url.pathname.endsWith('/claim_twilio_provisioning') && result.ok) {
        const claim = await result.clone().json();
        if (modes.get(claim?.name) === 'lost-claim') {
          await result.body.cancel();
          intercepted++;
          throw new Error('simulated loss after claim commit');
        }
      }
      if (url.pathname.endsWith('/finish_twilio_provisioning') && result.ok &&
          modes.get(JSON.parse(forward.body).p_org_id) === 'lost-finish') {
        await result.body.cancel();
        intercepted++;
        throw new Error('simulated loss after successful settlement');
      }
      return result;
    }
    if (!url.pathname.startsWith('/functions/v1/')) throw new Error('unexpected test route');
    return native(req, { redirect: 'error' });
  };
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'https://esm.sh/@supabase/supabase-js@2') {
        return next('@supabase/supabase-js', context);
      }
      return next(specifier, context);
    },
  });
  globalThis.Deno = { env: { get: key => settings[key] }, serve: fn => handlers.set(current, fn) };
  for (current of ['dispatch-twilio-provisioning', 'provision-twilio-subaccount', 'retry-twilio-provisioning', 'twilio-token']) {
    await import(new URL('../../../supabase/functions/' + current + '/index.ts', import.meta.url));
    assert(handlers.has(current));
  }
  const server = createServer(async (req, res) => {
    try {
      const handler = handlers.get(req.url.split('/').pop());
      if (!handler || req.method !== 'POST') return res.writeHead(404).end();
      let body = '';
      for await (const chunk of req) body += chunk;
      const org = JSON.parse(body).organization_id;
      const dispatch = req.url === '/functions/v1/dispatch-twilio-provisioning';
      if (dispatch) {
        if (req.headers.authorization === 'Bearer ' + settings.SUPABASE_SERVICE_ROLE_KEY) issues.push('reusable key in queue');
        if (modes.get(org) === 'capture' && !dispatches.has(org)) {
          dispatches.set(org, { captured: req.headers.authorization });
          return res.writeHead(202).end();
        }
      }
      const result = await handler(new Request(base + req.url, { method: 'POST', headers: req.headers, body }));
      const text = await result.text();
      if ([...tokens.values()].some(t => text.includes(t))) issues.push('provider secret in response');
      if (dispatch && !dispatches.has(org)) dispatches.set(org, { status: result.status });
      res.writeHead(result.status, Object.fromEntries(result.headers)).end(text);
    } catch {
      issues.push('unexpected handler exception');
      res.writeHead(500).end();
    }
  });
  await new Promise((resolve, reject) => server.on('error', reject).listen(55438, '127.0.0.1', resolve));
  function post(route, org, authorization) {
    return native(base + '/functions/v1/' + route, { method: 'POST', redirect: 'error',
      headers: { authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify(org ? { organization_id: org } : {}) });
  }
  const [ownerJwt, adminJwt] = sessions.keys();
  return {
    dispatches, modes, issues, tokens, counts,
    calls: () => calls, losses: () => intercepted,
    worker: (org, trusted = true) => post('provision-twilio-subaccount', org,
      'Bearer ' + (trusted ? settings.SUPABASE_SERVICE_ROLE_KEY : adminJwt)),
    replay: (org, proof) => post('dispatch-twilio-provisioning', org, proof),
    retry: (org, privileged = true) => post('retry-twilio-provisioning', org, 'Bearer ' + (privileged ? ownerJwt : adminJwt)),
    phone: () => post('twilio-token', null, 'Bearer ' + adminJwt),
    async close() {
      await new Promise(resolve => server.close(resolve));
      hooks.deregister();
      globalThis.fetch = native;
      delete globalThis.Deno;
    },
  };
}
