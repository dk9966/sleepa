import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { api, ApiError } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";

export default function CreateEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [title, setTitle] = useState("");
  const [stake, setStake] = useState("10");
  const [nights, setNights] = useState("1");
  const [requireScore, setRequireScore] = useState(true);
  const [minScore, setMinScore] = useState("75");
  const [requireDuration, setRequireDuration] = useState(true);
  const [minHours, setMinHours] = useState("7");
  const [requireBedtime, setRequireBedtime] = useState(true);
  const [bedtimeHour, setBedtimeHour] = useState("23");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError("");
    setBusy(true);
    try {
      const data = await api<{ pot: { id: string } }>(`/groups/${id}/pots`, {
        method: "POST",
        body: JSON.stringify({
          title,
          stakeCents: Math.round(Number(stake) * 100),
          nightCount: Number(nights || 1),
          requireScore,
          minScore: Number(minScore || 75),
          requireDuration,
          minSleepMinutes: Math.round(Number(minHours || 7) * 60),
          requireBedtime,
          bedtimeBeforeHour: Number(bedtimeHour || 23),
        }),
      });
      router.replace(`/event/${data.pot.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.extra.code === "insufficient_funds") {
        router.push({
          pathname: "/(tabs)/wallet",
          params: { needed: String(err.extra.neededCents ?? "") },
        });
        return;
      }
      setError(err instanceof Error ? err.message : "Could not open event");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={styles.create__lede}>
        Entry comes out of your wallet. Everyone who hits every night splits the pool.
      </Text>
      {error ? <Text style={styles.create__error}>{error}</Text> : null}
      <View style={styles.create__form}>
        <Field autoCapitalize="sentences" label="Name (optional)" onChangeText={setTitle} value={title} />
        <Field keyboardType="decimal-pad" label="Entry fee (USD)" onChangeText={setStake} value={stake} />
        <Field keyboardType="numeric" label="Nights" onChangeText={setNights} value={nights} />

        <Toggle label="Sleep score" onValueChange={setRequireScore} value={requireScore} />
        {requireScore ? (
          <Field keyboardType="numeric" label="Min Oura score" onChangeText={setMinScore} value={minScore} />
        ) : null}
        <Toggle label="Sleep length" onValueChange={setRequireDuration} value={requireDuration} />
        {requireDuration ? (
          <Field keyboardType="decimal-pad" label="Min hours" onChangeText={setMinHours} value={minHours} />
        ) : null}
        <Toggle label="Bedtime" onValueChange={setRequireBedtime} value={requireBedtime} />
        {requireBedtime ? (
          <View style={styles.create__hours}>
            {[
              ["21", "9pm"],
              ["22", "10pm"],
              ["23", "11pm"],
              ["0", "12am"],
            ].map(([hour, label]) => (
              <Pressable
                key={hour}
                onPress={() => setBedtimeHour(hour)}
                style={[
                  styles.create__chip,
                  bedtimeHour === hour && styles.create__chipOn,
                ]}
              >
                <Text style={styles.create__chipLabel}>{label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Button label="Open event" loading={busy} onPress={submit} />
      </View>
    </Screen>
  );
}

function Toggle({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.create__toggle}>
      <Text style={styles.create__toggleLabel}>{label}</Text>
      <Switch
        onValueChange={onValueChange}
        thumbColor={colors.text}
        trackColor={{ false: colors.line, true: colors.accentDim }}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  create__lede: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
    marginBottom: 16,
  },
  create__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
    marginBottom: 12,
  },
  create__form: {
    gap: 12,
  },
  create__toggle: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  create__toggleLabel: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
    fontSize: 16,
  },
  create__hours: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  create__chip: {
    borderColor: colors.line,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  create__chipOn: {
    backgroundColor: colors.surface,
    borderColor: colors.accent,
  },
  create__chipLabel: {
    color: colors.text,
    fontFamily: fonts.sansMedium,
  },
});
