import { type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/lib/theme";

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipOn]}>
      <Text style={[styles.chip__label, selected && styles.chipOn__label]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

export function ChipSelect<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <ChipRow>
      {options.map((option) => (
        <Chip
          key={String(option.value)}
          label={option.label}
          onPress={() => onChange(option.value)}
          selected={option.value === value}
        />
      ))}
    </ChipRow>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chipOn: {
    backgroundColor: colors.mark,
    borderColor: colors.accent,
  },
  chip__label: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
  },
  chipOn__label: {
    color: colors.text,
  },
});
