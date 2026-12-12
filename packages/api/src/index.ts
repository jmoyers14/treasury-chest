import { buildContainer } from "./container.ts";
import {
  fastifyTRPCPlugin,
  type FastifyTRPCPluginOptions,
} from "@trpc/server/adapters/fastify";
import Fastify from "fastify";
import { serverConfigFor } from "./config.ts";
import { createContextFactory } from "./createContext.ts";
import { type AppRouter, appRouter } from "./router.ts";
import type { IngestionService } from "./services/IngestionService/IngestionService.ts";
import {
  INGESTION_SERVICE_TOKEN,
  USER_SERVICE_TOKEN,
} from "./services/tokens.ts";
import type { UserService } from "./services/UserService/UserService.ts";

const main = async (): Promise<void> => {
  const { databasePath, port } = serverConfigFor(process.env);
  const container = buildContainer({ databasePath });
  const demoUser = container
    .resolve<UserService>(USER_SERVICE_TOKEN)
    .ensureDemoUser();

  const server = Fastify({ logger: true });
  server.log.info({ databasePath }, "database opened");

  server.get("/health", () => "ok");

  const trpcOptions: FastifyTRPCPluginOptions<AppRouter>["trpcOptions"] = {
    router: appRouter,
    createContext: createContextFactory({ container, demoUserId: demoUser.id }),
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

  await server.listen({ port, host: "127.0.0.1" });

  // In the background, after listen: the server serves what is stored while
  // Treasury is fetched, and a failed fetch is logged, never fatal. Retry
  // (curves.refresh) runs it again.
  container
    .resolve<IngestionService>(INGESTION_SERVICE_TOKEN)
    .run()
    .then(
      (summary) => server.log.info(summary, "ingestion finished"),
      (error: unknown) => server.log.error({ err: error }, "ingestion failed"),
    );
};

main().catch((error: unknown) => {
  console.error("API failed to start:", error);
  process.exit(1);
});
