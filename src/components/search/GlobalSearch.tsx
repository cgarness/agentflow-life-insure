import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { Search, X, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import SearchResultsDropdown from "./SearchResultsDropdown";

export type SearchResult = {
  result_type: "lead" | "client" | "recruit" | "campaign" | "conversation";
  id: string;
  title: string;
  subtitle: string;
  match_field: string;
  relevance: number;
};

const querySchema = z.string().trim().min(2).max(100);

function buildRoute(result: SearchResult): string {
  if (result.result_type === "campaign") return `/campaigns/${result.id}`;
  if (result.result_type === "conversation") return `/conversations?call=${result.id}`;
  // Deep-link directly to the contact record (routes added 2026-05-05).
  return `/${result.result_type}s/${result.id}`;
}

const GlobalSearch: React.FC = () => {
  const { user, realProfile: profile, isRealProfilePending, isImpersonating } = useAuth();
  if (isImpersonating || isRealProfilePending || !user || !profile?.organization_id ||
      profile.status !== "Active" || profile.id !== user.id) return null;

  // Remount before any previous viewer's query, rows or keyboard target can render.
  const scope = [user.id, profile.organization_id, profile.role, profile.is_super_admin, profile.upline_id, profile.team_id];
  return <SearchField key={JSON.stringify(scope)} />;
};

const rowKey = (row: SearchResult) => row.result_type + ":" + row.id;

const SearchField: React.FC = () => {
  const [query, setQuery] = useState("");
  const [reply, setReply] = useState<SearchResult[] | "unavailable" | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const parsed = querySchema.safeParse(query);
  const term = open && parsed.success ? parsed.data : null;
  const results = Array.isArray(reply) ? reply : [];
  const activeIdx = results.findIndex(row => rowKey(row) === active);

  const dismiss = useCallback(() => {
    setOpen(false);
    setReply(null);
    setActive(null);
  }, []);

  useLayoutEffect(() => {
    setActive(null);
    setReply(null);
    if (!term) return;
    let current: AbortController | undefined;
    let interval: number | undefined;

    // Re-check only while the menu is open. A transfer may hide a record from its
    // old owner without a Realtime event. A stalled check must also expire its rows.
    const check = async () => {
      if (current) {
        current.abort();
        setReply("unavailable");
        setActive(null);
      }
      current = new AbortController();
      const { signal } = current;
      let next: SearchResult[] | "unavailable" = "unavailable";
      try {
        const { data, error } = await supabase.rpc("global_search", { search_query: term }).abortSignal(signal);
        if (!error && Array.isArray(data)) next = data as SearchResult[];
      } catch {
        // Clear stale matches on transport errors. Retry while open.
      }
      if (signal.aborted) return;
      current = undefined;
      setReply(next);
      setActive(key => Array.isArray(next) && next.some(row => rowKey(row) === key) ? key : null);
    };

    const debounce = window.setTimeout(() => {
      void check();
      interval = window.setInterval(check, 2000);
    }, 250);
    return () => {
      window.clearTimeout(debounce);
      window.clearInterval(interval);
      current?.abort();
    };
  }, [term]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) dismiss();
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("visibilitychange", dismiss);
    window.addEventListener("blur", dismiss);
    window.addEventListener("offline", dismiss);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("visibilitychange", dismiss);
      window.removeEventListener("blur", dismiss);
      window.removeEventListener("offline", dismiss);
    };
  }, [open, dismiss]);

  const clearSearch = () => { dismiss(); setQuery(""); };

  const handleSelect = (result: SearchResult) => {
    clearSearch();
    navigate(buildRoute(result));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { dismiss(); return; }
    if (!term || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(rowKey(results[Math.min(activeIdx + 1, results.length - 1)]));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(rowKey(results[Math.max(activeIdx - 1, 0)]));
    } else if (e.key === "Enter" && activeIdx >= 0) {
      handleSelect(results[activeIdx]);
    }
  };

  return (
    <div
      ref={containerRef}
      className="flex-1 max-w-lg mx-auto relative"
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) dismiss(); }}
    >
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
        <input
          type="text"
          placeholder="Search contacts, campaigns, conversations..."
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          className="w-full h-9 pl-9 pr-8 rounded-lg bg-muted text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 sidebar-transition"
        />
        {term && reply === null ? (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground animate-spin pointer-events-none" />
        ) : query ? (
          <button onClick={clearSearch} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
            <X className="w-3.5 h-3.5" />
          </button>
        ) : null}
      </div>
      {term && reply === "unavailable" && (
        <p role="status" className="absolute top-full mt-2 w-full bg-card border rounded-lg shadow-lg p-4 z-50 text-sm text-muted-foreground">
          Search unavailable. Retrying…
        </p>
      )}
      {term && Array.isArray(reply) && (
        <SearchResultsDropdown
          results={results}
          query={query}
          activeIdx={activeIdx}
          onSelect={handleSelect}
        />
      )}
    </div>
  );
};

export default GlobalSearch;
