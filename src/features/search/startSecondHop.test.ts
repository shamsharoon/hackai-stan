import "dotenv/config";

import { Err, Ok, type Result } from "ts-results";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { SECOND_HOP_TIMEOUT_MS } from "@/config/choices";
import type { MapPerson } from "@/features/maps/types";
import {
  AutumnOutOfCreditsError,
  type AutumnClient,
} from "@/features/research/autumn/client";
import { toAutumnRow } from "@/features/research/autumn/rows";
import {
  advance,
  fakeAutumn,
  LEASE_PASSED_MS,
  mapNetwork,
  newMember,
  newOwner,
  readMap,
  readSearchCredits,
  readSearchRuns,
  removeTestMaps,
  saveNoPathSearch,
} from "@/features/research/testing/network";
import { searchPeople } from "@/features/search/searchPeople";
import {
  startSecondHop,
  type SecondHopState,
} from "@/features/search/startSecondHop";
import { NotConnectedError } from "@/server/errors";

// What the fake charges: 2 to start a task and 3 for each row it returns.
const EMPTY_HOP_CREDITS = 2;
const ONE_PERSON_HOP_CREDITS = 5;

function connected(client: AutumnClient): Result<AutumnClient, never> {
  return Ok(client);
}

async function start(
  client: AutumnClient,
  viewerId: string,
  searchId: string,
): Promise<SecondHopState> {
  const started = await startSecondHop(
    { viewerId, searchId },
    connected(client),
  );
  if (started.err) {
    throw started.val;
  }
  return started.val;
}

function findByName(people: MapPerson[], name: string): MapPerson {
  const person = people.find((candidate) => candidate.name === name);
  if (person === undefined) {
    throw new Error(`${name} is not on the map`);
  }
  return person;
}

beforeAll(() => {
  if (process.env.DATABASE_URL === undefined) {
    throw new Error(
      "These tests use this checkout's database. Run scripts/prepare-env.sh first.",
    );
  }
});

afterEach(removeTestMaps);

describe("starting a second hop", () => {
  it("starts one run and one Autumn task when two tabs ask at once", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");

    const states = await Promise.all([
      start(autumn.client, ownerId, searchId),
      start(autumn.client, ownerId, searchId),
      start(autumn.client, ownerId, searchId),
    ]);

    expect(autumn.sent.tasks).toBe(1);
    expect(states.map((state) => state.state)).toEqual([
      "running",
      "running",
      "running",
    ]);
    const runs = await readSearchRuns(mapId);
    expect(runs.map((run) => [run.kind, run.status, run.searchId])).toEqual([
      ["SECOND_HOP", "RUNNING", searchId],
    ]);
  });

  it("picks three people on the map and says why each", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [newMember("Ada Buyer")],
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");

    const state = await start(autumn.client, ownerId, searchId);

    if (state.state !== "running") {
      throw new Error(`expected a running hop, got ${state.state}`);
    }
    expect(state.picks).toHaveLength(3);
    // A buyer with a profile and a company is the easiest person to ask.
    expect(state.picks[0]?.name).toBe("Ada Buyer");
    expect(state.picks[0]?.reason).toContain("Bought your program");
    const onMap = (await readMap(mapId, ownerId)).people.map(
      (person) => person.id,
    );
    for (const pick of state.picks) {
      expect(onMap).toContain(pick.personId);
      expect(pick.reason).not.toBe("");
    }
  });

  it("pays once for a target, however many times it is searched", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });
    const firstSearch = await saveNoPathSearch(mapId, ownerId, "Nowhere Corp");
    await start(autumn.client, ownerId, firstSearch);
    autumn.finishTurn();
    await advance(mapId, autumn.client);

    // The page was refreshed, so the same question is a new search.
    const secondSearch = await saveNoPathSearch(mapId, ownerId, "nowhere corp");
    const again = await start(autumn.client, ownerId, secondSearch);

    expect(again).toEqual({ state: "empty", creditsUsed: EMPTY_HOP_CREDITS });
    expect(autumn.sent.tasks).toBe(1);
    expect(await readSearchRuns(mapId)).toHaveLength(1);
  });

  it("starts nothing when Autumn is not connected", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");

    const state = await startSecondHop(
      { viewerId: ownerId, searchId },
      Err(new NotConnectedError("autumn")),
    );

    expect(state.val).toEqual({ state: "skipped", reason: "not_connected" });
    expect(await readSearchRuns(mapId)).toEqual([]);
  });

  it("skips a small network and spends nothing", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: false,
      members: [newMember("Ada Buyer"), newMember("Ben Buyer")],
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");

    const state = await start(autumn.client, ownerId, searchId);

    expect(state).toEqual({ state: "skipped", reason: "small_network" });
    expect(autumn.sent.tasks).toBe(0);
  });

  it("leaves nothing behind when Autumn refuses, so it can be tried again", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");
    const outOfCredits: AutumnClient = {
      ...autumn.client,
      startTask: () => Promise.resolve(Err(new AutumnOutOfCreditsError(null))),
    };

    const refused = await startSecondHop(
      { viewerId: ownerId, searchId },
      connected(outOfCredits),
    );

    expect(refused.val).toBeInstanceOf(AutumnOutOfCreditsError);
    expect(await readSearchRuns(mapId)).toEqual([]);

    const state = await start(autumn.client, ownerId, searchId);
    expect(state.state).toBe("running");
    expect(autumn.sent.tasks).toBe(1);
  });
});

describe("a second hop that finds someone", () => {
  it("saves them once, one step behind the person they come through", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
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
    expect(after.people).toHaveLength(before.people.length + 1);
    const lee = findByName(after.people, "Lee R.");
    const kaibo = findByName(after.people, "Kaibo H.");
    expect(lee).toMatchObject({ hop: 2, kind: "KNOWN", viaPersonId: kaibo.id });
    expect(lee.affiliations.map((job) => [job.entityName, job.kind])).toEqual([
      ["Figma", "NOW"],
    ]);
    expect(lee.sources.length).toBeGreaterThan(0);

    const runs = await readSearchRuns(mapId);
    expect(runs.map((run) => [run.status, run.rowsSaved])).toEqual([
      ["DONE", 1],
    ]);
    expect(runs[0]?.creditsUsed).toBe(ONE_PERSON_HOP_CREDITS);
    expect(await readSearchCredits(searchId)).toBe(ONE_PERSON_HOP_CREDITS);
    expect(after.map.creditsUsed).toBe(
      before.map.creditsUsed + ONE_PERSON_HOP_CREDITS,
    );
  });

  it("gives the search a 2-hop path, with the ask to the person the creator knows", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");
    await start(autumn.client, ownerId, searchId);
    autumn.finishTurn();
    await advance(mapId, autumn.client);

    expect(await start(autumn.client, ownerId, searchId)).toEqual({
      state: "found",
    });

    const { people } = await readMap(mapId, ownerId);
    const found = searchPeople({
      people,
      query: "Figma",
      goal: "PARTNER",
      creatorName: "Sam",
    });
    expect(found.outcome).toBe("second_hop");
    expect(found.paths[0]).toMatchObject({
      hop: 2,
      personName: "Lee R.",
      viaPersonName: "Kaibo H.",
      entityName: "Figma",
    });
    expect(found.draft?.toName).toBe("Kaibo H.");
    expect(found.draft?.body).toContain("Lee R.");
  });

  // Real Autumn answers with whatever it found, so this stand-in returns one
  // row through someone on the map and one through a stranger.
  function answering(rows: Record<string, string>[]): AutumnClient {
    return {
      startTask: () => Promise.resolve(Ok({ taskId: "task-hop" })),
      continueTask: (taskId) => Promise.resolve(Ok({ taskId })),
      getState: () =>
        Promise.resolve(
          Ok({
            state: "completed",
            done: true,
            message: null,
            rows: rows.length,
            creditsUsed: 26,
            error: null,
            errorCode: null,
          }),
        ),
      getRows() {
        const autumnRows = rows.map((cells, position) => {
          const raw: Record<string, unknown> = {};
          for (const [column, value] of Object.entries(cells)) {
            raw[column] = { value };
          }
          return toAutumnRow(raw, position);
        });
        return Promise.resolve(Ok({ rows: autumnRows, nextCursor: "2" }));
      },
      stopTask: () => Promise.resolve(Ok.EMPTY),
      getCredits: () =>
        Promise.resolve(Ok({ remaining: 100, used: 0, total: 100 })),
    };
  }

  it("leaves out a row that comes through no one on the map", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });
    const before = await readMap(mapId, ownerId);
    const searchId = await saveNoPathSearch(mapId, ownerId, "Stripe");
    const real = answering([
      {
        name: "Dana Whitfield",
        through: "A Stranger",
        company: "Stripe",
        status: "current",
      },
      {
        name: "Omar Haddad",
        // Autumn copied the name in its own letter case.
        through: "kaibo h.",
        relation: "Former coworker",
        // Spelled Autumn's way. The search still has to find him at Stripe.
        company: "Stripe Payments Canada",
        status: "past",
        linkedin_url: "https://www.linkedin.com/in/omar-haddad-test",
      },
    ]);

    await start(real, ownerId, searchId);
    await advance(mapId, real);

    const after = await readMap(mapId, ownerId);
    const added = after.people.filter(
      (person) => !before.people.some((known) => known.id === person.id),
    );
    expect(added.map((person) => person.name)).toEqual(["Omar Haddad"]);
    expect(added[0]?.viaPersonId).toBe(findByName(after.people, "Kaibo H.").id);
    expect(
      added[0]?.affiliations.map((job) => [job.entityName, job.kind]),
    ).toEqual([["Stripe", "BEFORE"]]);
    const runs = await readSearchRuns(mapId);
    expect(runs.map((run) => [run.status, run.rowsSaved])).toEqual([
      ["DONE", 1],
    ]);
  });

  it("keeps someone the creator already knows as they are", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });
    const before = await readMap(mapId, ownerId);
    const searchId = await saveNoPathSearch(mapId, ownerId, "Stripe");
    const real = answering([
      { name: "Vincent W.", through: "Kaibo H.", company: "Stripe" },
    ]);

    await start(real, ownerId, searchId);
    await advance(mapId, real);

    const after = await readMap(mapId, ownerId);
    expect(after.people).toHaveLength(before.people.length);
    expect(findByName(after.people, "Vincent W.")).toMatchObject({
      hop: 1,
      viaPersonId: null,
    });
  });
});

describe("a second hop that finds no one", () => {
  it("ends cleanly and records what it cost", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });
    const before = await readMap(mapId, ownerId);
    const searchId = await saveNoPathSearch(mapId, ownerId, "Nowhere Corp");
    await start(autumn.client, ownerId, searchId);

    autumn.finishTurn();
    await advance(mapId, autumn.client);

    const runs = await readSearchRuns(mapId);
    expect(runs.map((run) => [run.status, run.rowsSaved, run.error])).toEqual([
      ["DONE", 0, null],
    ]);
    expect(runs[0]?.creditsUsed).toBe(EMPTY_HOP_CREDITS);
    expect(await readSearchCredits(searchId)).toBe(EMPTY_HOP_CREDITS);
    const after = await readMap(mapId, ownerId);
    expect(after.people).toHaveLength(before.people.length);
    expect(after.map.creditsUsed).toBe(
      before.map.creditsUsed + EMPTY_HOP_CREDITS,
    );
    expect(await start(autumn.client, ownerId, searchId)).toEqual({
      state: "empty",
      creditsUsed: EMPTY_HOP_CREDITS,
    });
  });
});

describe("a second hop that never ends", () => {
  it("is stopped and failed once it runs past the time limit", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");
    await start(autumn.client, ownerId, searchId);

    // Autumn's own clock has not moved, so the task is still working.
    await advance(mapId, autumn.client);
    expect((await readSearchRuns(mapId))[0]?.status).toBe("RUNNING");
    expect(autumn.sent.stopped).toBe(0);

    const tooLate = new Date(Date.now() + SECOND_HOP_TIMEOUT_MS + 60_000);
    await advance(mapId, autumn.client, tooLate);

    const runs = await readSearchRuns(mapId);
    expect(runs[0]?.status).toBe("FAILED");
    expect(runs[0]?.error).not.toBeNull();
    expect(autumn.sent.stopped).toBe(1);
    const state = await start(autumn.client, ownerId, searchId);
    expect(state.state).toBe("failed");
    expect(autumn.sent.tasks).toBe(1);
  });

  it("fails without a second task when the start crashed before reaching Autumn", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await mapNetwork(autumn, ownerId, {
      withLinks: true,
      members: [],
    });
    const searchId = await saveNoPathSearch(mapId, ownerId, "Figma");
    const crashing: AutumnClient = {
      ...autumn.client,
      startTask() {
        throw new Error("the server stopped here");
      },
    };
    await expect(
      startSecondHop({ viewerId: ownerId, searchId }, connected(crashing)),
    ).rejects.toThrow();

    // Right away, another tab must leave the run to the caller starting it.
    const waiting = await start(autumn.client, ownerId, searchId);
    await advance(mapId, autumn.client);
    expect(waiting.state).toBe("running");
    expect((await readSearchRuns(mapId))[0]?.status).toBe("RUNNING");

    // Once that caller is clearly gone, the run fails. No one can tell whether
    // the task reached Autumn, so it is never sent a second time.
    const later = new Date(Date.now() + LEASE_PASSED_MS);
    await advance(mapId, autumn.client, later);

    expect((await readSearchRuns(mapId))[0]?.status).toBe("FAILED");
    expect((await start(autumn.client, ownerId, searchId)).state).toBe(
      "failed",
    );
    expect(autumn.sent.tasks).toBe(0);
  });
});
