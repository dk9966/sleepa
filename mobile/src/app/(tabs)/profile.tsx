import * as WebBrowser from "expo-web-browser";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Banner } from "@/components/Banner";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { clearAgeConfirmation } from "@/lib/age";
import { api, ApiError } from "@/lib/api";
import {
  appleHealthStatus,
  connectAppleHealth,
  openAppleHealth,
  type AppleHealthStatus,
} from "@/lib/appleHealth";
import { useAuth } from "@/lib/auth";
import { healthPromptState, replayFirstRun, setHealthPromptState, type HealthPromptState } from "@/lib/healthPrompt";
import { colors, fonts } from "@/lib/theme";

export default function ProfileScreen() {
  const { user, signOut, refresh } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [timezone, setTimezone] = useState(user?.timezone ?? "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [oura, setOura] = useState<{ connected: boolean } | null>(null);
  const [health, setHealth] = useState<AppleHealthStatus | null>(null);
  const [prompt, setPrompt] = useState<HealthPromptState>("unset");
  const [healthBusy, setHealthBusy] = useState(false);

  const zone = timezone || user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

  async function loadSources() {
    if (!user) {
      return;
    }
    const [ouraStatus, healthStatus, promptState] = await Promise.all([
      api<{ connected: boolean }>("/oura/status"),
      appleHealthStatus().catch((): AppleHealthStatus => "unavailable"),
      healthPromptState(user.id),
    ]);
    setOura(ouraStatus);
    setHealth(healthStatus);
    setPrompt(promptState);
  }

  useFocusEffect(
    useCallback(() => {
      loadSources().catch(() => undefined);
    }, [user?.id])
  );

  async function save() {
    setError("");
    setSaved(false);
    try {
      await api("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ name, timezone }),
      });
      await refresh();
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save");
    }
  }

  async function connectOura() {
    setError("");
    try {
      const data = await api<{ url: string }>("/oura/connect-url", { method: "POST" });
      await WebBrowser.openAuthSessionAsync(data.url, "sleepa://oura/callback");
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect Oura");
    }
  }

  async function connectHealth() {
    if (!user) {
      return;
    }
    setError("");
    setHealthBusy(true);
    try {
      await setHealthPromptState(user.id, "accepted");
      await connectAppleHealth(zone);
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read Apple Health");
    } finally {
      setHealthBusy(false);
    }
  }

  async function replay() {
    if (!user) {
      return;
    }
    setError("");
    await replayFirstRun(user.id);
    await clearAgeConfirmation();
  }

  async function logout() {
    await signOut();
    router.replace("/(auth)/login");
  }

  const appleSkipped = prompt === "deferred";
  const appleOn = health === "ready";
  const appleNeedsAsk = health === "needsPermission";

  return (
    <Screen>
      <Text style={styles.profile__lede}>Timezone sets your 9pm lock and 2pm no-show cutoff.</Text>
      <Text style={styles.profile__section}>Sleep sources</Text>
      <View style={styles.profile__sources}>
        {health === null || health === "unavailable" ? null : appleNeedsAsk || appleSkipped ? (
          <Banner warn>
            <Text style={styles.profile__banner}>
              {appleSkipped
                ? "You skipped Apple Health. Turn it on here when you want nights to count."
                : "Allow Apple Health so Sleepa can read your sleep. iOS will ask which sleep data to share."}
            </Text>
            <Button label="Connect Apple Health sleep" loading={healthBusy} onPress={connectHealth} />
          </Banner>
        ) : appleOn ? (
          <Banner>
            <Text style={styles.profile__banner}>
              Apple Health sleep is on. Sync pulls the last two weeks. If nights stay empty, open
              Health and turn Sleep on for Sleepa.
            </Text>
            <Button label="Sync sleep" loading={healthBusy} onPress={connectHealth} variant="ghost" />
            <Button label="Open Health" onPress={() => void openAppleHealth()} variant="ghost" />
          </Banner>
        ) : null}

        {oura === null ? null : !oura.connected ? (
          <Banner warn>
            <Text style={styles.profile__banner}>Oura is off. Score goals need the ring.</Text>
            <Button label="Connect Oura" onPress={connectOura} />
          </Banner>
        ) : (
          <Banner>
            <Text style={styles.profile__banner}>Oura is connected.</Text>
            <Button label="Reconnect" onPress={connectOura} variant="ghost" />
          </Banner>
        )}
      </View>

      <View style={styles.profile__form}>
        <Field autoCapitalize="words" label="Name" onChangeText={setName} value={name} />
        <Field autoCapitalize="none" label="Timezone" onChangeText={setTimezone} value={timezone} />
        {error ? <Text style={styles.profile__error}>{error}</Text> : null}
        {saved ? <Text style={styles.profile__ok}>Saved.</Text> : null}
        <Button label="Save" onPress={save} />
      </View>

      <Button label="Official Rules" onPress={() => router.push("/legal")} variant="ghost" />
      <Button
        label="Replay first-run prompts"
        onPress={() => void replay()}
        variant="ghost"
      />
      <Text style={styles.profile__hint}>
        Shows the 18+ screen and the Apple Health popup again. Your account stays. To see Apple’s
        own permission sheet a second time, delete Sleepa from the phone and log back in.
      </Text>
      <Button label="Log out" onPress={logout} variant="danger" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile__lede: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
    marginBottom: 16,
  },
  profile__section: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 22,
    marginBottom: 10,
  },
  profile__sources: {
    gap: 10,
  },
  profile__banner: {
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 15,
  },
  profile__form: {
    gap: 12,
    marginVertical: 20,
  },
  profile__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
  },
  profile__ok: {
    color: colors.good,
    fontFamily: fonts.sans,
  },
  profile__hint: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 16,
    marginTop: 8,
  },
});
