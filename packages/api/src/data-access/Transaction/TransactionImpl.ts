import { inject, injectable } from "tsyringe";
import type { Database } from "../Database.ts";
import { DATABASE_TOKEN } from "../tokens.ts";
import type { Transaction } from "./Transaction.ts";

@injectable()
export class TransactionImpl implements Transaction {
  constructor(@inject(DATABASE_TOKEN) private readonly db: Database) {}

  run<T>(work: () => T): T {
    return this.db.transaction(work)();
  }
}
