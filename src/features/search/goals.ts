import type { Goal } from "@/features/maps/types";

export type GoalOption = {
  goal: Goal;
  label: string;
  placeholder: string;
  hint: string;
};

export const GOAL_OPTIONS: GoalOption[] = [
  {
    goal: "PROMOTE",
    label: "Promote",
    placeholder: "Search a creator, or ask a question",
    hint: "A bigger creator in your niche",
  },
  {
    goal: "PARTNER",
    label: "Partner",
    placeholder: "Search a brand, or ask a question",
    hint: "A brand to partner with",
  },
  {
    goal: "RETAIL",
    label: "Retail",
    placeholder: "Search a shop, or ask a question",
    hint: "A local shop to stock your product",
  },
];

export const DEFAULT_GOAL: Goal = "PARTNER";

export function goalOption(goal: Goal): GoalOption {
  for (const option of GOAL_OPTIONS) {
    if (option.goal === goal) {
      return option;
    }
  }
  throw new Error(`No search bar copy for goal ${goal}`);
}

export function goalFromSwitch(value: unknown): Goal | null {
  for (const option of GOAL_OPTIONS) {
    if (option.goal === value) {
      return option.goal;
    }
  }
  return null;
}

export function toSearchPageQuery(query: string, goal: Goal): string {
  const params = new URLSearchParams({ q: query, goal: goal.toLowerCase() });
  return `?${params.toString()}`;
}
