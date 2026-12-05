import { endSession } from "@/features/auth/session";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const signOutProcedure = protectedProcedure.mutation(async () => {
  const result = await endSession();
  unwrap(result);
});
