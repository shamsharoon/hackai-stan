import { z } from "zod";

import { startGrow } from "@/features/grow/startGrow";
import { getAutumnClient } from "@/features/research/autumn/client";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const startGrowProcedure = protectedProcedure
  .input(z.object({ searchId: z.string() }))
  .mutation(async ({ ctx, input }) => {
    const result = await startGrow(
      { viewerId: ctx.viewer.id, searchId: input.searchId },
      getAutumnClient(),
    );
    return unwrap(result);
  });
