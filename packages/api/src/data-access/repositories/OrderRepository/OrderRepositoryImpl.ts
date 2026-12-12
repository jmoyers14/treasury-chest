import type { OrderStatus, Term } from "@treasury-chest/common";
import { inject, injectable } from "tsyringe";
import type { Database } from "../../Database.ts";
import { DATABASE_TOKEN } from "../../tokens.ts";
import type { NewOrder, Order, OrderRepository } from "./OrderRepository.ts";

interface OrderRow {
  id: string;
  user_id: string;
  snapshot_id: string;
  as_of: string;
  term: Term;
  amount_cents: number;
  yield_bps: number;
  status: OrderStatus;
  idempotency_key: string;
  created_at: string;
}

const SELECT_ORDERS = `
  SELECT orders.*, curve_snapshots.as_of
  FROM orders JOIN curve_snapshots ON curve_snapshots.id = orders.snapshot_id`;

@injectable()
export class OrderRepositoryImpl implements OrderRepository {
  constructor(@inject(DATABASE_TOKEN) private readonly db: Database) {}

  insert(order: NewOrder): Order {
    this.db
      .prepare(
        `INSERT INTO orders
          (id, user_id, snapshot_id, term, amount_cents, yield_bps, status, idempotency_key, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 'submitted', ?, ?)`,
      )
      .run(
        order.id,
        order.userId,
        order.snapshotId,
        order.term,
        order.amountCents,
        order.yieldBps,
        order.idempotencyKey,
        order.createdAt,
      );
    return this.requireById(order.userId, order.id);
  }

  byIdempotencyKey(userId: string, idempotencyKey: string): Order | null {
    const row = this.db
      .prepare<[string, string], OrderRow>(
        `${SELECT_ORDERS} WHERE orders.user_id = ? AND orders.idempotency_key = ?`,
      )
      .get(userId, idempotencyKey);
    return row ? this.buildOrder(row) : null;
  }

  list(userId: string): Order[] {
    // rowid breaks a created_at tie (two orders in the same millisecond), so
    // the later insert still comes first.
    return this.db
      .prepare<[string], OrderRow>(
        `${SELECT_ORDERS} WHERE orders.user_id = ?
          ORDER BY orders.created_at DESC, orders.rowid DESC`,
      )
      .all(userId)
      .map((row) => this.buildOrder(row));
  }

  private requireById(userId: string, id: string): Order {
    const row = this.db
      .prepare<[string, string], OrderRow>(
        `${SELECT_ORDERS} WHERE orders.user_id = ? AND orders.id = ?`,
      )
      .get(userId, id);
    if (!row) {
      throw new Error(
        `No order ${id} for user ${userId} right after inserting it`,
      );
    }
    return this.buildOrder(row);
  }

  private buildOrder(row: OrderRow): Order {
    return {
      id: row.id,
      userId: row.user_id,
      snapshotId: row.snapshot_id,
      asOf: row.as_of,
      term: row.term,
      amountCents: row.amount_cents,
      yieldBps: row.yield_bps,
      status: row.status,
      idempotencyKey: row.idempotency_key,
      createdAt: row.created_at,
    };
  }
}
