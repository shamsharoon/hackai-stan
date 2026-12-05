import { startGrowProcedure } from "@/features/grow/procedures/start";
import { growSuggestionsProcedure } from "@/features/grow/procedures/suggestions";
import { createTRPCRouter } from "@/server/api/trpc";

export const growRouter = createTRPCRouter({
  start: startGrowProcedure,
  suggestions: growSuggestionsProcedure,
});
