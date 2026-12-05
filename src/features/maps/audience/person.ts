import { describeInteractions } from "@/features/maps/interactions";
import { toIdentityKey } from "@/features/maps/keys";
import type {
  AudienceMember,
  Interactions,
  MapPerson,
  PersonInput,
} from "@/features/maps/types";

const STAN_SOURCE = { label: "Stan", url: "https://www.stan.store" };

// An audience member as a person on the map, before any research: who they
// are and what they did for the creator. The identity key is the same key
// research sends to Autumn as their lookup key, so a row matches back.
export function toAudiencePerson(member: AudienceMember): PersonInput {
  const products: string[] = [];
  for (const purchase of member.interactions.bought) {
    if (!products.includes(purchase.product)) {
      products.push(purchase.product);
    }
  }

  const identity = {
    email: member.email,
    handle: member.handle,
    platform: member.platform,
    profileLinks: [],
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
    currentRole: null,
    sources: [STAN_SOURCE],
    cached: false,
    suggestion: null,
    affiliations: [],
  };
}

function hasInteractions(interactions: Interactions): boolean {
  return (
    interactions.bought.length > 0 ||
    interactions.comments !== null ||
    interactions.likes !== null
  );
}

// True for someone who came from the audience data. A person found in public
// sources has no email, no handle and no interactions.
export function isAudiencePerson(person: {
  email: string | null;
  handle: string | null;
  interactions: Interactions;
}): boolean {
  return (
    person.email !== null ||
    person.handle !== null ||
    hasInteractions(person.interactions)
  );
}

// The audience member a saved person came from. Research never changes these
// fields, so this reads the same before and after a research pass.
export function toAudienceMember(person: MapPerson): AudienceMember {
  return {
    name: person.name,
    email: person.email,
    handle: person.handle,
    platform: person.platform,
    interactions: person.interactions,
  };
}
