import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { polishDraft } from "@/features/ai/polishDraft";
import type { Viewer } from "@/features/auth/types";
import { DB_UTILS as SEARCH_DB } from "@/features/search/db/dbUtils";
import { creatorNameFromEmail } from "@/features/search/runSearch";
import type { Draft } from "@/features/search/schema";
import { protectedProcedure, unwrap } from "@/server/api/trpc";
import { NotFoundError, type DBError } from "@/server/errors";

export type PolishResult =
  | { status: "polished"; draft: Draft }
  | { status: "not_connected" }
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
  if (search.userId !== viewer.id) {
    return Err(new NotFoundError("Search not found."));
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
