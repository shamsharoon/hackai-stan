import { describeInteractions } from "@/features/maps/interactions";
import type {
  AffiliationKind,
  Interactions,
  MapAffiliation,
  MapPerson,
} from "@/features/maps/types";
import type { EdgeKind } from "@/features/search/schema";
import {
  TIE_WEIGHTS,
  type Tie,
  type TieTier,
} from "@/features/search/tieStrength";

// The words on a path card: why this person, and why the path sits where it
// does in the order.

// One way to reach the target, before it is turned into a Path.
export type Candidate = {
  // The person tied to the target.
  person: MapPerson;
  // Set on a 2-hop path: the person the creator knows, who knows `person`.
  via: MapPerson | null;
  edgeKind: EdgeKind;
  // Null when the person is the target.
  affiliation: MapAffiliation | null;
  // The creator's tie to the person they know: `via` on a 2-hop path.
  tie: Tie;
  score: number;
};

type TierWords = {
  // "Closest tie: a buyer"
  noun: (interactions: Interactions) => string;
  // "Works there now, but only liked one post"
  limit: (interactions: Interactions) => string;
};

function commentCount(interactions: Interactions): number {
  return interactions.comments?.count ?? 0;
}

function likeCount(interactions: Interactions): number {
  return interactions.likes?.count ?? 0;
}

function timesPhrase(count: number): string {
  if (count === 1) {
    return "once";
  }
  return `${String(count)} times`;
}

const TIER_WORDS: Record<TieTier, TierWords> = {
  bought: {
    noun: (interactions) => {
      const comments = commentCount(interactions);
      if (comments > 0) {
        return `a buyer who commented ${timesPhrase(comments)}`;
      }
      return "a buyer";
    },
    limit: () => "has only bought from you",
  },
  frequentCommenter: {
    noun: (interactions) =>
      `a regular who commented ${timesPhrase(commentCount(interactions))}`,
    limit: () => "has commented but not bought",
  },
  collaborator: {
    noun: () => "a public collaborator",
    limit: () => "has only worked with you in public",
  },
  occasionalCommenter: {
    noun: () => "an occasional commenter",
    limit: (interactions) =>
      `only commented ${timesPhrase(commentCount(interactions))}`,
  },
  repeatLiker: {
    noun: (interactions) =>
      `someone who liked ${String(likeCount(interactions))} posts`,
    limit: (interactions) =>
      `only liked ${String(likeCount(interactions))} posts`,
  },
  oneTimeLiker: {
    noun: () => "someone who liked one post",
    limit: () => "only liked one post",
  },
  none: {
    noun: () => "someone you have not talked with yet",
    limit: () => "has not interacted with you yet",
  },
};

const EDGE_PHRASES: Record<AffiliationKind, (entityName: string) => string> = {
  NOW: (entityName) => `now at ${entityName}`,
  BEFORE: (entityName) => `worked at ${entityName} before`,
  COLLAB: (entityName) => `collabed with ${entityName}`,
};

const EDGE_FACTS: Record<EdgeKind, string> = {
  NOW: "works there now",
  BEFORE: "worked there before",
  COLLAB: "has collabed with them",
  SELF: "is the person you asked for",
};

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

// "Collabed on CutOS, bought your program". Null when nothing ties them.
function describeTie(person: MapPerson, tie: Tie): string | null {
  const interactions = describeInteractions(person.interactions);
  if (!tie.signals.includes("collaborator") || person.relation === null) {
    return interactions;
  }
  if (interactions === null) {
    return person.relation;
  }
  return `${person.relation}, ${lowerFirst(interactions)}`;
}

function describeEdge(candidate: Candidate): string | null {
  if (candidate.edgeKind === "SELF" || candidate.affiliation === null) {
    return null;
  }
  return EDGE_PHRASES[candidate.edgeKind](candidate.affiliation.entityName);
}

// "Bought your program, commented 6 times · now at Notion"
export function describeWhy(candidate: Candidate): string {
  const knownPerson = candidate.via ?? candidate.person;
  const tie = describeTie(knownPerson, candidate.tie) ?? "On your map";
  const edge = describeEdge(candidate);

  if (candidate.via !== null) {
    const reached =
      edge === null
        ? candidate.person.name
        : `${candidate.person.name} (${edge})`;
    return `${tie} · knows ${reached}`;
  }
  if (edge === null) {
    return tie;
  }
  // A past job leads the line: that they left is the first thing to know.
  if (candidate.edgeKind === "BEFORE") {
    return `${capitalise(edge)} · ${lowerFirst(tie)}`;
  }
  return `${tie} · ${edge}`;
}

function tierNoun(candidate: Candidate): string {
  const knownPerson = candidate.via ?? candidate.person;
  return TIER_WORDS[candidate.tie.tier].noun(knownPerson.interactions);
}

// Says in plain words why a path sits where it does. `above` is the path
// ranked just before it, or null for the top path.
export function describeRank(
  candidate: Candidate,
  above: Candidate | null,
  pathCount: number,
): string {
  const noun = tierNoun(candidate);

  if (candidate.via !== null) {
    const route = `${candidate.via.name} would introduce you to ${candidate.person.name}`;
    if (above === null) {
      return `Closest route, two steps away: ${route}`;
    }
    return `Two steps away: ${route}`;
  }

  if (above === null) {
    if (pathCount === 1) {
      return `Your only path: ${noun}`;
    }
    return `Closest tie: ${noun}`;
  }

  const edgeFact = EDGE_FACTS[candidate.edgeKind];
  const tierGap =
    TIE_WEIGHTS.tier[candidate.tie.tier] - TIE_WEIGHTS.tier[above.tie.tier];

  if (tierGap < 0) {
    const limit = TIER_WORDS[candidate.tie.tier].limit(
      candidate.person.interactions,
    );
    return `${capitalise(edgeFact)}, but ${limit}`;
  }
  if (tierGap > 0) {
    return `${capitalise(noun)}, but ${edgeFact}`;
  }
  if (candidate.edgeKind !== above.edgeKind) {
    return `Same kind of tie as ${above.person.name}, but ${edgeFact}`;
  }
  if (candidate.score === above.score) {
    return `As close a tie as ${above.person.name}`;
  }
  return `Same kind of tie as ${above.person.name}, with fewer or older interactions`;
}
