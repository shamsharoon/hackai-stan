import { Err, Ok, type Result } from "ts-results";

import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import type { AutumnClient } from "@/features/research/autumn/client";
import { DB_UTILS as RESEARCH_DB } from "@/features/research/db/dbUtils";
import type { DBError, NotFoundError } from "@/server/errors";

export async function deleteMap(
  mapId: string,
  ownerId: string,
  autumn: AutumnClient | null,
): Promise<Result<void, DBError | NotFoundError>> {
  const runs = await RESEARCH_DB.listRuns(mapId);
  if (runs.err) {
    return Err(runs.val);
  }

  const deleted = await MAPS_DB.deleteOwnedMap(mapId, ownerId);
  if (deleted.err) {
    return Err(deleted.val);
  }
  if (autumn === null) {
    return Ok.EMPTY;
  }

  const taskIds: string[] = [];
  for (const run of runs.val) {
    const taskId = run.autumnTaskId;
    if (
      run.status === "RUNNING" &&
      taskId !== null &&
      !taskIds.includes(taskId)
    ) {
      taskIds.push(taskId);
    }
  }
  for (const taskId of taskIds) {
    await autumn.stopTask(taskId);
  }
  return Ok.EMPTY;
}
