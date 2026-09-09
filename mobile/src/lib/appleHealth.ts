import {
  AuthorizationRequestStatus,
  getRequestStatusForAuthorization,
  isHealthDataAvailableAsync,
  queryCategorySamples,
  requestAuthorization,
} from "@kingstinct/react-native-healthkit";
import { Linking, Platform } from "react-native";
import { api } from "./api";
import { nightsFromSleepSamples, type AppleHealthNight } from "./appleHealthSleep";
import type { SleepSummary } from "./types";

const SLEEP_TYPE = "HKCategoryTypeIdentifierSleepAnalysis" as const;
const LOOKBACK_DAYS = 16;

export type AppleHealthStatus = "unavailable" | "needsPermission" | "ready";

const syncListeners = new Set<() => void>();

export function onAppleHealthSynced(listener: () => void): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

function notifyAppleHealthSynced(): void {
  for (const listener of syncListeners) {
    listener();
  }
}

function sleepAuth() {
  return { toRead: [SLEEP_TYPE] as const };
}

export async function appleHealthStatus(): Promise<AppleHealthStatus> {
  if (Platform.OS !== "ios") {
    return "unavailable";
  }
  const available = await isHealthDataAvailableAsync();
  if (!available) {
    return "unavailable";
  }
  const status = await getRequestStatusForAuthorization(sleepAuth());
  return status === AuthorizationRequestStatus.shouldRequest ? "needsPermission" : "ready";
}

export async function requestSleepReadPermission(): Promise<void> {
  if (Platform.OS !== "ios") {
    throw new Error("Apple Health is only on iPhone");
  }
  const available = await isHealthDataAvailableAsync();
  if (!available) {
    throw new Error("Apple Health is not available on this device");
  }
  await requestAuthorization(sleepAuth());
}

export async function readAppleHealthNights(timeZone: string): Promise<AppleHealthNight[]> {
  const end = new Date();
  const start = new Date(end.getTime() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const samples = await queryCategorySamples(SLEEP_TYPE, {
    ascending: true,
    filter: { date: { endDate: end, startDate: start } },
    limit: -1,
  });
  return nightsFromSleepSamples(
    samples.map((sample) => ({
      endDate: sample.endDate,
      startDate: sample.startDate,
      value: sample.value,
    })),
    timeZone
  );
}

export async function connectAppleHealth(timeZone: string): Promise<{
  nights: AppleHealthNight[];
  summary: SleepSummary;
}> {
  return syncAppleHealth(timeZone);
}

export async function syncAppleHealth(timeZone: string): Promise<{
  nights: AppleHealthNight[];
  summary: SleepSummary;
}> {
  await requestSleepReadPermission();
  const nights = await readAppleHealthNights(timeZone);
  const data = await api<{ written: number; summary: SleepSummary }>("/sleep/apple", {
    method: "POST",
    body: JSON.stringify({ nights }),
  });
  notifyAppleHealthSynced();
  return { nights, summary: data.summary };
}

export async function openAppleHealth(): Promise<void> {
  await Linking.openURL("x-apple-health://");
}
