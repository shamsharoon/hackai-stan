import { z } from "zod";

// Shared domain shapes for a map and the people on it. The JSON columns on
// Person are parsed with these schemas in db/dbUtils.ts, so callers get typed data.

export const goalSchema = z.enum(["PROMOTE", "PARTNER", "RETAIL"]);
export type Goal = z.infer<typeof goalSchema>;

export const mapStatusSchema = z.enum(["MAPPING", "READY", "FAILED"]);
export type MapStatus = z.infer<typeof mapStatusSchema>;

export const personKindSchema = z.enum(["KNOWN", "TO_MEET"]);
export type PersonKind = z.infer<typeof personKindSchema>;

export const affiliationKindSchema = z.enum(["NOW", "BEFORE", "COLLAB"]);
export type AffiliationKind = z.infer<typeof affiliationKindSchema>;

// What an audience member did, from Stan's data. Dates are ISO days ("2026-10-28").
export const interactionsSchema = z.object({
  bought: z.array(
    z.object({
      product: z.string(),
      amount: z.number(),
      date: z.string(),
    }),
  ),
  comments: z.object({ count: z.number(), lastDate: z.string() }).nullable(),
  likes: z.object({ count: z.number() }).nullable(),
});
export type Interactions = z.infer<typeof interactionsSchema>;

export const NO_INTERACTIONS: Interactions = {
  bought: [],
  comments: null,
  likes: null,
};

// Where a fact about a person was found. The label is the source name ("Devpost").
export const personSourceSchema = z.object({
  label: z.string(),
  url: z.url(),
});
export type PersonSource = z.infer<typeof personSourceSchema>;

// For a TO_MEET person: what to do first, and the words to use.
export const suggestionSchema = z.object({
  action: z.string(),
  url: z.url().nullable(),
  draftKind: z.enum(["comment", "email"]),
  draft: z.string(),
});
export type Suggestion = z.infer<typeof suggestionSchema>;

export const mapAffiliationSchema = z.object({
  id: z.string(),
  entityName: z.string(),
  entityKey: z.string(),
  kind: affiliationKindSchema,
  role: z.string().nullable(),
  sourceUrl: z.string().nullable(),
});
export type MapAffiliation = z.infer<typeof mapAffiliationSchema>;

export const mapPersonSchema = z.object({
  id: z.string(),
  mapId: z.string(),
  identityKey: z.string(),
  name: z.string(),
  kind: personKindSchema,
  hop: z.union([z.literal(1), z.literal(2)]),
  viaPersonId: z.string().nullable(),
  profileLinks: z.array(z.string()),
  email: z.string().nullable(),
  handle: z.string().nullable(),
  platform: z.string().nullable(),
  relation: z.string().nullable(),
  sharedContext: z.string().nullable(),
  interactions: interactionsSchema,
  currentRole: z.string().nullable(),
  sources: z.array(personSourceSchema),
  cached: z.boolean(),
  suggestion: suggestionSchema.nullable(),
  affiliations: z.array(mapAffiliationSchema),
});
export type MapPerson = z.infer<typeof mapPersonSchema>;

export const mapSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  status: mapStatusSchema,
  isDemo: z.boolean(),
  links: z.array(z.string()),
  audienceFileName: z.string().nullable(),
  peopleCount: z.number(),
  creditsUsed: z.number(),
  failureReason: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type MapSummary = z.infer<typeof mapSummarySchema>;

export type MapWithPeople = {
  map: MapSummary;
  people: MapPerson[];
};

// What a writer passes to DB_UTILS.savePerson. The saved person ends up with
// exactly these affiliations, matched by (entity, kind), so pass the full list
// every time. Saving the same person twice changes nothing.
export type AffiliationInput = {
  entityName: string;
  kind: AffiliationKind;
  role: string | null;
  sourceUrl: string | null;
};

export type PersonInput = {
  identityKey: string;
  name: string;
  kind: PersonKind;
  hop: 1 | 2;
  viaPersonId: string | null;
  profileLinks: string[];
  email: string | null;
  handle: string | null;
  platform: string | null;
  relation: string | null;
  sharedContext: string | null;
  interactions: Interactions;
  currentRole: string | null;
  sources: PersonSource[];
  cached: boolean;
  suggestion: Suggestion | null;
  affiliations: AffiliationInput[];
};

// One row of Stan audience data. data/demo-audience.json is a list of these, and
// data/demo-audience.csv is the same list with flat columns.
export const audienceMemberSchema = z.object({
  name: z.string(),
  email: z.string().nullable(),
  handle: z.string().nullable(),
  platform: z.string().nullable(),
  interactions: interactionsSchema,
});
export type AudienceMember = z.infer<typeof audienceMemberSchema>;

export const audienceFileSchema = z.array(audienceMemberSchema);
