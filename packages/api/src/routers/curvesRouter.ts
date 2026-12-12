import { z } from "zod";
import { publicProcedure, router } from "../trpc.ts";

export const curvesRouter = router({
  latest: publicProcedure.query(({ ctx }) =>
    ctx.services.curveService.latest(),
  ),

  // Caller: the web's overlays ("1 month ago", "1 year ago"), which arrive in
  // the polish chunk. Nothing calls it yet.
  onOrBefore: publicProcedure
    .input(z.object({ date: z.iso.date() }))
    .query(({ ctx, input }) =>
      ctx.services.curveService.onOrBefore(input.date),
    ),

  // Caller: the chart's Retry button, which arrives with the chart chunk.
  // Nothing calls it yet.
  refresh: publicProcedure.mutation(({ ctx }) =>
    ctx.services.ingestionService.run(),
  ),
});
