import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync, readdirSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";

const require = createRequire(import.meta.url);
const { lanIPv4 } = require("./lan-host.cjs");
const { hostedApiUrl } = require("./hosted-api.cjs");
const { readEnvFile } = require("./env-file.cjs");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rebuild = process.argv.includes("--build");
const hosted = process.argv.includes("--hosted");
const lanHost = lanIPv4();

function portOpen(port) {
  return new Promise((resolvePort) => {
    const socket = net.connect({ port, host: "127.0.0.1" }, () => {
      socket.end();
      resolvePort(true);
    });
    socket.on("error", () => resolvePort(false));
  });
}

async function waitForHttp(url, ms) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        return;
      }
    } catch {
      // still starting
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function run(command, args, opts = {}) {
  const child = spawn(command, args, {
    cwd: root,
    stdio: "inherit",
    env: opts.env ?? process.env,
    detached: Boolean(opts.detached),
  });
  if (opts.detached) {
    child.unref();
  }
  return child;
}

function waitChild(child) {
  return new Promise((resolveWait, reject) => {
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0 || code === 130 || signal === "SIGINT" || signal === "SIGTERM") {
        resolveWait();
        return;
      }
      reject(new Error(signal ? `${child.spawnfile} ${signal}` : `${child.spawnfile} exited ${code}`));
    });
  });
}

function pairedIPhone() {
  const dir = mkdtempSync(join(tmpdir(), "sleepa-phone-"));
  const jsonPath = join(dir, "devices.json");
  try {
    const listed = spawnSync("xcrun", ["devicectl", "list", "devices", "--json-output", jsonPath], {
      encoding: "utf8",
    });
    if (listed.status !== 0) {
      return null;
    }
    const data = JSON.parse(readFileSync(jsonPath, "utf8"));
    for (const device of data.result?.devices ?? []) {
      const name = device.deviceProperties?.name ?? "";
      const ident = device.identifier;
      const udid = device.hardwareProperties?.udid;
      const pairing = device.connectionProperties?.pairingState;
      if (ident && name.includes("iPhone") && pairing === "paired") {
        return { ident, udid };
      }
    }
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function latestNativeApp() {
  const derived = join(homedir(), "Library/Developer/Xcode/DerivedData");
  let newest = null;
  let newestMtime = 0;
  let dirs = [];
  try {
    dirs = readdirSync(derived).filter((name) => name.startsWith("Sleepa-") || name.startsWith("Edge-"));
  } catch {
    return null;
  }
  for (const name of dirs) {
    const product = name.startsWith("Sleepa-") ? "Sleepa.app" : "Edge.app";
    const app = join(derived, name, "Build/Products/Debug-iphoneos", product);
    try {
      const st = statSync(app);
      if (st.mtimeMs > newestMtime) {
        newest = app;
        newestMtime = st.mtimeMs;
      }
    } catch {
      // no built app in this DerivedData folder
    }
  }
  return newest;
}

function tryLaunch(device) {
  const launch = spawnSync(
    "xcrun",
    ["devicectl", "device", "process", "launch", "--device", device, "app.edge.sleep"],
    { encoding: "utf8" }
  );
  return launch.status === 0;
}

function installAndLaunch(device, appPath) {
  console.log(`Installing Sleepa on ${device}`);
  const install = spawnSync("xcrun", ["devicectl", "device", "install", "app", "--device", device, appPath], {
    stdio: "inherit",
  });
  if (install.status !== 0) {
    throw new Error("Could not install Sleepa on the iPhone. Unlock it, trust this Mac, and try again.");
  }
  if (!tryLaunch(device)) {
    console.log("Installed. Unlock the phone and tap Sleepa if it did not open.");
  }
}

async function ensurePostgres() {
  const compose = spawnSync("docker", ["compose", "up", "-d"], { cwd: root, stdio: "inherit" });
  if (compose.status !== 0) {
    console.warn("Docker Compose did not start. The API needs Postgres on port 5432.");
  }
}

async function sleepaApiUp() {
  try {
    const res = await fetch("http://127.0.0.1:4000/health");
    if (!res.ok) {
      return false;
    }
    const data = await res.json();
    return data?.name === "sleepa";
  } catch {
    return false;
  }
}

async function ensureApi() {
  if (await portOpen(4000)) {
    if (await sleepaApiUp()) {
      console.log("API already on :4000");
      return;
    }
    throw new Error(
      "Port 4000 is in use, but it is not the Sleepa API. Stop that process, then run pnpm phone again."
    );
  }
  console.log("Starting API…");
  run("pnpm", ["--filter", "server", "dev"], { detached: true });
  await waitForHttp("http://127.0.0.1:4000/health", 20_000);
}

function stripePublishableKey() {
  return (
    process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
    readEnvFile(join(root, "mobile/.env")).EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
    readEnvFile(join(root, ".env")).STRIPE_PUBLISHABLE_KEY ||
    ""
  );
}

function hostedStripePublishableKey() {
  const key =
    process.env.EXPO_PUBLIC_STRIPE_LIVE_PUBLISHABLE_KEY ||
    readEnvFile(join(root, ".env")).STRIPE_LIVE_PUBLISHABLE_KEY ||
    "";
  if (!key.startsWith("pk_live_")) {
    throw new Error(
      "Set STRIPE_LIVE_PUBLISHABLE_KEY=pk_live_... in the root .env for pnpm phone:hosted. Leave STRIPE_PUBLISHABLE_KEY as pk_test_... so this Mac stays on test money."
    );
  }
  return key;
}

function metroEnv() {
  const env = { ...process.env };
  if (lanHost) {
    env.REACT_NATIVE_PACKAGER_HOSTNAME = lanHost;
  }
  const stripeKey = stripePublishableKey();
  if (stripeKey) {
    env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY = stripeKey;
  }
  return env;
}

function hostedEnv() {
  const env = metroEnv();
  env.NODE_ENV = "production";
  env.EXPO_PUBLIC_API_URL = hostedApiUrl;
  env.EXPO_PUBLIC_HOSTED_API_URL = hostedApiUrl;
  env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY = hostedStripePublishableKey();
  return env;
}

async function ensureMetro() {
  if (await portOpen(8081)) {
    console.log("Metro already on :8081");
    return null;
  }
  console.log("Starting Metro on LAN…");
  return run("pnpm", ["--filter", "mobile", "start"], {
    env: metroEnv(),
  });
}

function putAppOnPhone() {
  const device = pairedIPhone();
  if (!device) {
    throw new Error("No paired iPhone. Plug it in, unlock it, and trust this Mac.");
  }
  if (tryLaunch(device.ident)) {
    return;
  }
  const app = latestNativeApp();
  if (!app) {
    throw new Error("Sleepa is not on the phone yet. Run: pnpm phone:build");
  }
  installAndLaunch(device.ident, app);
}

async function buildHosted() {
  const device = pairedIPhone();
  if (!device?.udid) {
    throw new Error("No paired iPhone. Plug it in, unlock it, and trust this Mac.");
  }
  console.log(`Building a Release app against ${hostedApiUrl}`);
  const build = run(
    "pnpm",
    ["--filter", "mobile", "exec", "expo", "run:ios", "--device", device.udid, "--configuration", "Release"],
    { env: hostedEnv() }
  );
  await waitChild(build);
  console.log(`Sleepa on the phone talks to ${hostedApiUrl}. For local again: pnpm phone:build`);
}

async function main() {
  if (hosted) {
    await buildHosted();
    return;
  }

  if (!lanHost) {
    console.warn("No LAN IPv4 found. Connect this Mac to Wi‑Fi.");
  } else {
    console.log(`This Mac: ${lanHost}`);
  }

  await ensurePostgres();
  await ensureApi();

  if (rebuild) {
    const device = pairedIPhone();
    if (!device?.udid) {
      throw new Error("No paired iPhone. Plug it in, unlock it, and trust this Mac.");
    }
    console.log("Building and installing the native app on a connected iPhone…");
    const build = run("pnpm", ["--filter", "mobile", "exec", "expo", "run:ios", "--device", device.udid], {
      env: metroEnv(),
    });
    await waitChild(build);
    return;
  }

  const metro = await ensureMetro();
  if (metro) {
    await waitForHttp("http://127.0.0.1:8081/status", 30_000);
  }

  putAppOnPhone();
  console.log("Sleepa should be open on the phone. Same Wi‑Fi as this Mac.");
  if (metro) {
    console.log("Leave this running. First time or after native changes: pnpm phone:build");
    await waitChild(metro);
    return;
  }
  console.log("Metro was already running. First time or after native changes: pnpm phone:build");
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
