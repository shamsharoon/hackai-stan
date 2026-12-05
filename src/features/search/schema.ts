import { z } from "zod";

import { goalSchema, personSourceSchema } from "@/features/maps/types";

// The search contract. The web search procedure and the MCP tool both return
// SearchResult, and the JSON columns on Search are parsed with these schemas.

export const targetSchema = z.object({
  kind: z.enum(["company", "person"]),
  name: z.string(),
});
export type Target = z.infer<typeof targetSchema>;

// How the middle person is tied to the target.
// NOW and BEFORE: works or worked there. COLLAB: made something with them.
// SELF: the person is the target.
export const edgeKindSchema = z.enum(["NOW", "BEFORE", "COLLAB", "SELF"]);
export type EdgeKind = z.infer<typeof edgeKindSchema>;

// One stop on a path, in order: you, the people in between, then the target.
export const pathStepSchema = z.object({
  kind: z.enum(["you", "person", "entity"]),
  label: z.string(),
  personId: z.string().nullable(),
  entityKey: z.string().nullable(),
});
export type PathStep = z.infer<typeof pathStepSchema>;

export const pathSchema = z.object({
  // The person who is tied to the target.
  personId: z.string(),
  personName: z.string(),
  // Set on a 2-hop path: the person you know, who knows personId.
  viaPersonId: z.string().nullable(),
  viaPersonName: z.string().nullable(),
  hop: z.union([z.literal(1), z.literal(2)]),
  // Null when edgeKind is SELF.
  entityName: z.string().nullable(),
  entityKey: z.string().nullable(),
  edgeKind: edgeKindSchema,
  steps: z.array(pathStepSchema),
  // Shown on the card: "Bought your program, commented 6 times · now at Notion".
  why: z.string(),
  // Why this path sits where it does in the order.
  rankReason: z.string(),
  score: z.number(),
  sources: z.array(personSourceSchema),
});
export type Path = z.infer<typeof pathSchema>;

// The ask to the person in the middle.
export const draftSchema = z.object({
  subject: z.string(),
  body: z.string(),
  toName: z.string(),
  toEmail: z.string().nullable(),
  profileUrl: z.string().nullable(),
});
export type Draft = z.infer<typeof draftSchema>;

export const searchOutcomeSchema = z.enum(["direct", "second_hop", "none"]);
export type SearchOutcome = z.infer<typeof searchOutcomeSchema>;

export const searchResultSchema = z.object({
  searchId: z.string(),
  goal: goalSchema,
  query: z.string(),
  target: targetSchema,
  outcome: searchOutcomeSchema,
  // Best path first.
  paths: z.array(pathSchema),
  draft: draftSchema.nullable(),
});
export type SearchResult = z.infer<typeof searchResultSchema>;

export const findConnectionInputSchema = z.object({
  mapId: z.string(),
  query: z.string().trim().min(1),
  goal: goalSchema,
});
export type FindConnectionInput = z.infer<typeof findConnectionInputSchema>;
