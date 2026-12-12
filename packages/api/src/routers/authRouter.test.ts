import type { FastifyInstance } from "fastify";
import type { DependencyContainer } from "tsyringe";
import { describe, expect, it } from "vitest";
import { SESSION_COOKIE } from "../createContext.ts";
import { CLOCK_TOKEN } from "../integrations/tokens.ts";
import { buildServer } from "../server.ts";
import { USER_SERVICE_TOKEN } from "../services/tokens.ts";
import type { UserService } from "../services/UserService/UserService.ts";
import { FixedClock } from "../testing/FixedClock.ts";
import { buildTestContainer, TEST_NOW } from "../testing/testContainer.ts";

const DEMO = { email: "demo@modernfi.test", password: "demo1234" };
const HOUR_MS = 60 * 60 * 1000;

interface TrpcErrorBody {
  error: { message: string; data: { code: string; reason: string | null } };
}

const buildDemoContainer = (): DependencyContainer => {
  const container = buildTestContainer();
  container.resolve<UserService>(USER_SERVICE_TOKEN).ensureDemoUser();
  return container;
};

const serverFor = (
  container: DependencyContainer,
  { isSecureCookie = false } = {},
): Promise<FastifyInstance> =>
  buildServer({ container, isSecureCookie, logger: false });

/** The same container, but with the clock moved forward, for expiry tests. */
const laterContainer = (
  container: DependencyContainer,
  laterMs: number,
): DependencyContainer => {
  const later = container.createChildContainer();
  later.registerInstance(
    CLOCK_TOKEN,
    new FixedClock(new Date(TEST_NOW.getTime() + laterMs)),
  );
  return later;
};

const login = (server: FastifyInstance, credentials: typeof DEMO) =>
  server.inject({
    method: "POST",
    url: "/trpc/auth.login",
    payload: credentials,
  });

const me = (server: FastifyInstance, sessionToken?: string) =>
  server.inject({
    method: "GET",
    url: "/trpc/auth.me",
    cookies: sessionToken ? { [SESSION_COOKIE]: sessionToken } : {},
  });

const sessionTokenFrom = async (server: FastifyInstance): Promise<string> => {
  const response = await login(server, DEMO);
  const cookie = response.cookies.find(({ name }) => name === SESSION_COOKIE);
  if (!cookie) {
    throw new Error("login set no session cookie");
  }
  return cookie.value;
};

const errorOf = (body: string) => {
  const { error } = JSON.parse(body) as TrpcErrorBody;
  return {
    message: error.message,
    code: error.data.code,
    reason: error.data.reason,
  };
};

describe("auth.login", () => {
  it("correct credentials set an httpOnly session cookie and auth.me returns the email", async () => {
    const server = await serverFor(buildDemoContainer());

    const response = await login(server, DEMO);

    expect(response.statusCode).toBe(200);
    const cookie = response.cookies.find(({ name }) => name === SESSION_COOKIE);
    expect(cookie).toMatchObject({
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
      maxAge: 8 * 60 * 60,
    });
    expect(cookie?.secure).toBeUndefined();
    const meResponse = await me(server, cookie?.value);
    expect(JSON.parse(meResponse.body).result.data).toEqual({
      email: DEMO.email,
    });
  });

  it("matches the email case-insensitively", async () => {
    const server = await serverFor(buildDemoContainer());

    const response = await login(server, {
      ...DEMO,
      email: "Demo@ModernFi.test",
    });

    expect(response.statusCode).toBe(200);
  });

  it("marks the cookie Secure when the server runs in production", async () => {
    const server = await serverFor(buildDemoContainer(), {
      isSecureCookie: true,
    });

    const response = await login(server, DEMO);

    const cookie = response.cookies.find(({ name }) => name === SESSION_COOKIE);
    expect(cookie?.secure).toBe(true);
  });

  it("a wrong password and an unknown email fail identically, with no cookie", async () => {
    const server = await serverFor(buildDemoContainer());

    const wrongPassword = await login(server, { ...DEMO, password: "nope" });
    const unknownEmail = await login(server, {
      email: "nobody@modernfi.test",
      password: DEMO.password,
    });

    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownEmail.statusCode).toBe(wrongPassword.statusCode);
    expect(errorOf(wrongPassword.body)).toEqual({
      message: "Invalid email or password",
      code: "UNAUTHORIZED",
      reason: "InvalidCredentialsError",
    });
    expect(errorOf(unknownEmail.body)).toEqual(errorOf(wrongPassword.body));
    expect(wrongPassword.cookies).toEqual([]);
    expect(unknownEmail.cookies).toEqual([]);
  });
});

describe("protected procedures", () => {
  it("are UNAUTHORIZED with no session cookie", async () => {
    const server = await serverFor(buildDemoContainer());

    const response = await me(server);

    expect(response.statusCode).toBe(401);
    expect(errorOf(response.body).code).toBe("UNAUTHORIZED");
  });

  it("are UNAUTHORIZED with a tampered session cookie", async () => {
    const server = await serverFor(buildDemoContainer());
    const token = await sessionTokenFrom(server);
    const [header, , signature] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: "someone-else", exp: 9_999_999_999 }),
    ).toString("base64url");

    const response = await me(
      server,
      `${header}.${forgedPayload}.${signature}`,
    );

    expect(response.statusCode).toBe(401);
    expect(errorOf(response.body).code).toBe("UNAUTHORIZED");
  });

  it("accept a session just before 8 hours and reject it once 8 hours pass", async () => {
    const container = buildDemoContainer();
    const token = await sessionTokenFrom(await serverFor(container));

    const stillValid = await me(
      await serverFor(laterContainer(container, 8 * HOUR_MS - 60_000)),
      token,
    );
    const expired = await me(
      await serverFor(laterContainer(container, 8 * HOUR_MS + 1_000)),
      token,
    );

    expect(stillValid.statusCode).toBe(200);
    expect(expired.statusCode).toBe(401);
    expect(errorOf(expired.body).code).toBe("UNAUTHORIZED");
  });
  it("are UNAUTHORIZED when the token's user no longer exists", async () => {
    // Same secret, fresh database: like deleting data/app.db and restarting.
    const token = await sessionTokenFrom(await serverFor(buildDemoContainer()));
    const resetServer = await serverFor(buildDemoContainer());

    const response = await me(resetServer, token);

    expect(response.statusCode).toBe(401);
    expect(errorOf(response.body).code).toBe("UNAUTHORIZED");
  });
});

describe("auth.logout", () => {
  it("clears the session cookie", async () => {
    const server = await serverFor(buildDemoContainer());
    const token = await sessionTokenFrom(server);

    const response = await server.inject({
      method: "POST",
      url: "/trpc/auth.logout",
      headers: { "content-type": "application/json" },
      payload: "{}",
      cookies: { [SESSION_COOKIE]: token },
    });

    expect(response.statusCode).toBe(200);
    const cookie = response.cookies.find(({ name }) => name === SESSION_COOKIE);
    expect(cookie).toMatchObject({ value: "", path: "/", httpOnly: true });
    expect(cookie?.expires?.getTime()).toBeLessThanOrEqual(Date.now());
  });
});
