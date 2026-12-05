import { Err, Ok, type Result } from "ts-results";

import { DB_UTILS } from "@/features/maps/db/dbUtils";
import type { DBError } from "@/server/errors";

export async function getLandingPath(
  userId: string,
): Promise<Result<string, DBError>> {
  const maps = await DB_UTILS.listMapsForViewer(userId);
  if (maps.err) {
    return Err(maps.val);
  }

  for (const map of maps.val) {
    if (!map.isDemo) {
      return Ok(`/maps/${map.id}`);
    }
  }

  return Ok("/maps/new");
}
