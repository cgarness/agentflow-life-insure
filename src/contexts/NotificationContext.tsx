import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import type { Tables } from "@/integrations/supabase/types";
import { isInternalAppPath } from "@/lib/notification-presentation";

export type DbNotification = Tables<"notifications">;

/** Window event TopBar listens to so a browser-alert click can navigate inside the router. */
export const NOTIFICATION_NAVIGATE_EVENT = "agentflow-notification-navigate";

const PAGE_SIZE = 30;
const SMS_COLUMNS = "id,type,metadata,user_id,organization_id,read,created_at,dismissed_at";
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
type SmsRow = Pick<DbNotification, "id" | "type" | "metadata" | "user_id" | "organization_id" | "read" | "created_at" | "dismissed_at">;

// RLS decides current access. Even an authorized legacy row must never pass its text, name,
// phone number, event key or untrusted URL into React state, a browser alert or a click.
function smsAlert(row: SmsRow, recipient: string, agency: string | null): DbNotification | null {
    if (!agency || row.organization_id !== agency || row.user_id !== recipient ||
        row.type !== "inbound_sms" || row.dismissed_at) return null;
    const meta = row.metadata;
    if (!meta || typeof meta !== "object" || Array.isArray(meta)) return null;
    const { contact_id, contact_type } = meta;
    if (typeof contact_id !== "string" || !UUID.test(contact_id) ||
        (contact_type !== "lead" && contact_type !== "client" && contact_type !== "recruit")) return null;
    return {
        id: row.id, type: row.type, organization_id: agency, user_id: recipient,
        created_at: row.created_at, read: row.read, dismissed_at: null,
        title: "New Text Message", body: "", event_key: "", metadata: { contact_id, contact_type },
        action_label: "View Contact", action_url: `/${contact_type}s/${contact_id}`,
    };
}

interface NotificationContextType {
    notifications: DbNotification[];
    /** Authoritative server count of unread, non-dismissed rows — never derived from the loaded page. */
    unreadCount: number;
    isLoading: boolean;
    loadError: boolean;
    hasMore: boolean;
    isLoadingMore: boolean;
    isLoadingMoreUnread: boolean;
    retry: () => void;
    /** Keyset-paged older rows (all). */
    loadMore: () => Promise<void>;
    /** Keyset-paged older UNREAD rows — server-backed, so unread beyond the loaded window stay reachable. */
    loadMoreUnread: () => Promise<void>;
    openSms: (n: DbNotification, onOpen: (current: DbNotification) => void) => Promise<void>;
    watchSms: (n: DbNotification, allow: () => void) => () => void;
    markRead: (id: string) => Promise<void>;
    markAllRead: () => Promise<void>;
    /** Soft dismissal — sets dismissed_at; the row (and its event_key) survives until retention. */
    dismissNotification: (id: string) => Promise<void>;
    requestPushPermission: () => Promise<NotificationPermission | "unsupported">;
}

const NotificationContext = createContext<NotificationContextType>({
    notifications: [],
    unreadCount: 0,
    isLoading: true,
    loadError: false,
    hasMore: false,
    isLoadingMore: false,
    isLoadingMoreUnread: false,
    retry: () => { },
    loadMore: async () => { },
    loadMoreUnread: async () => { },
    openSms: async () => { },
    watchSms: () => () => { },
    markRead: async () => { },
    markAllRead: async () => { },
    dismissNotification: async () => { },
    requestPushPermission: async () => "unsupported",
});

export const useNotifications = () => useContext(NotificationContext);

function dedupeById(items: DbNotification[]): DbNotification[] {
    const seen = new Map<string, DbNotification>();
    for (const n of items) {
        if (!seen.has(n.id)) seen.set(n.id, n);
    }
    return [...seen.values()];
}

/**
 * `.or()` interpolates a RAW PostgREST filter string, so cursor values are validated before
 * interpolation — characters that could alter the filter's structure reject the value (and the
 * caller then fails closed by NOT issuing an unfiltered query).
 */
const SAFE_CURSOR_VALUE = /^[^,()\s]+$/;

type Cursor = Pick<DbNotification, "id" | "created_at">;

function keysetFilter(cursor: Cursor): string | null {
    const ts = cursor.created_at;
    const id = cursor.id;
    if (!SAFE_CURSOR_VALUE.test(ts) || !SAFE_CURSOR_VALUE.test(id)) return null;
    return `created_at.lt.${ts},and(created_at.eq.${ts},id.lt.${id})`;
}

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    // REAL operational identity only. `user` is already the real session user; the preference
    // below must match it. `useAuth().profile` is swapped for the VIEWED agent under "View As",
    // so reading it here let the viewed agent's `push_notifications_enabled` decide whether the
    // OPERATOR's browser shows push alerts for the operator's own notifications.
    const { user: sessionUser, realProfile, profile, isImpersonating } = useAuth();
    const user = realProfile?.id === sessionUser?.id && realProfile?.status === "Active" ? sessionUser : null;
    const actor = user?.id;
    const viewer = profile?.id;
    const agency = realProfile?.organization_id;
    const role = realProfile?.role;
    const operator = !!actor && viewer === actor && !isImpersonating && profile?.organization_id === agency;
    const smsAgency = operator && agency ? agency : null;
    const superAdmin = realProfile?.is_super_admin;
    // Object identity distinguishes a departure and return to the same account. Keep the
    // provider mounted: its children include the live phone.
    const identity = useMemo(() => ({ actor, viewer, agency, role, operator, smsAgency, superAdmin }),
        [actor, viewer, agency, role, operator, smsAgency, superAdmin]);
    const currentIdentity = useRef<typeof identity | null>(identity);
    const [notifications, setNotifications] = useState<DbNotification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [isLoadingMoreUnread, setIsLoadingMoreUnread] = useState(false);
    const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
    const fetchGenerationRef = useRef(0);
    const notificationsRef = useRef<DbNotification[]>([]);
    const loadedIdsRef = useRef<Set<string>>(new Set());
    const pushEnabledRef = useRef(true);
    // Independent keyset cursors — the All stream and the Unread stream each advance ONLY from
    // their own successful page responses, never from the combined loaded array (an older
    // unread-only row must not drag the All cursor past unfetched read rows).
    const allCursorRef = useRef<Cursor | null>(null);
    const unreadCursorRef = useRef<Cursor | null>(null);
    // Bumped on every state-changing Realtime event: a first-page/count snapshot that STARTED
    // before the event is stale and must not overwrite it.
    const realtimeEpochRef = useRef(0);
    // Monotonic token for authoritative unread-count commits — an older in-flight count
    // response can never overwrite a newer one.
    const countSeqRef = useRef(0);
    // Whether ANY successful first page has committed this subscription lifecycle. Until it has,
    // the latest fetch owns a still-loading screen: even a silent reconciliation that fails (or
    // is terminally epoch-discarded) must settle the skeleton rather than return silently —
    // otherwise superseding the visible initial load leaves it up forever.
    const hasCommittedFirstPageRef = useRef(false);

    notificationsRef.current = notifications;
    // Column default is true; only an explicit false disables browser alerts. Read from the REAL
    // profile: this toggles alerts for the real operator's notification stream.
    pushEnabledRef.current = realProfile?.push_notifications_enabled !== false;

    // Rebuilt from committed state; the realtime INSERT handler also adds to it imperatively so
    // same-tick duplicate deliveries dedupe without relying on setState-updater side effects.
    useEffect(() => {
        loadedIdsRef.current = new Set(notifications.map((n) => n.id));
    }, [notifications]);

    /** Invalidate every in-flight fetch so a late response can never commit stale state. */
    const invalidateInFlightFetches = useCallback(() => {
        fetchGenerationRef.current += 1;
    }, []);

    useLayoutEffect(() => {
        currentIdentity.current = identity;
        loadedIdsRef.current.clear();
        allCursorRef.current = unreadCursorRef.current = null;
        hasCommittedFirstPageRef.current = false;
        setNotifications([]);
        setUnreadCount(0);
        setIsLoading(true);
        setLoadError(false);
        setHasMore(false);
        return () => {
            currentIdentity.current = null;
            invalidateInFlightFetches();
        };
    }, [identity, invalidateInFlightFetches]);

    const visibleRows = useCallback((rows: DbNotification[]) => rows
        .map(n => n.type === "inbound_sms" ? smsAlert(n, identity.actor, identity.smsAgency) : n)
        .filter((n): n is DbNotification => n !== null), [identity]);

    // A Realtime payload or an old OS alert is a hint, never proof of current ownership.
    const verifySms = useCallback(async (n: DbNotification) => {
        const expected = smsAlert(n, identity.actor, identity.smsAgency);
        if (!expected || currentIdentity.current !== identity) return null;
        try {
            const { data, error } = await supabase.from("notifications").select(SMS_COLUMNS)
                .eq("id", expected.id).eq("user_id", identity.actor).eq("organization_id", identity.smsAgency)
                .eq("type", "inbound_sms").is("dismissed_at", null).maybeSingle();
            if (error || !data || data.id !== expected.id || currentIdentity.current !== identity) return null;
            const current = smsAlert(data, identity.actor, identity.smsAgency);
            return current?.action_url === expected.action_url ? current : null;
        } catch {
            return null;
        }
    }, [identity]);

    const forgetSms = useCallback((id: string) => {
        if (!loadedIdsRef.current.has(id)) return;
        realtimeEpochRef.current += 1;
        loadedIdsRef.current.delete(id);
        if (notificationsRef.current.some(n => n.id === id && !n.read)) {
            setUnreadCount(c => Math.max(0, c - 1));
        }
        setNotifications(prev => prev.filter(n => n.id !== id));
    }, []);

    // The provider outlives the drawer. An old page is not evidence when it reopens.
    // Batch mounted rows only, recheck while open, and never refresh the entire inbox on a timer.
    const watchSms = useMemo(() => {
        type Watch = { n: DbNotification; allow: () => void };
        const watching = new Set<Watch>();
        let timer: number;
        let running = false;
        const check = async (batch: Watch[]) => {
            const visible = new Map<string, string>();
            const controller = new AbortController();
            const timeout = window.setTimeout(() => controller.abort(), 3000);
            try {
                const { data, error } = await supabase.from("notifications").select(SMS_COLUMNS)
                    .eq("user_id", identity.actor).eq("organization_id", identity.smsAgency)
                    .eq("type", "inbound_sms").is("dismissed_at", null)
                    .in("id", batch.map(w => w.n.id)).abortSignal(controller.signal);
                if (!error && !controller.signal.aborted) for (const row of data ?? []) {
                    const checked = smsAlert(row, identity.actor, identity.smsAgency);
                    if (checked) visible.set(checked.id, checked.action_url);
                }
            } catch { /* unavailable rows stay hidden */ }
            finally { window.clearTimeout(timeout); }
            if (currentIdentity.current !== identity) return;
            for (const w of batch) {
                if (!watching.has(w)) continue;
                if (w.n.action_url && visible.get(w.n.id) === w.n.action_url) w.allow();
                else forgetSms(w.n.id);
            }
        };
        const run = async () => {
            if (!watching.size || currentIdentity.current !== identity) return;
            const rows = [...watching];
            running = true;
            if (document.visibilityState === "visible") {
                const checks: Promise<void>[] = [];
                for (let i = 0; i < rows.length; i += PAGE_SIZE) checks.push(check(rows.slice(i, i + PAGE_SIZE)));
                await Promise.all(checks);
            }
            running = false;
            const added = [...watching].some(w => !rows.includes(w));
            if (watching.size) timer = window.setTimeout(run, added ? 0 : 12_000);
        };
        return (n: DbNotification, allow: () => void) => {
            if (!identity.smsAgency || currentIdentity.current !== identity) return () => {};
            const w = { n, allow };
            watching.add(w);
            if (!running) {
                window.clearTimeout(timer);
                timer = window.setTimeout(run, 0);
            }
            return () => {
                watching.delete(w);
                if (!watching.size) window.clearTimeout(timer);
            };
        };
    }, [identity, forgetSms]);

    const openSms = useCallback(async (n: DbNotification, onOpen: (current: DbNotification) => void) => {
        const checked = await verifySms(n);
        if (currentIdentity.current !== identity) return;
        if (checked) onOpen(checked);
        else {
            forgetSms(n.id);
            toast.error("This text notification is unavailable.");
        }
    }, [identity, verifySms, forgetSms]);

    const requestPushPermission = useCallback(async (): Promise<NotificationPermission | "unsupported"> => {
        if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
        if (Notification.permission === "default") {
            try {
                return await Notification.requestPermission();
            } catch (err) {
                console.warn("Notification permission request failed:", err);
            }
        }
        return Notification.permission;
    }, []);

    const maybeFireBrowserPush = useCallback((n: DbNotification) => {
        if (typeof window === "undefined" || !("Notification" in window)) return;
        if (!pushEnabledRef.current) return;
        if (Notification.permission !== "granted") return;
        // Fire only when the app genuinely isn't being looked at — hidden or unfocused —
        // never merely because the drawer happens to be closed.
        const appVisible = document.visibilityState === "visible" && document.hasFocus();
        if (appVisible) return;
        try {
            const alert = new Notification(n.title, {
                body: n.body ?? undefined,
                icon: "/favicon.ico",
                tag: n.id,
            });
            const navigate = (current: DbNotification) => {
                if (current.action_url && isInternalAppPath(current.action_url)) {
                    window.dispatchEvent(
                        new CustomEvent(NOTIFICATION_NAVIGATE_EVENT, { detail: { path: current.action_url } }),
                    );
                }
            };
            alert.onclick = () => {
                try {
                    if (currentIdentity.current !== identity) return;
                    window.focus();
                    if (n.type === "inbound_sms") void openSms(n, navigate);
                    else navigate(n);
                    alert.close();
                } catch {
                    // focus/navigation support varies by browser — never throw from the handler
                }
            };
        } catch (err) {
            console.warn("Browser push failed:", err);
        }
    }, [identity, openSms]);

    const fetchUnreadCount = useCallback(async (): Promise<number | null> => {
        if (!user) return null;
        const query = supabase
            .from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.id)
            .eq("read", false)
            .is("dismissed_at", null);
        const { count, error } = await (smsAgency ? query : query.neq("type", "inbound_sms"));
        if (error) {
            console.error("Failed to fetch unread count:", error);
            return null;
        }
        return count ?? 0;
    }, [user, smsAgency]);

    /**
     * Authoritative count refresh (used when a realtime event concerns an unloaded row).
     * Seq-guarded: only the LATEST issued refresh may commit, so out-of-order responses
     * cannot let an older count overwrite a newer one.
     */
    const refreshUnreadCount = useCallback(async () => {
        const generation = fetchGenerationRef.current;
        const seq = ++countSeqRef.current;
        const count = await fetchUnreadCount();
        if (count !== null && generation === fetchGenerationRef.current && seq === countSeqRef.current) {
            setUnreadCount(count);
        }
    }, [fetchUnreadCount]);

    const pageQuery = useCallback(() => {
        const query = supabase.from("notifications").select("*")
            .eq("user_id", identity.actor).is("dismissed_at", null);
        return identity.smsAgency ? query : query.neq("type", "inbound_sms");
    }, [identity]);

    /**
     * First page + count. As a reconciliation (silent) this is AUTHORITATIVE: the list resets to
     * exactly what the server returns, so rows that no longer exist (retention-deleted, deleted
     * elsewhere) drop out instead of being merged forever. Older keyset-loaded pages are re-loadable
     * on demand. Race safety: a response whose fetch STARTED before a newer Realtime event is
     * stale — it is discarded (never overwriting the event) and one silent retry re-fetches;
     * loading state always settles either way.
     */
    const fetchFirstPage = useCallback(async (opts?: { silent?: boolean; isRetry?: boolean }) => {
        if (!user) {
            setNotifications([]);
            setUnreadCount(0);
            setIsLoading(false);
            return;
        }
        const generation = ++fetchGenerationRef.current;
        const epochAtStart = realtimeEpochRef.current;
        const countSeq = ++countSeqRef.current;
        if (!opts?.silent) {
            setIsLoading(true);
            setLoadError(false);
        }

        const [pageRes, count] = await Promise.all([
            pageQuery()
                .order("created_at", { ascending: false })
                .order("id", { ascending: false })
                .limit(PAGE_SIZE),
            fetchUnreadCount(),
        ]);

        if (generation !== fetchGenerationRef.current) return;

        if (epochAtStart !== realtimeEpochRef.current) {
            // A Realtime event landed after this snapshot was taken — committing it would wind
            // state backwards past the event. Discard, settle loading, retry once silently.
            if (!opts?.silent) setIsLoading(false);
            if (!opts?.isRetry) {
                void fetchFirstPage({ silent: true, isRetry: true });
            } else if (!hasCommittedFirstPageRef.current) {
                // Terminal discard with no page ever committed: the realtime rows already applied
                // are the freshest truth held — settle the skeleton instead of leaving it up forever.
                setIsLoading(false);
            }
            return;
        }

        if (pageRes.error || count === null) {
            if (pageRes.error) console.error("Failed to fetch notifications:", pageRes.error);
            // A reconciliation failure keeps the last good state silently — but ONLY once a good
            // page exists. Before that, this fetch is the latest owner of a still-loading screen
            // (starting it invalidated the visible initial load), so it must settle into the
            // normal Retry error state — never leave the skeleton up forever.
            if (opts?.silent && hasCommittedFirstPageRef.current) {
                for (const n of notificationsRef.current) if (n.type === "inbound_sms") forgetSms(n.id);
                return;
            }
            setLoadError(true);
            setIsLoading(false);
            return;
        }

        const rows = pageRes.data ?? [];
        const page = visibleRows(rows);
        setNotifications(page);
        loadedIdsRef.current = new Set(page.map((n) => n.id));
        if (countSeq === countSeqRef.current) setUnreadCount(count);
        // Authoritative reset re-anchors BOTH streams from this ordered page. All continues from
        // the page boundary. Unread resumes from the OLDEST unread row already on the page — its
        // loaded unread rows are exactly the unread stream's prefix above the page boundary, so
        // this anchor is gap-free; starting from null instead would make the first "Load more
        // unread" click refetch (and dedupe away) rows this page already delivered, a pure no-op.
        // Null only when the page holds no unread rows (every unread row is then still unfetched).
        const last = rows[rows.length - 1];
        allCursorRef.current = last ? { id: last.id, created_at: last.created_at } : null;
        let oldestUnreadOnPage: Cursor | null = null;
        for (let i = rows.length - 1; i >= 0; i -= 1) {
            if (!rows[i].read) {
                oldestUnreadOnPage = { id: rows[i].id, created_at: rows[i].created_at };
                break;
            }
        }
        unreadCursorRef.current = oldestUnreadOnPage;
        hasCommittedFirstPageRef.current = true;
        setHasMore(rows.length === PAGE_SIZE);
        setLoadError(false);
        setIsLoading(false);
    }, [user, fetchUnreadCount, pageQuery, visibleRows, forgetSms]);

    const fetchOlderPage = useCallback(async (unreadOnly: boolean) => {
        if (!user) return;
        // Each stream advances ONLY from its own successful responses — never derived from the
        // combined loaded array, so a sparse unread page can never gap the All stream.
        const cursorRow = unreadOnly ? unreadCursorRef.current : allCursorRef.current;
        const generation = fetchGenerationRef.current;

        let query = pageQuery();
        if (unreadOnly) query = query.eq("read", false);
        if (cursorRow) {
            const filter = keysetFilter(cursorRow);
            if (!filter) {
                // fail closed — never issue the query without its cursor filter
                console.error("Notification keyset cursor rejected; skipping page load");
                return;
            }
            query = query.or(filter);
        }
        const { data, error } = await query
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(PAGE_SIZE);

        if (generation !== fetchGenerationRef.current) return;
        if (error) {
            console.error("Failed to load more notifications:", error);
            toast.error("Couldn't load earlier notifications.");
            return;
        }
        const rows = data ?? [];
        const page = visibleRows(rows);
        if (rows.length > 0) {
            const { id, created_at } = rows[rows.length - 1];
            const last = { id, created_at };
            if (unreadOnly) unreadCursorRef.current = last;
            else allCursorRef.current = last;
        }
        setNotifications((prev) => dedupeById([...prev, ...page]));
        if (!unreadOnly) setHasMore(rows.length === PAGE_SIZE);
    }, [user, pageQuery, visibleRows]);

    const loadMore = useCallback(async () => {
        if (isLoadingMore) return;
        setIsLoadingMore(true);
        try {
            await fetchOlderPage(false);
        } finally {
            setIsLoadingMore(false);
        }
    }, [fetchOlderPage, isLoadingMore]);

    const loadMoreUnread = useCallback(async () => {
        if (isLoadingMoreUnread) return;
        setIsLoadingMoreUnread(true);
        try {
            await fetchOlderPage(true);
        } finally {
            setIsLoadingMoreUnread(false);
        }
    }, [fetchOlderPage, isLoadingMoreUnread]);

    // Only reachable from the error state (loadError implies no committed first page): calling
    // this with a good page committed would let a superseding silent reconcile's failure keep
    // its non-settling branch, leaving the loading state up until the next reconciliation.
    const retry = useCallback(() => {
        void fetchFirstPage();
    }, [fetchFirstPage]);

    // Realtime + reconciliation. UPDATE events (which support the user_id filter) carry
    // cross-device read/dismiss changes; DELETE events are best-effort only (the default
    // replica identity strips everything but the PK, so a filtered DELETE cannot be relied
    // on) — retention deletions converge via the SUBSCRIBED/focus reconciliations, which
    // reset the loaded window to the server's truth.
    useEffect(() => {
        if (!user) return;

        // A fresh subscription lifecycle (mount / user change) starts over: nothing counts as
        // committed for this user until its own first page lands.
        hasCommittedFirstPageRef.current = false;
        void fetchFirstPage();

        let active = true;
        const pending = new Set<string>();
        const live = () => active && currentIdentity.current === identity;

        const channel = supabase
            .channel(`notifications:${user.id}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
                async (payload) => {
                    let fresh = payload.new as DbNotification;
                    if (!live() || fresh.dismissed_at || fresh.user_id !== user.id) return;
                    // Dedupe decided against the imperative id set (not inside a setState updater),
                    // so same-tick duplicate deliveries cannot double-count or double-push.
                    if (loadedIdsRef.current.has(fresh.id) || pending.has(fresh.id)) return;
                    if (fresh.type === "inbound_sms") {
                        pending.add(fresh.id);
                        const checked = await verifySms(fresh);
                        if (!pending.delete(fresh.id) || !live() || !checked || loadedIdsRef.current.has(fresh.id)) return;
                        fresh = checked;
                    }
                    realtimeEpochRef.current += 1;
                    loadedIdsRef.current.add(fresh.id);
                    setNotifications((prev) => (prev.some((n) => n.id === fresh.id) ? prev : [fresh, ...prev]));
                    if (!fresh.read) setUnreadCount((c) => c + 1);
                    maybeFireBrowserPush(fresh);
                },
            )
            .on(
                "postgres_changes",
                { event: "UPDATE", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
                (payload) => {
                    if (!live()) return;
                    const updated = payload.new as DbNotification;
                    const prevItem = notificationsRef.current.find((n) => n.id === updated.id);
                    if (updated.type === "inbound_sms" || prevItem?.type === "inbound_sms") {
                        pending.delete(updated.id);
                        if (!identity.smsAgency) return;
                        if (prevItem) forgetSms(updated.id);
                        // Reconcile from RLS instead of replacing a sanitized row with raw payload text.
                        void fetchFirstPage({ silent: true });
                        return;
                    }
                    if (!prevItem) {
                        // The row isn't in the loaded window — its read/dismiss change still moves the
                        // authoritative unread count, so re-fetch it rather than leaving it stale.
                        void refreshUnreadCount();
                        return;
                    }
                    realtimeEpochRef.current += 1;
                    if (updated.dismissed_at) {
                        loadedIdsRef.current.delete(updated.id);
                        setNotifications((prev) => prev.filter((n) => n.id !== updated.id));
                        if (!prevItem.read) setUnreadCount((c) => Math.max(0, c - 1));
                        return;
                    }
                    setNotifications((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
                    if (prevItem.read !== updated.read) {
                        setUnreadCount((c) => Math.max(0, c + (updated.read ? -1 : 1)));
                    }
                },
            )
            .on(
                "postgres_changes",
                { event: "DELETE", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
                (payload) => {
                    const deleted = payload.old as { id: string };
                    if (!live()) return;
                    pending.delete(deleted.id);
                    if (!loadedIdsRef.current.has(deleted.id)) return;
                    realtimeEpochRef.current += 1;
                    loadedIdsRef.current.delete(deleted.id);
                    setNotifications((prev) => prev.filter((n) => n.id !== deleted.id));
                },
            )
            .subscribe((status) => {
                if (!live()) return;
                if (status === "SUBSCRIBED") {
                    // Reconcile on EVERY (re)connect, including the first: rows inserted between the
                    // initial fetch and the subscription becoming live would otherwise be lost.
                    void fetchFirstPage({ silent: true });
                }
                if (status === "CHANNEL_ERROR") {
                    console.error("Notification realtime channel error");
                }
            });

        channelRef.current = channel;

        const reconcile = () => {
            if (live() && document.visibilityState === "visible") void fetchFirstPage({ silent: true });
        };
        window.addEventListener("focus", reconcile);
        window.addEventListener("online", reconcile);
        document.addEventListener("visibilitychange", reconcile);

        return () => {
            active = false;
            // A late response for this user must never repopulate state after logout / user switch.
            invalidateInFlightFetches();
            window.removeEventListener("focus", reconcile);
            window.removeEventListener("online", reconcile);
            document.removeEventListener("visibilitychange", reconcile);
            if (channelRef.current) {
                supabase.removeChannel(channelRef.current);
                channelRef.current = null;
            }
        };
    }, [user, identity, fetchFirstPage, maybeFireBrowserPush, refreshUnreadCount, invalidateInFlightFetches, verifySms, forgetSms]);

    // Optimistic mutations with TARGETED rollback: failures revert only what the action touched
    // (functional updates), never a whole-state snapshot — so a Realtime insert/update that
    // arrived while the request was pending survives the failure.

    const markRead = useCallback(async (id: string) => {
        if (!user || !identity.operator || currentIdentity.current !== identity) return;
        const target = notificationsRef.current.find((n) => n.id === id);
        if (!target || target.read) return;
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
        setUnreadCount((c) => Math.max(0, c - 1));
        const { error } = await supabase
            .from("notifications")
            .update({ read: true })
            .eq("id", id)
            .eq("user_id", user.id);
        if (error && currentIdentity.current === identity) {
            console.error("Failed to mark notification as read:", error);
            setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: false } : n)));
            setUnreadCount((c) => c + 1);
            toast.error("Couldn't mark the notification as read.");
        }
    }, [user, identity]);

    const markAllRead = useCallback(async () => {
        if (!user || !identity.operator || currentIdentity.current !== identity) return;
        // Only the rows that were unread AT ACTION TIME are touched — a row inserted while the
        // request is pending is neither flipped optimistically nor reverted on failure.
        const affectedIds = new Set(notificationsRef.current.filter((n) => !n.read).map((n) => n.id));
        setNotifications((prev) => prev.map((n) => (affectedIds.has(n.id) ? { ...n, read: true } : n)));
        setUnreadCount(0); // the server-side UPDATE also covers unloaded unread rows
        const { error } = await supabase
            .from("notifications")
            .update({ read: true })
            .eq("user_id", user.id)
            .eq("read", false)
            .is("dismissed_at", null);
        if (error && currentIdentity.current === identity) {
            console.error("Failed to mark all notifications as read:", error);
            setNotifications((prev) => prev.map((n) => (affectedIds.has(n.id) ? { ...n, read: false } : n)));
            // The true prior count may include unloaded rows — recover it authoritatively.
            void refreshUnreadCount();
            toast.error("Couldn't mark all notifications as read.");
        }
    }, [user, identity, refreshUnreadCount]);

    const dismissNotification = useCallback(async (id: string) => {
        if (!user || !identity.operator || currentIdentity.current !== identity) return;
        const target = notificationsRef.current.find((n) => n.id === id);
        if (!target) return;
        loadedIdsRef.current.delete(id);
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        if (!target.read) setUnreadCount((c) => Math.max(0, c - 1));
        const { error } = await supabase
            .from("notifications")
            .update({ dismissed_at: new Date().toISOString() })
            .eq("id", id)
            .eq("user_id", user.id);
        if (error && currentIdentity.current === identity) {
            console.error("Failed to dismiss notification:", error);
            if (target.type === "inbound_sms" && !await verifySms(target)) return;
            if (currentIdentity.current !== identity) return;
            loadedIdsRef.current.add(id);
            // Re-insert just the dismissed row (grouping re-sorts by created_at).
            setNotifications((prev) => (prev.some((n) => n.id === id) ? prev : [...prev, target]));
            if (!target.read) setUnreadCount((c) => c + 1);
            toast.error("Couldn't delete the notification.");
        }
    }, [user, identity, verifySms]);

    return (
        <NotificationContext.Provider
            value={{
                notifications,
                unreadCount,
                isLoading,
                loadError,
                hasMore,
                isLoadingMore,
                isLoadingMoreUnread,
                retry,
                loadMore,
                loadMoreUnread,
                openSms,
                watchSms,
                markRead,
                markAllRead,
                dismissNotification,
                requestPushPermission,
            }}
        >
            {children}
        </NotificationContext.Provider>
    );
};
