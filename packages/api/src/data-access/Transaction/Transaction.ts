/**
 * Runs synchronous work between BEGIN and COMMIT. There is one connection, so
 * every repository call inside `work` is part of the transaction; a throw rolls
 * it all back.
 */
export interface Transaction {
  run<T>(work: () => T): T;
}
