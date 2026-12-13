import { execFileSync, spawnSync } from "node:child_process";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).split("\n").filter(Boolean);

const base = process.argv[2] ?? "HEAD";
const changed = new Set([...git("diff", "--name-only", base), ...git("ls-files", "--others", "--exclude-standard")]);
const targets = [...changed].filter((f) => /^src\/(modules|shared|infrastructure)\/.+\.ts$/.test(f) && !f.includes("generated"));

if (targets.length === 0) {
  console.log("no changed logic files to mutate");
  process.exit(0);
}

console.log(`mutating ${targets.length} file(s):\n  ${targets.join("\n  ")}`);
const run = spawnSync("npx", ["stryker", "run", "--mutate", targets.join(","), "--incrementalFile", "reports/stryker-incremental-changed.json"], {
  stdio: "inherit",
  env: { ...process.env, STRYKER_ACTIVE: "1" },
});
process.exit(run.status ?? 1);
