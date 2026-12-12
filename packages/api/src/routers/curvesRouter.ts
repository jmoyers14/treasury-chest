import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { TreasuryUnavailableError } from "../services/errors.ts";
import { publicProcedure, router } from "../trpc.ts";

export const curvesRouter = router({
  latest: publicProcedure.query(({ ctx }) =>
    ctx.services.curveService.latest(),
  ),

  onOrBefore: publicProcedure
    .input(z.object({ date: z.iso.date() }))
    .query(({ ctx, input }) =>
      ctx.services.curveService.onOrBefore(input.date),
    ),

  refresh: publicProcedure.mutation(async ({ ctx }) => {
    try {
      return await ctx.services.ingestionService.run();
    } catch (error) {
      if (error instanceof TreasuryUnavailableError) {
        throw new TRPCError({
          code: "BAD_GATEWAY",
          message: error.message,
          cause: error,
        });
      }
      throw error;
    }
  }),
});
