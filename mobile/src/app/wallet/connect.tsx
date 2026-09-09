import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "@/components/Button";
import { Screen } from "@/components/Screen";
import { api } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";

export default function WalletConnectScreen() {
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Checking your bank link…");

  async function refresh() {
    const data = await api<{ payoutsEnabled: boolean }>("/wallet/connect-status", { method: "POST" });
    if (data.payoutsEnabled) {
      router.replace("/(tabs)/wallet");
      return;
    }
    setStatus("Your bank isn’t linked yet. Stripe will collect identity and an ACH account.");
  }

  async function start() {
    setError("");
    try {
      const data = await api<{ url: string }>("/wallet/connect-link", { method: "POST" });
      await WebBrowser.openAuthSessionAsync(data.url, "sleepa://wallet/connect");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start bank link");
    }
  }

  useEffect(() => {
    refresh().catch(() => setStatus("Link a US bank to cash out over ACH."));
  }, []);

  return (
    <Screen>
      <Text style={styles.connect__title}>Cash out to your bank</Text>
      <Text style={styles.connect__body}>{status}</Text>
      {error ? <Text style={styles.connect__error}>{error}</Text> : null}
      <Button label="Continue with Stripe" onPress={start} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  connect__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 30,
    marginBottom: 12,
  },
  connect__body: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 20,
  },
  connect__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
    marginBottom: 12,
  },
});
