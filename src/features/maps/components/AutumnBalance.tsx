"use client";

import { useQuery } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/react";

export function AutumnBalance() {
  const trpc = useTRPC();
  const credits = useQuery(
    trpc.research.credits.queryOptions(undefined, { retry: false }),
  );

  if (credits.isPending) {
    return null;
  }

  const remaining = credits.data?.remaining ?? null;
  return (
    <span data-testid="autumn-credits" className="tabular-nums">
      {" · "}
      {remaining === null
        ? "balance unavailable"
        : `${Math.round(remaining).toLocaleString("en-US")} credits left`}
    </span>
  );
}
