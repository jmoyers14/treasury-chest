import type { OrderStatus, Term } from "@treasury-chest/common";

/** What `insert` writes. Status is always `submitted`. */
export interface NewOrder {
  id: string;
  userId: string;
  snapshotId: string;
  term: Term;
  amountCents: number;
  yieldBps: number;
  idempotencyKey: string;
  createdAt: string;
}

/** A stored order, with the `asOf` of the snapshot that priced it. */
export interface Order extends NewOrder {
  status: OrderStatus;
  asOf: string;
}

/** Every read is scoped to one user, so no query can return another user's order. */
export interface OrderRepository {
  insert(order: NewOrder): Order;
  byIdempotencyKey(userId: string, idempotencyKey: string): Order | null;
  /** The user's orders, newest first. */
  list(userId: string): Order[];
}
