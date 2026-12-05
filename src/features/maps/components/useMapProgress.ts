"use client";

import { useQuery } from "@tanstack/react-query";

import type { MapProgress } from "@/features/research/types";
import { useTRPC } from "@/trpc/react";

const POLL_MS = 2_000;

function isResearching(progress: MapProgress | undefined): boolean {
  if (progress === undefined) {
    return true;
  }
  return (
    progress.status === "MAPPING" ||
    progress.runs.some((run) => run.status === "RUNNING")
  );
}

export function useMapProgress(mapId: string) {
  const trpc = useTRPC();
  return useQuery(
    trpc.research.progress.queryOptions(
      { mapId },
      {
        staleTime: 0,
        refetchInterval: (query) =>
          isResearching(query.state.data) ? POLL_MS : false,
        refetchIntervalInBackground: false,
      },
    ),
  );
}
