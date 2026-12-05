import { createTRPCRouter, publicProcedure } from "@/server/api/trpc";

// Signing in and out are server actions in ./actions.ts, because they set cookies.
export const authRouter = createTRPCRouter({
  // Null when signed out.
  viewer: publicProcedure.query(({ ctx }) => ctx.viewer),
});
