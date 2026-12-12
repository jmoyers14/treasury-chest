import { placeOrderInput } from "@treasury-chest/common";
import { type TRPC_ERROR_CODE_KEY, TRPCError } from "@trpc/server";
import {
  IdempotencyMismatchError,
  StaleQuoteError,
  StaleRatesError,
  TermUnavailableError,
} from "../services/errors.ts";
import { protectedProcedure, router } from "../trpc.ts";

/** The tRPC code for an order rule the service enforces, or null for anything else. */
const codeFor = (error: unknown): TRPC_ERROR_CODE_KEY | null => {
  if (error instanceof StaleQuoteError) {
    return "CONFLICT";
  }
  if (error instanceof StaleRatesError) {
    return "PRECONDITION_FAILED";
  }
  if (error instanceof TermUnavailableError) {
    return "UNPROCESSABLE_CONTENT";
  }
  if (error instanceof IdempotencyMismatchError) {
    return "BAD_REQUEST";
  }
  return null;
};

export const ordersRouter = router({
  place: protectedProcedure
    .input(placeOrderInput)
    .mutation(({ ctx, input }) => {
      try {
        return ctx.services.orderService.place(ctx.userId, input);
      } catch (error) {
        const code = codeFor(error);
        if (code && error instanceof Error) {
          throw new TRPCError({ code, message: error.message, cause: error });
        }
        throw error;
      }
    }),

  list: protectedProcedure.query(({ ctx }) =>
    ctx.services.orderService.list(ctx.userId),
  ),
});
