import type { DependencyContainer } from "tsyringe";
import { describe, expect, it } from "vitest";
import type { Database } from "../../data-access/Database.ts";
import { DATABASE_TOKEN } from "../../data-access/tokens.ts";
import { CLOCK_TOKEN } from "../../integrations/tokens.ts";
import { FixedClock } from "../../testing/FixedClock.ts";
import { buildTestContainer, TEST_NOW } from "../../testing/testContainer.ts";
import { EmailTakenError, InvalidCredentialsError } from "../errors.ts";
import { AUTH_SERVICE_TOKEN } from "../tokens.ts";
import type { AuthService } from "./AuthService.ts";

const DEMO = { email: "demo@modernfi.test", password: "chest-ledger-4417" };
const NEW_USER = { email: "new.user@example.test", password: "correct-horse" };
const HOUR_MS = 60 * 60 * 1000;

interface Count {
  count: number;
}

const authServiceIn = (container: DependencyContainer): AuthService =>
  container.resolve<AuthService>(AUTH_SERVICE_TOKEN);

/** The same database and secret, with the clock moved forward. */
const authServiceLater = (
  container: DependencyContainer,
  laterMs: number,
): AuthService => {
  const later = container.createChildContainer();
  later.registerInstance(
    CLOCK_TOKEN,
    new FixedClock(new Date(TEST_NOW.getTime() + laterMs)),
  );
  return authServiceIn(later);
};

const demoContainer = (): DependencyContainer => {
  const container = buildTestContainer();
  authServiceIn(container).ensureDemoUser();
  return container;
};

describe("AuthService.ensureDemoUser", () => {
  it("creates one demo user however many times it runs", () => {
    const container = buildTestContainer();
    const authService = authServiceIn(container);

    const first = authService.ensureDemoUser();
    const second = authService.ensureDemoUser();

    const { count } = container
      .resolve<Database>(DATABASE_TOKEN)
      .prepare<[], Count>("SELECT COUNT(*) AS count FROM users")
      .get() as Count;
    expect(count).toBe(1);
    expect(second.id).toBe(first.id);
    expect(first.email).toBe(DEMO.email);
    expect(first.createdAt).toBe(TEST_NOW.toISOString());
  });

  it("stores the password as an scrypt hash, never in plain text", () => {
    const authService = authServiceIn(buildTestContainer());

    const user = authService.ensureDemoUser();

    expect(user.passwordHash).toMatch(
      /^scrypt\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/,
    );
    expect(user.passwordHash).not.toContain(DEMO.password);
  });

  it("resets a demo user stored with another password, keeping its id", async () => {
    const container = buildTestContainer();
    const authService = authServiceIn(container);
    const { id } = authService.ensureDemoUser();
    const { user: other } = await authService.register(NEW_USER);
    // Like a database created when the demo password was different.
    container
      .resolve<Database>(DATABASE_TOKEN)
      .prepare("UPDATE users SET password_hash = ? WHERE id = ?")
      .run(other.passwordHash, id);

    const reset = authService.ensureDemoUser();
    const { user: loggedIn } = await authService.login(DEMO);

    expect(reset.id).toBe(id);
    expect(loggedIn.id).toBe(id);
  });
});

describe("AuthService.register", () => {
  it("creates the user and returns a token that userIdFor resolves to them", async () => {
    const authService = authServiceIn(buildTestContainer());

    const { user, token } = await authService.register(NEW_USER);

    expect(user.email).toBe(NEW_USER.email);
    expect(user.createdAt).toBe(TEST_NOW.toISOString());
    expect(authService.byId(user.id)).toEqual(user);
    expect(await authService.userIdFor(token)).toBe(user.id);
  });

  it("stores the password as an scrypt hash that login accepts", async () => {
    const authService = authServiceIn(buildTestContainer());

    const { user } = await authService.register(NEW_USER);
    const { user: loggedIn } = await authService.login(NEW_USER);

    expect(user.passwordHash).toMatch(
      /^scrypt\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/,
    );
    expect(user.passwordHash).not.toContain(NEW_USER.password);
    expect(loggedIn.id).toBe(user.id);
  });

  it("throws EmailTakenError for an existing email in any case, and adds no user", async () => {
    const container = demoContainer();
    const authService = authServiceIn(container);

    const sameCase = authService.register({ ...NEW_USER, email: DEMO.email });
    const otherCase = authService.register({
      ...NEW_USER,
      email: "Demo@ModernFi.TEST",
    });

    await expect(sameCase).rejects.toBeInstanceOf(EmailTakenError);
    await expect(otherCase).rejects.toBeInstanceOf(EmailTakenError);
    const { count } = container
      .resolve<Database>(DATABASE_TOKEN)
      .prepare<[], Count>("SELECT COUNT(*) AS count FROM users")
      .get() as Count;
    expect(count).toBe(1);
  });
});

describe("AuthService.login", () => {
  it("returns the user and a token that userIdFor resolves to them", async () => {
    const authService = authServiceIn(demoContainer());

    const { user, token } = await authService.login(DEMO);

    expect(user.email).toBe(DEMO.email);
    expect(await authService.userIdFor(token)).toBe(user.id);
  });

  it("throws InvalidCredentialsError for a wrong password and an unknown email", async () => {
    const authService = authServiceIn(demoContainer());

    const wrongPassword = authService.login({ ...DEMO, password: "nope" });
    const unknownEmail = authService.login({
      email: "nobody@modernfi.test",
      password: DEMO.password,
    });

    await expect(wrongPassword).rejects.toBeInstanceOf(InvalidCredentialsError);
    await expect(unknownEmail).rejects.toBeInstanceOf(InvalidCredentialsError);
  });
});

describe("AuthService.userIdFor", () => {
  it("accepts a token just before 8 hours and rejects it once 8 hours pass", async () => {
    const container = demoContainer();
    const { user, token } = await authServiceIn(container).login(DEMO);

    const stillValid = await authServiceLater(
      container,
      8 * HOUR_MS - 60_000,
    ).userIdFor(token);
    const expired = await authServiceLater(
      container,
      8 * HOUR_MS + 1_000,
    ).userIdFor(token);

    expect(stillValid).toBe(user.id);
    expect(expired).toBeNull();
  });

  it("is null when the token's user no longer exists", async () => {
    const { token } = await authServiceIn(demoContainer()).login(DEMO);
    // Same secret, fresh database: like deleting data/app.db and restarting.
    const resetAuthService = authServiceIn(demoContainer());

    const userId = await resetAuthService.userIdFor(token);

    expect(userId).toBeNull();
  });
});
