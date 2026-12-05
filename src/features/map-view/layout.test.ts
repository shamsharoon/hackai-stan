import { describe, expect, test } from "vitest";

import { layoutNetworkMap, type MapLayout } from "@/features/map-view/layout";
import {
  NO_INTERACTIONS,
  type AffiliationKind,
  type MapPerson,
} from "@/features/maps/types";
import { toEntityKey } from "@/features/maps/keys";

type Job = [entityName: string, kind: AffiliationKind];

function person(
  id: string,
  jobs: Job[],
  overrides: Partial<MapPerson> = {},
): MapPerson {
  const affiliations: MapPerson["affiliations"] = [];
  for (const [index, [entityName, kind]] of jobs.entries()) {
    affiliations.push({
      id: `${id}-${String(index)}`,
      entityName,
      entityKey: toEntityKey(entityName),
      kind,
      role: null,
      sourceUrl: null,
    });
  }

  return {
    id,
    mapId: "map",
    identityKey: `name:${id}`,
    name: id,
    kind: "KNOWN",
    hop: 1,
    viaPersonId: null,
    profileLinks: [],
    email: null,
    handle: null,
    platform: null,
    relation: null,
    sharedContext: null,
    interactions: NO_INTERACTIONS,
    currentRole: null,
    sources: [{ label: "Devpost", url: "https://devpost.com" }],
    cached: false,
    suggestion: null,
    affiliations,
    ...overrides,
  };
}

const PEOPLE: MapPerson[] = [
  person("ana", [["Shopify", "NOW"]]),
  person("ben", [
    ["Notion", "NOW"],
    ["Shopify", "BEFORE"],
  ]),
  // Left Shopify and came back: one person, counted once.
  person("cy", [
    ["Shopify", "NOW"],
    ["Shopify Inc.", "BEFORE"],
    ["RBC", "BEFORE"],
  ]),
  person("dee", []),
];

function litPeople(layout: MapLayout): string[] {
  const ids: string[] = [];
  for (const node of layout.people) {
    if (node.rank !== null) {
      ids.push(node.id);
    }
  }
  return ids.sort();
}

function litEntities(layout: MapLayout): string[] {
  const keys: string[] = [];
  for (const node of layout.entities) {
    if (node.rank !== null) {
      keys.push(node.entityKey);
    }
  }
  return keys.sort();
}

function litEdges(layout: MapLayout): string[] {
  const pairs: string[] = [];
  for (const edge of layout.entityEdges) {
    if (edge.rank !== null) {
      pairs.push(`${edge.personId}>${edge.entityKey}`);
    }
  }
  return pairs.sort();
}

function yOfPerson(layout: MapLayout, id: string): number {
  const node = layout.people.find((candidate) => candidate.id === id);
  if (node === undefined) {
    throw new Error(`${id} is not on the map`);
  }
  return node.y;
}

function yOfEntity(layout: MapLayout, entityKey: string): number {
  const node = layout.entities.find(
    (candidate) => candidate.entityKey === entityKey,
  );
  if (node === undefined) {
    throw new Error(`${entityKey} is not on the map`);
  }
  return node.y;
}

describe("layoutNetworkMap", () => {
  test("gives every person and every entity its own place inside the map", () => {
    const layout = layoutNetworkMap(PEOPLE, null);

    const personIds = layout.people.map((node) => node.id).sort();
    expect(personIds).toEqual(["ana", "ben", "cy", "dee"]);
    const entityKeys = layout.entities.map((node) => node.entityKey).sort();
    expect(entityKeys).toEqual(["notion", "rbc", "shopify"]);

    const personYs = new Set(layout.people.map((node) => node.y));
    expect(personYs.size).toBe(4);
    const entityYs = new Set(layout.entities.map((node) => node.y));
    expect(entityYs.size).toBe(3);

    for (const node of [
      ...layout.people,
      ...layout.entities,
      ...layout.sources,
    ]) {
      expect(node.y).toBeGreaterThan(0);
      expect(node.y).toBeLessThan(layout.height);
    }
  });

  test("counts each person once on a shared company and puts it highest", () => {
    const layout = layoutNetworkMap(PEOPLE, null);

    const counts: Record<string, number> = {};
    for (const node of layout.entities) {
      counts[node.entityKey] = node.count;
    }
    expect(counts).toEqual({ shopify: 3, notion: 1, rbc: 1 });

    expect(yOfEntity(layout, "shopify")).toBeLessThan(
      yOfEntity(layout, "notion"),
    );
    expect(yOfEntity(layout, "shopify")).toBeLessThan(yOfEntity(layout, "rbc"));
  });

  test("draws one edge per affiliation, dashed for a past job", () => {
    const layout = layoutNetworkMap(PEOPLE, null);

    const edges = layout.entityEdges.map(
      (edge) =>
        `${edge.personId}>${edge.entityKey} ${edge.kind} ${String(edge.dashed)}`,
    );
    expect(edges.sort()).toEqual([
      "ana>shopify NOW false",
      "ben>notion NOW false",
      "ben>shopify BEFORE true",
      "cy>rbc BEFORE true",
      "cy>shopify BEFORE true",
      "cy>shopify NOW false",
    ]);
  });

  test("lights nothing when there is no highlight", () => {
    const layout = layoutNetworkMap(PEOPLE, null);

    expect(litPeople(layout)).toEqual([]);
    expect(litEntities(layout)).toEqual([]);
    expect(litEdges(layout)).toEqual([]);
  });

  test("lights exactly the person, the entity and the edge on a direct path", () => {
    const layout = layoutNetworkMap(PEOPLE, {
      paths: [{ personIds: ["ben"], entityKey: "notion", dashed: false }],
    });

    expect(litPeople(layout)).toEqual(["ben"]);
    expect(litEntities(layout)).toEqual(["notion"]);
    expect(litEdges(layout)).toEqual(["ben>notion"]);
    expect(layout.people.some((node) => node.dashed)).toBe(false);
  });

  test("lights every path and ranks the first one strongest", () => {
    const layout = layoutNetworkMap(PEOPLE, {
      paths: [
        { personIds: ["cy"], entityKey: "shopify", dashed: false },
        { personIds: ["ana"], entityKey: "shopify", dashed: false },
      ],
    });

    const ranks: Record<string, number | null> = {};
    for (const node of layout.people) {
      ranks[node.id] = node.rank;
    }
    expect(ranks).toEqual({ cy: 0, ana: 1, ben: null, dee: null });

    const shopify = layout.entities.find(
      (node) => node.entityKey === "shopify",
    );
    expect(shopify?.rank).toBe(0);
    expect(litEdges(layout)).toEqual([
      "ana>shopify",
      "cy>shopify",
      "cy>shopify",
    ]);
    // Ben's past job at Shopify is not on either path.
    expect(litPeople(layout)).toEqual(["ana", "cy"]);
  });

  test("draws a two-hop path dashed, with the new person under the one you know", () => {
    const withSecondHop = [
      ...PEOPLE,
      person("lee", [["Figma", "NOW"]], { hop: 2, viaPersonId: "ana" }),
    ];
    const layout = layoutNetworkMap(withSecondHop, {
      paths: [{ personIds: ["ana", "lee"], entityKey: "figma", dashed: true }],
    });

    expect(litPeople(layout)).toEqual(["ana", "lee"]);
    expect(litEntities(layout)).toEqual(["figma"]);
    expect(litEdges(layout)).toEqual(["lee>figma"]);

    const dashedPeople = layout.people
      .filter((node) => node.dashed)
      .map((node) => node.id);
    expect(dashedPeople.sort()).toEqual(["ana", "lee"]);
    const figmaEdge = layout.entityEdges.find(
      (edge) => edge.entityKey === "figma",
    );
    expect(figmaEdge?.dashed).toBe(true);

    expect(layout.hopLinks).toHaveLength(1);
    expect(layout.hopLinks[0]).toMatchObject({
      personId: "lee",
      viaPersonId: "ana",
      rank: 0,
    });

    const peopleBetween = layout.people.filter(
      (node) =>
        node.y > yOfPerson(layout, "ana") && node.y < yOfPerson(layout, "lee"),
    );
    expect(peopleBetween).toEqual([]);
    expect(yOfPerson(layout, "lee")).toBeGreaterThan(yOfPerson(layout, "ana"));
  });

  test("keeps a second-hop person under their contact when nothing is highlighted", () => {
    const withSecondHop = [
      person("lee", [], { hop: 2, viaPersonId: "ben" }),
      ...PEOPLE,
    ];
    const layout = layoutNetworkMap(withSecondHop, null);

    const lee = layout.people.find((node) => node.id === "lee");
    expect(lee?.indented).toBe(true);
    expect(layout.hopLinks).toMatchObject([
      { personId: "lee", viaPersonId: "ben", rank: null },
    ]);
    const below = layout.people
      .filter((node) => node.y > yOfPerson(layout, "ben"))
      .sort((a, b) => a.y - b.y);
    expect(below[0]?.id).toBe("lee");
  });

  test("turns Stan interactions into sources and counts the people in each", () => {
    const stan = { label: "Stan", url: "https://www.stan.store" };
    const audience = [
      person("buyer", [], {
        sources: [stan],
        interactions: {
          bought: [
            { product: "Launch Program", amount: 149, date: "2026-10-12" },
          ],
          comments: { count: 6, lastDate: "2026-11-20" },
          likes: null,
        },
      }),
      person("liker", [], {
        sources: [stan],
        interactions: { bought: [], comments: null, likes: { count: 20 } },
      }),
      person("commenter", [], {
        sources: [stan, { label: "LinkedIn", url: "https://linkedin.com" }],
        interactions: {
          bought: [],
          comments: { count: 1, lastDate: "2026-11-02" },
          likes: null,
        },
      }),
    ];
    const layout = layoutNetworkMap(audience, null);

    const counts: Record<string, number> = {};
    for (const source of layout.sources) {
      counts[source.label] = source.count;
    }
    expect(counts).toEqual({
      "Stan buyers": 1,
      "Stan comments": 2,
      "Stan likes": 1,
      LinkedIn: 1,
    });

    const buyer = layout.people.find((node) => node.id === "buyer");
    expect(buyer?.ties).toEqual(["bought", "commented"]);
    expect(buyer?.how).toBe("Bought Launch Program");
    const liker = layout.people.find((node) => node.id === "liker");
    expect(liker?.how).toBe("Liked 20 posts");

    const edges = layout.sourceEdges.map(
      (edge) => `${edge.sourceLabel}>${edge.personId}`,
    );
    expect(edges.sort()).toEqual([
      "LinkedIn>commenter",
      "Stan buyers>buyer",
      "Stan comments>buyer",
      "Stan comments>commenter",
      "Stan likes>liker",
    ]);
  });

  test("uses the saved relation as the how-you-know-them line", () => {
    const layout = layoutNetworkMap(
      [person("ana", [], { relation: "Collabed on CutOS" })],
      null,
    );

    expect(layout.people[0]?.how).toBe("Collabed on CutOS");
  });

  test("says what to do first for someone to meet who has no tie yet", () => {
    const layout = layoutNetworkMap(
      [
        person("maya", [], {
          kind: "TO_MEET",
          suggestion: {
            action: "Comment on Maya's last 2 posts",
            url: null,
            draftKind: "comment",
            draft: "Loved this.",
          },
        }),
      ],
      null,
    );

    expect(layout.people[0]?.how).toBe("Comment on Maya's last 2 posts");
  });

  test("puts people to meet in their own group below everyone you know", () => {
    const mixed = [
      person("maya", [], { kind: "TO_MEET" }),
      ...PEOPLE,
      person("noor", [["Canva", "NOW"]], { kind: "TO_MEET" }),
    ];
    const layout = layoutNetworkMap(mixed, null);

    let lowestKnown = 0;
    for (const node of layout.people) {
      if (node.kind === "KNOWN") {
        lowestKnown = Math.max(lowestKnown, node.y);
      }
    }
    const labelY = layout.toMeetLabelY;
    expect(labelY).not.toBeNull();
    expect(labelY ?? 0).toBeGreaterThan(lowestKnown);
    expect(yOfPerson(layout, "maya")).toBeGreaterThan(labelY ?? 0);
    expect(yOfPerson(layout, "noor")).toBeGreaterThan(labelY ?? 0);

    const noorEdges = layout.entityEdges.filter(
      (edge) => edge.personId === "noor",
    );
    expect(noorEdges).toHaveLength(1);
    const mayaEdges = layout.entityEdges.filter(
      (edge) => edge.personId === "maya",
    );
    expect(mayaEdges).toEqual([]);
  });

  test("has no people-to-meet group when there is no one to meet", () => {
    expect(layoutNetworkMap(PEOPLE, null).toMeetLabelY).toBeNull();
  });

  test("returns an empty map for no people", () => {
    const layout = layoutNetworkMap([], null);

    expect(layout).toMatchObject({
      height: 0,
      sources: [],
      people: [],
      entities: [],
      sourceEdges: [],
      entityEdges: [],
      hopLinks: [],
      toMeetLabelY: null,
    });
  });
});
