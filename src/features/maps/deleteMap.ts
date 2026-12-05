import { Err, Ok, type Result } from "ts-results";

import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import type { AutumnClient } from "@/features/research/autumn/client";
import { DB_UTILS as RESEARCH_DB } from "@/features/research/db/dbUtils";
import type { DBError, NotFoundError } from "@/server/errors";

// Deletes a map with its people, runs and searches, then stops any Autumn task
// still running for it, so a deleted map stops costing credits. Cached people
// stay: they belong to the graph cache, not to the map. `autumn` is null when
// Autumn is not connected.
export async function deleteMap(
  mapId: string,
  ownerId: string,
  autumn: AutumnClient | null,
): Promise<Result<void, DBError | NotFoundError>> {
  // Read the tasks first. Deleting the map deletes its runs.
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
    // The map is gone either way. A task that will not stop ends on its own.
    await autumn.stopTask(taskId);
  }
  return Ok.EMPTY;
}
