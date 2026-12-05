import { polishSearchProcedure } from "@/features/search/procedures/polish";
import { runSearchProcedure } from "@/features/search/procedures/run";
import { secondHopProcedure } from "@/features/search/procedures/secondHop";
import { createTRPCRouter } from "@/server/api/trpc";

export const searchRouter = createTRPCRouter({
  run: runSearchProcedure,
  polish: polishSearchProcedure,
  secondHop: secondHopProcedure,
});
