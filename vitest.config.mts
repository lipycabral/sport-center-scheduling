import "dotenv/config";
import { generateKeyPairSync } from "node:crypto";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const base = process.env.DATABASE_URL ?? "postgresql://app:app@localhost:54339/sport_center";
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const workerSuffix = process.env.STRYKER_MUTATOR_WORKER ? `_w${process.env.STRYKER_MUTATOR_WORKER}` : "";
const testUrl = base.replace(/\/([^/?]+)(\?|$)/, `/$1_test${workerSuffix}$2`);

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: process.env.STRYKER_ACTIVE ? { argon2: fileURLToPath(new URL("./tests/support/argon2-stub.ts", import.meta.url)) } : {},
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts", "tests/ui/**/*.test.ts"],
    setupFiles: ["tests/support/next-mocks.ts"],
    globalSetup: ["tests/support/global-setup.ts"],
    env: { DATABASE_URL: testUrl, DIRECT_URL: testUrl, TEST_BASE_URL: base,
      JWT_PRIVATE_KEY: privateKey.export({ type: "pkcs8", format: "pem" }) as string,
      JWT_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }) as string,
      EMAIL_TRANSPORT: "memory",
      CRON_SECRET: "test-cron-secret-123456",
    },
    testTimeout: 20_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/generated/**"],
      reporter: ["text-summary", "json-summary", "html"],
    },
  },
});
