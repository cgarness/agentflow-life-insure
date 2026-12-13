// deno test --no-config --no-lock --no-npm --cached-only --deny-net --deny-env --allow-read=supabase/functions scripts/tests/twilio-provisioning/handlers.test.ts
// Exercise the deployed entry points with synthetic sessions and no external I/O.
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

type Handler = (req: Request) => Promise<Response>;
type Runtime = {
  serve: (handler: Handler) => void;
  env: { get: (name: string) => string | undefined };
  fetch: typeof fetch;
  createClient: (url: string, key: string) => unknown;
};
const functions = new URL("../../../supabase/functions/", import.meta.url);
const agreement = await Deno.readTextFile(new URL("_shared/communicationsAgreement.ts", functions));

// Scope substitutions to imports and the Deno runtime. Keep the agreement checks,
// JWT parsing/signing and all database access decisions in the original code.
async function load(name: string): Promise<(runtime: Runtime) => void> {
  const source = await Deno.readTextFile(new URL(name + "/index.ts", functions));
  const body = source
    .replace('import { withCommunicationsAgreement } from "../_shared/communicationsAgreement.ts";', "")
    .replace('import { createClient } from "https://esm.sh/@supabase/supabase-js@2";', "");
  check(!/^import /m.test(body), "Unexpected dependency in " + name);
  const module = `export default function install(runtime) {
    const { createClient, fetch } = runtime;
    const Deno = runtime;
    const console = { log() {}, error() {}, warn() {} };
    ${agreement.replace(/^export /gm, "")}
    ${body}
  }`;
  return (await import("data:application/typescript," + encodeURIComponent(module))).default;
}
const retry = await load("retry-twilio-provisioning");
const token = await load("twilio-token");

type Options = {
  claim?: boolean;
  privileged?: boolean;
  accepted?: boolean;
  verified?: boolean;
  anonymous?: boolean;
  status?: string;
  linked?: boolean;
  missingVault?: boolean;
  noAgency?: boolean;
  workerStatus?: number;
  lostResponse?: boolean;
};

async function invoke(install: typeof retry, opts: Options = {}) {
  const id = crypto.randomUUID();
  const home = crypto.randomUUID();
  const other = crypto.randomUUID();
  const target = install === retry ? other : home;
  const sid = (prefix: string) => prefix + crypto.randomUUID().replaceAll("-", "");
  const settings = {
    SUPABASE_URL: "http://127.0.0.1:1",
    SUPABASE_ANON_KEY: crypto.randomUUID(),
    SUPABASE_SERVICE_ROLE_KEY: crypto.randomUUID(),
    TWILIO_API_KEY_SID: sid("SK"),
    TWILIO_API_KEY_SECRET: crypto.randomUUID(),
    TWILIO_MASTER_ACCOUNT_SID: sid("AC"),
    TWILIO_TWIML_APP_SID: sid("AP"),
  };
  const jwt = ["local", btoa(JSON.stringify({ is_super_admin: opts.claim === true })), crypto.randomUUID()]
    .join(".");
  const member = {
    organization_id: opts.noAgency ? null : home,
    is_super_admin: opts.privileged === true,
    twilio_client_identity: "",
    status: "Active",
  };
  const org = {
    id: target,
    twilio_subaccount_status: opts.status ?? "pending",
    twilio_subaccount_sid: opts.linked ? sid("AC") : null,
    twilio_subaccount_auth_token_vault_key: opts.linked ? "twilio_subaccount_token_" + target : null,
  };
  const effects: string[] = [];
  const secret = crypto.randomUUID();
  let handler: Handler | undefined;
  // Record every interaction even when the handler catches an assertion.
  const record = (ok: boolean, action: string) => {
    effects.push(ok ? action : "unexpected");
    check(ok, "Invalid " + action);
  };
  install({
    serve(fn) {
      handler = fn;
    },
    env: { get: (name) => settings[name as keyof typeof settings] },
    async fetch(url, init) {
      const request = new Request(url, init);
      const headers = request.headers;
      if (request.url === settings.SUPABASE_URL + "/rest/v1/rpc/get_my_communications_agreement") {
        record(
          request.method === "POST" && headers.get("authorization") === "Bearer " + jwt &&
            headers.get("apikey") === settings.SUPABASE_ANON_KEY,
          "agreement",
        );
        return Response.json({
          accepted: opts.accepted ?? true,
          actor_id: id,
          organization_id: home,
          version: "1",
        });
      }
      record(
        request.url === settings.SUPABASE_URL + "/functions/v1/provision-twilio-subaccount" &&
          request.method === "POST" &&
          headers.get("authorization") === "Bearer " + settings.SUPABASE_SERVICE_ROLE_KEY &&
          await request.text() === JSON.stringify({ organization_id: other }),
        "worker",
      );
      if (opts.lostResponse) throw new TypeError("offline");
      return Response.json({ status: opts.workerStatus ? "pending_manual" : "active" }, {
        status: opts.workerStatus ?? 200,
      });
    },
    createClient(url, key) {
      const service = key === settings.SUPABASE_SERVICE_ROLE_KEY;
      check(url === settings.SUPABASE_URL, "Invalid URL");
      return {
        auth: {
          getUser(input: string) {
            record(
              input === jwt && (install === retry ? key === settings.SUPABASE_ANON_KEY : service),
              "session",
            );
            return { data: { user: opts.verified === false ? null : { id } }, error: null };
          },
        },
        from(table: string) {
          check(service, "Unexpected data client");
          return {
            select: () => ({
              eq: (column: string, value: string) => ({
                maybeSingle() {
                  const profile = table === "profiles";
                  record(
                    column === "id" &&
                      (profile ? value === id : table === "organizations" && value === target),
                    table,
                  );
                  return { data: profile ? member : org, error: null };
                },
              }),
            }),
            update: (patch: Record<string, string>) => ({
              eq(column: string, value: string) {
                record(
                  table === "profiles" && column === "id" && value === id &&
                    Object.keys(patch).sort().join() === "twilio_client_identity,updated_at",
                  "identity",
                );
                member.twilio_client_identity = patch.twilio_client_identity;
                return { error: null };
              },
            }),
          };
        },
        rpc(name: string, args: { p_org_id: string }) {
          record(service && name === "get_twilio_subaccount_token" && args.p_org_id === home, "vault");
          return { data: opts.missingVault ? null : secret, error: null };
        },
      };
    },
  });
  check(handler, "Missing handler");
  const response = await handler(
    new Request(settings.SUPABASE_URL, {
      method: "POST",
      headers: opts.anonymous ? {} : { authorization: "Bearer " + jwt },
      // A token request cannot choose another agency by supplying its ID.
      body: JSON.stringify({ organization_id: other }),
    }),
  );
  const raw = await response.text();
  for (const value of [jwt, settings.SUPABASE_SERVICE_ROLE_KEY, settings.TWILIO_API_KEY_SECRET, secret]) {
    check(!raw.includes(value), "Credential in response");
  }
  return { settings, member, status: response.status, body: JSON.parse(raw), effects: effects.join() };
}

const profile = "agreement,session,profiles";
const agency = profile + ",organizations";
const worker = agency + ",worker";
const owner = { claim: true, privileged: true };
const active = { linked: true, status: "active" };
for (
  const [label, options, status, effects] of [
    ["no authorization", { anonymous: true }, 401, ""],
    ["agreement missing", { ...owner, accepted: false }, 403, "agreement"],
    ["unverified identity", { ...owner, verified: false }, 401, "agreement,session"],
    ["ordinary Admin", {}, 403, profile],
    ["stale Super Admin claim", { claim: true }, 403, profile],
    ["missing Super Admin claim", { privileged: true }, 403, profile],
    ["already linked", { ...owner, ...active }, 200, agency],
    ["suspended", { ...owner, status: "suspended" }, 400, agency],
    ["verified owner forwards exactly once", owner, 200, worker],
    ["worker hold is propagated", { ...owner, workerStatus: 409 }, 409, worker],
    ["lost response stops at one call", { ...owner, lostResponse: true }, 502, worker],
  ] as const
) {
  Deno.test("Retry / " + label, async () => {
    const result = await invoke(retry, options);
    check(result.status === status && result.effects === effects, "Retry status or access order changed");
    if (status === 200) {
      check(
        result.body.status === (effects === agency ? "already_provisioned" : "active"),
        "Unexpected retry outcome",
      );
    }
  });
}

for (
  const [label, options, status, code, effects] of [
    ["no agency", { noAgency: true }, 403, "NO_ORGANIZATION", profile],
    ["pending", {}, 503, "PROVISIONING_PENDING", agency],
    ["manual review", { status: "pending_manual" }, 503, "PROVISIONING_FAILED", agency],
    ["suspended", { status: "suspended" }, 403, "TELEPHONY_SUSPENDED", agency],
    ["incomplete link", { status: "active" }, 500, "TELEPHONY_MISCONFIGURED", agency],
    ["missing Vault secret", { ...active, missingVault: true }, 500, "TOKEN_MISSING", agency + ",vault"],
  ] as const
) {
  Deno.test("Voice / " + label, async () => {
    const result = await invoke(token, options);
    check(
      result.status === status && result.body.code === code && !result.body.token,
      "Incorrect phone readiness",
    );
    check(result.effects === effects, "Unexpected lookup or write");
  });
}

Deno.test("Voice / active Admin gets a signed master-account JWT scoped to the profile and TwiML App", async () => {
  const { settings, status, effects, member, body } = await invoke(token, active);
  check(status === 200 && effects === agency + ",vault,identity", "Missing token or scoped identity write");
  const [header, payload, sig] = body.token.split(".");
  const decode = (s: string) => atob(s.replaceAll("-", "+").replaceAll("_", "/"));
  const claims = JSON.parse(decode(payload));
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(settings.TWILIO_API_KEY_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  check(
    JSON.parse(decode(header)).alg === "HS256" &&
      await crypto.subtle.verify(
        "HMAC",
        key,
        Uint8Array.from(decode(sig), (c) => c.charCodeAt(0)),
        encoder.encode(header + "." + payload),
      ),
    "Bad signature",
  );
  check(
    claims.iss === settings.TWILIO_API_KEY_SID && claims.sub === settings.TWILIO_MASTER_ACCOUNT_SID,
    "Wrong account",
  );
  check(
    body.identity && body.identity === member.twilio_client_identity &&
      claims.grants.identity === body.identity,
    "Wrong identity",
  );
  check(
    claims.grants.voice.incoming.allow &&
      claims.grants.voice.outgoing.application_sid === settings.TWILIO_TWIML_APP_SID,
    "Bad voice grant",
  );
});
