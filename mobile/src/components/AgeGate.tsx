import { type ReactNode, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { Brand } from "@/components/Brand";
import { confirmAge, hasConfirmedAge, onAgeConfirmationChange } from "@/lib/age";
import { colors, fonts } from "@/lib/theme";

export function AgeGate({ children }: { children: ReactNode }) {
  const [ok, setOk] = useState<boolean | null>(null);

  useEffect(() => {
    hasConfirmedAge().then(setOk);
    return onAgeConfirmationChange(() => {
      hasConfirmedAge().then(setOk);
    });
  }, []);

  if (ok === null) {
    return <View style={styles.ageGate} />;
  }

  if (!ok) {
    return (
      <View style={styles.ageGate}>
        <Brand />
        <Text style={styles.ageGate__kicker}>18+</Text>
        <Text style={styles.ageGate__title}>You must be 18 or older</Text>
        <Text style={styles.ageGate__body}>
          Sleepa events have a fixed entry fee. Hit every night’s goals and you split the pool
          with the other finishers. Miss a night and you don’t qualify. This is not a game of
          chance against other people.
        </Text>
        <Button label="I am 18 or older" onPress={() => confirmAge().then(() => setOk(true))} />
      </View>
    );
  }

  return children;
}

const styles = StyleSheet.create({
  ageGate: {
    backgroundColor: colors.bg,
    flex: 1,
    justifyContent: "center",
    padding: 28,
  },
  ageGate__kicker: {
    color: colors.accent,
    fontFamily: fonts.sansMedium,
    letterSpacing: 2,
    marginBottom: 10,
    marginTop: 28,
    textTransform: "uppercase",
  },
  ageGate__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 36,
    lineHeight: 42,
    marginBottom: 12,
  },
  ageGate__body: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 28,
  },
});
