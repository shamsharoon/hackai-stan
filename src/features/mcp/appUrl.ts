import "server-only";

import { headers } from "next/headers";

import { env } from "@/env";

// The address a client outside the browser uses to reach this app. APP_URL
// wins when it is set. Otherwise it is the address this request came in on.
export async function appUrl(): Promise<string> {
  if (env.APP_URL !== undefined) {
    return env.APP_URL.replace(/\/+$/, "");
  }

  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host") ??
    requestHeaders.get("host") ??
    "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host}`;
}
