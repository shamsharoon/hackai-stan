import { env } from "@/env";
import { requestMagicLink } from "@/features/auth/requestMagicLink";
import { requestMagicLinkSchema } from "@/features/auth/types";
import { publicProcedure, unwrap } from "@/server/api/trpc";

// The address the emailed link points back to. APP_URL wins when it is set.
function originFor(headers: Headers): string {
  if (env.APP_URL !== undefined) {
    return env.APP_URL.replace(/\/+$/, "");
  }

  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  const protocol = headers.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host ?? "localhost:3000"}`;
}

export const requestMagicLinkProcedure = publicProcedure
  .input(requestMagicLinkSchema)
  .mutation(async ({ ctx, input }) => {
    const result = await requestMagicLink({
      email: input.email,
      origin: originFor(ctx.headers),
    });
    return unwrap(result);
  });
