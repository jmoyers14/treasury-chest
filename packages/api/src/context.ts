import type { CurveService } from "./services/CurveService/CurveService.ts";
import type { IngestionService } from "./services/IngestionService/IngestionService.ts";
import type { UserService } from "./services/UserService/UserService.ts";

export interface Services {
  userService: UserService;
  curveService: CurveService;
  ingestionService: IngestionService;
}

/** What every procedure sees. `userId` is null when no one is signed in. */
export interface Context {
  userId: string | null;
  services: Services;
}
