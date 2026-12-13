/**
 * P0 SECURITY REGRESSION — the browser must never send signup authority.
 *
 * `create-user` derives organization, role, upline, licensed states and
 * commission entirely server-side from the invitation. Those fields used to be supplied by the browser,
 * which made `create-user` an anonymous cross-tenant privilege-escalation
 * primitive: anyone could POST `role: "Admin"` with an existing
 * `organization_id` and land as an Admin inside that tenant, because
 * `profiles.role`/`organization_id` are projected into
 * `auth.users.raw_app_meta_data` and into JWT claims that gate hundreds of
 * RLS policies.
 *
 * These tests assert on the ACTUAL invoke payload, so re-adding any authority
 * field to the client fails here rather than in production.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";

// Hoisted so the vi.mock factory (which is lifted to the top of the file) can
// reference it without a TDZ error.
const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
      resetPasswordForEmail: vi.fn(),
      updateUser: vi.fn(),
      refreshSession: vi.fn(),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
      update: vi.fn().mockReturnThis(),
    })),
    functions: { invoke },
  },
}));

import { AuthProvider, useAuth } from "@/contexts/AuthContext";

type Signup = ReturnType<typeof useAuth>["signup"];
const created = { success: true, user_id: "7d4e4486-0052-4a04-9057-342cf476751a" };
const runSignup = async (args: Parameters<Signup> = ["invite@example.com", "Sup3rSecret!", "Sam", "Lee", "token"]) => {
  const { result, unmount } = renderHook(useAuth, { wrapper: AuthProvider });
  let outcome: Awaited<ReturnType<Signup>>;
  await act(async () => { outcome = await result.current.signup(...args); });
  unmount();
  expect(invoke).toHaveBeenCalledTimes(1);
  const [fnName, options] = invoke.mock.calls[0];
  return { fnName, body: (options as { body: Record<string, unknown> }).body, outcome };
};

/** Every field that must never originate in the browser. */
const FORBIDDEN_AUTHORITY_FIELDS = [
  "organization_id",
  "organizationId",
  "role",
  "upline_id",
  "uplineId",
  "licensed_states",
  "licensedStates",
  "commission_level",
  "commissionLevel",
  "is_super_admin",
  "isSuperAdmin",
  "platform_role",
];

describe("AuthContext.signup — P0 authority contract", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue({ data: { ...created, email_sent: true }, error: null });
  });

  it("invokes create-user and sends no authority field (self-serve)", async () => {
    const { fnName, body } = await runSignup([
      "founder@example.com",
      "Sup3rSecret!",
      "Dana",
      "Reed",
    ]);

    expect(fnName).toBe("create-user");
    for (const field of FORBIDDEN_AUTHORITY_FIELDS) {
      expect(body).not.toHaveProperty(field);
    }
  });

  it("sends exactly the identity fields the server needs", async () => {
    const { body } = await runSignup([
      "founder@example.com",
      "Sup3rSecret!",
      "Dana",
      "Reed",
    ]);

    expect(Object.keys(body).sort()).toEqual(
      ["email", "first_name", "invite_token", "last_name", "password", "signup_source"].sort(),
    );
    expect(body.signup_source).toBe("self_serve");
    expect(body.invite_token).toBeNull();
  });

  it("forwards the invitation token and marks the source as invite", async () => {
    const { body } = await runSignup([
      "invited@example.com",
      "Sup3rSecret!",
      "Sam",
      "Lee",
      "6f1c9b7e-0000-4000-8000-000000000001",
    ]);

    expect(body.invite_token).toBe("6f1c9b7e-0000-4000-8000-000000000001");
    expect(body.signup_source).toBe("invite");
    // The token is the ONLY thing that may imply organization or role.
    for (const field of FORBIDDEN_AUTHORITY_FIELDS) {
      expect(body).not.toHaveProperty(field);
    }
  });

  it("never calls create-organization from the browser", async () => {
    await runSignup(["founder@example.com", "Sup3rSecret!", "Dana", "Reed"]);
    const invoked = invoke.mock.calls.map((c) => c[0]);
    expect(invoked).not.toContain("create-organization");
  });

  it.each([
    ["provider acknowledged", { ...created, email_sent: true }, "accepted"],
    ["provider refused", { ...created, email_sent: false }, "unconfirmed"],
    ["delivery missing", created, "unconfirmed"],
    ["malformed delivery", { ...created, email_sent: "true" }, "unconfirmed"],
    ["missing account", { success: true, email_sent: true }, "unknown"],
    ["missing response", null, "unknown"],
    ["non-boolean success", { ...created, success: "true", email_sent: true }, "unknown"],
    ["contradiction", { ...created, email_sent: true, outcome: "unknown" }, "unknown"],
    ["unknown failure", { success: false, error: "raw backend data" }, "unknown"],
    ["definitive refusal", { success: false, outcome: "not_created", error: "Could not complete signup. Please try again." }, "retryable"],
    ["legacy v79 refusal", { success: false, error: "Could not complete signup. Please try again." }, "unknown"],
    ["inconsistent refusal", { success: false, outcome: "not_created", error: "unknown" }, "unknown"],
    ["uncertain creation", { success: false, error: "Could not complete signup. Please try again.", outcome: "unknown" }, "unknown"],
  ])("maps %s to a safe display result only", async (_name, data, expected) => {
    invoke.mockResolvedValueOnce({ data, error: null });
    expect((await runSignup()).outcome).toBe(expected);
  });

  it.each([
    [403, "invitation-required"],
    [400, "invalid-invitation"],
    [409, "unknown"],
    [500, "unknown"],
    [undefined, "unknown"],
  ])("handles function error %s without exposing details", async (status, expected) => {
    invoke.mockResolvedValueOnce({
      data: { ...created, email_sent: true },
      error: { context: { status }, message: "private backend message" },
    });
    expect((await runSignup()).outcome).toBe(expected);
  });

  it("never retries a request whose response was lost", async () => {
    invoke.mockRejectedValueOnce(new Error("private network error"));
    expect((await runSignup()).outcome).toBe("unknown");
  });
});
