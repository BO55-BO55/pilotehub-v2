import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

describe("next.config", () => {
  it("keeps the client router from sharing page cache entries between URLs of one route", () => {
    // Turning this back on makes Home → grade → subject → Exercises / Exams change only the address
    // bar (see the note in next.config.ts). Run `npm run test:e2e` before changing it.
    expect(nextConfig.experimental?.varyParams).toBe(false);
  });

  it("still serves the catalogue from the static shell (Cache Components + Partial Prefetching)", () => {
    expect(nextConfig.cacheComponents).toBe(true);
    expect(nextConfig.partialPrefetching).toBe(true);
  });
});
