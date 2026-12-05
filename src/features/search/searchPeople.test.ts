import { describe, expect, it } from "vitest";

import type { Goal, MapPerson } from "@/features/maps/types";
import { searchPeople } from "@/features/search/searchPeople";
import {
  demoPeople,
  findPerson,
  makeAffiliation,
  makePerson,
} from "@/features/search/testing/demoPeople";

const NOW = new Date("2026-12-05");
const GOALS: Goal[] = ["PROMOTE", "PARTNER", "RETAIL"];

function search(people: MapPerson[], query: string, goal: Goal = "PARTNER") {
  return searchPeople({ people, query, goal, creatorName: "Sam", now: NOW });
}

function namesOf(result: ReturnType<typeof search>): string[] {
  const names: string[] = [];
  for (const path of result.paths) {
    names.push(path.personName);
  }
  return names;
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).length;
}

describe("a company someone works at now", () => {
  it("gives a direct path from you to the person to the company, with a source", () => {
    const people = demoPeople();
    const priya = findPerson(people, "Priya Raman");

    const result = search(people, "Notion");

    expect(result.outcome).toBe("direct");
    expect(result.target).toEqual({ kind: "company", name: "Notion" });

    const top = result.paths[0];
    expect(top?.personId).toBe(priya.id);
    expect(top?.hop).toBe(1);
    expect(top?.edgeKind).toBe("NOW");
    expect(top?.entityName).toBe("Notion");
    expect(top?.why).toContain("Notion");

    const stepKinds = top?.steps.map((step) => step.kind);
    expect(stepKinds).toEqual(["you", "person", "entity"]);
    expect(top?.steps[1]?.personId).toBe(priya.id);
    expect(top?.steps[2]?.entityKey).toBe("notion");

    // The source for the job comes first: her public profile, not Stan.
    expect(top?.sources[0]?.url).toBe(priya.profileLinks[0]);
  });

  it("drafts the ask to that person, with their email and profile", () => {
    const people = demoPeople();
    const priya = findPerson(people, "Priya Raman");

    const draft = search(people, "Notion").draft;

    expect(draft?.toName).toBe("Priya Raman");
    expect(draft?.toEmail).toBe(priya.email);
    expect(draft?.profileUrl).toBe(priya.profileLinks[0]);
    expect(draft?.subject).not.toBe("");
    expect(draft?.body).toContain("Priya");
    expect(draft?.body).toContain("Notion");
    expect(draft?.body).toContain("Sam");
  });
});

describe("ranking", () => {
  it("puts the closer tie first when two people are at one company", () => {
    const result = search(demoPeople(), "Notion");

    // Priya bought and comments. Jonathan is a public collaborator.
    expect(namesOf(result)).toEqual(["Priya Raman", "Jonathan M."]);
    expect(result.paths[0]?.score).toBeGreaterThan(result.paths[1]?.score ?? 0);
    expect(result.paths[1]?.rankReason).not.toBe("");
  });

  it("ranks a buyer above a one-time liker and says why", () => {
    const result = search(demoPeople(), "Shopify");
    const names = namesOf(result);

    const buyer = names.indexOf("Marcus Delgado");
    const liker = names.indexOf("Elena Voss");
    expect(buyer).toBe(0);
    expect(liker).toBeGreaterThan(buyer);

    expect(result.paths[buyer]?.rankReason).toMatch(/buyer|bought/i);
    expect(result.paths[liker]?.rankReason).toMatch(/liked/i);
  });

  it("follows the order buyer, frequent commenter, collaborator, occasional commenter, liker", () => {
    const acme = [makeAffiliation("Acme", "NOW")];
    const people = [
      makePerson("Liker", {
        affiliations: acme,
        interactions: { bought: [], comments: null, likes: { count: 1 } },
      }),
      makePerson("Occasional", {
        affiliations: acme,
        interactions: {
          bought: [],
          comments: { count: 2, lastDate: "2026-01-10" },
          likes: null,
        },
      }),
      makePerson("Collaborator", {
        affiliations: acme,
        relation: "Collabed on a podcast",
        sharedContext: "a podcast",
      }),
      makePerson("Frequent", {
        affiliations: acme,
        interactions: {
          bought: [],
          comments: { count: 9, lastDate: "2026-01-10" },
          likes: null,
        },
      }),
      makePerson("Buyer", {
        affiliations: acme,
        interactions: {
          bought: [{ product: "Course", amount: 50, date: "2026-01-10" }],
          comments: null,
          likes: null,
        },
      }),
    ];

    expect(namesOf(search(people, "Acme"))).toEqual([
      "Buyer",
      "Frequent",
      "Collaborator",
      "Occasional",
      "Liker",
    ]);
  });

  it("puts a recent interaction above an old one", () => {
    const acme = [makeAffiliation("Acme", "NOW")];
    function buyerOn(name: string, date: string): MapPerson {
      return makePerson(name, {
        affiliations: acme,
        interactions: {
          bought: [{ product: "Course", amount: 50, date }],
          comments: null,
          likes: null,
        },
      });
    }
    const people = [
      buyerOn("Aaron Old", "2025-06-01"),
      buyerOn("Zoe Recent", "2026-11-28"),
    ];

    expect(namesOf(search(people, "Acme"))).toEqual([
      "Zoe Recent",
      "Aaron Old",
    ]);
  });

  it("puts someone there now above a collaborator of theirs above someone who left", () => {
    function collaboratorWith(name: string, kind: "NOW" | "COLLAB" | "BEFORE") {
      return makePerson(name, {
        relation: "Collabed on a zine",
        affiliations: [makeAffiliation("Acme", kind)],
      });
    }
    const people = [
      collaboratorWith("Left", "BEFORE"),
      collaboratorWith("Works With", "COLLAB"),
      collaboratorWith("There", "NOW"),
    ];

    expect(namesOf(search(people, "Acme"))).toEqual([
      "There",
      "Works With",
      "Left",
    ]);
  });

  it("gives the same answer every time", () => {
    const people = demoPeople();

    expect(search(people, "Shopify")).toEqual(search(people, "Shopify"));
  });
});

describe("a company only in someone's past", () => {
  it("finds them and says they worked there before", () => {
    const result = search(demoPeople(), "RBC");

    expect(result.outcome).toBe("direct");
    expect(namesOf(result)).toContain("Tobias Lindqvist");
    for (const path of result.paths) {
      expect(path.edgeKind).toBe("BEFORE");
      expect(path.why).toMatch(/worked at RBC before/i);
      expect(path.sources.length).toBeGreaterThan(0);
    }
  });

  it("writes the ask in the past tense", () => {
    const draft = search(demoPeople(), "RBC").draft;

    expect(draft?.body).toMatch(/worked at RBC/i);
    expect(draft?.body).not.toMatch(/you are at RBC/i);
  });
});

describe("reading the query", () => {
  it("gives the same result for a plain question as for the bare name", () => {
    const people = demoPeople();

    const asked = search(people, "Who can connect me with someone at RBC?");
    const typed = search(people, "RBC");

    expect(asked.paths.length).toBeGreaterThan(0);
    expect(asked).toEqual(typed);
  });

  it("ignores case and punctuation", () => {
    const people = demoPeople();

    expect(search(people, "  shopify!! ")).toEqual(search(people, "Shopify"));
    expect(namesOf(search(people, "anyone at shopify inc.?"))[0]).toBe(
      "Marcus Delgado",
    );
  });

  it("picks the longest name when one name sits inside another", () => {
    const people = [
      makePerson("At Tech", { affiliations: [makeAffiliation("Tech", "NOW")] }),
      makePerson("At Ontario Tech", {
        affiliations: [makeAffiliation("Ontario Tech", "NOW")],
      }),
    ];

    expect(namesOf(search(people, "who is at Ontario Tech?"))).toEqual([
      "At Ontario Tech",
    ]);
  });

  it("matches initials in capitals to a longer name, and the other way round", () => {
    const longName = [
      makePerson("Long", {
        affiliations: [makeAffiliation("Royal Bank of Canada", "NOW")],
      }),
    ];
    expect(namesOf(search(longName, "RBC"))).toEqual(["Long"]);
    expect(
      namesOf(search(longName, "Who can connect me with someone at RBC?")),
    ).toEqual(["Long"]);

    // The demo map only knows the bank as "RBC".
    const spelledOut = search(demoPeople(), "Royal Bank of Canada");
    expect(spelledOut).toEqual(search(demoPeople(), "RBC"));
  });

  it("matches either part of a name written with its short form", () => {
    const people = [
      makePerson("Banker", {
        affiliations: [makeAffiliation("Royal Bank of Canada (RBC)", "NOW")],
      }),
    ];

    expect(namesOf(search(people, "RBC"))).toEqual(["Banker"]);
    expect(namesOf(search(people, "royal bank of canada"))).toEqual(["Banker"]);
  });

  it("finds a person on the map as the target", () => {
    const people = demoPeople();
    const priya = findPerson(people, "Priya Raman");

    const result = search(people, "Can I reach Priya Raman?");

    expect(result.target).toEqual({ kind: "person", name: "Priya Raman" });
    expect(result.outcome).toBe("direct");
    expect(result.paths).toHaveLength(1);
    expect(result.paths[0]?.edgeKind).toBe("SELF");
    expect(result.paths[0]?.entityName).toBeNull();
    expect(result.paths[0]?.steps.map((step) => step.kind)).toEqual([
      "you",
      "person",
    ]);
    expect(result.draft?.toEmail).toBe(priya.email);
  });

  it("returns no path and a sensible guess for a company nobody is tied to", () => {
    const people = demoPeople();

    const question = search(people, "Who can get me into Acme Robotics?");
    expect(question.outcome).toBe("none");
    expect(question.paths).toEqual([]);
    expect(question.draft).toBeNull();
    expect(question.target).toEqual({ kind: "company", name: "Acme Robotics" });

    expect(search(people, "Acme Robotics").target.name).toBe("Acme Robotics");
    expect(
      search(people, "who do I know at Figma that works in design").target.name,
    ).toBe("Figma");
  });

  it("leaves out people who are only suggestions to meet", () => {
    const people = [
      makePerson("Not Yet", {
        kind: "TO_MEET",
        affiliations: [makeAffiliation("Acme", "NOW")],
      }),
    ];

    expect(search(people, "Acme").outcome).toBe("none");
  });
});

describe("goals", () => {
  it("writes a different ask for each goal", () => {
    const people = demoPeople();
    const subjects = new Set<string>();
    const bodies = new Set<string>();

    for (const goal of GOALS) {
      const draft = search(people, "Shopify", goal).draft;
      subjects.add(draft?.subject ?? "");
      bodies.add(draft?.body ?? "");
      expect(draft?.toName).toBe("Marcus Delgado");
    }

    expect(subjects.size).toBe(3);
    expect(bodies.size).toBe(3);
  });

  it("names what each goal is after", () => {
    const people = demoPeople();

    expect(search(people, "Shopify", "PROMOTE").draft?.body).toMatch(/shar/i);
    expect(search(people, "Shopify", "PARTNER").draft?.body).toMatch(
      /partnership|sponsor/i,
    );
    expect(search(people, "Shopify", "RETAIL").draft?.body).toMatch(/stock/i);
  });

  it("resolves a bigger creator through someone who collabed with them", () => {
    const result = search(demoPeople(), "Maya Okafor", "PROMOTE");

    expect(result.target).toEqual({ kind: "person", name: "Maya Okafor" });
    expect(result.outcome).toBe("direct");
    expect(result.paths[0]?.personName).toBe("Farah Qureshi");
    expect(result.paths[0]?.edgeKind).toBe("COLLAB");
    expect(result.draft?.toName).toBe("Farah Qureshi");
    expect(result.draft?.body).toContain("Maya Okafor");
  });

  it("resolves a local shop through someone who works there", () => {
    const result = search(demoPeople(), "Juniper Goods", "RETAIL");

    expect(result.target).toEqual({ kind: "company", name: "Juniper Goods" });
    expect(result.paths[0]?.personName).toBe("Owen Bradley");
    expect(result.paths[0]?.edgeKind).toBe("NOW");
    expect(result.draft?.body).toContain("Juniper Goods");
  });

  it("keeps every ask short, with a subject and no long dashes", () => {
    const people = demoPeople();
    const queries = [
      "Shopify",
      "Notion",
      "RBC",
      "Maya Okafor",
      "Juniper Goods",
    ];

    for (const goal of GOALS) {
      for (const query of queries) {
        const draft = search(people, query, goal).draft;
        expect(draft).not.toBeNull();
        expect(wordCount(draft?.body ?? "")).toBeLessThanOrEqual(90);
        expect(draft?.subject.length).toBeGreaterThan(0);
        expect(`${draft?.subject ?? ""} ${draft?.body ?? ""}`).not.toMatch(
          /[–—]/,
        );
      }
    }
  });
});

describe("a second hop", () => {
  function withSecondHop(entityName: string): MapPerson[] {
    const people = demoPeople();
    const priya = findPerson(people, "Priya Raman");
    people.push(
      makePerson("Dana Reyes", {
        hop: 2,
        viaPersonId: priya.id,
        relation: "Knows Priya Raman",
        sources: [{ label: "Web", url: "https://example.com/people/dana" }],
        affiliations: [
          makeAffiliation(entityName, "NOW", "https://example.com/people/dana"),
        ],
      }),
    );
    return people;
  }

  it("gives a 2-hop path through the person you know when nobody is there directly", () => {
    const people = withSecondHop("Figma");
    const priya = findPerson(people, "Priya Raman");
    const dana = findPerson(people, "Dana Reyes");

    const result = search(people, "Figma");

    expect(result.outcome).toBe("second_hop");
    const path = result.paths[0];
    expect(path?.hop).toBe(2);
    expect(path?.personId).toBe(dana.id);
    expect(path?.viaPersonId).toBe(priya.id);
    expect(path?.viaPersonName).toBe("Priya Raman");
    expect(path?.steps.map((step) => step.kind)).toEqual([
      "you",
      "person",
      "person",
      "entity",
    ]);
    expect(path?.steps[1]?.personId).toBe(priya.id);
    expect(path?.steps[2]?.personId).toBe(dana.id);
    expect(path?.sources[0]?.url).toBe("https://example.com/people/dana");
  });

  it("asks the person you know to introduce the second person", () => {
    const people = withSecondHop("Figma");
    const priya = findPerson(people, "Priya Raman");

    const draft = search(people, "Figma").draft;

    expect(draft?.toName).toBe("Priya Raman");
    expect(draft?.toEmail).toBe(priya.email);
    expect(draft?.body).toContain("Dana Reyes");
    expect(draft?.body).toContain("Figma");
  });

  it("ranks a 2-hop path below every direct path", () => {
    const result = search(withSecondHop("Shopify"), "Shopify");
    const last = result.paths[result.paths.length - 1];

    expect(result.outcome).toBe("direct");
    expect(result.paths.length).toBeGreaterThan(2);
    expect(last?.personName).toBe("Dana Reyes");
    expect(last?.hop).toBe(2);
    for (const path of result.paths.slice(0, -1)) {
      expect(path.hop).toBe(1);
      expect(path.score).toBeGreaterThan(last?.score ?? 0);
    }
  });

  it("drops a second-hop person when the person in between is not on the map", () => {
    const people = [
      makePerson("Orphan", {
        hop: 2,
        viaPersonId: "person-who-is-gone",
        affiliations: [makeAffiliation("Acme", "NOW")],
      }),
    ];

    expect(search(people, "Acme").outcome).toBe("none");
  });
});

describe("speed", () => {
  it("searches a 60-person map in under 50 ms", () => {
    const people = demoPeople();
    const companies = ["Shopify", "Notion", "RBC", "Stripe", "Canva"];
    let extra = 0;
    while (people.length < 60) {
      const company = companies[extra % companies.length] ?? "Shopify";
      people.push(
        makePerson(`Extra Person ${String(extra)}`, {
          interactions: {
            bought: [],
            comments: { count: extra, lastDate: "2026-11-01" },
            likes: { count: extra + 1 },
          },
          affiliations: [
            makeAffiliation(company, "NOW"),
            makeAffiliation(`Old Job ${String(extra)}`, "BEFORE"),
          ],
        }),
      );
      extra += 1;
    }
    expect(people).toHaveLength(60);

    const startedAt = performance.now();
    const result = search(people, "Who can connect me with someone at RBC?");
    const elapsedMs = performance.now() - startedAt;

    expect(result.paths.length).toBeGreaterThan(3);
    expect(elapsedMs).toBeLessThan(50);
  });
});
