import { readFileSync } from "node:fs";
import path from "node:path";

import { Err, Ok, type Result } from "ts-results";

import { describeInteractions } from "@/features/maps/interactions";
import { toIdentityKey } from "@/features/maps/keys";
import {
  audienceFileSchema,
  type AffiliationInput,
  type AudienceMember,
  type PersonInput,
} from "@/features/maps/types";
import { rememberResearch } from "@/features/research/cache";
import type { DBError } from "@/server/errors";

import { DEMO_AUDIENCE_RESEARCH } from "./demo-audience-research";

const STAN_SOURCE = { label: "Stan", url: "https://www.stan.store" };

function profileUrlFor(member: AudienceMember): string {
  const slug = member.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `https://example.com/people/${slug}`;
}

function personFromAudienceMember(member: AudienceMember): PersonInput {
  const research =
    member.email === null ? undefined : DEMO_AUDIENCE_RESEARCH[member.email];
  const profileUrl = profileUrlFor(member);

  const affiliations: AffiliationInput[] = [];
  const sources = [STAN_SOURCE];
  const profileLinks: string[] = [];
  if (research !== undefined) {
    sources.push({ label: "Public profile", url: profileUrl });
    profileLinks.push(profileUrl);
    for (const affiliation of research.affiliations) {
      affiliations.push({ ...affiliation, sourceUrl: profileUrl });
    }
  }

  const products: string[] = [];
  for (const purchase of member.interactions.bought) {
    products.push(purchase.product);
  }

  const identity = {
    email: member.email,
    handle: member.handle,
    platform: member.platform,
    profileLinks,
    name: member.name,
  };

  return {
    ...identity,
    identityKey: toIdentityKey(identity),
    kind: "KNOWN",
    hop: 1,
    viaPersonId: null,
    relation: describeInteractions(member.interactions),
    sharedContext: products.length > 0 ? products.join(", ") : null,
    interactions: member.interactions,
    currentRole: research?.currentRole ?? null,
    sources,
    cached: false,
    suggestion: null,
    affiliations,
  };
}

function readDemoAudience(): AudienceMember[] {
  const filePath = path.join(process.cwd(), "data", "demo-audience.json");
  const raw: unknown = JSON.parse(readFileSync(filePath, "utf8"));
  const audience = audienceFileSchema.safeParse(raw);
  if (!audience.success) {
    throw new Error(
      `data/demo-audience.json is not valid: ${audience.error.message}`,
    );
  }
  return audience.data;
}

export function demoAudiencePeople(): PersonInput[] {
  const people: PersonInput[] = [];
  for (const member of readDemoAudience()) {
    people.push(personFromAudienceMember(member));
  }
  return people;
}

export async function rememberDemoAudience(
  people: PersonInput[],
  now: Date,
): Promise<Result<void, DBError>> {
  for (const person of people) {
    const remembered = await rememberResearch(person, true, now);
    if (remembered.err) {
      return Err(remembered.val);
    }
  }
  return Ok.EMPTY;
}
