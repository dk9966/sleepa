import { collectBankAccountForSetup, confirmSetupIntent } from "@stripe/stripe-react-native";
import * as WebBrowser from "expo-web-browser";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "@/components/Button";
import { Screen } from "@/components/Screen";
import { api } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";
import type { PayoutSetup } from "@/lib/types";

type BankSession = {
  clientSecret: string;
  setupIntentId: string;
  name: string;
  email: string;
};

function setupSucceeded(status: string | undefined) {
  return status === "Succeeded" || status === "succeeded";
}

function setupNeedsConfirm(status: string | undefined) {
  return status === "RequiresConfirmation" || status === "requires_confirmation";
}

export default function WalletConnectScreen() {
  const params = useLocalSearchParams<{ refresh?: string }>();
  const [setup, setSetup] = useState<PayoutSetup | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadStatus() {
    const data = await api<PayoutSetup>("/wallet/connect-status", { method: "POST" });
    setSetup(data);
    if (data.payoutsEnabled) {
      router.replace("/(tabs)/wallet");
    }
    return data;
  }

  async function verifyIdentity() {
    setError("");
    setBusy(true);
    try {
      const session = await api<{ url: string }>("/wallet/onboarding-link", { method: "POST" });
      await WebBrowser.openAuthSessionAsync(session.url, "sleepa://wallet/connect");
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start identity check");
    } finally {
      setBusy(false);
    }
  }

  async function connectBank() {
    setError("");
    setBusy(true);
    try {
      const session = await api<BankSession>("/wallet/bank-session", { method: "POST" });
      const collected = await collectBankAccountForSetup(session.clientSecret, {
        paymentMethodType: "USBankAccount",
        paymentMethodData: {
          billingDetails: {
            name: session.name || session.email,
            email: session.email,
          },
        },
      });
      if (collected.error) {
        if (collected.error.code !== "Canceled") {
          setError(collected.error.message);
        }
        return;
      }

      let status = collected.setupIntent?.status;
      if (setupNeedsConfirm(status)) {
        const confirmed = await confirmSetupIntent(session.clientSecret, {
          paymentMethodType: "USBankAccount",
        });
        if (confirmed.error) {
          setError(confirmed.error.message);
          return;
        }
        status = confirmed.setupIntent?.status;
      }

      if (!setupSucceeded(status)) {
        return;
      }

      await api("/wallet/bank-confirm", {
        method: "POST",
        body: JSON.stringify({ setupIntentId: session.setupIntentId }),
      });
      router.replace("/(tabs)/wallet");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect your bank");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    loadStatus()
      .then((data) => {
        if (params.refresh === "1" && data && !data.payoutsEnabled && data.identityDue) {
          return verifyIdentity();
        }
        return undefined;
      })
      .catch(() => undefined);
  }, [params.refresh]);

  const identityDue = setup?.identityDue ?? true;
  const bankLinked = setup?.bankLinked ?? false;

  return (
    <Screen>
      <Text style={styles.connect__title}>Set up cash out</Text>
      <Text style={styles.connect__body}>
        {!setup
          ? "Checking what Stripe still needs."
          : identityDue
            ? "Stripe still needs your name and agreement before it will send cash-outs. The test bank is already linked."
            : "Pick Chase, Bank of America, or another bank and sign in there. We never see your password or routing numbers."}
      </Text>
      {error ? <Text style={styles.connect__error}>{error}</Text> : null}
      {setup && identityDue ? (
        <Button label="Verify your identity" loading={busy} onPress={verifyIdentity} />
      ) : null}
      {setup && !identityDue ? (
        <Button
          label={bankLinked ? "Bank connected" : "Connect your bank"}
          loading={busy}
          onPress={connectBank}
        />
      ) : null}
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
