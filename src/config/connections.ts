import "server-only";

import { env } from "@/env";

// Which outside services this server can reach, read from env only. Nothing
// here calls a service. "fake" is the stand-in used by browser tests.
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

// The app does not start without the Supabase URL and anon key, so a running
// server always has them.
export function supabaseStatus(): ConnectionStatus {
  return "connected";
}
