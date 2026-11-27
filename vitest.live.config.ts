import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Read-only checks of the REAL catalogue (the Supabase project named in .env.local) through the
 * site's own loaders: `npm run test:live`. Kept out of `npm test`; needs network access.
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/live/**/*.live.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    fileParallelism: false,
  },
});
