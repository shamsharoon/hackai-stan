import type { RunProgress } from "@/features/research/types";

export type GrowSuggestion = {
  id: string;
  origin: "new" | "map";
  name: string;
  role: string | null;
  why: string;
  action: string;
  url: string | null;
  draftKind: "comment" | "email";
  draft: string;
};

export type GrowSuggestions = {
  source: "research" | "map";
  suggestions: GrowSuggestion[];
};

export type GrowSkipReason = "not_connected" | "demo_map";

export type GrowStart =
  | { state: "skipped"; reason: GrowSkipReason }
  | { state: "started"; run: RunProgress };
