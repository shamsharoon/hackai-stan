import { z } from "zod";

import { deleteMap } from "@/features/maps/deleteMap";
import { getAutumnClient } from "@/features/research/autumn/client";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const deleteMapProcedure = protectedProcedure
  .input(z.object({ mapId: z.string() }))
  .mutation(async ({ ctx, input }) => {
    const autumn = getAutumnClient();
    const result = await deleteMap(
      input.mapId,
      ctx.viewer.id,
      autumn.ok ? autumn.val : null,
    );
    return unwrap(result);
  });
