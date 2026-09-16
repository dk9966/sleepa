import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { Button } from "@/components/Button";
import { ChallengeFilterSheet } from "@/components/ChallengeFilterSheet";
import { Empty } from "@/components/Empty";
import { EventCard } from "@/components/EventCard";
import { EventRail } from "@/components/EventRail";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { api, ApiError } from "@/lib/api";
import { filterChallenges, filtersOn, noFilters, type ChallengeFilters } from "@/lib/challenges";
import { formatLockIn } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import type { Challenge } from "@/lib/types";

export default function ChallengesScreen() {
  const { width } = useWindowDimensions();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<ChallengeFilters>(noFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    const data = await api<{ challenges: Challenge[] }>("/challenges");
    setChallenges(data.challenges);
  }

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
    }, [])
  );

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

  async function joinWithCode() {
    setError("");
    setBusy(true);
    try {
      const data = await api<{ challenge: Challenge | null }>("/challenges/join", {
        method: "POST",
        body: JSON.stringify({ inviteCode: code }),
      });
      setCode("");
      await load();
      if (data.challenge) {
        router.push(`/event/${data.challenge.id}`);
      } else {
        setError("That code has no open challenge yet.");
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setError("No challenge has that invite code.");
        return;
      }
      setError(err instanceof Error ? err.message : "Could not join");
    } finally {
      setBusy(false);
    }
  }

  const shown = useMemo(
    () => filterChallenges(challenges, query, filters),
    [challenges, query, filters]
  );
  const open = shown.filter((challenge) => challenge.status === "live" && !challenge.joinedByMe);
  const mine = [
    ...shown.filter((challenge) => challenge.joinedByMe && challenge.status === "live"),
    ...shown.filter((challenge) => challenge.joinedByMe && challenge.status !== "live"),
  ];
  const cardWidth = Math.min(300, width * 0.72);
  const searching = query.trim().length > 0 || filtersOn(filters);

  return (
    <Screen scroll={false} style={styles.challenges}>
      <View style={styles.challenges__head}>
        <Pressable onPress={() => setFiltersOpen(true)} style={styles.challenges__icon}>
          <Ionicons color={colors.text} name="options-outline" size={20} />
          {filtersOn(filters) ? <View style={styles.challenges__pip} /> : null}
        </Pressable>
        <View style={styles.challenges__search}>
          <Ionicons color={colors.muted} name="search" size={17} />
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setQuery}
            placeholder="Search challenges"
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            style={styles.challenges__input}
            value={query}
          />
        </View>
        <Pressable
          onPress={() => router.push("/challenge/create")}
          style={[styles.challenges__icon, styles.challenges__add]}
        >
          <Ionicons color={colors.ink} name="add" size={24} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.challenges__body}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            onRefresh={onRefresh}
            refreshing={refreshing}
            tintColor={colors.accent}
          />
        }
      >
        {error ? <Text style={styles.challenges__error}>{error}</Text> : null}

        <EventRail
          empty={
            searching ? (
              <Empty body="Try another search or clear your filters." title="No matches" />
            ) : (
              <Empty
                body="Start one with the plus button, or paste an invite code below."
                title="Nothing open"
              />
            )
          }
          title="Current events"
        >
          {open.map((challenge) => (
            <EventCard
              chips={challengeChips(challenge)}
              featured
              joined={challenge.joined}
              key={challenge.id}
              meta={challenge.goalLabel}
              onPress={() => router.push(`/event/${challenge.id}`)}
              poolCents={challenge.poolCents}
              stakeCents={challenge.stakeCents}
              style={{ flexShrink: 0, width: cardWidth }}
              title={challenge.title}
            />
          ))}
        </EventRail>

        {mine.length > 0 ? (
          <View style={styles.challenges__section}>
            <Text style={styles.challenges__heading}>Yours</Text>
            <View style={styles.challenges__list}>
              {mine.map((challenge) => (
                <EventCard
                  badge={challenge.status === "live" ? "Live" : "Settled"}
                  key={challenge.id}
                  meta={challengeMeta(challenge)}
                  onPress={() => router.push(`/event/${challenge.id}`)}
                  poolCents={challenge.poolCents}
                  stakeCents={challenge.stakeCents}
                  title={challenge.title}
                />
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.challenges__section}>
          <Text style={styles.challenges__heading}>Join with a code</Text>
          <View style={styles.challenges__join}>
            <Field
              autoCapitalize="characters"
              label="Invite code"
              onChangeText={setCode}
              placeholder="HOUSE1"
              value={code}
            />
            <Button label="Join" loading={busy} onPress={joinWithCode} variant="ghost" />
          </View>
        </View>
      </ScrollView>

      <ChallengeFilterSheet
        filters={filters}
        onApply={(next) => {
          setFilters(next);
          setFiltersOpen(false);
        }}
        onClose={() => setFiltersOpen(false)}
        open={filtersOpen}
      />
    </Screen>
  );
}

function challengeChips(challenge: Challenge): string[] {
  const goals = challenge.goalLabel.split(" · ").filter((part) => part && part !== "no goals");
  return [formatLockIn(challenge.locksAt), ...goals, nightLabel(challenge.nightCount)];
}

function challengeMeta(challenge: Challenge): string {
  return [
    challenge.goalLabel,
    nightLabel(challenge.nightCount),
    challenge.inviteCode ? `code ${challenge.inviteCode}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function nightLabel(nightCount: number): string {
  return `${nightCount} night${nightCount === 1 ? "" : "s"}`;
}

const styles = StyleSheet.create({
  challenges: {
    flex: 1,
    paddingBottom: 0,
  },
  challenges__head: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    paddingBottom: 4,
  },
  challenges__icon: {
    alignItems: "center",
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  challenges__add: {
    backgroundColor: colors.btn,
    borderColor: colors.btn,
  },
  challenges__pip: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    height: 7,
    position: "absolute",
    right: 9,
    top: 9,
    width: 7,
  },
  challenges__search: {
    alignItems: "center",
    backgroundColor: colors.bg2,
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    height: 44,
    paddingHorizontal: 14,
  },
  challenges__input: {
    color: colors.text,
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 15,
  },
  challenges__body: {
    paddingBottom: 36,
  },
  challenges__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
    marginTop: 14,
  },
  challenges__section: {
    marginTop: 24,
  },
  challenges__heading: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 20,
    marginBottom: 12,
  },
  challenges__list: {
    gap: 12,
  },
  challenges__join: {
    gap: 12,
  },
});
