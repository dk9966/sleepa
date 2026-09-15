import { useStripe } from "@stripe/stripe-react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Banner } from "@/components/Banner";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Empty } from "@/components/Empty";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { api, ApiError, WITHDRAW_MS } from "@/lib/api";
import { formatCents, txnLabel } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import type { WalletView } from "@/lib/types";

const PRESETS = [1000, 2500, 5000];

type Payee = { userId: string; name: string; email: string };
type SendSource = "balance" | "card";

export default function WalletScreen() {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const params = useLocalSearchParams<{ needed?: string }>();
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const [amount, setAmount] = useState("10");
  const [withdrawAmount, setWithdrawAmount] = useState("10");
  const [payeeEmail, setPayeeEmail] = useState("");
  const [payee, setPayee] = useState<Payee | null>(null);
  const [sendAmount, setSendAmount] = useState("10");
  const [sendSource, setSendSource] = useState<SendSource>("balance");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const data = await api<WalletView>("/wallet");
    setWallet(data);
  }

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
    }, [])
  );

  async function presentIntent(clientSecret: string) {
    const init = await initPaymentSheet({
      applePay: { merchantCountryCode: "US" },
      merchantDisplayName: "Sleepa",
      paymentIntentClientSecret: clientSecret,
      returnURL: "sleepa://stripe-redirect",
    });
    if (init.error) {
      throw new Error(init.error.message);
    }
    const presented = await presentPaymentSheet();
    if (presented.error) {
      if (presented.error.code === "Canceled") {
        return false;
      }
      throw new Error(presented.error.message);
    }
    return true;
  }

  async function addMoney(cents?: number) {
    if (!wallet?.stripeConfigured) {
      setError("Stripe is not configured. Demo wallets still work for joining events.");
      return;
    }
    const amountCents = cents ?? Math.round(Number(amount) * 100);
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
      if (!(await presentIntent(intent.clientSecret))) {
        return;
      }
      setWallet(
        await api<WalletView>("/wallet/deposit-confirm", {
          method: "POST",
          body: JSON.stringify({ paymentIntentId: intent.paymentIntentId }),
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add money");
    } finally {
      setBusy(false);
    }
  }

  function onPayeeEmail(value: string) {
    setPayeeEmail(value);
    if (payee && value.trim().toLowerCase() !== payee.email.toLowerCase()) {
      setPayee(null);
    }
  }

  async function findPayee() {
    setError("");
    setBusy(true);
    try {
      const found = await api<Payee>("/wallet/payee", {
        method: "POST",
        body: JSON.stringify({ email: payeeEmail }),
      });
      setPayee(found);
      setPayeeEmail(found.email);
    } catch (err) {
      setPayee(null);
      setError(err instanceof ApiError ? err.message : "Could not find that account");
    } finally {
      setBusy(false);
    }
  }

  function sendCents() {
    return Math.round(Number(sendAmount) * 100);
  }

  async function send() {
    if (!payee) {
      setError("Find the account first.");
      return;
    }
    if (sendSource === "balance") {
      await sendFromWallet();
      return;
    }
    await sendWithCard();
  }

  async function sendFromWallet() {
    setError("");
    setBusy(true);
    try {
      setWallet(
        await api<WalletView>("/wallet/transfer", {
          method: "POST",
          body: JSON.stringify({ toUserId: payee!.userId, amountCents: sendCents() }),
        })
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send");
    } finally {
      setBusy(false);
    }
  }

  async function sendWithCard() {
    if (!wallet?.stripeConfigured) {
      setError("Stripe is not configured. Send from your balance instead.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const intent = await api<{ clientSecret: string; paymentIntentId: string }>(
        "/wallet/transfer-intent",
        {
          method: "POST",
          body: JSON.stringify({ toUserId: payee!.userId, amountCents: sendCents() }),
        }
      );
      if (!(await presentIntent(intent.clientSecret))) {
        return;
      }
      setWallet(
        await api<WalletView>("/wallet/transfer-confirm", {
          method: "POST",
          body: JSON.stringify({ paymentIntentId: intent.paymentIntentId }),
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send");
    } finally {
      setBusy(false);
    }
  }

  async function cashOut() {
    setError("");
    setBusy(true);
    try {
      await api("/wallet/withdraw", {
        method: "POST",
        timeoutMs: WITHDRAW_MS,
        body: JSON.stringify({ amountCents: Math.round(Number(withdrawAmount) * 100) }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not cash out");
    } finally {
      setBusy(false);
    }
  }

  const needed = params.needed ? Number(params.needed) : 0;
  const available = wallet?.availableCents ?? 0;
  const cardReady = Boolean(wallet?.stripeConfigured);
  const canCoverSend = sendCents() > 0 && sendCents() <= available;
  const canSend =
    payee != null &&
    (sendSource === "balance" ? canCoverSend : cardReady && sendCents() > 0);

  return (
    <Screen onRefresh={() => load().catch(() => undefined)}>
      <Text style={styles.wallet__lede}>
        Entry fees come out of this balance. You can send to another Sleepa account. Cash out to a
        US bank over ACH.
      </Text>

      {needed > 0 ? (
        <Banner warn>
          <Text style={styles.wallet__banner}>
            You need {formatCents(needed)} to join that event. Add money, then go back and join.
          </Text>
        </Banner>
      ) : null}

      <Text style={styles.wallet__kicker}>Available</Text>
      <Text style={styles.wallet__balance}>{formatCents(available)}</Text>
      {wallet?.pendingCents ? (
        <Text style={styles.wallet__pending}>{formatCents(wallet.pendingCents)} on the way to your bank</Text>
      ) : (
        <Text style={styles.wallet__pending}>Available</Text>
      )}

      {error ? <Text style={styles.wallet__error}>{error}</Text> : null}

      {!wallet?.stripeConfigured ? (
        <Banner>
          <Text style={styles.wallet__banner}>
            Stripe keys aren’t on this server, so Apple Pay and cash-out are off. Demo accounts
            still have a seeded balance for joining events and sending to each other.
          </Text>
        </Banner>
      ) : null}

      <Text style={styles.wallet__section}>Add money</Text>
      <View style={styles.wallet__presets}>
        {PRESETS.map((cents) => (
          <Button
            key={cents}
            label={formatCents(cents)}
            onPress={() => addMoney(cents)}
            style={styles.wallet__preset}
            variant="ghost"
          />
        ))}
      </View>
      <Field keyboardType="decimal-pad" label="Custom amount (USD)" onChangeText={setAmount} value={amount} />
      <Button label="Add with Apple Pay or card" loading={busy} onPress={() => addMoney()} />

      <Text style={styles.wallet__section}>Send</Text>
      <Text style={styles.wallet__hint}>
        Email is only how we find their wallet. Then pick your balance or Apple Pay.
      </Text>
      <View style={styles.wallet__send}>
        <Field
          autoCapitalize="none"
          keyboardType="email-address"
          label="Their Sleepa email"
          onChangeText={onPayeeEmail}
          placeholder="ben@sleepa.test"
          value={payeeEmail}
        />
        <Button label="Find account" loading={busy} onPress={findPayee} variant="ghost" />
        {payee ? <Text style={styles.wallet__payee}>Paying {payee.name}</Text> : null}
        <Field
          keyboardType="decimal-pad"
          label="Amount (USD)"
          onChangeText={setSendAmount}
          value={sendAmount}
        />
        <Text style={styles.wallet__sourceLabel}>Pay with</Text>
        <View style={styles.wallet__sources}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: sendSource === "balance" }}
            onPress={() => setSendSource("balance")}
            style={[
              styles.wallet__source,
              sendSource === "balance" && styles.wallet__sourceOn,
            ]}
          >
            <Text style={styles.wallet__sourceText}>Balance</Text>
            <Text style={styles.wallet__sourceMeta}>Free · {formatCents(available)}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: sendSource === "card", disabled: !cardReady }}
            disabled={!cardReady}
            onPress={() => setSendSource("card")}
            style={[
              styles.wallet__source,
              sendSource === "card" && styles.wallet__sourceOn,
              !cardReady && styles.wallet__sourceOff,
            ]}
          >
            <Text style={styles.wallet__sourceText}>Apple Pay or card</Text>
            <Text style={styles.wallet__sourceMeta}>{cardReady ? "Card fee · $5 min" : "Stripe off"}</Text>
          </Pressable>
        </View>
        {sendSource === "balance" && payee && sendCents() > available ? (
          <Text style={styles.wallet__hint}>
            Not enough in your balance. Pick Apple Pay or add money first.
          </Text>
        ) : null}
        <Button
          disabled={!canSend}
          label={sendSource === "balance" ? "Send from balance" : "Pay with Apple Pay or card"}
          loading={busy}
          onPress={send}
        />
      </View>

      <Text style={styles.wallet__section}>Cash out</Text>
      {wallet?.payoutsEnabled ? (
        <>
          <Field
            keyboardType="decimal-pad"
            label="Amount (USD)"
            onChangeText={setWithdrawAmount}
            value={withdrawAmount}
          />
          <Button label="Send to bank (ACH)" loading={busy} onPress={cashOut} variant="ghost" />
        </>
      ) : (
        <Button
          label={
            wallet?.identityDue || (wallet?.bankLinked && !wallet.payoutsEnabled)
              ? "Finish payout setup"
              : "Connect your bank"
          }
          onPress={() => router.push("/wallet/connect")}
          variant="ghost"
        />
      )}

      <Text style={styles.wallet__section}>History</Text>
      <View style={styles.wallet__list}>
        {!wallet?.txns.length ? (
          <Empty body="Deposits, sends, entries, payouts, and cash-outs will show up here." title="No movements yet" />
        ) : (
          wallet.txns.map((txn) => (
            <Card key={txn.id}>
              <Text style={styles.wallet__txnKind}>
                {txnLabel(txn.kind, txn.counterpartyName)}
              </Text>
              <Text
                style={[
                  styles.wallet__txnAmount,
                  txn.amountCents < 0 ? styles.wallet__txnLoss : styles.wallet__txnWin,
                ]}
              >
                {formatCents(txn.amountCents)}
              </Text>
              <Text style={styles.wallet__txnMeta}>{txn.status}</Text>
            </Card>
          ))
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wallet__lede: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
  },
  wallet__banner: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 15,
  },
  wallet__kicker: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    letterSpacing: 1.4,
    marginTop: 18,
    textTransform: "uppercase",
  },
  wallet__balance: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 52,
    letterSpacing: -1,
    marginTop: 4,
  },
  wallet__pending: {
    color: colors.muted,
    fontFamily: fonts.sans,
    marginBottom: 16,
  },
  wallet__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
    marginBottom: 12,
  },
  wallet__section: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
    marginBottom: 10,
    marginTop: 22,
  },
  wallet__hint: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  wallet__send: {
    gap: 10,
  },
  wallet__payee: {
    color: colors.good,
    fontFamily: fonts.sansMedium,
    fontSize: 15,
  },
  wallet__sourceLabel: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
  },
  wallet__sources: {
    flexDirection: "row",
    gap: 8,
  },
  wallet__source: {
    borderColor: colors.line,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  wallet__sourceOn: {
    backgroundColor: colors.surface,
    borderColor: colors.accent,
  },
  wallet__sourceOff: {
    opacity: 0.45,
  },
  wallet__sourceText: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
    fontSize: 15,
  },
  wallet__sourceMeta: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 12,
    marginTop: 4,
  },
  wallet__presets: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  wallet__preset: {
    flex: 1,
  },
  wallet__list: {
    gap: 10,
  },
  wallet__txnKind: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
    fontSize: 16,
  },
  wallet__txnAmount: {
    fontFamily: fonts.serif,
    fontSize: 22,
    marginTop: 4,
  },
  wallet__txnWin: {
    color: colors.good,
  },
  wallet__txnLoss: {
    color: colors.bad,
  },
  wallet__txnMeta: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 13,
    marginTop: 4,
  },
});
