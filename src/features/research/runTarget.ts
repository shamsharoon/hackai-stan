import { Err, Ok, type Result } from "ts-results";

import type { ResearchRun } from "@/features/research/types";
import { DB_UTILS as SEARCH_DB } from "@/features/search/db/dbUtils";
import type { Target } from "@/features/search/schema";
import { DBError } from "@/server/errors";

export async function findRunTarget(
  run: ResearchRun,
): Promise<Result<Target | null, DBError>> {
  if (run.searchId === null) {
    return Ok(null);
  }

  const search = await SEARCH_DB.getSearch(run.searchId);
  if (search.err) {
    if (search.val instanceof DBError) {
      return Err(search.val);
    }
    return Ok(null);
  }
  return Ok(search.val.target);
}
