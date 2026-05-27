import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    include: ["scripts/mcp/**/*.test.ts"],
    testTimeout: 90_000,
    hookTimeout: 90_000,
  },
});
