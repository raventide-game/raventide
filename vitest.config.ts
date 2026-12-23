import { configDefaults, defineConfig } from "vitest/config";

const PERF_TESTS = "packages/**/src/__tests__/**/*-perf.test.ts";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["packages/**/src/__tests__/**/*.test.ts"],
          exclude: [...configDefaults.exclude, PERF_TESTS],
          sequence: { groupOrder: 0 }
        }
      },
      {
        test: {
          name: "perf",
          include: [PERF_TESTS],
          fileParallelism: false,
          testTimeout: 60_000,
          sequence: { groupOrder: 1 }
        }
      }
    ]
  }
});
