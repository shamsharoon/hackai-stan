import { env } from "@/env";

export type ClaudeStatus = "connected" | "not_connected";

export function claudeStatus(): ClaudeStatus {
  if (env.ANTHROPIC_API_KEY !== undefined) {
    return "connected";
  }
  return "not_connected";
}
