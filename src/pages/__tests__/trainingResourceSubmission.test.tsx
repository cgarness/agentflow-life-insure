import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import Training from "../Training";

const { mutate } = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ profile: { role: "Agent" } }) }));
vi.mock("@/components/PermissionGate", () => ({
  PermissionGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/hooks/useTraining", () => ({
  useTraining: () => ({
    categories: [{ id: "training-1", name: "Sales Training" }],
    resources: [],
    addResource: { mutate },
  }),
}));

describe("Training resource handoff", () => {
  beforeEach(() => {
    mutate.mockClear();
    render(<Training />);
    fireEvent.click(screen.getByRole("button", { name: "Add Resource" }));
    fireEvent.change(screen.getByLabelText("Resource Title"), { target: { value: "Opening calls" } });
  });

  it("passes the selected file separately from the training resource", () => {
    const file = new File(["sample"], "opening.mp4", { type: "video/mp4" });
    fireEvent.change(screen.getByLabelText("File Attachment"), { target: { files: [file] } });
    fireEvent.submit(screen.getByRole("button", { name: "Save Resource" }).closest("form")!);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({
      resource: expect.objectContaining({ title: "Opening calls", category_id: "training-1", type: "video" }),
      file,
    });
    expect(mutate.mock.calls[0][0].file).toBe(file);
  });

  it("passes the normalized link without an upload", () => {
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Link URL" }), { button: 0 });
    fireEvent.change(screen.getByLabelText("Video URL"), { target: { value: "training.invalid/opening" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Resource" }));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({
      resource: expect.objectContaining({ title: "Opening calls", content_url: "https://training.invalid/opening" }),
      file: undefined,
    });
  });
});
