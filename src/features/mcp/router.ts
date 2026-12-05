import { createMcpKeyProcedure } from "@/features/mcp/procedures/create";
import { listMcpKeysProcedure } from "@/features/mcp/procedures/list";
import { revokeMcpKeyProcedure } from "@/features/mcp/procedures/revoke";
import { createTRPCRouter } from "@/server/api/trpc";

export const mcpKeysRouter = createTRPCRouter({
  create: createMcpKeyProcedure,
  list: listMcpKeysProcedure,
  revoke: revokeMcpKeyProcedure,
});
