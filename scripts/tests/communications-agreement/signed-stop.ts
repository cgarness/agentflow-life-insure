// Exercise the deployed Twilio handler's signature validation and focused PostgreSQL write.
// Only the test server's listening port and local Supabase endpoint differ from production.
import { createHmac, randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const rest = new URL(Deno.env.get("COMMUNICATIONS_TEST_REST_URL")!);
assert.equal(rest.hostname, "127.0.0.1");
const credential = randomUUID();
const account = "AC" + randomUUID().replaceAll("-", "");
Deno.env.set("TWILIO_ACCOUNT_SID", account);
Deno.env.set("TWILIO_AUTH_TOKEN", credential);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", Deno.env.get("COMMUNICATIONS_TEST_SERVICE_JWT")!);

const database = Deno.serve({ hostname: "127.0.0.1", port: 0, onListen() {} }, (request) => {
  const url = new URL(request.url);
  assert.ok(url.pathname.startsWith("/rest/v1/"));
  return fetch(new URL(url.pathname.slice("/rest/v1/".length) + url.search, rest), {
    method: request.method, headers: request.headers, body: request.body,
  });
});
const origin = "http://127.0.0.1:" + database.addr.port;
Deno.env.set("SUPABASE_URL", origin);
const handlerUrl = origin + "/functions/v1/twilio-sms-webhook";
const nativeServe = Deno.serve;
let webhook: Deno.HttpServer<Deno.NetAddr> | undefined;
try {
  Object.defineProperty(Deno, "serve", { configurable: true, value: (handler: Deno.ServeHandler) => {
    webhook = nativeServe({ hostname: "127.0.0.1", port: 0, onListen() {} }, handler);
    return webhook;
  } });
  await import("../../../supabase/functions/twilio-sms-webhook/index.ts");
  assert.ok(webhook);
  const body = new URLSearchParams({
    AccountSid: account, MessageSid: "SM" + randomUUID().replaceAll("-", ""), Body: "STOP",
    From: "+12025550111", To: "+12025550110",
  });
  const message = handlerUrl + [...body.keys()].sort().map(key => key + body.get(key)).join("");
  const signature = createHmac("sha1", credential).update(message).digest("base64");
  const reply = await fetch("http://127.0.0.1:" + webhook.addr.port, {
    method: "POST", body, headers: { "X-Twilio-Signature": signature },
  });
  assert.equal(reply.status, 200, await reply.text());
} finally {
  Object.defineProperty(Deno, "serve", { configurable: true, value: nativeServe });
  await webhook?.shutdown();
  await database.shutdown();
}
