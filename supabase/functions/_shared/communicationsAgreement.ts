// Edge functions using the service role bypass authenticated PostgREST access checks.
// Verify the caller's current agreement with their own JWT before entering those handlers.
type RpcConfig = { url?: string; anonKey?: string; fetch: typeof fetch };
type EdgeHandler = (req: Request) => Response | Promise<Response>;

const defaultCors = { "Access-Control-Allow-Origin": "*" };

export async function communicationsAgreementDenial(
  req: Request,
  cors: HeadersInit = defaultCors,
  config?: RpcConfig,
): Promise<Response | null> {
  const deny = (status: number, code: string, error: string) => {
    const headers = new Headers(cors);
    headers.set("Cache-Control", "no-store");
    return Response.json({ success: false, code, error }, { status, headers });
  };
  const unauthorized = () => deny(401, "UNAUTHORIZED", "Sign in to continue.");
  const unavailable = () =>
    deny(503, "AGREEMENT_UNAVAILABLE", "Unable to verify your communications agreement. Please try again.");
  const authorization = req.headers.get("Authorization");
  if (!authorization || !/^Bearer [^\s]+$/i.test(authorization)) return unauthorized();

  const rpc = config ?? {
    url: Deno.env.get("SUPABASE_URL"),
    anonKey: Deno.env.get("SUPABASE_ANON_KEY"),
    fetch,
  };
  if (!rpc.url || !rpc.anonKey) return unavailable();
  try {
    const response = await rpc.fetch(new URL("/rest/v1/rpc/get_my_communications_agreement", rpc.url), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
      headers: { apikey: rpc.anonKey, authorization, "Content-Type": "application/json" },
      body: "{}",
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 401) return unauthorized();
      return unavailable();
    }
    const agreement = await response.json();
    if (agreement?.refresh_required === true) {
      return deny(403, "AGREEMENT_SESSION_REFRESH_REQUIRED", "Refresh your session to access your current agency.");
    }
    if (agreement?.accepted === false) {
      return deny(403, "COMMUNICATIONS_AGREEMENT_REQUIRED", "Accept the communications agreement to continue.");
    }
    const hasScope = [agreement?.actor_id, agreement?.organization_id, agreement?.version]
      .every(value => typeof value === "string" && value.length > 0);
    if (agreement?.accepted !== true || !hasScope) {
      return unavailable();
    }
    return null;
  } catch {
    return unavailable();
  }
}

export function withCommunicationsAgreement(
  handler: EdgeHandler,
  denialCors?: (req: Request) => HeadersInit,
): EdgeHandler {
  return async (req) => {
    if (req.method === "OPTIONS") return handler(req);
    const denied = await communicationsAgreementDenial(req, denialCors?.(req));
    return denied ?? handler(req);
  };
}
