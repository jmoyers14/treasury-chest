import { z } from "zod";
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

  refresh: publicProcedure.mutation(({ ctx }) =>
    ctx.services.ingestionService.run(),
  ),
});
