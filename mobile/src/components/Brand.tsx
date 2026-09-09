import { StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/lib/theme";

export function Brand() {
  return (
    <View style={styles.brand}>
      <View style={styles.brand__mark}>
        <Text style={styles.brand__letter}>S</Text>
      </View>
      <Text style={styles.brand__name}>Sleepa</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  brand__mark: {
    alignItems: "center",
    backgroundColor: colors.mark,
    borderRadius: 9,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  brand__letter: {
    color: colors.text,
    fontFamily: fonts.serifSemi,
    fontSize: 16,
  },
  brand__name: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 26,
  },
});
