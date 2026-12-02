import React, { lazy, Suspense, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "../../../../src/components/ui/tooltip";
import type { PhoneNumberRow } from "../../../../src/components/settings/phone/NumberManagementSection";
import { createRoot } from "react-dom/client";
import { BrowserRouter, useSearchParams } from "react-router-dom";
import { PhoneSystemNavigation } from "../../../../src/components/settings/phone/PhoneSystemNavigation";
import { resolvePhoneSystemView, type PhoneSystemView } from "../../../../src/config/settingsConfig";
import { NumberPurchaseDialog } from "../../../../src/components/settings/phone/NumberPurchaseDialog";
import { Button } from "../../../../src/components/ui/button";
import { org } from "./auth";
import { setupLineIds } from "./client";
import "../../../../src/index.css";

const NumberManagement = lazy(() => import("../../../../src/components/settings/phone/NumberManagementSection")
  .then(module => ({ default: module.NumberManagementSection })));
const queryClient = new QueryClient();

function SetupFixture() {
  const [params, setParams] = useSearchParams();
  const view = resolvePhoneSystemView(params.get("section")) ?? "phone-numbers";
  function navigate(next: PhoneSystemView) {
    const nextParams = new URLSearchParams(params);
    nextParams.set("section", next);
    setParams(nextParams);
  }
  const [organization, setOrganization] = useState(org);
  const base = {
    status: "active", assigned_to: null, assignment_type: "agency", is_default: false,
    spam_status: null, spam_score: null, spam_checked_at: null,
  };
  const agent = { id: "66666666-6666-4666-8666-666666666666", first_name: "Sam", last_name: "Lee" };
  const [rows, setRows] = useState<PhoneNumberRow[]>([
    { ...base, id: setupLineIds.denver, phone_number: "+13035550142", area_code: "303", friendly_name: "Denver, CO" },
    { ...base, id: setupLineIds.phoenix, phone_number: "+16025550168", area_code: "602", friendly_name: "Phoenix, AZ", assignment_type: "personal", assigned_to: agent.id },
    { ...base, id: setupLineIds.tampa, phone_number: "+18135550115", area_code: "813", friendly_name: "Tampa, FL" },
  ]);
  return <QueryClientProvider client={queryClient}><TooltipProvider>
    <main className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">Phone System</h1>
      <PhoneSystemNavigation view={view} canManageTexting={organization === org && !params.has("agent") && !params.has("viewAs")} onNavigate={navigate} />
      {view === "phone-numbers" && <Suspense fallback={null}>
        <NumberManagement organizationId={organization} numbers={rows} setNumbers={setRows}
          agents={[agent]} groups={[]} groupMembers={[]} onRefresh={async () => {}} onOpenTool={navigate} />
      </Suspense>}
      <Button variant="outline" onClick={() => setOrganization("33333333-3333-4333-8333-333333333333")}>Switch fixture agency</Button>
    </main>
  </TooltipProvider></QueryClientProvider>;
}

function Fixture() {
  const [open, setOpen] = useState(true);
  const [completed, setCompleted] = useState<string[]>([]);
  return <main className="space-y-4 p-6">
    <h1 className="text-xl font-semibold">Phone Numbers</h1>
    <p className="text-sm text-muted-foreground">Synthetic browser verification. All requests stay in this fixture.</p>
    <Button onClick={() => setOpen(true)}>Purchase number</Button>
    <p data-testid="completed">{completed.join(", ")}</p>
    <NumberPurchaseDialog open={open} organizationId={org} onOpenChange={setOpen}
      onCompleted={async (numbers) => setCompleted((current) => [...new Set([...current, ...numbers])])} />
  </main>;
}
document.documentElement.classList.toggle("dark", new URLSearchParams(location.search).get("theme") === "dark");
createRoot(document.getElementById("root")!).render(
  new URLSearchParams(location.search).get("scenario") === "setup" ? <BrowserRouter><SetupFixture /></BrowserRouter> : <Fixture />,
);
