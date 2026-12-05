import type { Draft, Path, SearchResult } from "@/features/search/schema";
import type { RouterOutputs } from "@/trpc/react";

type PageSearch = RouterOutputs["search"]["run"];

export type AskOrigin = "template" | "polished" | "edited";

export type Ask = {
  subject: string;
  body: string;
  origin: AskOrigin;
};

export type ResultState = {
  search: SearchResult;
  drafts: Record<string, Draft>;
  asks: Record<string, Ask>;
  activePersonId: string | null;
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
