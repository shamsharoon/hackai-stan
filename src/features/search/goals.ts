import { z } from "zod";

import { goalSchema, type Goal } from "@/features/maps/types";

// What the search bar says for each goal. The order here is the order of the
// goal switch.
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

// A link to a result looks like /maps/<id>?q=Notion&goal=partner.
const pageParamsSchema = z.object({
  q: z.string().trim().catch(""),
  goal: z
    .string()
    .transform((value) => value.toUpperCase())
    .pipe(goalSchema)
    .catch(DEFAULT_GOAL),
});
export type SearchPageParams = z.infer<typeof pageParamsSchema>;

type RawParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

// Reads ?q= and ?goal= from the page address. Anything missing or misspelled
// falls back to no query and the default goal.
export function readSearchPageParams(raw: RawParams): SearchPageParams {
  const parsed = pageParamsSchema.safeParse({
    q: firstValue(raw.q),
    goal: firstValue(raw.goal),
  });
  if (!parsed.success) {
    return { q: "", goal: DEFAULT_GOAL };
  }
  return parsed.data;
}

export function toSearchPageQuery(query: string, goal: Goal): string {
  const params = new URLSearchParams({ q: query, goal: goal.toLowerCase() });
  return `?${params.toString()}`;
}
