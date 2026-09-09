import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text } from "react-native";
import { fonts } from "@/lib/theme";

export function GoogleSignInButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.auth__google}>
      <Ionicons color="#4285F4" name="logo-google" size={18} />
      <Text style={styles.auth__googleLabel}>Continue with Google</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  auth__google: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: "#fff",
    borderRadius: 24,
    flexDirection: "row",
    gap: 8,
    height: 48,
    justifyContent: "center",
  },
  auth__googleLabel: {
    color: "#000",
    fontFamily: fonts.sansSemi,
    fontSize: 16,
  },
});
