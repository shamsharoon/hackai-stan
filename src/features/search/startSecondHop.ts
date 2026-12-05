import { Err, Ok, type Result } from "ts-results";

import { isSmallNetwork } from "@/features/grow/network";
import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import type { MapPerson } from "@/features/maps/types";
import type {
  AutumnClient,
  AutumnFailure,
} from "@/features/research/autumn/client";
import { buildSecondHop } from "@/features/research/autumn/tasks";
import { startRunOnce } from "@/features/research/startRunOnce";
import { toRunProgress, type RunProgress } from "@/features/research/types";
import type { SavedSearch } from "@/features/search/db/dbUtils";
import { loadNoPathSearch } from "@/features/search/noPathSearch";
import { searchPeople } from "@/features/search/searchPeople";
import {
  pickConnections,
  type SecondHopPick,
} from "@/features/search/secondHopPicks";
import type {
  DBError,
  InputError,
  NotConnectedError,
  NotFoundError,
} from "@/server/errors";

export type SecondHopSkipReason =
  "not_connected" | "demo_map" | "small_network";

export type SecondHopState =
  | { state: "skipped"; reason: SecondHopSkipReason }
  | { state: "running"; run: RunProgress; picks: SecondHopPick[] }
  | { state: "found" }
  | { state: "empty"; creditsUsed: number }
  | { state: "failed"; reason: string; creditsUsed: number };

type SecondHopError = DBError | NotFoundError | InputError | AutumnFailure;

const FAILED_REASON = "The second hop could not finish.";

function hasPathNow(people: MapPerson[], search: SavedSearch): boolean {
  for (const query of [search.query, search.target.name]) {
    const found = searchPeople({
      people,
      query,
      goal: search.goal,
      creatorName: "",
    });
    if (found.outcome !== "none") {
      return true;
    }
  }
  return false;
}

export async function startSecondHop(
  input: { viewerId: string; searchId: string },
  autumn: Result<AutumnClient, NotConnectedError>,
  now: Date = new Date(),
): Promise<Result<SecondHopState, SecondHopError>> {
  const loaded = await loadNoPathSearch(input.viewerId, input.searchId);
  if (loaded.err) {
    return Err(loaded.val);
  }
  const { search, map, people } = loaded.val;

  if (autumn.err) {
    return Ok({ state: "skipped", reason: "not_connected" });
  }
  if (map.isDemo) {
    return Ok({ state: "skipped", reason: "demo_map" });
  }
  if (isSmallNetwork(people)) {
    return Ok({ state: "skipped", reason: "small_network" });
  }

  const picks = pickConnections(people, now);
  const started = await startRunOnce(
    {
      mapId: map.id,
      searchId: search.searchId,
      kind: "SECOND_HOP",
      targetName: search.target.name,
      task: buildSecondHop({
        targetName: search.target.name,
        connections: picks,
      }),
    },
    autumn.val,
  );
  if (started.err) {
    return Err(started.val);
  }
  const run = started.val;

  if (run.status === "RUNNING") {
    return Ok({ state: "running", run: toRunProgress(run), picks });
  }
  if (run.status === "FAILED") {
    return Ok({
      state: "failed",
      reason: run.error ?? FAILED_REASON,
      creditsUsed: run.creditsUsed,
    });
  }

  const peopleNow = await MAPS_DB.listPeople(map.id);
  if (peopleNow.err) {
    return Err(peopleNow.val);
  }
  if (hasPathNow(peopleNow.val, search)) {
    return Ok({ state: "found" });
  }
  return Ok({ state: "empty", creditsUsed: run.creditsUsed });
}
