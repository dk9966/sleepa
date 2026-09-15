import { copyFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { hostedApiUrl } = require("./hosted-api.cjs");
const { upsertEnvFile } = require("./env-file.cjs");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envExample = resolve(root, ".env.example");
const envFile = resolve(root, ".env");
const mobileEnvExample = resolve(root, "mobile/.env.example");
const mobileEnvFile = resolve(root, "mobile/.env");

if (!existsSync(envFile)) {
  copyFileSync(envExample, envFile);
  console.log("Wrote .env from .env.example");
}

if (!existsSync(mobileEnvFile)) {
  copyFileSync(mobileEnvExample, mobileEnvFile);
  console.log("Wrote mobile/.env from mobile/.env.example");
}
upsertEnvFile(mobileEnvFile, { EXPO_PUBLIC_HOSTED_API_URL: hostedApiUrl });

console.log("Starting Postgres…");
const compose = spawnSync("docker", ["compose", "up", "-d"], { cwd: root, stdio: "inherit" });
if (compose.status !== 0) {
  console.warn("Docker Compose did not start. Set DATABASE_URL in .env if Postgres is already running.");
}

await new Promise((r) => setTimeout(r, 2500));

const push = spawnSync("pnpm", ["--filter", "server", "db:push"], { cwd: root, stdio: "inherit" });
if (push.status !== 0) {
  process.exit(push.status ?? 1);
}

const seed = spawnSync("pnpm", ["--filter", "server", "db:seed"], { cwd: root, stdio: "inherit" });
if (seed.status !== 0) {
  process.exit(seed.status ?? 1);
}

console.log("Setup done. Run pnpm dev");
