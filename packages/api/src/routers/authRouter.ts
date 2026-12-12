import { registerInput } from "@treasury-chest/common";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  EmailTakenError,
  InvalidCredentialsError,
} from "../services/errors.ts";
import { protectedProcedure, publicProcedure, router } from "../trpc.ts";

// Plain strings, not z.email(): a malformed email must get the same
// "Invalid email or password" as an unknown one, not a validation error.
const loginInput = z.object({
  email: z.string(),
  password: z.string(),
});

export const authRouter = router({
  register: publicProcedure
    .input(registerInput)
    .mutation(async ({ ctx, input }) => {
      try {
        const { user, token } = await ctx.services.authService.register(input);
        ctx.sessionCookie.set(token);
        return { email: user.email };
      } catch (error) {
        if (error instanceof EmailTakenError) {
          throw new TRPCError({
            code: "CONFLICT",
            message: error.message,
            cause: error,
          });
        }
        throw error;
      }
    }),

  login: publicProcedure.input(loginInput).mutation(async ({ ctx, input }) => {
    try {
      const { user, token } = await ctx.services.authService.login(input);
      ctx.sessionCookie.set(token);
      return { email: user.email };
    } catch (error) {
      if (error instanceof InvalidCredentialsError) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: error.message,
          cause: error,
        });
      }
      throw error;
    }
  }),

  // Public, so an expired session can still sign out cleanly.
  logout: publicProcedure.mutation(({ ctx }) => {
    ctx.sessionCookie.clear();
  }),

  me: protectedProcedure.query(({ ctx }) => {
    const user = ctx.services.authService.byId(ctx.userId);
    // resolveUserId only sets ctx.userId for a user that exists.
    if (!user) {
      throw new Error(`No user for a resolved user id: ${ctx.userId}`);
    }
    return { email: user.email };
  }),
});
