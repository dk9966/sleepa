import { StyleSheet, Text } from "react-native";
import { Screen } from "@/components/Screen";
import { colors, fonts } from "@/lib/theme";

export default function LegalScreen() {
  return (
    <Screen>
      <Text style={styles.legal__title}>Official Rules</Text>
      <Text style={styles.legal__body}>
        Sleepa events are skill contests scored by Oura. You pay a fixed entry fee from your in-app
        wallet. If you hit every goal, every night of the event, you qualify for an equal share of
        the prize pool with the other finishers. If you miss a night, you do not qualify. There is
        no extra charge for missing. If nobody finishes, entry fees are returned to wallets.
      </Text>
      <Text style={styles.legal__body}>
        You must be 18 or older. Money is held by Stripe on Sleepa’s behalf. Cash-outs go Instant to
        a US bank or debit card, usually within 30 minutes. Sleepa is not a casino and does not offer
        games of chance.
      </Text>
      <Text style={styles.legal__body}>
        Apple Inc. is not a sponsor of, and is not involved with, Sleepa events. Apple does not
        endorse, administer, or provide any prize for any event, and has no responsibility for any
        event or prize paid out.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  legal__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 32,
    marginBottom: 16,
  },
  legal__body: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 16,
  },
});
