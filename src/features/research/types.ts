import type { MapStatus } from "@/features/maps/types";

export const NEVER_STARTED_REASON = "Mapping did not start. Try again.";

export type RunKind = "MAP_RESEARCH" | "PAST_JOBS" | "SECOND_HOP" | "GROW";
export type RunStatus = "RUNNING" | "DONE" | "FAILED";

export type ResearchRun = {
  id: string;
  mapId: string;
  searchId: string | null;
  kind: RunKind;
  status: RunStatus;
  autumnTaskId: string | null;
  rowsCursor: string | null;
  message: string | null;
  rowsSaved: number;
  creditsUsed: number;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type RunProgress = Pick<
  ResearchRun,
  | "id"
  | "kind"
  | "status"
  | "message"
  | "rowsSaved"
  | "creditsUsed"
  | "error"
  | "createdAt"
>;

export function toRunProgress(run: ResearchRun): RunProgress {
  return {
    id: run.id,
    kind: run.kind,
    status: run.status,
    message: run.message,
    rowsSaved: run.rowsSaved,
    creditsUsed: run.creditsUsed,
    error: run.error,
    createdAt: run.createdAt,
  };
}

export type MapProgress = {
  mapId: string;
  status: MapStatus;
  failureReason: string | null;
  creditsUsed: number;
  peopleCount: number;
  newestPeople: { id: string; name: string }[];
  runs: RunProgress[];
  autumnError: string | null;
};
