import { describe, expect, it, vi } from "vitest";

// These tests are about running with no model key. The env module reads the
// key once on import, so it has to be gone before anything is imported.
vi.hoisted(() => {
  delete process.env.OPENROUTER_API_KEY;
});

import { extractTarget } from "@/features/ai/extractTarget";
import { findConnection } from "@/features/search/findConnection";
import { searchPeople } from "@/features/search/searchPeople";
import { demoPeople } from "@/features/search/testing/demoPeople";
import { NotConnectedError } from "@/server/errors";

const NOW = new Date("2026-12-05");

describe("findConnection with no model key", () => {
  it("answers a search on the map with the same result as searchPeople", async () => {
    const input = {
      people: demoPeople(),
      query: "Who can connect me with someone at RBC?",
      goal: "PARTNER" as const,
      creatorName: "Sam",
      now: NOW,
    };

    const result = await findConnection(input);

    expect(result.outcome).toBe("direct");
    expect(result.paths[0]?.personName).toBe("Tobias Lindqvist");
    expect(result.draft?.toName).toBe("Tobias Lindqvist");
    expect(result).toEqual(searchPeople(input));
  });

  it("still answers when nothing on the map matches, without calling the model", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const result = await findConnection({
      people: demoPeople(),
      query: "Who can get me into Acme Robotics?",
      goal: "PARTNER",
      creatorName: "Sam",
      now: NOW,
    });

    expect(result.outcome).toBe("none");
    expect(result.target).toEqual({ kind: "company", name: "Acme Robotics" });
    expect(result.paths).toEqual([]);
    expect(result.draft).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockRestore();
  });
});

describe("extractTarget with no model key", () => {
  it("returns the not-connected error", async () => {
    const result = await extractTarget("that big Canadian bank", "PARTNER");

    expect(result.err).toBe(true);
    expect(result.val).toBeInstanceOf(NotConnectedError);
  });
});
