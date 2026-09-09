const { networkInterfaces } = require("node:os");

function lanIPv4() {
  const nets = networkInterfaces();
  const preferred = ["en0", "en1", "en2"];
  const rest = Object.keys(nets).filter((name) => !preferred.includes(name));
  for (const name of [...preferred, ...rest]) {
    for (const net of nets[name] ?? []) {
      const v4 = net.family === "IPv4" || net.family === 4;
      if (!v4 || net.internal || net.address.startsWith("169.254.")) {
        continue;
      }
      return net.address;
    }
  }
  return null;
}

module.exports = { lanIPv4 };
