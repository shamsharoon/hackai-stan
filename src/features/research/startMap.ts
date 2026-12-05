import { Err, Ok, type Result } from "ts-results";

import { MAP_TARGET_COUNT } from "@/config/choices";
import { toAudiencePerson } from "@/features/maps/audience/person";
import type { AudienceSource } from "@/features/maps/audience/source";
import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import type { AudienceMember } from "@/features/maps/types";
import type {
  AutumnClient,
  AutumnFailure,
} from "@/features/research/autumn/client";
import { buildMapResearch } from "@/features/research/autumn/tasks";
import {
  applyCachedResearch,
  findCachedResearch,
} from "@/features/research/cache";
import { DB_UTILS as RESEARCH_DB } from "@/features/research/db/dbUtils";
import { InputError, type DBError } from "@/server/errors";

export type StartMapInput = {
  ownerId: string;
  // Already checked to be web URLs.
  links: string[];
  audience: AudienceSource | null;
};

type StartMapError = InputError | DBError | AutumnFailure;

// "github.com/shamsharoon", from the first link. Falls back to the audience name.
function nameMap(links: string[], audienceName: string | null): string {
  const first = links[0];
  if (first === undefined) {
    return audienceName ?? "My network";
  }
  return first
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

// Starts a map: saves the audience as people at once, reuses cached research,
// and starts one Autumn task for everyone else. The map is READY at once when
// nothing needs research. When Autumn refuses, the map is removed and the
// reason comes back, so nothing is left half made.
export async function startMap(
  input: StartMapInput,
  autumn: AutumnClient,
  now: Date = new Date(),
): Promise<Result<{ mapId: string }, StartMapError>> {
  let members: AudienceMember[] = [];
  if (input.audience !== null) {
    const loaded = await input.audience.load();
    if (loaded.err) {
      return Err(loaded.val);
    }
    members = loaded.val;
  }
  if (members.length === 0 && input.links.length === 0) {
    return Err(
      new InputError(null, "Add your audience or at least one public link."),
    );
  }

  const cached = await findCachedResearch(members, now);
  if (cached.err) {
    return Err(cached.val);
  }

  const map = await MAPS_DB.createMap({
    ownerId: input.ownerId,
    name: nameMap(input.links, input.audience?.name ?? null),
    links: input.links,
    audienceFileName: input.audience?.name ?? null,
  });
  if (map.err) {
    return Err(map.val);
  }
  const mapId = map.val.id;

  const toResearch: AudienceMember[] = [];
  for (const [index, member] of members.entries()) {
    let person = toAudiencePerson(member);
    const cachedResearch = cached.val.get(index);
    if (cachedResearch === undefined) {
      toResearch.push(member);
    } else {
      person = applyCachedResearch(person, cachedResearch);
    }

    const saved = await MAPS_DB.savePerson(mapId, person);
    if (saved.err) {
      await MAPS_DB.deleteOwnedMap(mapId, input.ownerId);
      return Err(saved.val);
    }
  }

  if (toResearch.length === 0 && input.links.length === 0) {
    const ready = await MAPS_DB.markMapReady(mapId);
    if (ready.err) {
      return Err(ready.val);
    }
    return Ok({ mapId });
  }

  const task = buildMapResearch({
    links: input.links,
    audience: toResearch,
    maxConnections: MAP_TARGET_COUNT,
  });
  const started = await autumn.startTask(task);
  if (started.err) {
    await MAPS_DB.deleteOwnedMap(mapId, input.ownerId);
    return Err(started.val);
  }

  const run = await RESEARCH_DB.createRun({
    mapId,
    kind: "MAP_RESEARCH",
    autumnTaskId: started.val.taskId,
  });
  if (run.err) {
    // The task is paid for and nothing will read it, so stop it.
    await autumn.stopTask(started.val.taskId);
    await MAPS_DB.deleteOwnedMap(mapId, input.ownerId);
    return Err(run.val);
  }

  return Ok({ mapId });
}
