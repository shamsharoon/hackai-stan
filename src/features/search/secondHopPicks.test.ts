import { describe, expect, it } from "vitest";

import { NO_INTERACTIONS, type MapPerson } from "@/features/maps/types";
import { pickConnections } from "@/features/search/secondHopPicks";
import {
  makeAffiliation,
  makePerson,
} from "@/features/search/testing/demoPeople";

const NOW = new Date("2026-12-05");

function namesOf(people: MapPerson[]): string[] {
  return pickConnections(people, NOW).map((pick) => pick.name);
}

describe("who a second hop asks about", () => {
  it("takes three people, those Autumn can look up first, then the closer tie", () => {
    const buyer = makePerson("Ada", {
      interactions: {
        ...NO_INTERACTIONS,
        bought: [{ product: "Program", amount: 149, date: "2026-11-20" }],
      },
    });
    const liker = makePerson("Lia", {
      profileLinks: ["https://github.com/lia"],
      affiliations: [makeAffiliation("Notion", "NOW")],
      interactions: { ...NO_INTERACTIONS, likes: { count: 3 } },
    });
    const commenter = makePerson("Cy", {
      profileLinks: ["https://github.com/cy"],
      affiliations: [makeAffiliation("Shopify", "NOW")],
      interactions: {
        ...NO_INTERACTIONS,
        comments: { count: 6, lastDate: "2026-11-20" },
      },
    });
    const employed = makePerson("Eli", {
      affiliations: [makeAffiliation("Vercel", "NOW")],
    });

    // Ada is the closest tie, but there is nothing to look her up by.
    expect(namesOf([buyer, liker, commenter, employed])).toEqual([
      "Cy",
      "Lia",
      "Eli",
    ]);
  });

  it("gives Autumn a link it can read in the open before a LinkedIn profile", () => {
    const both = makePerson("Vincent", {
      profileLinks: [
        "https://linkedin.com/in/vincent",
        "https://github.com/vincent",
      ],
    });
    const linkedInOnly = makePerson("Julian", {
      profileLinks: ["https://www.linkedin.com/in/julian"],
    });
    const none = makePerson("Sam");

    const links = pickConnections([both, linkedInOnly, none], NOW).map(
      (pick) => [pick.name, pick.profileLink],
    );

    expect(links).toEqual([
      ["Julian", "https://www.linkedin.com/in/julian"],
      ["Vincent", "https://github.com/vincent"],
      ["Sam", null],
    ]);
  });

  it("leaves out people to meet and people two steps away", () => {
    const people = [
      makePerson("Maya", { kind: "TO_MEET" }),
      makePerson("Lee", { hop: 2 }),
      makePerson("Kaibo"),
    ];

    expect(namesOf(people)).toEqual(["Kaibo"]);
  });

  it("says why each was picked", () => {
    const kaibo = makePerson("Kaibo H.", {
      relation: "Collabed on Hum AI",
      affiliations: [makeAffiliation("Vercel", "NOW")],
    });

    expect(pickConnections([kaibo], NOW)[0]?.reason).toBe(
      "Collabed on Hum AI · at Vercel",
    );
  });
});
