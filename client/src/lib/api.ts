export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`/api${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export type User = {
  id: string;
  email: string;
  name: string;
  timezone: string;
  hasPassword: boolean;
  venmoHandle: string | null;
  cashAppHandle: string | null;
};

export type SleepSummary = {
  oura: { connected: boolean; mode: string | null };
  appleHealth: { connected: boolean };
  eligible: boolean;
  nightsOnFile: number;
  nightsNeeded: number;
  baseline: number | null;
  bucket: "under70" | "70to79" | "80plus" | null;
  bucketLabel: string | null;
  lastNight: {
    day: string;
    score: number | null;
    edge: number | null;
    totalSleepSeconds: number;
    bedtimeStart: string | null;
    bedtimeEnd: string | null;
  } | null;
  recent: {
    day: string;
    score: number | null;
    valid: boolean;
    totalSleepSeconds: number;
    bedtimeStart: string | null;
    bedtimeEnd: string | null;
  }[];
};
