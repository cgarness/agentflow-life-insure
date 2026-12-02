import { describe, it, expect, beforeEach, vi } from "vitest";
import { act, render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const { state } = vi.hoisted(() => ({
  state: {
    customFields: [] as any[],
    createCalls: [] as any[],
    createImpl: null as null | ((d: any) => Promise<any>),
    /** When set, getAll() returns this promise instead of resolving immediately. */
    deferredGetAll: null as null | Promise<any[]>,
    getAllCalls: 0,
    failFieldRead: false,
    /** Every create() call's full argument list: [data, organizationId, options]. */
    createArgs: [] as any[][],
    /** What useAuth().isImpersonating reports ("View As"). */
    impersonating: false,
    /** useAuth().realProfile (the standard-field branch reads the REAL operator's role). */
    realRole: "Admin",
    rpcCalls: [] as [string, unknown][],
    /** Fields the provisioning RPC adds (agency-wide) when it runs for real. */
    provisionAdds: [] as any[],
  },
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ isImpersonating: state.impersonating, realProfile: { role: state.realRole, is_super_admin: false } }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (fn: string, args: any) => {
      state.rpcCalls.push([fn, args]);
      if (fn === "provision_standard_lead_fields" && args?.p_dry_run === false) state.customFields.push(...state.provisionAdds);
      return Promise.resolve({ data: null, error: null });
    },
    from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }),
    auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "tok" } } }) },
  },
}));

vi.mock("@/lib/supabase-settings", () => ({
  customFieldsSupabaseApi: {
    getAll: () => {
      state.getAllCalls += 1;
      if (state.failFieldRead) return Promise.reject(new Error("temporarily offline"));
      return state.deferredGetAll ?? Promise.resolve(state.customFields);
    },
    create: (d: any, organizationId?: any, options?: any) => {
      state.createCalls.push(d);
      state.createArgs.push([d, organizationId, options]);
      if (state.createImpl) return state.createImpl(d);
      const row = { ...d, id: `cf-${state.createCalls.length}` };
      state.customFields.push(row);
      return Promise.resolve(row);
    },
  },
  pipelineSupabaseApi: { getLeadStages: () => Promise.resolve([]) },
  leadSourcesSupabaseApi: { getAll: () => Promise.resolve([]), create: vi.fn() },
  contactManagementSettingsSupabaseApi: { getSettings: () => Promise.resolve(null) },
}));

vi.mock("@/lib/supabase-campaign-leads", () => ({
  addLeadsToCampaignBatched: () => Promise.resolve({ added: 0, skipped: 0 }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

import { toast } from "sonner";

import ImportLeadsModal from "@/components/contacts/ImportLeadsModal";
import {
  CUSTOM_FIELD_MESSAGES,
  CustomFieldContextError,
  translateCustomFieldError,
} from "@/lib/custom-field-errors";

const ME = "11111111-1111-1111-1111-111111111111";
const cf = (id: string, name: string, extra: Record<string, any> = {}) => ({
  id, name, type: "Text", appliesTo: ["Leads"], required: false, active: true,
  defaultValue: "", dropdownOptions: [],
  scope: "personal", createdBy: ME, createdAt: "2026-08-04T18:31:30Z",
  ...extra,
});

const csvWith = (extraHeader: string) =>
  `First Name,Last Name,Phone,${extraHeader}\nJane,Doe,5551112222,hello\n`;

function renderModal(overrides: Record<string, unknown> = {}) {
  return render(
    <ImportLeadsModal
      open
      renderAsPage
      onClose={vi.fn()}
      existingLeads={[] as any}
      onPersistImportHistory={vi.fn(async () => ({ id: "imp-1" }))}
      onFinalizeImport={vi.fn(async () => ({ status: "completed" }))}
      onCampaignCreated={vi.fn(async () => ({ id: "c-1" }))}
      organizationId="org-1"
      currentUserId={ME}
      agentProfiles={[{ id: ME, firstName: "Admin", lastName: "User" }]}
      viewerRole="Admin"
      assignableAgentIds={[ME]}
      campaigns={[]}
      {...overrides}
    />,
  );
}

async function uploadAndMap(container: HTMLElement, csv: string) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File([csv], "leads.csv", { type: "text/csv" })] } });
  await waitFor(() => expect((screen.getByText("Continue") as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByText("Continue"));
  await waitFor(() => expect(screen.getByText("Map Your Fields")).toBeTruthy());
}

/** The step-2 "Continue to Review" button (distinct from step 1's "Continue"). */
function continueToReview(): HTMLButtonElement {
  return screen.getByText("Continue to Review").closest("button") as HTMLButtonElement;
}

/** The mapping <select> for the Nth CSV column (0-based). */
function mappingSelect(container: HTMLElement, colIdx: number): HTMLSelectElement {
  const selects = Array.from(container.querySelectorAll("select")).filter((s) =>
    Array.from(s.options).some((o) => o.value === "Do Not Import"),
  );
  return selects[colIdx] as HTMLSelectElement;
}

beforeEach(() => {
  cleanup();
  state.customFields.length = 0;
  state.createCalls.length = 0;
  state.createImpl = null;
  state.deferredGetAll = null;
  state.getAllCalls = 0;
  state.failFieldRead = false;
  state.createArgs.length = 0;
  state.impersonating = false;
  state.realRole = "Admin";
  state.rpcCalls.length = 0;
  state.provisionAdds = [];
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("Custom field creation during mapping", () => {
  it("stores the UNDECORATED name and maps the originating column immediately", async () => {
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("New Field"));

    // The 4th column has no built-in match, so it starts unmapped.
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("Do Not Import"));

    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    const nameInput = await screen.findByDisplayValue("New Field");
    fireEvent.click(screen.getByText(/Create & Map Field/i));

    await waitFor(() => expect(state.createCalls).toHaveLength(1));
    // The canonical name must never carry the UI-only suffix.
    expect(state.createCalls[0].name).toBe("New Field");
    expect(state.createCalls[0].name).not.toContain("(Custom)");
    expect(nameInput).toBeTruthy();

    // Mapped in the same commit, by stable id.
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-1"));
  });

  it("labels the field scope and type while keeping the stable option value", async () => {
    state.customFields.push(cf("cf-x", "New Field"));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));

    const select = mappingSelect(container, 3);
    const opts = Array.from(select.options);
    const custom = opts.find((o) => o.value === "custom:cf-x")!;
    expect(custom).toBeTruthy();
    // The "(Custom)" decoration now lives on the GROUP heading, not on every row.
    expect(custom.textContent).toBe("New Field · My personal field · Text");
    expect(custom.parentElement).toBeInstanceOf(HTMLOptGroupElement);
    expect((custom.parentElement as HTMLOptGroupElement).label).toBe("Custom Fields");
    // ...while the value stays undecorated and id-based.
    expect(custom.value).not.toContain("Custom)");
  });

  it("groups built-ins and custom fields under separate headings, with the sentinels outside both", async () => {
    state.customFields.push(cf("cf-x", "New Field"));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));

    const select = mappingSelect(container, 3);
    const groups = Array.from(select.querySelectorAll("optgroup")).map((g) => g.label);
    expect(groups).toEqual(["AgentFlow Fields", "Custom Fields"]);

    const topLevel = Array.from(select.children).filter(
      (c): c is HTMLOptionElement => c.tagName === "OPTION",
    );
    expect(topLevel.map((o) => o.value)).toEqual(["Do Not Import", "__create_new__"]);

    const firstName = Array.from(select.options).find((o) => o.value === "First Name")!;
    expect((firstName.parentElement as HTMLOptGroupElement).label).toBe("AgentFlow Fields");
  });

  it("refuses a name containing the UI-only suffix instead of persisting it", async () => {
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("New Field"));
    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    const nameInput = await screen.findByDisplayValue("New Field");
    fireEvent.change(nameInput, { target: { value: "New Field (Custom)" } });
    fireEvent.click(screen.getByText(/Create & Map Field/i));

    await waitFor(() => expect(screen.getByText(/Leave "\(Custom\)" out of the name/i)).toBeTruthy());
    expect(state.createCalls).toHaveLength(0);
  });

  it("leaves NO mapping selected when creation fails", async () => {
    state.createImpl = () => Promise.reject(new Error("insert denied"));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("New Field"));

    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    await screen.findByDisplayValue("New Field");
    fireEvent.click(screen.getByText(/Create & Map Field/i));

    await waitFor(() => expect(state.createCalls).toHaveLength(1));
    // No false selection: the column is still unmapped.
    expect(mappingSelect(container, 3).value).toBe("Do Not Import");
  });
});

describe("Reuse before create — one logical name per agency", () => {
  it("REUSES an existing visible field instead of inserting another definition", async () => {
    state.customFields.push(cf("cf-x", "Gender"));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));

    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    const nameInput = await screen.findByDisplayValue("Unrelated Column");
    fireEvent.change(nameInput, { target: { value: "  gender  " } });
    fireEvent.click(screen.getByText(/Create & Map Field/i));

    // No INSERT, and the column is mapped to the field that already exists.
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-x"));
    expect(state.createCalls).toHaveLength(0);
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/already exists and was selected/i));
  });

  it("reuses the logical field when duplicates exist, still without inserting", async () => {
    state.customFields.push(
      cf("cf-1", "Gender", { createdBy: "u1", createdAt: "2026-08-04T00:00:00Z" }),
      cf("cf-2", "Gender", { createdBy: "u2", createdAt: "2026-08-05T00:00:00Z" }),
    );
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));

    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    const nameInput = await screen.findByDisplayValue("Unrelated Column");
    fireEvent.change(nameInput, { target: { value: "GENDER" } });
    fireEvent.click(screen.getByText(/Create & Map Field/i));

    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-1"));
    expect(state.createCalls).toHaveLength(0);
  });

  it("MAPS TO THE BUILT-IN instead of letting a custom field shadow it", async () => {
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));

    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    const nameInput = await screen.findByDisplayValue("Unrelated Column");
    fireEvent.change(nameInput, { target: { value: "date of birth" } });
    fireEvent.click(screen.getByText(/Create & Map Field/i));

    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("Date of Birth"));
    expect(state.createCalls).toHaveLength(0);
  });

  it("selects the field when the DB guard rejects but a refetch makes it visible", async () => {
    // The definition existed all along; this client simply had not loaded it yet.
    state.createImpl = () => {
      const e: any = new Error("A custom field named \"Gender\" already exists in this organization.");
      e.code = "23505";
      state.customFields.push(cf("cf-late", "Gender", { createdBy: "someone-else" }));
      return Promise.reject(e);
    };
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));

    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    const nameInput = await screen.findByDisplayValue("Unrelated Column");
    fireEvent.change(nameInput, { target: { value: "Gender" } });
    fireEvent.click(screen.getByText(/Create & Map Field/i));

    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-late"));
  });

  it("FAILS CLOSED when the guard rejects and the definition stays invisible", async () => {
    // The agency owns "Gender" in another user's PERSONAL scope. RLS hides it, so a refetch
    // still cannot see it. Importing by name would write into a definition this account could
    // never resolve through the normal contact-field read path — so nothing is mapped.
    state.createImpl = () => {
      const e: any = new Error("A custom field named \"Gender\" already exists in this organization.");
      e.code = "23505";
      return Promise.reject(e);
    };
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));

    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    const nameInput = await screen.findByDisplayValue("Unrelated Column");
    fireEvent.change(nameInput, { target: { value: "Gender" } });
    fireEvent.click(screen.getByText(/Create & Map Field/i));

    // Returned to Do Not Import — never a name-only mapping into an invisible field.
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("Do Not Import"));
    expect(
      Array.from(mappingSelect(container, 3).options).some((o) => o.value.startsWith("custom:")),
    ).toBe(false);

    // And the reason persists on the row after the toast is gone.
    const notice = await screen.findByRole("alert");
    expect(notice.textContent).toBe(CUSTOM_FIELD_MESSAGES.mappingUnavailable);
    expect(toast.error).toHaveBeenCalledWith(CUSTOM_FIELD_MESSAGES.mappingUnavailable);
  });

  it("clears the blocked-field notice once the user maps that column themselves", async () => {
    state.createImpl = () => {
      const e: any = new Error("A custom field named \"Gender\" already exists in this organization.");
      e.code = "23505";
      return Promise.reject(e);
    };
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));

    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    fireEvent.change(await screen.findByDisplayValue("Unrelated Column"), { target: { value: "Gender" } });
    fireEvent.click(screen.getByText(/Create & Map Field/i));
    await screen.findByRole("alert");

    fireEvent.change(mappingSelect(container, 3), { target: { value: "Notes" } });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});

describe("Auto-detection on a later upload", () => {
  const variants: Array<[string, string]> = [
    ["exact", "New Field"],
    ["lowercase", "new field"],
    ["uppercase", "NEW FIELD"],
    ["leading/trailing whitespace", "  New Field  "],
    ["repeated internal whitespace", "New    Field"],
  ];

  it.each(variants)("selects the custom field for a %s header", async (_label, header) => {
    state.customFields.push(cf("cf-x", "New Field"));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith(header));

    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-x"));
  });

  // INVERTED by the Custom-Field Canonicalization build: physical duplicates of one
  // canonical name are ONE logical field and auto-match normally.
  it("auto-matches when two custom fields normalize identically, offering ONE option", async () => {
    state.customFields.push(
      cf("cf-a", "New Field", { createdBy: "u1", createdAt: "2026-08-04T00:00:00Z" }),
      cf("cf-b", "new  field", { createdBy: "u2", createdAt: "2026-08-06T00:00:00Z" }),
    );
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("New Field"));

    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-a"));
    const customOpts = Array.from(mappingSelect(container, 3).options).filter((o) =>
      o.value.startsWith("custom:"),
    );
    expect(customOpts).toHaveLength(1);
  });

  it("auto-matches THREE physical duplicates owned by three different users", async () => {
    state.customFields.push(
      cf("cf-1", "Gender", { createdBy: "admin", createdAt: "2026-08-04T18:31:30Z" }),
      cf("cf-2", "Gender", { createdBy: "agent-1", createdAt: "2026-08-05T16:05:05Z" }),
      cf("cf-3", "Gender", { createdBy: "agent-2", createdAt: "2026-08-05T18:57:41Z" }),
    );
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Gender"));

    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-1"));
    expect(
      Array.from(mappingSelect(container, 3).options).filter((o) => o.value.startsWith("custom:")),
    ).toHaveLength(1);
  });

  it("prefers an agency-wide definition over a personal one as the representative", async () => {
    state.customFields.push(
      cf("cf-personal", "Gender", { createdBy: "u1", createdAt: "2020-01-01T00:00:00Z" }),
      cf("cf-agency", "Gender", { scope: "agency", createdBy: null, createdAt: "2026-09-01T00:00:00Z" }),
    );
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Gender"));

    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-agency"));
  });

  it("does not silently pick a custom field that shadows a built-in name", async () => {
    state.customFields.push(cf("cf-email", "Email"));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Email"));

    await waitFor(() => expect(screen.getByText("Map Your Fields")).toBeTruthy());
    expect(mappingSelect(container, 3).value).toBe("Do Not Import");
  });

  it("keeps built-in auto-detection unchanged", async () => {
    state.customFields.push(cf("cf-x", "New Field"));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("New Field"));

    await waitFor(() => expect(mappingSelect(container, 0).value).toBe("First Name"));
    expect(mappingSelect(container, 1).value).toBe("Last Name");
    expect(mappingSelect(container, 2).value).toBe("Phone");
  });

  it("survives a rerender: a manual selection is not clobbered by re-detection", async () => {
    state.customFields.push(cf("cf-x", "New Field"));
    const { container, rerender } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));

    fireEvent.change(mappingSelect(container, 3), { target: { value: "custom:cf-x" } });
    expect(mappingSelect(container, 3).value).toBe("custom:cf-x");

    rerender(
      <ImportLeadsModal
        open
        renderAsPage
        onClose={vi.fn()}
        existingLeads={[] as any}
        onPersistImportHistory={vi.fn(async () => ({ id: "imp-1" }))}
        onFinalizeImport={vi.fn(async () => ({ status: "completed" }))}
        onCampaignCreated={vi.fn(async () => ({ id: "c-1" }))}
        organizationId="org-1"
        currentUserId={ME}
        agentProfiles={[{ id: ME, firstName: "Admin", lastName: "User" }]}
        viewerRole="Admin"
        assignableAgentIds={[ME]}
        campaigns={[]}
      />,
    );

    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-x"));
  });
});


describe("Reopen/loading race (item 6)", () => {
  // renderAsPage is FALSE here: in page mode the component ignores `open`, so only modal mode
  // reproduces a close/reopen on a PERSISTED component instance — which is the whole point.
  const props = (open: boolean) => ({
    open,
    onClose: vi.fn(),
    existingLeads: [] as any,
    onPersistImportHistory: vi.fn(async () => ({ id: "imp-1" })),
    onFinalizeImport: vi.fn(async () => ({ status: "completed" })),
    onCampaignCreated: vi.fn(async () => ({ id: "c-1" })),
    organizationId: "org-1",
    currentUserId: ME,
    agentProfiles: [{ id: ME, firstName: "Admin", lastName: "User" }],
    viewerRole: "Admin",
    assignableAgentIds: [ME],
    campaigns: [],
  });

  it("waits for THIS opening's custom fields before latching auto-detection", async () => {
    // Opening 1 resolves with NO custom fields.
    const { container, rerender } = render(<ImportLeadsModal {...props(true)} />);
    await waitFor(() => expect(state.getAllCalls).toBe(1));

    // Close, then reopen with the settings request DEFERRED and a field now available.
    rerender(<ImportLeadsModal {...props(false)} />);
    let resolveGetAll!: (v: any[]) => void;
    state.deferredGetAll = new Promise<any[]>((res) => { resolveGetAll = res; });
    rerender(<ImportLeadsModal {...props(true)} />);
    await waitFor(() => expect(state.getAllCalls).toBe(2));

    // Upload BEFORE the second settings request resolves. Without the gate reset,
    // `settingsLoaded` is still true from opening 1, so detection runs against the stale/empty
    // list, latches the header key, and never re-runs.
    await uploadAndMap(container, csvWith("New Field"));
    expect(mappingSelect(container, 3).value).toBe("Do Not Import");

    resolveGetAll([cf("cf-x", "New Field")]);

    // Detection must now run against THIS opening's authoritative list.
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-x"));
  });

  it("does not clobber a manual mapping after the deferred load resolves", async () => {
    let resolveGetAll!: (v: any[]) => void;
    state.deferredGetAll = new Promise<any[]>((res) => { resolveGetAll = res; });
    const { container } = render(<ImportLeadsModal {...props(true)} />);

    await uploadAndMap(container, csvWith("New Field"));
    resolveGetAll([cf("cf-x", "New Field"), cf("cf-y", "Other Field")]);
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-x"));

    fireEvent.change(mappingSelect(container, 3), { target: { value: "custom:cf-y" } });
    expect(mappingSelect(container, 3).value).toBe("custom:cf-y");

    // A rerender must not re-run detection over the manual choice.
    fireEvent.change(mappingSelect(container, 0), { target: { value: "First Name" } });
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-y"));
  });

  it("retains the loaded field list when the wizard is reset without a reload", async () => {
    // Regression guard: clearing activeLeadCustomFields/settingsLoaded inside reset() would leave
    // the "Import Another File" path with an empty list and NO reload, permanently breaking
    // detection. reset() must keep both.
    state.customFields.push(cf("cf-x", "New Field"));
    const { container } = render(<ImportLeadsModal {...props(true)} />);
    await uploadAndMap(container, csvWith("New Field"));
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-x"));
    expect(state.getAllCalls).toBe(1);
  });
});

describe("CSV field refresh", () => {
  it("keeps the selected physical ID, its exact key and leading zeros when sharing changes the representative", async () => {
    state.customFields.push(cf("mine", "Postal code"));
    const { container } = renderModal();
    await uploadAndMap(container, "First Name,Last Name,Phone,Postal code,Ignored\nJane,Doe,5551112222,00701,hello\n");
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:mine"));
    state.customFields.push(cf("shared", "POSTAL CODE", { scope: "agency", createdBy: null }), cf("ignored", "Ignored"));
    fireEvent.click(screen.getByRole("button", { name: "Refresh fields" }));
    await waitFor(() => expect(mappingSelect(container, 3).querySelector('option[value="custom:shared"]')?.textContent).toContain("Agency-wide"));
    expect(mappingSelect(container, 3).value).toBe("custom:mine");
    expect(mappingSelect(container, 4).value).toBe("Do Not Import");
    fireEvent.change(mappingSelect(container, 4), { target: { value: "custom:shared" } });
    expect(continueToReview().disabled).toBe(true);
    fireEvent.change(mappingSelect(container, 4), { target: { value: "Do Not Import" } });
    fireEvent.click(continueToReview());
    const request = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 503 }));
    try {
      fireEvent.click(await screen.findByText(/^Import 1 Leads$/));
      await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
      const body = JSON.parse(String(request.mock.calls[0][1]?.body));
      expect(body.contactData[0].customFields).toEqual({ "Postal code": "00701" });
    } finally {
      request.mockRestore();
    }
  });

  it("offers the built-in Full Name and excludes reserved, inactive and non-Lead definitions from CSV", async () => {
    state.customFields.push(cf("full", "Full Name"), cf("tags", "tags"), cf("policies", "additional_policies"),
      cf("meta", "__agentflow"), cf("inactive", "Dormant", { active: false }), cf("client", "Client only", { appliesTo: ["Clients"] }));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Full Name"));
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("Full Name"));
    expect(Array.from(mappingSelect(container, 3).options).some(o => o.value.startsWith("custom:"))).toBe(false);
    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    fireEvent.change(screen.getByPlaceholderText("Field name"), { target: { value: "additional_policies" } });
    fireEvent.click(screen.getByText("Create & Map Field"));
    expect(await screen.findByText(/uses this name for import metadata/)).toBeTruthy();
    expect(state.createCalls).toHaveLength(0);
  });

  it("holds an unavailable choice for review when a field stops applying to Leads", async () => {
    state.customFields.push(cf("mine", "Hobby"));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Hobby"));
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:mine"));
    state.customFields[0] = cf("mine", "Hobby", { appliesTo: ["Clients"] });
    fireEvent.click(screen.getByRole("button", { name: "Refresh fields" }));
    await screen.findByRole("option", { name: /Unavailable field/ });
    expect(continueToReview().disabled).toBe(true);
    fireEvent.change(mappingSelect(container, 3), { target: { value: "Do Not Import" } });
    expect(continueToReview().disabled).toBe(false);
  });

  it("retries a conflict read without another create or changing existing manual choices", async () => {
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Hobby"));
    fireEvent.change(mappingSelect(container, 3), { target: { value: "Email" } });
    state.createImpl = async () => {
      state.failFieldRead = true;
      throw Object.assign(new Error("already exists in this organization"), { code: "23505" });
    };
    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    fireEvent.click(await screen.findByText("Create & Map Field"));
    expect((await screen.findByRole("alert")).textContent).toContain("check whether it is available");
    expect(mappingSelect(container, 3).value).toBe("Email");
    state.failFieldRead = false;
    state.customFields.push(cf("shared", "Hobby", { scope: "agency", createdBy: null }));
    fireEvent.click(screen.getByRole("button", { name: "Refresh fields" }));
    await waitFor(() => expect(mappingSelect(container, 3).querySelector('option[value="custom:shared"]')).toBeTruthy());
    expect(mappingSelect(container, 3).value).toBe("Email");
    expect(state.createCalls).toHaveLength(1);
  });

  it("requires deliberate selection when the requested type differs from a visible definition", async () => {
    state.customFields.push(cf("existing", "Requested amount", { type: "Number" }));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));
    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    fireEvent.change(await screen.findByDisplayValue("Unrelated Column"), { target: { value: "Requested amount" } });
    fireEvent.click(screen.getByText("Create & Map Field"));
    expect((await screen.findByRole("alert")).textContent).toContain("Number");
    expect(mappingSelect(container, 3).value).toBe("Do Not Import");
    fireEvent.change(mappingSelect(container, 3), { target: { value: "custom:existing" } });
    expect(mappingSelect(container, 3).value).toBe("custom:existing");
    expect(state.createCalls).toHaveLength(0);
  });

  it("drops a late first-agent refresh after a same-agency switch", async () => {
    state.realRole = "Agent";
    state.customFields.push(cf("mine", "Favorite hobby"));
    const { container, rerender } = renderModal({ viewerRole: "Agent" });
    await uploadAndMap(container, csvWith("Favorite hobby"));
    let finish!: (rows: ReturnType<typeof cf>[]) => void;
    state.deferredGetAll = new Promise(resolve => { finish = resolve; });
    fireEvent.click(screen.getByRole("button", { name: "Refresh fields" }));
    state.deferredGetAll = null;
    state.customFields = [cf("second", "Preferred hobby", { createdBy: "second-agent" })];
    rerender(<ImportLeadsModal open renderAsPage onClose={vi.fn()} existingLeads={[]}
      currentUserId="second-agent" viewerRole="Agent" organizationId="org-1"
      onPersistImportHistory={vi.fn()} onFinalizeImport={vi.fn()} />);
    await uploadAndMap(container, csvWith("Preferred hobby"));
    await act(async () => finish([cf("mine", "Favorite hobby")]));
    expect(mappingSelect(container, 3).value).toBe("custom:second");
    expect(mappingSelect(container, 3).querySelector('option[value="custom:mine"]')).toBeNull();
  });
});

describe("Logical collapse keeps the mapping gates correct", () => {
  it("does not block Continue when a REQUIRED field has several physical rows", async () => {
    // The required check used to match by physical id. Only the logical representative is
    // offered as an option, so the other rows could never be "mapped" and Continue stayed
    // disabled forever. It now matches by canonical NAME — which is also what
    // leads.custom_fields is keyed by.
    state.customFields.push(
      cf("cf-1", "Gender", { required: true, createdBy: "u1", createdAt: "2026-08-04T00:00:00Z" }),
      cf("cf-2", "Gender", { required: true, createdBy: "u2", createdAt: "2026-08-05T00:00:00Z" }),
      cf("cf-3", "Gender", { required: true, createdBy: "u3", createdAt: "2026-08-06T00:00:00Z" }),
    );
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Gender"));

    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-1"));
    await waitFor(() =>
      expect(continueToReview().disabled).toBe(false),
    );
  });

  it("still blocks Continue while a required custom field is genuinely unmapped", async () => {
    state.customFields.push(cf("cf-1", "Gender", { required: true }));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));

    await waitFor(() => expect(screen.getByText("Map Your Fields")).toBeTruthy());
    expect(continueToReview().disabled).toBe(true);

    fireEvent.change(mappingSelect(container, 3), { target: { value: "custom:cf-1" } });
    await waitFor(() =>
      expect(continueToReview().disabled).toBe(false),
    );
  });

  it("flags two columns mapped to the SAME logical field as a duplicate mapping", async () => {
    // Before the collapse these were two DIFFERENT option values, so the duplicate check
    // missed them entirely — and both resolved to the canonical name "Gender", silently
    // colliding in the payload with last-write-wins.
    state.customFields.push(
      cf("cf-1", "Gender", { createdBy: "u1", createdAt: "2026-08-04T00:00:00Z" }),
      cf("cf-2", "Gender", { createdBy: "u2", createdAt: "2026-08-05T00:00:00Z" }),
    );
    const { container } = renderModal();
    await uploadAndMap(
      container,
      "First Name,Last Name,Phone,Gender,Sex\nJane,Doe,5551112222,F,F\n",
    );

    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-1"));
    fireEvent.change(mappingSelect(container, 4), { target: { value: "custom:cf-1" } });

    await waitFor(() => expect(screen.getAllByText("Already mapped").length).toBeGreaterThan(0));
    expect(continueToReview().disabled).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------
// Custom-field creation outage fix (2026-09-22): every role creates a PERSONAL field in the page's
// organization; "View As" refuses before any request; an organization/session mismatch and a failed
// INSERT are worded accurately — a create never says "modify" — and never leave a false mapping.
// ---------------------------------------------------------------------------------------------------
describe("CSV custom-field creation — roles, View As and error wording", () => {
  async function openCreatePanel(container: HTMLElement, header: string) {
    await uploadAndMap(container, csvWith(header));
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("Do Not Import"));
    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    await screen.findByDisplayValue(header);
  }

  it.each([
    { label: "Admin", viewerRole: "Admin", viewerIsSuperAdmin: false },
    { label: "Super Admin in the home org", viewerRole: "Admin", viewerIsSuperAdmin: true },
    { label: "Team Leader", viewerRole: "Team Leader", viewerIsSuperAdmin: false },
    { label: "Agent", viewerRole: "Agent", viewerIsSuperAdmin: false },
  ])("$label creates a PERSONAL field in the page organization and maps the column", async ({
    viewerRole,
    viewerIsSuperAdmin,
  }) => {
    const { container } = renderModal({ viewerRole, viewerIsSuperAdmin });
    await openCreatePanel(container, "Hobby Level");

    fireEvent.click(screen.getByText(/Create & Map Field/i));

    await waitFor(() => expect(state.createArgs).toHaveLength(1));
    const [data, organizationId, options] = state.createArgs[0];
    expect(data.name).toBe("Hobby Level");
    expect(organizationId).toBe("org-1");
    // Personal: the CSV path never asks for an agency-wide field.
    expect(options?.orgWide).toBeFalsy();
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-1"));
  });

  it("View As: refuses before any request and leaves the column unmapped", async () => {
    state.impersonating = true;
    const { container } = renderModal();
    await openCreatePanel(container, "New Field");
    const getAllCallsBefore = state.getAllCalls;

    fireEvent.click(screen.getByText(/Create & Map Field/i));

    expect(await screen.findByText(CUSTOM_FIELD_MESSAGES.viewAs)).toBeTruthy();
    expect(toast.error).toHaveBeenCalledWith(CUSTOM_FIELD_MESSAGES.viewAs);
    expect(state.createCalls).toHaveLength(0);
    expect(state.getAllCalls).toBe(getAllCallsBefore);
    expect(mappingSelect(container, 3).value).toBe("Do Not Import");
  });

  it("View As: refuses even when the name matches an existing field (no reuse mapping either)", async () => {
    state.impersonating = true;
    state.customFields.push(cf("cf-x", "Favorite Hobby"));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Unrelated Column"));
    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    const nameInput = await screen.findByDisplayValue("Unrelated Column");
    fireEvent.change(nameInput, { target: { value: "Favorite Hobby" } });

    fireEvent.click(screen.getByText(/Create & Map Field/i));

    expect(await screen.findByText(CUSTOM_FIELD_MESSAGES.viewAs)).toBeTruthy();
    expect(state.createCalls).toHaveLength(0);
    expect(mappingSelect(container, 3).value).toBe("Do Not Import");
  });

  it("organization mismatch: shows the accurate message, maps nothing, and is not the org-wide notice", async () => {
    state.createImpl = () => Promise.reject(new CustomFieldContextError("org_mismatch"));
    const { container } = renderModal();
    await openCreatePanel(container, "New Field");

    fireEvent.click(screen.getByText(/Create & Map Field/i));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(CUSTOM_FIELD_MESSAGES.orgMismatch));
    expect(screen.getByText(CUSTOM_FIELD_MESSAGES.orgMismatch)).toBeTruthy();
    expect(mappingSelect(container, 3).value).toBe("Do Not Import");
    expect(screen.queryByText(/isn't available to your account/i)).toBeNull();
    // Not an organization-wide name conflict, so no refetch was attempted.
    expect(state.getAllCalls).toBe(1);
  });

  it.each([
    [
      "an RLS refusal",
      { code: "42501", message: 'new row violates row-level security policy for table "custom_fields"' },
      CUSTOM_FIELD_MESSAGES.denied.create,
    ],
    [
      "the production privilege defect",
      { code: "42501", message: "permission denied for function custom_field_norm" },
      CUSTOM_FIELD_MESSAGES.privilegeDefect.create,
    ],
  ])("a create failed by %s is worded as a create — never 'modify' — and maps nothing", async (
    _label,
    databaseError,
    expected,
  ) => {
    state.createImpl = () => Promise.reject(translateCustomFieldError(databaseError, "create"));
    const { container } = renderModal();
    await openCreatePanel(container, "New Field");

    fireEvent.click(screen.getByText(/Create & Map Field/i));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expected));
    expect(screen.getByText(expected)).toBeTruthy();
    expect(screen.queryByText(/modify this custom field/i)).toBeNull();
    expect(mappingSelect(container, 3).value).toBe("Do Not Import");
  });
});

describe("Standard lead fields (Address, City, ZIP Code) behind the mapping v2 flag", () => {
  async function createFor(container: HTMLElement, header: string) {
    await uploadAndMap(container, csvWith(header));
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("Do Not Import"));
    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    await screen.findByDisplayValue(header);
    fireEvent.click(screen.getByText(/Create & Map Field/i));
  }

  it("flag off: \"City\" is created as a personal field exactly as before", async () => {
    const { container } = renderModal();
    await createFor(container, "City");
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-1"));
    expect(state.createCalls.map((c) => c.name)).toEqual(["City"]);
    expect(state.rpcCalls.filter(([fn]) => fn === "provision_standard_lead_fields")).toHaveLength(0);
  });

  it("flag on, Agent: never creates a personal copy; the column stays unmapped with a notice", async () => {
    vi.stubEnv("VITE_GOOGLE_SHEETS_MAPPING_V2", "true");
    state.realRole = "Agent";
    const { container } = renderModal({ viewerRole: "Agent" });
    await createFor(container, "City");
    await waitFor(() => expect(screen.getByText(/City is a standard field shared by your agency\. Ask an Admin/)).toBeTruthy());
    expect(state.createCalls).toHaveLength(0);
    expect(state.rpcCalls.filter(([fn]) => fn === "provision_standard_lead_fields")).toHaveLength(0);
    expect(mappingSelect(container, 3).value).toBe("Do Not Import");
  });

  it("flag on, Admin: adds the agency-wide field through the idempotent provisioning and maps it", async () => {
    vi.stubEnv("VITE_GOOGLE_SHEETS_MAPPING_V2", "true");
    state.provisionAdds = [cf("cf-city", "City", { scope: "agency", createdBy: null })];
    const { container } = renderModal();
    await createFor(container, "City");
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-city"));
    expect(state.rpcCalls).toContainEqual(["provision_standard_lead_fields", { p_dry_run: false }]);
    expect(state.createCalls).toHaveLength(0);
  });

  it("flag on, Admin: a standard name held only as someone's personal field fails closed with guidance", async () => {
    vi.stubEnv("VITE_GOOGLE_SHEETS_MAPPING_V2", "true");
    const { container } = renderModal();
    await createFor(container, "ZIP Code");
    await waitFor(() => expect(screen.getByText(CUSTOM_FIELD_MESSAGES.mappingUnavailable)).toBeTruthy());
    expect(state.createCalls).toHaveLength(0);
    expect(mappingSelect(container, 3).value).toBe("Do Not Import");
  });

  it("flag on: a visible \"Zip Code\" field is reused, never re-provisioned", async () => {
    vi.stubEnv("VITE_GOOGLE_SHEETS_MAPPING_V2", "true");
    state.customFields.push(cf("cf-zip", "Zip Code"));
    const { container } = renderModal();
    await uploadAndMap(container, csvWith("Postal"));
    fireEvent.change(mappingSelect(container, 3), { target: { value: "__create_new__" } });
    fireEvent.change(await screen.findByDisplayValue("Postal"), { target: { value: "zip code" } });
    fireEvent.click(screen.getByText(/Create & Map Field/i));
    await waitFor(() => expect(mappingSelect(container, 3).value).toBe("custom:cf-zip"));
    expect(state.createCalls).toHaveLength(0);
    expect(state.rpcCalls.filter(([fn]) => fn === "provision_standard_lead_fields")).toHaveLength(0);
  });
});
