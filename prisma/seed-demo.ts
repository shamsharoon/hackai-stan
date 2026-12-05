import { readFileSync } from "node:fs";
import path from "node:path";

import { DB_UTILS, DEMO_MAP_ID } from "@/features/maps/db/dbUtils";
import { describeInteractions } from "@/features/maps/interactions";
import { toIdentityKey } from "@/features/maps/keys";
import {
  audienceFileSchema,
  NO_INTERACTIONS,
  type AffiliationInput,
  type AudienceMember,
  type PersonInput,
} from "@/features/maps/types";

import { DEMO_AUDIENCE_RESEARCH } from "./seed-data/demo-audience-research";
import { CONNECTIONS, type Connection } from "./seed-data/demo-connections";

// Seeds one demo map that every signed-in user can read. It is safe to run again:
// each person is found by identity key and overwritten, and people no longer in
// the seed data are removed.

const DEMO_MAP_NAME = "Demo map";
const STAN_SOURCE = { label: "Stan", url: "https://www.stan.store" };

function sourceLabel(url: string): string {
  if (url.includes("devpost.com")) {
    return "Devpost";
  }
  if (url.includes("github.com")) {
    return "GitHub";
  }
  return "Web";
}

function personFromConnection(connection: Connection): PersonInput {
  const affiliations: AffiliationInput[] = [];
  if (connection.company !== "Not found") {
    affiliations.push({
      entityName: connection.company,
      kind: "NOW",
      role: null,
      sourceUrl: connection.source,
    });
  }
  for (const company of connection.before) {
    affiliations.push({
      entityName: company,
      kind: "BEFORE",
      role: null,
      sourceUrl: connection.source,
    });
  }

  const identity = {
    email: null,
    handle: null,
    platform: null,
    profileLinks: [],
    name: connection.name,
  };

  return {
    ...identity,
    identityKey: toIdentityKey(identity),
    kind: "KNOWN",
    hop: 1,
    viaPersonId: null,
    relation: `Collabed on ${connection.via}`,
    sharedContext: connection.via,
    interactions: NO_INTERACTIONS,
    currentRole: null,
    sources: [{ label: sourceLabel(connection.source), url: connection.source }],
    cached: false,
    suggestion: null,
    affiliations,
  };
}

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
    throw new Error(`data/demo-audience.json is not valid: ${audience.error.message}`);
  }
  return audience.data;
}

async function main(): Promise<void> {
  const people: PersonInput[] = [];
  for (const connection of CONNECTIONS) {
    people.push(personFromConnection(connection));
  }
  for (const member of readDemoAudience()) {
    people.push(personFromAudienceMember(member));
  }

  const map = await DB_UTILS.saveDemoMap(DEMO_MAP_NAME);
  if (map.err) {
    throw map.val;
  }

  const identityKeys: string[] = [];
  for (const person of people) {
    const saved = await DB_UTILS.savePerson(DEMO_MAP_ID, person);
    if (saved.err) {
      throw saved.val;
    }
    identityKeys.push(person.identityKey);
  }

  const removed = await DB_UTILS.removePeopleExcept(DEMO_MAP_ID, identityKeys);
  if (removed.err) {
    throw removed.val;
  }

  console.log(`[seed] ${DEMO_MAP_NAME}: ${String(people.length)} people`);
}

// A seed that fails must stop the start script, so this is the one place that throws.
main().catch((error: unknown) => {
  console.error("[seed] failed", error);
  process.exit(1);
});
