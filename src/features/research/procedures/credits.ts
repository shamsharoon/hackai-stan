import { getAutumnClient } from "@/features/research/autumn/client";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const creditsProcedure = protectedProcedure.query(async () => {
  const autumn = unwrap(getAutumnClient());
  const credits = await autumn.getCredits();
  return unwrap(credits);
});
