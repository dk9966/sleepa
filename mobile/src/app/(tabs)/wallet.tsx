import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Banner } from "@/components/Banner";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Screen } from "@/components/Screen";
import { api } from "@/lib/api";
import { formatCents } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import type { WalletView } from "@/lib/types";

export default function WalletScreen() {
  const params = useLocalSearchParams<{ needed?: string }>();
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const data = await api<WalletView>("/wallet");
    setWallet(data);
  }

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
    }, [])
  );

  const needed = params.needed ? Number(params.needed) : 0;
  const available = wallet?.availableCents ?? 0;

  return (
    <Screen onRefresh={() => load().catch(() => undefined)}>
      <View style={styles.wallet}>
        {needed > 0 ? (
          <Banner warn>
            <Text style={styles.wallet__banner}>
              You need {formatCents(needed)} to join that event. Add money, then go back and join.
            </Text>
          </Banner>
        ) : null}

        {error ? <Text style={styles.wallet__error}>{error}</Text> : null}

        <Card>
          <View style={styles.wallet__box}>
            <Text style={styles.wallet__title}>Total balance</Text>
            <Text style={styles.wallet__balance}>{formatCents(available)}</Text>
            {wallet?.pendingCents ? (
              <Text style={styles.wallet__pending}>
                {formatCents(wallet.pendingCents)} on the way, usually within 30 minutes
              </Text>
            ) : null}
            <Button
              label="View transactions"
              onPress={() => router.push("/wallet/transactions")}
              variant="ghost"
            />
          </View>
        </Card>

        <Card>
          <View style={styles.wallet__box}>
            <Text style={styles.wallet__title}>Payment</Text>
            <Text style={styles.wallet__hint}>Add money with Apple Pay or card.</Text>
            <Button
              label="Add money"
              onPress={() =>
                router.push({
                  pathname: "/wallet/pay",
                  params: needed > 0 ? { needed: String(needed) } : {},
                })
              }
            />
          </View>
        </Card>

        <Card>
          <View style={styles.wallet__box}>
            <Text style={styles.wallet__title}>Payout</Text>
            <Text style={styles.wallet__hint}>Instant cash-out to a US bank or debit card.</Text>
            <Button label="Cash out" onPress={() => router.push("/wallet/payout")} variant="ghost" />
          </View>
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wallet: {
    gap: 14,
    paddingTop: 8,
  },
  wallet__banner: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 15,
  },
  wallet__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
  },
  wallet__box: {
    gap: 10,
  },
  wallet__balance: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 52,
    letterSpacing: -1,
    marginTop: -4,
  },
  wallet__pending: {
    color: colors.muted,
    fontFamily: fonts.sans,
    marginTop: -4,
  },
  wallet__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 24,
  },
  wallet__hint: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
  },
});
