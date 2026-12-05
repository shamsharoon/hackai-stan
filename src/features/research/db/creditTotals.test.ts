import "dotenv/config";

import { afterEach, describe, expect, it } from "vitest";

import { DB_UTILS as RESEARCH_DB } from "@/features/research/db/dbUtils";
import {
  newOwner,
  readMap,
  readSearchCredits,
  removeTestMaps,
  saveNoPathSearch,
} from "@/features/research/testing/network";

const ROUNDS = 40;

afterEach(removeTestMaps);

async function startRunFor(
  mapId: string,
  searchId: string,
  kind: "SECOND_HOP" | "GROW",
): Promise<string> {
  const owed = await RESEARCH_DB.createOwedRun({
    id: `${kind}_${mapId}`,
    mapId,
    searchId,
    kind,
  });
  if (owed.err) {
    throw owed.val;
  }
  return owed.val.run.id;
}

describe("credit totals", () => {
  it("add up when runs of one map save their credits at the same moment", async () => {
    const ownerId = newOwner();
    const claimed = await RESEARCH_DB.claimMapStart({
      ownerId,
      name: "Three runs at once",
      links: [],
      audienceFileName: null,
    });
    if (claimed.err) {
      throw claimed.val;
    }
    const { mapId, runId: researchId } = claimed.val;
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");
    const hopId = await startRunFor(mapId, searchId, "SECOND_HOP");
    const growId = await startRunFor(mapId, searchId, "GROW");

    const mapTotals: number[] = [];
    const searchTotals: number[] = [];
    const expectedMapTotals: number[] = [];
    const expectedSearchTotals: number[] = [];
    for (let round = 1; round <= ROUNDS; round += 1) {
      const used = (creditsUsed: number) => ({
        message: null,
        rowsSaved: 0,
        creditsUsed,
      });
      await Promise.all([
        RESEARCH_DB.saveRunProgress(
          { id: researchId, mapId, searchId: null },
          used(round),
        ),
        RESEARCH_DB.saveRunProgress(
          { id: hopId, mapId, searchId },
          used(round * 100),
        ),
        RESEARCH_DB.saveRunProgress(
          { id: growId, mapId, searchId },
          used(round * 10_000),
        ),
      ]);

      mapTotals.push((await readMap(mapId, ownerId)).map.creditsUsed);
      searchTotals.push(await readSearchCredits(searchId));
      expectedMapTotals.push(round * 10_101);
      expectedSearchTotals.push(round * 10_100);
    }

    expect(mapTotals).toEqual(expectedMapTotals);
    expect(searchTotals).toEqual(expectedSearchTotals);
  });
});
