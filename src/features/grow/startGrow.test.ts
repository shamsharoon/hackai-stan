import "dotenv/config";

import { Err, Ok, type Result } from "ts-results";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { startGrow } from "@/features/grow/startGrow";
import { getGrowSuggestions } from "@/features/grow/suggestions";
import type { GrowStart, GrowSuggestions } from "@/features/grow/types";
import type { AutumnClient } from "@/features/research/autumn/client";
import {
  advance,
  fakeAutumn,
  mapNetwork,
  newMember,
  newOwner,
  readMap,
  readSearchCredits,
  readSearchRuns,
  removeTestMaps,
  saveNoPathSearch,
} from "@/features/research/testing/network";
import { NotConnectedError } from "@/server/errors";

// What the fake charges for a Grow run: 2 to start and 3 for each of 3 people.
const GROW_CREDITS = 11;

function connected(client: AutumnClient): Result<AutumnClient, never> {
  return Ok(client);
}

async function start(
  client: AutumnClient,
  viewerId: string,
  searchId: string,
): Promise<GrowStart> {
  const started = await startGrow({ viewerId, searchId }, connected(client));
  if (started.err) {
    throw started.val;
  }
  return started.val;
}

async function suggestions(
  viewerId: string,
  mapId: string,
  searchId: string | null,
): Promise<GrowSuggestions> {
  const found = await getGrowSuggestions({ viewerId, mapId, searchId });
  if (found.err) {
    throw found.val;
  }
  return found.val;
}

// A small network: two buyers, one regular commenter and one liker.
function smallAudience() {
  return [
    newMember("Ada Buyer"),
    newMember("Ben Buyer"),
    newMember("Cy Commenter", {
      comments: { count: 6, lastDate: "2026-11-20" },
    }),
    newMember("Lia Liker", { likes: { count: 20 } }),
  ];
}

beforeAll(() => {
  if (process.env.DATABASE_URL === undefined) {
    throw new Error(
      "These tests use this checkout's database. Run scripts/prepare-env.sh first.",
    );
  }
});

afterEach(removeTestMaps);

describe("growing a network with research", () => {
  it("starts one run and one Autumn task when two tabs ask at once", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: false,
      members: smallAudience(),
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");

    await Promise.all([
      start(autumn.client, ownerId, searchId),
      start(autumn.client, ownerId, searchId),
      start(autumn.client, ownerId, searchId),
    ]);

    expect(autumn.sent.tasks).toBe(1);
    const runs = await readSearchRuns(mapId);
    expect(runs.map((run) => [run.kind, run.status])).toEqual([
      ["GROW", "RUNNING"],
    ]);
  });

  it("saves three people to meet once, each with a link and the words to use", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: false,
      members: smallAudience(),
    });
    const before = await readMap(mapId, ownerId);
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");
    await start(autumn.client, ownerId, searchId);

    autumn.finishTurn();
    await Promise.all([
      advance(mapId, autumn.client),
      advance(mapId, autumn.client),
      advance(mapId, autumn.client),
    ]);

    const after = await readMap(mapId, ownerId);
    const toMeet = after.people.filter((person) => person.kind === "TO_MEET");
    expect(toMeet.map((person) => person.name).sort()).toEqual([
      "Amara Singh",
      "Daniel Reyes",
      "Maya Okafor",
    ]);
    expect(after.people).toHaveLength(before.people.length + 3);
    for (const person of toMeet) {
      expect(person.suggestion?.url).toMatch(/^https:\/\//);
      expect(person.suggestion?.draft).toContain(person.name.split(" ")[0]);
      // The creator sells this, and the draft says who they are with it.
      expect(person.suggestion?.draft).toContain("Creator Program");
    }

    const runs = await readSearchRuns(mapId);
    expect(runs.map((run) => [run.status, run.rowsSaved])).toEqual([
      ["DONE", 3],
    ]);
    expect(await readSearchCredits(searchId)).toBe(GROW_CREDITS);
    expect(after.map.creditsUsed).toBe(before.map.creditsUsed + GROW_CREDITS);
  });

  it("shows the search those three new people", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: false,
      members: smallAudience(),
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");
    await start(autumn.client, ownerId, searchId);
    autumn.finishTurn();
    await advance(mapId, autumn.client);

    const shown = await suggestions(ownerId, mapId, searchId);

    expect(shown.source).toBe("research");
    expect(shown.suggestions).toHaveLength(3);
    for (const suggestion of shown.suggestions) {
      expect(suggestion.origin).toBe("new");
      expect(suggestion.url).not.toBeNull();
      expect(suggestion.draft).not.toBe("");
      expect(suggestion.action).not.toBe("");
      expect(suggestion.why).not.toBe("");
    }
    const daniel = shown.suggestions.find(
      (suggestion) => suggestion.name === "Daniel Reyes",
    );
    expect(daniel?.role).toBe("Partnerships Manager · Figma");
    expect(daniel?.draft).toContain("what brands look for in creators");
  });

  it("pays once for a target, however many times it is searched", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: false,
      members: smallAudience(),
    });
    const firstSearch = await saveNoPathSearch(mapId, ownerId, "Figma");
    await start(autumn.client, ownerId, firstSearch);
    autumn.finishTurn();
    await advance(mapId, autumn.client);

    const secondSearch = await saveNoPathSearch(mapId, ownerId, "figma");
    const again = await start(autumn.client, ownerId, secondSearch);

    expect(again.state).toBe("started");
    expect(autumn.sent.tasks).toBe(1);
    const shown = await suggestions(ownerId, mapId, secondSearch);
    expect(shown.source).toBe("research");
    expect(shown.suggestions).toHaveLength(3);
  });
});

describe("growing a network from the map alone", () => {
  it("starts nothing when Autumn is not connected, and still suggests three", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: false,
      members: smallAudience(),
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");

    const started = await startGrow(
      { viewerId: ownerId, searchId },
      Err(new NotConnectedError("autumn")),
    );

    expect(started.val).toEqual({ state: "skipped", reason: "not_connected" });
    expect(await readSearchRuns(mapId)).toEqual([]);
    const shown = await suggestions(ownerId, mapId, searchId);
    expect(shown.source).toBe("map");
    expect(shown.suggestions).toHaveLength(3);
    for (const suggestion of shown.suggestions) {
      expect(suggestion.origin).toBe("map");
      expect(suggestion.draft).not.toBe("");
    }
  });

  it("suggests from the map when research finds no one", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: false,
      members: smallAudience(),
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");
    const findsNoOne: AutumnClient = {
      ...autumn.client,
      getRows: () => Promise.resolve(Ok({ rows: [], nextCursor: "0" })),
    };
    await start(findsNoOne, ownerId, searchId);
    autumn.finishTurn();
    await advance(mapId, findsNoOne);

    const runs = await readSearchRuns(mapId);
    expect(runs.map((run) => [run.status, run.rowsSaved])).toEqual([
      ["DONE", 0],
    ]);
    const shown = await suggestions(ownerId, mapId, searchId);
    expect(shown.source).toBe("map");
    expect(shown.suggestions.length).toBeGreaterThan(0);
  });

  it("suggests for a small map nobody has searched yet", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: false,
      members: smallAudience(),
    });

    const shown = await suggestions(ownerId, mapId, null);

    expect(shown.source).toBe("map");
    expect(shown.suggestions.map((suggestion) => suggestion.name)).toEqual([
      "Cy Commenter",
      "Lia Liker",
      "Your last 2 buyers",
    ]);
    expect(autumn.sent.tasks).toBe(0);
  });
});
