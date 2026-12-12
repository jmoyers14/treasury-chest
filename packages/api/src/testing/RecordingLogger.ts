import type { Logger } from "../integrations/Logger/Logger.ts";

/** Keeps test output quiet and lets a test assert on what was logged. */
export class RecordingLogger implements Logger {
  readonly messages: string[] = [];

  info(message: string): void {
    this.messages.push(message);
  }

  warn(message: string): void {
    this.messages.push(message);
  }

  error(message: string): void {
    this.messages.push(message);
  }
}
