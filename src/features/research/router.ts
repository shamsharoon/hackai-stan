import { creditsProcedure } from "@/features/research/procedures/credits";
import { progressProcedure } from "@/features/research/procedures/progress";
import { createTRPCRouter } from "@/server/api/trpc";

export const researchRouter = createTRPCRouter({
  progress: progressProcedure,
  credits: creditsProcedure,
});
