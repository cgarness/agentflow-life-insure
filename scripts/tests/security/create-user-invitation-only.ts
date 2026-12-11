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
const agent = {
  id: crypto.randomUUID(),
  token: crypto.randomUUID(),
  email: "agent@example.invalid",
  status: "Pending",
  expires_at: new Date(Date.now() + 3600000).toISOString(),
  organization_id: crypto.randomUUID(),
  role: "Agent",
  upline_id: crypto.randomUUID(),
  licensed_states: ["CA"],
  commission_level: "70%",
  first_name: "Invited",
  last_name: "Agent",
};
const leader = {
  ...agent,
  id: crypto.randomUUID(),
  token: crypto.randomUUID(),
  email: "leader@example.invalid",
  organization_id: crypto.randomUUID(),
  role: "Team Leader",
  upline_id: crypto.randomUUID(),
  licensed_states: ["TX", "OH"],
  commission_level: "90%",
};
const forged = {
  organization_id: crypto.randomUUID(),
  role: "Super Admin",
  upline_id: crypto.randomUUID(),
  licensed_states: ["NV"],
  commission_level: "130%",
  is_super_admin: true,
  platform_role: "platform_admin",
};

type Step = "lookup" | "claim" | "create" | "release" | "link";
type Failure = "unknown" | "lookup" | "claim" | "lost" | "create" | "link" | "missingLink";
type Case = {
  name: string;
  invite?: typeof agent;
  body?: Record<string, unknown>;
  failure?: Failure;
  delivery?: Delivery;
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

function rejected(name: string, invite: typeof agent, body?: Case["body"]): Case {
  return { name, invite, body, status: 400, error: invalid, steps: ["lookup"] };
}

function accepted(
  name: string,
  invite: typeof agent,
  options: Pick<Case, "body" | "delivery" | "failure"> = {},
): Case {
  const delivery = options.failure ? undefined : (options.delivery ?? "sent");
  return { name, invite, ...options, status: 200, steps: ["lookup", "claim", "create", "link"], delivery };
}

const cases: Case[] = [
  ...Object.entries(noInvite).map(([name, body]) => ({ name, body, status: 403, error: closed, steps: [] })),
  { name: "missing email", body: { email: "" }, status: 200, error: credentials, steps: [] },
  {
    name: "missing password",
    body: { ...explicit, password: null },
    status: 200,
    error: credentials,
    steps: [],
  },
  { name: "invite intent without token", body: explicit, status: 400, error: invalid, steps: [] },
  {
    name: "invite intent with blank token",
    body: { ...explicit, invite_token: " " },
    status: 400,
    error: invalid,
    steps: [],
  },
  { ...rejected("unknown token", agent), failure: "unknown" },
  { ...rejected("lookup error", agent), failure: "lookup" },
  rejected("expired", { ...agent, expires_at: "2000-01-01T00:00:00Z" }),
  rejected("invalid expiry", { ...agent, expires_at: "invalid" }),
  rejected("revoked", { ...agent, status: "Revoked" }),
  rejected("already accepted", { ...agent, status: "Accepted" }),
  rejected("different email", agent, { email: leader.email }),
  rejected("wildcards are literal", agent, { email: "a%_t@example.invalid" }),
  { ...rejected("claim failure", agent), failure: "claim", steps: ["lookup", "claim"] },
  {
    name: "lost claim",
    invite: leader,
    failure: "lost",
    status: 409,
    error: "This invitation has already been used.",
    steps: ["lookup", "claim"],
  },
  {
    name: "create refused",
    invite: leader,
    failure: "create",
    status: 200,
    error: "Could not complete signup. Please try again.",
    steps: ["lookup", "claim", "create", "release"],
  },
  accepted("token only", agent),
  accepted("explicit invite", leader, { body: explicit }),
  accepted("token overrides source", leader, { body: ordinary }),
  accepted("normalized invited email", { ...agent, email: " AGENT@EXAMPLE.INVALID " }, {
    body: { email: agent.email },
  }),
  accepted("normalized signup email", leader, { body: { email: " LEADER@EXAMPLE.INVALID " } }),
  accepted("link failure", agent, { failure: "link" }),
  accepted("missing action link", leader, { failure: "missingLink" }),
  accepted("provider refusal", agent, { delivery: "rejected" }),
  accepted("provider exception", leader, { delivery: "threw" }),
];

const denied: string[] = [];
let adapter: ((request: Request) => Promise<Response>) | undefined;
globalThis.fetch = async (input, init) => {
  try {
    check(adapter, "fetch outside a case");
    return await adapter(new Request(input, init));
  } catch (error) {
    // A catch in the SDK or handler must never conceal a forbidden request.
    denied.push(String(error));
    throw error;
  }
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
check(!attempts.length && !denied.length, "unexpected startup or preflight I/O");

const routes: Record<Step, string> = {
  lookup: "GET /rest/v1/invitations",
  claim: "PATCH /rest/v1/invitations",
  release: "PATCH /rest/v1/invitations",
  create: "POST /auth/v1/admin/users",
  link: "POST /auth/v1/admin/generate_link",
};
const failureResponse = () => Response.json({ message: "Synthetic refusal" }, { status: 400 });

function transport(test: Case, email: unknown, seen: Step[], account: string, actionLink: string) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const step = test.steps[seen.length];
    const row = test.invite;
    check(
      row && step && url.origin === api && routes[step] === request.method + " " + url.pathname,
      test.name + " unexpected SDK request",
    );
    seen.push(step);
    const query = url.searchParams;
    if (step === "lookup") {
      check(query.get("token") === "eq." + row.token, "trimmed token match");
      if (test.failure === "lookup") return failureResponse();
      const selected = query.get("select")?.split(",") ?? [];
      const { token: _token, ...record } = row;
      check(
        Object.keys(record).every((field) => selected.includes(field)),
        "incomplete invitation projection",
      );
      check(!selected.includes("token"), "unexpected token projection");
      return Response.json(test.failure === "unknown" ? [] : [record]);
    }
    const payload = await request.json();
    if (step === "claim" || step === "release") {
      const claiming = step === "claim";
      check(
        query.get("id") === "eq." + row.id &&
          query.get("status") === (claiming ? "eq.Pending" : "eq.Accepted"),
        "invitation predicate",
      );
      check(payload.status === (claiming ? "Accepted" : "Pending"), "invitation transition");
      check(Object.keys(payload).length === 2, "unexpected invitation write");
      if (!claiming) {
        check(payload.accepted_at === null, "release timestamp");
        return new Response(null, { status: 204 });
      }
      check(
        query.get("select") === "id" && Number.isFinite(Date.parse(payload.accepted_at)),
        "claim receipt",
      );
      if (test.failure === "claim") return failureResponse();
      return Response.json(test.failure === "lost" ? [] : [{ id: row.id }]);
    }
    check(payload.email === email && payload.password === password, "Auth credentials");
    if (step === "create") {
      check(payload.email_confirm === false && !("app_metadata" in payload), "unconfirmed account");
      const metadata = payload.user_metadata;
      check(
        metadata.signup_source === "invite" && !("is_super_admin" in metadata) &&
          !("platform_role" in metadata),
        "privileged fields",
      );
      for (
        const key of ["organization_id", "upline_id", "role", "licensed_states", "commission_level"] as const
      ) {
        check(JSON.stringify(metadata[key]) === JSON.stringify(row[key]), "server-derived " + key);
      }
      if (test.failure === "create") return failureResponse();
      return Response.json({
        id: account,
        email,
        user_metadata: metadata,
        app_metadata: {},
        aud: "authenticated",
        created_at: new Date().toISOString(),
      });
    }
    check(
      payload.type === "signup" && query.get("redirect_to") === site + "/dashboard",
      "confirmation redirect",
    );
    if (test.failure === "link") return failureResponse();
    return Response.json({
      id: account,
      action_link: test.failure === "missingLink" ? undefined : actionLink,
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
  setDelivery(test.delivery ?? "sent");
  const account = crypto.randomUUID();
  const actionLink = api + "/confirm/" + account;
  adapter = transport(test, body.email, seen, account, actionLink);
  const response = await dispatch(
    new Request(site + "/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  adapter = undefined;
  check(!denied.length, "Forbidden transport: " + denied.join(", "));
  check(seen.join() === test.steps.join(), test.name + " request order");
  check(
    response.status === test.status && response.headers.get("content-type") === "application/json",
    test.name + " HTTP response",
  );
  check(
    response.headers.get("access-control-allow-headers") === cors &&
      response.headers.get("access-control-allow-origin") === "*",
    test.name + " CORS",
  );
  const data = await response.json();
  const expected = test.error
    ? { success: false, error: test.error }
    : { success: true, user_id: account, email_sent: test.delivery === "sent" };
  check(
    Object.keys(data).length === Object.keys(expected).length &&
      Object.entries(expected).every(([key, value]) => data[key] === value),
    test.name + " response payload",
  );
  const sends = attempts.length - before;
  check(sends === (test.delivery ? 1 : 0), test.name + " mail count");
  if (sends) {
    const message = attempts[before];
    check(message.to.length === 1 && message.to[0] === body.email, "confirmation recipient");
    check(
      message.html.includes(actionLink) && message.text.includes(actionLink),
      "confirmation link in both formats",
    );
  }
  results.push({ name: test.name, status: response.status, steps: seen, sends });
}
check(!denied.length, "unexpected transport");
console.log(
  JSON.stringify({
    passed: results.length + 1,
    preflight: preflight.status,
    unexpected: denied.length,
    results,
  }),
);
