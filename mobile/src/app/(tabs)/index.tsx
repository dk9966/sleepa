import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { Children, type ReactNode, useCallback, useEffect, useState } from "react";
import {
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  useWindowDimensions,
  View,
} from "react-native";
import { EventCard } from "@/components/EventCard";
import { Screen } from "@/components/Screen";
import { api } from "@/lib/api";
import { onAppleHealthSynced } from "@/lib/appleHealth";
import { formatBedtime, formatDay, formatHours, formatScore } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import type { MyPot, PublicEvent, SleepNightRow, SleepSummary } from "@/lib/types";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const [summary, setSummary] = useState<SleepSummary | null>(null);
  const [mine, setMine] = useState<MyPot[]>([]);
  const [publicEvents, setPublicEvents] = useState<PublicEvent[]>([]);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);

  async function load() {
    const [sleep, myPots, pub] = await Promise.all([
      api<SleepSummary>("/sleep/summary"),
      api<{ pots: MyPot[] }>("/pots/mine"),
      api<{ events: PublicEvent[] }>("/public/pots"),
    ]);
    setSummary(sleep);
    setMine(myPots.pots);
    setPublicEvents(pub.events);
  }

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
    }, [])
  );

  useEffect(() => {
    return onAppleHealthSynced(() => {
      load().catch(() => undefined);
    });
  }, []);

  async function onRefresh() {
    setRefreshing(true);
    try {
      await load();
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setRefreshing(false);
    }
  }

  const last = summary?.lastNight ?? null;
  const past = (summary?.recent ?? []).filter((night) => night.day !== last?.day);
  const live = mine.filter((pot) => pot.status === "live");
  const cardWidth = Math.min(300, width * 0.72);

  function togglePast() {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPastOpen((open) => !open);
  }

  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      <View style={styles.home__sleep}>
        <View style={styles.home__sleepHead}>
          <Text style={styles.home__sleepKicker}>Last night</Text>
          {past.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: pastOpen }}
              hitSlop={8}
              onPress={togglePast}
              style={styles.home__pastBtn}
            >
              <Text style={styles.home__pastBtnLabel}>Past nights</Text>
              <Ionicons
                color={colors.muted}
                name={pastOpen ? "chevron-up" : "chevron-down"}
                size={14}
              />
            </Pressable>
          ) : null}
        </View>
        {last ? (
          <View style={styles.home__sleepStats}>
            <SleepMetric label="Score" value={formatScore(last.score)} />
            <SleepMetric label="Sleep" value={formatHours(last.totalSleepSeconds)} />
            <SleepMetric label="Bedtime" value={formatBedtime(last.bedtimeStart)} />
          </View>
        ) : (
          <Text style={styles.home__sleepEmpty}>No sleep yet</Text>
        )}
      </View>

      {pastOpen && past.length > 0 ? (
        <View style={styles.home__nights}>
          {past.map((night) => (
            <NightRow key={night.day} night={night} />
          ))}
        </View>
      ) : null}

      {error ? <Text style={styles.home__error}>{error}</Text> : null}

      <EventRail empty="Nothing live. Join a public event or open one in a group." title="Your events">
        {live.map((pot) => (
          <EventCard
            key={pot.id}
            meta={`${pot.goalLabel} · ${pot.nightCount} night${pot.nightCount === 1 ? "" : "s"}`}
            onPress={() => router.push(`/event/${pot.id}`)}
            stakeCents={pot.stakeCents}
            style={{ flexShrink: 0, width: cardWidth }}
            title={pot.title}
          />
        ))}
      </EventRail>

      <EventRail empty="Public rooms seed themselves each day once the server is running." title="Open to join">
        {publicEvents.map((event) => (
          <EventCard
            key={event.id}
            joined={event.joined}
            meta={`${event.goals} · ${event.nightCount} night${event.nightCount === 1 ? "" : "s"} · ${event.targetDay}`}
            onPress={() => router.push(`/event/${event.id}`)}
            poolCents={event.poolCents}
            stakeCents={event.stakeCents}
            style={{ flexShrink: 0, width: cardWidth }}
            title={event.title}
          />
        ))}
      </EventRail>
    </Screen>
  );
}

function EventRail({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.home__rail}>
      <Text style={styles.home__section}>{title}</Text>
      {Children.toArray(children).length === 0 ? (
        <Text style={styles.home__railEmpty}>{empty}</Text>
      ) : (
        <ScrollView
          contentContainerStyle={styles.home__railTrack}
          decelerationRate="fast"
          directionalLockEnabled
          horizontal
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          style={styles.home__railScroll}
        >
          {children}
        </ScrollView>
      )}
    </View>
  );
}

function SleepMetric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.home__metric}>
      <Text numberOfLines={1} style={styles.home__metricValue}>
        {value}
      </Text>
      <Text style={styles.home__metricLabel}>{label}</Text>
    </View>
  );
}

function NightRow({ night }: { night: SleepNightRow }) {
  return (
    <View style={styles.home__night}>
      <Text style={styles.home__nightTitle}>{formatDay(night.day)}</Text>
      <Text style={styles.home__nightMeta}>
        {formatScore(night.score)} · {formatHours(night.totalSleepSeconds)} ·{" "}
        {formatBedtime(night.bedtimeStart)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  home__sleep: {
    gap: 8,
    paddingBottom: 2,
    paddingTop: 4,
  },
  home__sleepHead: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  home__sleepKicker: {
    color: colors.accent,
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  home__sleepStats: {
    flexDirection: "row",
    gap: 12,
  },
  home__metric: {
    flex: 1,
    minWidth: 0,
  },
  home__metricValue: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
  },
  home__metricLabel: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 10,
    letterSpacing: 0.8,
    marginTop: 2,
    textTransform: "uppercase",
  },
  home__sleepEmpty: {
    color: colors.muted,
    fontFamily: fonts.serif,
    fontSize: 20,
    paddingVertical: 4,
  },
  home__pastBtn: {
    alignItems: "center",
    flexDirection: "row",
    gap: 2,
    paddingVertical: 2,
  },
  home__pastBtnLabel: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 12,
  },
  home__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
    marginTop: 8,
  },
  home__section: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 20,
    marginBottom: 10,
  },
  home__nights: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
    paddingBottom: 4,
  },
  home__night: {
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  home__nightTitle: {
    color: colors.muted,
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 13,
  },
  home__nightMeta: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 13,
  },
  home__rail: {
    marginTop: 16,
  },
  home__railScroll: {
    marginHorizontal: -20,
  },
  home__railTrack: {
    gap: 12,
    paddingHorizontal: 20,
  },
  home__railEmpty: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 20,
  },
});
