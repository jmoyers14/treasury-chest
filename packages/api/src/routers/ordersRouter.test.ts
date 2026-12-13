import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { DependencyContainer } from "tsyringe";
import { describe, expect, it } from "vitest";
import { SESSION_COOKIE_NAME } from "../config.ts";
import type {
  Curve,
  CurveRepository,
} from "../data-access/repositories/CurveRepository/CurveRepository.ts";
import { CURVE_REPOSITORY_TOKEN } from "../data-access/tokens.ts";
import { buildServer } from "../server.ts";
import type { AuthService } from "../services/AuthService/AuthService.ts";
import type { IngestionService } from "../services/IngestionService/IngestionService.ts";
import {
  AUTH_SERVICE_TOKEN,
  INGESTION_SERVICE_TOKEN,
} from "../services/tokens.ts";
import { CURVE_SOURCE_TOKEN } from "../integrations/tokens.ts";
import { FixtureCurveSource } from "../testing/FixtureCurveSource.ts";
import { buildTestContainer } from "../testing/testContainer.ts";

const DEMO = { email: "demo@modernfi.test", password: "chest-ledger-4417" };

interface TrpcErrorBody {
  error: {
    message: string;
    data: { code: string; reason: string | null; curve: Curve | null };
  };
}

/** A server over December's curves, with the demo user. */
const buildDeskServer = async () => {
  const container = buildTestContainer();
  container.registerInstance(
    CURVE_SOURCE_TOKEN,
    new FixtureCurveSource({ "2026": "treasury-2026-12.xml" }),
  );
  await container.resolve<IngestionService>(INGESTION_SERVICE_TOKEN).run();
  container.resolve<AuthService>(AUTH_SERVICE_TOKEN).ensureDemoUser();
  const server = await buildServer({
    container,
    isSecureCookie: false,
    logger: false,
  });
  return { container, server };
};

const storeCurve = (
  container: DependencyContainer,
  asOf: string,
  points: Curve["points"],
): Curve =>
  container.resolve<CurveRepository>(CURVE_REPOSITORY_TOKEN).insert({
    snapshotId: randomUUID(),
    asOf,
    fetchedAt: `${asOf}T21:00:00.000Z`,
    source: "treasury_par_daily",
    points,
  });

const sessionFrom = async (
  server: FastifyInstance,
  procedure: "auth.login" | "auth.register",
  credentials: typeof DEMO,
): Promise<string> => {
  const response = await server.inject({
    method: "POST",
    url: `/trpc/${procedure}`,
    payload: credentials,
  });
  const cookie = response.cookies.find(
    ({ name }) => name === SESSION_COOKIE_NAME,
  );
  if (!cookie) {
    throw new Error(`${procedure} set no session cookie`);
  }
  return cookie.value;
};

const latestSnapshotId = async (server: FastifyInstance): Promise<string> => {
  const response = await server.inject({
    method: "GET",
    url: "/trpc/curves.latest",
  });
  return JSON.parse(response.body).result.data.snapshotId;
};

const place = (
  server: FastifyInstance,
  session: string | null,
  input: Record<string, unknown>,
) =>
  server.inject({
    method: "POST",
    url: "/trpc/orders.place",
    payload: input,
    cookies: session ? { [SESSION_COOKIE_NAME]: session } : {},
  });

const list = async (server: FastifyInstance, session: string) => {
  const response = await server.inject({
    method: "GET",
    url: "/trpc/orders.list",
    cookies: { [SESSION_COOKIE_NAME]: session },
  });
  return JSON.parse(response.body).result.data as { id: string }[];
};

const errorOf = (body: string) => (JSON.parse(body) as TrpcErrorBody).error;

const orderInput = (snapshotId: string, overrides = {}) => ({
  term: "3M",
  amountCents: 500_000_000,
  snapshotId,
  idempotencyKey: randomUUID(),
  ...overrides,
});

describe("orders router", () => {
  it("orders.place prices the order and orders.list returns it with its estimated interest", async () => {
    const { server } = await buildDeskServer();
    const session = await sessionFrom(server, "auth.login", DEMO);
    const snapshotId = await latestSnapshotId(server);

    const response = await place(server, session, orderInput(snapshotId));

    expect(response.statusCode).toBe(200);
    const order = JSON.parse(response.body).result.data;
    expect(order).toMatchObject({
      term: "3M",
      yieldBps: 437,
      asOf: "2026-12-11",
      estimatedInterestCents: 5_462_500,
    });
    expect(await list(server, session)).toEqual([order]);
  });

  it("a stale quote is CONFLICT with reason StaleQuoteError and the latest curve in data.curve", async () => {
    const { container, server } = await buildDeskServer();
    const session = await sessionFrom(server, "auth.login", DEMO);
    const quoted = await latestSnapshotId(server);
    const newer = storeCurve(container, "2026-12-14", [
      { term: "3M", yieldBps: 441 },
    ]);

    const response = await place(server, session, orderInput(quoted));

    expect(response.statusCode).toBe(409);
    const { data } = errorOf(response.body);
    expect(data.code).toBe("CONFLICT");
    expect(data.reason).toBe("StaleQuoteError");
    expect(data.curve).toEqual(newer);
  });

  it("stale rates are PRECONDITION_FAILED with reason StaleRatesError", async () => {
    const container = buildTestContainer();
    container.resolve<AuthService>(AUTH_SERVICE_TOKEN).ensureDemoUser();
    const old = storeCurve(container, "2026-12-08", [
      { term: "3M", yieldBps: 437 },
    ]);
    const server = await buildServer({
      container,
      isSecureCookie: false,
      logger: false,
    });
    const session = await sessionFrom(server, "auth.login", DEMO);

    const response = await place(server, session, orderInput(old.snapshotId));

    expect(response.statusCode).toBe(412);
    expect(errorOf(response.body)).toMatchObject({
      message: "Rates are more than 3 business days old.",
      data: { code: "PRECONDITION_FAILED", reason: "StaleRatesError" },
    });
  });

  it("a term missing from the snapshot is UNPROCESSABLE_CONTENT with reason TermUnavailableError", async () => {
    const { container, server } = await buildDeskServer();
    const session = await sessionFrom(server, "auth.login", DEMO);
    const without15M = storeCurve(container, "2026-12-14", [
      { term: "3M", yieldBps: 437 },
    ]);

    const response = await place(
      server,
      session,
      orderInput(without15M.snapshotId, { term: "1.5M" }),
    );

    expect(response.statusCode).toBe(422);
    expect(errorOf(response.body).data).toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      reason: "TermUnavailableError",
    });
  });

  it("a reused key for a different amount is BAD_REQUEST with reason IdempotencyMismatchError", async () => {
    const { server } = await buildDeskServer();
    const session = await sessionFrom(server, "auth.login", DEMO);
    const input = orderInput(await latestSnapshotId(server));
    await place(server, session, input);

    const response = await place(server, session, {
      ...input,
      amountCents: 100_000_000,
    });

    expect(response.statusCode).toBe(400);
    expect(errorOf(response.body).data).toMatchObject({
      code: "BAD_REQUEST",
      reason: "IdempotencyMismatchError",
    });
  });

  it("rejects a yield or a user id from the client before placing anything", async () => {
    const { server } = await buildDeskServer();
    const session = await sessionFrom(server, "auth.login", DEMO);
    const snapshotId = await latestSnapshotId(server);

    const withYield = await place(server, session, {
      ...orderInput(snapshotId),
      yieldBps: 1,
    });
    const withUserId = await place(server, session, {
      ...orderInput(snapshotId),
      userId: randomUUID(),
    });

    expect(withYield.statusCode).toBe(400);
    expect(withUserId.statusCode).toBe(400);
    expect(errorOf(withYield.body).data.reason).toBeNull();
    expect(await list(server, session)).toEqual([]);
  });

  it("orders.place and orders.list are UNAUTHORIZED with no session", async () => {
    const { server } = await buildDeskServer();

    const placed = await place(
      server,
      null,
      orderInput(await latestSnapshotId(server)),
    );
    const listed = await server.inject({
      method: "GET",
      url: "/trpc/orders.list",
    });

    expect(placed.statusCode).toBe(401);
    expect(listed.statusCode).toBe(401);
  });

  it("a user created with auth.register sees none of the demo user's orders, and their retry of its key makes their own", async () => {
    const { server } = await buildDeskServer();
    const demoSession = await sessionFrom(server, "auth.login", DEMO);
    const input = orderInput(await latestSnapshotId(server));
    await place(server, demoSession, input);
    const demoOrders = await list(server, demoSession);
    const otherSession = await sessionFrom(server, "auth.register", {
      email: "other@example.test",
      password: "correct-horse",
    });

    const otherListBefore = await list(server, otherSession);
    const otherPlaced = await place(server, otherSession, input);

    expect(otherListBefore).toEqual([]);
    const otherOrder = JSON.parse(otherPlaced.body).result.data;
    expect(otherOrder.id).not.toBe(demoOrders[0]?.id);
    expect(await list(server, demoSession)).toEqual(demoOrders);
    expect(await list(server, otherSession)).toEqual([otherOrder]);
  });
});
