import type { UserService } from "./services/UserService/UserService.ts";

/** What every procedure sees. `userId` is null when no one is signed in. */
export interface Context {
  userId: string | null;
  services: {
    userService: UserService;
  };
}
