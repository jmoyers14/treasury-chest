import { describe, expect, it } from "vitest";
import { DATABASE_TOKEN } from "../../data-access/tokens.ts";
import type { Database } from "../../data-access/Database.ts";
import { buildTestContainer, TEST_NOW } from "../../testing/testContainer.ts";
import { USER_SERVICE_TOKEN } from "../tokens.ts";
import type { UserService } from "./UserService.ts";

interface Count {
  count: number;
}

describe("UserService.ensureDemoUser", () => {
  it("creates one demo user however many times it runs", () => {
    const container = buildTestContainer();
    const userService = container.resolve<UserService>(USER_SERVICE_TOKEN);

    const first = userService.ensureDemoUser();
    const second = userService.ensureDemoUser();

    const { count } = container
      .resolve<Database>(DATABASE_TOKEN)
      .prepare<[], Count>("SELECT COUNT(*) AS count FROM users")
      .get() as Count;
    expect(count).toBe(1);
    expect(second.id).toBe(first.id);
    expect(first.email).toBe("demo@modernfi.test");
    expect(first.createdAt).toBe(TEST_NOW.toISOString());
  });

  it("stores the password as an scrypt hash, never in plain text", () => {
    const userService =
      buildTestContainer().resolve<UserService>(USER_SERVICE_TOKEN);

    const user = userService.ensureDemoUser();

    expect(user.passwordHash).toMatch(
      /^scrypt\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/,
    );
    expect(user.passwordHash).not.toContain("demo1234");
  });
});
