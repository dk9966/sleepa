import { and, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { sleepNights, type SleepNight, type User } from "../db/schema.js";
import { HttpError } from "../lib/http.js";
import {
  computeBaseline,
  bucketForBaseline,
  BUCKET_LABEL,
} from "../scoring/index.js";
import { connectionStatus } from "../oura/sync.js";
import { appleHealthStatus } from "./appleHealth.js";
import { resolveBedtimeEnd } from "../lib/bedtime.js";

export async function validNights(userId: string): Promise<SleepNight[]> {
  return db
    .select()
    .from(sleepNights)
    .where(and(eq(sleepNights.userId, userId), eq(sleepNights.valid, true)))
    .orderBy(sleepNights.day);
}

export async function latestNights(userId: string, limit = 14): Promise<SleepNight[]> {
  const rows = await db
    .select()
    .from(sleepNights)
    .where(eq(sleepNights.userId, userId))
    .orderBy(desc(sleepNights.day))
    .limit(limit);
  return rows.reverse();
}

export async function sleepSummary(user: User) {
  const nights = await validNights(user.id);
  const scores = nights.map((night) => night.score).filter((score): score is number => score !== null);
  const baseline = computeBaseline(scores);
  const oura = await connectionStatus(user.id);
  const appleHealth = await appleHealthStatus(user.id);
  const last = (await latestNights(user.id, 1)).at(-1) ?? null;

  return {
    oura,
    appleHealth: { connected: appleHealth.connected },
    eligible: oura.connected || appleHealth.connected,
    nightsOnFile: nights.length,
    nightsNeeded: 0,
    baseline,
    bucket: baseline === null ? null : bucketForBaseline(baseline),
    bucketLabel: baseline === null ? null : BUCKET_LABEL[bucketForBaseline(baseline)],
    lastNight: last
      ? {
          day: last.day,
          score: last.score,
          edge: baseline !== null && last.score !== null ? last.score - baseline : null,
          totalSleepSeconds: last.totalSleepSeconds,
          bedtimeStart: last.bedtimeStart,
          bedtimeEnd: resolveBedtimeEnd(last.bedtimeStart, last.bedtimeEnd, last.totalSleepSeconds),
        }
      : null,
    recent: (await latestNights(user.id)).map((night) => ({
      day: night.day,
      score: night.score,
      valid: night.valid,
      totalSleepSeconds: night.totalSleepSeconds,
      bedtimeStart: night.bedtimeStart,
      bedtimeEnd: resolveBedtimeEnd(night.bedtimeStart, night.bedtimeEnd, night.totalSleepSeconds),
    })),
  };
}

export async function requireSleepSource(userId: string): Promise<void> {
  const [oura, appleHealth] = await Promise.all([connectionStatus(userId), appleHealthStatus(userId)]);
  if (!oura.connected && !appleHealth.connected) {
    throw new HttpError(400, "Connect Oura or Apple Health before you join an event");
  }
}

export async function nightForDay(userId: string, day: string): Promise<SleepNight | null> {
  const [row] = await db
    .select()
    .from(sleepNights)
    .where(and(eq(sleepNights.userId, userId), eq(sleepNights.day, day)))
    .limit(1);
  return row ?? null;
}
