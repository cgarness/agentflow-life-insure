import { z } from "zod";
import { loadPerformanceSummary, loadPerformanceDetails } from "@/lib/performanceSummary";
import { formatTalkTime } from "@/components/leaderboard/leaderboardTypes";

import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { User, UserProfile, UserRole, UserStatus } from "@/lib/types";
import { appointmentSetterOrExpression } from "@/lib/appointmentAttribution";

export const agencyDetailsSchema = z.object({
  name: z.string().trim().min(1, "Enter an agency name").max(120),
  slug: z.string().trim().toLowerCase().max(80).regex(/^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use letters, numbers and single hyphens"),
}).superRefine(({ name, slug }, ctx) => {
  const chosen = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!chosen || chosen.length > 80 || ["admin","api","auth","www","super-admin","login","signup","control-center","accept-invite"].includes(chosen)) {
    ctx.addIssue({ code: "custom", path: ["slug"], message: "Choose a different URL slug" });
  }
});
export const firstAdminSchema = z.object({
  firstName: z.string().trim().min(1, "Enter the Admin’s first name").max(80),
  lastName: z.string().trim().max(80),
  email: z.string().trim().email("Enter a valid email address").max(254).toLowerCase(),
});
export type AgencyDetails = z.infer<typeof agencyDetailsSchema> & z.infer<typeof firstAdminSchema>;
const committedAgency = z.object({
  state: z.literal("committed"), created: z.boolean(), organization_id: z.string().uuid(), invitation_id: z.string().uuid(),
  invitation_status: z.enum(["pending", "accepted", "unavailable"]),
  delivery: z.enum(["unsent", "sending", "accepted", "declined", "unknown"]), attempt: z.number().int().min(0).max(3),
});
const resolvedAgency = z.discriminatedUnion("state", [committedAgency, z.object({ state: z.literal("closed") })]);
export type AgencyReceipt = z.infer<typeof committedAgency>;
export class AgencySaveRefused extends Error {}

export async function saveFirstAgency(request: string, revision: number, details: AgencyDetails): Promise<AgencyReceipt> {
  const { data, error } = await supabase.rpc("provision_first_agency_admin", {
    p_request_id: request, p_revision: revision, p_name: details.name, p_slug: details.slug,
    p_first_name: details.firstName, p_last_name: details.lastName, p_email: details.email,
  });
  if (error && ["22023","23505","42501","23514","P0001"].includes(error.code)) {
    throw new AgencySaveRefused(error.code === "42501" ? "Access changed. Reopen the wizard in your own session."
      : error.code === "23505" ? "The agency slug or Admin email is unavailable." : "Could not save. Review the agency and Admin details.");
  }
  if (error) throw new Error("Check the saved request");
  return committedAgency.parse(data);
}
export async function checkFirstAgency(request: string, revision: number) {
  const { data, error } = await supabase.rpc("resolve_first_agency_admin", { p_request_id: request, p_revision: revision });
  if (error) throw new Error("Request status unavailable");
  return resolvedAgency.parse(data);
}

const pendingInvitation = z.object({
  id: z.string().uuid(), first_name: z.string().nullable(), last_name: z.string().nullable(), email: z.string(),
  role: z.enum(["Agent", "Team Leader", "Admin"]), status: z.enum(["Pending", "Expired"]),
  created_at: z.string(), expires_at: z.string().nullable(), can_copy: z.boolean(), can_resend: z.boolean(),
  can_revoke: z.boolean(), send_version: z.number().int().nonnegative(), delivery_held: z.boolean(),
  last_delivery: z.enum(["accepted", "declined", "sending", "unknown"]).nullable(),
});
export type PendingInvitation = z.infer<typeof pendingInvitation>;
const mailResult = z.object({ invitation_id: z.string().uuid(), delivery: z.enum(["accepted", "declined", "sending", "unknown", "held"]) });
const copyResult = z.object({ invitation_id: z.string().uuid(), link: z.string().url() });

// Scope is a UI consistency check. Auth and the database enforce the signed identity and live permissions.
export function invitationSessionScope(actor: string | undefined, organization: string | null | undefined, bearer: string | undefined) {
  if (!actor || !organization || !bearer) return "";
  try {
    const payload = JSON.parse(atob(bearer.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (payload.sub !== actor || payload.org_id !== organization || payload.app_metadata?.organization_id !== organization ||
        !z.string().uuid().safeParse(payload.session_id).success) return "";
    return [actor, organization, payload.session_id].join(".");
  } catch { return ""; }
}

async function invitationCommand<Result extends z.ZodTypeAny>(scope: string, body: Record<string, unknown>, schema: Result): Promise<z.infer<Result>> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!scope || !session || invitationSessionScope(session.user.id, session.user.app_metadata.organization_id, session.access_token) !== scope) {
    throw new Error("Invitation access changed. Reopen your own agency session.");
  }
  const { data, error } = await supabase.functions.invoke("invite-user", {
    body, headers: { Authorization: "Bearer " + session.access_token },
  });
  if (error || data?.success !== true) {
    const status = (error as { context?: Response } | null)?.context?.status;
    throw new Error(status === 401 || status === 403 ? "Invitation access changed. Reopen your own agency session."
      : status === 404 ? "Invitation unavailable." : status === 409 ? "Review the invitation details and refresh Pending Invites."
      : "Check Pending Invites before trying again.");
  }
  return schema.parse(data);
}

// Persist only a digest and an opaque operation ID, including across a page reload.
const fallbackRequests = new Map<string, string>();
export async function invitationRequestId(scope: string, details: unknown) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(details)));
  const digest = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
  const key = "agentflow.team-invitation." + scope;
  let previous = fallbackRequests.get(key);
  try { previous = sessionStorage.getItem(key) ?? previous; } catch { /* Private browsing. */ }
  if (previous?.startsWith(digest + ":")) return previous.slice(digest.length + 1);
  const id = crypto.randomUUID();
  const saved = digest + ":" + id;
  fallbackRequests.set(key, saved);
  try { sessionStorage.setItem(key, saved); } catch { /* Keep the same ID in this tab. */ }
  return id;
}
export function clearInvitationRequest(scope: string) {
  const key = "agentflow.team-invitation." + scope;
  fallbackRequests.delete(key);
  try { sessionStorage.removeItem(key); } catch { /* In-memory state is already clear. */ }
}

type InviteDetails = { firstName: string; lastName: string; email: string; role: UserRole;
  uplineId?: string | null; licensedStates: { state: string; licenseNumber: string }[]; commissionLevel: string };
export const invitationManagement = {
  list: async (scope: string, revision: number) => (await invitationCommand(scope, { action: "list", revision }, z.object({ rows: z.array(pendingInvitation) }))).rows,
  issueCopy: (scope: string, revision: number, operation_id: string, details: InviteDetails) =>
    invitationCommand(scope, { action: "issue-copy", revision, operation_id, details }, copyResult),
  issueSend: (scope: string, revision: number, operation_id: string, details: InviteDetails) =>
    invitationCommand(scope, { action: "issue-send", revision, operation_id, details }, mailResult),
  copy: (scope: string, revision: number, invitation_id: string) => invitationCommand(scope, { action: "copy", revision, invitation_id }, copyResult),
  resend: (scope: string, revision: number, invitation_id: string, operation_id: string, expected: number) =>
    invitationCommand(scope, { action: "resend", revision, invitation_id, operation_id, details: { expected } }, mailResult),
  revoke: (scope: string, revision: number, invitation_id: string) =>
    invitationCommand(scope, { action: "revoke", revision, invitation_id }, z.object({ revoked: z.boolean() })),
};
export function invitationDeliveryMessage(delivery: z.infer<typeof mailResult>["delivery"]) {
  if (delivery === "accepted") return "Email provider accepted the invitation.";
  if (delivery === "declined") return "Email declined. You can resend from Pending Invites.";
  return "Email status unconfirmed. Check Pending Invites before sending again.";
}

function rowToUser(row: any): User & { profile: UserProfile } {
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    role: row.role as UserRole,
    avatar: row.avatar_url,
    phone: row.phone,
    status: row.status as UserStatus,
    availabilityStatus: row.availability_status || "Offline",
    themePreference: row.theme_preference || "light",
    isSuperAdmin: row.is_super_admin === true,
    lastLoginAt: row.last_login_at || null,
    createdAt: row.created_at,
    profile: {
      userId: row.id,
      licensedStates: row.licensed_states || [],
      carriers: row.carriers || [],
      residentState: row.resident_state,
      commissionLevel: row.commission_level || "0%",
      uplineId: row.upline_id,
      onboardingComplete: row.onboarding_complete || false,
      monthlyCallGoal: row.monthly_call_goal || 0,
      monthlyPoliciesGoal: row.monthly_policies_goal || 0,
      weeklyAppointmentGoal: row.weekly_appointment_goal || 0,
      monthlyAppointmentGoal: row.monthly_appointment_goal || 0,
      monthlyPremiumGoal: row.monthly_premium_goal || 0,
      npn: row.npn || "",
      timezone: row.timezone || "Eastern Time (US & Canada)",
      winSoundEnabled: row.win_sound_enabled ?? true,
      emailNotificationsEnabled: row.email_notifications_enabled ?? true,
      smsNotificationsEnabled: row.sms_notifications_enabled ?? false,
      pushNotificationsEnabled: row.push_notifications_enabled ?? true,
      onboardingItems: row.onboarding_items || [],
      organizationId: row.organization_id,
      teamId: row.team_id,
      isSuperAdmin: row.is_super_admin === true,
      billingType: row.billing_type,
    }
  };
}

/** Full profile projection shared by `getAll` and `getByIds`, so the two cannot drift. */
const PROFILE_ALL_COLUMNS = [
  "id", "first_name", "last_name", "email", "role", "phone", "status", "avatar_url",
  "availability_status", "theme_preference", "created_at", "last_login_at", "licensed_states",
  "resident_state", "commission_level", "upline_id",
  "monthly_call_goal", "monthly_policies_goal", "weekly_appointment_goal", "monthly_appointment_goal",
  "monthly_premium_goal", "npn", "timezone",
  "win_sound_enabled", "email_notifications_enabled", "sms_notifications_enabled",
  "push_notifications_enabled", "carriers", "organization_id", "team_id", "is_super_admin", "billing_type"
];

/** Reduced projection used when a deployment predates one of the columns above. */
const PROFILE_SAFE_COLUMNS = [
  "id", "first_name", "last_name", "email", "role", "phone", "status", "avatar_url",
  "availability_status", "theme_preference", "created_at", "is_super_admin"
];

/** Defaults standing in for the columns the safe projection cannot select. */
const SAFE_ROW_DEFAULTS = {
  onboarding_complete: false,
  monthly_call_goal: 0,
  monthly_sales_goal: 0,
  monthly_policies_goal: 0,
  weekly_appointment_goal: 0,
  monthly_appointment_goal: 0,
  monthly_premium_goal: 0,
  onboarding_items: [],
  licensed_states: [],
  carriers: [],
};

function rowToSafeUser(row: unknown): User & { profile: UserProfile } {
  return rowToUser({ ...(row as Record<string, any>), ...SAFE_ROW_DEFAULTS });
}

/**
 * `.or()` interpolates a RAW, non-parameterized PostgREST filter string, so a search
 * term carrying filter metacharacters could otherwise produce a malformed expression.
 * Replacing them with spaces keeps the term a plain `ilike` pattern: `,` `(` `)` delimit
 * the logic tree, `"` and `\` quote / escape a value, and `*` is PostgREST's `%` alias.
 * The apostrophe is NOT reserved in PostgREST logic trees (PostgREST, not this string,
 * quotes the value for SQL), so it is kept: a search for "O'Brien" must match `o'brien`.
 * Used by `getByIds` and `getAll`.
 * Note this is defence in depth only: the callers' `.in("id", …)` / `organization_id`
 * filters are separate AND-level filters that no `.or()` content can escape, so a search
 * can narrow the set but never widen it.
 */
function sanitizeProfileSearchTerm(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .toLowerCase()
    .replace(/[,()*\\"]/g, " ")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim();
}

/**
 * Downline scope traversal bounds (Contacts → Agents, User Management, the Hierarchy
 * chart and every other `getAgentScopeTraversal` / `getUplineChainIds` caller).
 *
 * `.in()` is serialized into the PostgREST query string and a response is capped
 * server-side at a row limit, so a frontier is split into id batches AND each batch is
 * read page-by-page until exhausted. Neither bound may silently drop a descendant:
 * the caps below throw rather than return a truncated set.
 */
export const AGENT_SCOPE_ID_BATCH_SIZE = 50;
export const AGENT_SCOPE_PAGE_SIZE = 500;
export const AGENT_SCOPE_MAX_ROUNDS = 100;
export const AGENT_SCOPE_MAX_PAGES_PER_BATCH = 200;

/**
 * Batch an id list for `.in()`: the list is serialized into the PostgREST query string, so
 * a large set is split rather than sent as one oversized URL.
 */
function idBatches(ids: string[]): string[][] {
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += AGENT_SCOPE_ID_BATCH_SIZE) {
    batches.push(ids.slice(i, i + AGENT_SCOPE_ID_BATCH_SIZE));
  }
  return batches;
}

/** Unique, non-empty string ids in first-seen order. */
function uniqueIds(ids: readonly (string | null | undefined)[] | null | undefined): string[] {
  return Array.from(
    new Set((ids ?? []).filter((id): id is string => typeof id === "string" && id.trim().length > 0)),
  );
}

/** What one downline traversal resolved: the viewer's scope, and every node it walked. */
export interface AgentScopeTraversal {
  /** The viewer first, then every non-Deleted descendant — the `getAgentScopeIds` contract. */
  scopedIds: string[];
  /** The viewer first, then every descendant reached (Deleted ones included), in BFS order. */
  traversedIds: string[];
}

/**
 * The single downline BFS behind `getAgentScopeTraversal` and `getAgentScopeIds` (contract
 * documented on `getAgentScopeTraversal`). Module-level so both methods share one walk and
 * neither depends on `this`.
 */
async function traverseAgentScope(params: {
  viewerId: string;
  organizationId: string | null;
}): Promise<AgentScopeTraversal> {
  const viewerId = (params.viewerId ?? "").trim();
  const organizationId = (params.organizationId ?? "").trim();
  if (!viewerId || !organizationId) return { scopedIds: [], traversedIds: [] };

  // Insertion order is BFS order, so `visited` doubles as the traversal record.
  const visited = new Set<string>([viewerId]);
  const scoped = new Set<string>([viewerId]);
  let frontier: string[] = [viewerId];
  let rounds = 0;

  while (frontier.length > 0) {
    rounds += 1;
    if (rounds > AGENT_SCOPE_MAX_ROUNDS) {
      throw new Error("Agent scope traversal exceeded its maximum depth.");
    }

    const discovered: string[] = [];

    for (const batch of idBatches(frontier)) {
      let offset = 0;

      for (let page = 0; ; page += 1) {
        if (page >= AGENT_SCOPE_MAX_PAGES_PER_BATCH) {
          throw new Error("Agent scope traversal exceeded its maximum page count.");
        }

        const { data, error } = await supabase
          .from("profiles")
          .select("id, status")
          .eq("organization_id", organizationId)
          .in("upline_id", batch)
          .order("id", { ascending: true })
          .range(offset, offset + AGENT_SCOPE_PAGE_SIZE - 1);

        if (error) throw error;

        const rows = (data ?? []) as unknown as { id: string | null; status: string | null }[];
        for (const row of rows) {
          const id = row?.id;
          if (!id || visited.has(id)) continue;
          visited.add(id);
          // Enqueued even when Deleted, so the branch below it is still walked.
          discovered.push(id);
          if ((row.status ?? "") !== "Deleted") scoped.add(id);
        }

        if (rows.length < AGENT_SCOPE_PAGE_SIZE) break;
        offset += AGENT_SCOPE_PAGE_SIZE;
      }
    }

    frontier = discovered;
  }

  return { scopedIds: Array.from(scoped), traversedIds: Array.from(visited) };
}

/** Optional role / status narrowing shared by `getAll` and `getByIds` ("All" means none). */
function narrowByRoleAndStatus<Q>(query: Q, filters: { role?: string | null; status?: string | null }): Q {
  let out = query as any;
  if (filters.role && filters.role !== "All") out = out.eq("role", filters.role);
  if (filters.status && filters.status !== "All") out = out.eq("status", filters.status);
  return out as Q;
}

/**
 * Database-authoritative pre-check mirroring `enforce_profile_field_authorization`'s
 * account-control rule: the CALLER's own profile row (read from `profiles`, never the JWT)
 * must be `is_super_admin`, or role Admin / Super Admin in `memberId`'s organization.
 * Throws otherwise, and on any read error or missing row. This is not an authorization
 * boundary; it stops a multi-write operation from starting when the database is going to
 * refuse its final write.
 */
async function assertCallerAdministersMember(memberId: string): Promise<void> {
  const refused = () => new Error("Only an Admin of this organization can transfer contacts and delete a member.");

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  const actorId = sessionData?.session?.user?.id ?? "";
  if (!actorId || !memberId) throw refused();

  const [actorRes, memberRes] = await Promise.all([
    supabase.from("profiles").select("id, role, organization_id, is_super_admin").eq("id", actorId).maybeSingle(),
    supabase.from("profiles").select("id, organization_id").eq("id", memberId).maybeSingle(),
  ]);
  if (actorRes.error) throw actorRes.error;
  if (memberRes.error) throw memberRes.error;

  const actor = actorRes.data as {
    role: string | null;
    organization_id: string | null;
    is_super_admin: boolean | null;
  } | null;
  const member = memberRes.data as { organization_id: string | null } | null;
  if (!actor || !member) throw refused();

  const isOrgAdmin =
    (actor.role === "Admin" || actor.role === "Super Admin") &&
    !!actor.organization_id &&
    actor.organization_id === member.organization_id;
  if (actor.is_super_admin !== true && !isOrgAdmin) throw refused();
}

/** A profile UPDATE that matched no row: RLS filtered it out, or the profile does not exist. */
export const PROFILE_UPDATE_REFUSED = "Update failed: user profile not found or permission denied.";

/**
 * PATCH one profile row and read it back. An UPDATE that RLS filters to zero rows is not an
 * error to PostgREST, so without the read-back a refused write would report success; zero
 * rows throws `PROFILE_UPDATE_REFUSED` instead (the `deleteUser` rule).
 */
async function updateProfileRowOrThrow(id: string, payload: TablesUpdate<"profiles">): Promise<void> {
  const { data, error } = await supabase.from("profiles").update(payload).eq("id", id).select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(PROFILE_UPDATE_REFUSED);
}

export const usersSupabaseApi = {
  async getAll(filters?: { search?: string; role?: string; status?: string; organizationId?: string }): Promise<(User & { profile: UserProfile })[]> {
    // Every constraint is applied by this one helper, so the schema-column fallback below
    // trims COLUMNS only and keeps the Deleted exclusion, role, status, search and org filters.
    const constrained = (query: unknown) => {
      let q = narrowByRoleAndStatus(query as any, filters ?? {});

      // The same sanitizer as `getByIds`: `.or()` interpolates a raw PostgREST filter string.
      const search = sanitizeProfileSearchTerm(filters?.search);
      if (search) {
        q = q.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%,email.ilike.%${search}%`);
      }

      if (!filters?.status || filters.status === "All") {
        q = q.neq("status", "Deleted");
      }

      if (filters?.organizationId) {
        q = q.eq("organization_id", filters.organizationId);
      }

      return q.order("first_name", { ascending: true }) as Promise<{
        data: unknown[] | null;
        error: { message: string } | null;
      }>;
    };

    const { data, error } = await constrained(supabase.from("profiles").select(PROFILE_ALL_COLUMNS.join(",")));

    if (error && error.message.includes("does not exist")) {
      console.warn("Retrying fetch with safe column set due to schema mismatch:", error.message);
      const { data: safeData, error: safeError } = await constrained(
        supabase.from("profiles").select(PROFILE_SAFE_COLUMNS.join(",")),
      );

      if (safeError) throw safeError;
      return (safeData || []).map(rowToSafeUser);
    }

    if (error) throw error;

    return (data || []).map(rowToUser);
  },

  /**
   * Downline scope traversal: the viewer plus every direct and indirect downline
   * profile, resolved recursively through `profiles.upline_id`, returned two ways —
   * `scopedIds` (what the viewer may be shown) and `traversedIds` (every node the walk
   * passed through, Deleted intermediates included, for views that must draw them).
   *
   * `profiles.upline_id` is the authority; `hierarchy_path` is a derived cache that can
   * lag it (the stale rows the hierarchy-stabilization repair fixes), so it is NOT read
   * here. `private.resolve_downline_ids` walks the same edges server-side.
   *
   * This is query scoping, NOT a database authorization boundary: the permissive
   * organization-wide SELECT policy on `profiles` (`profiles_select_org`) still
   * authorizes same-organization reads.
   *
   * Contract:
   *  - the viewer is always the first id in both lists;
   *  - every round is constrained to the viewer's organization, so no edge can leave it;
   *  - NO status filter is applied during traversal — a Deleted intermediate manager
   *    must not sever access to active descendants beneath it — but a Deleted profile
   *    is never added to `scopedIds` (it is in `traversedIds`);
   *  - a `visited` set makes the walk cycle-safe and guarantees termination;
   *  - frontiers are batched and each batch is paged to exhaustion, so a large result
   *    set can never be silently truncated; more than AGENT_SCOPE_MAX_ROUNDS rounds throws;
   *  - any error rejects. Callers must fail closed; there is no organization-wide
   *    fallback and no partial result. A missing viewer or organization issues no query
   *    and resolves to two empty lists.
   */
  async getAgentScopeTraversal(params: { viewerId: string; organizationId: string | null }): Promise<AgentScopeTraversal> {
    return traverseAgentScope(params);
  },

  /**
   * Contacts → Agents scope (and every other downline surface): the `scopedIds` of
   * `getAgentScopeTraversal` — the viewer plus every non-Deleted descendant. Same walk,
   * same contract, same queries.
   */
  async getAgentScopeIds(params: { viewerId: string; organizationId: string | null }): Promise<string[]> {
    return (await traverseAgentScope(params)).scopedIds;
  },

  /**
   * The ids ABOVE `profileId` on its reporting line, nearest manager first (its upline,
   * that upline's upline, … up to the root). `profileId` itself is not included.
   *
   * Query scoping for display (the Hierarchy chart, Team "Add Agent" exclusions), not an
   * authorization boundary. Contract, mirroring the downline traversal:
   *  - every hop is constrained to `organizationId`; an upline that is not found in the
   *    organization ends the chain and is not returned, so the walk never leaves it;
   *  - Deleted ancestors are walked through and returned (callers decide how to draw them);
   *  - a `visited` set ends the walk on a cycle; more than AGENT_SCOPE_MAX_ROUNDS
   *    ancestors throws rather than returning a truncated chain;
   *  - any query error rejects — no partial chain. A missing id or organization issues
   *    no query and resolves to [].
   */
  async getUplineChainIds(params: { profileId: string; organizationId: string | null }): Promise<string[]> {
    const profileId = (params.profileId ?? "").trim();
    const organizationId = (params.organizationId ?? "").trim();
    if (!profileId || !organizationId) return [];

    const chain: string[] = [];
    const visited = new Set<string>([profileId]);
    let current: string | null = profileId;

    while (current) {
      if (chain.length >= AGENT_SCOPE_MAX_ROUNDS) {
        throw new Error("Upline chain walk exceeded its maximum depth.");
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("id, upline_id")
        .eq("organization_id", organizationId)
        .eq("id", current)
        .maybeSingle();

      if (error) throw error;

      const row = data as { id: string | null; upline_id: string | null } | null;
      // Not in this organization (or not visible): the chain ends here.
      if (!row?.id) break;
      if (row.id !== profileId) chain.push(row.id);

      const next = row.upline_id ?? null;
      if (!next || visited.has(next)) break;
      visited.add(next);
      current = next;
    }

    return chain;
  },

  /**
   * Load full profile rows for an explicit scoped id set.
   *
   * Every query it issues — the primary one AND the schema-column fallback — carries
   * the organization boundary, the explicit id set, the non-deleted visibility rule and
   * (when present) the search term and the optional role / status narrowing ("All" or
   * absent means no narrowing), with the existing `first_name` sort preserved. An empty
   * id set or a missing organization issues NO query at all.
   *
   * `getAll` remains the unscoped organization-wide method for Admin viewers; Team Leader
   * and Agent viewers of Settings → User Management resolve their ids through
   * `getAgentScopeTraversal` and load them here.
   */
  async getByIds(params: {
    ids: string[];
    organizationId?: string | null;
    search?: string;
    role?: string | null;
    status?: string | null;
  }): Promise<(User & { profile: UserProfile })[]> {
    const ids = uniqueIds(params.ids);
    const organizationId = (params.organizationId ?? "").trim();
    if (ids.length === 0 || !organizationId) return [];

    // `.in("id", …)` is serialized into the PostgREST query string and a response is
    // capped server-side at a row limit, so a large scoped set is split into batches.
    // A batch never exceeds AGENT_SCOPE_ID_BATCH_SIZE ids and `id` is unique, so a
    // batch can never return more rows than it asked for — batching alone is enough
    // here, with no per-batch paging.
    const batches = idBatches(ids);

    const term = sanitizeProfileSearchTerm(params.search);
    const scoped = (query: unknown, batch: string[]) => {
      let out = (query as any)
        .eq("organization_id", organizationId)
        .in("id", batch)
        .neq("status", "Deleted");
      out = narrowByRoleAndStatus(out, { role: params.role, status: params.status });
      if (term) {
        out = out.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,email.ilike.%${term}%`);
      }
      return out;
    };

    const runAllBatches = (columns: string) =>
      Promise.all(
        batches.map((batch) =>
          scoped(supabase.from("profiles").select(columns), batch)
            .order("first_name", { ascending: true }),
        ),
      ) as Promise<{ data: unknown[] | null; error: { message: string } | null }[]>;

    let results = await runAllBatches(PROFILE_ALL_COLUMNS.join(","));
    let mapRow = rowToUser;

    if (results.some((r) => r.error && r.error.message.includes("does not exist"))) {
      const first = results.find((r) => r.error)?.error;
      console.warn("Retrying scoped agent fetch with safe column set due to schema mismatch:", first?.message);
      // The fallback trims COLUMNS, never constraints — every batch runs through the
      // same `scoped` helper, so a missing column can never widen this to all-org
      // profiles. Every batch is retried so the returned rows keep one shape.
      results = await runAllBatches(PROFILE_SAFE_COLUMNS.join(","));
      mapRow = rowToSafeUser;
    }

    // One failed batch fails the whole read — never return the batches that happened
    // to succeed, which would silently under-report the scope.
    for (const result of results) {
      if (result.error) throw result.error;
    }

    const users = results.flatMap((result) => (result.data || []).map(mapRow));
    // Each batch is sorted by the database; across batches the merge must be re-sorted
    // so the caller still receives one first_name-ascending list. A single batch keeps
    // the database ordering untouched.
    if (batches.length > 1) {
      users.sort((a, b) => (a.firstName ?? "").localeCompare(b.firstName ?? ""));
    }
    return users;
  },

  async getById(id: string): Promise<User & { profile: UserProfile }> {
    const allExpectedColumns = [
      "id", "first_name", "last_name", "email", "role", "phone", "status", "avatar_url",
      "availability_status", "theme_preference", "created_at", "last_login_at", "licensed_states",
      "resident_state", "commission_level", "upline_id", 
      "monthly_call_goal", "monthly_policies_goal", "weekly_appointment_goal", "monthly_appointment_goal",
      "monthly_premium_goal", "npn", "timezone",
      "win_sound_enabled", "email_notifications_enabled", "sms_notifications_enabled",
      "push_notifications_enabled", "carriers", "organization_id", "team_id"
    ];

    const safeColumns = [
      "id", "first_name", "last_name", "email", "role", "phone", "status", "avatar_url", 
      "availability_status", "theme_preference", "created_at"
    ];

    const { data, error } = await supabase
      .from("profiles")
      .select(allExpectedColumns.join(","))
      .eq("id", id)
      .maybeSingle();

    if (error && error.message.includes("does not exist")) {
      console.warn("Retrying fetch with safe column set due to schema mismatch:", error.message);
      const { data: safeData, error: safeError } = await supabase
        .from("profiles")
        .select(safeColumns.join(","))
        .eq("id", id)
        .maybeSingle();

      if (safeError) throw safeError;
      if (!safeData) throw new Error("User not found");
      return rowToUser({
        ...(safeData as Record<string, any>),
        onboarding_complete: false,
        monthly_call_goal: 0,
        monthly_sales_goal: 0,
        monthly_policies_goal: 0,
        weekly_appointment_goal: 0,
        monthly_appointment_goal: 0,
        monthly_premium_goal: 0,
        onboarding_items: [],
        licensed_states: [],
        carriers: []
      });
    }

    if (error) throw error;
    if (!data) throw new Error("User not found");
    return rowToUser(data);
  },

  /** Rejects with `PROFILE_UPDATE_REFUSED` when the PATCH matched no row (RLS-filtered). */
  async update(id: string, updates: Partial<User>): Promise<void> {
    const payload: any = {};
    if (updates.firstName !== undefined) payload.first_name = updates.firstName;
    if (updates.lastName !== undefined) payload.last_name = updates.lastName;
    if (updates.email !== undefined) payload.email = updates.email;
    if (updates.phone !== undefined) payload.phone = updates.phone;
    if (updates.role !== undefined) payload.role = updates.role;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.avatar !== undefined) payload.avatar_url = updates.avatar;
    if (updates.isSuperAdmin !== undefined) payload.is_super_admin = updates.isSuperAdmin;
    payload.updated_at = new Date().toISOString();

    await updateProfileRowOrThrow(id, payload);
  },

  async updateProfile(userId: string, data: Partial<UserProfile>): Promise<UserProfile> {
    const payload: any = {};
    if (data.licensedStates !== undefined) payload.licensed_states = data.licensedStates;
    if (data.carriers !== undefined) payload.carriers = data.carriers;
    if (data.residentState !== undefined) payload.resident_state = data.residentState;
    if (data.commissionLevel !== undefined) payload.commission_level = data.commissionLevel;
    if (data.uplineId !== undefined) payload.upline_id = data.uplineId;
    if (data.monthlyCallGoal !== undefined) payload.monthly_call_goal = data.monthlyCallGoal;
    if (data.monthlyPoliciesGoal !== undefined) payload.monthly_policies_goal = data.monthlyPoliciesGoal;
    if (data.weeklyAppointmentGoal !== undefined) payload.weekly_appointment_goal = data.weeklyAppointmentGoal;
    if (data.monthlyAppointmentGoal !== undefined) payload.monthly_appointment_goal = data.monthlyAppointmentGoal;
    if (data.monthlyPremiumGoal !== undefined) payload.monthly_premium_goal = data.monthlyPremiumGoal;
    if (data.npn !== undefined) payload.npn = data.npn;
    if (data.timezone !== undefined) payload.timezone = data.timezone;
    if (data.winSoundEnabled !== undefined) payload.win_sound_enabled = data.winSoundEnabled;
    if (data.emailNotificationsEnabled !== undefined) payload.email_notifications_enabled = data.emailNotificationsEnabled;
    if (data.smsNotificationsEnabled !== undefined) payload.sms_notifications_enabled = data.smsNotificationsEnabled;
    if (data.pushNotificationsEnabled !== undefined) payload.push_notifications_enabled = data.pushNotificationsEnabled;
    payload.updated_at = new Date().toISOString();

    const allExpectedColumns = [
      "id", "first_name", "last_name", "email", "role", "phone", "status", "avatar_url", 
      "availability_status", "theme_preference", "created_at", "licensed_states", 
      "resident_state", "commission_level", "upline_id", 
      "monthly_call_goal", "monthly_policies_goal", "weekly_appointment_goal", "monthly_appointment_goal",
      "monthly_premium_goal", "npn", "timezone",
      "win_sound_enabled", "email_notifications_enabled", "sms_notifications_enabled", 
      "push_notifications_enabled", "carriers", "organization_id", "team_id", "is_super_admin", "billing_type"
    ];

    const safeColumns = [
      "id", "first_name", "last_name", "email", "role", "phone", "status", "avatar_url", 
      "availability_status", "theme_preference", "created_at", "is_super_admin"
    ];

    const { data: result, error } = await supabase
      .from("profiles")
      .update(payload)
      .eq("id", userId)
      .select(allExpectedColumns.join(","));
    
    if (error && error.message.includes("does not exist")) {
      console.warn("Retrying update without returning new columns due to schema mismatch:", error.message);
      const { data: safeResult, error: safeError } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", userId)
        .select(safeColumns.join(","));
      
      if (safeError) throw safeError;
      if (!safeResult || safeResult.length === 0) {
        throw new Error("Update failed: User profile not found or permission denied (RLS).");
      }
      
      const u = rowToUser({
        ...(safeResult[0] as Record<string, any>),
        onboarding_complete: false,
        monthly_call_goal: 0,
        monthly_sales_goal: 0,
        monthly_policies_goal: 0,
        weekly_appointment_goal: 0,
        monthly_appointment_goal: 0,
        monthly_premium_goal: 0,
        onboarding_items: [],
        licensed_states: [],
        carriers: []
      });
      return u.profile;
    }
    
    if (error) throw error;
    if (!result || result.length === 0) {
      throw new Error("Update failed: User profile not found or permission denied (RLS). Please ensure you have applied the latest database migrations.");
    }
    
    const u = rowToUser(result[0]);
    return u.profile;
  },

  async deactivate(id: string): Promise<void> {
    const { error } = await supabase
      .from("profiles")
      .update({ 
        status: "Inactive", 
        availability_status: "Offline",
        updated_at: new Date().toISOString()
      })
      .eq("id", id);
    if (error) throw error;
  },

  async reactivate(id: string): Promise<void> {
    const { error } = await supabase
      .from("profiles")
      .update({ status: "Active" })
      .eq("id", id);
    if (error) throw error;
  },

  async resetPassword(email: string): Promise<void> {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  },


  async getInvitationByToken(token: string) {
    const { data, error } = await supabase.rpc("get_invitation_by_token_rpc", { invite_token: token })
      .select("email,first_name,last_name,role,org_name,status,expires_at").maybeSingle();
    if (error) throw new Error("Could not verify invitation. Please check your link or try again later.");
    return data;
  },

  /**
   * Ask the send-invite-email edge function to (re)send an invitation email.
   * The function looks up the invitation by id and builds the accept link
   * server-side, so no recipient details or URLs are passed from the client.
   */
  async sendInviteEmail(invitationId: string, attempt?: { request_id: string; revision: number; expected_attempt: number; retry: boolean }): Promise<void> {
    const { data, error } = await supabase.functions.invoke("send-invite-email", {
      body: { invitation_id: invitationId, ...attempt },
    });
    if (error) {
      const context = (error as { context?: Response }).context;
      const body = context?.clone ? await context.clone().json().catch(() => null) : null;
      const messages = ["Invitation is no longer pending or has expired", "Invitation not found",
        "Only Admins and Team Leaders can resend invitations", "Unsupported invitation role",
        "Invitation email was declined", "Check the current invitation status",
        "Accept the communications agreement to continue.", "Refresh your session to access your current agency."];
      throw new Error(messages.includes(body?.error) ? body.error : "Invitation email acceptance could not be confirmed");
    }
    if (data?.success !== true || data?.email_sent !== true) throw new Error("Invitation email acceptance could not be confirmed");
  },

  /**
   * Soft-delete a member, optionally transferring their contacts to another agent first.
   *
   * The transfer is three client UPDATEs that RLS judges from the caller's JWT, while the
   * soft delete is judged by `enforce_profile_field_authorization` from the caller's
   * PROFILE row (`status` is an Admin-only account-control field). A caller the database
   * refuses at the delete — a Team Leader, or anyone whose token is staler than their
   * profile (e.g. a demoted Admin) — could otherwise move the whole book and then fail,
   * leaving a partial transfer. So before a transfer starts, the caller's OWN profile row
   * is read from the database (never the JWT, never UI state) and must be `is_super_admin`
   * or role Admin / Super Admin in the member's organization; otherwise this throws and
   * nothing is written. That mirrors the database rule — it is not the authorization
   * boundary, which stays RLS plus the profile trigger.
   *
   * The soft delete reads the row back, so an UPDATE that RLS filtered to zero rows is
   * reported as a failure instead of a false success.
   */
  async deleteUser(id: string, transferToUserId?: string): Promise<void> {
    if (transferToUserId) {
      await assertCallerAdministersMember(id);
      const { leadsSupabaseApi } = await import("./supabase-contacts");
      await leadsSupabaseApi.reassignAllContacts(id, transferToUserId);
    }

    // Soft delete: preserve historical rows (calls, wins, etc.) and the auth user.
    // getAll() filters out status="Deleted".
    const { data, error } = await supabase
      .from("profiles")
      .update({
        status: "Deleted",
        availability_status: "Offline",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id");
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error("Delete failed: user profile not found or permission denied.");
    }
  },

  async updateBillingType(userId: string, billingType: "agency_covered" | "self_pay"): Promise<void> {
    const { error } = await supabase
      .from("profiles")
      .update({ billing_type: billingType, updated_at: new Date().toISOString() })
      .eq("id", userId);
    if (error) throw error;
  },

  /** Rejects with `PROFILE_UPDATE_REFUSED` when the PATCH matched no row (RLS-filtered). */
  async assignUpline(userId: string, uplineId: string | null): Promise<void> {
    await updateProfileRowOrThrow(userId, { upline_id: uplineId, updated_at: new Date().toISOString() });
  },

  /** `assignUpline(userId, null)`: same read-back, same zero-row failure. */
  async removeFromTeam(userId: string): Promise<void> {
    await updateProfileRowOrThrow(userId, { upline_id: null, updated_at: new Date().toISOString() });
  },

  async updateGoals(userId: string, goals: {
    monthlyCallGoal?: number;
    monthlyPoliciesGoal?: number;
    monthlyAppointmentGoal?: number;
    monthlyPremiumGoal?: number;
  }): Promise<void> {
    await this.updateProfile(userId, goals);
  },

  async updateOnboardingItems(userId: string, items: any[]): Promise<void> {
    const { error } = await supabase
      .from("profiles")
      .update({ onboarding_items: items, updated_at: new Date().toISOString() })
      .eq("id", userId);
    if (error) throw error;
  },

  /**
   * DIRECT reports of `uplineId` (one level, non-Deleted) in `organizationId` — the task,
   * appointment and import pickers' existing semantics (D13). The explicit organization
   * filter is query scoping on top of `profiles_select_org`; a missing upline or
   * organization issues no query and resolves to []. ImportLeadsPage passes the viewer's
   * organization and re-reads when it changes, so its Team Leader assignable set is the
   * leader plus these direct reports in this organization (only the leader until the
   * organization is known).
   */
  async getDownlineAgents(
    uplineId: string,
    organizationId: string | null | undefined,
  ): Promise<{ id: string; firstName: string; lastName: string }[]> {
    const upline = (uplineId ?? "").trim();
    const org = (organizationId ?? "").trim();
    if (!upline || !org) return [];

    const { data, error } = await supabase
      .from("profiles")
      .select("id, first_name, last_name")
      .eq("organization_id", org)
      .eq("upline_id", upline)
      .neq("status", "Deleted")
      .order("first_name", { ascending: true });

    if (error) {
      console.error("Error fetching downline agents:", error);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      firstName: row.first_name,
      lastName: row.last_name,
    }));
  },

  async getPerformance(userId: string) {
    const summary = await loadPerformanceSummary("month", "own", userId);
    const details = await loadPerformanceDetails("calls_today", "month", "own", userId, summary.end_at, 0);
    const c = summary.current;
    return {
      callsMonthly: c.calls, policiesMonthly: c.policies, appsMonth: c.bookings,
      talkTimeMonthlyHours: c.talk_seconds / 3600, talkTimeSeconds: c.talk_seconds,
      premiumMonthly: c.monthly_premium, unknownPremiums: c.unknown_premiums,
      callsMade: c.calls, policiesSold: c.policies, appointmentsSet: c.bookings,
      totalTalkTime: formatTalkTime(c.talk_seconds), timeZone: summary.time_zone, asOf: summary.end_at,
      conversionRate: c.calls ? (c.policies / c.calls * 100).toFixed(1) : "—",
      recentCalls: details.rows.map(r => ({ id: r.id, contactName: r.contact_name, disposition: r.disposition_name, duration: r.duration ?? 0 })),
    };
  }
};
