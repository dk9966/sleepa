const { resolve } = require("node:path");
const appJson = require("./app.json");
const { lanIPv4 } = require("../scripts/lan-host.cjs");
const { hostedApiUrl } = require("../scripts/hosted-api.cjs");
const { readEnvFile } = require("../scripts/env-file.cjs");

const appleCapabilities = process.env.EXPO_PUBLIC_APPLE_CAPABILITIES !== "0";
const devApiHost = lanIPv4();
const rootEnv = readEnvFile(resolve(__dirname, "../.env"));
const mobileEnv = readEnvFile(resolve(__dirname, ".env"));
const hosted = process.env.NODE_ENV === "production";
const stripeKey =
  process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
  (hosted
    ? rootEnv.STRIPE_PUBLISHABLE_KEY || mobileEnv.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY
    : mobileEnv.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY || rootEnv.STRIPE_PUBLISHABLE_KEY) ||
  "";
if (stripeKey) {
  process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY = stripeKey;
}

const stripePlugin = [
  "@stripe/stripe-react-native",
  appleCapabilities
    ? { enableGooglePay: false, merchantIdentifier: "merchant.app.edge.sleep" }
    : { enableGooglePay: false },
];

module.exports = {
  expo: {
    ...appJson.expo,
    extra: {
      ...(appJson.expo.extra || {}),
      hostedApiUrl,
      ...(devApiHost ? { devApiHost } : {}),
    },
    ios: {
      ...appJson.expo.ios,
      usesAppleSignIn: appleCapabilities,
    },
    plugins: appJson.expo.plugins
      .filter((plugin) => appleCapabilities || plugin !== "expo-apple-authentication")
      .map((plugin) =>
        Array.isArray(plugin) && plugin[0] === "@stripe/stripe-react-native" ? stripePlugin : plugin
      ),
  },
};
