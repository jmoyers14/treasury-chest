import { describe, expect, it, vi } from "vitest";
import { CURVE_SOURCE_TOKEN } from "./integrations/tokens.ts";
import { buildServer } from "./server.ts";
import { buildTestContainer } from "./testing/testContainer.ts";
import { UnreachableCurveSource } from "./testing/UnreachableCurveSource.ts";

const serverWithUnreachableTreasury = () => {
  const container = buildTestContainer();
  container.registerInstance(CURVE_SOURCE_TOKEN, new UnreachableCurveSource());
  return buildServer({ container, isSecureCookie: false, logger: false });
};

describe("request error logging", () => {
  it("warns once when curves.refresh can't reach Treasury", async () => {
    const server = await serverWithUnreachableTreasury();
    const warn = vi.spyOn(server.log, "warn");
    const error = vi.spyOn(server.log, "error");

    const response = await server.inject({
      method: "POST",
      url: "/trpc/curves.refresh",
      payload: {},
    });

    expect(response.statusCode).toBe(502);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]).toEqual([
      expect.objectContaining({ path: "curves.refresh" }),
      expect.stringContaining("Treasury"),
    ]);
    expect(error).not.toHaveBeenCalled();
  });

  it("doesn't log an expected client error such as UNAUTHORIZED", async () => {
    const server = await serverWithUnreachableTreasury();
    const warn = vi.spyOn(server.log, "warn");
    const error = vi.spyOn(server.log, "error");

    const response = await server.inject({
      method: "GET",
      url: "/trpc/auth.me",
    });

    expect(response.statusCode).toBe(401);
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});
