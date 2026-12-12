import type { CookieSerializeOptions } from "@fastify/cookie";
import type { CreateFastifyContextOptions } from "@trpc/server/adapters/fastify";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { DependencyContainer } from "tsyringe";
import type { Context, Services, SessionCookie } from "./context.ts";
import {
  type AuthService,
  SESSION_DURATION_SECONDS,
} from "./services/AuthService/AuthService.ts";
import type { CurveService } from "./services/CurveService/CurveService.ts";
import type { IngestionService } from "./services/IngestionService/IngestionService.ts";
import type { OrderService } from "./services/OrderService/OrderService.ts";
import {
  AUTH_SERVICE_TOKEN,
  CURVE_SERVICE_TOKEN,
  INGESTION_SERVICE_TOKEN,
  ORDER_SERVICE_TOKEN,
} from "./services/tokens.ts";

/** The session cookie's name when the server is given none, as in tests. */
export const SESSION_COOKIE = "session";

export interface ContextOptions {
  container: DependencyContainer;
  /** `Secure` cookies only reach the server over HTTPS, so production only. */
  isSecureCookie: boolean;
  sessionCookieName?: string;
}

/** Everything a procedure may call, resolved once per process. */
export const servicesFrom = (container: DependencyContainer): Services => ({
  authService: container.resolve<AuthService>(AUTH_SERVICE_TOKEN),
  curveService: container.resolve<CurveService>(CURVE_SERVICE_TOKEN),
  ingestionService: container.resolve<IngestionService>(
    INGESTION_SERVICE_TOKEN,
  ),
  orderService: container.resolve<OrderService>(ORDER_SERVICE_TOKEN),
});

/** Lives apart from the Context type so only the server entry imports the container. */
export const createContextFactory = ({
  container,
  isSecureCookie,
  sessionCookieName = SESSION_COOKIE,
}: ContextOptions) => {
  const services = servicesFrom(container);
  const cookieOptions: CookieSerializeOptions = {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookie,
  };

  // The one place a request becomes a user: a cookie that is missing, expired,
  // tampered with or names a deleted user is no user, and protectedProcedure
  // turns that into UNAUTHORIZED.
  const resolveUserId = async (req: FastifyRequest): Promise<string | null> => {
    const token = req.cookies[sessionCookieName];
    if (!token) {
      return null;
    }
    return services.authService.userIdFor(token);
  };

  const sessionCookieFor = (res: FastifyReply): SessionCookie => ({
    set: (token) => {
      res.setCookie(sessionCookieName, token, {
        ...cookieOptions,
        maxAge: SESSION_DURATION_SECONDS,
      });
    },
    clear: () => {
      res.clearCookie(sessionCookieName, cookieOptions);
    },
  });

  return async ({
    req,
    res,
  }: CreateFastifyContextOptions): Promise<Context> => ({
    userId: await resolveUserId(req),
    sessionCookie: sessionCookieFor(res),
    services,
  });
};
