import { TRPCError } from "@trpc/server";
import { describe, expect, it } from "vitest";
import type { Context } from "./context.ts";
import { servicesFrom } from "./createContext.ts";
import { appRouter } from "./router.ts";
import { USER_SERVICE_TOKEN } from "./services/tokens.ts";
import type { UserService } from "./services/UserService/UserService.ts";
import { buildTestContainer } from "./testing/testContainer.ts";
import { createCallerFactory } from "./trpc.ts";

const createCaller = createCallerFactory(appRouter);

const contextFor = (userId: string | null): Context => ({
  userId,
  services: servicesFrom(buildTestContainer()),
});

describe("protectedProcedure", () => {
  it("rejects a caller with no user as UNAUTHORIZED", async () => {
    const caller = createCaller(contextFor(null));

    const error = await caller.auth.me().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(TRPCError);
    expect((error as TRPCError).code).toBe("UNAUTHORIZED");
  });

  it("auth.me returns the signed-in user's email", async () => {
    const container = buildTestContainer();
    const userService = container.resolve<UserService>(USER_SERVICE_TOKEN);
    const demoUser = userService.ensureDemoUser();
    const caller = createCaller({
      userId: demoUser.id,
      services: servicesFrom(container),
    });

    const me = await caller.auth.me();

    expect(me).toEqual({ email: "demo@modernfi.test" });
  });
});
