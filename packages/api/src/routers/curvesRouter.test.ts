import { TRPCError } from "@trpc/server";
import { describe, expect, it } from "vitest";
import { servicesFrom } from "../createContext.ts";
import { CURVE_SOURCE_TOKEN } from "../integrations/tokens.ts";
import { appRouter } from "../router.ts";
import { NO_SESSION_COOKIE } from "../testing/noSessionCookie.ts";
import { FixtureCurveSource } from "../testing/FixtureCurveSource.ts";
import { buildTestContainer } from "../testing/testContainer.ts";
import { createCallerFactory } from "../trpc.ts";

const createCaller = createCallerFactory(appRouter);

const callerWith = (fixtureFileByPeriod: Record<string, string>) => {
  const container = buildTestContainer();
  container.registerInstance(
    CURVE_SOURCE_TOKEN,
    new FixtureCurveSource(fixtureFileByPeriod),
  );
  return createCaller({
    userId: null,
    sessionCookie: NO_SESSION_COOKIE,
    services: servicesFrom(container),
  });
};

describe("curves router", () => {
  it("curves.latest is null until ingestion has stored a curve", async () => {
    const caller = callerWith({ "2026": "treasury-2026-12.xml" });

    const before = await caller.curves.latest();
    const summary = await caller.curves.refresh();
    const after = await caller.curves.latest();

    expect(before).toBeNull();
    expect(summary).toEqual({ fetchedDays: 3, inserted: 3, revised: 0 });
    expect(after?.asOf).toBe("2026-12-11");
    expect(after?.points).toHaveLength(14);
  });

  it("curves.onOrBefore rejects a date that isn't YYYY-MM-DD", async () => {
    const caller = callerWith({});

    const error = await caller.curves
      .onOrBefore({ date: "12/01/2026" })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(TRPCError);
    expect((error as TRPCError).code).toBe("BAD_REQUEST");
  });
});
