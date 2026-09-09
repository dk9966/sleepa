import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert } from "react-native";
import { appleHealthStatus, syncAppleHealth } from "./appleHealth";

export type HealthPromptState = "unset" | "accepted" | "deferred";

function keyFor(userId: string): string {
  return `sleepa_health_prompt:${userId}`;
}

function forceKeyFor(userId: string): string {
  return `sleepa_health_prompt_force:${userId}`;
}

let asking = false;

export async function healthPromptState(userId: string): Promise<HealthPromptState> {
  const value = await AsyncStorage.getItem(keyFor(userId));
  if (value === "accepted" || value === "deferred") {
    return value;
  }
  return "unset";
}

export async function setHealthPromptState(userId: string, state: HealthPromptState): Promise<void> {
  if (state === "unset") {
    await AsyncStorage.removeItem(keyFor(userId));
    return;
  }
  await AsyncStorage.setItem(keyFor(userId), state);
}

export async function maybeAskAppleHealth(userId: string, timeZone: string): Promise<void> {
  if (asking) {
    return;
  }
  const force = (await AsyncStorage.getItem(forceKeyFor(userId))) === "1";
  if (force) {
    await AsyncStorage.removeItem(forceKeyFor(userId));
  }
  if (!force && (await healthPromptState(userId)) !== "unset") {
    return;
  }

  const status = await appleHealthStatus();
  if (status === "unavailable") {
    return;
  }
  if (!force && status !== "needsPermission") {
    await setHealthPromptState(userId, "accepted");
    return;
  }

  asking = true;
  try {
    await new Promise<void>((resolve) => {
      Alert.alert(
        "Sync Apple Health sleep?",
        "Sleepa reads your nights from Apple Health. You never type them in.",
        [
          {
            text: "Not now",
            style: "cancel",
            onPress: () => {
              void setHealthPromptState(userId, "deferred").then(() => resolve());
            },
          },
          {
            text: "Allow",
            onPress: () => {
              void (async () => {
                await setHealthPromptState(userId, "accepted");
                try {
                  await syncAppleHealth(timeZone);
                } catch (err) {
                  Alert.alert(
                    "Could not read Apple Health",
                    err instanceof Error ? err.message : "Try again from the You tab."
                  );
                }
                resolve();
              })();
            },
          },
        ]
      );
    });
  } finally {
    asking = false;
  }
}

export async function replayFirstRun(userId: string): Promise<void> {
  asking = false;
  await setHealthPromptState(userId, "unset");
  await AsyncStorage.setItem(forceKeyFor(userId), "1");
}