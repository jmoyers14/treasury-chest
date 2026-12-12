import type { SessionCookie } from "../context.ts";

/** For tests that call procedures directly, with no HTTP response to write a cookie on. */
export const NO_SESSION_COOKIE: SessionCookie = {
  set: () => {},
  clear: () => {},
};
