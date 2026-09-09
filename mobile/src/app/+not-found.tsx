import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/lib/theme";

export default function NotFound() {
  return (
    <>
      <Stack.Screen options={{ title: "Missing" }} />
      <View style={styles.missing}>
        <Text style={styles.missing__title}>That screen isn’t here.</Text>
        <Link href="/" style={styles.missing__link}>
          Go home
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  missing: {
    backgroundColor: colors.bg,
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  missing__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 28,
  },
  missing__link: {
    color: colors.accent,
    fontFamily: fonts.sansMedium,
    marginTop: 16,
  },
});
