import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Screen } from "@/components/Screen";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatBedtime, formatCents, formatHours, formatScore } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import type { EventDetail, PublicEvent } from "@/lib/types";

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [preview, setPreview] = useState<PublicEvent | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setDetail(await api<EventDetail>(`/pots/${id}`));
      setPreview(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        const pub = await api<{ events: PublicEvent[] }>("/public/pots");
        setPreview(pub.events.find((event) => event.id === id) ?? null);
        setDetail(null);
        return;
      }
      throw err;
    }
  }

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
    }, [id])
  );

  async function join() {
    setError("");
    setBusy(true);
    try {
      if (preview) {
        await api("/public/pots/join", {
          method: "POST",
          body: JSON.stringify({ eventId: id }),
        });
      } else {
        await api(`/pots/${id}/join`, { method: "POST" });
      }
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.extra.code === "insufficient_funds") {
        router.push({
          pathname: "/(tabs)/wallet",
          params: { needed: String(err.extra.neededCents ?? "") },
        });
        return;
      }
      setError(err instanceof Error ? err.message : "Could not join");
    } finally {
      setBusy(false);
    }
  }

  async function resolve() {
    setError("");
    try {
      await api(`/pots/${id}/resolve`, { method: "POST" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not settle");
    }
  }

  if (preview && !detail) {
    return (
      <Screen>
        <Text style={styles.event__kicker}>{formatCents(preview.poolCents)} prize pool</Text>
        <Text style={styles.event__title}>{preview.title}</Text>
        <Text style={styles.event__lede}>
          {preview.goals} · {preview.nightCount} night{preview.nightCount === 1 ? "" : "s"} ·{" "}
          {formatCents(preview.stakeCents)} to join
        </Text>
        {error ? <Text style={styles.event__error}>{error}</Text> : null}
        <Button
          label={`Join · ${formatCents(preview.stakeCents)}`}
          loading={busy}
          onPress={join}
        />
      </Screen>
    );
  }

  if (!detail) {
    return (
      <Screen>
        <Text style={styles.event__lede}>{error || "Loading event…"}</Text>
      </Screen>
    );
  }

  const inEvent = detail.entries.some((entry) => entry.userId === user?.id);
  const finishers = detail.entries.filter((entry) => entry.finished).length;

  return (
    <Screen>
      <Text style={styles.event__kicker}>{formatCents(detail.poolCents)} prize pool</Text>
      <Text style={styles.event__title}>
        {detail.pot.title} · {formatCents(detail.pot.stakeCents)}
      </Text>
      <Text style={styles.event__lede}>
        {detail.goalLabel} · {detail.pot.nightCount} night{detail.pot.nightCount === 1 ? "" : "s"} ·{" "}
        {detail.pot.status}
      </Text>
      {error ? <Text style={styles.event__error}>{error}</Text> : null}

      {detail.group?.inviteCode ? (
        <View style={styles.event__invite}>
          <Text style={styles.event__inviteLabel}>Invite code</Text>
          <Text style={styles.event__inviteCode}>{detail.group.inviteCode}</Text>
        </View>
      ) : null}

      <View style={styles.event__actions}>
        {!inEvent && detail.pot.status === "live" ? (
          <Button
            label={`Join · ${formatCents(detail.pot.stakeCents)}`}
            loading={busy}
            onPress={join}
          />
        ) : null}
        {detail.pot.status === "live" ? (
          <Button label="Check for results" onPress={resolve} variant="ghost" />
        ) : null}
      </View>

      <Text style={styles.event__note}>
        {finishers} finisher{finishers === 1 ? "" : "s"} so far. Hit every night to share the pool.
        Miss and you keep nothing.
      </Text>

      {detail.entries.map((entry) => (
        <Card key={entry.userId}>
          <Text style={styles.event__player}>
            {entry.name}
            {entry.finished ? " · finished" : detail.pot.status === "resolved" ? " · missed" : ""}
          </Text>
          <Text style={styles.event__meta}>
            {entry.nightsHit}/{detail.pot.nightCount} nights
            {entry.payoutCents !== null ? ` · ${formatCents(entry.payoutCents)}` : ""}
          </Text>
          {entry.nights.map((night) => (
            <Text key={night.day} style={styles.event__night}>
              {night.day} · {night.noShow ? "no-show" : formatBedtime(night.bedtimeStart)} ·{" "}
              {night.durationSeconds ? formatHours(night.durationSeconds) : "—"} ·{" "}
              {formatScore(night.sleepScore)} ·{" "}
              {night.noShow ? "missed" : night.sleepScore === null ? "—" : night.passed ? "hit" : "missed"}
            </Text>
          ))}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  event__kicker: {
    color: colors.accent,
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  event__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 30,
    marginTop: 6,
  },
  event__lede: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
    marginBottom: 16,
    marginTop: 8,
  },
  event__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
    marginBottom: 12,
  },
  event__invite: {
    alignItems: "center",
    backgroundColor: colors.mark,
    borderRadius: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  event__inviteLabel: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  event__inviteCode: {
    color: colors.text,
    fontFamily: fonts.sansSemi,
    fontSize: 18,
    letterSpacing: 2,
  },
  event__actions: {
    gap: 10,
  },
  event__note: {
    color: colors.muted,
    fontFamily: fonts.sans,
    marginBottom: 16,
    marginTop: 14,
  },
  event__player: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 20,
  },
  event__meta: {
    color: colors.muted,
    fontFamily: fonts.sans,
    marginBottom: 8,
    marginTop: 4,
  },
  event__night: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 14,
    marginTop: 4,
  },
});
