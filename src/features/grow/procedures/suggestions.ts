import { z } from "zod";

import { getGrowSuggestions } from "@/features/grow/suggestions";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const growSuggestionsProcedure = protectedProcedure
  .input(z.object({ mapId: z.string(), searchId: z.string().nullable() }))
  .query(async ({ ctx, input }) => {
    const result = await getGrowSuggestions({
      viewerId: ctx.viewer.id,
      mapId: input.mapId,
      searchId: input.searchId,
    });
    return unwrap(result);
  });
