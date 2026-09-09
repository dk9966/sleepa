import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync, readdirSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";

const require = createRequire(import.meta.url);
const { lanIPv4 } = require("./lan-host.cjs");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rebuild = process.argv.includes("--build");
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

function pairedIPhoneId() {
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
      const pairing = device.connectionProperties?.pairingState;
      if (ident && name.includes("iPhone") && pairing === "paired") {
        return ident;
      }
    }
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function latestEdgeApp() {
  const derived = join(homedir(), "Library/Developer/Xcode/DerivedData");
  let newest = null;
  let newestMtime = 0;
  let dirs = [];
  try {
    dirs = readdirSync(derived).filter((name) => name.startsWith("Edge-"));
  } catch {
    return null;
  }
  for (const name of dirs) {
    const app = join(derived, name, "Build/Products/Debug-iphoneos/Edge.app");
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

async function ensureApi() {
  if (await portOpen(4000)) {
    console.log("API already on :4000");
    return;
  }
  console.log("Starting API…");
  run("pnpm", ["--filter", "server", "dev"], { detached: true });
  await waitForHttp("http://127.0.0.1:4000/health", 20_000);
}

function metroEnv() {
  const env = { ...process.env };
  if (lanHost) {
    env.REACT_NATIVE_PACKAGER_HOSTNAME = lanHost;
  }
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
  const device = pairedIPhoneId();
  if (!device) {
    throw new Error("No paired iPhone. Plug it in, unlock it, and trust this Mac.");
  }
  if (tryLaunch(device)) {
    return;
  }
  const app = latestEdgeApp();
  if (!app) {
    throw new Error("Sleepa is not on the phone yet. Run: pnpm phone:build");
  }
  installAndLaunch(device, app);
}

async function main() {
  if (!lanHost) {
    console.warn("No LAN IPv4 found. Connect this Mac to Wi‑Fi.");
  } else {
    console.log(`This Mac: ${lanHost}`);
  }

  await ensurePostgres();
  await ensureApi();

  if (rebuild) {
    console.log("Building and installing the native app on a connected iPhone…");
    const build = run("pnpm", ["--filter", "mobile", "ios:phone"], {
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
