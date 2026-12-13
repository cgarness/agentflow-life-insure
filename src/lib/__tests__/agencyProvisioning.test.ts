import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({rpc: vi.fn(), functions:{invoke: vi.fn()}}));
vi.mock("@/integrations/supabase/client", () => ({supabase: mock}));
import { AgencySaveRefused, agencyDetailsSchema, checkFirstAgency, firstAdminSchema, saveFirstAgency, usersSupabaseApi } from "../supabase-users";

const request = "209a86ea-dbce-48f9-90fa-8836e9b57346";
const organization = "f6e18440-69ab-43af-a39c-79a8e1b550fa";
const invitation = "574dcbc4-a267-440d-a212-3b8202315ef1";
const fields = {name:"West Agency",slug:"west",firstName:"Pat",lastName:"Fox",email:"pat@example.test"};
const committed = {state:"committed",created:true,organization_id:organization,invitation_id:invitation,invitation_status:"pending",delivery:"unsent",attempt:0};
beforeEach(() => vi.resetAllMocks());
describe("new agency transport", () => {
  it("binds one request and passes only agency and Admin details", async () => {
    mock.rpc.mockResolvedValue({data:committed,error:null});
    await expect(saveFirstAgency(request,4,fields)).resolves.toEqual(committed);
    expect(mock.rpc).toHaveBeenCalledWith("provision_first_agency_admin",{p_request_id:request,p_revision:4,
      p_name:fields.name,p_slug:fields.slug,p_first_name:fields.firstName,p_last_name:fields.lastName,p_email:fields.email});
    expect(mock.functions.invoke).not.toHaveBeenCalled();
  });
  it("uses the original ID for reconciliation", async () => {
    mock.rpc.mockResolvedValue({data:{state:"closed"},error:null});
    await expect(checkFirstAgency(request,5)).resolves.toEqual({state:"closed"});
    expect(mock.rpc).toHaveBeenCalledWith("resolve_first_agency_admin",{p_request_id:request,p_revision:5});
  });
  it.each(["22023","23505","42501","P0001"])("identifies a definite refusal %s",async code => {
    mock.rpc.mockResolvedValue({error:{code}}); await expect(saveFirstAgency(request,4,fields)).rejects.toBeInstanceOf(AgencySaveRefused);
  });
  it.each([{data:null,error:null},{data:{state:"committed"},error:null},{error:{code:"NETWORK"}}])("preserves an ambiguous outcome",async response => {
    mock.rpc.mockResolvedValue(response); await expect(saveFirstAgency(request,4,fields)).rejects.not.toBeInstanceOf(AgencySaveRefused);
  });
  it.each([null,{}, {success:true},{success:false,email_sent:true},{success:true,email_sent:false}])("rejects incomplete email acceptance",async data => {
    mock.functions.invoke.mockResolvedValue({data}); await expect(usersSupabaseApi.sendInviteEmail(invitation)).rejects.toThrow();
  });
  it("preserves the actionable expired-invitation error for User Management", async () => {
    mock.functions.invoke.mockResolvedValue({error:{context:Response.json({error:"Invitation is no longer pending or has expired"}, {status:409})}});
    await expect(usersSupabaseApi.sendInviteEmail(invitation)).rejects.toThrow("Invitation is no longer pending or has expired");
  });
  it("binds an explicit retry without taking a recipient override",async () => {
    mock.functions.invoke.mockResolvedValue({data:{success:true,email_sent:true}});
    const attempt={request_id:request,revision:4,expected_attempt:1,retry:true};
    await usersSupabaseApi.sendInviteEmail(invitation,attempt);
    expect(mock.functions.invoke).toHaveBeenCalledWith("send-invite-email",{body:{invitation_id:invitation,...attempt}});
  });
  it("validates generated slugs and normalizes addresses",() => {
    expect(agencyDetailsSchema.safeParse({name:"WWW",slug:""}).success).toBe(false);
    expect(firstAdminSchema.parse({...fields,email:" PAT@EXAMPLE.TEST "}).email).toBe(fields.email);
  });
});
