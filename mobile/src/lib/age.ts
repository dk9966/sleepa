import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "sleepa_age_ok";
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function onAgeConfirmationChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function hasConfirmedAge(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEY)) === "1";
}

export async function confirmAge(): Promise<void> {
  await AsyncStorage.setItem(KEY, "1");
  notify();
}

export async function clearAgeConfirmation(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
  notify();
}
