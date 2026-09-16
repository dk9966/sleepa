import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { ouraConnections, sleepNights } from "../db/schema.js";
import { decryptSecret, encryptSecret } from "../lib/crypto.js";
import { resolveBedtimeEnd } from "../lib/bedtime.js";
import { isValidNight } from "../scoring/index.js";
import {
  getDailySleepById,
  getOuraUserId,
  getSleepPeriodById,
  listDailySleep,
  listSleepPeriods,
  refreshTokens,
  type DailySleepDoc,
  type SleepPeriodDoc,
} from "./client.js";

const NIGHT_TYPES = new Set(["sleep", "long_sleep"]);

export async function saveOuraTokens(options: {
  userId: string;
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
}): Promise<void> {
  const ouraUserId = await getOuraUserId(options.accessToken);
  const expiresAt =
    typeof options.expiresIn === "number"
      ? new Date(Date.now() + options.expiresIn * 1000)
      : null;

  await db
    .insert(ouraConnections)
    .values({
      userId: options.userId,
      mode: "oauth",
      ouraUserId,
      accessToken: encryptSecret(options.accessToken),
      refreshToken: options.refreshToken ? encryptSecret(options.refreshToken) : null,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: ouraConnections.userId,
      set: {
        mode: "oauth",
        ouraUserId,
        accessToken: encryptSecret(options.accessToken),
        refreshToken: options.refreshToken ? encryptSecret(options.refreshToken) : null,
        expiresAt,
      },
    });
}

export async function accessTokenFor(userId: string): Promise<string | null> {
  const [row] = await db
    .select()
    .from(ouraConnections)
    .where(eq(ouraConnections.userId, userId))
    .limit(1);

  if (!row || row.mode !== "oauth") {
    return null;
  }

  if (row.expiresAt && row.expiresAt.getTime() - Date.now() < 60_000 && row.refreshToken) {
    const tokens = await refreshTokens(decryptSecret(row.refreshToken));
    await saveOuraTokens({
      userId,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? decryptSecret(row.refreshToken),
      expiresIn: tokens.expires_in,
    });
    return tokens.access_token;
  }

  return decryptSecret(row.accessToken);
}

export async function syncUserRange(userId: string, startDate: string, endDate: string): Promise<number> {
  const token = await accessTokenFor(userId);
  if (!token) {
    return 0;
  }

  const [dailies, periods] = await Promise.all([
    listDailySleep(token, startDate, endDate),
    listSleepPeriods(token, startDate, endDate),
  ]);

  return upsertNights(userId, dailies, periods);
}

export async function applyWebhookDocument(options: {
  ouraUserId: string;
  dataType: string;
  objectId: string;
}): Promise<string | null> {
  const [connection] = await db
    .select()
    .from(ouraConnections)
    .where(eq(ouraConnections.ouraUserId, options.ouraUserId))
    .limit(1);

  if (!connection) {
    return null;
  }

  const token = await accessTokenFor(connection.userId);
  if (!token) {
    return null;
  }

  if (options.dataType === "daily_sleep") {
    const daily = await getDailySleepById(token, options.objectId);
    const periods = await listSleepPeriods(token, daily.day, daily.day);
    await upsertNights(connection.userId, [daily], periods);
    return connection.userId;
  }

  if (options.dataType === "sleep") {
    const period = await getSleepPeriodById(token, options.objectId);
    const dailies = await listDailySleep(token, period.day, period.day);
    const periods = await listSleepPeriods(token, period.day, period.day);
    await upsertNights(connection.userId, dailies, periods);
    return connection.userId;
  }

  return connection.userId;
}

export async function upsertNights(
  userId: string,
  dailies: DailySleepDoc[],
  periods: SleepPeriodDoc[]
): Promise<number> {
  const secondsByDay = new Map<string, number>();
  const bedtimeByDay = new Map<string, { seconds: number; start: string; end: string | null }>();
  for (const period of periods) {
    if (period.type && !NIGHT_TYPES.has(period.type)) {
      continue;
    }
    const seconds = period.total_sleep_duration ?? 0;
    secondsByDay.set(period.day, (secondsByDay.get(period.day) ?? 0) + seconds);
    if (period.bedtime_start) {
      const current = bedtimeByDay.get(period.day);
      if (!current || seconds > current.seconds) {
        bedtimeByDay.set(period.day, {
          seconds,
          start: period.bedtime_start,
          end: period.bedtime_end ?? null,
        });
      }
    }
  }

  const days = new Set([...dailies.map((d) => d.day), ...secondsByDay.keys()]);
  let written = 0;

  for (const day of days) {
    const daily = dailies.find((d) => d.day === day);
    const totalSleepSeconds = secondsByDay.get(day) ?? 0;
    const score = daily?.score ?? null;
    const valid = isValidNight(score, totalSleepSeconds);
    const window = bedtimeByDay.get(day);
    const bedtimeStart = window?.start ?? null;
    const bedtimeEnd = resolveBedtimeEnd(bedtimeStart, window?.end, totalSleepSeconds);

    await db
      .insert(sleepNights)
      .values({
        userId,
        day,
        score,
        totalSleepSeconds,
        bedtimeStart,
        bedtimeEnd,
        valid,
        ouraDailySleepId: daily?.id ?? null,
        syncedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [sleepNights.userId, sleepNights.day],
        set: {
          score,
          totalSleepSeconds,
          bedtimeStart,
          bedtimeEnd,
          valid,
          ouraDailySleepId: daily?.id ?? null,
          syncedAt: new Date(),
        },
      });
    written += 1;
  }

  return written;
}

export async function connectionStatus(userId: string) {
  const [row] = await db
    .select()
    .from(ouraConnections)
    .where(eq(ouraConnections.userId, userId))
    .limit(1);

  return {
    connected: Boolean(row),
    mode: row?.mode ?? null,
  };
}
