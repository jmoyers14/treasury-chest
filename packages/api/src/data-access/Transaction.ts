import { inject, injectable } from "tsyringe";
import type { Database } from "./Database.ts";
import { DATABASE_TOKEN } from "./tokens.ts";

/**
 * Runs synchronous work between BEGIN and COMMIT. There is one connection, so
 * every repository call inside `work` is part of the transaction; a throw rolls
 * it all back.
 */
export interface Transaction {
  run<T>(work: () => T): T;
}

@injectable()
export class TransactionImpl implements Transaction {
  constructor(@inject(DATABASE_TOKEN) private readonly db: Database) {}

  run<T>(work: () => T): T {
    return this.db.transaction(work)();
  }
}
