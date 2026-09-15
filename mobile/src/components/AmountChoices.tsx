import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatCents } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";

export type AmountChoice = {
  cents: number;
  caption?: string;
};

export function AmountChoices({
  amounts,
  selectedCents,
  onSelect,
}: {
  amounts: AmountChoice[];
  selectedCents: number;
  onSelect: (cents: number) => void;
}) {
  if (!amounts.length) {
    return null;
  }

  return (
    <View style={styles.amountChoices}>
      {amounts.map((choice) => {
        const on = choice.cents === selectedCents;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            key={`${choice.cents}-${choice.caption ?? ""}`}
            onPress={() => onSelect(choice.cents)}
            style={[styles.amountChoices__chip, on && styles.amountChoices__chipOn]}
          >
            <Text style={styles.amountChoices__value}>{formatCents(choice.cents)}</Text>
            {choice.caption ? (
              <Text style={styles.amountChoices__caption}>{choice.caption}</Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  amountChoices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  amountChoices__chip: {
    borderColor: colors.line,
    borderRadius: 14,
    borderWidth: 1,
    flexGrow: 1,
    minWidth: "28%",
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  amountChoices__chipOn: {
    backgroundColor: colors.surface,
    borderColor: colors.accent,
  },
  amountChoices__value: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
    fontSize: 16,
  },
  amountChoices__caption: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 12,
    marginTop: 4,
  },
});
