import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { CACHE_MAX_AGE_DAYS } from "@/config/choices";
import { toIdentityKeys } from "@/features/maps/keys";
import {
  affiliationKindSchema,
  NO_INTERACTIONS,
  personSourceSchema,
  type AudienceMember,
  type PersonInput,
} from "@/features/maps/types";
import { mergeResearch } from "@/features/research/autumn/tasks";
import { DB_UTILS, type CachedPersonRow } from "@/features/research/db/dbUtils";
import type { DBError } from "@/server/errors";

const MS_PER_DAY = 86_400_000;

export const cachedPersonDataSchema = z.object({
  name: z.string(),
  currentRole: z.string().nullable(),
  profileLinks: z.array(z.string()),
  sources: z.array(personSourceSchema),
  affiliations: z.array(
    z.object({
      entityName: z.string(),
      kind: affiliationKindSchema,
      role: z.string().nullable(),
      sourceUrl: z.string().nullable(),
    }),
  ),
  pastJobsChecked: z.boolean(),
});
export type CachedPersonData = z.infer<typeof cachedPersonDataSchema>;

function isFresh(row: CachedPersonRow, now: Date): boolean {
  const ageMs = now.getTime() - row.fetchedAt.getTime();
  return ageMs < CACHE_MAX_AGE_DAYS * MS_PER_DAY;
}

function sharesKey(row: CachedPersonRow, keys: string[]): boolean {
  return keys.some((key) => row.keys.includes(key));
}

function memberKeys(member: AudienceMember): string[] {
  return toIdentityKeys({ ...member, profileLinks: [] });
}

function toCachedData(
  person: PersonInput,
  pastJobsChecked: boolean,
): CachedPersonData {
  const factUrls = new Set(person.profileLinks);
  for (const affiliation of person.affiliations) {
    if (affiliation.sourceUrl !== null) {
      factUrls.add(affiliation.sourceUrl);
    }
  }

  return {
    name: person.name,
    currentRole: person.currentRole,
    profileLinks: person.profileLinks,
    sources: person.sources.filter((source) => factUrls.has(source.url)),
    affiliations: person.affiliations,
    pastJobsChecked,
  };
}

export async function findCachedResearch(
  members: AudienceMember[],
  now: Date,
): Promise<Result<Map<number, CachedPersonData>, DBError>> {
  const allKeys: string[] = [];
  for (const member of members) {
    allKeys.push(...memberKeys(member));
  }

  const rows = await DB_UTILS.findCachedPeople(allKeys);
  if (rows.err) {
    return Err(rows.val);
  }

  const found = new Map<number, CachedPersonData>();
  for (const [index, member] of members.entries()) {
    const keys = memberKeys(member);
    for (const row of rows.val) {
      if (!sharesKey(row, keys) || !isFresh(row, now)) {
        continue;
      }
      const data = cachedPersonDataSchema.safeParse(row.data);
      if (data.success && data.data.pastJobsChecked) {
        found.set(index, data.data);
        break;
      }
    }
  }
  return Ok(found);
}

export function applyCachedResearch(
  known: PersonInput,
  cached: CachedPersonData,
): PersonInput {
  const found: PersonInput = {
    ...known,
    profileLinks: cached.profileLinks,
    relation: null,
    sharedContext: null,
    interactions: NO_INTERACTIONS,
    currentRole: cached.currentRole,
    sources: cached.sources,
    affiliations: cached.affiliations,
  };
  return { ...mergeResearch(known, found), cached: true };
}

export async function rememberResearch(
  person: PersonInput,
  pastJobsChecked: boolean,
  now: Date,
): Promise<Result<void, DBError>> {
  const keys = toIdentityKeys(person);
  const strongestKey = keys[0];
  if (strongestKey === undefined) {
    return Ok.EMPTY;
  }

  const rows = await DB_UTILS.findCachedPeople(keys);
  if (rows.err) {
    return Err(rows.val);
  }
  const existing = rows.val[0];

  if (existing !== undefined && !pastJobsChecked && isFresh(existing, now)) {
    const data = cachedPersonDataSchema.safeParse(existing.data);
    if (data.success && data.data.pastJobsChecked) {
      return Ok.EMPTY;
    }
  }

  const allKeys: [string, ...string[]] = [strongestKey, ...keys.slice(1)];
  for (const key of existing?.keys ?? []) {
    if (!allKeys.includes(key)) {
      allKeys.push(key);
    }
  }

  const saved = await DB_UTILS.saveCachedPerson({
    id: existing?.id ?? null,
    keys: allKeys,
    data: toCachedData(person, pastJobsChecked),
    fetchedAt: now,
  });
  if (saved.err) {
    return Err(saved.val);
  }
  return Ok(saved.val);
}
