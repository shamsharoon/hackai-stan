import { createTRPCRouter, publicProcedure } from "@/server/api/trpc";

export const authRouter = createTRPCRouter({
  viewer: publicProcedure.query(({ ctx }) => ctx.viewer),
});
