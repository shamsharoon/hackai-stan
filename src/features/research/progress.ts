import { Err, Ok, type Result } from "ts-results";

import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import { advanceRuns } from "@/features/research/advanceRuns";
import type { AutumnClient } from "@/features/research/autumn/client";
import { DB_UTILS as RESEARCH_DB } from "@/features/research/db/dbUtils";
import type { MapProgress, RunProgress } from "@/features/research/types";
import {
  DBError,
  type NotConnectedError,
  type NotFoundError,
} from "@/server/errors";

// One poll of the progress screen: move the map's research forward a step,
// then read back where it stands. Only the map's owner may ask.
export async function getMapProgress(
  mapId: string,
  ownerId: string,
  autumn: Result<AutumnClient, NotConnectedError>,
): Promise<Result<MapProgress, DBError | NotFoundError>> {
  const owned = await MAPS_DB.getOwnedMapProgress(mapId, ownerId);
  if (owned.err) {
    return Err(owned.val);
  }

  // A poll that cannot reach Autumn still answers with what is saved.
  let autumnError: string | null = null;
  if (autumn.err) {
    autumnError = autumn.val.message;
  } else {
    const advanced = await advanceRuns(mapId, autumn.val);
    if (advanced.err) {
      if (advanced.val instanceof DBError) {
        return Err(advanced.val);
      }
      autumnError = advanced.val.message;
    }
  }

  const progress = await MAPS_DB.getOwnedMapProgress(mapId, ownerId);
  if (progress.err) {
    return Err(progress.val);
  }
  const savedRuns = await RESEARCH_DB.listRuns(mapId);
  if (savedRuns.err) {
    return Err(savedRuns.val);
  }

  const runs: RunProgress[] = [];
  let isRunning = false;
  for (const run of savedRuns.val) {
    if (run.status === "RUNNING") {
      isRunning = true;
    }
    runs.push({
      id: run.id,
      kind: run.kind,
      status: run.status,
      message: run.message,
      rowsSaved: run.rowsSaved,
      creditsUsed: run.creditsUsed,
      error: run.error,
    });
  }

  const { map, newestPeople } = progress.val;
  return Ok({
    mapId: map.id,
    status: map.status,
    failureReason: map.failureReason,
    creditsUsed: map.creditsUsed,
    peopleCount: map.peopleCount,
    newestPeople,
    runs,
    autumnError: isRunning ? autumnError : null,
  });
}
