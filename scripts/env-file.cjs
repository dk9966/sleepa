const { existsSync, readFileSync, writeFileSync } = require("node:fs");

function parseEnv(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eq = trimmed.indexOf("=");
    if (eq === -1) {
      continue;
    }
    values[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
  }
  return values;
}

function readEnvFile(path) {
  if (!existsSync(path)) {
    return {};
  }
  return parseEnv(readFileSync(path, "utf8"));
}

function upsertEnvFile(path, updates) {
  const lines = existsSync(path) ? readFileSync(path, "utf8").split(/\r?\n/) : [];
  if (lines.length === 1 && lines[0] === "") {
    lines.pop();
  }
  const seen = new Set();
  const next = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      return line;
    }
    const eq = trimmed.indexOf("=");
    if (eq === -1) {
      return line;
    }
    const key = trimmed.slice(0, eq);
    if (!(key in updates)) {
      return line;
    }
    seen.add(key);
    return `${key}=${updates[key]}`;
  });
  for (const [key, value] of Object.entries(updates)) {
    if (!seen.has(key)) {
      next.push(`${key}=${value}`);
    }
  }
  const text = `${next.filter((line, i) => !(i === next.length - 1 && line === "")).join("\n")}\n`;
  writeFileSync(path, text);
}

module.exports = { parseEnv, readEnvFile, upsertEnvFile };
