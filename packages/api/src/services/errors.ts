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
