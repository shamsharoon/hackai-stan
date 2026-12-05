import { DB_UTILS } from "@/features/mcp/db/dbUtils";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const listMcpKeysProcedure = protectedProcedure.query(
  async ({ ctx }) => {
    const result = await DB_UTILS.listKeysForUser(ctx.viewer.id);
    return unwrap(result);
  },
);
