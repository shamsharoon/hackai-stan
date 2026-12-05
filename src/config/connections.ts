import "server-only";

import { env } from "@/env";

export type ConnectionStatus = "connected" | "fake" | "not_connected";

export const CONNECTION_LABELS: Record<ConnectionStatus, string> = {
  connected: "connected",
  fake: "test mode",
  not_connected: "not connected",
};

export function autumnStatus(): ConnectionStatus {
  if (env.AUTUMN_FAKE === "1") {
    return "fake";
  }
  if (env.AUTUMN_API_KEY !== undefined) {
    return "connected";
  }
  return "not_connected";
}

export function modelStatus(): ConnectionStatus {
  if (env.OPENROUTER_API_KEY !== undefined) {
    return "connected";
  }
  return "not_connected";
}

export function supabaseStatus(): ConnectionStatus {
  return "connected";
}
