import type { MapStatus } from "@/features/maps/types";

export type RunKind = "MAP_RESEARCH" | "PAST_JOBS" | "SECOND_HOP" | "GROW";
export type RunStatus = "RUNNING" | "DONE" | "FAILED";

// One Autumn turn, as saved. A RUNNING run with no task id is owed a start:
// the run before it finished, and its follow-up has not reached Autumn yet.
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
  // This run's own share. Autumn counts credits per task, across every turn.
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

// What the progress screen shows. Read fresh on every poll.
export type MapProgress = {
  mapId: string;
  status: MapStatus;
  failureReason: string | null;
  creditsUsed: number;
  peopleCount: number;
  // Newest first.
  newestPeople: { id: string; name: string }[];
  // Oldest first: research, then past jobs.
  runs: RunProgress[];
  // Why this poll could not reach Autumn, when it could not. The saved
  // progress above is still true, and the next poll tries again.
  autumnError: string | null;
};
