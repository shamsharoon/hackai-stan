import { z } from "zod";

import { goalSchema, personSourceSchema } from "@/features/maps/types";

export const targetSchema = z.object({
  kind: z.enum(["company", "person"]),
  name: z.string(),
});
export type Target = z.infer<typeof targetSchema>;

export const edgeKindSchema = z.enum(["NOW", "BEFORE", "COLLAB", "SELF"]);
export type EdgeKind = z.infer<typeof edgeKindSchema>;

export const pathStepSchema = z.object({
  kind: z.enum(["you", "person", "entity"]),
  label: z.string(),
  personId: z.string().nullable(),
  entityKey: z.string().nullable(),
});
export type PathStep = z.infer<typeof pathStepSchema>;

export const pathSchema = z.object({
  personId: z.string(),
  personName: z.string(),
  viaPersonId: z.string().nullable(),
  viaPersonName: z.string().nullable(),
  hop: z.union([z.literal(1), z.literal(2)]),
  entityName: z.string().nullable(),
  entityKey: z.string().nullable(),
  edgeKind: edgeKindSchema,
  steps: z.array(pathStepSchema),
  why: z.string(),
  rankReason: z.string(),
  score: z.number(),
  sources: z.array(personSourceSchema),
});
export type Path = z.infer<typeof pathSchema>;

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
