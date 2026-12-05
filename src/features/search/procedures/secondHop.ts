import { z } from "zod";

import { getAutumnClient } from "@/features/research/autumn/client";
import { startSecondHop } from "@/features/search/startSecondHop";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

// The no-path panel calls this when it opens and again when its run ends. Only
// the web page does: a second hop costs credits and needs someone watching, so
// the MCP tool and the agent never start one.
export const secondHopProcedure = protectedProcedure
  .input(z.object({ searchId: z.string() }))
  .mutation(async ({ ctx, input }) => {
    const result = await startSecondHop(
      { viewerId: ctx.viewer.id, searchId: input.searchId },
      getAutumnClient(),
    );
    return unwrap(result);
  });
