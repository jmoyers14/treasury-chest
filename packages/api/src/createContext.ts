import type { CookieSerializeOptions } from "@fastify/cookie";
import type { CreateFastifyContextOptions } from "@trpc/server/adapters/fastify";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { DependencyContainer } from "tsyringe";
import type { Context, SessionCookie } from "./context.ts";
import {
  SESSION_DURATION_SECONDS,
  type SessionService,
} from "./services/SessionService/SessionService.ts";
import {
  SESSION_SERVICE_TOKEN,
  USER_SERVICE_TOKEN,
} from "./services/tokens.ts";
import type { UserService } from "./services/UserService/UserService.ts";

export const SESSION_COOKIE = "session";

export interface ContextOptions {
  container: DependencyContainer;
  /** `Secure` cookies only reach the server over HTTPS, so production only. */
  isSecureCookie: boolean;
}

/** Lives apart from the Context type so only the server entry imports the container. */
export const createContextFactory = ({
  container,
  isSecureCookie,
}: ContextOptions) => {
  const services = {
    userService: container.resolve<UserService>(USER_SERVICE_TOKEN),
    sessionService: container.resolve<SessionService>(SESSION_SERVICE_TOKEN),
  };
  const cookieOptions: CookieSerializeOptions = {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookie,
  };

  // The one place a request becomes a user: a missing, expired or tampered
  // cookie is no user, and protectedProcedure turns that into UNAUTHORIZED.
  const resolveUserId = async (req: FastifyRequest): Promise<string | null> => {
    const token = req.cookies[SESSION_COOKIE];
    if (!token) {
      return null;
    }
    const userId = await services.sessionService.userIdFor(token);
    if (!userId) {
      return null;
    }
    // A validly signed token can outlive its user: deleting data/app.db (the
    // documented reset) recreates the demo user under a new id.
    return services.userService.byId(userId) ? userId : null;
  };

  const sessionCookieFor = (res: FastifyReply): SessionCookie => ({
    set: (token) => {
      res.setCookie(SESSION_COOKIE, token, {
        ...cookieOptions,
        maxAge: SESSION_DURATION_SECONDS,
      });
    },
    clear: () => {
      res.clearCookie(SESSION_COOKIE, cookieOptions);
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
