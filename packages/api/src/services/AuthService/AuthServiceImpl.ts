import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { errors, jwtVerify, SignJWT } from "jose";
import { inject, injectable } from "tsyringe";
import {
  TRANSACTION_TOKEN,
  USER_REPOSITORY_TOKEN,
} from "../../data-access/tokens.ts";
import type { Transaction } from "../../data-access/Transaction/Transaction.ts";
import type {
  User,
  UserRepository,
} from "../../data-access/repositories/UserRepository/UserRepository.ts";
import type { Clock } from "../../integrations/Clock/Clock.ts";
import { CLOCK_TOKEN } from "../../integrations/tokens.ts";
import { EmailTakenError, InvalidCredentialsError } from "../errors.ts";
import { SESSION_SECRET_TOKEN } from "../tokens.ts";
import {
  type AuthService,
  type Credentials,
  SESSION_DURATION_SECONDS,
  type Session,
} from "./AuthService.ts";

const DEMO_EMAIL = "demo@modernfi.test";
const DEMO_PASSWORD = "chest-ledger-4417";
const SALT_BYTES = 16;
const HASH_BYTES = 64;
const JWT_ALGORITHM = "HS256";

@injectable()
export class AuthServiceImpl implements AuthService {
  private readonly jwtKey: Uint8Array;
  // Checked against when the email is unknown, so that path costs one scrypt
  // too and response time doesn't reveal which emails exist.
  private readonly unknownUserHash: string;

  constructor(
    @inject(TRANSACTION_TOKEN) private readonly transaction: Transaction,
    @inject(USER_REPOSITORY_TOKEN)
    private readonly userRepository: UserRepository,
    @inject(CLOCK_TOKEN) private readonly clock: Clock,
    @inject(SESSION_SECRET_TOKEN) sessionSecret: string,
  ) {
    this.jwtKey = new TextEncoder().encode(sessionSecret);
    this.unknownUserHash = this.hashFor(randomUUID());
  }

  /**
   * Creates the demo user on first run and returns it. Later runs return the
   * existing one, resetting its password to DEMO_PASSWORD if the stored hash
   * no longer matches, so a database made with an older demo password still
   * signs in. The id is kept, so the demo user's orders stay with it.
   */
  ensureDemoUser(): User {
    return this.transaction.run(() => {
      const existing = this.userRepository.byEmail(DEMO_EMAIL);
      if (!existing) {
        return this.userRepository.insert({
          id: randomUUID(),
          email: DEMO_EMAIL,
          passwordHash: this.hashFor(DEMO_PASSWORD),
          createdAt: this.clock.now().toISOString(),
        });
      }
      if (this.isPasswordMatch(DEMO_PASSWORD, existing.passwordHash)) {
        return existing;
      }
      const passwordHash = this.hashFor(DEMO_PASSWORD);
      this.userRepository.updatePasswordHash(existing.id, passwordHash);
      return { ...existing, passwordHash };
    });
  }

  async register({ email, password }: Credentials): Promise<Session> {
    const passwordHash = this.hashFor(password);
    const user = this.transaction.run(() => {
      // byEmail matches through the column's COLLATE NOCASE, so a different
      // case of an existing email is taken too.
      if (this.userRepository.byEmail(email)) {
        throw new EmailTakenError();
      }
      return this.userRepository.insert({
        id: randomUUID(),
        email,
        passwordHash,
        createdAt: this.clock.now().toISOString(),
      });
    });
    const token = await this.tokenFor(user.id);
    return { user, token };
  }

  async login({ email, password }: Credentials): Promise<Session> {
    const user = this.requireUserFor({ email, password });
    const token = await this.tokenFor(user.id);
    return { user, token };
  }

  async userIdFor(token: string): Promise<string | null> {
    const userId = await this.verifiedUserIdFor(token);
    if (!userId) {
      return null;
    }
    // A validly signed token can outlive its user: deleting data/app.db (the
    // documented reset) recreates the demo user under a new id.
    return this.userRepository.byId(userId) ? userId : null;
  }

  byId(userId: string): User | null {
    return this.userRepository.byId(userId);
  }

  private requireUserFor({ email, password }: Credentials): User {
    const user = this.userRepository.byEmail(email);
    const isMatch = this.isPasswordMatch(
      password,
      user?.passwordHash ?? this.unknownUserHash,
    );
    if (!user || !isMatch) {
      throw new InvalidCredentialsError();
    }
    return user;
  }

  private async tokenFor(userId: string): Promise<string> {
    const issuedAtSeconds = Math.floor(this.clock.now().getTime() / 1000);
    return new SignJWT()
      .setProtectedHeader({ alg: JWT_ALGORITHM })
      .setSubject(userId)
      .setIssuedAt(issuedAtSeconds)
      .setExpirationTime(issuedAtSeconds + SESSION_DURATION_SECONDS)
      .sign(this.jwtKey);
  }

  /** The token's subject, or null when it is expired, tampered with or malformed. */
  private async verifiedUserIdFor(token: string): Promise<string | null> {
    try {
      const { payload } = await jwtVerify(token, this.jwtKey, {
        algorithms: [JWT_ALGORITHM],
        currentDate: this.clock.now(),
      });
      return payload.sub ?? null;
    } catch (error) {
      // A bad or expired token just means "signed out"; anything else is a bug.
      if (error instanceof errors.JOSEError) {
        return null;
      }
      throw error;
    }
  }

  /** Stored as `scrypt$<saltB64>$<hashB64>`: the salt travels with the hash, so this one string is enough to verify a password. */
  private hashFor(password: string): string {
    const salt = randomBytes(SALT_BYTES);
    const hash = scryptSync(password, salt, HASH_BYTES);
    return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
  }

  private isPasswordMatch(password: string, storedHash: string): boolean {
    const [scheme, saltB64, hashB64] = storedHash.split("$");
    if (scheme !== "scrypt" || !saltB64 || !hashB64) {
      return false;
    }
    const expected = Buffer.from(hashB64, "base64");
    const actual = scryptSync(
      password,
      Buffer.from(saltB64, "base64"),
      expected.length,
    );
    return timingSafeEqual(actual, expected);
  }
}
