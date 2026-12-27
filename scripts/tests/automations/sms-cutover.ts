// Offline release check. These counts must come from the frozen ingress and all
// draining workers. A query of sms_dispatches alone cannot supply this inventory.
export const paths = [
  "inbound",
  "direct",
  "shadow",
  "managed",
  "first_use",
] as const;
export type Path = (typeof paths)[number];
type Counts = { started: number; finished: number; unresolved: number };
export type Inventory = {
  pauseId: string;
  ingressClosed: boolean;
  allInstancesAccountedFor: boolean;
  legacyRoutingDisabled: boolean;
  callbacksRetained: boolean;
  pendingDispatches: number;
  routes: Record<Path, Counts>;
};

export function requireSmsDrain(
  pauseId: string,
  inventory: Inventory,
  target: "receipts" | "paused",
) {
  if (
    !pauseId?.trim() || inventory?.pauseId !== pauseId ||
    inventory.ingressClosed !== true ||
    inventory.allInstancesAccountedFor !== true ||
    inventory.legacyRoutingDisabled !== true ||
    inventory.callbacksRetained !== true ||
    inventory.pendingDispatches !== 0 || !inventory.routes ||
    Object.keys(inventory.routes).some((name) =>
      !paths.some((path) => name === path)
    ) ||
    (target !== "receipts" && target !== "paused")
  ) {
    throw Error(
      "Hold SMS transition. Verify the pause, callback retention, routing and dispatch inventory.",
    );
  }
  for (const path of paths) {
    const counts = inventory.routes?.[path];
    if (
      !counts || !Number.isSafeInteger(counts.started) || counts.started < 0 ||
      counts.finished !== counts.started || counts.unresolved !== 0
    ) {
      throw Error("Hold SMS transition. Drain and reconcile " + path + ".");
    }
  }
}

// Read an aggregate snapshot on stdin. No database, environment, network,
// file or deployment permissions. This cannot pause a worker or prove origin.
if (import.meta.main) {
  const [pauseId, target] = Deno.args;
  if (
    Deno.args.length !== 2 || (target !== "paused" && target !== "receipts")
  ) {
    throw Error("Expected a pause ID and either paused or receipts.");
  }
  let inventory: Inventory;
  try {
    inventory = JSON.parse(await new Response(Deno.stdin.readable).text());
  } catch {
    throw Error("Hold SMS transition. Expected a valid inventory.");
  }
  requireSmsDrain(pauseId, inventory, target);
  console.log(
    "Inventory checks passed. Routing and release state are unchanged.",
  );
}
