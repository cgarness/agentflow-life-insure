import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import * as emailAuth from "../../../supabase/functions/_shared/systemEmailAuth";

import { invitationManagement, invitationSessionScope } from "@/lib/supabase-users";
const transport = vi.hoisted(() => ({ getSession: vi.fn(), invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: transport.getSession }, functions: { invoke: transport.invoke } } }));

const leader = "10000000-0000-4000-8000-000000000001", org = "20000000-0000-4000-8000-000000000002";
const id = "30000000-0000-4000-8000-000000000003", operation = "40000000-0000-4000-8000-000000000004";
const lease = "50000000-0000-4000-8000-000000000005", token = "60000000-0000-4000-8000-000000000006";
const claims = { sub: leader, session_id: lease, app_metadata: { role: "Team Leader", organization_id: org },
  user_role: "Team Leader", is_super_admin: false, org_id: org, exp: 1900000000 };
const bearer = "header." + btoa(JSON.stringify(claims)) + ".signature";
const details = { email: "input@example.invalid", firstName: "New", lastName: "Agent", role: "Agent" };
const issue = { action: "issue-send", details, revision: 2, operation_id: operation };
const ack = { data: { id: "provider-receipt" }, error: null };
const mail = { id, token, state: "claimed", lease, role: "Agent", recipient: "stored@example.invalid", first_name: "Recruit" };
const compile = (s: string) => ts.transpileModule(s, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function setup(slug = "invite-user", role = "Team Leader", agreed = true) {
  const profile = { organization_id: org, role, is_super_admin: role === "Admin" };
  const invite = { id, token, role: slug === "send-invite-email" && role === "Admin" ? "Admin" : "Agent", organization_id: org, email: mail.recipient, first_name: "Recruit", status: "Pending",
    invited_by: leader, upline_id: leader, expires_at: "2099-01-01T00:00:00Z" };
  const send = vi.fn().mockResolvedValue(ack);
  const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: leader, email_confirmed_at: "2026-01-01" } }, error: null });
  const env: Record<string,string> = { SUPABASE_URL: "https://api.invalid", SUPABASE_ANON_KEY: "fixture-anon",
    SUPABASE_SERVICE_ROLE_KEY: "fixture-service", RESEND_API_KEY: "fixture-mail" };
  const deno = { env: { get: (key: string) => env[key] } };
  const from = (name: string) => {
    const builder = { select: () => builder, eq: () => builder,
      maybeSingle: async () => ({ data: name === "profiles" ? profile : name === "organizations" ? { name: "Test" } : invite, error: null }) };
    return builder;
  };
  const agreement = {};
  const gate = vi.fn(async () => Response.json({ accepted: agreed, actor_id: leader, organization_id: org, version: "test" }));
  new Function("exports","Deno","fetch","AbortSignal",compile(readFileSync("supabase/functions/_shared/communicationsAgreement.ts","utf8")))(
    agreement, deno, gate, { timeout: () => new AbortController().signal });
  const forward = vi.fn().mockResolvedValue(Response.json({ success: true, delivery: "accepted", email_sent: true }));
  let handle!: (req: Request) => Promise<Response>;
  const modules = (name: string) => {
    if (name.includes("/http/server.ts")) return { serve: (callback: typeof handle) => { handle = callback; } };
    if (name.includes("@supabase/supabase-js")) return { createClient: () => ({ auth: { getUser }, rpc, from }) };
    if (name.includes("resend@")) return { Resend: class { emails = { send }; } };
    if (name.endsWith("/communicationsAgreement.ts")) return agreement;
    if (name.endsWith("/systemEmailAuth.ts")) return emailAuth;
    if (name.endsWith("/systemEmail.ts")) return { resolveSiteUrl: () => "https://site.invalid", SYSTEM_EMAIL_FROM: "staff@example.invalid" };
    if (name.endsWith("/systemEmailTemplates.ts")) return { renderTeamInvitationEmail: () => ({ subject: "Invite", html: "<p>Invite</p>", text: "Invite" }) };
    throw new Error("Unexpected import");
  };
  const module = { exports: {} };
  new Function("require","module","exports","Deno","fetch",compile(readFileSync(`supabase/functions/${slug}/index.ts`,"utf8")))(
    modules, module, module.exports, deno, forward);
  const call = async (input: Record<string,unknown>, authorized = true) => {
    const out = await handle(new Request("https://site.invalid", { method: "POST", headers: {
      ...(authorized ? { Authorization: "Bearer " + bearer } : {}), "Content-Type": "application/json" }, body: JSON.stringify(input) }));
    return { status: out.status, body: await out.json(), cache: out.headers.get("cache-control") };
  };
  const result = (data: unknown, error: unknown = null) => rpc.mockResolvedValueOnce({ data, error });
  return { send, rpc, call, result, getUser, env, forward };
}

describe("ordinary invitation management", () => {
  it("uses only the verified actor and signed role and agency", async () => {
    const s = setup(); s.result({ rows: [] }); const out = await s.call({ action: "list", revision: 2 });
    expect(out.body).toEqual({ success: true, rows: [] }); expect(out.cache).toBe("no-store");
    expect(s.rpc).toHaveBeenCalledWith("manage_team_invitations",expect.objectContaining({ p_revision:2,
      p_context: { actor:leader, session:lease, home:org, org, role:"Team Leader", app_role:"Team Leader", platform:false, exp:claims.exp } }));
    expect(s.send).not.toHaveBeenCalled();
  });
  it.each(["issue-copy","copy"])("only %s returns the link without sending", async action => {
    const s = setup(); s.result({ id, token });
    const out = await s.call(action === "copy" ? { action, invitation_id:id, revision:2 } : { ...issue, action });
    expect(out.body).toEqual({ success:true, invitation_id:id, link:`https://site.invalid/accept-invite?token=${token}` });
    expect(s.send).not.toHaveBeenCalled();
  });
  it.each(["actor","role","organization_id","context","lease"])("rejects authority fields in the request (%s)", async key => {
    const s = setup(); expect((await s.call({ ...issue, [key]:id })).status).toBe(400); expect(s.rpc).not.toHaveBeenCalled();
  });
  it.each([["42501",403],["P0002",404],["23514",409],["23505",409],["22023",409]])("returns a sanitized %s refusal", async (code,status) => {
    const s = setup(); s.result(null,{ code, message:"private detail" }); const out = await s.call(issue);
    expect(out.status).toBe(status); expect(JSON.stringify(out.body)).not.toContain("private detail"); expect(s.send).not.toHaveBeenCalled();
  });
  it("uses the stored recipient and records the provider ID before reporting acceptance", async () => {
    const s = setup(); s.result(mail); const out = await s.call(issue);
    expect(s.send).toHaveBeenCalledWith(expect.objectContaining({ to:[mail.recipient] }));
    expect(s.rpc).toHaveBeenLastCalledWith("finish_team_invitation_mail",{ p_id:id,p_lease:lease,p_delivery:"accepted",p_provider_id:"provider-receipt" });
    expect(out.body).toEqual({ success:true,invitation_id:id,delivery:"accepted",email_sent:true });
  });
  it.each([[{ data:null,error:{ name:"validation_error" } },"declined"],[{ data:{},error:null },"unknown"],
    [{ data:{id:" "},error:null },"unknown"],[{ data:{id:"id"} },"unknown"],[{ data:{id:"id"},error:{ name:"validation_error" } },"unknown"]])(
    "handles a provider outcome without an unambiguous acknowledgment", async (provider,expected) => {
      const s=setup(); s.result(mail); s.send.mockResolvedValue(provider); const out=await s.call(issue);
      expect(out.body.delivery).toBe(expected); expect(out.body.email_sent).toBe(false);
    });
  it.each(["accepted","declined","sending","unknown","held"])("returns recorded %s without another send", async state => {
    const s=setup(); s.result({id,state}); const out=await s.call(issue);
    expect(out.body.delivery).toBe(state); expect(s.send).not.toHaveBeenCalled();
  });
  it("does not report acceptance after settlement fails", async () => {
    const s=setup(); s.result(mail); s.result(false); expect((await s.call(issue)).body.delivery).toBe("unknown");
  });
  it.each(["invite-user","send-invite-email"])("requires the agreement on %s", async slug => {
    const s=setup(slug,"Team Leader",false); expect((await s.call(issue)).status).toBe(403); expect(s.send).not.toHaveBeenCalled();
  });
  it("does not use an unverified bearer", async () => {
    const s=setup(); s.getUser.mockResolvedValue({data:{user:null},error:{}}); expect((await s.call(issue)).status).toBe(401);
    expect(s.rpc).not.toHaveBeenCalled();
  });
});
describe("resend compatibility", () => {
  it("refuses ID-only calls and forwards an explicit ordinary operation using the user bearer", async () => {
    const s=setup("send-invite-email"); expect((await s.call({invitation_id:id})).status).toBe(409);
    expect((await s.call({invitation_id:id,operation_id:operation,revision:2,expected:0})).body.email_sent).toBe(true);
    expect(s.forward.mock.calls[0][1].headers.Authorization).toBe("Bearer "+bearer);
    expect(s.forward.mock.calls[0][1].headers.apikey).toBe("fixture-anon"); expect(s.send).not.toHaveBeenCalled();
  });
  it("reserves the first Admin request for the platform operator", async () => {
    const s=setup("send-invite-email");
    expect((await s.call({invitation_id:id,request_id:operation,revision:2,expected_attempt:0})).status).toBe(403);
    expect(s.rpc).not.toHaveBeenCalled(); expect(s.send).not.toHaveBeenCalled();
  });
  it.each(["held","ordinary"])("keeps the protected request closed on a %s claim", async mode => {
    const s=setup("send-invite-email","Admin"); s.result({mode});
    expect((await s.call({invitation_id:id,request_id:operation,revision:2,expected_attempt:0})).status).toBe(409);
    expect(s.send).not.toHaveBeenCalled();
  });
  it.each(["accepted","declined","unknown"])("retains the first-Admin %s settlement", async state => {
    const s=setup("send-invite-email","Admin"); s.result({mode:"claimed",lease});
    if (state==="declined") s.send.mockResolvedValue({data:null,error:{name:"validation_error"}});
    if (state==="unknown") s.send.mockRejectedValue(new Error("transport"));
    const out=await s.call({invitation_id:id,request_id:operation,revision:2,expected_attempt:0});
    expect(s.rpc).toHaveBeenLastCalledWith("finish_first_agency_mail",{p_invitation:id,p_lease:lease,p_delivery:state});
    expect(out.body.email_sent).toBe(state==="accepted");
  });
});

describe("browser invitation session binding", () => {
  it("drops requests from a previous session or agency before invoking the Edge", async () => {
    const scope = invitationSessionScope(leader, org, bearer);
    expect(scope).toBeTruthy(); expect(invitationSessionScope(leader, id, bearer)).toBe("");
    const next = "header." + btoa(JSON.stringify({ ...claims, session_id: id })) + ".signature";
    transport.getSession.mockResolvedValue({ data: { session: { access_token: next, user: { id: leader, app_metadata: claims.app_metadata } } } });
    await expect(invitationManagement.list(scope, 2)).rejects.toThrow("access changed");
    expect(transport.invoke).not.toHaveBeenCalled();
  });
  it("pins the verified UI session bearer for this request", async () => {
    const scope = invitationSessionScope(leader, org, bearer);
    transport.getSession.mockResolvedValue({ data: { session: { access_token: bearer, user: { id: leader, app_metadata: claims.app_metadata } } } });
    transport.invoke.mockResolvedValue({ data: { success: true, rows: [] }, error: null });
    await expect(invitationManagement.list(scope, 2)).resolves.toEqual([]);
    expect(transport.invoke).toHaveBeenCalledWith("invite-user", { body: { action: "list", revision: 2 }, headers: { Authorization: "Bearer " + bearer } });
  });
});
