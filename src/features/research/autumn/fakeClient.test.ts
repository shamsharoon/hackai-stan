import { describe, expect, it } from "vitest";

import {
  audienceFileSchema,
  NO_INTERACTIONS,
  type AudienceMember,
  type PersonInput,
} from "@/features/maps/types";

import demoAudienceFile from "../../../../data/demo-audience.json";
import type { AutumnClient, AutumnRow } from "./client";
import { AutumnError } from "./errors";
import { createFakeAutumnClient } from "./fakeClient";
import {
  buildGrow,
  buildMapResearch,
  buildPastJobs,
  buildSecondHop,
  parseGrowRow,
  parseMapResearchRow,
  parsePastJobsRow,
  parseSecondHopRow,
  readMapResearchRows,
  toLookupKey,
  type MapResearchPerson,
} from "./tasks";

const TURN_MS = 6_000;
const DEMO_AUDIENCE = audienceFileSchema.parse(demoAudienceFile);
const CREATOR_LINKS = ["https://devpost.com/example-creator"];

function fakeWithClock() {
  const clock = { now: 1_000_000 };
  const client = createFakeAutumnClient({
    now: () => clock.now,
    turnMs: TURN_MS,
  });
  return { client, clock };
}

async function startTask(
  client: AutumnClient,
  task: ReturnType<typeof buildMapResearch>,
): Promise<string> {
  const started = await client.startTask(task);
  if (started.err) {
    throw started.val;
  }
  return started.val.taskId;
}

async function readState(client: AutumnClient, taskId: string) {
  const state = await client.getState(taskId);
  if (state.err) {
    throw state.val;
  }
  return state.val;
}

async function readRows(
  client: AutumnClient,
  taskId: string,
): Promise<AutumnRow[]> {
  const page = await client.getRows(taskId, null);
  if (page.err) {
    throw page.val;
  }
  return page.val.rows;
}

function parsePeople(rows: AutumnRow[]): Map<string, MapResearchPerson> {
  const people = new Map<string, MapResearchPerson>();
  for (const row of rows) {
    const parsed = parseMapResearchRow(row);
    if (parsed.err) {
      throw new Error(`Row ${row.rowId} did not parse.`);
    }
    people.set(parsed.val.person.identityKey, parsed.val);
  }
  return people;
}

function member(name: string, email: string): AudienceMember {
  return {
    name,
    email,
    handle: null,
    platform: null,
    interactions: NO_INTERACTIONS,
  };
}

describe("the fake Autumn client", () => {
  it("runs map research from queued to completed, with rows and credits climbing", async () => {
    const { client, clock } = fakeWithClock();
    const taskId = await startTask(
      client,
      buildMapResearch({ links: CREATOR_LINKS, audience: DEMO_AUDIENCE }),
    );

    const atStart = await readState(client, taskId);
    clock.now += TURN_MS / 2;
    const halfway = await readState(client, taskId);
    const rowsHalfway = await readRows(client, taskId);
    clock.now += TURN_MS / 2;
    const atEnd = await readState(client, taskId);
    const rowsAtEnd = await readRows(client, taskId);

    expect(atStart).toMatchObject({ state: "queued", done: false, rows: 0 });
    expect(halfway).toMatchObject({ state: "working", done: false });
    expect(halfway.rows).toBeGreaterThan(0);
    expect(halfway.rows).toBeLessThan(atEnd.rows);
    expect(rowsHalfway).toHaveLength(halfway.rows);
    expect(halfway.creditsUsed).toBeGreaterThan(atStart.creditsUsed);
    expect(atEnd.creditsUsed).toBeGreaterThan(halfway.creditsUsed);
    expect(atEnd).toMatchObject({
      state: "completed",
      done: true,
      error: null,
    });
    // 14 audience members and the 15 public connections in the seed data.
    expect(atEnd.rows).toBe(29);
    expect(rowsAtEnd).toHaveLength(29);
  });

  it("says what it is doing, and the message changes as it goes", async () => {
    const { client, clock } = fakeWithClock();
    const taskId = await startTask(
      client,
      buildMapResearch({ links: CREATOR_LINKS, audience: DEMO_AUDIENCE }),
    );

    const messages = new Set<string | null>();
    for (let step = 0; step < 12; step += 1) {
      clock.now += TURN_MS / 12;
      const state = await readState(client, taskId);
      messages.add(state.message);
    }

    expect(messages.has(null)).toBe(false);
    expect(messages.size).toBeGreaterThan(6);
  });

  it("returns each audience member under the key they were sent with, plus the public connections", async () => {
    const { client, clock } = fakeWithClock();
    const taskId = await startTask(
      client,
      buildMapResearch({ links: CREATOR_LINKS, audience: DEMO_AUDIENCE }),
    );
    clock.now += TURN_MS;

    const people = parsePeople(await readRows(client, taskId));

    expect(people.size).toBe(29);
    for (const audienceMember of DEMO_AUDIENCE) {
      const key = toLookupKey(audienceMember);
      expect(people.get(key)?.lookupKey).toBe(key);
    }

    const priya = people.get("email:priya.raman@example.com")?.person;
    expect(priya).toMatchObject({
      name: "Priya Raman",
      currentRole: "Product Marketing Manager",
      affiliations: [
        {
          entityName: "Notion",
          kind: "NOW",
          role: "Product Marketing Manager",
        },
      ],
    });
    expect(priya?.affiliations[0]?.sourceUrl).toMatch(/^https:\/\//);

    const kaibo = people.get("name:kaibo-h");
    expect(kaibo?.lookupKey).toBeNull();
    expect(kaibo?.person).toMatchObject({
      name: "Kaibo H.",
      kind: "KNOWN",
      hop: 1,
      sharedContext: "Hum AI",
      sources: [
        { label: "Devpost", url: "https://devpost.com/software/hum-ai" },
      ],
      affiliations: [
        {
          entityName: "Vercel",
          kind: "NOW",
          sourceUrl: "https://devpost.com/software/hum-ai",
        },
      ],
    });

    // The seed data has no company for this connection.
    expect(people.get("name:devin-g")?.person.affiliations).toEqual([]);
  });

  it("returns only the audience when no links are given", async () => {
    const { client, clock } = fakeWithClock();
    const taskId = await startTask(
      client,
      buildMapResearch({ links: [], audience: DEMO_AUDIENCE }),
    );
    clock.now += TURN_MS;

    const people = parsePeople(await readRows(client, taskId));

    expect(people.size).toBe(DEMO_AUDIENCE.length);
    expect(people.has("name:kaibo-h")).toBe(false);
  });

  it("can hand back a draft row before the turn is done, and complete rows after", async () => {
    const { client, clock } = fakeWithClock();
    const taskId = await startTask(
      client,
      buildMapResearch({ links: [], audience: DEMO_AUDIENCE }),
    );

    clock.now += TURN_MS / 2;
    const early = [...parsePeople(await readRows(client, taskId)).values()];
    clock.now += TURN_MS / 2;
    const final = [...parsePeople(await readRows(client, taskId)).values()];

    expect(early.some((person) => person.lookupKey === null)).toBe(true);
    expect(final.every((person) => person.lookupKey !== null)).toBe(true);
  });

  it("adds past employers on the follow-up turn", async () => {
    const { client, clock } = fakeWithClock();
    const firstId = await startTask(
      client,
      buildMapResearch({ links: CREATOR_LINKS, audience: DEMO_AUDIENCE }),
    );
    clock.now += TURN_MS;
    const beforeFollowUp = await readState(client, firstId);
    const rowsBefore = await readRows(client, firstId);

    const continued = await client.continueTask(firstId, buildPastJobs());
    if (continued.err) {
      throw continued.val;
    }
    const followUpId = continued.val.taskId;
    clock.now += TURN_MS / 2;
    const halfway = await readState(client, followUpId);
    clock.now += TURN_MS / 2;
    const afterFollowUp = await readState(client, followUpId);
    const rowsAfter = await readRows(client, followUpId);

    expect(halfway).toMatchObject({ state: "working", done: false, rows: 29 });
    expect(afterFollowUp).toMatchObject({
      state: "completed",
      done: true,
      rows: 29,
    });
    expect(afterFollowUp.creditsUsed).toBeGreaterThan(
      beforeFollowUp.creditsUsed,
    );

    const pastJobsOf = (rows: AutumnRow[], identityKey: string) => {
      for (const row of rows) {
        const jobs = parsePastJobsRow(row);
        if (jobs.ok && jobs.val.identityKey === identityKey) {
          return jobs.val.affiliations;
        }
      }
      return undefined;
    };

    const tobias = "email:tobias.lindqvist@example.com";
    expect(pastJobsOf(rowsBefore, tobias)).toEqual([]);
    expect(pastJobsOf(rowsAfter, tobias)).toMatchObject([
      { entityName: "RBC", kind: "BEFORE", role: "UX Designer" },
    ]);
    expect(pastJobsOf(rowsBefore, "name:kaibo-h")).toEqual([]);
    expect(pastJobsOf(rowsAfter, "name:kaibo-h")).toMatchObject([
      { entityName: "Shopify", kind: "BEFORE" },
      { entityName: "RBC", kind: "BEFORE" },
    ]);

    // The follow-up changes rows in place, so the same people come back.
    expect(parsePeople(rowsAfter).size).toBe(29);
  });

  it("gives a whole map after both turns: audience with what they did, connections, and past employers", async () => {
    const { client, clock } = fakeWithClock();
    const known: PersonInput[] = DEMO_AUDIENCE.map((audienceMember) => ({
      identityKey: toLookupKey(audienceMember),
      name: audienceMember.name,
      kind: "KNOWN",
      hop: 1,
      viaPersonId: null,
      profileLinks: [],
      email: audienceMember.email,
      handle: audienceMember.handle,
      platform: audienceMember.platform,
      relation: null,
      sharedContext: null,
      interactions: audienceMember.interactions,
      currentRole: null,
      sources: [],
      cached: false,
      suggestion: null,
      affiliations: [],
    }));
    const firstId = await startTask(
      client,
      buildMapResearch({ links: CREATOR_LINKS, audience: DEMO_AUDIENCE }),
    );
    clock.now += TURN_MS;
    const continued = await client.continueTask(firstId, buildPastJobs());
    if (continued.err) {
      throw continued.val;
    }
    clock.now += TURN_MS;

    const map = readMapResearchRows(
      await readRows(client, continued.val.taskId),
      known,
    );

    expect(map.skipped).toEqual([]);
    expect(map.people).toHaveLength(29);
    const tobias = map.people.find(
      (person) => person.identityKey === "email:tobias.lindqvist@example.com",
    );
    expect(tobias?.interactions.comments).toEqual({
      count: 11,
      lastDate: "2026-11-28",
    });
    expect(tobias?.affiliations).toMatchObject([
      { entityName: "Wealthsimple", kind: "NOW", role: "Product Designer" },
      { entityName: "RBC", kind: "BEFORE", role: "UX Designer" },
    ]);
    const julian = map.people.find(
      (person) => person.identityKey === "name:julian-c",
    );
    expect(julian?.affiliations).toMatchObject([
      { entityName: "Shopify", kind: "NOW" },
      { entityName: "Nous Research", kind: "BEFORE" },
      { entityName: "RBC", kind: "BEFORE" },
    ]);
  });

  it("keeps nothing in memory: another client reads the same task the same way", async () => {
    const { client, clock } = fakeWithClock();
    const taskId = await startTask(
      client,
      buildMapResearch({ links: CREATOR_LINKS, audience: DEMO_AUDIENCE }),
    );
    clock.now += TURN_MS / 3;
    const afterRestart = createFakeAutumnClient({
      now: () => clock.now,
      turnMs: TURN_MS,
    });

    expect(await readState(afterRestart, taskId)).toEqual(
      await readState(client, taskId),
    );
    expect(await readRows(afterRestart, taskId)).toEqual(
      await readRows(client, taskId),
    );
  });

  it("gives a person outside the seed data the same job on every map", async () => {
    const { client, clock } = fakeWithClock();
    const shared = member("Zed Okonkwo", "zed.okonkwo@example.org");
    const firstMap = await startTask(
      client,
      buildMapResearch({ links: [], audience: [shared] }),
    );
    const secondMap = await startTask(
      client,
      buildMapResearch({
        links: [],
        audience: [member("Someone Else", "someone@example.org"), shared],
      }),
    );
    clock.now += TURN_MS;

    const key = toLookupKey(shared);
    const onFirst = parsePeople(await readRows(client, firstMap)).get(key);
    const onSecond = parsePeople(await readRows(client, secondMap)).get(key);

    expect(onFirst?.person.affiliations).toHaveLength(1);
    expect(onFirst?.person.currentRole).not.toBeNull();
    expect(onSecond?.person.affiliations).toEqual(onFirst?.person.affiliations);
    expect(onSecond?.person.currentRole).toBe(onFirst?.person.currentRole);
  });

  describe("second hop", () => {
    const connections = [
      {
        name: "Priya Raman",
        profileLink: "https://example.com/people/priya-raman",
        company: "Notion",
      },
      { name: "Kaibo H.", profileLink: null, company: "Vercel" },
    ];

    async function runSecondHop(targetName: string) {
      const { client, clock } = fakeWithClock();
      const taskId = await startTask(
        client,
        buildSecondHop({ targetName, connections }),
      );
      clock.now += TURN_MS;
      const state = await readState(client, taskId);
      const rows = await readRows(client, taskId);
      return { state, rows };
    }

    it("finds Lee R. at Figma through Kaibo H.", async () => {
      const { state, rows } = await runSecondHop("Figma");

      expect(state).toMatchObject({ state: "completed", rows: 1 });
      const row = rows[0];
      if (row === undefined) {
        throw new Error("Expected one row.");
      }
      const found = parseSecondHopRow(row);
      if (found.err) {
        throw new Error("The row should parse.");
      }
      expect(found.val.throughName).toBe("Kaibo H.");
      expect(found.val.person).toMatchObject({
        name: "Lee R.",
        kind: "KNOWN",
        hop: 2,
        currentRole: "Product Designer",
        affiliations: [
          { entityName: "Figma", kind: "NOW", role: "Product Designer" },
        ],
      });
      expect(found.val.person.affiliations[0]?.sourceUrl).toMatch(
        /^https:\/\//,
      );
    });

    it("finds no one for a target with nowhere in its name", async () => {
      const { state, rows } = await runSecondHop("Nowhere Industries");

      expect(state).toMatchObject({ state: "completed", done: true, rows: 0 });
      expect(rows).toEqual([]);
    });

    it("finds one person through the first connection for any other target", async () => {
      const { rows } = await runSecondHop("Acme Tools");

      expect(rows).toHaveLength(1);
      const row = rows[0];
      if (row === undefined) {
        throw new Error("Expected one row.");
      }
      const found = parseSecondHopRow(row);
      if (found.err) {
        throw new Error("The row should parse.");
      }
      expect(found.val.throughName).toBe("Priya Raman");
      expect(found.val.person.hop).toBe(2);
      expect(found.val.person.affiliations).toMatchObject([
        { entityName: "Acme Tools", kind: "NOW" },
      ]);
    });
  });

  it("returns three people to meet for grow, each with something to do and a link", async () => {
    const { client, clock } = fakeWithClock();
    const taskId = await startTask(
      client,
      buildGrow({ targetName: "Figma", goal: "PARTNER", niche: "design" }),
    );
    clock.now += TURN_MS;

    const people: PersonInput[] = [];
    for (const row of await readRows(client, taskId)) {
      const person = parseGrowRow(row);
      if (person.err) {
        throw new Error("The row should parse.");
      }
      people.push(person.val);
    }

    expect(people).toHaveLength(3);
    for (const person of people) {
      expect(person.kind).toBe("TO_MEET");
      expect(person.suggestion?.action).not.toBe("");
      expect(person.suggestion?.url).toMatch(/^https:\/\//);
      expect(person.suggestion?.draft).toBe("");
    }
    expect(new Set(people.map((person) => person.identityKey)).size).toBe(3);
  });

  it("fails half way, out of credits, for a creator link marked autumn-fails", async () => {
    const { client, clock } = fakeWithClock();
    const taskId = await startTask(
      client,
      buildMapResearch({
        links: ["https://github.com/autumn-fails"],
        audience: [],
      }),
    );

    clock.now += TURN_MS * 0.4;
    expect(await readState(client, taskId)).toMatchObject({
      state: "working",
      done: false,
    });

    clock.now += TURN_MS * 0.2;
    const failed = await readState(client, taskId);
    expect(failed).toMatchObject({
      state: "failed",
      done: true,
      errorCode: "out_of_credits",
    });

    clock.now += TURN_MS;
    expect(await readState(client, taskId)).toEqual(failed);
  });

  it("returns an error for a task it did not start", async () => {
    const { client } = fakeWithClock();

    const state = await client.getState("cf632db769db4a14");
    const started = await client.startTask({
      prompt: "Find some people.",
      schema: {},
      schemaOrder: [],
      targetCount: 3,
    });

    expect(state.val).toBeInstanceOf(AutumnError);
    expect(started.val).toBeInstanceOf(AutumnError);
  });
});
