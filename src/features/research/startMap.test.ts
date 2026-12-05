import "dotenv/config";

import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import type { AutumnClient } from "@/features/research/autumn/client";
import { startMap } from "@/features/research/startMap";
import {
  advance,
  fakeAutumn,
  LEASE_PASSED_MS,
  mapNetwork,
  newOwner,
  readMap,
  removeTestMaps,
  type FakeAutumn,
} from "@/features/research/testing/network";

const LINKS = ["https://devpost.com/example-creator"];

async function start(autumn: FakeAutumn, ownerId: string): Promise<string> {
  const started = await startMap(
    { ownerId, links: LINKS, audience: null },
    autumn.client,
  );
  if (started.err) {
    throw started.val;
  }
  return started.val.mapId;
}

async function ownMapIds(ownerId: string): Promise<string[]> {
  const maps = await MAPS_DB.listMapsForViewer(ownerId);
  if (maps.err) {
    throw maps.val;
  }
  const ids: string[] = [];
  for (const map of maps.val) {
    if (!map.isDemo) {
      ids.push(map.id);
    }
  }
  return ids.sort();
}

beforeAll(() => {
  if (process.env.DATABASE_URL === undefined) {
    throw new Error(
      "These tests use this checkout's database. Run scripts/prepare-env.sh first.",
    );
  }
});

afterEach(removeTestMaps);

describe("starting a map", () => {
  it("starts one map and one Autumn task when a viewer starts twice at once", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();

    const [first, second] = await Promise.all([
      start(autumn, ownerId),
      start(autumn, ownerId),
    ]);

    expect(second).toBe(first);
    expect(await ownMapIds(ownerId)).toEqual([first]);
    expect(autumn.sent.tasks).toBe(1);
  });

  it("opens the map that is still mapping when the viewer starts again", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const first = await start(autumn, ownerId);

    const second = await start(autumn, ownerId);

    expect(second).toBe(first);
    expect(await ownMapIds(ownerId)).toEqual([first]);
    expect(autumn.sent.tasks).toBe(1);
  });

  it("starts a second map once the first has finished mapping", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const first = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });

    const second = await start(autumn, ownerId);

    expect(second).not.toBe(first);
    expect(await ownMapIds(ownerId)).toEqual([first, second].sort());
    expect(autumn.sent.tasks).toBe(1);
  });

  it("fails a map whose start stopped before Autumn had the task, then lets the viewer start again", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const stopsAtAutumn: AutumnClient = {
      ...autumn.client,
      startTask() {
        throw new Error("the server stopped here");
      },
    };
    await expect(
      startMap({ ownerId, links: LINKS, audience: null }, stopsAtAutumn),
    ).rejects.toThrow();
    const [stalledId = ""] = await ownMapIds(ownerId);

    await advance(stalledId, autumn.client);
    expect((await readMap(stalledId, ownerId)).map.status).toBe("MAPPING");

    const leasePassed = new Date(Date.now() + LEASE_PASSED_MS);
    await advance(stalledId, autumn.client, leasePassed);
    const stalled = await readMap(stalledId, ownerId);
    expect(stalled.map.status).toBe("FAILED");
    expect(stalled.map.failureReason).not.toBeNull();

    const next = await start(autumn, ownerId);
    expect(next).not.toBe(stalledId);
    expect(autumn.sent.tasks).toBe(1);
  });

  it("gives two viewers who start at once a map each", async () => {
    const autumn = fakeAutumn();
    const ownerA = newOwner();
    const ownerB = newOwner();

    const [mapA, mapB] = await Promise.all([
      start(autumn, ownerA),
      start(autumn, ownerB),
    ]);

    expect(await ownMapIds(ownerA)).toEqual([mapA]);
    expect(await ownMapIds(ownerB)).toEqual([mapB]);
    expect(autumn.sent.tasks).toBe(2);
  });
});
