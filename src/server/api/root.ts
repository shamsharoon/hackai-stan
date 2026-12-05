import { authRouter } from "@/features/auth/router";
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
  mcpKeys: mcpKeysRouter,
});

export type AppRouter = typeof appRouter;
