import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { databasePathFor, serverConfigFor } from "./config.ts";

// Worked out independently of config.ts: this file sits in packages/api/src.
const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const originalCwd = process.cwd();

describe("databasePathFor", () => {
  afterEach(() => {
    process.chdir(originalCwd);
  });

  it("resolves data/app.db from the repo root whatever the cwd", () => {
    process.chdir(mkdtempSync(path.join(tmpdir(), "treasury-chest-")));

    const databasePath = databasePathFor({});

    expect(databasePath).toBe(path.join(REPO_ROOT, "data", "app.db"));
  });

  it("uses DATABASE_PATH when it is set", () => {
    const databasePath = databasePathFor({
      DATABASE_PATH: "/var/tmp/other.db",
    });

    expect(databasePath).toBe("/var/tmp/other.db");
  });

  it("reads a relative DATABASE_PATH from the repo root, not the cwd", () => {
    process.chdir(tmpdir());

    const databasePath = databasePathFor({ DATABASE_PATH: "tmp/test.db" });

    expect(databasePath).toBe(path.join(REPO_ROOT, "tmp", "test.db"));
  });
});

describe("serverConfigFor's session cookie name", () => {
  it("includes the port in development, so two copies on localhost keep separate sessions", () => {
    const config = serverConfigFor({ PORT: "3100" });

    expect(config.sessionCookieName).toBe("session-3100");
  });

  it("is plain session in production", () => {
    const config = serverConfigFor({ PORT: "3100", NODE_ENV: "production" });

    expect(config.sessionCookieName).toBe("session");
  });
});
