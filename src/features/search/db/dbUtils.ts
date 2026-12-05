import { Err, Ok, type Result } from "ts-results";
import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import type { Goal } from "@/features/maps/types";
import {
  draftSchema,
  pathSchema,
  searchOutcomeSchema,
  targetSchema,
  type Draft,
  type Path,
  type SearchOutcome,
  type SearchResult,
  type Target,
} from "@/features/search/schema";
import { db } from "@/server/db/client";
import { DBError, NotFoundError } from "@/server/errors";

export type SaveSearchInput = {
  mapId: string;
  userId: string | null;
  goal: Goal;
  query: string;
  target: Target;
  outcome: SearchOutcome;
  paths: Path[];
  draft: Draft | null;
};

export type SavedSearch = SearchResult & { mapId: string };

const savedColumnsSchema = z.object({
  target: targetSchema,
  outcome: searchOutcomeSchema,
  paths: z.array(pathSchema),
  draft: draftSchema.nullable(),
});

export const DB_UTILS = {
  async saveSearch(
    input: SaveSearchInput,
  ): Promise<Result<{ searchId: string }, DBError>> {
    try {
      const row = await db.search.create({
        data: {
          mapId: input.mapId,
          userId: input.userId,
          goal: input.goal,
          query: input.query,
          target: input.target,
          outcome: input.outcome,
          paths: input.paths,
          draft: input.draft ?? Prisma.DbNull,
        },
        select: { id: true },
      });
      return Ok({ searchId: row.id });
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async getSearch(
    searchId: string,
  ): Promise<
    Result<
      SavedSearch & { userId: string | null; creditsUsed: number },
      DBError | NotFoundError
    >
  > {
    try {
      const row = await db.search.findUnique({ where: { id: searchId } });
      if (row === null) {
        return Err(new NotFoundError("Search not found."));
      }
      if (row.outcome === null) {
        return Err(new NotFoundError("That search has not finished yet."));
      }

      const saved = savedColumnsSchema.safeParse({
        target: row.target,
        outcome: row.outcome,
        paths: row.paths,
        draft: row.draft,
      });
      if (!saved.success) {
        return Err(new DBError(saved.error));
      }

      return Ok({
        searchId: row.id,
        mapId: row.mapId,
        userId: row.userId,
        goal: row.goal,
        query: row.query,
        creditsUsed: row.creditsUsed,
        ...saved.data,
      });
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },

  async updateDraft(
    searchId: string,
    draft: Draft,
  ): Promise<Result<void, DBError>> {
    try {
      await db.search.update({ where: { id: searchId }, data: { draft } });
      return Ok.EMPTY;
    } catch (cause) {
      return Err(new DBError(cause));
    }
  },
};
