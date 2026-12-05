import { DB_UTILS } from "@/features/maps/db/dbUtils";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

export const listMapsProcedure = protectedProcedure.query(async ({ ctx }) => {
  const result = await DB_UTILS.listMapsForViewer(ctx.viewer.id);
  return unwrap(result);
});
