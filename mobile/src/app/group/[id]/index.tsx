import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { Empty } from "@/components/Empty";
import { EventCard } from "@/components/EventCard";
import { Screen } from "@/components/Screen";
import { api } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";
import type { GroupDetail } from "@/lib/types";

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [error, setError] = useState("");

  useFocusEffect(
    useCallback(() => {
      api<GroupDetail>(`/groups/${id}`)
        .then(setDetail)
        .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
    }, [id])
  );

  if (!detail) {
    return (
      <Screen>
        <Text style={styles.group__lede}>{error || "Loading group…"}</Text>
      </Screen>
    );
  }

  const events = [
    ...detail.livePots,
    ...detail.recentPots.filter((event) => !detail.livePots.some((live) => live.id === event.id)),
  ];

  return (
    <Screen>
      <Text style={styles.group__title}>{detail.group.name}</Text>
      <Text style={styles.group__lede}>
        {detail.group.kind === "public"
          ? "Public events. Join, hit the goals, split the pool with finishers."
          : `Invite code ${detail.group.inviteCode}. Open an event when you want a lock-in.`}
      </Text>

      {detail.group.kind === "private" ? (
        <Button label="Open an event" onPress={() => router.push(`/group/${id}/create`)} />
      ) : null}

      <Text style={styles.group__section}>Members</Text>
      {detail.members.map((member) => (
        <Text key={member.userId} style={styles.group__member}>
          {member.name}
        </Text>
      ))}

      <Text style={styles.group__section}>Events</Text>
      <View style={styles.group__list}>
        {events.length === 0 ? (
          <Empty body="Open an event with an entry fee and the goals you want." title="No events yet" />
        ) : (
          events.map((event) => (
            <EventCard
              key={event.id}
              meta={`${event.targetDay} · ${event.status}`}
              onPress={() => router.push(`/event/${event.id}`)}
              stakeCents={event.stakeCents}
              title={event.title || "Event"}
            />
          ))
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 32,
  },
  group__lede: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
    marginBottom: 16,
    marginTop: 8,
  },
  group__section: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
    marginBottom: 8,
    marginTop: 22,
  },
  group__member: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 16,
    paddingVertical: 4,
  },
  group__list: {
    gap: 12,
  },
});
