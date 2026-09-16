import { Children, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/lib/theme";

/**
 * Titled row of cards that scrolls sideways and bleeds past the screen padding.
 * With no cards it renders `empty`, or nothing at all when there is no fallback.
 */
export function EventRail({
  title,
  empty,
  children,
}: {
  title: string;
  empty?: ReactNode;
  children: ReactNode;
}) {
  const cards = Children.toArray(children);
  if (cards.length === 0 && !empty) {
    return null;
  }

  return (
    <View style={styles.rail}>
      <Text style={styles.rail__title}>{title}</Text>
      {cards.length === 0 ? (
        empty
      ) : (
        <ScrollView
          contentContainerStyle={styles.rail__track}
          decelerationRate="fast"
          directionalLockEnabled
          horizontal
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          style={styles.rail__scroll}
        >
          {children}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    marginTop: 24,
  },
  rail__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 20,
    marginBottom: 12,
  },
  rail__scroll: {
    marginHorizontal: -20,
  },
  rail__track: {
    gap: 12,
    paddingHorizontal: 20,
  },
});
