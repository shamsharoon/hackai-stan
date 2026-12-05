import type { EveToolPart } from "eve/react";

import {
  connectionResultSchema,
  FIND_CONNECTION_TOOL,
  type ConnectionResult,
} from "@/features/agent/connectionResult";

// What the chat draws for one tool call of the agent.
export type ToolCallView =
  | { kind: "looking" }
  | { kind: "result"; result: ConnectionResult }
  | { kind: "failed" }
  // A call the chat has nothing to show for.
  | { kind: "hidden" };

export function toToolCallView(part: EveToolPart): ToolCallView {
  if (part.name !== FIND_CONNECTION_TOOL) {
    return { kind: "hidden" };
  }

  if (
    part.state === "failed" ||
    part.state === "rejected" ||
    part.state === "cancelled"
  ) {
    return { kind: "failed" };
  }
  if (part.state !== "completed") {
    return { kind: "looking" };
  }

  const result = connectionResultSchema.safeParse(part.output);
  if (!result.success) {
    return { kind: "failed" };
  }
  return { kind: "result", result: result.data };
}
