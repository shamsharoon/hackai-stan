import { DB_UTILS, DEMO_MAP_ID } from "@/features/maps/db/dbUtils";
import { toIdentityKey } from "@/features/maps/keys";
import {
  NO_INTERACTIONS,
  type AffiliationInput,
  type PersonInput,
} from "@/features/maps/types";

import {
  demoAudiencePeople,
  rememberDemoAudience,
} from "./seed-data/demo-audience-people";
import { CONNECTIONS, type Connection } from "./seed-data/demo-connections";

const DEMO_MAP_NAME = "Demo map";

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
    sources: [
      { label: sourceLabel(connection.source), url: connection.source },
    ],
    cached: false,
    suggestion: null,
    affiliations,
  };
}

async function main(): Promise<void> {
  const people: PersonInput[] = [];
  for (const connection of CONNECTIONS) {
    people.push(personFromConnection(connection));
  }
  const audience = demoAudiencePeople();
  people.push(...audience);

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

  const cached = await rememberDemoAudience(audience, new Date());
  if (cached.err) {
    throw cached.val;
  }

  console.log(`[seed] ${DEMO_MAP_NAME}: ${String(people.length)} people`);
  console.log(
    `[seed] Graph cache: ${String(audience.length)} demo audience people`,
  );
}

main().catch((error: unknown) => {
  console.error("[seed] failed", error);
  process.exit(1);
});
