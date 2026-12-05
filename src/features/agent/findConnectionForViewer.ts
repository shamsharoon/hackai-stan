import "server-only";

import { Err, Ok, type Result } from "ts-results";

import type {
  ConnectionPath,
  ConnectionResult,
  FindConnectionToolInput,
} from "@/features/agent/connectionResult";
import type { Viewer } from "@/features/auth/types";
import type { Goal } from "@/features/maps/types";
import { creatorNameFromEmail, runSearch } from "@/features/search/runSearch";
import type { DBError, NotFoundError } from "@/server/errors";

const DEFAULT_GOAL: Goal = "PARTNER";

// The model reads every path it is given, so it gets the best few.
const MAX_PATHS = 5;

function buildMapUrl(mapId: string, query: string, goal: Goal): string {
  const params = new URLSearchParams({ q: query, goal });
  return `/maps/${encodeURIComponent(mapId)}?${params.toString()}`;
}

// What the agent's find_connection tool does. It runs the same search as the
// map page, on the viewer's newest ready map or the demo map, and keeps only
// what the chat shows.
export async function findConnectionForViewer(
  viewer: Viewer,
  input: FindConnectionToolInput,
): Promise<Result<ConnectionResult, DBError | NotFoundError>> {
  const goal = input.goal ?? DEFAULT_GOAL;

  const result = await runSearch({
    viewerId: viewer.id,
    creatorName: creatorNameFromEmail(viewer.email),
    mapId: null,
    query: input.query,
    goal,
  });
  if (result.err) {
    return Err(result.val);
  }
  const search = result.val.search;

  const paths: ConnectionPath[] = [];
  for (const path of search.paths.slice(0, MAX_PATHS)) {
    paths.push({
      person: path.personName,
      via: path.viaPersonName,
      hop: path.hop,
      why: path.why,
      rankReason: path.rankReason,
      sources: path.sources,
    });
  }

  let draft: ConnectionResult["draft"] = null;
  if (search.draft !== null) {
    draft = {
      toName: search.draft.toName,
      subject: search.draft.subject,
      body: search.draft.body,
    };
  }

  return Ok({
    query: search.query,
    goal: search.goal,
    target: search.target,
    outcome: search.outcome,
    paths,
    draft,
    mapUrl: buildMapUrl(search.mapId, search.query, search.goal),
  });
}
