import { createHash } from "node:crypto";

import { Err, Ok, type Result } from "ts-results";

import { toEntityKey } from "@/features/maps/keys";
import type {
  AutumnClient,
  AutumnFailure,
  AutumnStartInput,
} from "@/features/research/autumn/client";
import { DB_UTILS as RESEARCH_DB } from "@/features/research/db/dbUtils";
import type { ResearchRun, RunKind } from "@/features/research/types";
import { NotFoundError, type DBError } from "@/server/errors";

export type StartRunOnceInput = {
  mapId: string;
  searchId: string;
  kind: RunKind;
  targetName: string;
  task: AutumnStartInput;
};

function onceRunId(mapId: string, kind: RunKind, targetName: string): string {
  const key = [mapId, kind, toEntityKey(targetName)].join(":");
  const hash = createHash("sha256").update(key).digest("hex");
  return `run_${hash.slice(0, 24)}`;
}

export async function startRunOnce(
  input: StartRunOnceInput,
  autumn: AutumnClient,
): Promise<Result<ResearchRun, DBError | NotFoundError | AutumnFailure>> {
  const runId = onceRunId(input.mapId, input.kind, input.targetName);
  const claimed = await RESEARCH_DB.createOwedRun({
    id: runId,
    mapId: input.mapId,
    searchId: input.searchId,
    kind: input.kind,
  });
  if (claimed.err) {
    return Err(claimed.val);
  }
  if (!claimed.val.created) {
    return Ok(claimed.val.run);
  }

  const started = await autumn.startTask(input.task);
  if (started.err) {
    await RESEARCH_DB.removeUnstartedRun(runId);
    return Err(started.val);
  }

  const recorded = await RESEARCH_DB.setRunTask(runId, started.val.taskId);
  if (recorded.err) {
    return Err(recorded.val);
  }
  if (recorded.val) {
    return Ok({ ...claimed.val.run, autumnTaskId: started.val.taskId });
  }

  await autumn.stopTask(started.val.taskId);
  const current = await RESEARCH_DB.findRun(runId);
  if (current.err) {
    return Err(current.val);
  }
  if (current.val === null) {
    return Err(new NotFoundError("That research is gone."));
  }
  return Ok(current.val);
}
