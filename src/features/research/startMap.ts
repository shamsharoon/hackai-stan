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
import { NEVER_STARTED_REASON } from "@/features/research/types";
import { DBError, InputError } from "@/server/errors";

export type StartMapInput = {
  ownerId: string;
  links: string[];
  audience: AudienceSource | null;
};

type StartMapError = InputError | DBError | AutumnFailure;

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

  const claimed = await RESEARCH_DB.claimMapStart({
    ownerId: input.ownerId,
    name: nameMap(input.links, input.audience?.name ?? null),
    links: input.links,
    audienceFileName: input.audience?.name ?? null,
  });
  if (claimed.err) {
    return Err(claimed.val);
  }
  const { mapId, runId } = claimed.val;
  if (!claimed.val.created) {
    return Ok({ mapId });
  }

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
    const cleared = await RESEARCH_DB.removeUnstartedRun(runId);
    if (cleared.err) {
      return Err(cleared.val);
    }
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

  const recorded = await RESEARCH_DB.setRunTask(runId, started.val.taskId);
  if (recorded.err) {
    await autumn.stopTask(started.val.taskId);
    await MAPS_DB.deleteOwnedMap(mapId, input.ownerId);
    return Err(recorded.val);
  }
  if (!recorded.val) {
    await autumn.stopTask(started.val.taskId);
    return Err(new DBError(null, NEVER_STARTED_REASON));
  }

  return Ok({ mapId });
}
