import type { Highlight } from "@/features/map-view/types";
import type {
  AffiliationKind,
  MapPerson,
  PersonKind,
} from "@/features/maps/types";

// The map is three columns: sources, people, entities. CSS places the columns,
// so the layout only decides the order of the rows and how far down each sits.
// Every `y` is the vertical centre of a row, in px from the top of the map body.

export const PERSON_PITCH = 32;
const SOURCE_PITCH = 36;
const ENTITY_PITCH = 28;
const FIRST_ROW_Y = 20;
const GROUP_GAP = 20;

export type Tie = "bought" | "commented" | "liked";

// Where a node or edge sits among the highlighted paths. 0 is the first path,
// which is the strongest. Null means it is on no path.
export type PathRank = number | null;

export type SourceNode = {
  label: string;
  count: number;
  y: number;
};

export type PersonNode = {
  id: string;
  name: string;
  kind: PersonKind;
  cached: boolean;
  how: string | null;
  ties: Tie[];
  y: number;
  // True for a second-hop person drawn under the person they come through.
  indented: boolean;
  rank: PathRank;
  dashed: boolean;
};

export type EntityNode = {
  entityKey: string;
  name: string;
  count: number;
  // False when everyone tied to it only worked there before.
  current: boolean;
  y: number;
  rank: PathRank;
};

export type SourceEdge = {
  id: string;
  sourceLabel: string;
  personId: string;
  fromY: number;
  toY: number;
};

export type EntityEdge = {
  id: string;
  personId: string;
  entityKey: string;
  kind: AffiliationKind;
  fromY: number;
  toY: number;
  rank: PathRank;
  dashed: boolean;
};

export type HopLink = {
  personId: string;
  viaPersonId: string;
  fromY: number;
  toY: number;
  rank: PathRank;
};

export type MapLayout = {
  height: number;
  sources: SourceNode[];
  people: PersonNode[];
  entities: EntityNode[];
  sourceEdges: SourceEdge[];
  // In paint order: edges on a path come last so they draw on top.
  entityEdges: EntityEdge[];
  hopLinks: HopLink[];
  toMeetLabelY: number | null;
};

const STAN_SOURCE_LABELS: Record<Tie, string> = {
  bought: "Stan buyers",
  commented: "Stan comments",
  liked: "Stan likes",
};

function listTies(person: MapPerson): Tie[] {
  const { bought, comments, likes } = person.interactions;
  const ties: Tie[] = [];
  if (bought.length > 0) {
    ties.push("bought");
  }
  if (comments !== null && comments.count > 0) {
    ties.push("commented");
  }
  if (likes !== null && likes.count > 0) {
    ties.push("liked");
  }
  return ties;
}

// A plain "Stan" source is dropped when the person has Stan interactions,
// because "Stan buyers" and the like already say where they came from.
function listSourceLabels(person: MapPerson, ties: Tie[]): string[] {
  const labels: string[] = [];
  for (const tie of ties) {
    labels.push(STAN_SOURCE_LABELS[tie]);
  }
  for (const source of person.sources) {
    const isPlainStan = source.label.trim().toLowerCase() === "stan";
    if (isPlainStan && ties.length > 0) {
      continue;
    }
    if (!labels.includes(source.label)) {
      labels.push(source.label);
    }
  }
  return labels;
}

function describeHow(person: MapPerson): string | null {
  if (person.relation !== null && person.relation.trim() !== "") {
    return person.relation;
  }

  const { bought, comments, likes } = person.interactions;
  const firstPurchase = bought[0];
  if (firstPurchase !== undefined) {
    return `Bought ${firstPurchase.product}`;
  }
  if (comments !== null && comments.count > 0) {
    if (comments.count === 1) {
      return "Commented once";
    }
    return `Commented ${String(comments.count)} times`;
  }
  if (likes !== null && likes.count > 0) {
    if (likes.count === 1) {
      return "Liked 1 post";
    }
    return `Liked ${String(likes.count)} posts`;
  }
  // Someone to meet has no tie yet, so say what to do first.
  if (person.suggestion !== null) {
    return person.suggestion.action;
  }
  return null;
}

type PathMarks = {
  people: Map<string, number>;
  dashedPeople: Set<string>;
  entities: Map<string, number>;
  edges: Map<string, number>;
  dashedEdges: Set<string>;
  hops: Map<string, number>;
};

function pairKey(first: string, second: string): string {
  return `${first}|${second}`;
}

function keepStrongest(ranks: Map<string, number>, key: string, rank: number) {
  const existing = ranks.get(key);
  if (existing === undefined || rank < existing) {
    ranks.set(key, rank);
  }
}

// Reads the highlight once into lookups, so each node and edge can ask
// "am I on a path, and which one".
function markPaths(highlight: Highlight | null): PathMarks {
  const marks: PathMarks = {
    people: new Map(),
    dashedPeople: new Set(),
    entities: new Map(),
    edges: new Map(),
    dashedEdges: new Set(),
    hops: new Map(),
  };
  if (highlight === null) {
    return marks;
  }

  for (const [rank, path] of highlight.paths.entries()) {
    let previousId: string | null = null;
    for (const personId of path.personIds) {
      keepStrongest(marks.people, personId, rank);
      if (path.dashed) {
        marks.dashedPeople.add(personId);
      }
      if (previousId !== null) {
        keepStrongest(marks.hops, pairKey(previousId, personId), rank);
      }
      previousId = personId;
    }

    if (path.entityKey === null) {
      continue;
    }
    keepStrongest(marks.entities, path.entityKey, rank);
    // The entity edge is the last step: from the person next to the target.
    if (previousId !== null) {
      const edgeKey = pairKey(previousId, path.entityKey);
      keepStrongest(marks.edges, edgeKey, rank);
      if (path.dashed) {
        marks.dashedEdges.add(edgeKey);
      }
    }
  }
  return marks;
}

// People found in the same sources sit together, so the source lines cross
// less. Each person is scored by the average position of their sources.
function orderBySource(
  people: MapPerson[],
  labelsById: Map<string, string[]>,
): MapPerson[] {
  const labelOrder: string[] = [];
  for (const person of people) {
    for (const label of labelsById.get(person.id) ?? []) {
      if (!labelOrder.includes(label)) {
        labelOrder.push(label);
      }
    }
  }

  const scored: { person: MapPerson; score: number; index: number }[] = [];
  for (const [index, person] of people.entries()) {
    const labels = labelsById.get(person.id) ?? [];
    let score = labelOrder.length;
    if (labels.length > 0) {
      let total = 0;
      for (const label of labels) {
        total += labelOrder.indexOf(label);
      }
      score = total / labels.length;
    }
    scored.push({ person, score, index });
  }
  scored.sort((a, b) => a.score - b.score || a.index - b.index);

  const ordered: MapPerson[] = [];
  for (const entry of scored) {
    ordered.push(entry.person);
  }
  return ordered;
}

type PersonRow = {
  person: MapPerson;
  y: number;
  viaPersonId: string | null;
};

// Known people first, each second-hop person right under the person they come
// through, then the people to meet as their own group at the bottom.
function placePeople(
  people: MapPerson[],
  labelsById: Map<string, string[]>,
): { rows: PersonRow[]; toMeetLabelY: number | null } {
  const known: MapPerson[] = [];
  const toMeet: MapPerson[] = [];
  const firstHopIds = new Set<string>();
  for (const person of people) {
    if (person.kind === "TO_MEET") {
      toMeet.push(person);
      continue;
    }
    known.push(person);
    if (person.hop === 1) {
      firstHopIds.add(person.id);
    }
  }

  const roots: MapPerson[] = [];
  const followersByVia = new Map<string, MapPerson[]>();
  for (const person of known) {
    const viaId = person.viaPersonId;
    if (person.hop === 2 && viaId !== null && firstHopIds.has(viaId)) {
      const followers = followersByVia.get(viaId) ?? [];
      followers.push(person);
      followersByVia.set(viaId, followers);
    } else {
      roots.push(person);
    }
  }

  const rows: PersonRow[] = [];
  let y = FIRST_ROW_Y;
  for (const root of orderBySource(roots, labelsById)) {
    rows.push({ person: root, y, viaPersonId: null });
    y += PERSON_PITCH;
    for (const follower of followersByVia.get(root.id) ?? []) {
      rows.push({ person: follower, y, viaPersonId: root.id });
      y += PERSON_PITCH;
    }
  }

  let toMeetLabelY: number | null = null;
  if (toMeet.length > 0) {
    if (rows.length > 0) {
      y += GROUP_GAP;
    }
    toMeetLabelY = y;
    y += PERSON_PITCH;
    for (const person of toMeet) {
      rows.push({ person, y, viaPersonId: null });
      y += PERSON_PITCH;
    }
  }

  return { rows, toMeetLabelY };
}

// Keeps each row at the height it wants when there is room, and pushes it down
// when the row above is in the way. `wanted` must be sorted, lowest first.
function spreadDown(wanted: number[], pitch: number): number[] {
  const placed: number[] = [];
  let floor = FIRST_ROW_Y;
  for (const y of wanted) {
    const at = Math.max(Math.round(y), floor);
    placed.push(at);
    floor = at + pitch;
  }
  return placed;
}

type Tally = {
  // The y of every person tied to this source or entity, one entry per person.
  peopleYs: number[];
};

function averageY(tally: Tally): number {
  let total = 0;
  for (const y of tally.peopleYs) {
    total += y;
  }
  return total / tally.peopleYs.length;
}

// Each source sits beside the people it found, so its lines stay short.
function placeSources(
  rows: PersonRow[],
  labelsById: Map<string, string[]>,
): SourceNode[] {
  const tallies = new Map<string, Tally>();
  for (const row of rows) {
    for (const label of labelsById.get(row.person.id) ?? []) {
      const tally = tallies.get(label) ?? { peopleYs: [] };
      tally.peopleYs.push(row.y);
      tallies.set(label, tally);
    }
  }

  const wanted: { label: string; count: number; y: number }[] = [];
  for (const [label, tally] of tallies) {
    wanted.push({ label, count: tally.peopleYs.length, y: averageY(tally) });
  }
  wanted.sort((a, b) => a.y - b.y);

  const wantedYs: number[] = [];
  for (const source of wanted) {
    wantedYs.push(source.y);
  }
  const placedYs = spreadDown(wantedYs, SOURCE_PITCH);

  const sources: SourceNode[] = [];
  for (const [index, source] of wanted.entries()) {
    sources.push({
      label: source.label,
      count: source.count,
      y: placedYs[index] ?? FIRST_ROW_Y,
    });
  }
  return sources;
}

type EntityTally = Tally & {
  entityKey: string;
  name: string;
  current: boolean;
};

// Shared companies stack at the top, most people first. A company one person
// is tied to sits level with that person, so its line runs straight across.
function placeEntities(rows: PersonRow[], marks: PathMarks): EntityNode[] {
  const tallies = new Map<string, EntityTally>();
  for (const row of rows) {
    const countedForPerson = new Set<string>();
    for (const affiliation of row.person.affiliations) {
      const key = affiliation.entityKey;
      let tally = tallies.get(key);
      if (tally === undefined) {
        tally = {
          entityKey: key,
          name: affiliation.entityName,
          current: false,
          peopleYs: [],
        };
        tallies.set(key, tally);
      }
      if (affiliation.kind !== "BEFORE") {
        tally.current = true;
      }
      if (!countedForPerson.has(key)) {
        countedForPerson.add(key);
        tally.peopleYs.push(row.y);
      }
    }
  }

  const shared: EntityTally[] = [];
  const single: EntityTally[] = [];
  for (const tally of tallies.values()) {
    if (tally.peopleYs.length > 1) {
      shared.push(tally);
    } else {
      single.push(tally);
    }
  }
  shared.sort(
    (a, b) =>
      b.peopleYs.length - a.peopleYs.length ||
      averageY(a) - averageY(b) ||
      a.name.localeCompare(b.name),
  );
  single.sort(
    (a, b) =>
      averageY(a) - averageY(b) ||
      Number(b.current) - Number(a.current) ||
      a.name.localeCompare(b.name),
  );

  const ordered = [...shared, ...single];
  const wantedYs: number[] = [];
  for (const tally of ordered) {
    const isShared = tally.peopleYs.length > 1;
    wantedYs.push(isShared ? FIRST_ROW_Y : averageY(tally));
  }
  const placedYs = spreadDown(wantedYs, ENTITY_PITCH);

  const entities: EntityNode[] = [];
  for (const [index, tally] of ordered.entries()) {
    entities.push({
      entityKey: tally.entityKey,
      name: tally.name,
      count: tally.peopleYs.length,
      current: tally.current,
      y: placedYs[index] ?? FIRST_ROW_Y,
      rank: marks.entities.get(tally.entityKey) ?? null,
    });
  }
  return entities;
}

// Edges on no path first, then weaker paths, then the first path on top.
function paintOrder(edge: EntityEdge): number {
  if (edge.rank === null) {
    return Number.NEGATIVE_INFINITY;
  }
  return -edge.rank;
}

export function layoutNetworkMap(
  people: MapPerson[],
  highlight: Highlight | null,
): MapLayout {
  const marks = markPaths(highlight);

  const tiesById = new Map<string, Tie[]>();
  const labelsById = new Map<string, string[]>();
  for (const person of people) {
    const ties = listTies(person);
    tiesById.set(person.id, ties);
    labelsById.set(person.id, listSourceLabels(person, ties));
  }

  const { rows, toMeetLabelY } = placePeople(people, labelsById);
  const sources = placeSources(rows, labelsById);
  const entities = placeEntities(rows, marks);

  const personYById = new Map<string, number>();
  for (const row of rows) {
    personYById.set(row.person.id, row.y);
  }
  const sourceYByLabel = new Map<string, number>();
  for (const source of sources) {
    sourceYByLabel.set(source.label, source.y);
  }
  const entityYByKey = new Map<string, number>();
  for (const entity of entities) {
    entityYByKey.set(entity.entityKey, entity.y);
  }

  const personNodes: PersonNode[] = [];
  const sourceEdges: SourceEdge[] = [];
  const entityEdges: EntityEdge[] = [];
  const hopLinks: HopLink[] = [];

  for (const row of rows) {
    const person = row.person;
    personNodes.push({
      id: person.id,
      name: person.name,
      kind: person.kind,
      cached: person.cached,
      how: describeHow(person),
      ties: tiesById.get(person.id) ?? [],
      y: row.y,
      indented: row.viaPersonId !== null,
      rank: marks.people.get(person.id) ?? null,
      dashed: marks.dashedPeople.has(person.id),
    });

    for (const label of labelsById.get(person.id) ?? []) {
      sourceEdges.push({
        id: pairKey(label, person.id),
        sourceLabel: label,
        personId: person.id,
        fromY: sourceYByLabel.get(label) ?? row.y,
        toY: row.y,
      });
    }

    for (const affiliation of person.affiliations) {
      const edgeKey = pairKey(person.id, affiliation.entityKey);
      entityEdges.push({
        id: affiliation.id,
        personId: person.id,
        entityKey: affiliation.entityKey,
        kind: affiliation.kind,
        fromY: row.y,
        toY: entityYByKey.get(affiliation.entityKey) ?? row.y,
        rank: marks.edges.get(edgeKey) ?? null,
        dashed: affiliation.kind === "BEFORE" || marks.dashedEdges.has(edgeKey),
      });
    }

    if (row.viaPersonId !== null) {
      hopLinks.push({
        personId: person.id,
        viaPersonId: row.viaPersonId,
        fromY: personYById.get(row.viaPersonId) ?? row.y,
        toY: row.y,
        rank: marks.hops.get(pairKey(row.viaPersonId, person.id)) ?? null,
      });
    }
  }
  entityEdges.sort((a, b) => paintOrder(a) - paintOrder(b));

  let bottom = toMeetLabelY ?? 0;
  for (const node of [...sources, ...personNodes, ...entities]) {
    bottom = Math.max(bottom, node.y);
  }
  const height = people.length === 0 ? 0 : bottom + FIRST_ROW_Y;

  return {
    height,
    sources,
    people: personNodes,
    entities,
    sourceEdges,
    entityEdges,
    hopLinks,
    toMeetLabelY,
  };
}
