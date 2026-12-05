import { afterEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.OPENROUTER_API_KEY = "test-key";
});

import { polishDraft, type PolishDraftInput } from "@/features/ai/polishDraft";
import { sentAskBody, stubModel } from "@/features/ai/testing/stubModel";
import type { Goal, MapPerson } from "@/features/maps/types";
import { searchPeople } from "@/features/search/searchPeople";
import {
  demoPeople,
  findPerson,
  makeAffiliation,
  makePerson,
} from "@/features/search/testing/demoPeople";

const ASK = "Would you be open to introducing me to";
const REWORDED_ASK = "Could you introduce me to";
const PURCHASE = "Thank you again for buying the 12-Week Launch Program. ";

function askFor(
  people: MapPerson[],
  query: string,
  goal: Goal,
): PolishDraftInput {
  const search = searchPeople({
    people,
    query,
    goal,
    creatorName: "Sam",
    now: new Date("2026-12-05"),
  });
  const path = search.paths[0];
  if (path === undefined || search.draft === null) {
    throw new Error(`no path for ${query}`);
  }
  return { draft: search.draft, path, goal, creatorName: "Sam" };
}

function notionAsk(): PolishDraftInput {
  return askFor(demoPeople(), "Notion", "PARTNER");
}

function twoHopAsk(): PolishDraftInput {
  const people = demoPeople();
  const priya = findPerson(people, "Priya Raman");
  people.push(
    makePerson("Dana Reyes", {
      hop: 2,
      viaPersonId: priya.id,
      relation: "Knows Priya Raman",
      affiliations: [makeAffiliation("Figma", "NOW")],
    }),
  );
  return askFor(people, "Figma", "PARTNER");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("polishing an ask", () => {
  it("sends the model no person's name, and gives the rewrite back with the names in", async () => {
    const input = notionAsk();
    const prompts = stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(ASK, REWORDED_ASK),
    }));

    const polished = await polishDraft(input);

    expect(prompts).toHaveLength(1);
    const prompt = `${prompts[0]?.system ?? ""}\n${prompts[0]?.user ?? ""}`;
    expect(prompt).not.toContain("Priya");
    expect(prompt).not.toContain("Raman");
    expect(prompt).not.toContain("Sam");
    expect(prompt).toContain("12-Week Launch Program");

    expect(input.draft.body).toContain("Hi Priya,");
    expect(input.draft.body).toContain("Thanks,\nSam");
    expect(polished.ok).toBe(true);
    expect(polished.val).toEqual({
      subject: "A quick favour",
      body: input.draft.body.replace(ASK, REWORDED_ASK),
    });
  });

  it("hides and gives back both people on a 2-hop path", async () => {
    const input = twoHopAsk();
    const prompts = stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(ASK, REWORDED_ASK),
    }));

    const polished = await polishDraft(input);

    expect(prompts[0]?.user).not.toContain("Dana");
    expect(prompts[0]?.user).not.toContain("Reyes");
    expect(prompts[0]?.user).not.toContain("Priya");
    expect(input.draft.body).toContain("Dana Reyes");
    expect(polished.ok).toBe(true);
    expect(polished.val).toEqual({
      subject: "A quick favour",
      body: input.draft.body.replace(ASK, REWORDED_ASK),
    });
  });

  it("turns away the rewrite the model really gave, with a blank for each name", async () => {
    stubModel(() => ({
      subject: "Quick question about Notion partnerships",
      body: [
        "Hi [PERSON_NAME],",
        "I hope things are going well at Notion. I've been thinking about your move there since I saw the update.",
        "Would you be open to introducing me to whoever handles partnerships or sponsorships there?",
        "Thanks,\n[PERSON_NAME]",
      ].join("\n\n"),
    }));

    const polished = await polishDraft(notionAsk());

    expect(polished.err).toBe(true);
  });

  it("gives back a rewrite of an ask to the target in person", async () => {
    const input = askFor(demoPeople(), "Priya Raman", "PROMOTE");
    expect(input.draft.body).toContain("sharing it with them?");
    stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(
        "No pressure if not.",
        "No worries if it's not a fit.",
      ),
    }));

    const polished = await polishDraft(input);

    expect(polished.ok).toBe(true);
    expect(polished.val).toEqual({
      subject: "A quick favour",
      body: input.draft.body.replace(
        "No pressure if not.",
        "No worries if it's not a fit.",
      ),
    });
  });

  it("turns away a rewrite with a blank left to fill in", async () => {
    stubModel((sent) => ({
      subject: "A quick favour",
      body: `${sentAskBody(sent)}\n\nP.S. Say hi to [PERSON_NAME] for me.`,
    }));

    const polished = await polishDraft(notionAsk());

    expect(polished.err).toBe(true);
  });

  it("turns away a rewrite that no longer greets the person it is to", async () => {
    stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(/^Hi .*,/, "Hi there,"),
    }));

    const polished = await polishDraft(notionAsk());

    expect(polished.err).toBe(true);
  });

  it("turns away a rewrite that runs long", async () => {
    stubModel((sent) => ({
      subject: "A quick favour",
      body: `${sentAskBody(sent)}\n\n${"I really do mean it. ".repeat(20)}`,
    }));

    const polished = await polishDraft(notionAsk());

    expect(polished.err).toBe(true);
  });

  it("turns away a rewrite that drops how the creator knows the person", async () => {
    const input = notionAsk();
    expect(input.draft.body).toContain(PURCHASE);
    stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(PURCHASE, ""),
    }));

    const polished = await polishDraft(input);

    expect(polished.err).toBe(true);
  });

  it("turns away a rewrite that adds a number or a name of its own", async () => {
    stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(
        "No pressure if not.",
        "My 40,000 followers on Instagram would love it.",
      ),
    }));

    const polished = await polishDraft(notionAsk());

    expect(polished.err).toBe(true);
  });

  it("turns away a rewrite that swaps the thank-you for a wish", async () => {
    stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(
        PURCHASE,
        "I hope you are enjoying the 12-Week Launch Program. ",
      ),
    }));

    const polished = await polishDraft(notionAsk());

    expect(polished.err).toBe(true);
  });

  it("turns away a rewrite that no longer asks its question", async () => {
    const input = notionAsk();
    expect(input.draft.body).toContain(ASK);
    stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(/Would you be open to[^?]*\?/, ""),
    }));

    const polished = await polishDraft(input);

    expect(polished.err).toBe(true);
  });

  it("turns away a rewrite that asks for something other than the goal", async () => {
    const input = askFor(demoPeople(), "Juniper Goods", "RETAIL");
    const reason =
      "I make a physical product, and I would love for them to stock it.";
    expect(input.draft.body).toContain(reason);
    stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(reason, "I would love to meet them."),
    }));

    const polished = await polishDraft(input);

    expect(polished.err).toBe(true);
  });
});
