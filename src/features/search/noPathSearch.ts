import { Err, Ok, type Result } from "ts-results";

import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import type { MapPerson, MapSummary } from "@/features/maps/types";
import {
  DB_UTILS as SEARCH_DB,
  type SavedSearch,
} from "@/features/search/db/dbUtils";
import { InputError, type DBError, type NotFoundError } from "@/server/errors";

export type NoPathSearch = {
  search: SavedSearch;
  map: MapSummary;
  people: MapPerson[];
};

// A search that found no path, with its map as the viewer may read it. The
// second hop and Grow your network both start from here.
export async function loadNoPathSearch(
  viewerId: string,
  searchId: string,
): Promise<Result<NoPathSearch, DBError | NotFoundError | InputError>> {
  const search = await SEARCH_DB.getSearch(searchId);
  if (search.err) {
    return Err(search.val);
  }
  if (search.val.outcome !== "none") {
    return Err(new InputError(null, "That search already found a path."));
  }

  const loaded = await MAPS_DB.getMapForViewer(search.val.mapId, viewerId);
  if (loaded.err) {
    return Err(loaded.val);
  }

  return Ok({
    search: search.val,
    map: loaded.val.map,
    people: loaded.val.people,
  });
}
