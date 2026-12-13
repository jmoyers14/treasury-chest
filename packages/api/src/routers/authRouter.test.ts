import type { FastifyInstance } from "fastify";
import type { DependencyContainer } from "tsyringe";
import { describe, expect, it } from "vitest";
import { SESSION_COOKIE_NAME } from "../config.ts";
import { buildServer } from "../server.ts";
import type { AuthService } from "../services/AuthService/AuthService.ts";
import { AUTH_SERVICE_TOKEN } from "../services/tokens.ts";
import { buildTestContainer } from "../testing/testContainer.ts";

const DEMO = { email: "demo@modernfi.test", password: "chest-ledger-4417" };
const NEW_USER = { email: "new.user@example.test", password: "correct-horse" };

interface TrpcErrorBody {
  error: { message: string; data: { code: string; reason: string | null } };
}

const buildDemoContainer = (): DependencyContainer => {
  const container = buildTestContainer();
  container.resolve<AuthService>(AUTH_SERVICE_TOKEN).ensureDemoUser();
  return container;
};

const serverFor = (
  container: DependencyContainer,
  { isSecureCookie = false } = {},
): Promise<FastifyInstance> =>
  buildServer({ container, isSecureCookie, logger: false });

const login = (server: FastifyInstance, credentials: typeof DEMO) =>
  server.inject({
    method: "POST",
    url: "/trpc/auth.login",
    payload: credentials,
  });

const register = (server: FastifyInstance, credentials: typeof DEMO) =>
  server.inject({
    method: "POST",
    url: "/trpc/auth.register",
    payload: credentials,
  });

const me = (server: FastifyInstance, sessionToken?: string) =>
  server.inject({
    method: "GET",
    url: "/trpc/auth.me",
    cookies: sessionToken ? { [SESSION_COOKIE_NAME]: sessionToken } : {},
  });

const sessionTokenFrom = async (server: FastifyInstance): Promise<string> => {
  const response = await login(server, DEMO);
  const cookie = response.cookies.find(
    ({ name }) => name === SESSION_COOKIE_NAME,
  );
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

describe("auth.register", () => {
  it("creates the user, sets the session cookie and auth.me returns the email", async () => {
    const server = await serverFor(buildDemoContainer());

    const response = await register(server, NEW_USER);

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).result.data).toEqual({
      email: NEW_USER.email,
    });
    const cookie = response.cookies.find(
      ({ name }) => name === SESSION_COOKIE_NAME,
    );
    expect(cookie).toMatchObject({
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
      maxAge: 8 * 60 * 60,
    });
    const meResponse = await me(server, cookie?.value);
    expect(JSON.parse(meResponse.body).result.data).toEqual({
      email: NEW_USER.email,
    });
  });

  it("the new user can then log in", async () => {
    const server = await serverFor(buildDemoContainer());
    await register(server, NEW_USER);

    const response = await login(server, NEW_USER);

    expect(response.statusCode).toBe(200);
  });

  it("an email that already has a user, in any case, is a CONFLICT with no cookie", async () => {
    const server = await serverFor(buildDemoContainer());

    const response = await register(server, {
      ...NEW_USER,
      email: "DEMO@modernfi.test",
    });

    expect(response.statusCode).toBe(409);
    expect(errorOf(response.body)).toEqual({
      message: "An account with that email already exists.",
      code: "CONFLICT",
      reason: "EmailTakenError",
    });
    expect(response.cookies).toEqual([]);
  });

  it("rejects a password under 8 characters and a malformed email before creating a user", async () => {
    const server = await serverFor(buildDemoContainer());

    const shortPassword = await register(server, {
      ...NEW_USER,
      password: "1234567",
    });
    const malformedEmail = await register(server, {
      ...NEW_USER,
      email: "new.user@",
    });

    expect(shortPassword.statusCode).toBe(400);
    expect(errorOf(shortPassword.body).code).toBe("BAD_REQUEST");
    expect(malformedEmail.statusCode).toBe(400);
    expect(errorOf(malformedEmail.body).code).toBe("BAD_REQUEST");
    expect(shortPassword.cookies).toEqual([]);
    expect(malformedEmail.cookies).toEqual([]);
    const loginAfter = await login(server, NEW_USER);
    expect(loginAfter.statusCode).toBe(401);
  });
});

describe("auth.login", () => {
  it("correct credentials set an httpOnly session cookie and auth.me returns the email", async () => {
    const server = await serverFor(buildDemoContainer());

    const response = await login(server, DEMO);

    expect(response.statusCode).toBe(200);
    const cookie = response.cookies.find(
      ({ name }) => name === SESSION_COOKIE_NAME,
    );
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

    const cookie = response.cookies.find(
      ({ name }) => name === SESSION_COOKIE_NAME,
    );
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

describe("session cookie name", () => {
  it("the server sets and reads the session cookie under the name it is given", async () => {
    const server = await buildServer({
      container: buildDemoContainer(),
      isSecureCookie: false,
      logger: false,
      sessionCookieName: "session-3100",
    });

    const loginResponse = await login(server, DEMO);
    const cookie = loginResponse.cookies.find(
      ({ name }) => name === "session-3100",
    );
    const meResponse = await server.inject({
      method: "GET",
      url: "/trpc/auth.me",
      cookies: { "session-3100": cookie?.value ?? "" },
    });

    expect(cookie).toBeDefined();
    expect(JSON.parse(meResponse.body).result.data).toEqual({
      email: DEMO.email,
    });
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
      cookies: { [SESSION_COOKIE_NAME]: token },
    });

    expect(response.statusCode).toBe(200);
    const cookie = response.cookies.find(
      ({ name }) => name === SESSION_COOKIE_NAME,
    );
    expect(cookie).toMatchObject({ value: "", path: "/", httpOnly: true });
    expect(cookie?.expires?.getTime()).toBeLessThanOrEqual(Date.now());
  });
});
