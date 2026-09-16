import * as WebBrowser from "expo-web-browser";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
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
import { replayFirstRun, setHealthPromptState } from "@/lib/healthPrompt";
import { colors, fonts } from "@/lib/theme";

export default function ProfileScreen() {
  const { user, signOut, refresh } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [timezone, setTimezone] = useState(user?.timezone ?? "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [oura, setOura] = useState<{ connected: boolean } | null>(null);
  const [health, setHealth] = useState<AppleHealthStatus | null>(null);
  const [healthBusy, setHealthBusy] = useState(false);

  const zone = timezone || user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

  async function loadSources() {
    if (!user) {
      return;
    }
    const [ouraStatus, healthStatus] = await Promise.all([
      api<{ connected: boolean }>("/oura/status"),
      appleHealthStatus().catch((): AppleHealthStatus => "unavailable"),
    ]);
    setOura(ouraStatus);
    setHealth(healthStatus);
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

  const appleOn = health === "ready";
  const appleAvailable = health !== null && health !== "unavailable";

  return (
    <Screen>
      <View style={styles.profile__form}>
        <Field autoCapitalize="words" label="Name" onChangeText={setName} value={name} />
        <Field autoCapitalize="none" label="Timezone" onChangeText={setTimezone} value={timezone} />
        {error ? <Text style={styles.profile__error}>{error}</Text> : null}
        {saved ? <Text style={styles.profile__ok}>Saved.</Text> : null}
        <Button label="Save" onPress={save} />
      </View>

      <View style={styles.profile__actions}>
        {appleAvailable ? (
          <Button
            label={appleOn ? "Sync Apple Health" : "Connect Apple Health"}
            loading={healthBusy}
            onPress={connectHealth}
          />
        ) : null}
        {appleOn ? (
          <Button label="Open Health" onPress={() => void openAppleHealth()} variant="ghost" />
        ) : null}
        {oura === null ? null : (
          <Button
            label={oura.connected ? "Reconnect Oura" : "Connect Oura"}
            onPress={connectOura}
            variant={oura.connected ? "ghost" : "solid"}
          />
        )}
        <Button label="Official Rules" onPress={() => router.push("/legal")} variant="ghost" />
        <Button label="Replay first-run prompts" onPress={() => void replay()} variant="ghost" />
        <Button label="Log out" onPress={logout} variant="danger" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile__form: {
    gap: 12,
    marginBottom: 24,
    marginTop: 16,
  },
  profile__error: {
    color: colors.bad,
    fontFamily: fonts.sans,
  },
  profile__ok: {
    color: colors.good,
    fontFamily: fonts.sans,
  },
  profile__actions: {
    gap: 10,
  },
});
