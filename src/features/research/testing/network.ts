import { randomBytes, randomUUID } from "node:crypto";

import { Ok } from "ts-results";

import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import {
  NO_INTERACTIONS,
  type AudienceMember,
  type Goal,
  type Interactions,
  type MapWithPeople,
} from "@/features/maps/types";
import { advanceRuns } from "@/features/research/advanceRuns";
import type { AutumnClient } from "@/features/research/autumn/client";
import { createFakeAutumnClient } from "@/features/research/autumn/fakeClient";
import { DB_UTILS as RESEARCH_DB } from "@/features/research/db/dbUtils";
import { startMap } from "@/features/research/startMap";
import type { ResearchRun } from "@/features/research/types";
import { DB_UTILS as SEARCH_DB } from "@/features/search/db/dbUtils";

export const TURN_MS = 6_000;
export const LEASE_PASSED_MS = 3 * 60_000;
const LINKS = ["https://devpost.com/example-creator"];

const owners: string[] = [];

export function newOwner(): string {
  const ownerId = randomUUID();
  owners.push(ownerId);
  return ownerId;
}

export async function removeTestMaps(): Promise<void> {
  for (const ownerId of owners.splice(0)) {
    const maps = await MAPS_DB.listMapsForViewer(ownerId);
    if (maps.err) {
      throw maps.val;
    }
    for (const map of maps.val) {
      if (!map.isDemo) {
        await MAPS_DB.deleteOwnedMap(map.id, ownerId);
      }
    }
  }
}

export function newMember(
  name: string,
  did: Partial<Interactions> = {
    bought: [{ product: "Creator Program", amount: 149, date: "2026-10-12" }],
  },
): AudienceMember {
  const tag = randomBytes(5).toString("hex");
  return {
    name,
    email: `${name.toLowerCase().replace(/\s+/g, ".")}.${tag}@example.com`,
    handle: null,
    platform: null,
    interactions: { ...NO_INTERACTIONS, ...did },
  };
}

export function fakeAutumn() {
  const clock = { now: 1_800_000_000_000 };
  const fake = createFakeAutumnClient({
    now: () => clock.now,
    turnMs: TURN_MS,
  });
  const sent = { tasks: 0, stopped: 0 };
  const client: AutumnClient = {
    ...fake,
    async startTask(input) {
      const started = await fake.startTask(input);
      if (started.ok) {
        sent.tasks += 1;
      }
      return started;
    },
    async stopTask(taskId) {
      sent.stopped += 1;
      return fake.stopTask(taskId);
    },
  };
  return {
    client,
    sent,
    finishTurn() {
      clock.now += TURN_MS;
    },
  };
}

export type FakeAutumn = ReturnType<typeof fakeAutumn>;

export async function advance(
  mapId: string,
  client: AutumnClient,
  now?: Date,
): Promise<void> {
  const advanced = await advanceRuns(mapId, client, now);
  if (advanced.err) {
    throw advanced.val;
  }
}

export async function mapNetwork(
  autumn: FakeAutumn,
  ownerId: string,
  input: { withLinks: boolean; members: AudienceMember[] },
): Promise<string> {
  const started = await startMap(
    {
      ownerId,
      links: input.withLinks ? LINKS : [],
      audience:
        input.members.length === 0
          ? null
          : {
              name: "test-audience.json",
              load: () => Promise.resolve(Ok(input.members)),
            },
    },
    autumn.client,
  );
  if (started.err) {
    throw started.val;
  }
  const mapId = started.val.mapId;

  autumn.finishTurn();
  await advance(mapId, autumn.client);
  autumn.finishTurn();
  await advance(mapId, autumn.client);
  autumn.sent.tasks = 0;
  return mapId;
}

export async function saveNoPathSearch(
  mapId: string,
  ownerId: string,
  targetName: string,
  goal: Goal = "PARTNER",
): Promise<string> {
  const saved = await SEARCH_DB.saveSearch({
    mapId,
    userId: ownerId,
    goal,
    query: targetName,
    target: { kind: "company", name: targetName },
    outcome: "none",
    paths: [],
    draft: null,
  });
  if (saved.err) {
    throw saved.val;
  }
  return saved.val.searchId;
}

export async function readMap(
  mapId: string,
  ownerId: string,
): Promise<MapWithPeople> {
  const map = await MAPS_DB.getMapForViewer(mapId, ownerId);
  if (map.err) {
    throw map.val;
  }
  return map.val;
}

export async function readSearchRuns(mapId: string): Promise<ResearchRun[]> {
  const runs = await RESEARCH_DB.listRuns(mapId);
  if (runs.err) {
    throw runs.val;
  }
  return runs.val.filter((run) => run.searchId !== null);
}

export async function readSearchCredits(searchId: string): Promise<number> {
  const search = await SEARCH_DB.getSearch(searchId);
  if (search.err) {
    throw search.val;
  }
  return search.val.creditsUsed;
}
