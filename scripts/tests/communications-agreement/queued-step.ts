// Runs the normal organization worker against the PostgREST URL used by postgrest.mjs.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sweepAutomationWork } from "../../../supabase/functions/_shared/automations/runtime.ts";
import { dispatchChannel } from "../../../supabase/functions/_shared/automations/channel.ts";
import assert from "node:assert/strict";

const rest = new URL(Deno.env.get("COMMUNICATIONS_TEST_REST_URL")!);
assert.equal(rest.hostname, "127.0.0.1");
const direct: typeof fetch = (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  assert.equal(url.origin, rest.origin);
  assert.ok(url.pathname.startsWith("/rest/v1/"));
  return fetch(new URL(url.pathname.slice("/rest/v1/".length) + url.search, rest), {
    method: request.method, headers: request.headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
  });
};
const db = createClient(rest.origin, Deno.env.get("COMMUNICATIONS_TEST_SERVICE_JWT")!, {
  global: { fetch: direct }, auth: { autoRefreshToken: false, persistSession: false },
});
let providerCalls = 0;
await sweepAutomationWork(db, (client, claim, node, contact) => dispatchChannel(client, claim, node, contact, {
  env: () => undefined,
  fetch: () => { providerCalls++; throw new Error("A suppressed step reached provider handoff"); },
}), Deno.args[0]);
assert.equal(providerCalls, 0);
