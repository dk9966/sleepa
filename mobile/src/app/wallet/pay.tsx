import { useStripe } from "@stripe/stripe-react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AmountChoices, type AmountChoice } from "@/components/AmountChoices";
import { Banner } from "@/components/Banner";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { api } from "@/lib/api";
import { centsFromUsd, formatCents, usdFromCents } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import type { WalletView } from "@/lib/types";

const PRESETS = [1000, 2500, 5000];

export default function WalletPayScreen() {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const params = useLocalSearchParams<{ needed?: string }>();
  const needed = params.needed ? Number(params.needed) : 0;
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const min = wallet?.minDepositCents ?? 500;
  const max = wallet?.maxDepositCents ?? 50_000;

  const amounts = useMemo((): AmountChoice[] => {
    const choices: AmountChoice[] = PRESETS.filter((cents) => cents >= min && cents <= max).map(
      (cents) => ({ cents })
    );
    if (needed >= min && needed <= max && !choices.some((choice) => choice.cents === needed)) {
      choices.unshift({ cents: needed, caption: "Needed" });
    }
    return choices;
  }, [min, max, needed]);

  async function load() {
    const data = await api<WalletView>("/wallet");
    setWallet(data);
    setAmount((current) => {
      if (current) {
        return current;
      }
      const start = needed > 0 ? Math.min(Math.max(needed, data.minDepositCents), data.maxDepositCents) : 1000;
      return usdFromCents(start);
    });
  }

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
    }, [needed])
  );

  async function pay() {
    if (!wallet?.stripeConfigured) {
      setError("Stripe is not configured. Demo wallets still work for joining events.");
      return;
    }
    const amountCents = centsFromUsd(amount);
    setError("");
    setBusy(true);
    try {
      const intent = await api<{ clientSecret: string; paymentIntentId: string }>(
        "/wallet/deposit-intent",
        {
          method: "POST",
          body: JSON.stringify({ amountCents }),
        }
      );
      const init = await initPaymentSheet({
        applePay: { merchantCountryCode: "US" },
        merchantDisplayName: "Sleepa",
        paymentIntentClientSecret: intent.clientSecret,
        returnURL: "sleepa://stripe-redirect",
      });
      if (init.error) {
        throw new Error(init.error.message);
      }
      const presented = await presentPaymentSheet();
      if (presented.error) {
        if (presented.error.code === "Canceled") {
          return;
        }
        throw new Error(presented.error.message);
      }
      await api<WalletView>("/wallet/deposit-confirm", {
        method: "POST",
        body: JSON.stringify({ paymentIntentId: intent.paymentIntentId }),
      });
      router.replace("/(tabs)/wallet");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add money");
    } finally {
      setBusy(false);
    }
  }

  const selectedCents = centsFromUsd(amount);
  const canPay =
    Boolean(wallet?.stripeConfigured) && selectedCents >= min && selectedCents <= max;

  return (
    <Screen>
      <View style={styles.pay}>
        {needed > 0 ? (
          <Banner warn>
            <Text style={styles.pay__banner}>
              You need {formatCents(needed)} to join. Add at least {formatCents(Math.max(needed, min))}.
            </Text>
          </Banner>
        ) : null}

        <Card>
          <Text style={styles.pay__kicker}>Payment method</Text>
          <Text style={styles.pay__method}>Apple Pay or card</Text>
          <Text style={styles.pay__hint}>Picked when you confirm. Charged once.</Text>
        </Card>

        {!wallet?.stripeConfigured ? (
          <Banner>
            <Text style={styles.pay__banner}>
              Stripe keys aren’t on this server, so Apple Pay is off. Demo accounts still have a
              seeded balance for joining events.
            </Text>
          </Banner>
        ) : null}

        {error ? <Text style={styles.pay__error}>{error}</Text> : null}

        <Text style={styles.pay__heading}>How much</Text>
        <AmountChoices
          amounts={amounts}
          onSelect={(cents) => setAmount(usdFromCents(cents))}
          selectedCents={selectedCents}
        />
        <Field
          keyboardType="decimal-pad"
          label="Custom amount (USD)"
          onChangeText={setAmount}
          value={amount}
        />
        <Button
          disabled={!canPay}
          label={selectedCents ? `Pay ${formatCents(selectedCents)}` : "Pay"}
          loading={busy}
          onPress={pay}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pay: {
    gap: 14,
  },
  pay__banner: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 15,
  },
  pay__kicker: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  pay__method: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 26,
    marginTop: 8,
  },
  pay__hint: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
  },
  pay__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
  },
  pay__heading: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
  },
});
