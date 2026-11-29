import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
type Handler = (request: Request) => Promise<Response>;
const entry = readFileSync("supabase/functions/email-sync-incremental/index.ts", "utf8");
const code = ts.transpileModule(entry, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;


function sync(initialCursor: string | null) {
  const connection = { id: "inbox", user_id: "agent", organization_id: "org", provider: "google",
    provider_account_email: "agent@example.invalid", status: "connected", access_token_encrypted: "fixture",
    access_token_expires_at: "2099-12-31T00:00:00Z" };
  const state = { cursor: initialCursor, head: "108", failure: "", race: false, lastSync: null as string | null,
    expiredAnchor: false, moveDuringList: false, lookupStatus: 200, profileStatus: 200 };
  const stored = new Set<string>();
  const historyStarts: string[] = [];
  const requests: string[] = [];
  const headers = [{ name: "From", value: "Test <lead@example.invalid>" }, { name: "In-Reply-To", value: "<outbound-id@example.invalid>" }];
  const http = vi.fn(async (raw: string) => {
    const url = new URL(raw);
    requests.push(url.pathname);
    if (url.pathname.endsWith("/profile")) return Response.json({ historyId: state.head }, { status: state.profileStatus });
    if (url.pathname.endsWith("/messages")) {
      if (state.moveDuringList) state.head = "110";
      return Response.json({ messages: [{ id: "one" }] });
    }
    if (url.pathname.endsWith("/history")) {
      const start = url.searchParams.get("startHistoryId")!;
      historyStarts.push(start);
      if (state.expiredAnchor && start === initialCursor) return Response.json({}, { status: 404 });
      const ids = start === state.head ? [] : start === "108" ? ["during"] : ["one", "two"];
      const response = { historyId: state.failure === "history" ? undefined : state.head,
        history: [{ messagesAdded: ids.map(id => ({ message: { id } })) }] };
      return Response.json(response);
    }
    const id = url.pathname.split("/").pop()!;
    if (id === "two" && state.lookupStatus !== 200) return Response.json({}, { status: state.lookupStatus });
    return Response.json({ id, payload: { headers } });
  });

  function from(table: string) {
    let op = "read"; let values: Row = {}; let ignoreDuplicates = false;
    const equality: Row = {};
    async function result() {
      const ok = (data: unknown = []) => ({ data, error: null });
      const fail = () => ({ data: null, error: { message: "temporary failure" } });
      if (table === "user_email_connections") {
        if (op === "read") return ok([connection]);
        if (values.last_sync_at) state.lastSync = String(values.last_sync_at);
        return ok();
      }
      if (table === "email_sync_cursors") {
        if (op === "read") return ok(state.cursor ? [{ connection_id: "inbox", cursor_value: state.cursor }] : []);
        if (state.failure === "cursor") return fail();
        if (state.race) state.cursor = "300";
        if (op === "update" ? equality.cursor_value !== state.cursor : ignoreDuplicates && state.cursor !== null) return ok(null);
        state.cursor = String(values.cursor_value);
        return ok({ connection_id: "inbox" });
      }
      if (["leads", "clients", "recruits"].includes(table)) {
        if (state.failure === "contact" && stored.size > 0) return fail();
        return ok(null);
      }
      if (table === "contact_emails") {
        if (state.failure === "insert" && values.external_message_id === "two") return fail();
        expect(values.in_reply_to).toBe("<outbound-id@example.invalid>");
        const id = String(values.external_message_id);
        if (stored.has(id)) return ok([]);
        stored.add(id);
        return ok([{ id }]);
      }
      throw new Error("Unexpected table " + table);
    }
    const db = {
      select: () => db, eq: (key: string, value: unknown) => { equality[key] = value; return db; },
      in: () => db, ilike: () => db, limit: () => db, or: () => db,
      maybeSingle: result, then: (done: (value: unknown) => unknown, rejected?: (error: unknown) => unknown) => result().then(done, rejected),
      update: (data: Row) => { op = "update"; values = data; return db; },
      upsert: (data: Row, options?: { ignoreDuplicates?: boolean }) => {
        op = "upsert"; values = data; ignoreDuplicates = options?.ignoreDuplicates === true; return db;
      },
    };
    return db;
  }
  let handler!: Handler;
  const dependencies = (id: string) => {
    if (id.includes("supabase-js")) return { createClient: () => ({ from }) };
    if (id.endsWith("google-token.ts")) return { decodeToken: () => "fixture" };
    if (id.endsWith("notification-recipients.ts")) return { inboundEmailEventKey: () => null };
    throw new Error("Unexpected import " + id);
  };
  new Function("require", "exports", "Deno", "fetch", code)(dependencies, {}, {
    serve: (callback: Handler) => { handler = callback; }, env: { get: () => "fixture" },
  }, http);
  const tick = () => handler(new Request("https://example.invalid", { method: "POST", headers: { "x-cron-secret": "fixture" } }));
  return { state, stored, requests, historyStarts, tick };
}

describe("Gmail reply import checkpoint", () => {
  it.each(["message", "contact", "insert", "cursor", "history"])("retries %s failures from the previous cursor and preserves earlier rows", async failure => {
    const s = sync("100");
    s.state.failure = failure;
    if (failure === "message") s.state.lookupStatus = 503;
    expect((await s.tick()).status).toBe(207);
    expect(s.state.cursor).toBe("100");
    expect(s.state.lastSync).toBeNull();
    s.state.failure = ""; s.state.lookupStatus = 200;
    expect((await s.tick()).status).toBe(200);
    expect(s.historyStarts).toEqual(["100", "100"]);
    expect([...s.stored]).toEqual(["one", "two"]);
    expect(s.state.cursor).toBe("108");
    expect(s.state.lastSync).toBeTruthy();
  });
  it.each([404, 410])("advances past a deleted Gmail message (%i)", async status => {
    const s = sync("100"); s.state.lookupStatus = status;
    expect((await s.tick()).status).toBe(200);
    expect(s.state.cursor).toBe("108"); expect([...s.stored]).toEqual(["one"]);
  });
  it.each([null, "100"])("retains mail arriving during bootstrap (original cursor %s)", async cursor => {
    const s = sync(cursor); s.state.expiredAnchor = !!cursor; s.state.moveDuringList = true;
    expect((await s.tick()).status).toBe(200);
    expect(s.state.cursor).toBe("108");
    expect((await s.tick()).status).toBe(200);
    expect(s.historyStarts[s.historyStarts.length - 1]).toBe("108");
    expect(s.stored).toEqual(new Set(["one", "during"]));
    expect(s.state.cursor).toBe("110");
  });
  it("does not announce freshness when the initial history anchor is unavailable", async () => {
    const s = sync(null); s.state.profileStatus = 503;
    expect((await s.tick()).status).toBe(207);
    expect(s.state.cursor).toBeNull(); expect(s.state.lastSync).toBeNull();
    expect(s.requests.some(path => path.endsWith("/messages"))).toBe(false);
  });
  it.each([null, "100"])("leaves a concurrent worker's checkpoint intact (original cursor %s)", async cursor => {
    const s = sync(cursor); s.state.race = true;
    expect((await s.tick()).status).toBe(200);
    expect(s.state.cursor).toBe("300"); expect(s.state.lastSync).toBeNull();
  });
});
