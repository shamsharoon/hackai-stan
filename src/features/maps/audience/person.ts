import { describeInteractions } from "@/features/maps/interactions";
import { toIdentityKey } from "@/features/maps/keys";
import type {
  AudienceMember,
  Interactions,
  MapPerson,
  PersonInput,
} from "@/features/maps/types";

const STAN_SOURCE = { label: "Stan", url: "https://www.stan.store" };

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

export function toAudienceMember(person: MapPerson): AudienceMember {
  return {
    name: person.name,
    email: person.email,
    handle: person.handle,
    platform: person.platform,
    interactions: person.interactions,
  };
}
