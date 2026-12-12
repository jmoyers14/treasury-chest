import type { DependencyContainer } from "tsyringe";
import { buildContainer } from "../container.ts";
import {
  CLOCK_TOKEN,
  CURVE_SOURCE_TOKEN,
  LOGGER_TOKEN,
} from "../integrations/tokens.ts";
import { FixedClock } from "./FixedClock.ts";
import { FixtureCurveSource } from "./FixtureCurveSource.ts";
import { RecordingLogger } from "./RecordingLogger.ts";

// A Monday after every fixture day (latest: Friday 2026-12-11), so rate
// staleness checks see a past asOf, and "Friday's rates on a Monday" is the default.
export const TEST_NOW = new Date("2026-12-14T15:00:00Z");

/**
 * The real container on an in-memory database, with only the ports swapped.
 * The default curve source has no fixtures, so no test can reach Treasury.
 */
export const buildTestContainer = (): DependencyContainer => {
  const container = buildContainer({ databasePath: ":memory:" });
  container.registerInstance(CLOCK_TOKEN, new FixedClock(TEST_NOW));
  container.registerInstance(CURVE_SOURCE_TOKEN, new FixtureCurveSource({}));
  container.registerInstance(LOGGER_TOKEN, new RecordingLogger());
  return container;
};
