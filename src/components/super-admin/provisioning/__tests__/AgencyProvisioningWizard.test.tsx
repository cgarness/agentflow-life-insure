import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AgencyProvisioningWizard from "../AgencyProvisioningWizard";
import { AgencySaveRefused, checkFirstAgency, saveFirstAgency, usersSupabaseApi } from "@/lib/supabase-users";
vi.mock("@/lib/supabase-users", async importOriginal => {
  const original = await importOriginal<typeof import("@/lib/supabase-users")>();
  return { ...original, checkFirstAgency:vi.fn(),saveFirstAgency:vi.fn(),usersSupabaseApi:{sendInviteEmail:vi.fn()} };
});
const org="22d1575c-f4bb-41c1-9445-3e2fb907c627",inv="1267c089-4fac-4908-a13f-0615a175fc19";
const saved={state:"committed" as const, created:true, organization_id:org, invitation_id:inv, invitation_status:"pending" as const, delivery:"unsent" as const, attempt:0};
const onClose=vi.fn(),onCommit=vi.fn();
const show=()=>render(<AgencyProvisioningWizard operator="fixture" revision={4} onClose={onClose} onCommit={onCommit} />);
const button=(name:string)=>screen.getByRole("button",{name});
const enter=(label:string,value:string)=>fireEvent.change(screen.getByLabelText(label),{target:{value}});
function details() {
  enter("Agency name","Arbor");fireEvent.click(button("Continue"));
  enter("First name","Alex");enter("Admin email","alex@example.test");
}
beforeEach(()=>{ vi.resetAllMocks();sessionStorage.clear();vi.mocked(saveFirstAgency).mockResolvedValue(saved);
  vi.mocked(checkFirstAgency).mockResolvedValue({...saved,created:false,delivery:"accepted",attempt:1}); });
afterEach(cleanup);
it("validates and focuses the field before any write",() => {
  show();fireEvent.click(button("Continue"));expect(screen.getByLabelText("Agency name")).toHaveFocus();
  expect(screen.getByText("Enter an agency name")).toBeInTheDocument();
  enter("Agency name","Arbor");fireEvent.click(button("Continue"));
  expect(screen.getByLabelText("First name")).toHaveFocus();expect(saveFirstAgency).not.toHaveBeenCalled();
});
it("saves once and reports provider acceptance",async () => {
  show();details();const submit=button("Create agency and invite Admin");fireEvent.click(submit);fireEvent.click(submit);
  await screen.findByText("The email provider accepted the first Admin invitation.");
  expect(saveFirstAgency).toHaveBeenCalledTimes(1);expect(usersSupabaseApi.sendInviteEmail).toHaveBeenCalledTimes(1);
  expect(onCommit).toHaveBeenCalledTimes(1);fireEvent.click(button("Done"));expect(onClose).toHaveBeenCalled();
});
it("retains fields after a definite refusal",async () => {
  vi.mocked(saveFirstAgency).mockRejectedValue(new AgencySaveRefused("Details unavailable"));
  show();details();fireEvent.click(button("Create agency and invite Admin"));await screen.findByText("Details unavailable");
  expect(screen.getByLabelText("Admin email")).toHaveValue("alex@example.test");
});
it("recovers an uncertain save after reopening with the same key, without resending",async () => {
  vi.mocked(saveFirstAgency).mockRejectedValue(new Error("connection closed"));
  const view=show();details();fireEvent.click(button("Create agency and invite Admin"));await screen.findByRole("button",{name:"Check status"});
  const id=vi.mocked(saveFirstAgency).mock.calls[0][0];view.unmount();show();fireEvent.click(button("Check status"));
  await screen.findByText("The email provider accepted the first Admin invitation.");
  expect(checkFirstAgency).toHaveBeenCalledWith(id,4);expect(usersSupabaseApi.sendInviteEmail).not.toHaveBeenCalled();
});
it("does not send after access is lost during save", async () => {
  let resolve!: (s:typeof saved)=>void;vi.mocked(saveFirstAgency).mockReturnValue(new Promise(r=>{resolve=r;}));
  const view=show();details();fireEvent.click(button("Create agency and invite Admin"));view.unmount();resolve(saved);
  await Promise.resolve();expect(usersSupabaseApi.sendInviteEmail).not.toHaveBeenCalled();expect(onCommit).not.toHaveBeenCalled();
});
it("never auto-mails a committed replay", async () => {
  vi.mocked(saveFirstAgency).mockResolvedValue({...saved,created:false});
  show();details();fireEvent.click(button("Create agency and invite Admin"));await screen.findByRole("button",{name:"Send invitation"});
  expect(usersSupabaseApi.sendInviteEmail).not.toHaveBeenCalled();
});
it("permits a deliberate retry only after a definite decline",async () => {
  vi.mocked(checkFirstAgency).mockResolvedValueOnce({...saved,created:false,delivery:"declined",attempt:1});
  show();details();fireEvent.click(button("Create agency and invite Admin"));fireEvent.click(await screen.findByRole("button",{name:"Retry email"}));
  await waitFor(()=>expect(usersSupabaseApi.sendInviteEmail).toHaveBeenCalledTimes(2));
  expect(vi.mocked(usersSupabaseApi.sendInviteEmail).mock.calls[1][1]).toMatchObject({expected_attempt:1,retry:true});
});
it("shows inconclusive delivery without offering a second email",async () => {
  vi.mocked(checkFirstAgency).mockResolvedValue({...saved,created:false,delivery:"unknown",attempt:1});
  show();details();fireEvent.click(button("Create agency and invite Admin"));await screen.findByText(/provider’s response was inconclusive/);
  expect(screen.queryByRole("button",{name:"Retry email"})).toBeNull();
});
it("lets an empty reconciled request return to editing",async()=>{
  sessionStorage.setItem("agentflow.first-agency.fixture",org);vi.mocked(checkFirstAgency).mockResolvedValue({state:"closed"});
  show();fireEvent.click(button("Check status"));await screen.findByText("No agency was created. You can submit a new request.");
  expect(screen.getByLabelText("Agency name")).toHaveFocus();
});

it.each(["accepted","unavailable"] as const)("stops sending when the invitation is %s",async state=>{
  sessionStorage.setItem("agentflow.first-agency.fixture",org);
  vi.mocked(checkFirstAgency).mockResolvedValue({...saved,invitation_status:state,created:false});
  show();fireEvent.click(button("Check status"));await screen.findByText(state==="accepted"?"The first Admin accepted the invitation.":"This invitation has expired or is unavailable.");
  expect(screen.queryByRole("button",{name:"Send invitation"})).toBeNull();
  expect(usersSupabaseApi.sendInviteEmail).not.toHaveBeenCalled();
});
