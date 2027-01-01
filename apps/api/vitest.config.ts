import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Every file starts its own in-memory Postgres; more at once only makes each of them crawl.
    maxWorkers: 4,
    hookTimeout: 30_000,
    testTimeout: 15_000,
  },
});
