import type { Clock } from "../integrations/Clock/Clock.ts";

export class FixedClock implements Clock {
  constructor(private readonly fixedNow: Date) {}

  now(): Date {
    return new Date(this.fixedNow);
  }
}
