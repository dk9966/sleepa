import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Card } from "@/components/Card";
import { Empty } from "@/components/Empty";
import { Screen } from "@/components/Screen";
import { Stat } from "@/components/Stat";
import { api } from "@/lib/api";
import { formatCents, formatWhen, txnLabel } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import type { WalletView } from "@/lib/types";

export default function WalletTransactionsScreen() {
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setWallet(await api<WalletView>("/wallet"));
  }

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
    }, [])
  );

  return (
    <Screen onRefresh={() => load().catch(() => undefined)}>
      <View style={styles.txns}>
        {error ? <Text style={styles.txns__error}>{error}</Text> : null}

        <Card>
          <View style={styles.txns__stats}>
            <Stat label="Spent" value={formatCents(wallet?.spentCents ?? 0)} />
            <Stat label="Earned" value={formatCents(wallet?.earnedCents ?? 0)} />
            <Stat label="Withdrawn" value={formatCents(wallet?.withdrawnCents ?? 0)} />
          </View>
        </Card>

        <Text style={styles.txns__heading}>History</Text>
        {!wallet?.txns.length ? (
          <Empty
            body="Deposits, entries, payouts, and cash-outs will show up here."
            title="No movements yet"
          />
        ) : (
          wallet.txns.map((txn) => (
            <Card key={txn.id}>
              <Text style={styles.txns__kind}>{txnLabel(txn.kind, txn.counterpartyName)}</Text>
              <Text
                style={[
                  styles.txns__amount,
                  txn.amountCents < 0 ? styles.txns__loss : styles.txns__win,
                ]}
              >
                {formatCents(txn.amountCents)}
              </Text>
              <Text style={styles.txns__meta}>
                {formatWhen(txn.createdAt)}
                {txn.status !== "posted" ? ` · ${txn.status}` : ""}
              </Text>
            </Card>
          ))
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  txns: {
    gap: 10,
  },
  txns__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
  },
  txns__stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  txns__heading: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
    marginTop: 8,
  },
  txns__kind: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
    fontSize: 16,
  },
  txns__amount: {
    fontFamily: fonts.serif,
    fontSize: 22,
    marginTop: 4,
  },
  txns__win: {
    color: colors.good,
  },
  txns__loss: {
    color: colors.bad,
  },
  txns__meta: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 13,
    marginTop: 4,
  },
});
