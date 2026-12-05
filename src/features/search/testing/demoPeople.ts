import { describeInteractions } from "@/features/maps/interactions";
import { toEntityKey, toIdentityKey } from "@/features/maps/keys";
import {
  audienceFileSchema,
  NO_INTERACTIONS,
  type AffiliationKind,
  type AudienceMember,
  type MapAffiliation,
  type MapPerson,
} from "@/features/maps/types";

import demoAudienceFile from "../../../../data/demo-audience.json";
import { DEMO_AUDIENCE_RESEARCH } from "../../../../prisma/seed-data/demo-audience-research";
import {
  CONNECTIONS,
  type Connection,
} from "../../../../prisma/seed-data/demo-connections";

// Test people built from the same files the demo map is seeded from, shaped the
// way prisma/seed-demo.ts saves them. Tests search what the judges will search.

const TEST_MAP_ID = "test-map";
const STAN_SOURCE = { label: "Stan", url: "https://www.stan.store" };

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function makeAffiliation(
  entityName: string,
  kind: AffiliationKind,
  sourceUrl: string | null = null,
): MapAffiliation {
  const entityKey = toEntityKey(entityName);
  return {
    id: `${entityKey}-${kind}`,
    entityName,
    entityKey,
    kind,
    role: null,
    sourceUrl,
  };
}

// A person the creator knows, with nothing tying them yet. Pass what the test
// is about.
export function makePerson(
  name: string,
  fields: Partial<MapPerson> = {},
): MapPerson {
  const identity = {
    email: null,
    handle: null,
    platform: null,
    profileLinks: [],
    name,
  };
  return {
    ...identity,
    id: `person-${toSlug(name)}`,
    mapId: TEST_MAP_ID,
    identityKey: toIdentityKey(identity),
    kind: "KNOWN",
    hop: 1,
    viaPersonId: null,
    relation: null,
    sharedContext: null,
    interactions: NO_INTERACTIONS,
    currentRole: null,
    sources: [],
    cached: false,
    suggestion: null,
    affiliations: [],
    ...fields,
  };
}

function sourceLabel(url: string): string {
  if (url.includes("devpost.com")) {
    return "Devpost";
  }
  if (url.includes("github.com")) {
    return "GitHub";
  }
  return "Web";
}

function personFromConnection(connection: Connection): MapPerson {
  const affiliations: MapAffiliation[] = [];
  if (connection.company !== "Not found") {
    affiliations.push(
      makeAffiliation(connection.company, "NOW", connection.source),
    );
  }
  for (const company of connection.before) {
    affiliations.push(makeAffiliation(company, "BEFORE", connection.source));
  }

  return makePerson(connection.name, {
    relation: `Collabed on ${connection.via}`,
    sharedContext: connection.via,
    sources: [
      { label: sourceLabel(connection.source), url: connection.source },
    ],
    affiliations,
  });
}

function personFromAudienceMember(member: AudienceMember): MapPerson {
  const research =
    member.email === null ? undefined : DEMO_AUDIENCE_RESEARCH[member.email];
  const profileUrl = `https://example.com/people/${toSlug(member.name)}`;

  const affiliations: MapAffiliation[] = [];
  const sources = [STAN_SOURCE];
  const profileLinks: string[] = [];
  if (research !== undefined) {
    sources.push({ label: "Public profile", url: profileUrl });
    profileLinks.push(profileUrl);
    for (const affiliation of research.affiliations) {
      affiliations.push(
        makeAffiliation(affiliation.entityName, affiliation.kind, profileUrl),
      );
    }
  }

  const products: string[] = [];
  for (const purchase of member.interactions.bought) {
    products.push(purchase.product);
  }

  return makePerson(member.name, {
    email: member.email,
    handle: member.handle,
    platform: member.platform,
    profileLinks,
    relation: describeInteractions(member.interactions),
    sharedContext: products.length > 0 ? products.join(", ") : null,
    interactions: member.interactions,
    currentRole: research?.currentRole ?? null,
    sources,
    affiliations,
  });
}

export function demoPeople(): MapPerson[] {
  const audience = audienceFileSchema.safeParse(demoAudienceFile);
  if (!audience.success) {
    throw new Error(
      `data/demo-audience.json is not valid: ${audience.error.message}`,
    );
  }

  const people: MapPerson[] = [];
  for (const connection of CONNECTIONS) {
    people.push(personFromConnection(connection));
  }
  for (const member of audience.data) {
    people.push(personFromAudienceMember(member));
  }
  return people;
}

export function findPerson(people: MapPerson[], name: string): MapPerson {
  for (const person of people) {
    if (person.name === name) {
      return person;
    }
  }
  throw new Error(`No test person named ${name}`);
}
