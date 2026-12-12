import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import BetterSqlite3 from "better-sqlite3";

export type Database = BetterSqlite3.Database;

const IN_MEMORY = ":memory:";
const SCHEMA_SQL = readFileSync(
  new URL("./schema.sql", import.meta.url),
  "utf8",
);

/** Opens (creating if needed) the SQLite file and applies the schema; there is no migration step. */
export const openDatabase = (databasePath: string): Database => {
  if (databasePath !== IN_MEMORY) {
    mkdirSync(path.dirname(databasePath), { recursive: true });
  }
  const db = new BetterSqlite3(databasePath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA_SQL);
  return db;
};
