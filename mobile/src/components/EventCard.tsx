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
  chips,
  badge,
  featured,
  onPress,
  style,
}: {
  title: string;
  meta: string;
  stakeCents: number;
  poolCents?: number;
  joined?: number;
  chips?: string[];
  badge?: string;
  featured?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  if (featured) {
    return (
      <Card onPress={onPress} style={style}>
        <Text numberOfLines={2} style={styles.eventCard__featuredTitle}>
          {title}
        </Text>
        {poolCents !== undefined ? (
          <View style={styles.eventCard__prize}>
            <Text style={styles.eventCard__prizeLabel}>Prize pool</Text>
            <Text style={styles.eventCard__prizeValue}>{formatCents(poolCents)}</Text>
          </View>
        ) : null}
        {joined !== undefined ? (
          <Text style={styles.eventCard__joined}>
            {joined} joined · {formatCents(stakeCents)} to join
          </Text>
        ) : (
          <Text style={styles.eventCard__joined}>{formatCents(stakeCents)} to join</Text>
        )}
        {chips && chips.length > 0 ? (
          <View style={styles.eventCard__chips}>
            {chips.map((chip) => (
              <View key={chip} style={styles.eventCard__chip}>
                <Text style={styles.eventCard__chipLabel}>{chip}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text numberOfLines={2} style={styles.eventCard__meta}>
            {meta}
          </Text>
        )}
      </Card>
    );
  }

  return (
    <Card onPress={onPress} style={style}>
      <View style={styles.eventCard__top}>
        <Text style={styles.eventCard__badge}>
          {badge ?? (poolCents !== undefined ? "Open now" : "Event")}
        </Text>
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
  eventCard__featuredTitle: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 26,
  },
  eventCard__prize: {
    marginTop: 14,
  },
  eventCard__prizeLabel: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  eventCard__prizeValue: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 32,
    letterSpacing: -0.4,
    marginTop: 2,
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
  eventCard__chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  eventCard__chip: {
    backgroundColor: colors.mark,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  eventCard__chipLabel: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
    fontSize: 12,
  },
});
