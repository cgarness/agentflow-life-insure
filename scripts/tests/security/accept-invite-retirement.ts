// Deno 2.5.6, separate process. See the SEC-02b verification matrix for the offline import map.
import { dispatch } from "./support/create-user-http.ts";

function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

const api = "https://isolated-api.invalid";
for (const name of ["net", "read", "write", "run", "ffi", "env"] as const) {
  check((await Deno.permissions.query({ name })).state !== "granted", "Unexpected permission: " + name);
}
check(Deno.env.get("SUPABASE_URL") === api, "Expected synthetic API");
check(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") === "synthetic-local-only", "Expected synthetic key");

function invitation(role: string, status = "Pending", lifetime = 3600000) {
  return {
    token: crypto.randomUUID(),
    status,
    expires_at: new Date(Date.now() + lifetime).toISOString(),
    id: crypto.randomUUID(),
    organization_id: crypto.randomUUID(),
    email: crypto.randomUUID() + "@example.invalid",
    role,
    first_name: "Example",
    last_name: role,
  };
}
const agent = invitation("Agent"), leader = invitation("Team Leader");
const revoked = invitation("Agent", "Revoked"), used = invitation("Agent", "Accepted");
const expired = invitation("Agent", "Pending", -3600000);
const replacement = invitation("Agent");
const rotated = replacement.token;
replacement.token = crypto.randomUUID();
const rows = [agent, leader, revoked, used, expired, replacement];
const before = JSON.stringify(rows);
const password = crypto.randomUUID();
const url = api + "/functions/v1/accept-invite";
const results: { name: string; status: number }[] = [];

// Count attempts outside the handler. The SDK and handler can both catch errors.
let envReads = 0, attempts = 0, verifiedReads = 0;
let configFailure = false;
const originalGet = Deno.env.get.bind(Deno.env);
Deno.env.get = (key: string) => {
  envReads++;
  if (configFailure && key === "SUPABASE_URL") throw new Error("private " + password);
  return originalGet(key);
};
let expectedToken: string | undefined;
let queryFailure = false;
const projection = "id,email,role,first_name,last_name,organization_id";
globalThis.fetch = (input, init) => {
  attempts++;
  const req = new Request(input, init);
  const target = new URL(req.url);
  const p = target.searchParams;
  check(expectedToken && req.method === "GET", "Unexpected transport or method");
  check(target.origin === api && target.pathname === "/rest/v1/invitations", "Unexpected resource");
  check(p.size === 4 && p.get("select") === projection, "Wrong lookup projection");
  check(p.get("status") === "eq.Pending" && p.get("token") === "eq." + expectedToken, "Wrong lookup filters");
  const expiry = p.get("expires_at") ?? "";
  const now = Date.parse(expiry.slice(3));
  check(expiry.startsWith("gt.") && Math.abs(Date.now() - now) < 5000, "Missing current expiry boundary");
  verifiedReads++;
  if (queryFailure) {
    return Promise.resolve(Response.json({ message: "private " + password }, { status: 403 }));
  }
  const matches = rows.filter((row) =>
    row.token === expectedToken && row.status === "Pending" && Date.parse(row.expires_at) > now
  );
  return Promise.resolve(Response.json(matches));
};
await import("../../../supabase/functions/accept-invite/index.ts");

function request(method: string, query = "", body?: unknown) {
  return new Request(url + query, {
    method,
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
async function expect(name: string, req: Request, status: number, payload: unknown) {
  const res = await dispatch(req);
  check(res.status === status, name + ": expected " + status + ", got " + res.status);
  check(res.headers.get("access-control-allow-origin") === "*", name + ": CORS origin");
  check(
    res.headers.get("access-control-allow-headers") === "authorization, x-client-info, apikey, content-type",
    name + ": CORS headers",
  );
  check(!res.headers.has("location"), name + ": redirect");
  if (req.method === "OPTIONS") {
    check(await res.text() === "ok", name + ": preflight response");
  } else {
    check(res.headers.get("cache-control") === "no-store", name + ": cache policy");
    check(res.headers.get("content-type") === "application/json", name + ": content type");
    const actual = await res.json();
    check(
      JSON.stringify(actual) === JSON.stringify(payload),
      name + ": unexpected response fields or values",
    );
  }
  results.push({ name, status });
}

function assertIsolated() {
  check(envReads === 0, "Secret read during initialization, preflight or refusal");
  check(attempts === 0, "Downstream attempt during initialization, preflight or refusal");
  check(JSON.stringify(rows) === before, "Invitation state changed");
}
const query = "?token=" + agent.token;
await expect("preflight", request("OPTIONS", query, { action: "accept" }), 200, "ok");
assertIsolated();
const deny = (name: string, fields: Record<string, unknown>, search = "") =>
  expect(name, request("POST", search, { action: "accept", ...fields }), 410, {
    success: false,
    error: "Please open the original invitation link to sign up.",
  });
for (
  const [name, fields, search] of [
    ["no credentials", {}],
    ["missing password", { token: agent.token }],
    ["missing token", { password }],
    ["empty token", { token: "", password }],
    ["invalid token type", { token: {}, password }],
    ["query token", { password }, query],
    ["conflicting tokens", { token: leader.token, password }, query],
    ["agent", { token: agent.token, password }],
    ["leader", { token: leader.token, password }],
    ["revoked", { token: revoked.token, password }],
    ["expired", { token: expired.token, password }],
    ["already accepted", { token: used.token, password }],
    ["rotated", { token: rotated, password }],
    ["replacement", { token: replacement.token, password }],
    ["forged claims", {
      token: agent.token,
      password,
      role: "Super Admin",
      organization_id: leader.organization_id,
    }],
  ] as const
) {
  await deny(name, fields, search);
  assertIsolated();
}
await Promise.all(
  Array.from(
    { length: 16 },
    (_, i) => deny("concurrent " + i, { token: i % 2 ? agent.token : leader.token, password }),
  ),
);
await deny("replay", { token: agent.token, password });
assertIsolated();
const denied = results.filter((r) => r.status === 410).length;
const refusalEffects = { envReads, attempts };

for (
  const [name, req] of [
    ["missing", request("GET")],
    ["blank", request("POST", "", { token: "" })],
    ["non-string", request("POST", "", { token: {} })],
    ["malformed", request("POST", "", "{")],
    ["empty body", request("POST")],
    ["null body", request("POST", "", "null")],
  ] as const
) {
  await expect(name, req, 400, { success: false, error: "Missing token parameter" });
  assertIsolated();
}

async function lookup(name: string, req: Request, token: string, row?: typeof agent) {
  const prior = attempts;
  expectedToken = token;
  const expected = row
    ? {
      success: true,
      email: row.email,
      role: row.role,
      first_name: row.first_name,
      last_name: row.last_name,
      organization_id: row.organization_id,
      invitation_id: row.id,
    }
    : { success: false, error: "Invitation not found or expired" };
  await expect(name, req, row ? 200 : 404, expected);
  expectedToken = undefined;
  check(attempts === prior + 1 && verifiedReads === attempts, name + ": expected one verified read only");
}
await lookup("GET", request("GET", query), agent.token, agent);
await lookup("query action is lookup only", request("GET", query + "&action=accept"), agent.token, agent);
await lookup("POST lookup", request("POST", "", { token: leader.token }), leader.token, leader);
await lookup("POST query wins", request("POST", query, { token: leader.token }), agent.token, agent);
await lookup("POST malformed with query", request("POST", query, "{"), agent.token, agent);
await lookup("POST empty with query", request("POST", query), agent.token, agent);
for (const method of ["PUT", "PATCH", "DELETE", "HEAD"]) {
  await lookup(method + " query stays read-only", request(method, query), agent.token, agent);
}
const inactive = { expired: expired.token, revoked: revoked.token, used: used.token, rotated };
for (const [name, token] of Object.entries(inactive)) {
  await lookup(name + " lookup", request("GET", "?token=" + token), token);
}
await lookup(
  "replacement token",
  request("GET", "?token=" + replacement.token),
  replacement.token,
  replacement,
);
queryFailure = true;
await lookup("query failure", request("GET", query), agent.token);
queryFailure = false;
configFailure = true;
const beforeFailure = attempts;
await expect("configuration failure", request("GET", query), 500, {
  success: false,
  error: "Could not verify invitation",
});
check(attempts === beforeFailure, "Transport on configuration failure");
check(JSON.stringify(rows) === before, "Lookup changed invitation state");
check(envReads > 0 && verifiedReads === attempts, "Instrumentation failed");
console.log(
  JSON.stringify(
    {
      passed: results.length,
      denied,
      refusalEffects,
      verifiedReads,
      unexpected: attempts - verifiedReads,
      results,
    },
    null,
    2,
  ),
);
