import { randomUUID } from "node:crypto";
import {
  businessDaysBetween,
  estimatedInterest,
  marketDateOf,
  type PlaceOrderInput,
  type Term,
} from "@treasury-chest/common";
import { inject, injectable } from "tsyringe";
import type {
  Curve,
  CurveRepository,
} from "../../data-access/repositories/CurveRepository/CurveRepository.ts";
import type {
  Order,
  OrderRepository,
} from "../../data-access/repositories/OrderRepository/OrderRepository.ts";
import {
  CURVE_REPOSITORY_TOKEN,
  ORDER_REPOSITORY_TOKEN,
  TRANSACTION_TOKEN,
} from "../../data-access/tokens.ts";
import type { Transaction } from "../../data-access/Transaction/Transaction.ts";
import type { Clock } from "../../integrations/Clock/Clock.ts";
import { CLOCK_TOKEN } from "../../integrations/tokens.ts";
import {
  IdempotencyMismatchError,
  StaleQuoteError,
  StaleRatesError,
  TermUnavailableError,
} from "../errors.ts";
import {
  MAX_RATE_AGE_BUSINESS_DAYS,
  type OrderService,
  type OrderSummary,
} from "./OrderService.ts";

@injectable()
export class OrderServiceImpl implements OrderService {
  constructor(
    @inject(TRANSACTION_TOKEN) private readonly transaction: Transaction,
    @inject(ORDER_REPOSITORY_TOKEN)
    private readonly orderRepository: OrderRepository,
    @inject(CURVE_REPOSITORY_TOKEN)
    private readonly curveRepository: CurveRepository,
    @inject(CLOCK_TOKEN) private readonly clock: Clock,
  ) {}

  place(userId: string, input: PlaceOrderInput): OrderSummary {
    const order = this.transaction.run(() => {
      // First, so a retried request gets its original order even if rates
      // have moved since.
      const retried = this.findRetry(userId, input);
      if (retried) {
        return retried;
      }
      const snapshot = this.requireCurrentSnapshot(input.snapshotId);
      this.requireFreshRates(snapshot);
      const yieldBps = this.requireYield(snapshot, input.term);
      return this.orderRepository.insert({
        id: randomUUID(),
        userId,
        snapshotId: snapshot.snapshotId,
        term: input.term,
        amountCents: input.amountCents,
        yieldBps,
        idempotencyKey: input.idempotencyKey,
        createdAt: this.clock.now().toISOString(),
      });
    });
    return this.buildSummary(order);
  }

  list(userId: string): OrderSummary[] {
    return this.orderRepository
      .list(userId)
      .map((order) => this.buildSummary(order));
  }

  /** The order an earlier submit with this key created, if any; throws if it was a different order. */
  private findRetry(userId: string, input: PlaceOrderInput): Order | null {
    const existing = this.orderRepository.byIdempotencyKey(
      userId,
      input.idempotencyKey,
    );
    if (!existing) {
      return null;
    }
    const isSameOrder =
      existing.term === input.term &&
      existing.amountCents === input.amountCents;
    if (!isSameOrder) {
      throw new IdempotencyMismatchError();
    }
    return existing;
  }

  private requireCurrentSnapshot(snapshotId: string): Curve {
    const latest = this.curveRepository.latest();
    if (!latest || latest.snapshotId !== snapshotId) {
      throw new StaleQuoteError(latest);
    }
    return latest;
  }

  private requireFreshRates(snapshot: Curve): void {
    const today = marketDateOf(this.clock.now());
    const ageBusinessDays = businessDaysBetween(snapshot.asOf, today);
    if (ageBusinessDays > MAX_RATE_AGE_BUSINESS_DAYS) {
      throw new StaleRatesError();
    }
  }

  private requireYield(snapshot: Curve, term: Term): number {
    const point = snapshot.points.find((candidate) => candidate.term === term);
    if (!point) {
      throw new TermUnavailableError(term);
    }
    return point.yieldBps;
  }

  private buildSummary(order: Order): OrderSummary {
    return {
      id: order.id,
      term: order.term,
      amountCents: order.amountCents,
      yieldBps: order.yieldBps,
      status: order.status,
      snapshotId: order.snapshotId,
      asOf: order.asOf,
      createdAt: order.createdAt,
      estimatedInterestCents: estimatedInterest(order),
    };
  }
}
