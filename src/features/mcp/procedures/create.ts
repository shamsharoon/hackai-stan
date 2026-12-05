import { createKey } from "@/features/mcp/keys";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const createMcpKeyProcedure = protectedProcedure.mutation(
  async ({ ctx }) => {
    const result = await createKey(ctx.viewer.id);
    return unwrap(result);
  },
);
