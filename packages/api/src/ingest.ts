import { randomBytes } from "node:crypto";
import { databasePathFor } from "./config.ts";
import { buildContainer } from "./container.ts";
import type { IngestionService } from "./services/IngestionService/IngestionService.ts";
import { INGESTION_SERVICE_TOKEN } from "./services/tokens.ts";

/** `npm run ingest`: one ingestion run against the same database the server uses. */
const main = async (): Promise<void> => {
  const databasePath = databasePathFor(process.env);
  // This process signs no sessions, so a throwaway secret is enough.
  const container = buildContainer({
    databasePath,
    sessionSecret: randomBytes(32).toString("base64"),
  });
  const ingestionService = container.resolve<IngestionService>(
    INGESTION_SERVICE_TOKEN,
  );

  const summary = await ingestionService.run();

  console.info(
    `Ingested into ${databasePath}: ${summary.fetchedDays} days fetched, ${summary.inserted} inserted, ${summary.revised} revised`,
  );
};

main().catch((error: unknown) => {
  console.error("Ingestion failed:", error);
  process.exit(1);
});
