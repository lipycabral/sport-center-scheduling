import { execSync } from "node:child_process";
import { Client } from "pg";

export default async function setup() {
  const base = process.env.DATABASE_URL ?? "postgresql://app:app@localhost:54339/sport_center";
  const m = base.match(/\/([^/?]+)(\?|$)/);
  const worker = process.env.STRYKER_MUTATOR_WORKER;
  const testDb = `${m![1]}_test${worker ? `_w${worker}` : ""}`;
  const testUrl = base.replace(/\/([^/?]+)(\?|$)/, `/${testDb}$2`);

  const admin = new Client({ connectionString: base });
  await admin.connect();
  const exists = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [testDb]);
  if (exists.rowCount === 0) await admin.query(`CREATE DATABASE "${testDb}"`);
  await admin.end();

  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: testUrl, DIRECT_URL: testUrl },
  });
}
