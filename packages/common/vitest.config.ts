import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // formatTimestamp formats in the runtime's time zone; a fixed zone keeps
    // its tests the same on every machine.
    env: { TZ: "America/New_York" },
  },
});
