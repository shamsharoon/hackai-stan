import { initTRPC } from "@trpc/server";
import superjson from "superjson";
import type { Result } from "ts-results";
import { z, ZodError } from "zod";

import { getViewer } from "@/features/auth/viewer";
import {
  AppError,
  NotConnectedError,
  toTRPCError,
  UnauthorizedError,
} from "@/server/errors";

export { toTRPCError };

export async function createTRPCContext(opts: { headers: Headers }) {
  const viewer = await getViewer();
  return { headers: opts.headers, viewer };
}

const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    const cause = error.cause;
    return {
      ...shape,
      data: {
        ...shape.data,
        // Lets the client tell "Autumn not connected" from other failures.
        appCode: cause instanceof AppError ? cause.code : null,
        service: cause instanceof NotConnectedError ? cause.service : null,
        zodError: cause instanceof ZodError ? z.flattenError(cause) : null,
      },
    };
  },
});

export const createCallerFactory = t.createCallerFactory;
export const createTRPCRouter = t.router;

export const publicProcedure = t.procedure;

// ctx.viewer is { id, email } here, never null.
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.viewer === null) {
    throw toTRPCError(new UnauthorizedError());
  }

  return next({ ctx: { ...ctx, viewer: ctx.viewer } });
});

// Procedures end with `return unwrap(result)`. A failed Result becomes a thrown
// tRPC error with the safe message.
export function unwrap<T>(result: Result<T, AppError>): T {
  if (result.err) {
    throw toTRPCError(result.val);
  }

  return result.val;
}
