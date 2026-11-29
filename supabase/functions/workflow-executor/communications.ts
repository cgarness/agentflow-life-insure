import type { Db } from "../_shared/a2p/types.ts";
import { UUID } from "../_shared/sms/wire.ts";

export class WorkflowRecipientOptOut extends Error {}

export async function authorizeLegacyMessage(
  db: Db, executionId: string, nodeId: string, channel: "email" | "sms", destination: string,
  route: "check" | "email" | "enrolled_sms" | "legacy_sms",
): Promise<string | null> {
  const { data, error } = await db.rpc("legacy_workflow_communication_check", {
    p_execution: executionId, p_node: nodeId, p_channel: channel, p_destination: destination, p_route: route,
  });
  if (error) throw new Error(error.message);
  if (typeof data?.issue === "string") {
    if (data.issue.startsWith("skip:")) throw new WorkflowRecipientOptOut(data.issue.slice(5));
    throw new Error(data.issue);
  }
  if (data?.allowed !== true || (route === "email" && !UUID.test(data.unsubscribe_token ?? ""))) {
    throw new Error("Workflow message authorization is unavailable.");
  }
  return data.unsubscribe_token ?? null;
}
