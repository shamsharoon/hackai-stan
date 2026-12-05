import { Err, Ok, type Result } from "ts-results";

import type { Viewer } from "@/features/auth/types";
import { draftEachPath } from "@/features/search/pathDrafts";
import { creatorNameFromEmail, runSearch } from "@/features/search/runSearch";
import {
  findConnectionInputSchema,
  type Draft,
  type FindConnectionInput,
  type SearchResult,
} from "@/features/search/schema";
import { protectedProcedure, unwrap } from "@/server/api/trpc";
import type { DBError, NotFoundError } from "@/server/errors";

export type PageSearch = {
  search: SearchResult;
  draftsByPersonId: Record<string, Draft>;
};

async function searchForPage(
  viewer: Viewer,
  input: FindConnectionInput,
): Promise<Result<PageSearch, DBError | NotFoundError>> {
  const creatorName = creatorNameFromEmail(viewer.email);
  const ran = await runSearch({
    viewerId: viewer.id,
    creatorName,
    mapId: input.mapId,
    query: input.query,
    goal: input.goal,
  });
  if (ran.err) {
    return Err(ran.val);
  }

  const { search, people } = ran.val;
  return Ok({
    search,
    draftsByPersonId: draftEachPath(search, people, creatorName),
  });
}

export const runSearchProcedure = protectedProcedure
  .input(findConnectionInputSchema)
  .mutation(async ({ ctx, input }) => {
    const result = await searchForPage(ctx.viewer, input);
    return unwrap(result);
  });
