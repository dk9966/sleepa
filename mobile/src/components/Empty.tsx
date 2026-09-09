import { StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/lib/theme";

export function Empty({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.empty__title}>{title}</Text>
      <Text style={styles.empty__body}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    paddingVertical: 20,
  },
  empty__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 20,
  },
  empty__body: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 15,
    marginTop: 6,
  },
});
