import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import { toEntityKey } from "@/features/maps/keys";
import {
  interactionsSchema,
  personSourceSchema,
  suggestionSchema,
  type MapAffiliation,
  type MapPerson,
  type MapSummary,
  type MapWithPeople,
  type PersonInput,
} from "@/features/maps/types";
import { db } from "@/server/db/client";
import { DBError, NotFoundError } from "@/server/errors";

// The seeded demo map has a fixed id so the seed can run again and again.
export const DEMO_MAP_ID = "demo-map";

const mapSummaryInclude = {
  _count: { select: { people: true } },
} satisfies Prisma.MapInclude;

type MapRow = Prisma.MapGetPayload<{ include: typeof mapSummaryInclude }>;
type PersonRow = Prisma.PersonGetPayload<{ include: { affiliations: true } }>;

const sourcesSchema = z.array(personSourceSchema);

function toMapSummary(row: MapRow): MapSummary {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    isDemo: row.isDemo,
    links: row.links,
    audienceFileName: row.audienceFileName,
    peopleCount: row._count.people,
    creditsUsed: row.creditsUsed,
    failureReason: row.failureReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toMapPerson(row: PersonRow): Result<MapPerson, DBError> {
  const interactions = interactionsSchema.safeParse(row.interactions);
  if (!interactions.success) {
    return Err(new DBError(interactions.error));
  }

  const sources = sourcesSchema.safeParse(row.sources);
  if (!sources.success) {
    return Err(new DBError(sources.error));
  }

  const suggestion = suggestionSchema.nullable().safeParse(row.suggestion);
  if (!suggestion.success) {
    return Err(new DBError(suggestion.error));
  }

  const affiliations: MapAffiliation[] = [];
  for (const affiliation of row.affiliations) {
    affiliations.push({
      id: affiliation.id,
      entityName: affiliation.entityName,
      entityKey: affiliation.entityKey,
      kind: affiliation.kind,
      role: affiliation.role,
      sourceUrl: affiliation.sourceUrl,
    });
  }

  return Ok({
    id: row.id,
    mapId: row.mapId,
    identityKey: row.identityKey,
    name: row.name,
    kind: row.kind,
    hop: row.hop === 2 ? 2 : 1,
    viaPersonId: row.viaPersonId,
    profileLinks: row.profileLinks,
    email: row.email,
    handle: row.handle,
    platform: row.platform,
    relation: row.relation,
    sharedContext: row.sharedContext,
    interactions: interactions.data,
    currentRole: row.currentRole,
    sources: sources.data,
    cached: row.cached,
    suggestion: suggestion.data,
    affiliations,
  });
}

// A viewer can read their own maps and the demo map, nothing else.
function readableBy(userId: string): Prisma.MapWhereInput {
  return { OR: [{ ownerId: userId }, { isDemo: true }] };
}

export type NewMap = {
  ownerId: string;
  name: string;
  links: string[];
  audienceFileName: string | null;
};

// A map's progress numbers, for the screen that watches it being built.
export type MapProgressRow = {
  map: MapSummary;
  // Newest first.
  newestPeople: { id: string; name: string }[];
};

const NEWEST_PEOPLE_SHOWN = 5;

export const DB_UTILS = {
  // A new map starts as MAPPING and has no people yet.
  async createMap(input: NewMap): Promise<Result<{ id: string }, DBError>> {
    try {
      const row = await db.map.create({
        data: {
          ownerId: input.ownerId,
          name: input.name,
          links: input.links,
          audienceFileName: input.audienceFileName,
          status: "MAPPING",
        },
        select: { id: true },
      });
      return Ok({ id: row.id });
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // For a map that needed no research. Changes nothing unless it is MAPPING.
  async markMapReady(mapId: string): Promise<Result<void, DBError>> {
    try {
      await db.map.updateMany({
        where: { id: mapId, status: "MAPPING" },
        data: { status: "READY" },
      });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // Removes the map with its people, runs and searches (the schema cascades).
  // Only the owner can, and never the demo map.
  async deleteOwnedMap(
    mapId: string,
    ownerId: string,
  ): Promise<Result<void, DBError | NotFoundError>> {
    try {
      const deleted = await db.map.deleteMany({
        where: { id: mapId, ownerId, isDemo: false },
      });
      if (deleted.count === 0) {
        return Err(new NotFoundError("Map not found."));
      }
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async getOwnedMapProgress(
    mapId: string,
    ownerId: string,
  ): Promise<Result<MapProgressRow, DBError | NotFoundError>> {
    try {
      const row = await db.map.findFirst({
        where: { id: mapId, ownerId },
        include: {
          ...mapSummaryInclude,
          people: {
            select: { id: true, name: true },
            orderBy: { updatedAt: "desc" },
            take: NEWEST_PEOPLE_SHOWN,
          },
        },
      });
      if (row === null) {
        return Err(new NotFoundError("Map not found."));
      }

      return Ok({ map: toMapSummary(row), newestPeople: row.people });
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // Everyone on a map, whoever asks. Research uses it to add to saved people.
  async listPeople(mapId: string): Promise<Result<MapPerson[], DBError>> {
    try {
      const rows = await db.person.findMany({
        where: { mapId },
        include: { affiliations: { orderBy: { createdAt: "asc" } } },
        orderBy: { createdAt: "asc" },
      });

      const people: MapPerson[] = [];
      for (const row of rows) {
        const person = toMapPerson(row);
        if (person.err) {
          return Err(person.val);
        }
        people.push(person.val);
      }
      return Ok(people);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // The viewer's own maps, newest first, then the demo map.
  async listMapsForViewer(
    userId: string,
  ): Promise<Result<MapSummary[], DBError>> {
    try {
      const rows = await db.map.findMany({
        where: readableBy(userId),
        include: mapSummaryInclude,
        orderBy: [{ isDemo: "asc" }, { updatedAt: "desc" }],
      });

      const maps: MapSummary[] = [];
      for (const row of rows) {
        maps.push(toMapSummary(row));
      }
      return Ok(maps);
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async getMapForViewer(
    mapId: string,
    userId: string,
  ): Promise<Result<MapWithPeople, DBError | NotFoundError>> {
    try {
      const row = await db.map.findFirst({
        where: { id: mapId, ...readableBy(userId) },
        include: {
          ...mapSummaryInclude,
          people: {
            include: { affiliations: { orderBy: { createdAt: "asc" } } },
            orderBy: { createdAt: "asc" },
          },
        },
      });
      if (row === null) {
        return Err(new NotFoundError("Map not found."));
      }

      const people: MapPerson[] = [];
      for (const personRow of row.people) {
        const person = toMapPerson(personRow);
        if (person.err) {
          return Err(person.val);
        }
        people.push(person.val);
      }

      return Ok({ map: toMapSummary(row), people });
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // The viewer's newest finished map. Falls back to the demo map.
  async getLatestReadyMapForUser(
    userId: string,
  ): Promise<Result<MapSummary, DBError | NotFoundError>> {
    try {
      const row = await db.map.findFirst({
        where: { status: "READY", ...readableBy(userId) },
        include: mapSummaryInclude,
        orderBy: [{ isDemo: "asc" }, { updatedAt: "desc" }],
      });
      if (row === null) {
        return Err(new NotFoundError("No map is ready yet."));
      }

      return Ok(toMapSummary(row));
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async saveDemoMap(name: string): Promise<Result<void, DBError>> {
    try {
      await db.map.upsert({
        where: { id: DEMO_MAP_ID },
        create: {
          id: DEMO_MAP_ID,
          name,
          isDemo: true,
          status: "READY",
          links: [],
        },
        update: { name, isDemo: true, status: "READY", ownerId: null },
      });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // Makes one person match the input. The person is found by identityKey, and
  // their affiliations end up as exactly the ones listed: missing ones are
  // added, changed ones updated, and ones no longer listed removed. Saving the
  // same input twice changes nothing the second time.
  async savePerson(
    mapId: string,
    person: PersonInput,
  ): Promise<Result<{ id: string }, DBError>> {
    const fields = {
      name: person.name,
      kind: person.kind,
      hop: person.hop,
      viaPersonId: person.viaPersonId,
      profileLinks: person.profileLinks,
      email: person.email,
      handle: person.handle,
      platform: person.platform,
      relation: person.relation,
      sharedContext: person.sharedContext,
      interactions: person.interactions,
      currentRole: person.currentRole,
      sources: person.sources,
      cached: person.cached,
      suggestion: person.suggestion ?? Prisma.DbNull,
    };

    try {
      const saved = await db.$transaction(async (tx) => {
        const row = await tx.person.upsert({
          where: {
            mapId_identityKey: { mapId, identityKey: person.identityKey },
          },
          create: { mapId, identityKey: person.identityKey, ...fields },
          update: fields,
          select: { id: true },
        });

        const keptIds: string[] = [];
        for (const affiliation of person.affiliations) {
          const entityKey = toEntityKey(affiliation.entityName);
          const details = {
            entityName: affiliation.entityName,
            role: affiliation.role,
            sourceUrl: affiliation.sourceUrl,
          };
          const kept = await tx.affiliation.upsert({
            where: {
              personId_entityKey_kind: {
                personId: row.id,
                entityKey,
                kind: affiliation.kind,
              },
            },
            create: {
              personId: row.id,
              entityKey,
              kind: affiliation.kind,
              ...details,
            },
            update: details,
            select: { id: true },
          });
          keptIds.push(kept.id);
        }

        await tx.affiliation.deleteMany({
          where: { personId: row.id, id: { notIn: keptIds } },
        });

        return row;
      });

      return Ok({ id: saved.id });
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  // Removes people the caller no longer lists. The seed uses this to converge.
  async removePeopleExcept(
    mapId: string,
    identityKeys: string[],
  ): Promise<Result<void, DBError>> {
    try {
      await db.person.deleteMany({
        where: { mapId, identityKey: { notIn: identityKeys } },
      });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },
};
