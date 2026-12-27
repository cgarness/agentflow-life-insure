import assert from "node:assert/strict";
import {
  type Inventory,
  type Path,
  paths,
  requireSmsDrain,
} from "./sms-cutover.ts";

function inventory(): Inventory {
  const settled = () => ({ started: 2, finished: 2, unresolved: 0 });
  return {
    pauseId: "fixture-a",
    ingressClosed: true,
    allInstancesAccountedFor: true,
    legacyRoutingDisabled: true,
    callbacksRetained: true,
    pendingDispatches: 0,
    routes: {
      inbound: settled(),
      direct: settled(),
      shadow: settled(),
      managed: settled(),
      first_use: settled(),
    },
  };
}

Deno.test("A zero managed queue cannot stand in for all in-flight requests", () => {
  for (const path of paths) {
    const state = inventory();
    const counts = state.routes[path];
    counts.started++;
    assert.throws(
      () => requireSmsDrain("fixture-a", state, "receipts"),
      new RegExp(path),
    );
    counts.finished++;
    counts.unresolved++;
    assert.throws(
      () => requireSmsDrain("fixture-a", state, "paused"),
      new RegExp(path),
    );
    counts.unresolved--;
    requireSmsDrain("fixture-a", state, "receipts");
    delete (state.routes as Partial<Record<Path, typeof counts>>)[path];
    assert.throws(
      () => requireSmsDrain("fixture-a", state, "receipts"),
      new RegExp(path),
    );
  }
});

Deno.test("A stale or incomplete freeze cannot authorize a switch in either direction", () => {
  for (const target of ["paused", "receipts"] as const) {
    const ok = inventory();
    requireSmsDrain("fixture-a", ok, target);
    for (
      const change of [
        { ingressClosed: false },
        { allInstancesAccountedFor: false },
        { callbacksRetained: false },
        { legacyRoutingDisabled: false },
        { pendingDispatches: 1 },
        { pauseId: "previous" },
      ]
    ) {
      assert.throws(
        () => requireSmsDrain("fixture-a", { ...ok, ...change }, target),
        /Hold/,
      );
    }
    ok.routes.direct.started = ok.routes.direct.finished = -1;
    assert.throws(() => requireSmsDrain("fixture-a", ok, target), /direct/);
  }
  const unexpected = inventory();
  Object.assign(unexpected.routes, {
    unclassified: { started: 1, finished: 0, unresolved: 0 },
  });
  assert.throws(
    () => requireSmsDrain("fixture-a", unexpected, "receipts"),
    /Hold/,
  );
  assert.throws(
    () => requireSmsDrain("fixture-a", inventory(), "legacy" as "paused"),
    /Hold/,
  );
});
