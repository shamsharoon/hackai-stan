import { createServerClient } from "@supabase/ssr";

import { findConnectionForViewer } from "@/features/agent/findConnectionForViewer";
import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import { DB_UTILS as SEARCH_DB } from "@/features/search/db/dbUtils";
import { findConnection } from "@/features/search/findConnection";
import { draftEachPath } from "@/features/search/pathDrafts";
import { creatorNameFromEmail } from "@/features/search/runSearch";

import { summarize, type Summary } from "./stats";

// Times the steps of one search inside this process, with the app's own
// functions and database. The server runs the same steps in the same order, so
// this shows where a search's server time goes.

const WARMUPS = 10;

export type PartsInput = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  cookies: { name: string; value: string }[];
  userId: string;
  email: string;
  mapId: string;
  bigMapId: string;
  bigMapUserId: string;
  queries: string[];
  runs: number;
};

async function timed(work: () => Promise<void>): Promise<number> {
  const startedAt = performance.now();
  await work();
  return performance.now() - startedAt;
}

export async function measureSearchParts(
  input: PartsInput,
): Promise<Record<string, Summary>> {
  const creatorName = creatorNameFromEmail(input.email);
  const firstQuery = input.queries[0] ?? "";

  const authCheck: number[] = [];
  const mapLoad: number[] = [];
  const bigMapLoad: number[] = [];
  const search: number[] = [];
  const save: number[] = [];
  const agentTool: number[] = [];

  for (let run = 0; run < WARMUPS + input.runs; run += 1) {
    const query = input.queries[run % input.queries.length] ?? firstQuery;

    // The same check src/proxy.ts and getViewer() each make once per request.
    const authMs = await timed(async () => {
      const supabase = createServerClient(
        input.supabaseUrl,
        input.supabaseAnonKey,
        { cookies: { getAll: () => input.cookies, setAll: () => undefined } },
      );
      const { data } = await supabase.auth.getClaims();
      if (data?.claims.sub !== input.userId) {
        throw new Error("The auth check did not return the signed-in user.");
      }
    });

    let loaded = await MAPS_DB.getMapForViewer(input.mapId, input.userId);
    const mapLoadMs = await timed(async () => {
      loaded = await MAPS_DB.getMapForViewer(input.mapId, input.userId);
    });
    if (loaded.err) {
      throw loaded.val;
    }
    const people = loaded.val.people;

    const bigMapLoadMs = await timed(async () => {
      const big = await MAPS_DB.getMapForViewer(
        input.bigMapId,
        input.bigMapUserId,
      );
      if (big.err) {
        throw big.val;
      }
    });

    let found = await findConnection({
      people,
      query,
      goal: "PARTNER",
      creatorName,
    });
    const searchMs = await timed(async () => {
      found = await findConnection({
        people,
        query,
        goal: "PARTNER",
        creatorName,
      });
      draftEachPath(
        { ...found, searchId: "", goal: "PARTNER", query },
        people,
        creatorName,
      );
    });

    const saveMs = await timed(async () => {
      const saved = await SEARCH_DB.saveSearch({
        mapId: input.mapId,
        userId: input.userId,
        goal: "PARTNER",
        query,
        target: found.target,
        outcome: found.outcome,
        paths: found.paths,
        draft: found.draft,
      });
      if (saved.err) {
        throw saved.val;
      }
    });

    const agentToolMs = await timed(async () => {
      const result = await findConnectionForViewer(
        { id: input.userId, email: input.email },
        { query },
      );
      if (result.err) {
        throw result.val;
      }
    });

    if (run >= WARMUPS) {
      authCheck.push(authMs);
      mapLoad.push(mapLoadMs);
      bigMapLoad.push(bigMapLoadMs);
      search.push(searchMs);
      save.push(saveMs);
      agentTool.push(agentToolMs);
    }
  }

  return {
    "search part: one auth check (runs twice per request)":
      summarize(authCheck),
    "search part: load the map, 29 people": summarize(mapLoad),
    "search part: load the map, 60 people": summarize(bigMapLoad),
    "search part: find and rank paths, write the asks": summarize(search),
    "search part: save the search row": summarize(save),
    "agent tool alone (find_connection, no model)": summarize(agentTool),
  };
}
