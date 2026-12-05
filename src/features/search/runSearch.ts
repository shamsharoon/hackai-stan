import "server-only";

import { Err, Ok, type Result } from "ts-results";

import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import type { Goal, MapPerson } from "@/features/maps/types";
import {
  DB_UTILS as SEARCH_DB,
  type SavedSearch,
} from "@/features/search/db/dbUtils";
import { findConnection } from "@/features/search/findConnection";
import type { DBError, NotFoundError } from "@/server/errors";

export type RunSearchInput = {
  viewerId: string;
  // Signs the draft ask.
  creatorName: string;
  // Null means the viewer's newest ready map, or the demo map.
  mapId: string | null;
  query: string;
  goal: Goal;
};

export type RunSearchOutput = {
  search: SavedSearch;
  // The name of the map that was searched.
  mapName: string;
  people: MapPerson[];
};

// The one entry point for a search. The web page, the MCP tool and the in-app
// agent all call this, so they load the same map and return the same top path.
export async function runSearch(
  input: RunSearchInput,
): Promise<Result<RunSearchOutput, DBError | NotFoundError>> {
  let mapId = input.mapId;
  if (mapId === null) {
    const latest = await MAPS_DB.getLatestReadyMapForUser(input.viewerId);
    if (latest.err) {
      return Err(latest.val);
    }
    mapId = latest.val.id;
  }

  const loaded = await MAPS_DB.getMapForViewer(mapId, input.viewerId);
  if (loaded.err) {
    return Err(loaded.val);
  }

  const found = await findConnection({
    people: loaded.val.people,
    query: input.query,
    goal: input.goal,
    creatorName: input.creatorName,
  });

  const saved = await SEARCH_DB.saveSearch({
    mapId,
    userId: input.viewerId,
    goal: input.goal,
    query: input.query,
    target: found.target,
    outcome: found.outcome,
    paths: found.paths,
    draft: found.draft,
  });
  if (saved.err) {
    return Err(saved.val);
  }

  return Ok({
    search: {
      searchId: saved.val.searchId,
      mapId,
      goal: input.goal,
      query: input.query,
      target: found.target,
      outcome: found.outcome,
      paths: found.paths,
      draft: found.draft,
    },
    mapName: loaded.val.map.name,
    people: loaded.val.people,
  });
}

// The name that signs an ask when the viewer has not given one.
export function creatorNameFromEmail(email: string): string {
  const localPart = email.split("@")[0] ?? "";
  const firstWord = localPart.split(/[._+\-\d]/)[0] ?? "";
  if (firstWord.length === 0) {
    return "Me";
  }
  return firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
}
