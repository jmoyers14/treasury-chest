import { describe, expect, it } from "vitest";
import {
  centsFromDollarText,
  estimatedInterest,
  MAX_ORDER_CENTS,
  placeOrderInput,
} from "./orders.ts";

const VALID_INPUT = {
  term: "3M",
  amountCents: 500_000_000,
  snapshotId: "0b6c3f4e-6a0e-4a8e-9a43-0c3f3d2e8b11",
  idempotencyKey: "5f1d9a52-7c1e-4b5a-8d0b-2b8f8f7a6c33",
};

describe("estimatedInterest", () => {
  it("is simple interest over the term: $5M at 4.24% for 3M is $53,000", () => {
    expect(
      estimatedInterest({
        amountCents: 500_000_000,
        yieldBps: 424,
        term: "3M",
      }),
    ).toBe(5_300_000);
  });

  it("uses 1.5 / 12 of a year for 1.5M", () => {
    // $1M × 4.32% × 1.5/12 = $5,400.
    expect(
      estimatedInterest({
        amountCents: 100_000_000,
        yieldBps: 432,
        term: "1.5M",
      }),
    ).toBe(540_000);
  });

  it("counts a year term as whole years: $1M at 5% for 1Y is $50,000, for 30Y $1,500,000", () => {
    expect(
      estimatedInterest({
        amountCents: 100_000_000,
        yieldBps: 500,
        term: "1Y",
      }),
    ).toBe(5_000_000);
    expect(
      estimatedInterest({
        amountCents: 100_000_000,
        yieldBps: 500,
        term: "30Y",
      }),
    ).toBe(150_000_000);
  });

  it("counts a month term as months over 12: $1M at 5% for 6M is $25,000", () => {
    expect(
      estimatedInterest({
        amountCents: 100_000_000,
        yieldBps: 500,
        term: "6M",
      }),
    ).toBe(2_500_000);
  });

  it("rounds to the nearest cent once, at the end", () => {
    // $1 × 4.37% × 1/12 = 0.3641… cents.
    expect(
      estimatedInterest({ amountCents: 100, yieldBps: 437, term: "1M" }),
    ).toBe(0);
    // $1,234.56 × 4.37% × 1 = 5,395.03… cents.
    expect(
      estimatedInterest({ amountCents: 123_456, yieldBps: 437, term: "1Y" }),
    ).toBe(5395);
  });

  it("stays exact at the largest order and longest term", () => {
    expect(
      estimatedInterest({
        amountCents: MAX_ORDER_CENTS,
        yieldBps: 500,
        term: "30Y",
      }),
    ).toBe(1_500_000_000_000);
  });
});

describe("placeOrderInput", () => {
  it("accepts a term, a whole-cent amount, a snapshot id and an idempotency key", () => {
    expect(placeOrderInput.parse(VALID_INPUT)).toEqual(VALID_INPUT);
  });

  it("rejects a yield or a user id sent by the client", () => {
    const withYield = placeOrderInput.safeParse({
      ...VALID_INPUT,
      yieldBps: 1,
    });
    const withUserId = placeOrderInput.safeParse({
      ...VALID_INPUT,
      userId: "someone-else",
    });

    expect(withYield.success).toBe(false);
    expect(withUserId.success).toBe(false);
  });

  it("rejects a zero, negative, fractional or over-$10B amount", () => {
    for (const amountCents of [0, -100, 10.5, MAX_ORDER_CENTS + 1]) {
      expect(
        placeOrderInput.safeParse({ ...VALID_INPUT, amountCents }).success,
      ).toBe(false);
    }
    expect(
      placeOrderInput.safeParse({
        ...VALID_INPUT,
        amountCents: MAX_ORDER_CENTS,
      }).success,
    ).toBe(true);
  });

  it("rejects an unknown term and an idempotency key that isn't a uuid", () => {
    expect(
      placeOrderInput.safeParse({ ...VALID_INPUT, term: "9M" }).success,
    ).toBe(false);
    expect(
      placeOrderInput.safeParse({ ...VALID_INPUT, idempotencyKey: "retry-1" })
        .success,
    ).toBe(false);
  });
});

describe("centsFromDollarText", () => {
  it("reads whole dollars with separators as cents", () => {
    expect(centsFromDollarText("5,000,000")).toBe(500_000_000);
  });

  it("is null for empty text and for zero", () => {
    expect(centsFromDollarText("")).toBeNull();
    expect(centsFromDollarText("0")).toBeNull();
    expect(centsFromDollarText(",")).toBeNull();
  });
});
