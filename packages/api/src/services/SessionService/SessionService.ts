export const SESSION_DURATION_SECONDS = 8 * 60 * 60;

/** Signs and verifies the session token the auth cookie carries. */
export interface SessionService {
  tokenFor(userId: string): Promise<string>;
  /** The token's user id, or null when it is expired, tampered with or malformed. */
  userIdFor(token: string): Promise<string | null>;
}
