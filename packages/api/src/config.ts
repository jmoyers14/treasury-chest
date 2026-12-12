import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// Worked out from this file, never from cwd: `npm run dev` starts in
// packages/api while scripts start at the root, and a cwd-relative path would
// quietly create a second database.
const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const DEFAULT_DATABASE_PATH = "data/app.db";
const PORT_SCHEMA = z.coerce.number().int().positive().default(3000);

export interface ServerConfig {
  databasePath: string;
  port: number;
  /** Null when `JWT_SECRET` is unset; the server then generates one per run. */
  jwtSecret: string | null;
  isProduction: boolean;
}

/** `DATABASE_PATH` overrides the default; a relative override is read from the repo root too. */
export const databasePathFor = (env: NodeJS.ProcessEnv): string =>
  path.resolve(REPO_ROOT, env.DATABASE_PATH || DEFAULT_DATABASE_PATH);

export const serverConfigFor = (env: NodeJS.ProcessEnv): ServerConfig => ({
  databasePath: databasePathFor(env),
  port: PORT_SCHEMA.parse(env.PORT),
  jwtSecret: env.JWT_SECRET || null,
  isProduction: env.NODE_ENV === "production",
});
