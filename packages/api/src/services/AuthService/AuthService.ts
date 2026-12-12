import type { User } from "../../data-access/repositories/UserRepository/UserRepository.ts";

export const SESSION_DURATION_SECONDS = 8 * 60 * 60;

export interface Credentials {
  email: string;
  password: string;
}

export interface Session {
  user: User;
  /** The signed session token the auth cookie carries. */
  token: string;
}

/** Who the user is: the demo account, registration, password checks and session tokens. */
export interface AuthService {
  ensureDemoUser(): User;
  /** Creates a user and issues a session token, as login does; throws EmailTakenError. */
  register(credentials: Credentials): Promise<Session>;
  /** Checks the password and issues a session token; throws InvalidCredentialsError. */
  login(credentials: Credentials): Promise<Session>;
  /** The signed-in user's id, or null if the token is expired, tampered with, or the user no longer exists. */
  userIdFor(token: string): Promise<string | null>;
  byId(userId: string): User | null;
}
