// Deno 2.5.6. See the foundation verification matrix for the offline import map.
// Execute the production handler and SDK. Capture requests before they leave the process.
import { dispatch } from "./support/create-user-http.ts";
import { attempts, type Delivery, setDelivery } from "./support/create-user-mail.ts";

function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error(reason);
}

const api = "https://isolated-api.invalid";
const site = "https://site.invalid";
for (const permission of ["net", "read", "write", "run", "ffi", "env"] as const) {
  const result = await Deno.permissions.query({ name: permission });
  check(result.state !== "granted", "Unexpected unrestricted permission: " + permission);
}
for (
  const [name, value] of Object.entries({
    SUPABASE_URL: api,
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-local-only",
    RESEND_API_KEY: "synthetic-mail-only",
    PUBLIC_SITE_URL: site + "/",
  })
) {
  check(Deno.env.get(name) === value, "Use synthetic configuration for " + name);
}

const invalid = "This invitation link is not valid. Ask your admin to send a new one.";
const closed = "Self-service signup is temporarily disabled. Please use a valid invitation link.";
const credentials = "Email and password are required";
const password = crypto.randomUUID();
const busy = "This invitation is already in use.";
const failed = "Could not complete signup. Please try again.";
const uncertain = "We could not verify your signup. Check your email or contact your agency administrator.";
const agent = {
  token: crypto.randomUUID(),
  email: "agent@example.invalid",
  status: "Pending",
  expires_at: new Date(Date.now() + 3600000).toISOString(),
};
const leader = { ...agent, token: crypto.randomUUID(), email: "leader@example.invalid" };
const forged = {
  id: crypto.randomUUID(),
  user_id: crypto.randomUUID(),
  attempt_id: crypto.randomUUID(),
  organization_id: crypto.randomUUID(),
  role: "Super Admin",
  upline_id: crypto.randomUUID(),
  licensed_states: ["NV"],
  commission_level: "130%",
  is_super_admin: true,
  platform_role: "platform_admin",
  email_confirm: true,
  app_metadata: { role: "Admin" },
  user_metadata: { signup_source: "self_serve" },
  redirectTo: "https://untrusted.invalid/",
  to: "other@example.invalid",
};

const routes = {
  begin: "/rest/v1/rpc/begin_invitation_signup",
  create: "/auth/v1/admin/users",
  resolve: "/rest/v1/rpc/resolve_invitation_signup",
  link: "/auth/v1/admin/generate_link",
};
type Step = keyof typeof routes;
type Case = {
  name: string;
  invite?: typeof agent;
  body?: Record<string, unknown>;
  method?: string;
  rawBody?: string;
  begin?: "absent" | "error" | "disconnect" | "busy" | "badAttempt" | "badUser" | "aliased" | "extra";
  create?: "refused" | "disconnect" | "wrongUser";
  resolve?: "created" | "invalid" | "not_created" | "unknown" | "error" | "disconnect" | "malformed";
  link?: "error" | "disconnect" | "missingLink" | "missingUser" | "wrongUser" | "unsafeLink";
  delivery?: Delivery;
  noKey?: boolean;
  status: number;
  error?: string;
  steps: Step[];
};
const explicit = { signup_source: "invite" };
const ordinary = { signup_source: "self_serve", organization_name: "Synthetic" };
const noInvite: Record<string, Record<string, unknown>> = {
  "absent token": {},
  "explicit self-service": ordinary,
  "forged authority": forged,
  "blank token": { invite_token: "  " },
  "non-string token": { invite_token: {} },
  "unknown source": { signup_source: "web" },
};

type Scenario = Omit<Case, "name" | "status" | "error" | "steps">;
function refused(name: string, options: Scenario = {}): Case {
  return { name, invite: agent, ...options, status: 400, error: invalid, steps: ["begin"] };
}

const resolved: Step[] = ["begin", "create", "resolve"];
function stopped(name: string, options: Scenario, error = uncertain): Case {
  return { name, invite: leader, ...options, status: 200, error, steps: resolved };
}

function accepted(name: string, options: Scenario = {}): Case {
  const delivery = options.link || options.noKey ? undefined : options.delivery ?? "sent";
  return {
    name,
    invite: agent,
    ...options,
    status: 200,
    steps: options.noKey ? resolved : [...resolved, "link"],
    delivery,
  };
}

const cases: Case[] = [
  ...["GET", "HEAD", "PATCH", "PUT", "DELETE"].map((method) => ({
    name: "unsupported method " + method,
    method,
    status: 405,
    error: "Method not allowed.",
    steps: [],
  })),
  ...["{", "null", "[]", "123"].map((rawBody, i) => ({
    name: "malformed body " + i,
    rawBody,
    status: 400,
    error: invalid,
    steps: [],
  })),
  ...Object.entries(noInvite).map(([name, body]) => ({ name, body, status: 403, error: closed, steps: [] })),
  { name: "missing email", body: { email: "" }, status: 200, error: credentials, steps: [] },
  {
    name: "missing password",
    body: { ...explicit, password: null },
    status: 200,
    error: credentials,
    steps: [],
  },
  {
    name: "non-string password",
    body: { ...explicit, password: {} },
    status: 200,
    error: credentials,
    steps: [],
  },
  {
    name: "non-string email",
    body: { ...explicit, email: ["a@b.invalid"] },
    status: 200,
    error: credentials,
    steps: [],
  },
  { name: "missing token", body: explicit, status: 400, error: invalid, steps: [] },
  ...["", "  ", true, {}, "bad-token", agent.token + "junk"].map((invite_token, i) => ({
    name: "unusable invite token " + i,
    body: { ...explicit, invite_token },
    status: 400,
    error: invalid,
    steps: [],
  })),
  // The handler sees an opaque refusal. Real row validation runs separately in PostgreSQL.
  refused("unknown token", { begin: "absent" }),
  refused("expired", { invite: { ...agent, expires_at: "2000-01-01T00:00:00Z" } }),
  refused("invalid expiry", { invite: { ...agent, expires_at: "invalid" } }),
  refused("revoked", { invite: { ...agent, status: "Revoked" } }),
  refused("already accepted", { invite: { ...agent, status: "Accepted" } }),
  refused("different email", { body: { email: leader.email } }),
  refused("wildcards are literal", { body: { email: "a%_t@example.invalid" } }),
  refused("grant refused", { begin: "error" }),
  refused("grant response lost", { begin: "disconnect" }),
  refused("grant contains unexpected fields", { begin: "extra" }),
  refused("invalid attempt ID", { begin: "badAttempt" }),
  refused("invalid account ID", { begin: "badUser" }),
  refused("attempt ID equals public user ID", { begin: "aliased" }),
  { ...refused("signup already running", { begin: "busy" }), status: 409, error: busy },
  { ...stopped("invalidated invitation", { create: "refused", resolve: "invalid" }, invalid), status: 400 },
  stopped("Auth refused before commit", { create: "refused", resolve: "not_created" }, failed),
  stopped("Auth disconnected before commit", { create: "disconnect", resolve: "not_created" }, failed),
  stopped("Auth response inconsistent with database", { resolve: "not_created" }),
  stopped("Auth returned another identity", { create: "wrongUser" }),
  stopped("unknown result", { resolve: "unknown" }),
  stopped("lost result after Auth refusal", { create: "refused", resolve: "disconnect" }),
  stopped("both responses lost", { create: "disconnect", resolve: "disconnect" }),
  stopped("result unavailable after possible commit", { resolve: "error" }),
  stopped("lost result after possible commit", { resolve: "disconnect" }),
  stopped("malformed result", { resolve: "malformed" }),
  accepted("token only"),
  accepted("explicit invite", { invite: leader, body: explicit }),
  accepted("token overrides source", { body: ordinary }),
  accepted("trimmed names", { body: { first_name: "  Jane ", last_name: " Jones " } }),
  accepted("normalized invited email", {
    invite: { ...agent, email: " AGENT@EXAMPLE.INVALID " },
    body: { email: agent.email },
  }),
  accepted("normalized signup email", { invite: leader, body: { email: " LEADER@EXAMPLE.INVALID " } }),
  accepted("database proves commit after lost Auth response", { create: "disconnect" }),
  accepted("missing mail key", { noKey: true }),
  accepted("link refusal", { link: "error" }),
  accepted("link transport exception", { link: "disconnect" }),
  accepted("missing action link", { link: "missingLink" }),
  accepted("missing link identity", { link: "missingUser" }),
  accepted("wrong link identity", { link: "wrongUser" }),
  accepted("unsafe link", { link: "unsafeLink" }),
  accepted("provider refusal", { delivery: "rejected" }),
  accepted("provider exception", { delivery: "threw" }),
  accepted("provider missing ID", { delivery: "missingId" }),
  accepted("provider blank ID", { delivery: "blankId" }),
  accepted("provider numeric ID", { delivery: "wrongType" }),
  accepted("provider missing error field", { delivery: "missingError" }),
  accepted("provider returns error and ID", { delivery: "conflicting" }),
];

const denied: string[] = [];
class Disconnect extends Error {}
let adapter: ((request: Request) => Promise<Response>) | undefined;
globalThis.fetch = async (input, init) => {
  try {
    check(adapter, "fetch outside a case");
    return await adapter(new Request(input, init));
  } catch (error) {
    // Even a caught extra fetch, release, retry or malformed request must fail this test.
    if (!(error instanceof Disconnect)) denied.push(String(error));
    throw error;
  }
};

// The Auth SDK logs network exceptions. Capture logs in memory and never print their contents.
const logs: string[] = [];
const report = console.log.bind(console);
for (const key of ["debug", "info", "log", "warn", "error"] as const) {
  console[key] = (...args: unknown[]) => logs.push(Deno.inspect(args, { depth: 8 }));
}

let secretReads = 0;
const readEnv = Deno.env.get.bind(Deno.env);
Deno.env.get = (key: string) => {
  if (key === "RESEND_API_KEY" || key === "SUPABASE_SERVICE_ROLE_KEY") secretReads++;
  return readEnv(key);
};
await import("../../../supabase/functions/create-user/index.ts");
const preflight = await dispatch(new Request(site, { method: "OPTIONS" }));
check(preflight.status === 200 && await preflight.text() === "ok", "OPTIONS contract");
const cors = "authorization, x-client-info, apikey, content-type";
check(
  preflight.headers.get("access-control-allow-headers") === cors &&
    preflight.headers.get("access-control-allow-origin") === "*",
  "OPTIONS CORS",
);
check(!secretReads && !attempts.length && !denied.length, "unexpected startup or preflight I/O");

function exact(actual: Record<string, unknown>, expected: Record<string, unknown>, label: string) {
  check(
    Object.keys(actual).length === Object.keys(expected).length &&
      Object.entries(expected).every(([key, value]) => actual[key] === value),
    label,
  );
}

const failureResponse = () => Response.json({ message: "synthetic-private-error" }, { status: 400 });
function transport(
  test: Case,
  body: Record<string, unknown>,
  seen: Step[],
  grant: { user_id: string; attempt_id: string },
  actionLink: string,
) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const step = test.steps[seen.length];
    const row = test.invite;
    check(
      row && step && url.origin === api && request.method === "POST" && routes[step] === url.pathname,
      test.name + " unexpected SDK request",
    );
    check(request.headers.get("authorization") === "Bearer synthetic-local-only", "wrong authorization");
    check(url.searchParams.size === (step === "link" ? 1 : 0), "unexpected request parameters");
    const payload = await request.json();
    const email = String(body.email).trim().toLowerCase();
    seen.push(step);
    if (step === "begin") {
      exact(payload, { p_token: row.token, p_email: email }, "grant request");
      if (test.begin === "disconnect") throw new Disconnect();
      if (test.begin === "error") return failureResponse();
      if (
        test.begin === "absent" || row.email.trim().toLowerCase() !== email ||
        row.status !== "Pending" || !(Date.parse(row.expires_at) > Date.now())
      ) return Response.json(null);
      if (test.begin === "busy") return Response.json({ busy: true });
      if (test.begin === "badAttempt") return Response.json({ ...grant, attempt_id: "bad" });
      if (test.begin === "badUser") return Response.json({ ...grant, user_id: "bad" });
      if (test.begin === "aliased") return Response.json({ ...grant, attempt_id: grant.user_id });
      if (test.begin === "extra") return Response.json({ ...grant, role: "Admin" });
      return Response.json(grant);
    }
    if (step === "resolve") {
      exact(payload, { p_attempt_id: grant.attempt_id }, "resolve request");
      if (test.resolve === "error") return failureResponse();
      if (test.resolve === "disconnect") throw new Disconnect();
      if (test.resolve === "malformed") return Response.json(["created"]);
      return Response.json(test.resolve ?? "created");
    }
    if (step === "create") {
      const { user_metadata, ...attributes } = payload;
      exact(
        attributes,
        { id: grant.user_id, email, password, email_confirm: false },
        "unconfirmed Auth identity",
      );
      exact(user_metadata, {
        first_name: String(body.first_name ?? "").trim(),
        last_name: String(body.last_name ?? "").trim(),
        needs_app_wizard: true,
        signup_source: "invite",
      }, "unexpected Auth metadata");
      if (test.create === "disconnect") throw new Disconnect();
      if (test.create === "refused") return failureResponse();
      return Response.json({
        id: test.create === "wrongUser" ? crypto.randomUUID() : grant.user_id,
        email,
        user_metadata,
        app_metadata: {},
        aud: "authenticated",
        created_at: new Date().toISOString(),
      });
    }
    exact(
      payload,
      { email, password, type: "signup", redirectTo: site + "/dashboard" },
      "confirmation payload",
    );
    check(url.searchParams.get("redirect_to") === site + "/dashboard", "confirmation redirect");
    if (test.link === "disconnect") throw new Disconnect();
    if (test.link === "error") return failureResponse();
    return Response.json({
      id: test.link === "missingUser"
        ? undefined
        : test.link === "wrongUser"
        ? crypto.randomUUID()
        : grant.user_id,
      email,
      action_link: test.link === "missingLink"
        ? undefined
        : test.link === "unsafeLink"
        ? "http://invalid.example"
        : actionLink,
    });
  };
}

const results = [];
for (const test of cases) {
  const body = {
    email: test.invite?.email ?? agent.email,
    password,
    ...(test.invite && { ...forged, invite_token: " " + test.invite.token + " " }),
    ...test.body,
  };
  const seen: Step[] = [];
  const before = attempts.length;
  const readsBefore = secretReads;
  setDelivery(test.delivery ?? "sent");
  const grant = { user_id: crypto.randomUUID(), attempt_id: crypto.randomUUID() };
  const actionLink = api + "/auth/v1/verify?token=" + crypto.randomUUID();
  adapter = transport(test, body, seen, grant, actionLink);
  if (test.noKey) Deno.env.delete("RESEND_API_KEY");
  const response = await dispatch(
    new Request(site + "/signup?invite_token=" + forged.id, {
      method: test.method ?? "POST",
      headers: { "Content-Type": "application/json" },
      body: test.method ? undefined : test.rawBody ?? JSON.stringify(body),
    }),
  );
  if (test.noKey) Deno.env.set("RESEND_API_KEY", "synthetic-mail-only");
  adapter = undefined;
  if (!test.steps.length) check(secretReads === readsBefore, test.name + " accessed secrets");
  check(!denied.length, "Forbidden transport: " + denied.join(", "));
  check(seen.join() === test.steps.join(), test.name + " request order");
  check(
    response.status === test.status && response.headers.get("content-type") === "application/json",
    test.name + " HTTP response",
  );
  check(
    response.headers.get("access-control-allow-headers") === cors &&
      response.headers.get("access-control-allow-origin") === "*" &&
      response.headers.get("cache-control") === "no-store" && !response.headers.has("location"),
    test.name + " response headers",
  );
  const data = await response.json();
  const expected = test.error
    ? {
      success: false,
      error: test.error,
      ...(test.error === uncertain && { outcome: "unknown" }),
      ...(test.error === failed && { outcome: "not_created" }),
    }
    : { success: true, user_id: grant.user_id, email_sent: test.delivery === "sent" };
  exact(data, expected, test.name + " response payload");
  const secrets = [
    grant.attempt_id,
    password,
    agent.token,
    leader.token,
    "synthetic-local-only",
    "synthetic-mail-only",
    "synthetic-private",
    forged.id,
    actionLink,
  ];
  check(
    !secrets.some((value) => JSON.stringify([...response.headers]).includes(value)),
    test.name + " leaked private header data",
  );
  check(
    !secrets.some((value) => logs.some((line) => line.includes(value))),
    test.name + " leaked private log data",
  );
  logs.length = 0;
  const sends = attempts.length - before;
  check(sends === (test.delivery ? 1 : 0), test.name + " mail count");
  if (sends) {
    const message = attempts[before];
    check(
      message.to.length === 1 && message.to[0] === String(body.email).trim().toLowerCase(),
      "confirmation recipient",
    );
    check(
      !secrets.slice(0, -1).some((value) => JSON.stringify(message).includes(value)),
      test.name + " private mail data",
    );
    check(
      message.html.includes(actionLink) && message.text.includes(actionLink),
      "confirmation link in both formats",
    );
  }
  results.push({ name: test.name, status: response.status, steps: seen, sends });
}
check(!denied.length, "unexpected transport");
report(
  JSON.stringify({
    passed: results.length + 1,
    preflight: preflight.status,
    unexpected: denied.length,
    results,
  }),
);
