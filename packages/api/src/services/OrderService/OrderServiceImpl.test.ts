import { randomUUID } from "node:crypto";
import type { PlaceOrderInput, Term } from "@treasury-chest/common";
import type { DependencyContainer } from "tsyringe";
import { describe, expect, it } from "vitest";
import type {
  Curve,
  CurveRepository,
} from "../../data-access/repositories/CurveRepository/CurveRepository.ts";
import { CURVE_REPOSITORY_TOKEN } from "../../data-access/tokens.ts";
import { CLOCK_TOKEN, CURVE_SOURCE_TOKEN } from "../../integrations/tokens.ts";
import { FixedClock } from "../../testing/FixedClock.ts";
import { FixtureCurveSource } from "../../testing/FixtureCurveSource.ts";
import { buildTestContainer, TEST_NOW } from "../../testing/testContainer.ts";
import type { AuthService } from "../AuthService/AuthService.ts";
import type { CurveService } from "../CurveService/CurveService.ts";
import {
  IdempotencyMismatchError,
  StaleQuoteError,
  StaleRatesError,
  TermUnavailableError,
} from "../errors.ts";
import type { IngestionService } from "../IngestionService/IngestionService.ts";
import {
  AUTH_SERVICE_TOKEN,
  CURVE_SERVICE_TOKEN,
  INGESTION_SERVICE_TOKEN,
  ORDER_SERVICE_TOKEN,
} from "../tokens.ts";
import type { OrderService } from "./OrderService.ts";

const DECEMBER = "treasury-2026-12.xml";
const DECEMBER_REVISED = "treasury-2026-12-revised.xml";
// The fixture's 2026-12-11 yields: 3M 4.37%, 10Y 4.88% (4.91% once revised).
const LATEST_3M_BPS = 437;

/**
 * The container's services with their own "now", sharing its database. A child
 * scope gets fresh container-scoped services, so the clock swap reaches them.
 */
const scopeAt = (container: DependencyContainer, now: Date) => {
  const scope = container.createChildContainer();
  scope.registerInstance(CLOCK_TOKEN, new FixedClock(now));
  return scope;
};

const ingest = (
  container: DependencyContainer,
  fixtureFileByPeriod: Record<string, string>,
  now: Date = TEST_NOW,
) => {
  const scope = scopeAt(container, now);
  scope.registerInstance(
    CURVE_SOURCE_TOKEN,
    new FixtureCurveSource(fixtureFileByPeriod),
  );
  return scope.resolve<IngestionService>(INGESTION_SERVICE_TOKEN).run();
};

/** Stores a curve directly, for days the fixtures don't have. */
const storeCurve = (
  container: DependencyContainer,
  asOf: string,
  points: Curve["points"],
): Curve =>
  container.resolve<CurveRepository>(CURVE_REPOSITORY_TOKEN).insert({
    snapshotId: randomUUID(),
    asOf,
    fetchedAt: `${asOf}T21:00:00.000Z`,
    source: "treasury_par_daily",
    points,
  });

const orderServiceIn = (container: DependencyContainer, now = TEST_NOW) =>
  scopeAt(container, now).resolve<OrderService>(ORDER_SERVICE_TOKEN);

const latestCurveIn = (container: DependencyContainer): Curve => {
  const latest = container.resolve<CurveService>(CURVE_SERVICE_TOKEN).latest();
  if (!latest) {
    throw new Error("expected a stored curve");
  }
  return latest;
};

/** A desk with December's curves and the demo user, who is placing orders. */
const buildDesk = async () => {
  const container = buildTestContainer();
  await ingest(container, { "2026": DECEMBER });
  const demoUser = container
    .resolve<AuthService>(AUTH_SERVICE_TOKEN)
    .ensureDemoUser();
  return { container, userId: demoUser.id };
};

const orderInput = (
  snapshotId: string,
  overrides: Partial<PlaceOrderInput> = {},
): PlaceOrderInput => ({
  term: "3M",
  amountCents: 500_000_000,
  snapshotId,
  idempotencyKey: randomUUID(),
  ...overrides,
});

const caughtFrom = (work: () => unknown): unknown => {
  try {
    work();
  } catch (error) {
    return error;
  }
  throw new Error("expected the call to throw");
};

const pointsFor = (terms: Term[], yieldBps = 400) =>
  terms.map((term) => ({ term, yieldBps }));

describe("OrderService.place", () => {
  it("prices the order at the latest snapshot's yield and records it as submitted", async () => {
    const { container, userId } = await buildDesk();
    const latest = latestCurveIn(container);
    const orderService = orderServiceIn(container);

    const order = orderService.place(userId, orderInput(latest.snapshotId));

    expect(order).toMatchObject({
      term: "3M",
      amountCents: 500_000_000,
      yieldBps: LATEST_3M_BPS,
      status: "submitted",
      snapshotId: latest.snapshotId,
      asOf: "2026-12-11",
      createdAt: TEST_NOW.toISOString(),
      // $5M × 4.37% × 3/12 = $54,625.
      estimatedInterestCents: 5_462_500,
    });
    expect(orderService.list(userId)).toEqual([order]);
  });

  it("a snapshot that isn't the latest is a stale quote carrying the latest curve, and nothing is stored", async () => {
    const { container, userId } = await buildDesk();
    const orderService = orderServiceIn(container);
    const older = container
      .resolve<CurveService>(CURVE_SERVICE_TOKEN)
      .onOrBefore("2026-12-10");

    const error = caughtFrom(() =>
      orderService.place(userId, orderInput(older?.snapshotId ?? "")),
    );

    expect(error).toBeInstanceOf(StaleQuoteError);
    expect((error as StaleQuoteError).curve).toEqual(latestCurveIn(container));
    expect(orderService.list(userId)).toEqual([]);
  });

  it("an order against a revised snapshot is a stale quote with the revision's yields", async () => {
    const { container, userId } = await buildDesk();
    const quoted = latestCurveIn(container);
    await ingest(
      container,
      { "2026-12": DECEMBER_REVISED },
      new Date("2026-12-14T16:00:00Z"),
    );

    const error = caughtFrom(() =>
      orderServiceIn(container).place(
        userId,
        orderInput(quoted.snapshotId, { term: "10Y" }),
      ),
    );

    expect(error).toBeInstanceOf(StaleQuoteError);
    const { curve } = error as StaleQuoteError;
    expect(curve?.asOf).toBe("2026-12-11");
    expect(curve?.snapshotId).not.toBe(quoted.snapshotId);
    expect(curve?.points.find(({ term }) => term === "10Y")?.yieldBps).toBe(
      491,
    );
  });

  it("the same idempotency key twice stores one order and returns it both times", async () => {
    const { container, userId } = await buildDesk();
    const orderService = orderServiceIn(container);
    const input = orderInput(latestCurveIn(container).snapshotId);

    const first = orderService.place(userId, input);
    const retried = orderService.place(userId, input);

    expect(retried).toEqual(first);
    expect(orderService.list(userId)).toHaveLength(1);
  });

  it("a retry returns its original order even after the curve was revised", async () => {
    const { container, userId } = await buildDesk();
    const input = orderInput(latestCurveIn(container).snapshotId);
    const first = orderServiceIn(container).place(userId, input);
    await ingest(
      container,
      { "2026-12": DECEMBER_REVISED },
      new Date("2026-12-14T16:00:00Z"),
    );

    const retried = orderServiceIn(container).place(userId, input);

    expect(retried).toEqual(first);
  });

  it("the same key with a different amount or term is an idempotency mismatch", async () => {
    const { container, userId } = await buildDesk();
    const orderService = orderServiceIn(container);
    const input = orderInput(latestCurveIn(container).snapshotId);
    orderService.place(userId, input);

    const differentAmount = caughtFrom(() =>
      orderService.place(userId, { ...input, amountCents: 100_000_000 }),
    );
    const differentTerm = caughtFrom(() =>
      orderService.place(userId, { ...input, term: "6M" }),
    );

    expect(differentAmount).toBeInstanceOf(IdempotencyMismatchError);
    expect(differentTerm).toBeInstanceOf(IdempotencyMismatchError);
    expect(orderService.list(userId)).toHaveLength(1);
  });

  it("a term missing from the snapshot is unavailable", async () => {
    const { container, userId } = await buildDesk();
    const without15M = storeCurve(
      container,
      "2026-12-14",
      pointsFor(["1M", "2M", "3M"]),
    );

    const error = caughtFrom(() =>
      orderServiceIn(container).place(
        userId,
        orderInput(without15M.snapshotId, { term: "1.5M" }),
      ),
    );

    expect(error).toBeInstanceOf(TermUnavailableError);
    expect((error as Error).message).toBe(
      "No published yield for 1.5M on this date.",
    );
  });

  it("rates more than 3 business days old are stale", async () => {
    const container = buildTestContainer();
    const userId = container
      .resolve<AuthService>(AUTH_SERVICE_TOKEN)
      .ensureDemoUser().id;
    // Tuesday's close on the next Monday: Wed, Thu, Fri, Mon is 4.
    const tuesday = storeCurve(container, "2026-12-08", pointsFor(["3M"]));

    const error = caughtFrom(() =>
      orderServiceIn(container).place(userId, orderInput(tuesday.snapshotId)),
    );

    expect(error).toBeInstanceOf(StaleRatesError);
  });

  it("rates exactly 3 business days old are still fresh", async () => {
    const container = buildTestContainer();
    const userId = container
      .resolve<AuthService>(AUTH_SERVICE_TOKEN)
      .ensureDemoUser().id;
    // Wednesday's close on the next Monday: Thu, Fri, Mon is 3.
    const wednesday = storeCurve(container, "2026-12-09", pointsFor(["3M"]));

    const order = orderServiceIn(container).place(
      userId,
      orderInput(wednesday.snapshotId),
    );

    expect(order.asOf).toBe("2026-12-09");
  });

  it("a Monday with Friday's rates is fine", async () => {
    const { container, userId } = await buildDesk();
    const friday = latestCurveIn(container);

    const order = orderServiceIn(
      container,
      new Date("2026-12-14T14:30:00Z"),
    ).place(userId, orderInput(friday.snapshotId));

    expect(order.asOf).toBe("2026-12-11");
  });

  it("counts today in New York, not UTC: Monday night there is already Tuesday in UTC", async () => {
    const container = buildTestContainer();
    const userId = container
      .resolve<AuthService>(AUTH_SERVICE_TOKEN)
      .ensureDemoUser().id;
    const wednesday = storeCurve(container, "2026-12-09", pointsFor(["3M"]));
    // 22:00 Monday in New York; Tuesday in UTC would make Wednesday's rates 4 days old.
    const mondayNightInNewYork = new Date("2026-12-15T03:00:00Z");

    const order = orderServiceIn(container, mondayNightInNewYork).place(
      userId,
      orderInput(wednesday.snapshotId),
    );

    expect(order.asOf).toBe("2026-12-09");
  });
});

describe("OrderService.list", () => {
  it("lists the user's orders newest first", async () => {
    const { container, userId } = await buildDesk();
    const { snapshotId } = latestCurveIn(container);
    const first = orderServiceIn(container).place(
      userId,
      orderInput(snapshotId, { term: "3M" }),
    );
    const second = orderServiceIn(
      container,
      new Date(TEST_NOW.getTime() + 60_000),
    ).place(userId, orderInput(snapshotId, { term: "10Y" }));

    const orders = orderServiceIn(container).list(userId);

    expect(orders.map(({ id }) => id)).toEqual([second.id, first.id]);
  });

  it("another user sees none of the demo user's orders and their same key makes their own order", async () => {
    const { container, userId: demoUserId } = await buildDesk();
    const { user: otherUser } = await container
      .resolve<AuthService>(AUTH_SERVICE_TOKEN)
      .register({ email: "other@example.test", password: "correct-horse" });
    const orderService = orderServiceIn(container);
    const demoInput = orderInput(latestCurveIn(container).snapshotId);
    const demoOrder = orderService.place(demoUserId, demoInput);

    const listedBeforeTheirOwn = orderService.list(otherUser.id);
    const otherOrder = orderService.place(otherUser.id, demoInput);

    expect(listedBeforeTheirOwn).toEqual([]);
    expect(otherOrder.id).not.toBe(demoOrder.id);
    expect(orderService.list(demoUserId)).toEqual([demoOrder]);
    expect(orderService.list(otherUser.id)).toEqual([otherOrder]);
  });
});
