import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { EventCard } from "@/components/EventCard";
import { EventRail } from "@/components/EventRail";
import { Screen } from "@/components/Screen";
import { WeeklySleep } from "@/components/WeeklySleep";
import { api } from "@/lib/api";
import { onAppleHealthSynced } from "@/lib/appleHealth";
import { useAuth } from "@/lib/auth";
import { colors, fonts } from "@/lib/theme";
import type { MyPot, PublicEvent, SleepSummary } from "@/lib/types";

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const { user } = useAuth();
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

  const live = mine.filter((pot) => pot.status === "live");
  const joinedIds = new Set(live.map((pot) => pot.id));
  const suggested = publicEvents.filter((event) => !joinedIds.has(event.id));
  const cardWidth = Math.min(300, width * 0.72);
  const timeZone = user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      <WeeklySleep lastNight={summary?.lastNight ?? null} nights={summary?.recent ?? []} timeZone={timeZone} />

      {error ? <Text style={styles.home__error}>{error}</Text> : null}

      {suggested.length > 0 ? (
        <View style={styles.home__section}>
          <Text style={styles.home__heading}>Suggested events</Text>
          <View style={styles.home__suggested}>
            {suggested.map((event) => (
              <EventCard
                key={event.id}
                chips={eventChips(event)}
                featured
                joined={event.joined}
                meta={event.goals}
                onPress={() => router.push(`/event/${event.id}`)}
                poolCents={event.poolCents}
                stakeCents={event.stakeCents}
                title={event.title}
              />
            ))}
          </View>
        </View>
      ) : null}

      <EventRail title="Your events">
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
    </Screen>
  );
}

function eventChips(event: PublicEvent): string[] {
  const goals = event.goals
    .split(" · ")
    .filter((part) => part && part !== "no goals" && !part.toLowerCase().startsWith("score"));
  return [
    ...goals,
    `${event.nightCount} night${event.nightCount === 1 ? "" : "s"}`,
    `${formatJoin(event.stakeCents)} entry`,
  ];
}

function formatJoin(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

const styles = StyleSheet.create({
  home__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
    marginTop: 12,
  },
  home__section: {
    marginTop: 24,
  },
  home__heading: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 20,
    marginBottom: 12,
  },
  home__suggested: {
    gap: 12,
  },
});
