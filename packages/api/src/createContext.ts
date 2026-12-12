import type { CreateFastifyContextOptions } from "@trpc/server/adapters/fastify";
import type { FastifyRequest } from "fastify";
import type { DependencyContainer } from "tsyringe";
import type { Context } from "./context.ts";
import { USER_SERVICE_TOKEN } from "./services/tokens.ts";
import type { UserService } from "./services/UserService/UserService.ts";

export interface ContextOptions {
  container: DependencyContainer;
  demoUserId: string;
}

/** Lives apart from the Context type so only the server entry imports the container. */
export const createContextFactory = ({
  container,
  demoUserId,
}: ContextOptions) => {
  const services = {
    userService: container.resolve<UserService>(USER_SERVICE_TOKEN),
  };

  // The one place a request becomes a user. v1 runs everyone as the demo
  // user; the login chunk replaces only this function.
  const resolveUserId = (_req: FastifyRequest): string | null => demoUserId;

  return ({ req }: CreateFastifyContextOptions): Context => ({
    userId: resolveUserId(req),
    services,
  });
};
