import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { colors, fonts } from "@/lib/theme";

export function Button({
  label,
  onPress,
  variant = "solid",
  disabled,
  loading,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: "solid" | "ghost" | "danger";
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.btn,
        variant === "ghost" && styles.btnGhost,
        variant === "danger" && styles.btnDanger,
        (disabled || loading) && styles.btnDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === "solid" ? colors.ink : colors.text} />
      ) : (
        <Text
          style={[
            styles.btn__label,
            variant === "ghost" && styles.btnGhost__label,
            variant === "danger" && styles.btnDanger__label,
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.btn,
    borderRadius: 999,
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  btnGhost: {
    backgroundColor: "transparent",
    borderColor: colors.line,
    borderWidth: 1,
  },
  btnDanger: {
    backgroundColor: "transparent",
    borderColor: colors.bad,
    borderWidth: 1,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  btn__label: {
    color: colors.ink,
    fontFamily: fonts.sansSemi,
    fontSize: 16,
  },
  btnGhost__label: {
    color: colors.text,
  },
  btnDanger__label: {
    color: colors.bad,
  },
});
