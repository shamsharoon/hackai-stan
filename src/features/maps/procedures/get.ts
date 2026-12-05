import { z } from "zod";

import { DB_UTILS } from "@/features/maps/db/dbUtils";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const getMapProcedure = protectedProcedure
  .input(z.object({ mapId: z.string() }))
  .query(async ({ ctx, input }) => {
    const result = await DB_UTILS.getMapForViewer(input.mapId, ctx.viewer.id);
    return unwrap(result);
  });
