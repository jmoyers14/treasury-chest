import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // tsyringe needs the polyfill before any decorated class loads, and a
    // test may import one (FixtureCurveSource) before container.ts.
    setupFiles: ["reflect-metadata"],
  },
});
