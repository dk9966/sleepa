import { Fraunces_500Medium, Fraunces_600SemiBold } from "@expo-google-fonts/fraunces";
import { Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold } from "@expo-google-fonts/outfit";
import { handleURLCallback, StripeProvider } from "@stripe/stripe-react-native";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Linking } from "react-native";
import { AgeGate } from "@/components/AgeGate";
import { AuthProvider } from "@/lib/auth";
import { colors } from "@/lib/theme";

SplashScreen.preventAutoHideAsync();

const stripeKey = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

export default function RootLayout() {
  const [loaded] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Fraunces_500Medium,
    Fraunces_600SemiBold,
  });

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  useEffect(() => {
    function onUrl({ url }: { url: string }) {
      handleURLCallback(url);
    }
    const sub = Linking.addEventListener("url", onUrl);
    Linking.getInitialURL().then((url) => {
      if (url) {
        handleURLCallback(url);
      }
    });
    return () => sub.remove();
  }, []);

  if (!loaded) {
    return null;
  }

  return (
    <StripeProvider
      merchantIdentifier="merchant.app.edge.sleep"
      publishableKey={stripeKey || "pk_test_placeholder"}
      urlScheme="sleepa"
    >
      <AuthProvider>
        <AgeGate>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              contentStyle: { backgroundColor: colors.bg },
              headerShadowVisible: false,
              headerStyle: { backgroundColor: colors.bg },
              headerTintColor: colors.accent,
              headerTitleStyle: { color: colors.text, fontFamily: "Fraunces_500Medium" },
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="event/[id]" options={{ title: "Challenge" }} />
            <Stack.Screen name="challenge/create" options={{ title: "Create a challenge" }} />
            <Stack.Screen name="legal" options={{ title: "Official Rules" }} />
            <Stack.Screen name="oura/callback" options={{ headerShown: false }} />
            <Stack.Screen name="wallet/transactions" options={{ title: "Transactions" }} />
            <Stack.Screen name="wallet/pay" options={{ title: "Payment" }} />
            <Stack.Screen name="wallet/payout" options={{ title: "Payout" }} />
            <Stack.Screen name="wallet/connect" options={{ headerShown: false }} />
            <Stack.Screen name="stripe-redirect" options={{ headerShown: false }} />
            <Stack.Screen name="+not-found" />
          </Stack>
        </AgeGate>
      </AuthProvider>
    </StripeProvider>
  );
}
