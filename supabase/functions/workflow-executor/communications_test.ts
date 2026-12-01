import assert from "node:assert/strict";
import { authorizeLegacyMessage, WorkflowRecipientOptOut } from "./communications.ts";

Deno.test("legacy handoff binds the execution, node, route and destination and rejects an unverified response", async () => {
  const token = "00000000-0000-4000-8000-000000000001";
  const send = (data: unknown, error: unknown = null) => authorizeLegacyMessage({
    rpc: (name: string, args: unknown) => {
      assert.equal(name, "legacy_workflow_communication_check");
      assert.deepEqual(args, { p_execution: "run", p_node: "step", p_channel: "email", p_destination: "a@example.invalid", p_route: "email" });
      return { data, error };
    },
  }, "run", "step", "email", "a@example.invalid", "email");
  assert.equal(await send({ allowed: true, unsubscribe_token: token }), token);
  await assert.rejects(send({ allowed: true }), /authorization is unavailable/);
  await assert.rejects(send({ issue: "skip:The recipient opted out" }), WorkflowRecipientOptOut);
  await assert.rejects(send({ issue: "Owner agreement missing" }), /Owner agreement missing/);
  await assert.rejects(send(null, { message: "database temporarily unavailable" }), /temporarily unavailable/);
});
