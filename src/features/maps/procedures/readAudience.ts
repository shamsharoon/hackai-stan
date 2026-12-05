import {
  audienceInputSchema,
  audienceSourceFor,
  countAudience,
} from "@/features/maps/audience/source";
import { protectedProcedure, unwrap } from "@/server/api/trpc";

// Reads an audience without saving anything, so the form can show who is in it
// before a map is started.
export const readAudienceProcedure = protectedProcedure
  .input(audienceInputSchema)
  .mutation(async ({ input }) => {
    const source = audienceSourceFor(input);
    const members = unwrap(await source.load());
    return { name: source.name, counts: countAudience(members) };
  });
