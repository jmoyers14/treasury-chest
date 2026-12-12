import { authRouter } from "./routers/authRouter.ts";
import { curvesRouter } from "./routers/curvesRouter.ts";
import { router } from "./trpc.ts";

export const appRouter = router({
  auth: authRouter,
  curves: curvesRouter,
});

export type AppRouter = typeof appRouter;
