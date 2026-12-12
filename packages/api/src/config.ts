import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// Worked out from this file, never from cwd: `npm run dev` starts in
// packages/api while scripts start at the root, and a cwd-relative path would
// quietly create a second database.
const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const DEFAULT_DATABASE_PATH = "data/app.db";
const PORT_SCHEMA = z.coerce.number().int().positive().default(3000);
/** The session cookie's name in production, and the stem of the dev name. */
export const SESSION_COOKIE_NAME = "session";

export interface ServerConfig {
  databasePath: string;
  port: number;
  /** Null when `JWT_SECRET` is unset; the server then generates one per run. */
  jwtSecret: string | null;
  isProduction: boolean;
  sessionCookieName: string;
}

/** `DATABASE_PATH` overrides the default; a relative override is read from the repo root too. */
export const databasePathFor = (env: NodeJS.ProcessEnv): string =>
  path.resolve(REPO_ROOT, env.DATABASE_PATH || DEFAULT_DATABASE_PATH);

export const serverConfigFor = (env: NodeJS.ProcessEnv): ServerConfig => {
  const port = PORT_SCHEMA.parse(env.PORT);
  const isProduction = env.NODE_ENV === "production";
  return {
    databasePath: databasePathFor(env),
    port,
    jwtSecret: env.JWT_SECRET || null,
    isProduction,
    // Cookies aren't scoped by port, so two copies of the app on localhost
    // (worktrees) would sign each other out under one shared name.
    sessionCookieName: isProduction
      ? SESSION_COOKIE_NAME
      : `${SESSION_COOKIE_NAME}-${port}`,
  };
};
