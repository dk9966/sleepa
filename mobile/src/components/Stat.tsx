import { StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/lib/theme";

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.stat__label}>{label}</Text>
      <Text style={styles.stat__value}>{value}</Text>
      {hint ? <Text style={styles.stat__hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stat: {
    flex: 1,
    minWidth: 96,
    paddingVertical: 4,
  },
  stat__label: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  stat__value: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 26,
    marginTop: 6,
  },
  stat__hint: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 12,
    marginTop: 2,
  },
});
