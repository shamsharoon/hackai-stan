import { z } from "zod";

import { getAutumnClient } from "@/features/research/autumn/client";
import { getMapProgress } from "@/features/research/progress";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

// The progress screen polls this. Each call also moves the research forward.
export const progressProcedure = protectedProcedure
  .input(z.object({ mapId: z.string() }))
  .query(async ({ ctx, input }) => {
    const result = await getMapProgress(
      input.mapId,
      ctx.viewer.id,
      getAutumnClient(),
    );
    return unwrap(result);
  });
