import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../trpc.ts";

export const authRouter = router({
  me: protectedProcedure.query(({ ctx }) => {
    const user = ctx.services.userService.byId(ctx.userId);
    if (!user) {
      throw new TRPCError({ code: "UNAUTHORIZED" });
    }
    return { email: user.email };
  }),
});
