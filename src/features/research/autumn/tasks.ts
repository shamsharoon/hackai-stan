import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { toEntityKey, toIdentityKey } from "@/features/maps/keys";
import {
  goalSchema,
  NO_INTERACTIONS,
  type AffiliationInput,
  type AudienceMember,
  type Goal,
  type PersonInput,
  type PersonSource,
} from "@/features/maps/types";

import type { AutumnRow, AutumnSchema, AutumnStartInput } from "./client";

// The four research jobs. Each has a builder that writes the prompt and the
// columns, and a parser that turns a row back into people. Everything the app
// knows about asking Autumn lives here, so callers never write a prompt.

// ---------------------------------------------------------------------------
// Task input. Each prompt ends with its input as one line of JSON. Autumn reads
// the people and links from it, and the fake client reads it back to know what
// to answer.

const INPUT_MARKER = "Input (JSON):";

export const taskInputSchema = z.discriminatedUnion("job", [
  z.object({
    job: z.literal("map_research"),
    creator_links: z.array(z.string()),
    audience: z.array(
      z.object({
        lookup_key: z.string(),
        name: z.string(),
        email: z.string().nullable(),
        handle: z.string().nullable(),
        platform: z.string().nullable(),
      }),
    ),
  }),
  z.object({
    job: z.literal("second_hop"),
    target: z.string(),
    connections: z.array(
      z.object({
        name: z.string(),
        profile_link: z.string().nullable(),
        company: z.string().nullable(),
      }),
    ),
  }),
  z.object({
    job: z.literal("grow"),
    target: z.string(),
    goal: goalSchema,
    niche: z.string().nullable(),
  }),
]);
export type TaskInput = z.infer<typeof taskInputSchema>;

function withInput(instructions: string[], input: TaskInput): string {
  return [...instructions, "", INPUT_MARKER, JSON.stringify(input)].join("\n");
}

// Reads the input back out of a prompt written here. Null for any other prompt.
export function readTaskInput(prompt: string): TaskInput | null {
  const markerAt = prompt.lastIndexOf(INPUT_MARKER);
  if (markerAt === -1) {
    return null;
  }

  let json: unknown;
  try {
    json = JSON.parse(prompt.slice(markerAt + INPUT_MARKER.length));
  } catch {
    return null;
  }

  const input = taskInputSchema.safeParse(json);
  if (!input.success) {
    return null;
  }
  return input.data;
}

// ---------------------------------------------------------------------------
// Reading cells. Autumn leaves a cell null when it finds nothing, but a model
// sometimes writes a placeholder instead.

const EMPTY_WORDS = new Set([
  "",
  "-",
  "n/a",
  "na",
  "none",
  "null",
  "unknown",
  "not found",
  "not available",
]);

function readText(row: AutumnRow, column: string): string | null {
  const value = row.cells[column];
  if (typeof value !== "string") {
    return null;
  }

  const text = value.trim();
  if (EMPTY_WORDS.has(text.toLowerCase())) {
    return null;
  }
  return text;
}

function toWebUrl(text: string | null | undefined): string | null {
  if (text === null || text === undefined) {
    return null;
  }

  const withProtocol = text.includes("://") ? text : `https://${text}`;
  if (!URL.canParse(withProtocol)) {
    return null;
  }

  const url = new URL(withProtocol);
  const isWeb = url.protocol === "https:" || url.protocol === "http:";
  if (!isWeb || !url.hostname.includes(".")) {
    return null;
  }
  return withProtocol;
}

function readUrl(row: AutumnRow, column: string): string | null {
  return toWebUrl(readText(row, column));
}

// The page behind a fact: the source column we asked for, else the source
// Autumn attached to the fact's own cell.
function readSourceUrl(
  row: AutumnRow,
  sourceColumn: string,
  factColumn: string,
): string | null {
  return readUrl(row, sourceColumn) ?? toWebUrl(row.sources[factColumn]);
}

const SOURCE_LABELS: Record<string, string> = {
  "devpost.com": "Devpost",
  "github.com": "GitHub",
  "linkedin.com": "LinkedIn",
  "x.com": "X",
  "twitter.com": "X",
  "youtube.com": "YouTube",
  "youtu.be": "YouTube",
  "instagram.com": "Instagram",
  "tiktok.com": "TikTok",
  "substack.com": "Substack",
  "medium.com": "Medium",
  "spotify.com": "Spotify",
};

function sourceLabel(url: string): string {
  const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  for (const [domain, label] of Object.entries(SOURCE_LABELS)) {
    if (host === domain || host.endsWith(`.${domain}`)) {
      return label;
    }
  }
  return host;
}

function toSources(urls: (string | null)[]): PersonSource[] {
  const sources: PersonSource[] = [];
  const seen = new Set<string>();
  for (const url of urls) {
    if (url === null || seen.has(url)) {
      continue;
    }
    seen.add(url);
    sources.push({ label: sourceLabel(url), url });
  }
  return sources;
}

function withoutNulls(values: (string | null)[]): string[] {
  const kept: string[] = [];
  for (const value of values) {
    if (value !== null && !kept.includes(value)) {
      kept.push(value);
    }
  }
  return kept;
}

export type SkippedRow = {
  rowId: string;
  reason: "no_name" | "unknown_lookup_key";
};

// A person found in public sources is keyed by name, not by profile link.
// Autumn can fill in or correct a link when the same row is read again, and a
// key that moved would save the person twice.
function nameKey(name: string): string {
  return toIdentityKey({
    email: null,
    handle: null,
    platform: null,
    profileLinks: [],
    name,
  });
}

type FoundPerson = Pick<
  PersonInput,
  | "identityKey"
  | "name"
  | "kind"
  | "hop"
  | "profileLinks"
  | "relation"
  | "sharedContext"
  | "currentRole"
  | "sources"
  | "suggestion"
  | "affiliations"
>;

function toPersonInput(found: FoundPerson): PersonInput {
  return {
    ...found,
    viaPersonId: null,
    email: null,
    handle: null,
    platform: null,
    interactions: NO_INTERACTIONS,
    cached: false,
  };
}

// ---------------------------------------------------------------------------
// 1. Map research: look up the audience, and find the creator's public connections.

// Shared employers are how paths are found, so two rows for one company must
// spell it the same way.
const COMPANY_NAME_RULE =
  "A company column holds the shortest name the employer is commonly known by, with no division, legal suffix, job title or location. Write RBC, not RBC Wealth Management. Write Fidelity, not Fidelity Investments.";

const PERSON_RULES = [
  "Rules for every row:",
  "- Use public information only. Never guess. Leave a cell empty when nothing public is found, and do not write placeholders such as unknown or not found.",
  `- ${COMPANY_NAME_RULE}`,
  "- A URL column holds one full URL.",
];

const MAP_RESEARCH_SCHEMA = {
  name: { type: "str", description: "The person's full name" },
  lookup_key: {
    type: "str",
    description:
      "For an audience member: their lookup_key copied exactly from the input. Empty for a person found through the creator's links",
  },
  relation: {
    type: "str",
    description:
      "How they are connected to the creator, for example hackathon teammate, coworker, podcast guest, co-author. Empty for audience members",
  },
  shared_context: {
    type: "str",
    description:
      "The project, company, show or event where the connection happened. Empty for audience members",
  },
  connection_source_url: {
    type: "url",
    description:
      "The public page that shows the connection. Empty for audience members",
  },
  current_role: { type: "str", description: "Their current job title" },
  current_company: {
    type: "str",
    description: "Their current employer's common name",
  },
  current_company_source_url: {
    type: "url",
    description: "The public page that shows their current role and employer",
  },
  linkedin_url: { type: "url", description: "Their LinkedIn profile" },
  profile_url: {
    type: "url",
    description:
      "One other public profile: GitHub, a personal site, X, Instagram or YouTube",
  },
} satisfies AutumnSchema;

const DEFAULT_MAX_CONNECTIONS = 15;

// The key an audience member is looked up by, and comes back under. It is the
// same key their Person is saved under, so a row matches without guessing.
export function toLookupKey(member: AudienceMember): string {
  return toIdentityKey({
    email: member.email,
    handle: member.handle,
    platform: member.platform,
    profileLinks: [],
    name: member.name,
  });
}

export function buildMapResearch(input: {
  links: string[];
  audience: AudienceMember[];
  maxConnections?: number;
}): AutumnStartInput {
  const maxConnections = input.maxConnections ?? DEFAULT_MAX_CONNECTIONS;
  const instructions = [
    "Map one creator's network for a warm-introduction tool. Return one row per person.",
  ];
  let targetCount = 0;

  if (input.audience.length > 0) {
    targetCount += input.audience.length;
    instructions.push(
      "",
      `Audience lookups. The input lists ${String(input.audience.length)} people who bought from, commented on or liked the creator. For each one, work out who they are from their name, email and handle, then find their current job title, current employer, LinkedIn profile and one other public profile. Return exactly one row for each of them, even when you find nothing. Copy their lookup_key into the lookup_key column exactly as given. Leave relation, shared_context and connection_source_url empty for these rows. If you cannot confirm which real person is behind an email or handle, leave the job and profile columns empty.`,
    );
  }

  if (input.links.length > 0) {
    targetCount += maxConnections;
    instructions.push(
      "",
      `Public connections. The input lists the creator's public links. Read them and find up to ${String(maxConnections)} real people the creator is publicly connected to: project or hackathon teammates, collaborators, coworkers, podcast guests or hosts, co-authors and co-speakers. Count a connection only when a public page shows the direct link. Going to the same school or following each other does not count. For each person fill relation, shared_context and connection_source_url, then find their current job title, current employer, LinkedIn profile and one other public profile. Leave lookup_key empty for these rows. Do not include the creator.`,
    );
  }

  instructions.push("", ...PERSON_RULES);

  const audience = [];
  for (const member of input.audience) {
    audience.push({
      lookup_key: toLookupKey(member),
      name: member.name,
      email: member.email,
      handle: member.handle,
      platform: member.platform,
    });
  }

  return {
    prompt: withInput(instructions, {
      job: "map_research",
      creator_links: input.links,
      audience,
    }),
    schema: MAP_RESEARCH_SCHEMA,
    schemaOrder: Object.keys(MAP_RESEARCH_SCHEMA),
    targetCount,
  };
}

function readLookupKey(row: AutumnRow): string | null {
  const key = readText(row, "lookup_key");
  if (key === null) {
    return null;
  }
  return key.toLowerCase();
}

function readCurrentJob(row: AutumnRow): {
  currentRole: string | null;
  affiliations: AffiliationInput[];
  sourceUrl: string | null;
} {
  const currentRole = readText(row, "current_role");
  const company = readText(row, "current_company");
  if (company === null) {
    return { currentRole, affiliations: [], sourceUrl: null };
  }

  const sourceUrl =
    readSourceUrl(row, "current_company_source_url", "current_company") ??
    readUrl(row, "linkedin_url");
  return {
    currentRole,
    affiliations: [
      { entityName: company, kind: "NOW", role: currentRole, sourceUrl },
    ],
    sourceUrl,
  };
}

export type MapResearchPerson = {
  // The audience member this row answers, as their lookup key. Null for a
  // person found through the creator's links.
  lookupKey: string | null;
  // For an audience member this holds only what research found. Save it with
  // mergeResearch, or their name and interactions are overwritten.
  person: PersonInput;
};

export function parseMapResearchRow(
  row: AutumnRow,
): Result<MapResearchPerson, SkippedRow> {
  const name = readText(row, "name");
  if (name === null) {
    return Err({ rowId: row.rowId, reason: "no_name" });
  }

  const lookupKey = readLookupKey(row);
  const linkedinUrl = readUrl(row, "linkedin_url");
  const connectionSourceUrl = readSourceUrl(
    row,
    "connection_source_url",
    "relation",
  );
  const job = readCurrentJob(row);

  const person = toPersonInput({
    identityKey: lookupKey ?? nameKey(name),
    name,
    kind: "KNOWN",
    hop: 1,
    profileLinks: withoutNulls([linkedinUrl, readUrl(row, "profile_url")]),
    relation: readText(row, "relation"),
    sharedContext: readText(row, "shared_context"),
    currentRole: job.currentRole,
    sources: toSources([connectionSourceUrl, job.sourceUrl, linkedinUrl]),
    suggestion: null,
    affiliations: job.affiliations,
  });

  return Ok({ lookupKey, person });
}

// Adds what research found to a person already on the map. Who they are and
// what they did for the creator stay as they were.
export function mergeResearch(
  known: PersonInput,
  found: PersonInput,
): PersonInput {
  const sources = [...known.sources];
  for (const source of found.sources) {
    const alreadyListed = sources.some((listed) => listed.url === source.url);
    if (!alreadyListed) {
      sources.push(source);
    }
  }

  return {
    ...known,
    profileLinks: withoutNulls([...known.profileLinks, ...found.profileLinks]),
    relation: known.relation ?? found.relation,
    sharedContext: known.sharedContext ?? found.sharedContext,
    currentRole: found.currentRole ?? known.currentRole,
    sources,
    affiliations: [...known.affiliations, ...found.affiliations],
  };
}

// ---------------------------------------------------------------------------
// 2. Past jobs: a follow-up turn on the map research task.

const PAST_JOB_SLOTS = ["1", "2", "3"];

export function buildPastJobs(): string {
  return [
    "Add past employers to every existing row. For each person, find up to 3 companies or organizations they worked at before their current one, most recent first. Internships count.",
    "Add these columns: past_company_1, past_role_1, past_source_url_1, past_company_2, past_role_2, past_source_url_2, past_company_3, past_role_3, past_source_url_3.",
    `${COMPANY_NAME_RULE} past_role is their job title there. past_source_url is the public page that shows it.`,
    "Leave the cells empty when nothing public is found. Keep every existing row and column as it is. Do not add or remove rows.",
  ].join("\n");
}

export type PastJobs = {
  // The key parseMapResearchRow gave the same row's person.
  identityKey: string;
  affiliations: AffiliationInput[];
};

export function parsePastJobsRow(row: AutumnRow): Result<PastJobs, SkippedRow> {
  const name = readText(row, "name");
  if (name === null) {
    return Err({ rowId: row.rowId, reason: "no_name" });
  }

  const currentCompany = readText(row, "current_company");
  const currentKey =
    currentCompany === null ? null : toEntityKey(currentCompany);
  const linkedinUrl = readUrl(row, "linkedin_url");

  const affiliations: AffiliationInput[] = [];
  for (const slot of PAST_JOB_SLOTS) {
    const company = readText(row, `past_company_${slot}`);
    if (company === null || toEntityKey(company) === currentKey) {
      continue;
    }

    affiliations.push({
      entityName: company,
      kind: "BEFORE",
      role: readText(row, `past_role_${slot}`),
      sourceUrl:
        readSourceUrl(row, `past_source_url_${slot}`, `past_company_${slot}`) ??
        linkedinUrl,
    });
  }

  return Ok({
    identityKey: readLookupKey(row) ?? nameKey(name),
    affiliations,
  });
}

export type MapResearchPeople = {
  people: PersonInput[];
  skipped: SkippedRow[];
};

// Turns the rows of a finished map research turn into people ready to save.
// `known` is the audience already on the map: a row that answers a lookup is
// merged onto its person. Past employers are included once the follow-up has
// added them, so the same call reads both turns.
export function readMapResearchRows(
  rows: AutumnRow[],
  known: PersonInput[],
): MapResearchPeople {
  const knownByKey = new Map<string, PersonInput>();
  for (const person of known) {
    knownByKey.set(person.identityKey, person);
  }

  const people: PersonInput[] = [];
  const skipped: SkippedRow[] = [];
  for (const row of rows) {
    const found = parseMapResearchRow(row);
    if (found.err) {
      skipped.push(found.val);
      continue;
    }
    const pastJobs = parsePastJobsRow(row);
    if (pastJobs.err) {
      skipped.push(pastJobs.val);
      continue;
    }

    const person: PersonInput = {
      ...found.val.person,
      affiliations: [
        ...found.val.person.affiliations,
        ...pastJobs.val.affiliations,
      ],
    };
    const lookupKey = found.val.lookupKey;
    if (lookupKey === null) {
      people.push(person);
      continue;
    }

    const audienceMember = knownByKey.get(lookupKey);
    if (audienceMember === undefined) {
      skipped.push({ rowId: row.rowId, reason: "unknown_lookup_key" });
      continue;
    }
    people.push(mergeResearch(audienceMember, person));
  }

  return { people, skipped };
}

// ---------------------------------------------------------------------------
// 3. Second hop: who do the creator's connections know at the target?

const MAX_SECOND_HOP_CONNECTIONS = 3;

const SECOND_HOP_SCHEMA = {
  name: { type: "str", description: "The person's full name" },
  through: {
    type: "str",
    description:
      "The name of the input person they are tied to, copied exactly from the input",
  },
  relation: {
    type: "str",
    description:
      "How they are tied to that input person, for example coworker, teammate, co-founder",
  },
  shared_context: {
    type: "str",
    description: "The company, project or event where the two are tied",
  },
  connection_source_url: {
    type: "url",
    description: "The public page that shows the tie between the two",
  },
  company: { type: "str", description: "The target's common name" },
  role: { type: "str", description: "Their job title at the target" },
  status: {
    type: "str",
    description: "current if they work at the target now, past if they used to",
  },
  company_source_url: {
    type: "url",
    description: "The public page that shows they work or worked at the target",
  },
  linkedin_url: { type: "url", description: "Their LinkedIn profile" },
  profile_url: { type: "url", description: "One other public profile" },
} satisfies AutumnSchema;

export type SecondHopConnection = {
  name: string;
  profileLink: string | null;
  company: string | null;
};

export function buildSecondHop(input: {
  targetName: string;
  connections: SecondHopConnection[];
}): AutumnStartInput {
  const target = input.targetName;
  const connections = [];
  for (const connection of input.connections.slice(
    0,
    MAX_SECOND_HOP_CONNECTIONS,
  )) {
    connections.push({
      name: connection.name,
      profile_link: connection.profileLink,
      company: connection.company,
    });
  }

  const instructions = [
    `Find a warm path into ${target}. The input lists people the creator already knows. For each of them, look for real people they are publicly tied to who work at ${target} now or worked there before. A tie is a coworker past or present, a project or hackathon teammate, a co-founder, a co-author or a podcast guest, shown on a public page.`,
    "",
    `Return one row per person found, at most ${String(MAX_SECOND_HOP_CONNECTIONS)} rows in total, strongest tie first. Return no rows when you find no one. Never pad the list. Do not include the input people or the creator.`,
    `Copy the input person's name into the through column exactly as given. Set status to current if the person works at ${target} now, or past if they left.`,
    "",
    ...PERSON_RULES,
  ];

  return {
    prompt: withInput(instructions, {
      job: "second_hop",
      target,
      connections,
    }),
    schema: SECOND_HOP_SCHEMA,
    schemaOrder: Object.keys(SECOND_HOP_SCHEMA),
    targetCount: MAX_SECOND_HOP_CONNECTIONS,
  };
}

export type SecondHopPerson = {
  // The connection this person was found through, by the name given to
  // buildSecondHop. The caller turns it into viaPersonId.
  throughName: string | null;
  person: PersonInput;
};

const PAST_STATUS_WORDS = ["past", "former", "previous", "before", "left"];

function readsAsPast(status: string | null): boolean {
  if (status === null) {
    return false;
  }
  const lowered = status.toLowerCase();
  return PAST_STATUS_WORDS.some((word) => lowered.includes(word));
}

export function parseSecondHopRow(
  row: AutumnRow,
): Result<SecondHopPerson, SkippedRow> {
  const name = readText(row, "name");
  if (name === null) {
    return Err({ rowId: row.rowId, reason: "no_name" });
  }

  const linkedinUrl = readUrl(row, "linkedin_url");
  const connectionSourceUrl = readSourceUrl(
    row,
    "connection_source_url",
    "relation",
  );
  const role = readText(row, "role");
  const company = readText(row, "company");
  const worksThereNow = !readsAsPast(readText(row, "status"));

  const affiliations: AffiliationInput[] = [];
  let companySourceUrl: string | null = null;
  if (company !== null) {
    companySourceUrl =
      readSourceUrl(row, "company_source_url", "company") ?? linkedinUrl;
    affiliations.push({
      entityName: company,
      kind: worksThereNow ? "NOW" : "BEFORE",
      role,
      sourceUrl: companySourceUrl,
    });
  }

  const person = toPersonInput({
    identityKey: nameKey(name),
    name,
    kind: "KNOWN",
    hop: 2,
    profileLinks: withoutNulls([linkedinUrl, readUrl(row, "profile_url")]),
    relation: readText(row, "relation"),
    sharedContext: readText(row, "shared_context"),
    currentRole: worksThereNow ? role : null,
    sources: toSources([connectionSourceUrl, companySourceUrl, linkedinUrl]),
    suggestion: null,
    affiliations,
  });

  return Ok({ throughName: readText(row, "through"), person });
}

// ---------------------------------------------------------------------------
// 4. Grow your network: people to get to know first.

const GROW_COUNT = 3;

const GOAL_BRIEFS: Record<Goal, string> = {
  PROMOTE:
    "The creator wants bigger creators in their niche to share their product.",
  PARTNER: "The creator wants a brand to sponsor or partner with them.",
  RETAIL: "The creator wants a local shop to stock their physical product.",
};

const GROW_SCHEMA = {
  name: { type: "str", description: "The person's full name" },
  role: { type: "str", description: "Who they are, in a few words" },
  company: {
    type: "str",
    description: "The company, show, channel or shop they belong to",
  },
  why: {
    type: "str",
    description: "One sentence: why they are a good first contact",
  },
  action: {
    type: "str",
    description:
      "One short instruction to the creator, for example: Comment on her post about pricing digital products",
  },
  action_url: {
    type: "url",
    description:
      "The direct link to the recent post, video, episode or article to engage with",
  },
  reply_kind: {
    type: "str",
    description:
      "comment when the creator should reply in public, email when an email is the better way in",
  },
  profile_url: { type: "url", description: "Their main public profile" },
  linkedin_url: { type: "url", description: "Their LinkedIn profile" },
} satisfies AutumnSchema;

export function buildGrow(input: {
  targetName: string;
  goal: Goal;
  niche: string | null;
}): AutumnStartInput {
  const target = input.targetName;
  const nicheLine =
    input.niche === null
      ? "The creator's niche is not known, so stay close to the target."
      : `The creator's niche: ${input.niche}.`;

  const instructions = [
    `Find ${String(GROW_COUNT)} real people a small creator could realistically get to know first, to grow their network toward ${target}. ${GOAL_BRIEFS[input.goal]} ${nicheLine}`,
    "",
    `Pick people one step from ${target} (they work there, work with it, or have publicly collaborated with it) or active voices in the creator's niche. Prefer people who reply to their audience over famous people who do not. Each person must have posted or published something in the last 3 months that the creator can engage with, and action_url must link straight to it.`,
    "",
    ...PERSON_RULES,
  ];

  return {
    prompt: withInput(instructions, {
      job: "grow",
      target,
      goal: input.goal,
      niche: input.niche,
    }),
    schema: GROW_SCHEMA,
    schemaOrder: Object.keys(GROW_SCHEMA),
    targetCount: GROW_COUNT,
  };
}

// Returns a TO_MEET person. The suggestion's draft is written elsewhere.
export function parseGrowRow(row: AutumnRow): Result<PersonInput, SkippedRow> {
  const name = readText(row, "name");
  if (name === null) {
    return Err({ rowId: row.rowId, reason: "no_name" });
  }

  const role = readText(row, "role");
  const company = readText(row, "company");
  const actionUrl = readUrl(row, "action_url");
  const profileUrl = readUrl(row, "profile_url");
  const linkedinUrl = readUrl(row, "linkedin_url");
  const replyKind = readText(row, "reply_kind");

  const affiliations: AffiliationInput[] = [];
  if (company !== null) {
    affiliations.push({
      entityName: company,
      kind: "NOW",
      role,
      sourceUrl: profileUrl ?? linkedinUrl,
    });
  }

  return Ok(
    toPersonInput({
      identityKey: nameKey(name),
      name,
      kind: "TO_MEET",
      hop: 1,
      profileLinks: withoutNulls([profileUrl, linkedinUrl]),
      relation: readText(row, "why"),
      sharedContext: null,
      currentRole: role,
      sources: toSources([actionUrl, profileUrl]),
      suggestion: {
        action: readText(row, "action") ?? `Say hello to ${name}`,
        url: actionUrl,
        draftKind: replyKind?.toLowerCase() === "email" ? "email" : "comment",
        draft: "",
      },
      affiliations,
    }),
  );
}
