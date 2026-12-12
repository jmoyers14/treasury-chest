import { injectable } from "tsyringe";
import type { Logger } from "./Logger.ts";

@injectable()
export class ConsoleLogger implements Logger {
  info(message: string): void {
    console.info(message);
  }

  warn(message: string): void {
    console.warn(message);
  }

  error(message: string, error?: unknown): void {
    console.error(message, error ?? "");
  }
}
