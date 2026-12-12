import type { DependencyContainer } from "tsyringe";
import { buildContainer } from "../container.ts";
import { CLOCK_TOKEN } from "../integrations/tokens.ts";
import { FixedClock } from "./FixedClock.ts";

export const TEST_NOW = new Date("2026-12-01T15:00:00Z");
const TEST_SESSION_SECRET = "test-session-secret";

/** The real container on an in-memory database, with only the ports swapped. */
export const buildTestContainer = (): DependencyContainer => {
  const container = buildContainer({
    databasePath: ":memory:",
    sessionSecret: TEST_SESSION_SECRET,
  });
  container.registerInstance(CLOCK_TOKEN, new FixedClock(TEST_NOW));
  return container;
};
