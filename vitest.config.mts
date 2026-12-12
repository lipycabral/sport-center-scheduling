import "dotenv/config";
import { defineConfig } from "vitest/config";

const base = process.env.DATABASE_URL ?? "postgresql://app:app@localhost:54339/sport_center";
const testUrl = base.replace(/\/([^/?]+)(\?|$)/, "/$1_test$2");

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    globalSetup: ["tests/support/global-setup.ts"],
    env: { DATABASE_URL: testUrl, DIRECT_URL: testUrl, TEST_BASE_URL: base },
    testTimeout: 20_000,
  },
});
