import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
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
import { InvalidCredentialsError } from "../errors.ts";
import type { Credentials, UserService } from "./UserService.ts";

const DEMO_EMAIL = "demo@modernfi.test";
const DEMO_PASSWORD = "demo1234";
const SALT_BYTES = 16;
const HASH_BYTES = 64;

@injectable()
export class UserServiceImpl implements UserService {
  // Checked against when the email is unknown, so that path costs one scrypt
  // too and response time doesn't reveal which emails exist.
  private readonly unknownUserHash = hashFor(randomUUID());

  constructor(
    @inject(TRANSACTION_TOKEN) private readonly transaction: Transaction,
    @inject(USER_REPOSITORY_TOKEN)
    private readonly userRepository: UserRepository,
    @inject(CLOCK_TOKEN) private readonly clock: Clock,
  ) {}

  /** Creates the demo user on first run and returns it; later runs return the existing one. */
  ensureDemoUser(): User {
    return this.transaction.run(() => {
      const existing = this.userRepository.byEmail(DEMO_EMAIL);
      if (existing) {
        return existing;
      }
      return this.userRepository.insert({
        id: randomUUID(),
        email: DEMO_EMAIL,
        passwordHash: hashFor(DEMO_PASSWORD),
        createdAt: this.clock.now().toISOString(),
      });
    });
  }

  byId(userId: string): User | null {
    return this.userRepository.byId(userId);
  }

  login({ email, password }: Credentials): User {
    const user = this.userRepository.byEmail(email);
    const isMatch = isPasswordMatch(
      password,
      user?.passwordHash ?? this.unknownUserHash,
    );
    if (!user || !isMatch) {
      throw new InvalidCredentialsError();
    }
    return user;
  }
}

/** Stored as `scrypt$<saltB64>$<hashB64>`: the salt travels with the hash, so this one string is enough to verify a password. */
const hashFor = (password: string): string => {
  const salt = randomBytes(SALT_BYTES);
  const hash = scryptSync(password, salt, HASH_BYTES);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
};

const isPasswordMatch = (password: string, storedHash: string): boolean => {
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
};
