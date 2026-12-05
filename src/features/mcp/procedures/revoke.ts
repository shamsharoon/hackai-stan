import { z } from "zod";

import { DB_UTILS } from "@/features/mcp/db/dbUtils";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const revokeMcpKeyProcedure = protectedProcedure
  .input(z.object({ keyId: z.string().min(1) }))
  .mutation(async ({ ctx, input }) => {
    const result = await DB_UTILS.revokeKey(input.keyId, ctx.viewer.id);
    return unwrap(result);
  });
