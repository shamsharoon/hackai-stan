import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { Result } from "ts-results";
import { z, ZodError } from "zod";

import { getViewer } from "@/features/auth/session";
import { AppError, NotConnectedError, UnauthorizedError } from "@/server/errors";

export async function createTRPCContext(opts: { headers: Headers }) {
  const viewer = await getViewer();
  if (viewer.err) {
    throw toTRPCError(viewer.val);
  }

  return { headers: opts.headers, viewer: viewer.val };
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

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.viewer === null) {
    throw toTRPCError(new UnauthorizedError());
  }

  return next({ ctx: { ...ctx, viewer: ctx.viewer } });
});

function trpcCodeForStatus(status: number): TRPCError["code"] {
  if (status === 400) return "BAD_REQUEST";
  if (status === 401) return "UNAUTHORIZED";
  if (status === 404) return "NOT_FOUND";
  if (status === 501) return "NOT_IMPLEMENTED";
  if (status === 503) return "SERVICE_UNAVAILABLE";
  return "INTERNAL_SERVER_ERROR";
}

export function toTRPCError(error: AppError): TRPCError {
  return new TRPCError({
    code: trpcCodeForStatus(error.status),
    message: error.message,
    cause: error,
  });
}

// The one place a Result becomes a thrown tRPC error. Procedures end with
// `return unwrap(result)` so the client gets the safe message and nothing else.
export function unwrap<T>(result: Result<T, AppError>): T {
  if (result.err) {
    throw toTRPCError(result.val);
  }

  return result.val;
}
