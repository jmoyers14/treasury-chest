import fastifyCookie from "@fastify/cookie";
import {
  fastifyTRPCPlugin,
  type FastifyTRPCPluginOptions,
} from "@trpc/server/adapters/fastify";
import Fastify, { type FastifyInstance } from "fastify";
import type { DependencyContainer } from "tsyringe";
import { createContextFactory } from "./createContext.ts";
import { type AppRouter, appRouter } from "./router.ts";

export interface ServerOptions {
  container: DependencyContainer;
  isSecureCookie: boolean;
  logger: boolean;
}

/** Builds the HTTP server without listening, so tests can drive it with inject(). */
export const buildServer = async ({
  container,
  isSecureCookie,
  logger,
}: ServerOptions): Promise<FastifyInstance> => {
  const server = Fastify({ logger });

  await server.register(fastifyCookie);
  server.get("/health", () => "ok");

  const trpcOptions: FastifyTRPCPluginOptions<AppRouter>["trpcOptions"] = {
    router: appRouter,
    createContext: createContextFactory({ container, isSecureCookie }),
    onError: ({ path, error }) => {
      if (error.code === "INTERNAL_SERVER_ERROR") {
        server.log.error(
          { path, err: error.cause ?? error },
          "unhandled request error",
        );
      }
    },
  };
  await server.register(fastifyTRPCPlugin, { prefix: "/trpc", trpcOptions });

  return server;
};
