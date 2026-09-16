import { router, Stack } from "expo-router";
import { type ReactNode, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ChipSelect } from "@/components/Chip";
import { EventCard } from "@/components/EventCard";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { centsFromUsd, formatCents, formatDay } from "@/lib/format";
import { addDays, firstJoinableNight } from "@/lib/nights";
import { colors, fonts } from "@/lib/theme";
import type { Challenge, ChallengeVisibility } from "@/lib/types";

const STEP_TITLES = ["Challenge type", "The basics", "Goal & schedule", "Confirm details"];
const MIN_STAKE_CENTS = 100;
const MAX_STAKE_CENTS = 50_000;

const VISIBILITY_COPY: Record<
  ChallengeVisibility,
  { title: string; body: string; points: string[] }
> = {
  private: {
    title: "Private",
    body: "A closed challenge between you and the people you invite.",
    points: ["Invite-only, never listed", "Share a code to fill it", "You sleep in it yourself"],
  },
  public: {
    title: "Public",
    body: "Listed for everyone on Sleepa until it locks.",
    points: ["Anyone can join before lock-in", "Bigger field, bigger pool", "You sleep in it yourself"],
  },
};

const STAKE_CHOICES = [5, 10, 25, 50].map((dollars) => ({
  value: dollars,
  label: `$${dollars}`,
}));
const NIGHT_CHOICES = [1, 3, 5, 7, 14].map((nights) => ({ value: nights, label: String(nights) }));
const BEDTIME_CHOICES = [21, 22, 23, 0].map((hour) => ({ value: hour, label: hourLabel(hour) }));
const HOUR_CHOICES = [6, 7, 8, 9].map((hours) => ({ value: hours, label: `${hours}h` }));
const SCORE_CHOICES = [70, 75, 80, 85].map((score) => ({ value: score, label: `${score}+` }));

export default function CreateChallengeScreen() {
  const { user } = useAuth();
  const timeZone = user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const startChoices = useMemo(() => {
    const first = firstJoinableNight(timeZone);
    return [0, 1, 2].map((offset) => {
      const day = addDays(first, offset);
      return { value: day, label: formatDay(day) };
    });
  }, [timeZone]);

  const [step, setStep] = useState(0);
  const [visibility, setVisibility] = useState<ChallengeVisibility>("private");
  const [title, setTitle] = useState("");
  const [stake, setStake] = useState("10");
  const [nights, setNights] = useState(1);
  const [startDay, setStartDay] = useState(startChoices[0].value);
  const [requireBedtime, setRequireBedtime] = useState(true);
  const [bedtimeHour, setBedtimeHour] = useState(23);
  const [requireDuration, setRequireDuration] = useState(true);
  const [minHours, setMinHours] = useState(7);
  const [requireScore, setRequireScore] = useState(false);
  const [minScore, setMinScore] = useState(75);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const goals = { requireBedtime, bedtimeHour, requireDuration, minHours, requireScore, minScore };
  const goalParts = describeGoals(goals);
  const stakeCents = centsFromUsd(stake);
  const lastDay = addDays(startDay, nights - 1);

  const blocker = blockerFor(step, title, stakeCents, goalParts.length);

  async function submit() {
    setError("");
    setBusy(true);
    try {
      const data = await api<{ challenge: Challenge }>("/challenges", {
        method: "POST",
        body: JSON.stringify({
          visibility,
          title: title.trim(),
          stakeCents,
          nightCount: nights,
          targetDay: startDay,
          requireScore,
          minScore,
          requireDuration,
          minSleepMinutes: minHours * 60,
          requireBedtime,
          bedtimeBeforeHour: bedtimeHour,
        }),
      });
      router.replace(`/event/${data.challenge.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.extra.code === "insufficient_funds") {
        router.push({
          pathname: "/(tabs)/wallet",
          params: { needed: String(err.extra.neededCents ?? "") },
        });
        return;
      }
      setError(err instanceof Error ? err.message : "Could not create the challenge");
    } finally {
      setBusy(false);
    }
  }

  const preview = (
    <EventCard
      chips={[...goalParts, nightLabel(nights)]}
      featured
      joined={1}
      meta={goalParts.join(" · ")}
      poolCents={stakeCents}
      stakeCents={stakeCents}
      title={title.trim() || "Your challenge"}
    />
  );

  return (
    <Screen scroll={false} style={styles.create}>
      <Stack.Screen options={{ title: STEP_TITLES[step] }} />
      <Progress step={step} steps={STEP_TITLES.length} />

      <ScrollView contentContainerStyle={styles.create__body} keyboardShouldPersistTaps="handled">
        {step === 0 ? (
          <View style={styles.create__types}>
            {(["private", "public"] as ChallengeVisibility[]).map((kind) => (
              <TypeCard
                copy={VISIBILITY_COPY[kind]}
                key={kind}
                onPress={() => setVisibility(kind)}
                selected={visibility === kind}
              />
            ))}
          </View>
        ) : null}

        {step === 1 ? (
          <View style={styles.create__stack}>
            <Field
              autoCapitalize="sentences"
              label="Challenge name"
              onChangeText={setTitle}
              placeholder="Lights out club"
              value={title}
            />
            <Text style={styles.create__label}>Preview</Text>
            {preview}
          </View>
        ) : null}

        {step === 2 ? (
          <View style={styles.create__stack}>
            <Field
              keyboardType="decimal-pad"
              label="Entry fee (USD)"
              onChangeText={setStake}
              value={stake}
            />
            <ChipSelect
              onChange={(dollars) => setStake(String(dollars))}
              options={STAKE_CHOICES}
              value={Number(stake)}
            />

            <GoalRow label="In bed by" onToggle={setRequireBedtime} on={requireBedtime}>
              <ChipSelect onChange={setBedtimeHour} options={BEDTIME_CHOICES} value={bedtimeHour} />
            </GoalRow>
            <GoalRow label="Hours asleep" onToggle={setRequireDuration} on={requireDuration}>
              <ChipSelect onChange={setMinHours} options={HOUR_CHOICES} value={minHours} />
            </GoalRow>
            <GoalRow label="Sleep score" onToggle={setRequireScore} on={requireScore}>
              <ChipSelect onChange={setMinScore} options={SCORE_CHOICES} value={minScore} />
            </GoalRow>

            <Text style={styles.create__label}>Nights</Text>
            <ChipSelect onChange={setNights} options={NIGHT_CHOICES} value={nights} />
            <Text style={styles.create__label}>First night</Text>
            <ChipSelect onChange={setStartDay} options={startChoices} value={startDay} />
            <Text style={styles.create__note}>
              Nights lock at 9pm. Hit every night to split the pool with the other finishers.
            </Text>
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.create__stack}>
            {preview}
            <Card>
              <SummaryRow label="Type" value={VISIBILITY_COPY[visibility].title} />
              <SummaryRow label="Entry fee" value={formatCents(stakeCents)} />
              <SummaryRow label="Goals" value={goalParts.join(" · ")} />
              <SummaryRow label="Nights" value={nightLabel(nights)} />
              <SummaryRow label="First night" value={formatDay(startDay)} />
              {nights > 1 ? <SummaryRow label="Last night" value={formatDay(lastDay)} /> : null}
            </Card>
            <Text style={styles.create__note}>
              {visibility === "private"
                ? "You get an invite code to share once it is created."
                : "It shows up under current events for everyone until it locks."}
            </Text>
          </View>
        ) : null}

        {blocker ? <Text style={styles.create__note}>{blocker}</Text> : null}
        {error ? <Text style={styles.create__error}>{error}</Text> : null}
      </ScrollView>

      <View style={styles.create__footer}>
        {step > 0 ? (
          <Button
            label="Back"
            onPress={() => setStep(step - 1)}
            style={styles.create__back}
            variant="ghost"
          />
        ) : null}
        <Button
          disabled={Boolean(blocker)}
          label={step === STEP_TITLES.length - 1 ? `Create & join · ${formatCents(stakeCents)}` : "Continue"}
          loading={busy}
          onPress={() => (step === STEP_TITLES.length - 1 ? submit() : setStep(step + 1))}
          style={styles.create__next}
        />
      </View>
    </Screen>
  );
}

function blockerFor(
  step: number,
  title: string,
  stakeCents: number,
  goalCount: number
): string | null {
  if (step === 1 && title.trim().length < 2) {
    return "Give the challenge a name first.";
  }
  if (step === 2 && goalCount === 0) {
    return "Turn on at least one goal.";
  }
  if (step === 2 && (stakeCents < MIN_STAKE_CENTS || stakeCents > MAX_STAKE_CENTS)) {
    return "Entry fee runs $1 to $500.";
  }
  return null;
}

function describeGoals(goals: {
  requireBedtime: boolean;
  bedtimeHour: number;
  requireDuration: boolean;
  minHours: number;
  requireScore: boolean;
  minScore: number;
}): string[] {
  const parts: string[] = [];
  if (goals.requireBedtime) {
    parts.push(`in bed by ${hourLabel(goals.bedtimeHour)}`);
  }
  if (goals.requireDuration) {
    parts.push(`${goals.minHours}h sleep`);
  }
  if (goals.requireScore) {
    parts.push(`score ${goals.minScore}+`);
  }
  return parts;
}

function hourLabel(hour: number): string {
  return `${hour % 12 || 12}${hour >= 12 ? "pm" : "am"}`;
}

function nightLabel(nights: number): string {
  return `${nights} night${nights === 1 ? "" : "s"}`;
}

function Progress({ step, steps }: { step: number; steps: number }) {
  return (
    <View style={styles.progress}>
      {Array.from({ length: steps }, (_, index) => (
        <View
          key={index}
          style={[styles.progress__leg, index <= step && styles.progressDone__leg]}
        />
      ))}
    </View>
  );
}

function TypeCard({
  copy,
  selected,
  onPress,
}: {
  copy: { title: string; body: string; points: string[] };
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.type, selected && styles.typeOn]}>
      <Text style={styles.type__title}>{copy.title}</Text>
      <Text style={styles.type__body}>{copy.body}</Text>
      {copy.points.map((point) => (
        <Text key={point} style={styles.type__point}>
          · {point}
        </Text>
      ))}
    </Pressable>
  );
}

function GoalRow({
  label,
  on,
  onToggle,
  children,
}: {
  label: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.goal}>
      <View style={styles.goal__head}>
        <Text style={styles.goal__label}>{label}</Text>
        <Switch
          onValueChange={onToggle}
          thumbColor={colors.text}
          trackColor={{ false: colors.line, true: colors.accentDim }}
          value={on}
        />
      </View>
      {on ? children : null}
    </View>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summary}>
      <Text style={styles.summary__label}>{label}</Text>
      <Text style={styles.summary__value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  create: {
    flex: 1,
    paddingBottom: 12,
  },
  create__body: {
    paddingBottom: 24,
  },
  create__stack: {
    gap: 14,
  },
  create__types: {
    gap: 12,
  },
  create__label: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
  },
  create__note: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 14,
    marginTop: 4,
  },
  create__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
    marginTop: 12,
  },
  create__footer: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 12,
  },
  create__back: {
    paddingHorizontal: 24,
  },
  create__next: {
    flex: 1,
  },
  progress: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 20,
  },
  progress__leg: {
    backgroundColor: colors.line,
    borderRadius: 999,
    flex: 1,
    height: 4,
  },
  progressDone__leg: {
    backgroundColor: colors.accent,
  },
  type: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
  },
  typeOn: {
    borderColor: colors.accent,
  },
  type__title: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 24,
  },
  type__body: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 15,
    marginBottom: 10,
    marginTop: 6,
  },
  type__point: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 14,
    marginTop: 4,
  },
  goal: {
    gap: 10,
  },
  goal__head: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  goal__label: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
    fontSize: 16,
  },
  summary: {
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  summary__label: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 15,
  },
  summary__value: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
    flexShrink: 1,
    fontSize: 15,
    textAlign: "right",
  },
});
