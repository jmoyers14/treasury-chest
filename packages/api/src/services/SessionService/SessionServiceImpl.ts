import { errors, jwtVerify, SignJWT } from "jose";
import { inject, injectable } from "tsyringe";
import type { Clock } from "../../integrations/Clock/Clock.ts";
import { CLOCK_TOKEN } from "../../integrations/tokens.ts";
import { SESSION_SECRET_TOKEN } from "../tokens.ts";
import {
  SESSION_DURATION_SECONDS,
  type SessionService,
} from "./SessionService.ts";

const ALGORITHM = "HS256";

@injectable()
export class SessionServiceImpl implements SessionService {
  private readonly key: Uint8Array;

  constructor(
    @inject(SESSION_SECRET_TOKEN) secret: string,
    @inject(CLOCK_TOKEN) private readonly clock: Clock,
  ) {
    this.key = new TextEncoder().encode(secret);
  }

  async tokenFor(userId: string): Promise<string> {
    const issuedAtSeconds = Math.floor(this.clock.now().getTime() / 1000);
    return new SignJWT()
      .setProtectedHeader({ alg: ALGORITHM })
      .setSubject(userId)
      .setIssuedAt(issuedAtSeconds)
      .setExpirationTime(issuedAtSeconds + SESSION_DURATION_SECONDS)
      .sign(this.key);
  }

  async userIdFor(token: string): Promise<string | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: [ALGORITHM],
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
}
