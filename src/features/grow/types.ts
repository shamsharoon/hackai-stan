import type { RunProgress } from "@/features/research/types";

// One card in Grow your network: who to talk to next, what to do first, and
// the words to use.
export type GrowSuggestion = {
  // The person's id on the map, or "buyers" for the one group suggestion.
  id: string;
  // "new" is a person to meet that research found. "map" is someone the
  // creator already has on the map.
  origin: "new" | "map";
  name: string;
  // "Partnerships Manager · Figma". Null when nothing is known.
  role: string | null;
  why: string;
  action: string;
  // The post to reply to, else the person's profile. Null when they have neither.
  url: string | null;
  draftKind: "comment" | "email";
  draft: string;
};

export type GrowSuggestions = {
  // "research": new people Autumn found for this target. "map": worked out
  // from the people already on the map.
  source: "research" | "map";
  suggestions: GrowSuggestion[];
};

export type GrowSkipReason = "not_connected" | "demo_map";

// Where the Grow research for a search stands.
export type GrowStart =
  | { state: "skipped"; reason: GrowSkipReason }
  | { state: "started"; run: RunProgress };
