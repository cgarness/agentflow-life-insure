import React, { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrganization } from "@/hooks/useOrganization";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Headphones, RefreshCw, Info } from "lucide-react";

interface ActiveCall {
  id: string;
  agent_name: string;
  contact_name: string;
  contact_phone: string;
  direction: string;
  status: string;
  created_at: string;
  started_at: string | null;
  duration: number;
}

const ACTIVE_STATUSES = new Set(["ringing", "connected", "in-progress"]);

const CallMonitoring: React.FC = () => {
  const { organizationId } = useOrganization();
  const [calls, setCalls] = useState<ActiveCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [functionUnavailable, setFunctionUnavailable] = useState(false);
  const [revision, setRevision] = useState(0);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let current = true;
    let request = 0;
    let removedWhileReading: Set<string> | null = null;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    setConnected(false);
    setLoading(true);
    setFunctionUnavailable(false);

    async function fetchCalls() {
      const id = ++request;
      const removed = new Set<string>();
      removedWhileReading = removed;
      try {
        const { data, error } = await supabase.functions.invoke("get-active-calls", {
          body: { organization_id: organizationId },
        });
        if (!current || id !== request) return false;
        if (error || !Array.isArray(data)) throw new Error("Live calls unavailable");
        setCalls(data.filter(call => !removed.has(call.id)));
        setFunctionUnavailable(false);
        return true;
      } catch {
        if (current && id === request) {
          setCalls([]);
          setFunctionUnavailable(true);
        }
        return false;
      } finally {
        if (current && id === request) {
          removedWhileReading = null;
          setLoading(false);
        }
      }
    }

    async function start() {
      if (!organizationId) {
        setFunctionUnavailable(true);
        setCalls([]);
        setLoading(false);
        return;
      }
      if (!await fetchCalls() || !current) return;
      channel = supabase.channel(`active-calls-${organizationId}`).on(
        "postgres_changes",
        { event: "*", schema: "public", table: "calls", filter: `organization_id=eq.${organizationId}` },
        event => {
          if (!current) return;
          const row = (event.eventType === "DELETE" ? event.old : event.new) as Partial<ActiveCall>;
          if (!row?.id) return;
          if (event.eventType !== "DELETE" && ACTIVE_STATUSES.has(row.status ?? "")) {
            void fetchCalls();
            return;
          }
          removedWhileReading?.add(row.id);
          setCalls(previous => previous.filter(call => call.id !== row.id));
        },
      ).subscribe(status => {
        if (current) setConnected(status === "SUBSCRIBED");
      });
    }

    void start();
    return () => {
      current = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [organizationId, revision]);

  function refresh() {
    setLoading(true);
    setFunctionUnavailable(false);
    setRevision(value => value + 1);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-foreground">Live calls</h3>
        {!functionUnavailable && (
          <Button variant="outline" size="sm" className="min-h-11 sm:min-h-9" disabled={loading} onClick={refresh}>
            <RefreshCw className="mr-2 h-4 w-4" />Refresh
          </Button>
        )}
      </div>

      {/* Table / states */}
      {functionUnavailable ? (
        <div className="flex items-start gap-3 bg-muted/40 border border-border rounded-xl p-4">
          <Info className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm text-foreground">
              Live calls are temporarily unavailable.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={refresh}>
            <RefreshCw className="w-4 h-4 mr-1" /> Retry
          </Button>
        </div>
      ) : loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 rounded-lg" />
          ))}
        </div>
      ) : calls.length === 0 ? (
        <div className="bg-accent/50 rounded-xl p-12 text-center">
          <Headphones className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <h4 className="font-semibold text-foreground mb-1">No active calls right now</h4>
          {connected && <p className="text-sm text-muted-foreground">Live calls will appear here automatically.</p>}
        </div>
      ) : (
        <div className="overflow-x-auto border rounded-xl">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-2 py-3 text-left font-medium text-muted-foreground sm:px-4">Agent</th>
                <th className="px-2 py-3 text-left font-medium text-muted-foreground sm:px-4">Contact</th>
                <th className="hidden px-4 py-3 text-left font-medium text-muted-foreground sm:table-cell">Phone</th>
                <th className="hidden px-4 py-3 text-left font-medium text-muted-foreground sm:table-cell">Direction</th>
                <th className="px-2 py-3 text-left font-medium text-muted-foreground sm:px-4">Duration</th>
              </tr>
            </thead>
            <tbody>
              {calls.map((c) => (
                <LiveCallRow key={c.id} call={c} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const LiveCallRow: React.FC<{ call: ActiveCall }> = ({ call }) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const startIso = call.started_at ?? call.created_at;
    const start = new Date(startIso).getTime();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [call.started_at, call.created_at]);

  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;

  return (
    <tr className="border-b last:border-0 hover:bg-muted/30">
      <td className="break-words px-2 py-3 font-medium text-foreground sm:px-4">
        {call.agent_name}
        <span className="block text-xs font-normal capitalize text-muted-foreground sm:hidden">{call.direction}</span>
      </td>
      <td className="break-words px-2 py-3 text-foreground sm:px-4">
        {call.contact_name}
        <span className="block text-xs text-muted-foreground sm:hidden">{call.contact_phone}</span>
      </td>
      <td className="hidden px-4 py-3 text-xs tabular-nums text-muted-foreground sm:table-cell">{call.contact_phone}</td>
      <td className="hidden px-4 py-3 text-xs capitalize text-muted-foreground sm:table-cell">{call.direction}</td>
      <td className="whitespace-nowrap px-2 py-3 text-xs tabular-nums sm:px-4">{m}m {s}s</td>
    </tr>
  );
};

export default CallMonitoring;
