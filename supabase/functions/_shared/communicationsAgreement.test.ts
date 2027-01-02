import assert from "node:assert/strict";
import { communicationsAgreementDenial, withCommunicationsAgreement } from "./communicationsAgreement.ts";

const actor = { actor_id: "actor", organization_id: "agency", version: "v1", accepted: true };
const request = (authorization = "Bearer session") => new Request("https://crm.example/invoke", {
  method: "POST",
  headers: { Authorization: authorization },
});
const config = (fetch: typeof globalThis.fetch) => ({ url: "https://project.example", anonKey: "anon", fetch });

Deno.test("agreement check uses the caller JWT, anon API key and configured project", async () => {
  const result = await communicationsAgreementDenial(request(), {}, config(async (url, options) => {
    assert.equal(String(url), "https://project.example/rest/v1/rpc/get_my_communications_agreement");
    assert.equal(options?.method, "POST");
    assert.equal(options?.redirect, "error");
    assert.equal(new Headers(options?.headers).get("authorization"), "Bearer session");
    assert.equal(new Headers(options?.headers).get("apikey"), "anon");
    assert.equal(options?.body, "{}");
    return Response.json(actor);
  }));
  assert.equal(result, null);
});

Deno.test("an outdated acceptance blocks the very next request for the same actor", async () => {
  let current = true;
  const lookup = config(async () => Response.json({ ...actor, accepted: current }));
  assert.equal(await communicationsAgreementDenial(request(), {}, lookup), null);
  current = false;
  const result = await communicationsAgreementDenial(request(), { "Access-Control-Allow-Origin": "https://crm.example" }, lookup);
  assert.equal(result?.status, 403);
  assert.equal(result.headers.get("Access-Control-Allow-Origin"), "https://crm.example");
  assert.equal(result.headers.get("Cache-Control"), "no-store");
  assert.equal((await result.json()).code, "COMMUNICATIONS_AGREEMENT_REQUIRED");
});

Deno.test("a stale agency claim is blocked even when the current agency agreement was accepted", async () => {
  const lookup = config(async () => Response.json({ ...actor, refresh_required: true }));
  const denied = await communicationsAgreementDenial(request(), {}, lookup);
  assert.equal(denied?.status, 403);
  assert.equal((await denied.json()).code, "AGREEMENT_SESSION_REFRESH_REQUIRED");
});

Deno.test("unsigned and expired credentials do not invoke a CRM handler", async () => {
  let calls = 0;
  const check = config(async () => { calls++; return new Response(null, { status: 401 }); });
  for (const header of ["", "Basic unrelated", "Bearer two tokens"]) {
    assert.equal((await communicationsAgreementDenial(request(header), {}, check))?.status, 401);
  }
  assert.equal(calls, 0);
  assert.equal((await communicationsAgreementDenial(request(), {}, check))?.status, 401);
  assert.equal(calls, 1);
});

Deno.test("unavailable or malformed agreement state fails closed", async () => {
  for (const state of [null, [{ ...actor }], { accepted: "true" }, { ...actor, actor_id: null }, { ...actor, organization_id: null }, { ...actor, version: null }, { ...actor, actor_id: 4 }]) {
    const denied = await communicationsAgreementDenial(request(), {}, config(async () => Response.json(state)));
    assert.equal(denied?.status, 503);
  }
  for (const failure of [
    () => Promise.reject(new Error("unreachable")),
    async () => new Response("invalid json"),
    async () => new Response(null, { status: 500 }),
  ]) {
    assert.equal((await communicationsAgreementDenial(request(), {}, config(failure)))?.status, 503);
  }
});

Deno.test("preflight preserves original routing, ordinary unauthorized requests never reach the handler", async () => {
  const seen: string[] = [];
  const secured = withCommunicationsAgreement(req => {
    seen.push(req.method);
    return new Response(null, { status: 204 });
  });
  assert.equal((await secured(new Request("https://crm.example", { method: "OPTIONS" }))).status, 204);
  assert.equal((await secured(new Request("https://crm.example", { method: "POST" }))).status, 401);
  assert.deepEqual(seen, ["OPTIONS"]);
});

Deno.test("Item 06 verification required stops the protected handler without a retry or a 503", async () => {
  const original = globalThis.fetch;
  const originalGet = Deno.env.get;
  let lookups = 0;
  let calls = 0;
  let verified = false;
  try {
    Deno.env.get = (key: string) =>
      key === "SUPABASE_URL" ? "https://project.example" : key === "SUPABASE_ANON_KEY" ? "test" : undefined;
    globalThis.fetch = async (url, init) => {
      lookups++;
      assert.equal(String(url), "https://project.example/rest/v1/rpc/get_my_communications_agreement");
      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer session");
      return verified ? Response.json(actor) : Response.json({ code: "PT401" }, { status: 401 });
    };
    const secured = withCommunicationsAgreement(() => {
      calls++;
      return new Response(null, { status: 204 });
    });
    const denied = await secured(request());
    assert.equal(denied.status, 401);
    assert.equal(denied.headers.get("Cache-Control"), "no-store");
    assert.equal((await denied.json()).code, "UNAUTHORIZED");
    assert.equal(lookups, 1);
    assert.equal(calls, 0);
    verified = true;
    assert.equal((await secured(request())).status, 204);
    assert.equal(lookups, 2);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = original;
    Deno.env.get = originalGet;
  }
});
