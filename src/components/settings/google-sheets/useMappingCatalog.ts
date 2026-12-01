import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { SheetsContext } from "@/lib/google-sheets/schema";
import type { CatalogState } from "./MappingStepV2";

/** One dialog lifetime belongs to one source, agency, user and authority level. */
export function useMappingCatalog(context: UseQueryResult<SheetsContext>) {
  const [catalog, setCatalog] = useState<CatalogState>({ status: "loading" });
  const request = useRef(0);
  const confirmedAt = useRef(0);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const refetch = context.refetch;
  const refresh = useCallback(async () => {
    if (!mounted.current) return null;
    const current = ++request.current;
    try {
      const result = await refetch();
      if (!mounted.current || current !== request.current) return null;
      // TanStack can resolve an error with data from an earlier request.
      if (result.isSuccess && result.fetchStatus === "idle" && result.data) {
        confirmedAt.current = result.dataUpdatedAt;
        setCatalog({ status: "ready", context: result.data });
        return result.data;
      }
    } catch {
      // A rejected refetch requires the same retry as a resolved error.
    }
    if (mounted.current && current === request.current) {
      setCatalog((previous) => previous.status === "ready"
        ? { status: "ready", refreshFailed: true, context: { ...previous.context, custom_fields: [] } }
        : { status: "error" });
    }
    return null;
  }, [refetch]);

  useEffect(() => { void refresh(); }, [refresh]);
  // A failed background query also invalidates catalog choices.
  let current = catalog;
  if (context.isError) {
    current = catalog.status === "ready" && context.data
      ? { status: "ready", refreshFailed: true, context: { ...catalog.context, custom_fields: [] } }
      : { status: "error" };
  } else if (catalog.status === "ready" && context.isSuccess && context.dataUpdatedAt > confirmedAt.current) {
    // Keep subsequent successful reads on this identity's query visible in the open dialog.
    current = { status: "ready", context: context.data };
  }
  return { catalog: current, refresh };
}
