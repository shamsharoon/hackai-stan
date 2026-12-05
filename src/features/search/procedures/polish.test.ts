import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => {
  process.env.OPENROUTER_API_KEY = "test-key";
  return { search: null as unknown };
});

vi.mock("server-only", () => ({}));
vi.mock("@/features/auth/viewer", () => ({ getViewer: () => null }));
vi.mock("@/features/maps/db/dbUtils", () => ({ DB_UTILS: {} }));
vi.mock("@/features/search/db/dbUtils", async () => {
  const { Ok } = await import("ts-results");
  return {
    DB_UTILS: {
      getSearch: () => Promise.resolve(Ok(store.search)),
      updateDraft: (_searchId: string, draft: unknown) => {
        store.search = { ...(store.search as object), draft };
        return Promise.resolve(Ok.EMPTY);
      },
    },
  };
});

import { sentAskBody, stubModel } from "@/features/ai/testing/stubModel";
import type { SavedSearch } from "@/features/search/db/dbUtils";
import { searchRouter } from "@/features/search/router";
import { searchPeople } from "@/features/search/searchPeople";
import { demoPeople } from "@/features/search/testing/demoPeople";
import { createCallerFactory } from "@/server/api/trpc";

const ASK = "Would you be open to introducing me to";
const REWORDED_ASK = "Could you introduce me to";

const search = createCallerFactory(searchRouter)({
  headers: new Headers(),
  viewer: { id: "user-1", email: "sam@example.com" },
});

function savedNotionSearch(): SavedSearch & { userId: string } {
  const found = searchPeople({
    people: demoPeople(),
    query: "Notion",
    goal: "PARTNER",
    creatorName: "Sam",
    now: new Date("2026-12-05"),
  });
  return {
    searchId: "search-1",
    mapId: "map-1",
    userId: "user-1",
    goal: "PARTNER",
    query: "Notion",
    target: found.target,
    outcome: found.outcome,
    paths: found.paths,
    draft: found.draft,
  };
}

beforeEach(() => {
  store.search = savedNotionSearch();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("search.polish", () => {
  it("shows and saves the rewrite with the real names in it", async () => {
    const template = savedNotionSearch().draft;
    stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(ASK, REWORDED_ASK),
    }));

    const result = await search.polish({ searchId: "search-1" });

    expect(template?.body).toContain("Hi Priya,");
    const polishedDraft = {
      ...template,
      subject: "A quick favour",
      body: template?.body.replace(ASK, REWORDED_ASK),
    };
    expect(result).toEqual({ status: "polished", draft: polishedDraft });
    expect(store.search).toEqual({
      ...savedNotionSearch(),
      draft: polishedDraft,
    });
  });

  it("keeps the template when the rewrite has a blank where a name goes", async () => {
    stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(/^Hi .*,/, "Hi [PERSON_NAME],"),
    }));

    const result = await search.polish({ searchId: "search-1" });

    expect(result).toEqual({ status: "kept_template" });
    expect(store.search).toEqual(savedNotionSearch());
  });

  it("keeps the template when the rewrite runs long", async () => {
    stubModel((sent) => ({
      subject: "A quick favour",
      body: `${sentAskBody(sent)}\n\n${"I really do mean it. ".repeat(20)}`,
    }));

    const result = await search.polish({ searchId: "search-1" });

    expect(result).toEqual({ status: "kept_template" });
    expect(store.search).toEqual(savedNotionSearch());
  });

  it("leaves a search someone else ran untouched", async () => {
    const theirSearch = { ...savedNotionSearch(), userId: "user-2" };
    store.search = theirSearch;
    stubModel((sent) => ({
      subject: "A quick favour",
      body: sentAskBody(sent).replace(ASK, REWORDED_ASK),
    }));

    await expect(search.polish({ searchId: "search-1" })).rejects.toMatchObject(
      { code: "NOT_FOUND" },
    );
    expect(store.search).toEqual(theirSearch);
  });
});
