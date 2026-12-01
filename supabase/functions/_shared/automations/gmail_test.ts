import { dispatchChannel } from "./channel.ts";
import { encodeToken } from "../google-token.ts";

const org = "10000000-0000-4000-8000-000000000001";
const connection = "10000000-0000-4000-8000-000000000002";
const owner = "10000000-0000-4000-8000-000000000003";
const message = "10000000-0000-4000-8000-000000000004";
const unsub = "10000000-0000-4000-8000-000000000005";
const route = { id: connection, transport: "google", connection_id: connection, owner_id: owner,
  from_email: "agent@example.invalid", reply_to: "agent@example.invalid" };
const original = { provider_account_email: route.from_email, scope: "https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly",
  updated_at: "2026-01-15T00:00:00Z", access_token_expires_at: "2099-10-04T00:00:00Z",
  access_token_encrypted: encodeToken("fixture-access"), refresh_token_encrypted: encodeToken("fixture-refresh") };
const claim = { organization_id: org, workflow_id: "test-workflow", version_id: "test-version", run_id: "test-run",
  node_id: "email", lease_token: "test-lease", contact_type: "lead", contact_id: "test-lead", stop_on_reply: true };
const subject = "Coverage for Zoë ✓ ".repeat(9);
const body = "¡Hola!\nYour appointment is tomorrow. 😀";
const to = "lead@example.invalid";
function check(value: unknown, reason: string): asserts value {
  if (!value) throw Error(reason);
}
function from64(value: string): string {
  const bytes = Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")), (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

interface Options {
  expired?: boolean; missingScope?: boolean; otherEmail?: boolean; lostRefresh?: boolean; handoffChanged?: boolean;
  googleStatus?: number; timedOut?: boolean; noId?: boolean; receiptFails?: boolean; tokenFails?: boolean;
}
function scenario(options: Options = {}) {
  let handedOff = false;
  const logs: string[] = [];
  const receipts: Record<string, unknown>[] = [];
  const rows: Map<string, unknown>[] = [];
  const sent: RequestInit[] = [];
  const db = {
    rpc: (name: string, args: Record<string, unknown>) => {
      logs.push(name);
      if (name === "automation_message_check") return { data: null };
      if (name === "automation_email_route") return { data: route };
      if (name === "automation_begin_message") {
        if (handedOff) return { error: { message: "A previous handoff is already recorded." } };
        handedOff = true;
        return { data: { ...route, sender_id: connection, id: message, unsubscribe_token: unsub,
          owner_id: options.handoffChanged ? "different" : owner } };
      }
      check(name === "automation_record_receipt", "unexpected RPC");
      receipts.push(args);
      return { error: options.receiptFails ? {} : null };
    },
    from: (name: string) => {
      check(name === "user_email_connections", "wrong table");
      const filters = new Map<string, unknown>(); rows.push(filters);
      let writing = false;
      const query = {
        eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
        select: () => query,
        update: (patch: object) => {
          check(Object.keys(patch).sort().join() === "access_token_encrypted,access_token_expires_at", "changed mailbox metadata");
          writing = true; return query;
        },
        maybeSingle: () => {
          check(filters.get("id")===connection && filters.get("organization_id")===org &&
            filters.get("user_id")===owner && filters.get("provider")==="google" && filters.get("status")==="connected","unscoped lookup");
          if (writing) {
            check(filters.get("updated_at")===original.updated_at && filters.get("provider_account_email")===route.from_email, "unguarded token write");
            logs.push("cas"); return { data: options.lostRefresh ? null : { id: connection } };
          }
          logs.push("credentials");
          return { data: { ...original, scope: options.missingScope ? "openid" : original.scope,
            access_token_expires_at: options.expired ? "2020-01-01" : original.access_token_expires_at,
            provider_account_email: options.otherEmail ? "other@example.invalid" : original.provider_account_email } };
        },
      };
      return query;
    },
  };
  const deps = {
    env: (name: string) => name === "SUPABASE_URL" ? "https://fixture.invalid" :
      ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"].includes(name) ? "fixture" : undefined,
    fetch: async (url: string | Request | URL, init?: RequestInit) => {
      if (url === "https://oauth2.googleapis.com/token") {
        logs.push("oauth");
        check(new URLSearchParams(String(init?.body)).get("refresh_token") === "fixture-refresh", "token format");
        if (options.tokenFails) return Response.json({ error_description: "secret fixture that must stay private" }, { status: 400 });
        return Response.json({ access_token: "fresh", expires_in: 3600 });
      }
      check(url === "https://gmail.googleapis.com/gmail/v1/users/me/messages/send" && init?.method === "POST", "unexpected transport");
      logs.push("post"); sent.push(init);
      check(new Headers(init.headers).get("Authorization") === "Bearer " + (options.expired ? "fresh" : "fixture-access"), "wrong token");
      if (options.timedOut) throw Error("timeout");
      return Response.json(options.noId ? {} : { id: "19b92a1" }, { status: options.googleStatus || 200 });
    },
  };
  const send = (recipient=to, title=subject) => dispatchChannel(db, claim, { type: "send_email",
    config: { subject: title, body, sender_id: connection } }, { email: recipient }, deps);
  return { send, logs, sent, receipts, rows };
}

Deno.test("Gmail accepts exactly one scoped message with UTF-8 MIME, a stable ID and working unsubscribe", async () => {
  const s = scenario();
  check((await s.send()).status === "accepted", "send failed");
  check(s.logs.join() === "automation_message_check,automation_email_route,credentials,automation_begin_message,post,automation_record_receipt","handoff order");
  const mime = from64(JSON.parse(String(s.sent[0].body)).raw);
  const [headers, encodedBody] = mime.split("\r\n\r\n");
  for (const line of [`From: ${route.from_email}`,`To: ${to}`,`Reply-To: ${route.reply_to}`,`Message-ID: <${message}@example.invalid>`,
    "List-Unsubscribe-Post: List-Unsubscribe=One-Click",`List-Unsubscribe: <https://fixture.invalid/functions/v1/automation-provider-receipt?unsubscribe=${unsub}>`]) {
    check(headers.split("\r\n").includes(line), line);
  }
  const encodedWords = Array.from(headers.matchAll(/=\?UTF-8\?B\?([a-zA-Z0-9+/=]+)\?=/g), (match) => from64(match[1]));
  check(encodedWords.join("") === subject, "UTF-8 subject folded incorrectly");
  const text = from64(encodedBody.replace(/\s/g,""));
  check(text.startsWith(body.replaceAll("\n","\r\n")) && text.includes("?unsubscribe="+unsub), "body/unsubscribe corrupted");
  check(s.receipts.length===1 && s.receipts[0].p_state==="accepted" && s.receipts[0].p_provider===`gmail:${connection}:19b92a1`, "wrong receipt");
});

Deno.test("Gmail refreshes only the selected current credentials and never consumes handoff when refresh is uncertain", async () => {
  const ok = scenario({ expired:true });
  check((await ok.send()).status==="accepted" && ok.logs.indexOf("cas")<ok.logs.indexOf("automation_begin_message"),"did not commit refresh before send");
  for (const options of [{expired:true,lostRefresh:true}, {expired:true,tokenFails:true}, {missingScope:true}, {otherEmail:true}]) {
    const s = scenario(options); const result=await s.send();
    check(result.status==="held" && !s.logs.includes("automation_begin_message") && s.sent.length===0 &&
      !String(result.reason).includes("secret fixture"), "unverified sender or refresh authenticated");
  }
});

Deno.test("Gmail rejects header injection and refuses changed handoff identity", async () => {
  for (const [recipient,title] of [[to+"\r\nBcc: other@example.invalid",subject], [to,"Bad\nBcc: other@example.invalid"]]) {
    const s=scenario();
    check((await s.send(recipient,title)).status==="held" && !s.logs.includes("automation_begin_message"), "invalid headers handed off");
  }
  const s=scenario({handoffChanged:true});
  check((await s.send()).status==="unknown" && !s.sent.length && !s.receipts.length,"stale route sent");
});

Deno.test("uncertain Gmail responses and receipt persistence failures never resubmit or assert delivery", async () => {
  for (const options of [{timedOut:true},{googleStatus:503},{googleStatus:429},{noId:true},{receiptFails:true}]) {
    const s=scenario(options);
    check((await s.send()).status==="unknown","lost uncertainty");
    await s.send();
    check(s.sent.length===1 && s.receipts.every(r=>r.p_state==="accepted"),"retried an uncertain send");
  }
  const rejected=scenario({googleStatus:400});
  check((await rejected.send()).status==="failed" && !rejected.receipts.length,"rejection recorded as accepted");
});
