import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { formatCents } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import { Card } from "./Card";

export function EventCard({
  title,
  meta,
  stakeCents,
  poolCents,
  joined,
  onPress,
  style,
}: {
  title: string;
  meta: string;
  stakeCents: number;
  poolCents?: number;
  joined?: number;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Card onPress={onPress} style={style}>
      <View style={styles.eventCard__top}>
        <Text style={styles.eventCard__badge}>{poolCents !== undefined ? "Open now" : "Event"}</Text>
        <Text style={styles.eventCard__pool}>
          {poolCents !== undefined ? `${formatCents(poolCents)} prize pool` : formatCents(stakeCents)}
        </Text>
      </View>
      <Text numberOfLines={2} style={styles.eventCard__title}>
        {title}
      </Text>
      <Text numberOfLines={2} style={styles.eventCard__meta}>
        {meta}
      </Text>
      {joined !== undefined ? (
        <Text style={styles.eventCard__joined}>
          {joined} joined · {formatCents(stakeCents)} to join
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  eventCard__top: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  eventCard__badge: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  eventCard__pool: {
    color: colors.accent,
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  eventCard__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 24,
    marginTop: 10,
  },
  eventCard__meta: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 14,
    marginTop: 6,
  },
  eventCard__joined: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 13,
    marginTop: 8,
  },
});
