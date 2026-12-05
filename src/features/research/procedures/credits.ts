import { getAutumnClient } from "@/features/research/autumn/client";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

// The Autumn account's balance, shown before a creator spends from it.
export const creditsProcedure = protectedProcedure.query(async () => {
  const autumn = unwrap(getAutumnClient());
  const credits = await autumn.getCredits();
  return unwrap(credits);
});
