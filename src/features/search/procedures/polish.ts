import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { polishDraft } from "@/features/ai/polishDraft";
import type { Viewer } from "@/features/auth/types";
import { DB_UTILS as MAPS_DB } from "@/features/maps/db/dbUtils";
import { DB_UTILS as SEARCH_DB } from "@/features/search/db/dbUtils";
import { findRewriteProblem } from "@/features/search/rewriteCheck";
import { creatorNameFromEmail } from "@/features/search/runSearch";
import type { Draft } from "@/features/search/schema";
import { protectedProcedure, unwrap } from "@/server/api/trpc";
import type { DBError, NotFoundError } from "@/server/errors";

// The page keeps the template ask unless the status is "polished".
export type PolishResult =
  | { status: "polished"; draft: Draft }
  | { status: "not_connected" }
  // The model was slow, its rewrite broke a rule, or the search has no path.
  | { status: "kept_template" };

async function polishSavedSearch(
  viewer: Viewer,
  searchId: string,
): Promise<Result<PolishResult, DBError | NotFoundError>> {
  const saved = await SEARCH_DB.getSearch(searchId);
  if (saved.err) {
    return Err(saved.val);
  }
  const search = saved.val;

  // Only someone who may read the map may rewrite an ask on it.
  const map = await MAPS_DB.getMapForViewer(search.mapId, viewer.id);
  if (map.err) {
    return Err(map.val);
  }

  const topPath = search.paths[0];
  if (topPath === undefined || search.draft === null) {
    return Ok({ status: "kept_template" });
  }

  const polished = await polishDraft({
    draft: search.draft,
    path: topPath,
    goal: search.goal,
    creatorName: creatorNameFromEmail(viewer.email),
  });
  if (polished.err) {
    if (polished.val.code === "NOT_CONNECTED") {
      return Ok({ status: "not_connected" });
    }
    console.warn("[search.polish] kept the template:", polished.val.message);
    return Ok({ status: "kept_template" });
  }

  // polishDraft checks length and the target's name. The model has also
  // answered "Hi [PERSON_NAME]," for "Hi Priya,", which that lets through.
  const problem = findRewriteProblem(polished.val, search.draft.toName);
  if (problem !== null) {
    console.warn("[search.polish] kept the template:", problem);
    return Ok({ status: "kept_template" });
  }

  const draft: Draft = {
    ...search.draft,
    subject: polished.val.subject,
    body: polished.val.body,
  };
  const updated = await SEARCH_DB.updateDraft(searchId, draft);
  if (updated.err) {
    return Err(updated.val);
  }

  return Ok({ status: "polished", draft });
}

export const polishSearchProcedure = protectedProcedure
  .input(z.object({ searchId: z.string().min(1) }))
  .mutation(async ({ ctx, input }) => {
    const result = await polishSavedSearch(ctx.viewer, input.searchId);
    return unwrap(result);
  });
