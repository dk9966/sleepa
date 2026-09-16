import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { appleHealthConnections, sleepNights } from "../db/schema.js";
import { resolveBedtimeEnd } from "../lib/bedtime.js";
import { isValidNight } from "../scoring/index.js";

const appleNight = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalSleepSeconds: z.number().int().min(0).max(24 * 60 * 60),
  bedtimeStart: z.string().min(1),
  bedtimeEnd: z.string().min(1).optional(),
});

export const appleHealthBody = z.object({
  nights: z.array(appleNight).max(60),
});

export async function appleHealthStatus(userId: string) {
  const [row] = await db
    .select()
    .from(appleHealthConnections)
    .where(eq(appleHealthConnections.userId, userId))
    .limit(1);
  return { connected: Boolean(row), lastSyncAt: row?.lastSyncAt ?? null };
}

export async function markAppleHealthConnected(userId: string): Promise<void> {
  await db
    .insert(appleHealthConnections)
    .values({ userId, lastSyncAt: new Date() })
    .onConflictDoUpdate({
      target: appleHealthConnections.userId,
      set: { lastSyncAt: new Date() },
    });
}

export async function ingestAppleHealthNights(
  userId: string,
  nights: z.infer<typeof appleNight>[]
): Promise<number> {
  await markAppleHealthConnected(userId);
  let written = 0;

  for (const night of nights) {
    const [existing] = await db
      .select()
      .from(sleepNights)
      .where(and(eq(sleepNights.userId, userId), eq(sleepNights.day, night.day)))
      .limit(1);
    if (existing?.score !== null && existing?.score !== undefined) {
      continue;
    }

    const totalSleepSeconds = night.totalSleepSeconds;
    const bedtimeStart = night.bedtimeStart;
    const bedtimeEnd = resolveBedtimeEnd(bedtimeStart, night.bedtimeEnd, totalSleepSeconds);
    const valid = isValidNight(null, totalSleepSeconds);

    await db
      .insert(sleepNights)
      .values({
        userId,
        day: night.day,
        score: null,
        totalSleepSeconds,
        bedtimeStart,
        bedtimeEnd,
        valid,
        ouraDailySleepId: null,
        syncedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [sleepNights.userId, sleepNights.day],
        set: {
          totalSleepSeconds,
          bedtimeStart,
          bedtimeEnd,
          valid,
          syncedAt: new Date(),
        },
      });
    written += 1;
  }

  return written;
}
