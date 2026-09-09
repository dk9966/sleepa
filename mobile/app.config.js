const appJson = require("./app.json");
const { lanIPv4 } = require("../scripts/lan-host.cjs");

const appleCapabilities = process.env.EXPO_PUBLIC_APPLE_CAPABILITIES !== "0";
const devApiHost = lanIPv4();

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
