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
