import { CardField, collectBankAccountForSetup, confirmSetupIntent, createToken } from "@stripe/stripe-react-native";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AmountChoices, type AmountChoice } from "@/components/AmountChoices";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { api, ApiError, WITHDRAW_MS } from "@/lib/api";
import { centsFromUsd, formatCents, usdFromCents } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import type { WalletView } from "@/lib/types";

type BankSession = {
  clientSecret: string;
  setupIntentId: string;
  name: string;
  email: string;
};

let pendingBankSetupId: string | null = null;

function setupSucceeded(status: string | undefined) {
  return status === "Succeeded" || status === "succeeded";
}

function setupNeedsConfirm(status: string | undefined) {
  return status === "RequiresConfirmation" || status === "requires_confirmation";
}

function payoutAmounts(available: number, min: number): AmountChoice[] {
  if (available < min) {
    return [];
  }
  const choices: AmountChoice[] = [];
  const half = Math.floor(available / 200) * 100;
  if (min < available && min !== half) {
    choices.push({ cents: min, caption: "Min" });
  }
  if (half >= min && half < available) {
    choices.push({ cents: half, caption: "Half" });
  }
  choices.push({ cents: available, caption: "All" });
  return choices;
}

export default function WalletPayoutScreen() {
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cardComplete, setCardComplete] = useState(false);

  async function load() {
    const data = await api<WalletView>("/wallet");
    setWallet(data);
    setAmount((current) => {
      if (current) {
        return current;
      }
      if (data.availableCents >= data.minWithdrawCents) {
        return usdFromCents(data.availableCents);
      }
      return "";
    });
    return data;
  }

  async function finishPendingBank() {
    const setupIntentId = pendingBankSetupId;
    if (!setupIntentId) {
      return;
    }
    try {
      await api("/wallet/bank-confirm", {
        method: "POST",
        body: JSON.stringify({ setupIntentId }),
      });
      pendingBankSetupId = null;
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        return;
      }
      throw err;
    }
  }

  useFocusEffect(
    useCallback(() => {
      load()
        .then(async () => {
          if (pendingBankSetupId) {
            await finishPendingBank();
            return load();
          }
          return undefined;
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
    }, [])
  );

  async function connectBank() {
    setError("");
    setBusy(true);
    try {
      const session = await api<BankSession>("/wallet/bank-session", { method: "POST" });
      pendingBankSetupId = session.setupIntentId;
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
        if (collected.error.code === "Canceled") {
          pendingBankSetupId = null;
        } else {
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
      pendingBankSetupId = null;
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect your bank");
    } finally {
      setBusy(false);
    }
  }

  async function addDebitCard() {
    setError("");
    setBusy(true);
    try {
      const created = await createToken({ type: "Card", currency: "usd" });
      if (created.error) {
        setError(created.error.message);
        return;
      }
      if (!created.token?.id) {
        setError("Could not save your debit card");
        return;
      }
      await api("/wallet/payout-card", {
        method: "POST",
        body: JSON.stringify({ token: created.token.id }),
      });
      setCardComplete(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your debit card");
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
        body: JSON.stringify({ amountCents: centsFromUsd(amount) }),
      });
      router.replace("/(tabs)/wallet");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not cash out");
    } finally {
      setBusy(false);
    }
  }

  const available = wallet?.availableCents ?? 0;
  const min = wallet?.minWithdrawCents ?? 1000;
  const amounts = useMemo(() => payoutAmounts(available, min), [available, min]);
  const selectedCents = centsFromUsd(amount);
  const canCashOut =
    Boolean(wallet?.payoutsEnabled) && selectedCents >= min && selectedCents <= available;
  const bankLinked = wallet?.bankLinked ?? false;
  const ready = Boolean(wallet?.payoutsEnabled);
  const instantEligible = wallet?.instantEligible ?? false;
  const showDebitCard = Boolean(wallet?.stripeConfigured) && !instantEligible;

  let methodBody = "Connect a US bank or debit card for Instant cash-out, usually within 30 minutes.";
  if (!wallet) {
    methodBody = "Checking what Stripe still needs.";
  } else if (!wallet.stripeConfigured) {
    methodBody = "Stripe keys aren’t on this server, so cash-out is off.";
  } else if (ready && instantEligible) {
    methodBody = "Connected. Cash-outs Instant to this account, usually within 30 minutes.";
  } else if (ready) {
    methodBody =
      "Connected. Cash-out is Instant. If this bank can’t take Instant, add a debit card.";
  } else if (bankLinked) {
    methodBody = "Payout method is linked. Cash-out turns on after Stripe finishes checking it.";
  }

  return (
    <Screen onRefresh={() => load().catch(() => undefined)}>
      <View style={styles.payout}>
        <Card>
          <Text style={styles.payout__kicker}>Payout method</Text>
          <Text style={styles.payout__method}>Instant</Text>
          <Text style={styles.payout__hint}>{methodBody}</Text>
          {wallet?.pendingCents ? (
            <Text style={styles.payout__hint}>
              {formatCents(wallet.pendingCents)} is already on the way.
            </Text>
          ) : null}
          {wallet && wallet.stripeConfigured && !ready && !bankLinked ? (
            <View style={styles.payout__setup}>
              <Button label="Connect your bank" loading={busy} onPress={connectBank} />
            </View>
          ) : null}
          {showDebitCard ? (
            <View style={styles.payout__setup}>
              <Text style={styles.payout__hint}>
                Debit cards are the most reliable Instant destination.
              </Text>
              <CardField
                cardStyle={{
                  backgroundColor: colors.bg2,
                  textColor: colors.text,
                  placeholderColor: colors.muted,
                  borderColor: colors.line,
                  borderWidth: 1,
                  borderRadius: 14,
                }}
                onCardChange={(details) => setCardComplete(details.complete)}
                postalCodeEnabled={false}
                style={styles.payout__card}
              />
              <Button
                disabled={!cardComplete}
                label="Add debit card"
                loading={busy}
                onPress={addDebitCard}
              />
            </View>
          ) : null}
        </Card>

        {error ? <Text style={styles.payout__error}>{error}</Text> : null}

        {ready ? (
          <>
            <Text style={styles.payout__heading}>How much</Text>
            {available < min ? (
              <Text style={styles.payout__hint}>
                Cash out at least {formatCents(min)}. You have {formatCents(available)}.
              </Text>
            ) : (
              <>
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
                  disabled={!canCashOut}
                  label={selectedCents ? `Cash out ${formatCents(selectedCents)}` : "Cash out"}
                  loading={busy}
                  onPress={cashOut}
                />
              </>
            )}
          </>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  payout: {
    gap: 14,
  },
  payout__kicker: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  payout__method: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 26,
    marginTop: 8,
  },
  payout__hint: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
  },
  payout__setup: {
    gap: 10,
    marginTop: 14,
  },
  payout__card: {
    height: 50,
    marginTop: 4,
  },
  payout__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
  },
  payout__heading: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
  },
});
