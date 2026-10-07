#!/usr/bin/env node
// Points .screenmap/config.json at this machine's seed data and Simulator build.
// Seeding gives challenges new ids every time, so rerun after `db:seed`.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const mobile = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const configPath = join(mobile, ".screenmap/config.json");
const api = process.env.EXPO_PUBLIC_API_URL || "http://localhost:4000";

async function call(path, init = {}) {
  let res;
  try {
    res = await fetch(api + path, init);
  } catch {
    throw new Error(`Can't reach the API at ${api}. Start it with \`pnpm dev\` from the repo root.`);
  }
  if (!res.ok) throw new Error(`${init.method || "GET"} ${path} → ${res.status} ${await res.text()}`);
  return res.json();
}

function simulatorApp() {
  const derived = join(homedir(), "Library/Developer/Xcode/DerivedData");
  if (!existsSync(derived)) return null;
  for (const dir of readdirSync(derived).filter((name) => name.startsWith("Edge-"))) {
    const products = join(derived, dir, "Build/Products/Debug-iphonesimulator");
    if (!existsSync(products)) continue;
    const app = readdirSync(products).find((name) => name.endsWith(".app"));
    if (app) return join(products, app);
  }
  return null;
}

const { token } = await call("/auth/login", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "ana@sleepa.test", password: "sleepwell" }),
});
const { challenges } = await call("/challenges", { headers: { authorization: `Bearer ${token}` } });
const challenge = challenges.find((c) => c.status === "live") ?? challenges[0];
if (!challenge) throw new Error("No challenges found. Run `pnpm --filter server db:seed`.");

const config = JSON.parse(readFileSync(configPath, "utf8"));
config.params = { ...config.params, "event/[id].id": challenge.id };

const app = simulatorApp();
if (app) config.ios = { ...config.ios, appPath: app };

writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n");
console.log(`event/[id] → ${challenge.id} (${challenge.title})`);
console.log(app ? `iOS app → ${app}` : "No Simulator build yet. Run `pnpm ios:screenmap` first, then rerun this.");
