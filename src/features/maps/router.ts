import { getMapProcedure } from "@/features/maps/procedures/get";
import { listMapsProcedure } from "@/features/maps/procedures/list";
import { createTRPCRouter } from "@/server/api/trpc";

export const mapsRouter = createTRPCRouter({
  list: listMapsProcedure,
  get: getMapProcedure,
});
