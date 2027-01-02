// Offline only. Keep the handler, caller verification and self-service checks intact.
// deno test --no-config --no-lock --no-npm --cached-only --deny-net --deny-env --allow-read=supabase/functions supabase/functions/send-welcome-email/index.test.ts
import { authenticateRequest } from "../_shared/systemEmailAuth.ts";
import { communicationsAgreementDenial } from "../_shared/communicationsAgreement.ts";

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

type Handler = (request: Request) => Promise<Response>;
type Role = "Super Admin" | "Admin" | "Team Leader" | "Agent";
type Outcome = "ready" | "unauthorized" | "pending" | "stale" | "unavailable" | "malformed";
type Delivery = "ok" | "error" | "throw" | "render";

// Use the offline entry-point pattern from the Twilio provisioning tests. No HTTP
// server, SDK, provider credentials, or remote imports are available in this test.
const source = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
const body = source.replace(/^import \{[^}]+\} from "[^"]+";$/gm, "");
check(!/^import /m.test(body), "Unexpected entry-point imports");
const moduleText = `export default function install(runtime) {
  const { createClient, Resend, Deno, authenticateRequest, communicationsAgreementDenial,
          SYSTEM_EMAIL_FROM, renderWelcomeEmail } = runtime;
  const console = { error() {} };
  ${body}
}`;
const install = (await import("data:application/typescript," + encodeURIComponent(moduleText))).default;

function fixture(role: Role = "Agent", outcome: Outcome = "ready", confirmed = true) {
  const actor = crypto.randomUUID();
  const session = crypto.randomUUID();
  const email = actor + "@example.invalid";
  const organization_id = crypto.randomUUID();
  const events: string[] = [];
  const recipients: string[] = [];
  const state = { claimed: false, delivery: "ok" as Delivery, revoked: false, concurrent: false };
  const bothReady = Promise.withResolvers<void>();
  let readers = 0;
  const rpc = {
    url: "https://project.invalid",
    anonKey: "local-public",
    fetch: async (url: string | URL | Request, init?: RequestInit) => {
      events.push("agreement");
      const headers = new Headers(init?.headers);
      check(String(url) === "https://project.invalid/rest/v1/rpc/get_my_communications_agreement", "RPC");
      check(headers.get("authorization") === "Bearer " + session, "caller session");
      check(headers.get("apikey") === "local-public" && init?.body === "{}", "actor comes from the login");
      if (outcome === "unavailable") throw new Error("offline");
      if (outcome === "unauthorized") return new Response(null, { status: 401 });
      if (outcome === "malformed") return Response.json({ accepted: true });
      return Response.json({ actor_id: actor, organization_id, version: "current",
        accepted: outcome !== "pending", refresh_required: outcome === "stale" });
    },
  };
  const client = {
    auth: {
      async getUser(jwt: string) {
        events.push("identity");
        check(jwt === session, "same authenticated actor");
        if (state.revoked) return { data: { user: null }, error: "unauthorized" };
        return { data: { user: { id: actor, email, email_confirmed_at: confirmed ? "confirmed" : null } } };
      },
    },
    from(table: string) {
      check(table === "profiles", "expected profile operation");
      return {
        select(fields: string) {
          return { eq(key: string, id: string) {
            check(key === "id" && id === actor, "read only self");
            return { async maybeSingle() {
              events.push("read");
              const data = fields.includes("welcome_email_sent_at")
                ? { first_name: "Sample", welcome_email_sent_at: state.claimed ? "sent" : null }
                : { organization_id, role, is_super_admin: role === "Super Admin" };
              // Hold the first read until both contenders have observed an unsent profile.
              if (state.concurrent && fields.includes("welcome_email_sent_at")) {
                if (++readers === 2) bothReady.resolve();
                await bothReady.promise;
              }
              return { data, error: null };
            } };
          } };
        },
        update(value: { welcome_email_sent_at: string | null }) {
          return { eq(key: string, id: string) {
            check(key === "id" && id === actor, "write only self");
            if (value.welcome_email_sent_at === null) {
              events.push("release");
              state.claimed = false;
              return { error: null };
            }
            check(Boolean(value.welcome_email_sent_at), "claim timestamp");
            return { is(column: string, expected: unknown) {
              check(column === "welcome_email_sent_at" && expected === null, "claim only an unsent email");
              return { async select(field: string) {
                check(field === "id", "return the winning id");
                events.push("claim");
                const data = state.claimed ? [] : [{ id: actor }];
                state.claimed = true;
                return { data, error: null };
              } };
            } };
          } };
        },
      };
    },
  };
  let handle: Handler | undefined;
  install({
    authenticateRequest,
    communicationsAgreementDenial: (req: Request, cors: HeadersInit) =>
      communicationsAgreementDenial(req, cors, rpc),
    createClient() { events.push("admin"); return client; },
    Deno: { serve(fn: Handler) { handle = fn; }, env: { get: () => "inert" } },
    SYSTEM_EMAIL_FROM: "sender@example.invalid",
    renderWelcomeEmail({ firstName }: { firstName: string }) {
      events.push("render");
      check(firstName === "Sample", "profile greeting");
      if (state.delivery === "render") throw new Error("template");
      return { subject: "Welcome", html: "Sample", text: "Sample" };
    },
    Resend: class {
      emails = {
        async send(message: { to: string[]; html: string }) {
          events.push("send");
          check(message.html === "Sample", "renderer controls content");
          recipients.push(...message.to);
          if (state.delivery === "throw") throw new Error("transport");
          return { error: state.delivery === "error" ? "rejected" : null };
        },
      };
    },
  });
  check(handle, "entry point installed");
  const handler = handle;
  const invoke = (method = "POST", signedIn = true) => handler(new Request("https://local.invalid", {
    method, headers: signedIn ? { Authorization: "Bearer " + session } : {},
    body: method === "POST" ? JSON.stringify({ to: "other@example.invalid", id: "other", html: "ignored" }) : undefined,
  }));
  return { invoke, events, recipients, email, state };
}

Deno.test("OPTIONS, unsupported methods and missing credentials do no privileged work", async () => {
  const { invoke, events } = fixture();
  check((await invoke("OPTIONS", false)).status === 200, "preflight");
  check((await invoke("GET")).status === 405, "method");
  check((await invoke("POST", false)).status === 401, "authorization");
  check(events.length === 0, "no RPC, client or send");
});

for (const [outcome, status] of [
  ["unauthorized", 401], ["pending", 403], ["stale", 403], ["unavailable", 503], ["malformed", 503],
] as const) {
  Deno.test("welcome stops before privileged access on " + outcome, async () => {
    const { invoke, events } = fixture("Super Admin", outcome);
    const response = await invoke();
    check(response.status === status && response.headers.get("cache-control") === "no-store", "denial");
    check(response.headers.get("access-control-allow-origin") === "*", "CORS");
    check(events.join() === "agreement", "nothing follows denial");
  });
}

Deno.test("a revoked login stops at identity verification before profile access", async () => {
  const { invoke, events, state } = fixture();
  state.revoked = true;
  check((await invoke()).status === 401, "sign-in required");
  check(events.join() === "agreement,admin,identity", "no privileged read or claim");
});

Deno.test("an unconfirmed authenticated caller never claims or sends", async () => {
  const { invoke, events } = fixture("Admin", "ready", false);
  check((await invoke()).status === 403, "confirmation");
  check(!events.includes("claim") && !events.includes("send"), "no delivery");
});

for (const role of ["Super Admin", "Admin", "Team Leader", "Agent"] as const) {
  Deno.test(role + " with a ready session receives only their own welcome once", async () => {
    const { invoke, events, recipients, email } = fixture(role);
    const first = await invoke();
    check(first.status === 200 && (await first.json()).email_sent === true, "owner or agency delivery");
    check(events.join() === "agreement,admin,identity,read,read,claim,render,send", "operation order");
    const repeat = await invoke();
    check(repeat.status === 200 && (await repeat.json()).already_sent === true, "duplicate");
    check(recipients.length === 1 && recipients[0] === email, "confirmed recipient only");
  });
}

Deno.test("simultaneous welcome requests compete for one atomic claim", async () => {
  const { invoke, events, recipients, state } = fixture();
  state.concurrent = true;
  const responses = await Promise.all([invoke(), invoke()]);
  const results = await Promise.all(responses.map(response => response.json()));
  check(responses.every(response => response.status === 200), "both requests completed");
  check(events.filter(e => e === "claim").length === 2, "both requests reached the claim");
  check(results.filter(r => r.email_sent).length === 1 && recipients.length === 1, "one delivery");
  check(results.filter(r => r.already_sent).length === 1, "loser reports already sent");
});

for (const failure of ["error", "throw", "render"] as const) {
  Deno.test("welcome releases the claim after " + failure + " failure", async () => {
    const { invoke, events, state } = fixture();
    state.delivery = failure;
    check((await invoke()).status === 502 && !state.claimed, "failed and released");
    check(events.at(-1) === "release", "no automatic retry");
    state.delivery = "ok";
    const retry = await invoke();
    check((await retry.json()).email_sent === true && state.claimed, "new request may succeed");
  });
}
