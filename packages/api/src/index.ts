import { buildContainer } from "./container.ts";
import { randomBytes } from "node:crypto";
import { serverConfigFor } from "./config.ts";
import type { IngestionService } from "./services/IngestionService/IngestionService.ts";
import { buildServer } from "./server.ts";
import {
  AUTH_SERVICE_TOKEN,
  INGESTION_SERVICE_TOKEN,
} from "./services/tokens.ts";
import type { AuthService } from "./services/AuthService/AuthService.ts";

const main = async (): Promise<void> => {
  const { databasePath, port, jwtSecret, isProduction, sessionCookieName } =
    serverConfigFor(process.env);
  const sessionSecret = jwtSecret ?? randomBytes(32).toString("base64");
  const container = buildContainer({ databasePath, sessionSecret });
  // So demo@modernfi.test / chest-ledger-4417 can always sign in.
  container.resolve<AuthService>(AUTH_SERVICE_TOKEN).ensureDemoUser();

  const server = await buildServer({
    container,
    isSecureCookie: isProduction,
    logger: true,
    sessionCookieName,
  });
  server.log.info({ databasePath }, "database opened");
  if (!jwtSecret) {
    server.log.warn(
      "JWT_SECRET is not set: using a random secret, so sessions reset when the server restarts",
    );
  }

  await server.listen({ port, host: "127.0.0.1" });

  // In the background, after listen: the server serves what is stored while
  // Treasury is fetched, and a failed fetch is logged, never fatal.
  // curves.refresh runs it again.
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
