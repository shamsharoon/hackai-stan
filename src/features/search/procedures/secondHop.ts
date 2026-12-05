import { z } from "zod";

import { getAutumnClient } from "@/features/research/autumn/client";
import { startSecondHop } from "@/features/search/startSecondHop";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const secondHopProcedure = protectedProcedure
  .input(z.object({ searchId: z.string() }))
  .mutation(async ({ ctx, input }) => {
    const result = await startSecondHop(
      { viewerId: ctx.viewer.id, searchId: input.searchId },
      getAutumnClient(),
    );
    return unwrap(result);
  });
