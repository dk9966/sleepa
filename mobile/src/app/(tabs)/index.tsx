import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Card } from "@/components/Card";
import { Empty } from "@/components/Empty";
import { EventCard } from "@/components/EventCard";
import { Screen } from "@/components/Screen";
import { Stat } from "@/components/Stat";
import { api } from "@/lib/api";
import { onAppleHealthSynced } from "@/lib/appleHealth";
import { formatBedtime, formatDay, formatHours, formatScore } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import type { MyPot, PublicEvent, SleepNightRow, SleepSummary } from "@/lib/types";

export default function HomeScreen() {
  const [summary, setSummary] = useState<SleepSummary | null>(null);
  const [mine, setMine] = useState<MyPot[]>([]);
  const [publicEvents, setPublicEvents] = useState<PublicEvent[]>([]);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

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

  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      <Text style={styles.home__kicker}>Last night</Text>
      {last ? (
        <Card>
          <Text style={styles.home__nightDay}>{formatDay(last.day)}</Text>
          <View style={styles.home__stats}>
            <Stat label="Score" value={formatScore(last.score)} />
            <Stat label="Sleep" value={formatHours(last.totalSleepSeconds)} />
            <Stat label="Bedtime" value={formatBedtime(last.bedtimeStart)} />
          </View>
        </Card>
      ) : (
        <Empty
          body="Nights show up here after Apple Health is on. Connect it from the You tab."
          title="No sleep yet"
        />
      )}

      {error ? <Text style={styles.home__error}>{error}</Text> : null}

      {past.length > 0 ? (
        <>
          <Text style={styles.home__section}>Past nights</Text>
          <View style={styles.home__nights}>
            {past.map((night) => (
              <NightRow key={night.day} night={night} />
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.home__section}>Your events</Text>
      <View style={styles.home__list}>
        {live.length === 0 ? (
          <Empty body="Join a public event or open one in a group." title="Nothing live" />
        ) : (
          live.map((pot) => (
            <EventCard
              key={pot.id}
              meta={`${pot.goalLabel} · ${pot.nightCount} night${pot.nightCount === 1 ? "" : "s"}`}
              onPress={() => router.push(`/event/${pot.id}`)}
              stakeCents={pot.stakeCents}
              title={pot.title}
            />
          ))
        )}
      </View>

      <Text style={styles.home__kicker}>Open now</Text>
      <Text style={styles.home__section}>Jump into a live event</Text>
      <View style={styles.home__list}>
        {publicEvents.length === 0 ? (
          <Empty
            body="Public rooms seed themselves each day once the server is running."
            title="No public events"
          />
        ) : (
          publicEvents.map((event) => (
            <EventCard
              key={event.id}
              joined={event.joined}
              meta={`${event.goals} · ${event.nightCount} night${event.nightCount === 1 ? "" : "s"} · ${event.targetDay}`}
              onPress={() => router.push(`/event/${event.id}`)}
              poolCents={event.poolCents}
              stakeCents={event.stakeCents}
              title={event.title}
            />
          ))
        )}
      </View>
    </Screen>
  );
}

function NightRow({ night }: { night: SleepNightRow }) {
  return (
    <View style={styles.home__night}>
      <View style={styles.home__nightCopy}>
        <Text style={styles.home__nightTitle}>{formatDay(night.day)}</Text>
        <Text style={styles.home__nightMeta}>
          {formatBedtime(night.bedtimeStart)} · {formatHours(night.totalSleepSeconds)}
        </Text>
      </View>
      <Text style={styles.home__nightScore}>{formatScore(night.score)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  home__kicker: {
    color: colors.accent,
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    letterSpacing: 1.6,
    marginBottom: 10,
    marginTop: 8,
    textTransform: "uppercase",
  },
  home__nightDay: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 24,
  },
  home__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
    marginTop: 10,
  },
  home__stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 12,
  },
  home__section: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
    marginBottom: 10,
    marginTop: 22,
  },
  home__nights: {
    gap: 8,
  },
  home__night: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  home__nightCopy: {
    flex: 1,
    marginRight: 12,
  },
  home__nightTitle: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
    fontSize: 16,
  },
  home__nightMeta: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 13,
    marginTop: 2,
  },
  home__nightScore: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
  },
  home__list: {
    gap: 12,
    marginBottom: 8,
  },
});
