import { injectable } from "tsyringe";
import type { Clock } from "./Clock.ts";

@injectable()
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
