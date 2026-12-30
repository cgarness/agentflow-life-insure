import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import AgencyGroupSettings from "../AgencyGroupSettings";

const lab = vi.hoisted(() => ({
  org: "Cedar", actor: "one", leader: "Harbor", active: true, invited: false,
  membership: vi.fn(), resources: vi.fn(), sign: vi.fn(), toast: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({
  user: { id: lab.actor }, profile: { id: lab.actor, role: "Admin", organization_id: lab.org },
}) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: lab.toast }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from(table: string) {
    const filters: Record<string, unknown> = {};
    const builder = {
      select: () => builder,
      eq: (key: string, value: unknown) => { filters[key] = value; return builder; },
      in: (key: string, values: string[]) => { filters[key] = values; return builder; },
      abortSignal: () => builder, // Deliver late replies even after cancellation.
      order: () => builder,
      maybeSingle: async () => {
        if (table === "agency_group_members") return lab.membership(filters);
        if (table === "agency_groups") return { data: { id: "group", name: "Training", master_organization_id: lab.leader } };
        if (table === "organizations") return { data: { name: lab.leader } };
        throw Error("Unexpected query");
      },
      then: (resolve: (value: unknown) => void) => {
        if (table === "agency_group_members") resolve({ data: [] });
        else if (table === "agency_group_resources") resolve(lab.resources(filters));
        else throw Error("Unexpected list");
      },
    };
    return builder;
  },
  storage: { from: (bucket: string) => ({
    createSignedUrl: (file: string, ttl: number) => lab.sign(bucket, file, ttl),
  }) },
} }));

const file = { id: "resource", title: "Coaching guide", agency_group_id: "group", file_url: "group/guide.pdf" };
const signed = { data: { signedUrl: "https://files.example.invalid/training" } };
const membership = () => ({ data: lab.active || lab.invited ? {
  id: "membership", agency_group_id: "group", organization_id: lab.org, role: "member",
  status: lab.invited ? "invited" : "active",
} : null });
function delayed<T>(value: T) {
  let finish!: (value: T) => void;
  const promise = new Promise<T>(resolve => { finish = resolve; });
  return { promise, resolve: () => finish(value) };
}
function shown() {
  expect(screen.getByText(file.title)).toBeVisible();
  expect(screen.getByText("Training")).toBeVisible();
}
function gone() {
  expect(screen.queryByText(file.title)).not.toBeInTheDocument();
  expect(screen.queryByText("Training")).not.toBeInTheDocument();
}
async function mount() {
  const result = render(<AgencyGroupSettings />);
  await act(async () => {});
  return result;
}
async function event(name: string) {
  await act(async () => { (name === "visibilitychange" ? document : window).dispatchEvent(new Event(name)); });
}
async function click() {
  await act(async () => { fireEvent.click(screen.getByText(file.title)); });
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, "open").mockReturnValue(null);
  Object.assign(lab, { org: "Cedar", actor: "one", leader: "Harbor", active: true, invited: false });
  lab.membership.mockReset().mockImplementation(membership);
  lab.resources.mockReset().mockReturnValue({ data: [file] });
  lab.sign.mockReset().mockResolvedValue(signed);
  lab.toast.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Agency Group membership changes", () => {
  it.each(["Cedar", "Harbor"])("expires the open %s group while retaining the leader's home view", async org => {
    lab.org = org;
    lab.leader = org === "Cedar" ? "Harbor" : "Cedar";
    const page = await mount();
    shown();
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(lab.resources).toHaveBeenCalledTimes(1);
    lab.active = false;
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    gone();
    expect(screen.getByText("Create an Agency Group")).toBeVisible();
    lab.org = lab.leader;
    lab.active = true;
    await act(async () => page.rerender(<AgencyGroupSettings />));
    shown();
    expect(screen.getByText("Upload")).toBeVisible();
    await click();
    expect(lab.membership).toHaveBeenLastCalledWith({ organization_id: lab.leader, agency_group_id: "group", status: "active" });
    expect(lab.sign).toHaveBeenCalledWith("agency-group-resources", file.file_url, 60);
    expect(window.open).toHaveBeenCalledWith(signed.data.signedUrl, "_blank", "noopener,noreferrer");
  });

  it("masks the open page on blur, waits for access on return and clears an expired membership", async () => {
    await mount();
    await event("blur");
    expect(screen.getByText(file.title)).not.toBeVisible();
    lab.active = false;
    const pending = delayed(membership());
    lab.membership.mockReturnValueOnce(pending.promise);
    await event("focus");
    expect(screen.getByText(file.title)).not.toBeVisible();
    await act(async () => pending.resolve());
    gone();
  });

  it("invalidates a delayed file list on account change and never restores the previous account", async () => {
    const pending = delayed({ data: [file] });
    lab.resources.mockReturnValueOnce(pending.promise);
    const page = await mount();
    lab.actor = "two";
    lab.active = false;
    await act(async () => page.rerender(<AgencyGroupSettings />));
    lab.active = true;
    await act(async () => pending.resolve());
    gone();
  });

  it("rechecks membership before displaying a delayed file list", async () => {
    const pending = delayed({ data: [file] });
    lab.resources.mockReturnValueOnce(pending.promise);
    await mount();
    lab.active = false;
    await act(async () => pending.resolve());
    gone();
  });

  it("ignores an old membership response after going offline and reconnecting", async () => {
    await mount();
    const pending = delayed(membership());
    lab.membership.mockReturnValueOnce(pending.promise);
    await event("focus");
    await event("offline");
    gone();
    lab.active = false;
    await event("online");
    await act(async () => pending.resolve());
    gone();
    expect(screen.getByText("Create an Agency Group")).toBeVisible();
  });

  it("keeps an unsent leader invitation through a tab switch and refreshes the file list", async () => {
    lab.leader = lab.org;
    await mount();
    const field = screen.getByPlaceholderText("admin@theiragency.com");
    fireEvent.change(field, { target: { value: "test@example.invalid" } });
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    await event("visibilitychange");
    expect(field).not.toBeVisible();
    lab.resources.mockReturnValue({ data: [] });
    hidden.mockReturnValue(false);
    await event("visibilitychange");
    expect(screen.queryByText(file.title)).not.toBeInTheDocument();
    expect(field).toHaveValue("test@example.invalid");
    expect(field).toBeVisible();
  });

  it("keeps a pending invitation separate from active member resources", async () => {
    lab.active = false;
    lab.invited = true;
    await mount();
    expect(screen.getByText("Pending Invitation")).toBeVisible();
    expect(lab.resources).not.toHaveBeenCalled();
    gone();
  });

  it("expires a stalled check, then retries without reusing late results", async () => {
    await mount();
    const pending = delayed(membership());
    lab.membership.mockReturnValueOnce(pending.promise);
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    gone();
    expect(screen.getByText(/check your connection/i)).toBeVisible();
    lab.active = false;
    await act(async () => fireEvent.click(screen.getByText("Retry")));
    await act(async () => pending.resolve());
    gone();
  });

  it("refuses a link and clears stale names when membership ends before a click", async () => {
    await mount();
    lab.active = false;
    await click();
    gone();
    expect(lab.sign).not.toHaveBeenCalled();
    expect(window.open).not.toHaveBeenCalled();
  });

  it.each(["removal", "offline", "unmount"])("rejects a late signed link after %s", async change => {
    const page = await mount();
    const pending = delayed(signed);
    lab.sign.mockReturnValueOnce(pending.promise);
    await click();
    expect(lab.sign).toHaveBeenCalledTimes(1);
    if (change === "unmount") page.unmount();
    if (change === "offline") await event("offline");
    if (change === "removal") lab.active = false;
    await act(async () => pending.resolve());
    gone();
    expect(window.open).not.toHaveBeenCalled();
  });

  it("rechecks membership after a storage denial and clears the group when it ended", async () => {
    await mount();
    lab.sign.mockImplementationOnce(() => {
      lab.active = false;
      return { data: null, error: { status: 403, statusCode: "AccessDenied" } };
    });
    await click();
    gone();
    expect(screen.getByText("Create an Agency Group")).toBeVisible();
    expect(window.open).not.toHaveBeenCalled();
  });

  it("clears a denied poll and retries only against the current membership", async () => {
    await mount();
    lab.membership.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    gone();
    expect(screen.getByText(/access to this group/i)).toBeVisible();
    await act(async () => { fireEvent.click(screen.getByText("Retry")); });
    shown();
  });

  it("distinguishes a temporary storage failure from a denial and discards delayed membership", async () => {
    await mount();
    lab.sign.mockRejectedValueOnce(new Error("Unavailable"));
    await click();
    shown();
    expect(lab.toast).toHaveBeenCalledWith(expect.objectContaining({ title: expect.stringMatching(/retry/i) }));
    const pending = delayed(membership());
    lab.membership.mockReturnValueOnce(pending.promise);
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    lab.sign.mockResolvedValueOnce({ data: null, error: { statusCode: "403" } });
    await click();
    await act(async () => pending.resolve());
    gone();
    expect(screen.getByText(/access to this group/i)).toBeVisible();
    expect(window.open).not.toHaveBeenCalled();
  });
});
