import { agentRouter } from "@/features/agent/router";
import { authRouter } from "@/features/auth/router";
import { growRouter } from "@/features/grow/router";
import { mapsRouter } from "@/features/maps/router";
import { mcpKeysRouter } from "@/features/mcp/router";
import { researchRouter } from "@/features/research/router";
import { searchRouter } from "@/features/search/router";
import { createTRPCRouter } from "@/server/api/trpc";

// One router per feature. Add procedures in src/features/<feature>/router.ts,
// never here.
export const appRouter = createTRPCRouter({
  auth: authRouter,
  maps: mapsRouter,
  research: researchRouter,
  search: searchRouter,
  grow: growRouter,
  mcpKeys: mcpKeysRouter,
  agent: agentRouter,
});

export type AppRouter = typeof appRouter;
