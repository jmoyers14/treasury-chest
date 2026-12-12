import { initTRPC, TRPCError } from "@trpc/server";
import type { Context } from "./context.ts";
import { DomainError } from "./services/errors.ts";

const t = initTRPC.context<Context>().create({
  errorFormatter: ({ shape, error }) => ({
    ...shape,
    data: {
      ...shape.data,
      reason: error.cause instanceof DomainError ? error.cause.name : null,
    },
  }),
});

export const router = t.router;
export const publicProcedure = t.procedure;
export const createCallerFactory = t.createCallerFactory;

/** Requires a signed-in user and narrows `ctx.userId` to a string. */
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.userId) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx: { ...ctx, userId: ctx.userId } });
});
