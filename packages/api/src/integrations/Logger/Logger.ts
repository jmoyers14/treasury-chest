/** Where services report what happened, so tests can quiet it and assert on it. */
export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string, error?: unknown): void;
}
