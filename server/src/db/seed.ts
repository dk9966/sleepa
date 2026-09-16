import { config } from "dotenv";
import { resolve } from "node:path";

if (process.env.NODE_ENV === "production") {
  throw new Error("Do not seed the production database");
}

config({ path: resolve(process.cwd(), ".env") });
config({ path: resolve(process.cwd(), "../.env") });
import { DateTime } from "luxon";
import { and, eq } from "drizzle-orm";
import { hashPassword } from "../auth/passwords.js";
import { db } from "./index.js";
import {
  groupMembers,
  groups,
  ledgerLines,
  ouraConnections,
  potEntries,
  potNights,
  pots,
  sleepNights,
  users,
  wallets,
  walletTxns,
} from "./schema.js";
import { ensurePublicGroups } from "../services/groups.js";
import { isValidNight } from "../scoring/validity.js";
import { evaluateNight, splitFinishers } from "../scoring/index.js";

const DEMO_PASSWORD = "sleepwell";
const TZ = "America/New_York";

const PEOPLE = [
  {
    email: "ana@sleepa.test",
    name: "Ana",
    last: { score: 88, hours: 7.5, bedtimeHour: 22, bedtimeMinute: 15 },
  },
  {
    email: "ben@sleepa.test",
    name: "Ben",
    last: { score: 82, hours: 7.2, bedtimeHour: 22, bedtimeMinute: 40 },
  },
  {
    email: "cam@sleepa.test",
    name: "Cam",
    last: { score: 68, hours: 7.1, bedtimeHour: 22, bedtimeMinute: 0 },
  },
  {
    email: "dee@sleepa.test",
    name: "Dee",
    last: { score: 84, hours: 5, bedtimeHour: 1, bedtimeMinute: 10 },
  },
] as const;

function bedtimeIso(day: string, hour: number, minute: number): string {
  let local = DateTime.fromISO(day, { zone: TZ }).minus({ days: 1 }).set({
    hour,
    minute,
    second: 0,
    millisecond: 0,
  });
  if (hour < 12) {
    local = local.plus({ days: 1 });
  }
  return local.toISO()!;
}

function nightsFor(last: (typeof PEOPLE)[number]["last"]) {
  const yesterday = DateTime.utc().minus({ days: 1 }).toISODate()!;
  return Array.from({ length: 14 }, (_, i) => {
    const isLast = i === 13;
    const day = DateTime.utc()
      .minus({ days: 14 - i })
      .toISODate()!;
    const score = isLast ? last.score : 78 + ((i * 3) % 7);
    const hours = isLast ? last.hours : 7.2;
    const hour = isLast ? last.bedtimeHour : 22;
    const minute = isLast ? last.bedtimeMinute : 20;
    return {
      day: isLast ? yesterday : day,
      score,
      seconds: Math.round(hours * 3600),
      bedtimeStart: bedtimeIso(isLast ? yesterday : day, hour, minute),
    };
  });
}

async function upsertUser(email: string, name: string) {
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    return existing;
  }
  const [user] = await db
    .insert(users)
    .values({
      email,
      name,
      passwordHash: await hashPassword(DEMO_PASSWORD),
      timezone: TZ,
      venmoHandle: name.toLowerCase(),
    })
    .returning();
  return user;
}

await ensurePublicGroups();

const created = [];
for (const person of PEOPLE) {
  const user = await upsertUser(person.email, person.name);
  created.push(user);

  await db
    .insert(ouraConnections)
    .values({
      userId: user.id,
      mode: "demo",
      ouraUserId: `demo-${person.name.toLowerCase()}`,
      accessToken: "demo",
    })
    .onConflictDoUpdate({
      target: ouraConnections.userId,
      set: { mode: "demo" },
    });

  for (const night of nightsFor(person.last)) {
    await db
      .insert(sleepNights)
      .values({
        userId: user.id,
        day: night.day,
        score: night.score,
        totalSleepSeconds: night.seconds,
        bedtimeStart: night.bedtimeStart,
        bedtimeEnd: DateTime.fromISO(night.bedtimeStart, { setZone: true }).plus({ seconds: night.seconds }).toISO(),
        valid: isValidNight(night.score, night.seconds),
      })
      .onConflictDoUpdate({
        target: [sleepNights.userId, sleepNights.day],
        set: {
          score: night.score,
          totalSleepSeconds: night.seconds,
          bedtimeStart: night.bedtimeStart,
          bedtimeEnd: DateTime.fromISO(night.bedtimeStart, { setZone: true }).plus({ seconds: night.seconds }).toISO(),
          valid: isValidNight(night.score, night.seconds),
        },
      });
  }
}

const [house] = await db.select().from(groups).where(eq(groups.inviteCode, "HOUSE1")).limit(1);
const group =
  house ??
  (
    await db
      .insert(groups)
      .values({
        name: "House",
        kind: "private",
        inviteCode: "HOUSE1",
        ownerId: created[0].id,
      })
      .returning()
  )[0];

for (const user of created) {
  await db
    .insert(groupMembers)
    .values({ groupId: group.id, userId: user.id, balanceCents: 0 })
    .onConflictDoNothing();
}

const yesterday = DateTime.utc().minus({ days: 1 }).toISODate()!;
const goals = {
  requireScore: true,
  minScore: 75,
  requireDuration: true,
  minSleepMinutes: 420,
  requireBedtime: true,
  bedtimeBeforeHour: 23,
};

await db.delete(pots).where(eq(pots.groupId, group.id));
await db
  .update(groupMembers)
  .set({ balanceCents: 0 })
  .where(eq(groupMembers.groupId, group.id));

const [pot] = await db
  .insert(pots)
  .values({
    groupId: group.id,
    kind: "night",
    title: "In bed by 11 · 7h · 75",
    stakeCents: 1000,
    targetDay: yesterday,
    weekEndDay: yesterday,
    nightCount: 1,
    requireScore: true,
    minScore: 75,
    requireDuration: true,
    minSleepMinutes: 420,
    requireBedtime: true,
    bedtimeBeforeHour: 23,
    status: "resolved",
    createdBy: created[0].id,
    resolvedAt: new Date(),
  })
  .returning();

const players: { userId: string; finished: boolean; entryId: string }[] = [];

for (const user of created) {
  const [last] = await db
    .select()
    .from(sleepNights)
    .where(and(eq(sleepNights.userId, user.id), eq(sleepNights.day, yesterday)))
    .limit(1);

  const checks = evaluateNight(goals, {
    score: last?.score ?? null,
    totalSleepSeconds: last?.totalSleepSeconds ?? 0,
    bedtimeStart: last?.bedtimeStart ?? null,
    timezone: TZ,
  });

  const [entry] = await db
    .insert(potEntries)
    .values({ potId: pot.id, userId: user.id, lockedBaseline: 0 })
    .returning();

  await db.insert(potNights).values({
    potEntryId: entry.id,
    day: yesterday,
    sleepScore: last?.score ?? null,
    durationSeconds: last?.totalSleepSeconds ?? 0,
    bedtimeStart: last?.bedtimeStart ?? null,
    passed: checks.passed,
    noShow: false,
    edge: checks.passed ? 1 : 0,
  });

  players.push({ userId: user.id, finished: checks.passed, entryId: entry.id });
}

const payouts = splitFinishers({
  stakeCents: 1000,
  players,
});

for (const player of players) {
  const payoutCents = payouts.find((row) => row.userId === player.userId)?.payoutCents ?? 0;
  const deltaCents = payoutCents - 1000;
  await db.update(potEntries).set({ payoutCents }).where(eq(potEntries.id, player.entryId));
  await db.insert(ledgerLines).values({
    groupId: group.id,
    potId: pot.id,
    userId: player.userId,
    deltaCents,
  });
  const [member] = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, group.id), eq(groupMembers.userId, player.userId)))
    .limit(1);
  if (member) {
    await db
      .update(groupMembers)
      .set({ balanceCents: member.balanceCents + deltaCents })
      .where(and(eq(groupMembers.groupId, group.id), eq(groupMembers.userId, player.userId)));
  }
}

const startingCents = 10_000;
for (const player of players) {
  const payoutCents = payouts.find((row) => row.userId === player.userId)?.payoutCents ?? 0;
  const availableCents = startingCents - 1000 + payoutCents;
  await db
    .insert(wallets)
    .values({ userId: player.userId, availableCents })
    .onConflictDoUpdate({
      target: wallets.userId,
      set: { availableCents },
    });
  await db.delete(walletTxns).where(eq(walletTxns.userId, player.userId));
  await db.insert(walletTxns).values([
    {
      userId: player.userId,
      kind: "deposit",
      status: "posted",
      amountCents: startingCents,
    },
    {
      userId: player.userId,
      kind: "entry",
      status: "posted",
      amountCents: -1000,
      potId: pot.id,
    },
    ...(payoutCents > 0
      ? [
          {
            userId: player.userId,
            kind: (players.find((row) => row.userId === player.userId)?.finished
              ? "win"
              : "refund") as "win" | "refund",
            status: "posted" as const,
            amountCents: payoutCents,
            potId: pot.id,
          },
        ]
      : []),
  ]);
}

console.log("Seeded demo users (password: sleepwell)");
console.log("  ana@sleepa.test  ben@sleepa.test  cam@sleepa.test  dee@sleepa.test");
console.log("Private group House invite: HOUSE1");
process.exit(0);
