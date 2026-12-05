import { describe, expect, it } from "vitest";

import type { AudienceMember, PersonInput } from "@/features/maps/types";

import type { AutumnCellValue, AutumnRow } from "./client";
import {
  buildMapResearch,
  buildSecondHop,
  mergeResearch,
  parseGrowRow,
  parseMapResearchRow,
  parsePastJobsRow,
  parseSecondHopRow,
  readMapResearchRows,
  toLookupKey,
} from "./tasks";

function rowOf(cells: Record<string, AutumnCellValue>): AutumnRow {
  const sources: AutumnRow["sources"] = {};
  for (const column of Object.keys(cells)) {
    sources[column] = null;
  }
  return { rowId: "0", cells, sources };
}

const BUYER: AudienceMember = {
  name: "Dana Whitfield",
  email: "Dana.Whitfield@example.com",
  handle: "danaw",
  platform: "instagram",
  interactions: {
    bought: [{ product: "Starter Kit", amount: 49, date: "2026-10-01" }],
    comments: { count: 4, lastDate: "2026-11-02" },
    likes: null,
  },
};

describe("map research", () => {
  it("asks for one row per audience member plus the connections, and sends each lookup key", () => {
    const task = buildMapResearch({
      links: ["https://github.com/example-creator"],
      audience: [BUYER],
      maxConnections: 5,
    });

    expect(task.targetCount).toBe(6);
    expect(task.schemaOrder).toContain("lookup_key");
    expect(Object.keys(task.schema)).toEqual(task.schemaOrder);
    expect(task.prompt).toContain("email:dana.whitfield@example.com");
    expect(task.prompt).toContain("https://github.com/example-creator");
  });

  it("matches an audience row back to the member by the echoed key", () => {
    const row = rowOf({
      name: "Dana Whitfield",
      lookup_key: " Email:Dana.Whitfield@example.com ",
      current_role: "Head of Brand",
      current_company: "Notion",
      current_company_source_url: "https://example.com/team/dana",
    });

    const found = parseMapResearchRow(row);
    if (found.err) {
      throw new Error("The row should parse.");
    }

    expect(found.val.lookupKey).toBe(toLookupKey(BUYER));
    expect(found.val.person.identityKey).toBe(toLookupKey(BUYER));
    expect(found.val.person.affiliations).toEqual([
      {
        entityName: "Notion",
        kind: "NOW",
        role: "Head of Brand",
        sourceUrl: "https://example.com/team/dana",
      },
    ]);
    expect(found.val.person.sources).toEqual([
      { label: "example.com", url: "https://example.com/team/dana" },
    ]);
  });

  it("parses a row that has only a name", () => {
    const found = parseMapResearchRow(rowOf({ name: "Dana Whitfield" }));
    if (found.err) {
      throw new Error("The row should parse.");
    }

    expect(found.val.lookupKey).toBeNull();
    expect(found.val.person).toMatchObject({
      identityKey: "name:dana-whitfield",
      name: "Dana Whitfield",
      relation: null,
      currentRole: null,
      profileLinks: [],
      sources: [],
      affiliations: [],
    });
  });

  it("treats placeholders and broken links as nothing found", () => {
    const found = parseMapResearchRow(
      rowOf({
        name: "Dana Whitfield",
        current_role: "N/A",
        current_company: "Not found",
        linkedin_url: "unknown",
        profile_url: "not a link",
        connection_source_url: "",
      }),
    );
    if (found.err) {
      throw new Error("The row should parse.");
    }

    expect(found.val.person).toMatchObject({
      currentRole: null,
      profileLinks: [],
      sources: [],
      affiliations: [],
    });
  });

  it("skips a row with no name and says why", () => {
    const skipped = parseMapResearchRow(
      rowOf({ name: null, current_company: "Shopify" }),
    );

    expect(skipped.err).toBe(true);
    expect(skipped.val).toEqual({ rowId: "0", reason: "no_name" });
  });

  it("uses the source Autumn attached to a cell when no source column is filled", () => {
    const row = rowOf({ name: "Dana Whitfield", current_company: "Notion" });
    row.sources.current_company = "https://www.linkedin.com/in/dana-example";

    const found = parseMapResearchRow(row);
    if (found.err) {
      throw new Error("The row should parse.");
    }

    expect(found.val.person.affiliations[0]?.sourceUrl).toBe(
      "https://www.linkedin.com/in/dana-example",
    );
    expect(found.val.person.sources).toEqual([
      { label: "LinkedIn", url: "https://www.linkedin.com/in/dana-example" },
    ]);
  });

  it("merges research onto an audience member without losing what they did", () => {
    const known: PersonInput = {
      identityKey: toLookupKey(BUYER),
      name: BUYER.name,
      kind: "KNOWN",
      hop: 1,
      viaPersonId: null,
      profileLinks: [],
      email: BUYER.email,
      handle: BUYER.handle,
      platform: BUYER.platform,
      relation: "Bought Starter Kit, commented 4 times",
      sharedContext: "Starter Kit",
      interactions: BUYER.interactions,
      currentRole: null,
      sources: [{ label: "Stan", url: "https://www.stan.store" }],
      cached: false,
      suggestion: null,
      affiliations: [],
    };
    const found = parseMapResearchRow(
      rowOf({
        name: "Dana W.",
        lookup_key: toLookupKey(BUYER),
        current_role: "Head of Brand",
        current_company: "Notion",
        linkedin_url: "https://www.linkedin.com/in/dana-example",
      }),
    );
    if (found.err) {
      throw new Error("The row should parse.");
    }

    const merged = mergeResearch(known, found.val.person);

    expect(merged).toMatchObject({
      identityKey: known.identityKey,
      name: "Dana Whitfield",
      email: BUYER.email,
      relation: "Bought Starter Kit, commented 4 times",
      interactions: BUYER.interactions,
      currentRole: "Head of Brand",
      profileLinks: ["https://www.linkedin.com/in/dana-example"],
      sources: [
        { label: "Stan", url: "https://www.stan.store" },
        { label: "LinkedIn", url: "https://www.linkedin.com/in/dana-example" },
      ],
      affiliations: [{ entityName: "Notion", kind: "NOW" }],
    });
  });
});

describe("past jobs", () => {
  it("returns up to three past employers under the same key as the person", () => {
    const row = rowOf({
      name: "Dana Whitfield",
      lookup_key: toLookupKey(BUYER),
      current_company: "Notion",
      linkedin_url: "https://www.linkedin.com/in/dana-example",
      past_company_1: "Shopify",
      past_role_1: "Brand Manager",
      past_source_url_1: "https://example.com/press/dana",
      past_company_2: "Notion Inc.",
      past_role_2: "Intern",
      past_company_3: "RBC",
    });

    const person = parseMapResearchRow(row);
    const jobs = parsePastJobsRow(row);
    if (person.err || jobs.err) {
      throw new Error("The row should parse.");
    }

    expect(jobs.val.identityKey).toBe(person.val.person.identityKey);
    // A past job at the current employer is not a past employer.
    expect(jobs.val.affiliations).toEqual([
      {
        entityName: "Shopify",
        kind: "BEFORE",
        role: "Brand Manager",
        sourceUrl: "https://example.com/press/dana",
      },
      {
        entityName: "RBC",
        kind: "BEFORE",
        role: null,
        sourceUrl: "https://www.linkedin.com/in/dana-example",
      },
    ]);
  });

  it("returns no past employers for a row read before the follow-up", () => {
    const jobs = parsePastJobsRow(rowOf({ name: "Dana Whitfield" }));

    expect(jobs.val).toEqual({
      identityKey: "name:dana-whitfield",
      affiliations: [],
    });
  });

  it("skips a row with no name", () => {
    const skipped = parsePastJobsRow(rowOf({ past_company_1: "Shopify" }));

    expect(skipped.val).toEqual({ rowId: "0", reason: "no_name" });
  });
});

describe("reading a finished map research turn", () => {
  const knownBuyer: PersonInput = {
    identityKey: toLookupKey(BUYER),
    name: BUYER.name,
    kind: "KNOWN",
    hop: 1,
    viaPersonId: null,
    profileLinks: [],
    email: BUYER.email,
    handle: BUYER.handle,
    platform: BUYER.platform,
    relation: "Bought Starter Kit",
    sharedContext: "Starter Kit",
    interactions: BUYER.interactions,
    currentRole: null,
    sources: [],
    cached: false,
    suggestion: null,
    affiliations: [],
  };

  it("merges lookups onto the audience, keeps found people, and adds past employers", () => {
    const rows = [
      rowOf({
        name: "Dana W.",
        lookup_key: toLookupKey(BUYER),
        current_company: "Notion",
        past_company_1: "RBC",
      }),
      rowOf({
        name: "Avery Stone",
        relation: "hackathon teammate",
        current_company: "Shopify",
      }),
      rowOf({ name: null }),
      rowOf({ name: "Mystery Person", lookup_key: "email:nobody@example.com" }),
    ];

    const result = readMapResearchRows(rows, [knownBuyer]);

    expect(result.people).toHaveLength(2);
    expect(result.people[0]).toMatchObject({
      identityKey: knownBuyer.identityKey,
      name: "Dana Whitfield",
      interactions: BUYER.interactions,
      affiliations: [
        { entityName: "Notion", kind: "NOW" },
        { entityName: "RBC", kind: "BEFORE" },
      ],
    });
    expect(result.people[1]).toMatchObject({
      identityKey: "name:avery-stone",
      relation: "hackathon teammate",
      affiliations: [{ entityName: "Shopify", kind: "NOW" }],
    });
    expect(result.skipped).toEqual([
      { rowId: "0", reason: "no_name" },
      { rowId: "0", reason: "unknown_lookup_key" },
    ]);
  });
});

describe("second hop", () => {
  it("asks about at most three connections", () => {
    const connections = ["Ada", "Ben", "Cy", "Di"].map((name) => ({
      name,
      profileLink: null,
      company: null,
    }));

    const task = buildSecondHop({ targetName: "Figma", connections });

    expect(task.targetCount).toBe(3);
    expect(task.prompt).toContain('"Cy"');
    expect(task.prompt).not.toContain('"Di"');
    expect(task.prompt).toContain("Figma");
  });

  it("returns a hop-2 person who used to work at the target", () => {
    const found = parseSecondHopRow(
      rowOf({
        name: "Lena Ortiz",
        through: "Kaibo H.",
        relation: "Coworker",
        shared_context: "Shopify",
        connection_source_url: "https://github.com/example/project",
        company: "Figma",
        role: "Design Lead",
        status: "Past",
        company_source_url: "https://www.linkedin.com/in/lena-example",
      }),
    );
    if (found.err) {
      throw new Error("The row should parse.");
    }

    expect(found.val.throughName).toBe("Kaibo H.");
    expect(found.val.person).toMatchObject({
      identityKey: "name:lena-ortiz",
      hop: 2,
      kind: "KNOWN",
      relation: "Coworker",
      sharedContext: "Shopify",
      currentRole: null,
      sources: [
        { label: "GitHub", url: "https://github.com/example/project" },
        { label: "LinkedIn", url: "https://www.linkedin.com/in/lena-example" },
      ],
      affiliations: [
        {
          entityName: "Figma",
          kind: "BEFORE",
          role: "Design Lead",
          sourceUrl: "https://www.linkedin.com/in/lena-example",
        },
      ],
    });
  });

  it("skips a row with no name", () => {
    const skipped = parseSecondHopRow(rowOf({ through: "Kaibo H." }));

    expect(skipped.val).toEqual({ rowId: "0", reason: "no_name" });
  });
});

describe("grow", () => {
  it("returns a person to meet with what to do first and an empty draft", () => {
    const person = parseGrowRow(
      rowOf({
        name: "Maya Okafor",
        role: "Podcast host",
        company: "The Launch Hour",
        why: "Replies to most comments.",
        action: "Comment on her latest episode",
        action_url: "https://www.youtube.com/watch?v=example",
        reply_kind: "Email",
        profile_url: "https://example.com/maya",
      }),
    );
    if (person.err) {
      throw new Error("The row should parse.");
    }

    expect(person.val).toMatchObject({
      identityKey: "name:maya-okafor",
      kind: "TO_MEET",
      hop: 1,
      relation: "Replies to most comments.",
      currentRole: "Podcast host",
      suggestion: {
        action: "Comment on her latest episode",
        url: "https://www.youtube.com/watch?v=example",
        draftKind: "email",
        draft: "",
      },
      sources: [
        { label: "YouTube", url: "https://www.youtube.com/watch?v=example" },
        { label: "example.com", url: "https://example.com/maya" },
      ],
      affiliations: [{ entityName: "The Launch Hour", kind: "NOW" }],
    });
  });

  it("still returns a suggestion when the action and link are missing", () => {
    const person = parseGrowRow(rowOf({ name: "Maya Okafor" }));
    if (person.err) {
      throw new Error("The row should parse.");
    }

    expect(person.val.suggestion).toMatchObject({
      url: null,
      draftKind: "comment",
      draft: "",
    });
    expect(person.val.suggestion?.action).not.toBe("");
  });

  it("skips a row with no name", () => {
    const skipped = parseGrowRow(rowOf({ action: "Say hi" }));

    expect(skipped.val).toEqual({ rowId: "0", reason: "no_name" });
  });
});
