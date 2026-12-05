import "dotenv/config";

import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { CACHE_MAX_AGE_DAYS } from "@/config/choices";
import { readDemoAudience } from "@/features/maps/audience/demo";
import { demoAudienceSource } from "@/features/maps/audience/source";
import type {
  AudienceMember,
  MapAffiliation,
  MapPerson,
  MapWithPeople,
} from "@/features/maps/types";
import type { AutumnClient } from "@/features/research/autumn/client";
import { DB_UTILS as RESEARCH_DB } from "@/features/research/db/dbUtils";
import { startMap } from "@/features/research/startMap";
import {
  fakeAutumn,
  mapNetwork,
  newOwner,
  readMap,
  removeTestMaps,
} from "@/features/research/testing/network";

import {
  demoAudiencePeople,
  rememberDemoAudience,
} from "./demo-audience-people";

const DAY_MS = 86_400_000;
const AUDIENCE_SIZE = 14;

async function seedCache(now: Date): Promise<void> {
  const remembered = await rememberDemoAudience(demoAudiencePeople(), now);
  if (remembered.err) {
    throw remembered.val;
  }
}

function failsIfResearchStarts(): AutumnClient {
  return {
    ...fakeAutumn().client,
    startTask() {
      throw new Error("Mapping the demo audience started an Autumn task.");
    },
  };
}

async function mapDemoAudience(ownerId: string): Promise<MapWithPeople> {
  const started = await startMap(
    { ownerId, links: [], audience: demoAudienceSource() },
    failsIfResearchStarts(),
  );
  if (started.err) {
    throw started.val;
  }
  return readMap(started.val.mapId, ownerId);
}

function demoMembers(): AudienceMember[] {
  const audience = readDemoAudience();
  if (audience.err) {
    throw audience.val;
  }
  return audience.val;
}

function cachedPeople(people: MapPerson[]): MapPerson[] {
  return people.filter((person) => person.cached);
}

function findPerson(people: MapPerson[], name: string): MapPerson {
  const person = people.find((candidate) => candidate.name === name);
  if (person === undefined) {
    throw new Error(`${name} is not on the map.`);
  }
  return person;
}

function findTie(person: MapPerson, entityName: string): MapAffiliation {
  const tie = person.affiliations.find(
    (affiliation) => affiliation.entityName === entityName,
  );
  if (tie === undefined) {
    throw new Error(`${person.name} has no tie to ${entityName}.`);
  }
  return tie;
}

beforeAll(() => {
  if (process.env.DATABASE_URL === undefined) {
    throw new Error(
      "These tests use this checkout's database. Run scripts/prepare-env.sh first.",
    );
  }
});

afterEach(removeTestMaps);

describe("the seeded demo audience", () => {
  it("maps at once from the graph cache, with no Autumn task and no credits", async () => {
    await seedCache(new Date());

    const mapped = await mapDemoAudience(newOwner());

    expect(mapped.map.status).toBe("READY");
    expect(mapped.map.creditsUsed).toBe(0);
    expect(mapped.people).toHaveLength(AUDIENCE_SIZE);
    expect(cachedPeople(mapped.people)).toHaveLength(AUDIENCE_SIZE);
    const runs = await RESEARCH_DB.listRuns(mapped.map.id);
    if (runs.err) {
      throw runs.val;
    }
    expect(runs.val).toEqual([]);
  });

  it("shows the canned jobs and ties with their sources, next to what each person did", async () => {
    await seedCache(new Date());

    const mapped = await mapDemoAudience(newOwner());

    const tobias = findPerson(mapped.people, "Tobias Lindqvist");
    expect(tobias.currentRole).toBe("Product Designer");
    const tobiasProfile = "https://example.com/people/tobias-lindqvist";
    expect(tobias.affiliations).toHaveLength(2);
    expect(findTie(tobias, "Wealthsimple")).toMatchObject({
      kind: "NOW",
      sourceUrl: tobiasProfile,
    });
    expect(findTie(tobias, "RBC")).toMatchObject({
      kind: "BEFORE",
      sourceUrl: tobiasProfile,
    });
    expect(tobias.profileLinks).toEqual([tobiasProfile]);
    expect(tobias.interactions.comments?.count).toBe(11);

    const farah = findPerson(mapped.people, "Farah Qureshi");
    expect(findTie(farah, "Maya Okafor")).toMatchObject({
      kind: "COLLAB",
      sourceUrl: "https://example.com/people/farah-qureshi",
    });
    const owen = findPerson(mapped.people, "Owen Bradley");
    expect(findTie(owen, "Juniper Goods")).toMatchObject({
      kind: "NOW",
      sourceUrl: "https://example.com/people/owen-bradley",
    });
  });

  it("is cached again after a new seed run, once the earlier rows have expired", async () => {
    const expired = new Date(Date.now() - (CACHE_MAX_AGE_DAYS + 1) * DAY_MS);
    await seedCache(expired);
    await seedCache(new Date());

    const mapped = await mapDemoAudience(newOwner());

    expect(cachedPeople(mapped.people)).toHaveLength(AUDIENCE_SIZE);
  });

  it("costs only the link when it is mapped together with a public link", async () => {
    await seedCache(new Date());
    const autumn = fakeAutumn();
    const linkOwner = newOwner();
    const bothOwner = newOwner();

    const linkOnlyId = await mapNetwork(autumn, linkOwner, {
      withLinks: true,
      members: [],
    });
    const bothId = await mapNetwork(autumn, bothOwner, {
      withLinks: true,
      members: demoMembers(),
    });

    const linkOnly = await readMap(linkOnlyId, linkOwner);
    const both = await readMap(bothId, bothOwner);
    expect(linkOnly.map.creditsUsed).toBeGreaterThan(0);
    expect(both.map.creditsUsed).toBe(linkOnly.map.creditsUsed);
    expect(both.people).toHaveLength(linkOnly.people.length + AUDIENCE_SIZE);
    expect(cachedPeople(both.people)).toHaveLength(AUDIENCE_SIZE);
  });
});
