// Run with Deno 2.5.6 and loopback network permission only (see the release packet).
// Import the actual singleton entrypoint. Only the listener address changes for the native server.
function check(condition: boolean, label: string): asserts condition {
  if (!condition) throw new Error(label);
}

for (
  const permission of [
    { name: "env" },
    { name: "run" },
    { name: "ffi" },
    { name: "write" },
    { name: "net", host: "external.invalid:443" },
  ] as const
) {
  const status = await Deno.permissions.query(permission);
  check(status.state !== "granted", "Rehearsal requires restricted " + permission.name);
}
const originalServe = Deno.serve;
const clientFetch = globalThis.fetch.bind(globalThis);
const clientConnect = Deno.connect.bind(Deno);
const allowedHeaders = "authorization, x-client-info, apikey, content-type";
const expectedBody = {
  error: "Standalone organization provisioning is retired.",
};
const fixtures = [
  {
    org: "00000000-0000-4000-8000-0000000000a1",
    profile: "00000000-0000-4000-8000-0000000001a1",
  },
  {
    org: "00000000-0000-4000-8000-0000000000b2",
    profile: "00000000-0000-4000-8000-0000000001b2",
  },
];

// This dedicated process holds the client-side native transports above. The handler gets no
// credentials and no transport to a database, provider or notification service. Keep attempts
// observable even if the candidate catches a thrown exception.
const attempts = new Map<string, number>();
function refuse(operation: string): never {
  attempts.set(operation, 1 + (attempts.get(operation) ?? 0));
  throw new Error("Unexpected retirement handler operation: " + operation);
}

for (
  const [object, key] of [
    [Deno.env, "get"],
    [Deno.env, "toObject"],
    [globalThis, "fetch"],
    [Deno, "connect"],
    [Deno, "connectTls"],
    [globalThis, "WebSocket"],
  ] as const
) {
  Object.defineProperty(object, key, {
    value: function () {
      return refuse(key);
    },
  });
}

// A second pass makes any use of request input other than the method observable. The first pass
// sends identical requests to the native handler with untouched Request objects.
let methodOnly = false;
let server: Deno.HttpServer<Deno.NetAddr> | undefined;
let handlerCalls = 0;
Object.defineProperty(Deno, "serve", {
  value(handler: Deno.ServeHandler<Deno.NetAddr>) {
    check(!server, "The candidate registered multiple handlers");
    server = originalServe(
      { hostname: "127.0.0.1", port: 0, onListen() {} },
      (request, info) => {
        handlerCalls++;
        const observed = methodOnly
          ? new Proxy(request, {
            get(target, key) {
              if (key === "method") return target.method;
              return refuse("request." + String(key));
            },
          })
          : request;
        return handler(observed, info);
      },
    );
    return server;
  },
});

async function wireRequest(port: number, method: string) {
  using connection = await clientConnect({ hostname: "127.0.0.1", port });
  const target = method === "CONNECT" ? "127.0.0.1:" + port : "/functions/v1/create-organization";
  const bytes = new TextEncoder().encode(
    method + " " + target +
      " HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
  );
  let sent = 0;
  while (sent < bytes.length) {
    sent += await connection.write(bytes.subarray(sent));
  }
  const raw = await new Response(connection.readable).text();
  const boundary = raw.indexOf("\r\n\r\n");
  check(boundary >= 0, method + " returned an invalid HTTP response");
  return {
    statusLine: raw.slice(0, raw.indexOf("\r\n")),
    body: raw.slice(boundary + 4),
  };
}

function assertCors(response: Response) {
  check(
    response.headers.get("access-control-allow-origin") === "*",
    "CORS origin changed",
  );
  check(
    response.headers.get("access-control-allow-headers") === allowedHeaders,
    "CORS headers changed",
  );
  const corsNames = [...response.headers.keys()].filter((name) => name.startsWith("access-control-"));
  check(
    corsNames.sort().join(",") === "access-control-allow-headers,access-control-allow-origin",
    "Unexpected CORS header set",
  );
}

const outcomes: Record<string, number> = {};
async function exercise(port: number) {
  const url = new URL(
    "http://127.0.0.1:" + port + "/functions/v1/create-organization",
  );
  const record = (name: string) => {
    outcomes[name] = (outcomes[name] ?? 0) + 1;
  };
  async function probe(label: string, init: RequestInit, query = "") {
    const response = await clientFetch(url.href + query, {
      ...init,
      redirect: "error",
    });
    assertCors(response);
    if (init.method === "OPTIONS") {
      check(
        response.status === 200 && await response.text() === "ok",
        label + " preflight contract",
      );
    } else {
      check(
        response.status === 410 &&
          response.headers.get("cache-control") === "no-store",
        label + " refusal",
      );
      check(
        JSON.stringify(await response.json()) === JSON.stringify(expectedBody),
        label + " refusal body",
      );
    }
    record(label);
  }

  await probe("Control Center reachability", { method: "OPTIONS" });
  await probe("browser preflight", {
    method: "OPTIONS",
    headers: {
      origin: "https://client.invalid",
      "access-control-request-method": "POST",
      "access-control-request-headers": allowedHeaders,
    },
  });
  for (const method of ["GET", "PUT", "PATCH", "DELETE", "POST", "PROPFIND"]) {
    await probe(method, { method });
  }
  // These opaque synthetic headers cover handler inputs. Gateway authentication and JWT
  // verification are separate from a retired operation that denies all authorities.
  await probe("malformed JSON", {
    method: "POST",
    body: "{",
    headers: { "content-type": "application/json" },
  });
  await probe("missing fields", { method: "POST", body: "{}" });
  for (
    const [index, actor] of [
      "Agent",
      "Admin",
      "Super Admin",
      "revoked",
      "inactive",
      "invalid",
    ].entries()
  ) {
    const fixture = fixtures[index % fixtures.length];
    const headers = {
      authorization: "Bearer synthetic-" + actor.replaceAll(" ", "-"),
      "content-type": "application/json",
    };
    await probe(actor, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: "Synthetic agency",
        slug: "synthetic-agency",
        organization_id: fixture.org,
        user_id: fixture.profile,
      }),
    }, "?organization_id=" + fixture.org + "&role=Admin");
  }
  await Promise.all(Array.from({ length: 8 }, () =>
    probe("concurrent retry", {
      method: "POST",
      headers: { apikey: "synthetic", authorization: "Basic synthetic" },
      body: '{"name":"Synthetic retry","slug":"synthetic-retry"}',
    })));
  // fetch hides HEAD response bytes on the client. Check the actual HTTP/1.1 response instead.
  const head = await wireRequest(port, "HEAD");
  check(
    head.statusLine.includes(" 410 ") && head.body === "",
    "wire HEAD status or body",
  );
  record("wire HEAD");
  for (const method of ["TRACE", "TRACK", "CONNECT"]) {
    const raw = await wireRequest(port, method);
    check(
      raw.statusLine.includes(" 410 "),
      method + " wire refusal: " + raw.statusLine,
    );
    record("wire " + method);
  }
}

await import("../../../supabase/functions/create-organization/index.ts");
check(server !== undefined, "Candidate did not register a native listener");
try {
  for (methodOnly of [false, true]) await exercise(server.addr.port);
  const completed = Object.values(outcomes).reduce(
    (sum, count) => sum + count,
    0,
  );
  check(
    handlerCalls === completed,
    "Native handler/request accounting mismatch",
  );
  check(
    attempts.size === 0,
    "Unexpected handler effects: " + JSON.stringify([...attempts]),
  );
  console.log(
    JSON.stringify(
      {
        handlerCalls,
        outcomes,
        forbiddenOperations: Object.fromEntries(attempts),
      },
      null,
      2,
    ),
  );
} finally {
  await server.shutdown();
}
