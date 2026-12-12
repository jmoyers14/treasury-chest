import { injectable } from "tsyringe";

/** "Now" comes from here, never from `new Date()` in a service, so tests can fix it. */
export interface Clock {
  now(): Date;
}

@injectable()
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
