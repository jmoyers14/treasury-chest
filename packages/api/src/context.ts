import type { SessionService } from "./services/SessionService/SessionService.ts";
import type { UserService } from "./services/UserService/UserService.ts";

/** Writes the auth cookie on the response, so routers never touch Fastify. */
export interface SessionCookie {
  set(token: string): void;
  clear(): void;
}

/** What every procedure sees. `userId` is null when no one is signed in. */
export interface Context {
  userId: string | null;
  sessionCookie: SessionCookie;
  services: {
    userService: UserService;
    sessionService: SessionService;
  };
}
