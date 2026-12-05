import { z } from "zod";

import {
  audienceInputSchema,
  audienceSourceFor,
} from "@/features/maps/audience/source";
import { MAX_LINKS, toLink } from "@/features/maps/links";
import { getAutumnClient } from "@/features/research/autumn/client";
import { startMap } from "@/features/research/startMap";
import { protectedProcedure, toTRPCError, unwrap } from "@/server/api/trpc";
import { InputError } from "@/server/errors";

const createMapInputSchema = z.object({
  links: z.array(z.string().max(500)).max(MAX_LINKS),
  audience: audienceInputSchema.nullable(),
});

export const createMapProcedure = protectedProcedure
  .input(createMapInputSchema)
  .mutation(async ({ ctx, input }) => {
    const links: string[] = [];
    for (const text of input.links) {
      const link = toLink(text);
      if (link === null) {
        throw toTRPCError(new InputError(text, `Not a link: ${text}`));
      }
      links.push(link);
    }

    const autumn = unwrap(getAutumnClient());
    const result = await startMap(
      {
        ownerId: ctx.viewer.id,
        links,
        audience:
          input.audience === null ? null : audienceSourceFor(input.audience),
      },
      autumn,
    );
    return unwrap(result);
  });
