import { describe, expect, it } from "vitest";

import { suggestFromMap } from "@/features/grow/suggestFromMap";
import { NO_INTERACTIONS, type MapPerson } from "@/features/maps/types";
import {
  makeAffiliation,
  makePerson,
} from "@/features/search/testing/demoPeople";

function buyer(name: string, date: string): MapPerson {
  return makePerson(name, {
    interactions: {
      ...NO_INTERACTIONS,
      bought: [{ product: "Creator Program", amount: 149, date }],
    },
  });
}

function commenter(name: string, count: number): MapPerson {
  return makePerson(name, {
    profileLinks: [`https://example.com/people/${name.toLowerCase()}`],
    interactions: {
      ...NO_INTERACTIONS,
      comments: { count, lastDate: "2026-11-20" },
    },
  });
}

function liker(name: string, count: number): MapPerson {
  return makePerson(name, {
    interactions: { ...NO_INTERACTIONS, likes: { count } },
  });
}

function namesOf(people: MapPerson[], targetName: string | null): string[] {
  return suggestFromMap(people, targetName).map(
    (suggestion) => suggestion.name,
  );
}

describe("who to talk to next, from the map alone", () => {
  it("puts people who engage but have not bought first, the most engaged on top", () => {
    const people = [
      buyer("Ada", "2026-10-01"),
      liker("Lia", 20),
      commenter("Cy", 2),
      commenter("Mei", 6),
    ];

    expect(namesOf(people, null)).toEqual(["Mei", "Cy", "Lia"]);
  });

  it("gives every suggestion an action, a reason and a draft that names the person", () => {
    const people = [commenter("Mei", 6), liker("Lia", 3), buyer("Ada", "2026")];

    const suggestions = suggestFromMap(people, null);

    expect(suggestions.map((suggestion) => suggestion.action)).toEqual([
      "Reply to Mei's last comment",
      "Comment on Lia's last 2 posts",
      "Ask Ada what they thought of Creator Program",
    ]);
    for (const suggestion of suggestions) {
      expect(suggestion.origin).toBe("map");
      expect(suggestion.why).not.toBe("");
      expect(suggestion.draft).toContain(suggestion.name);
    }
  });

  it("links to the person's profile when they have one", () => {
    const suggestions = suggestFromMap(
      [commenter("Mei", 6), liker("Lia", 3)],
      null,
    );

    expect(suggestions.map((suggestion) => suggestion.url)).toEqual([
      "https://example.com/people/mei",
      null,
    ]);
  });

  it("ends with one invitation to the latest buyers when there are two or more", () => {
    const people = [
      buyer("Ada", "2026-08-01"),
      buyer("Ben", "2026-11-01"),
      buyer("Cal", "2026-10-01"),
      commenter("Mei", 6),
      liker("Lia", 3),
      liker("Noor", 9),
    ];

    const suggestions = suggestFromMap(people, null);

    expect(suggestions.map((suggestion) => suggestion.name)).toEqual([
      "Mei",
      "Noor",
      "Your last 3 buyers",
    ]);
    const invitation = suggestions[2];
    expect(invitation?.action).toBe("Invite your last 3 buyers to comment");
    // Newest purchase first.
    expect(invitation?.why).toContain("Ben, Cal and 1 more");
    expect(invitation?.draft).toContain("Creator Program");
  });

  it("asks a collaborator who they know at the target that was searched", () => {
    const kaibo = makePerson("Kaibo H.", {
      relation: "Collabed on Hum AI",
      sharedContext: "Hum AI",
      affiliations: [makeAffiliation("Vercel", "NOW")],
    });

    const [suggestion] = suggestFromMap([kaibo], "Figma");

    expect(suggestion?.action).toBe("Ask Kaibo who they know at Figma");
    expect(suggestion?.why).toBe("Collabed on Hum AI. Now at Vercel.");
    expect(suggestion?.draft).toContain("Figma");
    expect(suggestion?.draft).toContain("Hum AI");
    expect(suggestion?.role).toBe("Vercel");
  });

  it("never suggests a person to meet or someone two steps away", () => {
    const people = [
      makePerson("Maya", { kind: "TO_MEET" }),
      makePerson("Lee", { hop: 2 }),
    ];

    expect(suggestFromMap(people, "Figma")).toEqual([]);
  });
});
