import type {
  Goal,
  MapAffiliation,
  MapPerson,
  PersonSource,
} from "@/features/maps/types";
import { buildDraft } from "@/features/search/draft";
import {
  describeRank,
  describeWhy,
  type Candidate,
} from "@/features/search/explain";
import type {
  EdgeKind,
  Path,
  PathStep,
  SearchResult,
} from "@/features/search/schema";
import { findTarget, type TargetMatch } from "@/features/search/target";
import { readTie, scorePath, TIE_WEIGHTS } from "@/features/search/tieStrength";

export type SearchPeopleInput = {
  people: MapPerson[];
  query: string;
  goal: Goal;
  creatorName: string;
  // Recency is measured against this day. Defaults to today.
  now?: Date;
};

// A SearchResult before it is saved. The caller adds searchId, goal and query.
export type PeopleSearch = Pick<
  SearchResult,
  "target" | "outcome" | "paths" | "draft"
>;

type Edge = { edgeKind: EdgeKind; affiliation: MapAffiliation | null };

// How the person is tied to the target. With more than one tie the strongest
// wins: someone who left and came back counts as there now.
function strongestEdge(person: MapPerson, match: TargetMatch): Edge | null {
  let strongest: Edge | null = null;
  if (match.personIds.includes(person.id)) {
    strongest = { edgeKind: "SELF", affiliation: null };
  }

  for (const affiliation of person.affiliations) {
    if (!match.entityKeys.includes(affiliation.entityKey)) {
      continue;
    }
    const weight = TIE_WEIGHTS.edge[affiliation.kind];
    if (strongest === null || weight > TIE_WEIGHTS.edge[strongest.edgeKind]) {
      strongest = { edgeKind: affiliation.kind, affiliation };
    }
  }

  return strongest;
}

function findCandidates(
  known: MapPerson[],
  match: TargetMatch,
  now: Date,
): Candidate[] {
  const knownById = new Map<string, MapPerson>();
  for (const person of known) {
    knownById.set(person.id, person);
  }

  const candidates: Candidate[] = [];
  for (const person of known) {
    const edge = strongestEdge(person, match);
    if (edge === null) {
      continue;
    }

    let via: MapPerson | null = null;
    if (person.hop === 2) {
      const middle =
        person.viaPersonId === null
          ? undefined
          : knownById.get(person.viaPersonId);
      // Nobody the creator knows leads to this person, so there is no path.
      if (middle === undefined) {
        continue;
      }
      via = middle;
    }

    const tie = readTie(via ?? person);
    const hop = via === null ? 1 : 2;
    const score = scorePath({ tie, edgeKind: edge.edgeKind, hop, now });
    candidates.push({ person, via, tie, score, ...edge });
  }

  return candidates;
}

// Best first: direct paths, then by score. The name settles a draw so the
// order is the same on every run.
function byRank(a: Candidate, b: Candidate): number {
  const hopA = a.via === null ? 1 : 2;
  const hopB = b.via === null ? 1 : 2;
  if (hopA !== hopB) {
    return hopA - hopB;
  }
  if (a.score !== b.score) {
    return b.score - a.score;
  }
  return a.person.name.localeCompare(b.person.name);
}

function personStep(person: MapPerson): PathStep {
  return {
    kind: "person",
    label: person.name,
    personId: person.id,
    entityKey: null,
  };
}

function toSteps(candidate: Candidate): PathStep[] {
  const steps: PathStep[] = [
    { kind: "you", label: "You", personId: null, entityKey: null },
  ];
  if (candidate.via !== null) {
    steps.push(personStep(candidate.via));
  }
  steps.push(personStep(candidate.person));
  if (candidate.affiliation !== null) {
    steps.push({
      kind: "entity",
      label: candidate.affiliation.entityName,
      personId: null,
      entityKey: candidate.affiliation.entityKey,
    });
  }
  return steps;
}

function hasUrl(sources: PersonSource[], url: string): boolean {
  for (const source of sources) {
    if (source.url === url) {
      return true;
    }
  }
  return false;
}

// The source for the tie to the target comes first, then everything else
// known about the people on the path.
function toSources(candidate: Candidate): PersonSource[] {
  const others = [...candidate.person.sources];
  if (candidate.via !== null) {
    others.push(...candidate.via.sources);
  }

  const sources: PersonSource[] = [];
  const affiliationUrl = candidate.affiliation?.sourceUrl ?? null;
  if (affiliationUrl !== null && URL.canParse(affiliationUrl)) {
    let label = new URL(affiliationUrl).hostname.replace(/^www\./, "");
    for (const source of others) {
      if (source.url === affiliationUrl) {
        label = source.label;
      }
    }
    sources.push({ label, url: affiliationUrl });
  }

  for (const source of others) {
    if (!hasUrl(sources, source.url)) {
      sources.push(source);
    }
  }
  return sources;
}

function toPath(
  candidate: Candidate,
  above: Candidate | null,
  pathCount: number,
): Path {
  const { person, via, affiliation } = candidate;
  return {
    personId: person.id,
    personName: person.name,
    viaPersonId: via?.id ?? null,
    viaPersonName: via?.name ?? null,
    hop: via === null ? 1 : 2,
    entityName: affiliation?.entityName ?? null,
    entityKey: affiliation?.entityKey ?? null,
    edgeKind: candidate.edgeKind,
    steps: toSteps(candidate),
    why: describeWhy(candidate),
    rankReason: describeRank(candidate, above, pathCount),
    score: candidate.score,
    sources: toSources(candidate),
  };
}

// Finds every warm path to what the query names, best first, and drafts the
// ask for the top one. Pure and synchronous: it reads only the people passed in.
export function searchPeople(input: SearchPeopleInput): PeopleSearch {
  const now = input.now ?? new Date();
  const known: MapPerson[] = [];
  for (const person of input.people) {
    if (person.kind === "KNOWN") {
      known.push(person);
    }
  }

  const match = findTarget(known, input.query, input.goal);
  const candidates = findCandidates(known, match, now);
  candidates.sort(byRank);

  const paths: Path[] = [];
  let above: Candidate | null = null;
  for (const candidate of candidates) {
    paths.push(toPath(candidate, above, candidates.length));
    above = candidate;
  }

  const best = candidates[0];
  const topPath = paths[0];
  if (best === undefined || topPath === undefined) {
    return { target: match.target, outcome: "none", paths: [], draft: null };
  }

  const draft = buildDraft({
    path: topPath,
    recipient: best.via ?? best.person,
    target: match.target,
    goal: input.goal,
    creatorName: input.creatorName,
  });

  // Direct paths sort first, so the best one tells which kind was found.
  const outcome = best.via === null ? "direct" : "second_hop";
  return { target: match.target, outcome, paths, draft };
}
