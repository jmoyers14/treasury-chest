import type { Term } from "@treasury-chest/common";
import type { Curve } from "../data-access/repositories/CurveRepository/CurveRepository.ts";
import { MAX_RATE_AGE_BUSINESS_DAYS } from "./OrderService/OrderService.ts";

/**
 * Base class for rule violations a service reports. Routers map each subclass
 * to a tRPC code; the error formatter sends its `name` as `data.reason` so the
 * client switches on a name, not a status code.
 */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Treasury's feed couldn't be fetched: the network failed, it timed out, or it answered with an error status. */
export class TreasuryUnavailableError extends DomainError {}

/** One error for an unknown email and a wrong password, so a caller can't tell which. */
export class InvalidCredentialsError extends DomainError {
  constructor() {
    super("Invalid email or password");
  }
}

/** Registering an email that already has a user (matched case-insensitively). */
export class EmailTakenError extends DomainError {
  constructor() {
    super("An account with that email already exists.");
  }
}

/** The client priced the order on a snapshot that is no longer the latest; carries the latest curve so it can re-quote. */
export class StaleQuoteError extends DomainError {
  constructor(readonly curve: Curve | null) {
    super("Rates have updated since this quote.");
  }
}

/** The latest snapshot is more than the allowed number of business days old. */
export class StaleRatesError extends DomainError {
  constructor() {
    super(
      `Rates are more than ${MAX_RATE_AGE_BUSINESS_DAYS} business days old.`,
    );
  }
}

/** The snapshot has no yield for the term (Treasury published none that day). */
export class TermUnavailableError extends DomainError {
  constructor(term: Term) {
    super(`No published yield for ${term} on this date.`);
  }
}

/** An idempotency key reused for a different term or amount: a client bug, never a retry. */
export class IdempotencyMismatchError extends DomainError {
  constructor() {
    super("This idempotency key was already used for a different order.");
  }
}
