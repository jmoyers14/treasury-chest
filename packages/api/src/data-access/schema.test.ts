import { TERMS } from "@treasury-chest/common";
import { describe, expect, it } from "vitest";
import { openDatabase } from "./Database.ts";

interface TableSql {
  sql: string;
}

describe("schema", () => {
  it("the orders term CHECK list matches TERMS, in order", () => {
    const db = openDatabase(":memory:");

    const { sql } = db
      .prepare<[], TableSql>(
        "SELECT sql FROM sqlite_master WHERE name = 'orders'",
      )
      .get() as TableSql;
    const checkList = sql.match(
      /term\s+TEXT NOT NULL CHECK \(term IN \(([^)]*)\)\)/,
    )?.[1];
    const checkTerms = checkList
      ?.split(",")
      .map((quoted) => quoted.trim().replaceAll("'", ""));

    expect(checkTerms).toEqual([...TERMS]);
  });
});
