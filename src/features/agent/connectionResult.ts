import { z } from "zod";

import { goalSchema, personSourceSchema } from "@/features/maps/types";
import { searchOutcomeSchema, targetSchema } from "@/features/search/schema";

export const FIND_CONNECTION_TOOL = "find_connection";

export const findConnectionToolInputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(1)
    .describe("The company or person to reach, for example RBC or Notion."),
  goal: goalSchema
    .optional()
    .describe(
      "Why the creator wants the intro. PROMOTE: get promoted by a bigger creator. PARTNER: a brand deal. RETAIL: get stocked by a shop. Leave out for PARTNER.",
    ),
});
export type FindConnectionToolInput = z.infer<
  typeof findConnectionToolInputSchema
>;

export const connectionPathSchema = z.object({
  person: z.string(),
  via: z.string().nullable(),
  hop: z.union([z.literal(1), z.literal(2)]),
  why: z.string(),
  rankReason: z.string(),
  sources: z.array(personSourceSchema),
});
export type ConnectionPath = z.infer<typeof connectionPathSchema>;

export const connectionDraftSchema = z.object({
  toName: z.string(),
  subject: z.string(),
  body: z.string(),
});
export type ConnectionDraft = z.infer<typeof connectionDraftSchema>;

export const connectionResultSchema = z.object({
  query: z.string(),
  goal: goalSchema,
  target: targetSchema,
  outcome: searchOutcomeSchema,
  paths: z.array(connectionPathSchema),
  draft: connectionDraftSchema.nullable(),
  mapUrl: z.string(),
});
export type ConnectionResult = z.infer<typeof connectionResultSchema>;
