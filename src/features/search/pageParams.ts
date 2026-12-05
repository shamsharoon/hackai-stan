import { z } from "zod";

import { goalSchema } from "@/features/maps/types";
import { DEFAULT_GOAL } from "@/features/search/goals";

// Only the server reads the page address, so this file stays out of the
// browser bundle. goals.ts is the part the browser needs, and it has no zod.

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
