import { Err, Ok, type Result } from "ts-results";

import { describeNiche } from "@/features/grow/niche";
import type { GrowStart } from "@/features/grow/types";
import type {
  AutumnClient,
  AutumnFailure,
} from "@/features/research/autumn/client";
import { buildGrow } from "@/features/research/autumn/tasks";
import { startRunOnce } from "@/features/research/startRunOnce";
import { toRunProgress } from "@/features/research/types";
import { loadNoPathSearch } from "@/features/search/noPathSearch";
import type {
  DBError,
  InputError,
  NotConnectedError,
  NotFoundError,
} from "@/server/errors";

type GrowError = DBError | NotFoundError | InputError | AutumnFailure;

// Makes sure the Grow research for a no-path search has been started, and
// returns its run. Safe to call again and again: the task is paid for once per
// map and target. With Autumn not connected, and on the shared demo map,
// nothing starts and Grow your network works from the map alone.
export async function startGrow(
  input: { viewerId: string; searchId: string },
  autumn: Result<AutumnClient, NotConnectedError>,
): Promise<Result<GrowStart, GrowError>> {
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

  const started = await startRunOnce(
    {
      mapId: map.id,
      searchId: search.searchId,
      kind: "GROW",
      targetName: search.target.name,
      task: buildGrow({
        targetName: search.target.name,
        goal: search.goal,
        niche: describeNiche(people, map.links),
      }),
    },
    autumn.val,
  );
  if (started.err) {
    return Err(started.val);
  }
  return Ok({ state: "started", run: toRunProgress(started.val) });
}
