import { z } from "zod";

import { goalSchema } from "@/features/maps/types";
import { DEFAULT_GOAL } from "@/features/search/goals";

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
