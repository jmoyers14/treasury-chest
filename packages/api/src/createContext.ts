import type { CreateFastifyContextOptions } from "@trpc/server/adapters/fastify";
import type { FastifyRequest } from "fastify";
import type { DependencyContainer } from "tsyringe";
import type { Context, Services } from "./context.ts";
import type { CurveService } from "./services/CurveService/CurveService.ts";
import type { IngestionService } from "./services/IngestionService/IngestionService.ts";
import {
  CURVE_SERVICE_TOKEN,
  INGESTION_SERVICE_TOKEN,
  USER_SERVICE_TOKEN,
} from "./services/tokens.ts";
import type { UserService } from "./services/UserService/UserService.ts";

export interface ContextOptions {
  container: DependencyContainer;
  demoUserId: string;
}

/** Everything a procedure may call, resolved once per process. */
export const servicesFrom = (container: DependencyContainer): Services => ({
  userService: container.resolve<UserService>(USER_SERVICE_TOKEN),
  curveService: container.resolve<CurveService>(CURVE_SERVICE_TOKEN),
  ingestionService: container.resolve<IngestionService>(
    INGESTION_SERVICE_TOKEN,
  ),
});

/** Lives apart from the Context type so only the server entry imports the container. */
export const createContextFactory = ({
  container,
  demoUserId,
}: ContextOptions) => {
  const services = servicesFrom(container);

  // The one place a request becomes a user. v1 runs everyone as the demo
  // user; the login chunk replaces only this function.
  const resolveUserId = (_req: FastifyRequest): string | null => demoUserId;

  return ({ req }: CreateFastifyContextOptions): Context => ({
    userId: resolveUserId(req),
    services,
  });
};
