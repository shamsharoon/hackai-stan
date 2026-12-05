import type { Draft, Path, SearchResult } from "@/features/search/schema";
import type { RouterOutputs } from "@/trpc/react";

// The state of one search result on the map page: which path is in focus and
// what each path's ask says right now.

type PageSearch = RouterOutputs["search"]["run"];

// Where the words in an ask came from. Once the creator types, the model's
// rewrite never replaces them.
export type AskOrigin = "template" | "polished" | "edited";

export type Ask = {
  subject: string;
  body: string;
  origin: AskOrigin;
};

export type ResultState = {
  search: SearchResult;
  // Who each ask goes to and how to reach them, keyed by the path's personId.
  drafts: Record<string, Draft>;
  // The words on screen for each path, keyed the same way.
  asks: Record<string, Ask>;
  // The path lit strongest on the map and shown in the ask. Null with no path.
  activePersonId: string | null;
  // From pressing Search to having the result.
  tookMs: number;
};

export type ResultAction =
  | { type: "searched"; result: PageSearch; tookMs: number }
  | { type: "pathPicked"; personId: string }
  | {
      type: "askEdited";
      personId: string;
      field: "subject" | "body";
      value: string;
    }
  | { type: "askPolished"; searchId: string; draft: Draft };

function startResult(result: PageSearch, tookMs: number): ResultState {
  const asks: Record<string, Ask> = {};
  for (const [personId, draft] of Object.entries(result.draftsByPersonId)) {
    asks[personId] = {
      subject: draft.subject,
      body: draft.body,
      origin: "template",
    };
  }

  return {
    search: result.search,
    drafts: result.draftsByPersonId,
    asks,
    activePersonId: result.search.paths[0]?.personId ?? null,
    tookMs,
  };
}

export function resultReducer(
  state: ResultState | null,
  action: ResultAction,
): ResultState | null {
  if (action.type === "searched") {
    return startResult(action.result, action.tookMs);
  }
  if (state === null) {
    return state;
  }

  if (action.type === "pathPicked") {
    return { ...state, activePersonId: action.personId };
  }

  if (action.type === "askEdited") {
    const ask = state.asks[action.personId];
    if (ask === undefined) {
      return state;
    }
    const edited: Ask = {
      ...ask,
      [action.field]: action.value,
      origin: "edited",
    };
    return { ...state, asks: { ...state.asks, [action.personId]: edited } };
  }

  // The model rewrites the top path's ask. A rewrite for an older search, or
  // one that lands after the creator started typing, is dropped.
  const topPersonId = state.search.paths[0]?.personId;
  if (topPersonId === undefined) {
    return state;
  }
  const ask = state.asks[topPersonId];
  if (
    action.searchId !== state.search.searchId ||
    ask === undefined ||
    ask.origin === "edited"
  ) {
    return state;
  }
  const polished: Ask = {
    subject: action.draft.subject,
    body: action.draft.body,
    origin: "polished",
  };
  return { ...state, asks: { ...state.asks, [topPersonId]: polished } };
}

export function activePath(state: ResultState): Path | null {
  for (const path of state.search.paths) {
    if (path.personId === state.activePersonId) {
      return path;
    }
  }
  return null;
}
