import { createMapProcedure } from "@/features/maps/procedures/create";
import { deleteMapProcedure } from "@/features/maps/procedures/delete";
import { getMapProcedure } from "@/features/maps/procedures/get";
import { listMapsProcedure } from "@/features/maps/procedures/list";
import { readAudienceProcedure } from "@/features/maps/procedures/readAudience";
import { createTRPCRouter } from "@/server/api/trpc";

export const mapsRouter = createTRPCRouter({
  list: listMapsProcedure,
  get: getMapProcedure,
  readAudience: readAudienceProcedure,
  create: createMapProcedure,
  delete: deleteMapProcedure,
});
