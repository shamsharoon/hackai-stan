import { z } from "zod";

import { startGrow } from "@/features/grow/startGrow";
import { getAutumnClient } from "@/features/research/autumn/client";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

// Grow your network calls this once a search has no path and no second hop
// found one. Like the second hop, only the web page starts it.
export const startGrowProcedure = protectedProcedure
  .input(z.object({ searchId: z.string() }))
  .mutation(async ({ ctx, input }) => {
    const result = await startGrow(
      { viewerId: ctx.viewer.id, searchId: input.searchId },
      getAutumnClient(),
    );
    return unwrap(result);
  });
