import { env } from "@/env";

export type ModelStatus = "connected" | "not_connected";

export function modelStatus(): ModelStatus {
  if (env.OPENROUTER_API_KEY !== undefined) {
    return "connected";
  }
  return "not_connected";
}
