import type { CurveService } from "./services/CurveService/CurveService.ts";
import type { IngestionService } from "./services/IngestionService/IngestionService.ts";
import type { SessionService } from "./services/SessionService/SessionService.ts";
import type { UserService } from "./services/UserService/UserService.ts";

/** Writes the auth cookie on the response, so routers never touch Fastify. */
export interface SessionCookie {
  set(token: string): void;
  clear(): void;
}

export interface Services {
  userService: UserService;
  sessionService: SessionService;
  curveService: CurveService;
  ingestionService: IngestionService;
}

/** What every procedure sees. `userId` is null when no one is signed in. */
export interface Context {
  userId: string | null;
  sessionCookie: SessionCookie;
  services: Services;
}
