import { describe, expect, it } from "vitest";
import { keyedOrderFor } from "./idempotencyKey.ts";

const ORDER = { term: "3M", amountCents: 500_000_000 } as const;

describe("keyedOrderFor", () => {
  it("makes a new key when there is none yet", () => {
    const keyed = keyedOrderFor(null, ORDER);

    expect(keyed).toMatchObject(ORDER);
    expect(keyed.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("keeps the key for the same term and amount", () => {
    const first = keyedOrderFor(null, ORDER);

    const retried = keyedOrderFor(first, { ...ORDER });

    expect(retried.idempotencyKey).toBe(first.idempotencyKey);
  });

  it("makes a new key for a different amount", () => {
    const first = keyedOrderFor(null, ORDER);

    const changed = keyedOrderFor(first, {
      ...ORDER,
      amountCents: 100_000_000,
    });

    expect(changed.idempotencyKey).not.toBe(first.idempotencyKey);
    expect(changed.amountCents).toBe(100_000_000);
  });

  it("makes a new key for a different term", () => {
    const first = keyedOrderFor(null, ORDER);

    const changed = keyedOrderFor(first, { ...ORDER, term: "6M" });

    expect(changed.idempotencyKey).not.toBe(first.idempotencyKey);
    expect(changed.term).toBe("6M");
  });
});
