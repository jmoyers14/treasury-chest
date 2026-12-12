import type { AuthService } from "./services/AuthService/AuthService.ts";
import type { CurveService } from "./services/CurveService/CurveService.ts";
import type { IngestionService } from "./services/IngestionService/IngestionService.ts";
import type { OrderService } from "./services/OrderService/OrderService.ts";

/** Writes the auth cookie on the response, so routers never touch Fastify. */
export interface SessionCookie {
  set(token: string): void;
  clear(): void;
}

export interface Services {
  authService: AuthService;
  curveService: CurveService;
  ingestionService: IngestionService;
  orderService: OrderService;
}

/** What every procedure sees. `userId` is null when no one is signed in. */
export interface Context {
  userId: string | null;
  sessionCookie: SessionCookie;
  services: Services;
}
