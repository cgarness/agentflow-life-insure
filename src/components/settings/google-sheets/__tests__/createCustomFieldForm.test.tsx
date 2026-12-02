import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import type { CatalogField } from "@/lib/google-sheets/schema";
import CreateCustomFieldForm from "../CreateCustomFieldForm";

const create = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase-settings", () => ({ customFieldsSupabaseApi: { create } }));

const personal: CatalogField = { id: "agent-field", name: "Region", type: "Text", created_by: "agent", created_at: null };
const shared: CatalogField = { ...personal, id: "shared-field", created_by: null };
const conflict = { code: "23505", orgWideNameConflict: true };
const viewer = { id: "agent", organizationId: "agency", isImpersonating: false, canManageAgency: false };
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Create field" }));

function setup(overrides: Partial<ComponentProps<typeof CreateCustomFieldForm>> = {}) {
  const onMapped = vi.fn();
  const refreshCatalog = vi.fn<() => Promise<CatalogField[] | null>>().mockResolvedValue([]);
  const props = { suggestedName: "Region", fields: [], viewer, refreshCatalog, onMapped, onCancel: vi.fn(), ...overrides };
  const view = render(<CreateCustomFieldForm {...props} />);
  return { ...view, onMapped, refreshCatalog, props };
}

beforeEach(() => { create.mockReset(); });
afterEach(cleanup);

describe("resolving a sheet column's custom field", () => {
  it("retries only the read after a successful create and requires that exact ID to be visible", async () => {
    create.mockResolvedValue(personal);
    const { refreshCatalog, onMapped } = setup();
    refreshCatalog.mockResolvedValueOnce(null).mockResolvedValueOnce([shared]).mockResolvedValueOnce([personal]);
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("was created. Couldn't refresh");
    fireEvent.click(screen.getByRole("button", { name: "Refresh fields" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("was created, but this field is unavailable"));
    expect(onMapped).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Refresh fields" }));
    await waitFor(() => expect(onMapped).toHaveBeenCalledWith("custom:agent-field", expect.stringContaining("Text"), [personal]));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("keeps a hidden conflict unmapped and selects the visible representative when an Admin later shares it", async () => {
    create.mockRejectedValue(conflict);
    const { refreshCatalog, onMapped } = setup();
    refreshCatalog.mockResolvedValueOnce([]).mockResolvedValueOnce([personal, shared]);
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("isn’t available for Lead mapping");
    expect(onMapped).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Refresh fields" }));
    await waitFor(() => expect(onMapped).toHaveBeenCalledWith("custom:shared-field", expect.stringContaining("Agency-wide"), [personal, shared]));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("requires a deliberate picker choice when the requested type differs", async () => {
    const numberRow: CatalogField = { ...personal, type: "Number" };
    const { refreshCatalog, onMapped } = setup({ fields: [numberRow] });
    refreshCatalog.mockResolvedValue([numberRow]);
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("has type Number");
    expect(create).not.toHaveBeenCalled();
    expect(onMapped).not.toHaveBeenCalled();
  });

  it.each(["Tags", "additional_policies", "__agentflow", "Assigned Agent"])("cannot create or map unavailable name %s", async (suggestedName) => {
    const { onMapped, refreshCatalog } = setup({ suggestedName });
    submit();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(onMapped).not.toHaveBeenCalled();
    expect(refreshCatalog).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("discards a late lookup after the source owner's form closes", async () => {
    let finish!: (rows: CatalogField[]) => void;
    const { refreshCatalog, onMapped, unmount } = setup({ fields: [personal] });
    refreshCatalog.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    submit();
    expect(refreshCatalog).toHaveBeenCalled();
    unmount();
    await act(async () => { finish([personal]); });
    expect(onMapped).not.toHaveBeenCalled();
  });
});
