import { describe, expect, it } from "vitest";

import {
  resultReducer,
  type ResultAction,
  type ResultState,
} from "@/features/search/resultState";
import type { Draft, Path } from "@/features/search/schema";

// The browser tests run with no model, so they never see a rewrite arrive.
// These cover what the ask says when one does.

type Searched = Extract<ResultAction, { type: "searched" }>;

function makePath(personId: string, personName: string): Path {
  return {
    personId,
    personName,
    viaPersonId: null,
    viaPersonName: null,
    hop: 1,
    entityName: "Notion",
    entityKey: "notion",
    edgeKind: "NOW",
    steps: [],
    why: "On your map · now at Notion",
    rankReason: "Closest tie",
    score: 1,
    sources: [],
  };
}

function makeDraft(toName: string, body: string): Draft {
  return {
    subject: "Partnership intro with Notion?",
    body,
    toName,
    toEmail: null,
    profileUrl: null,
  };
}

function searched(searchId: string): Searched {
  const priyaDraft = makeDraft("Priya Raman", "Hi Priya, template.");
  return {
    type: "searched",
    tookMs: 40,
    result: {
      search: {
        searchId,
        goal: "PARTNER",
        query: "Notion",
        target: { kind: "company", name: "Notion" },
        outcome: "direct",
        paths: [
          makePath("priya", "Priya Raman"),
          makePath("jonathan", "Jonathan M."),
        ],
        draft: priyaDraft,
      },
      draftsByPersonId: {
        priya: priyaDraft,
        jonathan: makeDraft("Jonathan M.", "Hi Jonathan, template."),
      },
    },
  };
}

function run(actions: ResultAction[]): ResultState {
  let state: ResultState | null = null;
  for (const action of actions) {
    state = resultReducer(state, action);
  }
  if (state === null) {
    throw new Error("the actions never produced a result");
  }
  return state;
}

const REWRITE = makeDraft("Priya Raman", "Hi Priya, a warmer note.");

describe("the ask on a search result", () => {
  it("starts on the top path with the template for every path", () => {
    const state = run([searched("s1")]);

    expect(state.activePersonId).toBe("priya");
    expect(state.asks.priya?.body).toBe("Hi Priya, template.");
    expect(state.asks.jonathan?.body).toBe("Hi Jonathan, template.");
  });

  it("swaps the model's rewrite in for the top path only", () => {
    const state = run([
      searched("s1"),
      { type: "askPolished", searchId: "s1", draft: REWRITE },
    ]);

    expect(state.asks.priya?.body).toBe("Hi Priya, a warmer note.");
    expect(state.asks.priya?.origin).toBe("polished");
    expect(state.asks.jonathan?.body).toBe("Hi Jonathan, template.");
  });

  it("keeps what the creator typed when the rewrite lands afterwards", () => {
    const state = run([
      searched("s1"),
      {
        type: "askEdited",
        personId: "priya",
        field: "body",
        value: "My own words.",
      },
      { type: "askPolished", searchId: "s1", draft: REWRITE },
    ]);

    expect(state.asks.priya?.body).toBe("My own words.");
    expect(state.asks.priya?.subject).toBe("Partnership intro with Notion?");
  });

  it("drops a rewrite that belongs to an earlier search", () => {
    const state = run([
      searched("s1"),
      searched("s2"),
      { type: "askPolished", searchId: "s1", draft: REWRITE },
    ]);

    expect(state.search.searchId).toBe("s2");
    expect(state.asks.priya?.body).toBe("Hi Priya, template.");
  });

  it("keeps an edit on one path while another path is in focus", () => {
    const state = run([
      searched("s1"),
      {
        type: "askEdited",
        personId: "priya",
        field: "subject",
        value: "Quick favour",
      },
      { type: "pathPicked", personId: "jonathan" },
      { type: "pathPicked", personId: "priya" },
    ]);

    expect(state.activePersonId).toBe("priya");
    expect(state.asks.priya?.subject).toBe("Quick favour");
  });
});
