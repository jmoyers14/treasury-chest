import { buildContainer } from "./container.ts";
import { randomBytes } from "node:crypto";
import { serverConfigFor } from "./config.ts";
import { buildServer } from "./server.ts";
import { USER_SERVICE_TOKEN } from "./services/tokens.ts";
import type { UserService } from "./services/UserService/UserService.ts";

const main = async (): Promise<void> => {
  const { databasePath, port, jwtSecret, isProduction } = serverConfigFor(
    process.env,
  );
  const sessionSecret = jwtSecret ?? randomBytes(32).toString("base64");
  const container = buildContainer({ databasePath, sessionSecret });
  // So demo@modernfi.test / demo1234 can always sign in.
  container.resolve<UserService>(USER_SERVICE_TOKEN).ensureDemoUser();

  const server = await buildServer({
    container,
    isSecureCookie: isProduction,
    logger: true,
  });
  server.log.info({ databasePath }, "database opened");
  if (!jwtSecret) {
    server.log.warn(
      "JWT_SECRET is not set: using a random secret, so sessions reset when the server restarts",
    );
  }

  await server.listen({ port, host: "127.0.0.1" });
};

main().catch((error: unknown) => {
  console.error("API failed to start:", error);
  process.exit(1);
});
