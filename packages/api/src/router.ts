import { authRouter } from "./routers/authRouter.ts";
import { curvesRouter } from "./routers/curvesRouter.ts";
import { ordersRouter } from "./routers/ordersRouter.ts";
import { router } from "./trpc.ts";

export const appRouter = router({
  auth: authRouter,
  curves: curvesRouter,
  orders: ordersRouter,
});

export type AppRouter = typeof appRouter;
