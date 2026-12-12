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
  /** Defaults to `SESSION_COOKIE_NAME`. */
  sessionCookieName?: string;
}

/** Builds the HTTP server without listening, so tests can drive it with inject(). */
export const buildServer = async ({
  container,
  isSecureCookie,
  logger,
  sessionCookieName,
}: ServerOptions): Promise<FastifyInstance> => {
  const server = Fastify({ logger });

  await server.register(fastifyCookie);
  server.get("/health", () => "ok");

  const trpcOptions: FastifyTRPCPluginOptions<AppRouter>["trpcOptions"] = {
    router: appRouter,
    createContext: createContextFactory({
      container,
      isSecureCookie,
      sessionCookieName,
    }),
    // Client errors (bad input, a stale quote, no session) are expected and
    // go unlogged. A Treasury outage is logged once here: ingestion leaves
    // logging to its callers, and curves.refresh only returns the error.
    onError: ({ path, error }) => {
      if (error.code === "INTERNAL_SERVER_ERROR") {
        server.log.error(
          { path, err: error.cause ?? error },
          "unhandled request error",
        );
        return;
      }
      if (error.code === "BAD_GATEWAY") {
        server.log.warn(
          { path, err: error.cause ?? error },
          "couldn't reach the US Treasury feed",
        );
      }
    },
  };
  await server.register(fastifyTRPCPlugin, { prefix: "/trpc", trpcOptions });

  return server;
};
