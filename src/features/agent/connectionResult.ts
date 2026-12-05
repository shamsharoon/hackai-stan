import { z } from "zod";

import { goalSchema, personSourceSchema } from "@/features/maps/types";
import { searchOutcomeSchema, targetSchema } from "@/features/search/schema";

// The contract of the agent's find_connection tool. The tool returns
// ConnectionResult, and the chat page parses the tool output with the same
// schema before it draws a path card.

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
  // The person tied to the target.
  person: z.string(),
  // Set on a 2-hop path: the person the creator knows, who knows `person`.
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
  // Best path first. Empty when outcome is "none".
  paths: z.array(connectionPathSchema),
  // The ask to the first person on the best path.
  draft: connectionDraftSchema.nullable(),
  // The map page with this search lit.
  mapUrl: z.string(),
});
export type ConnectionResult = z.infer<typeof connectionResultSchema>;
