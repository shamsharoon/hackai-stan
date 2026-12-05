import { afterEach, describe, expect, it, vi } from "vitest";

// The env module reads the key once on import. No test here reaches the real
// model: fetch is stubbed in every one.
vi.hoisted(() => {
  process.env.OPENROUTER_API_KEY = "test-key";
});

import { stubModel } from "@/features/ai/testing/stubModel";
import { findConnection } from "@/features/search/findConnection";
import { demoPeople } from "@/features/search/testing/demoPeople";

function searchFor(query: string) {
  return findConnection({
    people: demoPeople(),
    query,
    goal: "PROMOTE",
    creatorName: "Sam",
    now: new Date("2026-12-05"),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a search for something that is not on the map", () => {
  // Both are what anthropic/claude-sonnet-4.5 on OpenRouter answered on
  // 2026-12-05: the account had blanked the name before the model read it.
  it.each(["[PERSON_NAME]", "PERSON_NAME"])(
    "still names the person asked for when the model answers %s",
    async (blank) => {
      stubModel(() => ({ kind: "person", name: blank }));

      const result = await searchFor(
        "Can anyone introduce me to Dana Whitfield?",
      );

      expect(result.outcome).toBe("none");
      expect(result.target).toEqual({
        kind: "person",
        name: "Dana Whitfield",
      });
    },
  );

  it("uses the name the model gives when it could read the question", async () => {
    stubModel(() => ({ kind: "company", name: "RBC" }));

    const result = await searchFor("that big Canadian bank");

    expect(result.outcome).toBe("direct");
    expect(result.target).toEqual({ kind: "company", name: "RBC" });
  });
});
