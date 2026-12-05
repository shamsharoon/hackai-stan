import { Err, Ok, type Result } from "ts-results";

import { DB_UTILS } from "@/features/maps/db/dbUtils";
import type { DBError } from "@/server/errors";

// Where a signed-in user starts: their newest map, or Map your network when
// they have none of their own.
export async function getLandingPath(
  userId: string,
): Promise<Result<string, DBError>> {
  const maps = await DB_UTILS.listMapsForViewer(userId);
  if (maps.err) {
    return Err(maps.val);
  }

  // The list is newest first, with the demo map last.
  for (const map of maps.val) {
    if (!map.isDemo) {
      return Ok(`/maps/${map.id}`);
    }
  }

  return Ok("/maps/new");
}
