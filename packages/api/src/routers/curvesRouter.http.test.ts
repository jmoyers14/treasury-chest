import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { describe, expect, it } from "vitest";
import { servicesFrom } from "../createContext.ts";
import { CURVE_SOURCE_TOKEN } from "../integrations/tokens.ts";
import { appRouter } from "../router.ts";
import { NO_SESSION_COOKIE } from "../testing/noSessionCookie.ts";
import { buildTestContainer } from "../testing/testContainer.ts";
import { UnreachableCurveSource } from "../testing/UnreachableCurveSource.ts";

interface ErrorBody {
  error: { data: { code: string; httpStatus: number; reason: string | null } };
}

// Through the HTTP handler rather than a caller, because the error formatter
// that sets data.reason only runs when an error is serialized for a client.
const postTo = async (path: string): Promise<Response> => {
  const container = buildTestContainer();
  container.registerInstance(CURVE_SOURCE_TOKEN, new UnreachableCurveSource());
  return fetchRequestHandler({
    endpoint: "/trpc",
    req: new Request(`http://localhost/trpc/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
    }),
    router: appRouter,
    createContext: () => ({
      userId: null,
      sessionCookie: NO_SESSION_COOKIE,
      services: servicesFrom(container),
    }),
  });
};

describe("curves router over HTTP", () => {
  it("curves.refresh reports an unreachable Treasury as BAD_GATEWAY with reason TreasuryUnavailableError", async () => {
    const response = await postTo("curves.refresh");

    const body = (await response.json()) as ErrorBody;
    expect(response.status).toBe(502);
    expect(body.error.data).toMatchObject({
      code: "BAD_GATEWAY",
      reason: "TreasuryUnavailableError",
    });
  });
});
