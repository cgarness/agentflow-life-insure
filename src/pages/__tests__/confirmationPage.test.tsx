/** The confirmation route displays status only. Direct visits and malformed
 * state never imply signup, sending or delivery. Exercise real router links. */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

import ConfirmationPage from "@/pages/ConfirmationPage";

const EMAIL = "agent@agency.com";

/** Renders the real page through a real route; `entry` controls location state. */
const renderConfirmation = (state: unknown = { email: EMAIL, delivery: "accepted" }) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: "/confirmation", state }]}>
      <Routes>
        <Route path="/confirmation" element={<ConfirmationPage />} />
        <Route path="/login" element={<h1>Sign in screen</h1>} />
      </Routes>
    </MemoryRouter>,
  );

const heading = () => screen.getByRole("heading", { level: 1 });
const backToLogin = () => screen.getByRole("link", { name: /back to login/i });

describe("ConfirmationPage (/confirmation)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the verify-your-email heading", () => {
    renderConfirmation();
    expect(heading()).toHaveTextContent("Verify your email");
  });

  it("describes the request without promising inbox delivery", () => {
    renderConfirmation();

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/requested a verification email for agent@agency\.com/i);
    expect(status).toHaveTextContent(/open the link to activate/i);
    expect(status).not.toHaveTextContent(/delivered|we[’']ve sent/i);
    expect(status).toHaveAttribute("aria-live", "polite");
  });

  it("shows the address provided by signup", () => {
    renderConfirmation({ email: "grace.hopper+tag@navy.mil", delivery: "accepted" });
    expect(screen.getByText("grace.hopper+tag@navy.mil")).toBeInTheDocument();
    expect(screen.queryByText(EMAIL)).not.toBeInTheDocument();
  });

  it("distinguishes an unconfirmed message from an account failure", () => {
    renderConfirmation({ email: EMAIL, delivery: "unconfirmed" });
    expect(screen.getByRole("status")).toHaveTextContent(/account was created, but we couldn’t confirm/i);
    expect(screen.getByText(EMAIL)).toBeInTheDocument();
    expect(screen.queryByText(/requested a verification/i)).not.toBeInTheDocument();
  });

  it("does not assume account creation if the result was lost", () => {
    renderConfirmation({ email: EMAIL, delivery: "unknown" });
    expect(heading()).toHaveTextContent(/couldn’t confirm your signup/i);
    expect(screen.getByRole("status")).not.toHaveTextContent(/account was created|requested a verification|sent/i);
  });

  it.each(["unconfirmed", "unknown"])("gives safe next steps for %s", (delivery) => {
    renderConfirmation({ email: EMAIL, delivery });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/inbox and spam folder/i);
    expect(status).toHaveTextContent(/contact your agency administrator/i);
    expect(status).toHaveTextContent(/don’t sign up again/i);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(backToLogin()).toHaveAttribute("href", "/login");
  });

  it.each([
    ["direct visit", null],
    ["legacy state", { email: EMAIL }],
    ["empty address", { email: "", delivery: "accepted" }],
    ["invalid address", { email: "secret", delivery: "accepted" }],
    ["object address", { email: { token: "secret" }, delivery: "accepted" }],
    ["missing email", { delivery: "accepted" }],
    ["unexpected data", { email: EMAIL, delivery: "accepted", token: "secret" }],
    ["invalid status", { email: EMAIL, delivery: true }],
  ])("stays neutral for %s", (_name, state) => {
    renderConfirmation(state);
    expect(heading()).toHaveTextContent("Verify your email");
    expect(screen.getByRole("status")).toHaveTextContent(/if you received a verification email/i);
    expect(screen.getByRole("status")).not.toHaveTextContent(/secret|account was created|sent|requested/i);
    expect(screen.queryByText(EMAIL)).not.toBeInTheDocument();
  });

  it("keeps the spam-folder guidance", () => {
    renderConfirmation();
    expect(screen.getByText(/check your spam folder/i)).toBeInTheDocument();
  });

  it("points 'Back to login' at /login as a link, not a button", () => {
    renderConfirmation();

    expect(backToLogin()).toHaveAttribute("href", "/login");
    // `asChild` must collapse the primary button into the anchor.
    expect(screen.queryByRole("button", { name: /back to login/i })).not.toBeInTheDocument();
  });

  it("actually routes to /login when 'Back to login' is clicked", () => {
    renderConfirmation();

    fireEvent.click(backToLogin());

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sign in screen");
    expect(screen.queryByText(EMAIL)).not.toBeInTheDocument();
  });

  it("exposes no form controls — this screen only waits for the emailed link", () => {
    renderConfirmation();

    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});
