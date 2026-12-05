import "server-only";

import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import { goalSchema, type PersonSource } from "@/features/maps/types";
import { creatorNameForUser } from "@/features/mcp/creatorName";
import { runSearch } from "@/features/search/runSearch";
import type { SearchOutcome, Target } from "@/features/search/schema";
import { NotFoundError, type DBError } from "@/server/errors";

export const FIND_CONNECTION_TOOL = {
  name: "find_connection",
  title: "Find a warm connection",
  description:
    "Find who in the creator's saved network can introduce them to a company, creator or shop. " +
    "Returns the paths ranked best first, each with the person to ask, the reason, the sources, " +
    "and a draft ask for the top path. Use it when the creator asks who can connect them with, " +
    "introduce them to, or get them in at someone or somewhere. Pass their question as the query.",
};

export const findConnectionToolInputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(1)
    .describe(
      'The question or the name to reach, such as "Who can connect me with someone at RBC?" or "Notion".',
    ),
  goal: goalSchema
    .default("PARTNER")
    .describe(
      "What the creator wants from the intro. PROMOTE: get a product promoted. " +
        "PARTNER: work together. RETAIL: get stocked by a shop. Shapes the draft ask.",
    ),
});
export type FindConnectionToolInput = z.infer<
  typeof findConnectionToolInputSchema
>;

export type FindConnectionToolPath = {
  rank: number;
  // The person tied to the target.
  person: string;
  // On a 2-hop path: the person the creator knows, who knows `person`.
  viaPerson: string | null;
  hops: 1 | 2;
  why: string;
  rankReason: string;
  sources: PersonSource[];
};

// The JSON an assistant gets back. Best path first.
export type FindConnectionToolOutput = {
  map: string;
  query: string;
  goal: FindConnectionToolInput["goal"];
  target: Target;
  outcome: SearchOutcome;
  paths: FindConnectionToolPath[];
  // The ask to the first person on the top path. Null when no path was found.
  draft: { subject: string; body: string } | null;
};

export async function runFindConnectionTool(
  userId: string,
  input: FindConnectionToolInput,
): Promise<Result<FindConnectionToolOutput, DBError | NotFoundError>> {
  const creatorName = await creatorNameForUser(userId);

  const ran = await runSearch({
    viewerId: userId,
    creatorName,
    mapId: null,
    query: input.query,
    goal: input.goal,
  });
  if (ran.err) {
    return Err(ran.val);
  }
  const search = ran.val.search;

  const maps = await MAPS_DB.listMapsForViewer(userId);
  if (maps.err) {
    return Err(maps.val);
  }
  let mapName: string | null = null;
  for (const map of maps.val) {
    if (map.id === search.mapId) {
      mapName = map.name;
    }
  }
  if (mapName === null) {
    return Err(new NotFoundError("Map not found."));
  }

  const paths: FindConnectionToolPath[] = [];
  for (const path of search.paths) {
    paths.push({
      rank: paths.length + 1,
      person: path.personName,
      viaPerson: path.viaPersonName,
      hops: path.hop,
      why: path.why,
      rankReason: path.rankReason,
      sources: path.sources,
    });
  }

  let draft: FindConnectionToolOutput["draft"] = null;
  if (search.draft !== null) {
    draft = { subject: search.draft.subject, body: search.draft.body };
  }

  return Ok({
    map: mapName,
    query: search.query,
    goal: search.goal,
    target: search.target,
    outcome: search.outcome,
    paths,
    draft,
  });
}
