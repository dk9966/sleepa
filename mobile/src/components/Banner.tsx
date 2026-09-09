import { type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { colors } from "@/lib/theme";

export function Banner({ children, warn }: { children: ReactNode; warn?: boolean }) {
  return <View style={[styles.banner, warn && styles.bannerWarn]}>{children}</View>;
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  bannerWarn: {
    borderColor: colors.accentDim,
  },
});
