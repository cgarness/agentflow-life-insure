import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ContactPage from "@/pages/ContactPage";

vi.mock("@/components/marketing/MarketingFooter", () => ({ default: () => null }));

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

it("explains agency access without collecting inquiries or promising delivery", () => {
  const { container } = render(<MemoryRouter initialEntries={["/contact"]}><ContactPage /></MemoryRouter>);
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  expect(container.querySelector("form")).toBeNull();
  expect(screen.getByRole("heading", { name: /invitation/i })).toBeVisible();
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  expect(screen.queryByText(/business day|we.ll be in touch|free trial/i)).toBeNull();
});
