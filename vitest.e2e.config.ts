import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Real-browser tests against a production build: `npm run test:e2e` (kept out of `npm test`). */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/e2e/**/*.e2e.test.ts"],
    environment: "node",
    testTimeout: 120_000,
    hookTimeout: 180_000,
    fileParallelism: false,
  },
});
