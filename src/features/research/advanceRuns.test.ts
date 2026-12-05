import "dotenv/config";

import { randomBytes, randomUUID } from "node:crypto";

import { Err, Ok } from "ts-results";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { AudienceSource } from "@/features/maps/audience/source";
import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import {
  NO_INTERACTIONS,
  type AudienceMember,
  type MapWithPeople,
} from "@/features/maps/types";
import { advanceRuns } from "@/features/research/advanceRuns";
import {
  AutumnOutOfCreditsError,
  type AutumnClient,
  type AutumnTaskStatus,
} from "@/features/research/autumn/client";
import { createFakeAutumnClient } from "@/features/research/autumn/fakeClient";
import { toAutumnRow } from "@/features/research/autumn/rows";
import { DB_UTILS as RESEARCH_DB } from "@/features/research/db/dbUtils";
import { startMap } from "@/features/research/startMap";
import type { ResearchRun } from "@/features/research/types";

// These tests run startMap and advanceRuns against this checkout's real
// database and the fake Autumn. Every test uses a new owner and new emails, so
// earlier runs and the graph cache never change the result.

const TURN_MS = 6_000;
const LINKS = ["https://devpost.com/example-creator"];
// The fake finds this many people through a creator's links.
const LINK_PEOPLE = 15;
const LEASE_PASSED_MS = 3 * 60_000;

const owners: string[] = [];

function newOwner(): string {
  const ownerId = randomUUID();
  owners.push(ownerId);
  return ownerId;
}

function newMember(name: string): AudienceMember {
  const tag = randomBytes(5).toString("hex");
  return {
    name,
    email: `${name.toLowerCase().replace(/\s+/g, ".")}.${tag}@example.com`,
    handle: null,
    platform: null,
    interactions: {
      ...NO_INTERACTIONS,
      bought: [{ product: "Creator Program", amount: 149, date: "2026-10-12" }],
    },
  };
}

function audienceOf(members: AudienceMember[]): AudienceSource {
  return {
    name: "test-audience.json",
    load: () => Promise.resolve(Ok(members)),
  };
}

// The fake Autumn on a clock the test moves, counting the calls that cost money.
function fakeAutumn() {
  const clock = { now: 1_800_000_000_000 };
  const fake = createFakeAutumnClient({
    now: () => clock.now,
    turnMs: TURN_MS,
  });
  const sent = { tasks: 0, followUps: 0 };
  const client: AutumnClient = {
    ...fake,
    async startTask(input) {
      const started = await fake.startTask(input);
      if (started.ok) {
        sent.tasks += 1;
      }
      return started;
    },
    async continueTask(taskId, message) {
      const continued = await fake.continueTask(taskId, message);
      if (continued.ok) {
        sent.followUps += 1;
      }
      return continued;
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

async function start(
  client: AutumnClient,
  ownerId: string,
  input: { links: string[]; members: AudienceMember[] },
): Promise<string> {
  const started = await startMap(
    {
      ownerId,
      links: input.links,
      audience: input.members.length > 0 ? audienceOf(input.members) : null,
    },
    client,
  );
  if (started.err) {
    throw started.val;
  }
  return started.val.mapId;
}

async function advance(
  mapId: string,
  client: AutumnClient,
  now?: Date,
): Promise<void> {
  const advanced = await advanceRuns(mapId, client, now);
  if (advanced.err) {
    throw advanced.val;
  }
}

async function readMap(mapId: string, ownerId: string): Promise<MapWithPeople> {
  const map = await MAPS_DB.getMapForViewer(mapId, ownerId);
  if (map.err) {
    throw map.val;
  }
  return map.val;
}

async function readRuns(mapId: string): Promise<ResearchRun[]> {
  const runs = await RESEARCH_DB.listRuns(mapId);
  if (runs.err) {
    throw runs.val;
  }
  return runs.val;
}

function countPastJobs(map: MapWithPeople): number {
  let count = 0;
  for (const person of map.people) {
    for (const affiliation of person.affiliations) {
      if (affiliation.kind === "BEFORE") {
        count += 1;
      }
    }
  }
  return count;
}

// What a finished map looks like, in a form two runs can be compared by.
function describeMap(map: MapWithPeople): string[] {
  const lines: string[] = [];
  for (const person of map.people) {
    const jobs = person.affiliations
      .map((affiliation) => `${affiliation.kind} ${affiliation.entityName}`)
      .sort();
    lines.push(`${person.identityKey} | ${jobs.join(", ")}`);
  }
  return lines.sort();
}

beforeAll(() => {
  if (process.env.DATABASE_URL === undefined) {
    throw new Error(
      "These tests use this checkout's database. Run scripts/prepare-env.sh first.",
    );
  }
});

afterEach(async () => {
  vi.restoreAllMocks();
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
});

describe("mapping a network", () => {
  it("puts the audience on the map at once, then research, then past jobs", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const members = [newMember("Ada Buyer"), newMember("Ben Buyer")];

    const mapId = await start(autumn.client, ownerId, {
      links: LINKS,
      members,
    });

    const atStart = await readMap(mapId, ownerId);
    expect(atStart.map.status).toBe("MAPPING");
    expect(atStart.people.map((person) => person.name).sort()).toEqual([
      "Ada Buyer",
      "Ben Buyer",
    ]);
    expect(atStart.people[0]?.interactions.bought).toHaveLength(1);

    autumn.finishTurn();
    await advance(mapId, autumn.client);

    const afterResearch = await readMap(mapId, ownerId);
    expect(afterResearch.map.status).toBe("READY");
    expect(afterResearch.people).toHaveLength(members.length + LINK_PEOPLE);
    expect(countPastJobs(afterResearch)).toBe(0);
    const ada = afterResearch.people.find(
      (person) => person.email === members[0]?.email,
    );
    expect(ada?.affiliations.map((job) => job.kind)).toEqual(["NOW"]);
    expect(ada?.interactions.bought).toHaveLength(1);

    autumn.finishTurn();
    await advance(mapId, autumn.client);

    const done = await readMap(mapId, ownerId);
    expect(done.people).toHaveLength(members.length + LINK_PEOPLE);
    expect(countPastJobs(done)).toBeGreaterThan(0);

    const runs = await readRuns(mapId);
    expect(runs.map((run) => [run.kind, run.status])).toEqual([
      ["MAP_RESEARCH", "DONE"],
      ["PAST_JOBS", "DONE"],
    ]);
    expect(autumn.sent).toEqual({ tasks: 1, followUps: 1 });
  });

  it("records each run's own credits, and the map's as their sum", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await start(autumn.client, ownerId, {
      links: [],
      members: [newMember("Ada Buyer"), newMember("Ben Buyer")],
    });

    autumn.finishTurn();
    await advance(mapId, autumn.client);
    autumn.finishTurn();
    await advance(mapId, autumn.client);

    // The fake charges 2 to start and 3 a row on each turn, counted per task.
    const runs = await readRuns(mapId);
    expect(runs.map((run) => run.creditsUsed)).toEqual([8, 6]);
    const map = await readMap(mapId, ownerId);
    expect(map.map.creditsUsed).toBe(14);
  });

  it("shows live numbers while Autumn works, without saving draft people", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await start(autumn.client, ownerId, {
      links: LINKS,
      members: [],
    });

    const client: AutumnClient = {
      ...autumn.client,
      async getState(taskId) {
        const state = await autumn.client.getState(taskId);
        if (state.err) {
          return state;
        }
        const working: AutumnTaskStatus = {
          ...state.val,
          state: "working",
          done: false,
          rows: 7,
          creditsUsed: 20,
          message: "researching",
        };
        return Ok(working);
      },
    };
    await advance(mapId, client);

    const map = await readMap(mapId, ownerId);
    expect(map.map.status).toBe("MAPPING");
    expect(map.people).toHaveLength(0);
    expect(map.map.creditsUsed).toBe(20);
    const runs = await readRuns(mapId);
    expect(runs[0]).toMatchObject({
      status: "RUNNING",
      rowsSaved: 7,
      message: "researching",
    });
  });
});

describe("advancing from two tabs at once", () => {
  it("starts exactly one past-jobs task and saves no one twice", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await start(autumn.client, ownerId, {
      links: LINKS,
      members: [newMember("Ada Buyer")],
    });

    autumn.finishTurn();
    await Promise.all([
      advance(mapId, autumn.client),
      advance(mapId, autumn.client),
      advance(mapId, autumn.client),
    ]);

    expect(autumn.sent.followUps).toBe(1);
    const runs = await readRuns(mapId);
    expect(runs.map((run) => run.kind)).toEqual(["MAP_RESEARCH", "PAST_JOBS"]);
    expect(runs[1]?.autumnTaskId).not.toBeNull();
    const map = await readMap(mapId, ownerId);
    expect(map.people).toHaveLength(1 + LINK_PEOPLE);

    autumn.finishTurn();
    await Promise.all([
      advance(mapId, autumn.client),
      advance(mapId, autumn.client),
    ]);

    expect(autumn.sent).toEqual({ tasks: 1, followUps: 1 });
    const done = await readMap(mapId, ownerId);
    expect(done.people).toHaveLength(1 + LINK_PEOPLE);
    expect(done.map.creditsUsed).toBe(2 + 16 * 3 + 16 * 3);
  });
});

describe("resuming after a crash", () => {
  async function mapWithoutCrash(members: AudienceMember[]): Promise<string[]> {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await start(autumn.client, ownerId, {
      links: LINKS,
      members,
    });
    autumn.finishTurn();
    await advance(mapId, autumn.client);
    autumn.finishTurn();
    await advance(mapId, autumn.client);
    return describeMap(await readMap(mapId, ownerId));
  }

  it("reaches the same map when it stopped after saving people but before finishing the run", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const members = [newMember("Ada Buyer")];
    const mapId = await start(autumn.client, ownerId, {
      links: LINKS,
      members,
    });

    autumn.finishTurn();
    vi.spyOn(RESEARCH_DB, "finishRun").mockRejectedValueOnce(
      new Error("the server stopped here"),
    );
    await expect(advanceRuns(mapId, autumn.client)).rejects.toThrow();

    const stopped = await readMap(mapId, ownerId);
    expect(stopped.map.status).toBe("MAPPING");
    expect(stopped.people).toHaveLength(1 + LINK_PEOPLE);
    expect(autumn.sent.followUps).toBe(0);

    await advance(mapId, autumn.client);
    autumn.finishTurn();
    await advance(mapId, autumn.client);

    const resumed = await readMap(mapId, ownerId);
    expect(resumed.map.status).toBe("READY");
    expect(autumn.sent).toEqual({ tasks: 1, followUps: 1 });
    // The emails differ between the two maps, so compare everyone but Ada.
    const withoutAda = (lines: string[]) =>
      lines.filter((line) => !line.startsWith("email:"));
    expect(withoutAda(describeMap(resumed))).toEqual(
      withoutAda(await mapWithoutCrash([newMember("Ada Buyer")])),
    );
    expect(resumed.people).toHaveLength(1 + LINK_PEOPLE);
  });

  it("starts the past-jobs task once when it stopped before the follow-up was sent", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await start(autumn.client, ownerId, {
      links: LINKS,
      members: [],
    });

    autumn.finishTurn();
    const crashing: AutumnClient = {
      ...autumn.client,
      continueTask() {
        throw new Error("the server stopped here");
      },
    };
    await expect(advanceRuns(mapId, crashing)).rejects.toThrow();

    const owed = await readRuns(mapId);
    expect(owed.map((run) => [run.kind, run.status, run.autumnTaskId])).toEqual(
      [
        ["MAP_RESEARCH", "DONE", expect.any(String)],
        ["PAST_JOBS", "RUNNING", null],
      ],
    );
    expect((await readMap(mapId, ownerId)).map.status).toBe("READY");

    // Right away, another tab must leave it to the caller that is sending it.
    await Promise.all([
      advance(mapId, autumn.client),
      advance(mapId, autumn.client),
    ]);
    expect(autumn.sent.followUps).toBe(0);

    // Once that caller is clearly gone, exactly one tab takes over.
    const later = new Date(Date.now() + LEASE_PASSED_MS);
    await Promise.all([
      advance(mapId, autumn.client, later),
      advance(mapId, autumn.client, later),
      advance(mapId, autumn.client, later),
    ]);
    expect(autumn.sent.followUps).toBe(1);

    autumn.finishTurn();
    autumn.finishTurn();
    await advance(mapId, autumn.client, later);
    const done = await readMap(mapId, ownerId);
    expect(countPastJobs(done)).toBeGreaterThan(0);
    expect(autumn.sent).toEqual({ tasks: 1, followUps: 1 });
  });

  it("does not send the follow-up again when Autumn already has it", async () => {
    // Real Autumn keeps one task id across turns, and its state shows a
    // follow-up is running. This stand-in does the same.
    const task = { turn: 1, turnDone: false, followUps: 0 };
    const row = (withPastJobs: boolean) => {
      const cells: Record<string, unknown> = {
        name: { value: "Avery Stone" },
        relation: { value: "hackathon teammate" },
        current_company: { value: "Shopify" },
      };
      if (withPastJobs) {
        cells.past_company_1 = { value: "RBC" };
      }
      return toAutumnRow(cells, 0);
    };
    const autumn: AutumnClient = {
      startTask: () => Promise.resolve(Ok({ taskId: "task-1" })),
      continueTask(taskId) {
        task.turn = 2;
        task.turnDone = false;
        task.followUps += 1;
        return Promise.resolve(Ok({ taskId }));
      },
      getState() {
        return Promise.resolve(
          Ok({
            state: task.turnDone ? "completed" : "working",
            done: task.turnDone,
            message: null,
            rows: 1,
            creditsUsed: task.turn === 1 ? 10 : 16,
            error: null,
            errorCode: null,
          }),
        );
      },
      getRows() {
        const withPastJobs = task.turn === 2 && task.turnDone;
        return Promise.resolve(
          Ok({ rows: [row(withPastJobs)], nextCursor: "1" }),
        );
      },
      stopTask: () => Promise.resolve(Ok.EMPTY),
      getCredits: () =>
        Promise.resolve(Ok({ remaining: 100, used: 0, total: 100 })),
    };

    const ownerId = newOwner();
    const mapId = await start(autumn, ownerId, { links: LINKS, members: [] });

    // The follow-up reaches Autumn, then the server stops before saving that.
    task.turnDone = true;
    const crashing: AutumnClient = {
      ...autumn,
      async continueTask(taskId, message) {
        await autumn.continueTask(taskId, message);
        throw new Error("the server stopped here");
      },
    };
    await expect(advanceRuns(mapId, crashing)).rejects.toThrow();
    expect(task.followUps).toBe(1);

    const later = new Date(Date.now() + LEASE_PASSED_MS);
    await advance(mapId, autumn, later);
    await advance(mapId, autumn, later);
    expect(task.followUps).toBe(1);

    task.turnDone = true;
    await advance(mapId, autumn, later);

    expect(task.followUps).toBe(1);
    const runs = await readRuns(mapId);
    expect(runs.map((run) => [run.kind, run.status, run.creditsUsed])).toEqual([
      ["MAP_RESEARCH", "DONE", 10],
      ["PAST_JOBS", "DONE", 6],
    ]);
    const map = await readMap(mapId, ownerId);
    expect(describeMap(map)).toEqual([
      "name:avery-stone | BEFORE RBC, NOW Shopify",
    ]);
    expect(map.map.creditsUsed).toBe(16);
  });

  it("fails a map whose start never reached Autumn, instead of waiting forever", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const map = await MAPS_DB.createMap({
      ownerId,
      name: "Stalled",
      links: LINKS,
      audienceFileName: null,
    });
    if (map.err) {
      throw map.val;
    }

    await advance(map.val.id, autumn.client);
    expect((await readMap(map.val.id, ownerId)).map.status).toBe("MAPPING");

    await advance(
      map.val.id,
      autumn.client,
      new Date(Date.now() + LEASE_PASSED_MS),
    );
    const stalled = await readMap(map.val.id, ownerId);
    expect(stalled.map.status).toBe("FAILED");
    expect(stalled.map.failureReason).not.toBeNull();
    expect(autumn.sent.tasks).toBe(0);
  });
});

describe("the graph cache", () => {
  it("maps an audience that was researched before at once, for no credits", async () => {
    const autumn = fakeAutumn();
    const members = [newMember("Ada Buyer"), newMember("Ben Buyer")];

    const firstOwner = newOwner();
    const firstMapId = await start(autumn.client, firstOwner, {
      links: [],
      members,
    });
    autumn.finishTurn();
    await advance(firstMapId, autumn.client);
    autumn.finishTurn();
    await advance(firstMapId, autumn.client);
    const first = await readMap(firstMapId, firstOwner);
    expect(first.people.every((person) => !person.cached)).toBe(true);

    const secondOwner = newOwner();
    const secondMapId = await start(autumn.client, secondOwner, {
      links: [],
      members,
    });

    const second = await readMap(secondMapId, secondOwner);
    expect(second.map.status).toBe("READY");
    expect(second.map.creditsUsed).toBe(0);
    expect(second.people.map((person) => person.cached)).toEqual([true, true]);
    expect(describeMap(second)).toEqual(describeMap(first));
    expect(second.people[0]?.interactions.bought).toHaveLength(1);
    expect(await readRuns(secondMapId)).toEqual([]);
    expect(autumn.sent.tasks).toBe(1);
  });

  it("sends Autumn only the people it has not researched", async () => {
    const autumn = fakeAutumn();
    const shared = newMember("Ada Buyer");

    const firstOwner = newOwner();
    const firstMapId = await start(autumn.client, firstOwner, {
      links: [],
      members: [shared],
    });
    autumn.finishTurn();
    await advance(firstMapId, autumn.client);
    autumn.finishTurn();
    await advance(firstMapId, autumn.client);

    const secondOwner = newOwner();
    const secondMapId = await start(autumn.client, secondOwner, {
      links: [],
      members: [shared, newMember("Cy Liker")],
    });
    autumn.finishTurn();
    await advance(secondMapId, autumn.client);
    autumn.finishTurn();
    await advance(secondMapId, autumn.client);

    const second = await readMap(secondMapId, secondOwner);
    const cachedNames = second.people
      .filter((person) => person.cached)
      .map((person) => person.name);
    expect(cachedNames).toEqual(["Ada Buyer"]);
    expect(second.people).toHaveLength(2);
    // One row on each turn, not two: 2 to start, 3 for the map, 3 for past jobs.
    expect(second.map.creditsUsed).toBe(8);
    const ada = second.people.find((person) => person.cached);
    expect(ada?.affiliations.length).toBeGreaterThan(0);
  });

  it("keeps each creator's own tie to a person the cache knows", async () => {
    const autumn = fakeAutumn();
    const member = newMember("Ada Buyer");

    const firstOwner = newOwner();
    const firstMapId = await start(autumn.client, firstOwner, {
      links: [],
      members: [member],
    });
    autumn.finishTurn();
    await advance(firstMapId, autumn.client);
    autumn.finishTurn();
    await advance(firstMapId, autumn.client);

    // A second creator knows the same person differently.
    const liker: AudienceMember = {
      ...member,
      name: "Ada B.",
      interactions: { ...NO_INTERACTIONS, likes: { count: 20 } },
    };
    const secondOwner = newOwner();
    const secondMapId = await start(autumn.client, secondOwner, {
      links: [],
      members: [liker],
    });

    const second = await readMap(secondMapId, secondOwner);
    expect(second.people[0]).toMatchObject({
      name: "Ada B.",
      cached: true,
      relation: "Liked 20 posts",
      sharedContext: null,
      interactions: { bought: [], likes: { count: 20 } },
    });
  });
});

describe("when Autumn says no", () => {
  it("leaves no map behind when the task cannot start", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const outOfCredits: AutumnClient = {
      ...autumn.client,
      startTask: () => Promise.resolve(Err(new AutumnOutOfCreditsError(null))),
    };

    const started = await startMap(
      {
        ownerId,
        links: LINKS,
        audience: audienceOf([newMember("Ada Buyer")]),
      },
      outOfCredits,
    );

    expect(started.err).toBe(true);
    expect(started.val).toBeInstanceOf(AutumnOutOfCreditsError);
    const maps = await MAPS_DB.listMapsForViewer(ownerId);
    if (maps.err) {
      throw maps.val;
    }
    expect(maps.val.filter((map) => !map.isDemo)).toEqual([]);
  });

  it("refuses a map with no audience and no links before asking Autumn", async () => {
    const autumn = fakeAutumn();

    const started = await startMap(
      { ownerId: newOwner(), links: [], audience: null },
      autumn.client,
    );

    expect(started.err).toBe(true);
    expect(autumn.sent.tasks).toBe(0);
  });

  function failingMidRun(client: AutumnClient): AutumnClient {
    return {
      ...client,
      getState: () =>
        Promise.resolve(
          Ok({
            state: "failed",
            done: true,
            message: null,
            rows: 4,
            creditsUsed: 12,
            error: "out of credits",
            errorCode: "out_of_credits",
          }),
        ),
    };
  }

  it("fails a map that research left empty, and says why", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await start(autumn.client, ownerId, {
      links: LINKS,
      members: [],
    });

    await advance(mapId, failingMidRun(autumn.client));

    const map = await readMap(mapId, ownerId);
    expect(map.map.status).toBe("FAILED");
    expect(map.map.failureReason).toContain("credits");
    expect(map.map.creditsUsed).toBe(12);
    const runs = await readRuns(mapId);
    expect(runs.map((run) => [run.kind, run.status])).toEqual([
      ["MAP_RESEARCH", "FAILED"],
    ]);
    expect(autumn.sent.followUps).toBe(0);
  });

  it("keeps a map that already has its audience when research stops early", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await start(autumn.client, ownerId, {
      links: LINKS,
      members: [newMember("Ada Buyer")],
    });

    await advance(mapId, failingMidRun(autumn.client));

    const map = await readMap(mapId, ownerId);
    expect(map.map.status).toBe("READY");
    expect(map.map.failureReason).toContain("credits");
    expect(map.people.map((person) => person.name)).toEqual(["Ada Buyer"]);
  });

  it("leaves the map ready when the past-jobs pass fails", async () => {
    const autumn = fakeAutumn();
    const ownerId = newOwner();
    const mapId = await start(autumn.client, ownerId, {
      links: LINKS,
      members: [],
    });
    autumn.finishTurn();
    await advance(mapId, autumn.client);

    await advance(mapId, failingMidRun(autumn.client));

    const map = await readMap(mapId, ownerId);
    expect(map.map.status).toBe("READY");
    expect(map.map.failureReason).toBeNull();
    expect(map.people).toHaveLength(LINK_PEOPLE);
    const runs = await readRuns(mapId);
    expect(runs.map((run) => [run.kind, run.status])).toEqual([
      ["MAP_RESEARCH", "DONE"],
      ["PAST_JOBS", "FAILED"],
    ]);
  });
});
