import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  groupMembers,
  groups,
  ledgerLines,
  potEntries,
  potNights,
  pots,
  users,
  type Pot,
  type User,
} from "../db/schema.js";
import { HttpError } from "../lib/http.js";
import { creditPotPayoutInTx, debitForEntryInTx, ensureWallet } from "./wallet.js";
import {
  addDays,
  canJoinNight,
  describeGoals,
  evaluateNight,
  eventFinished,
  goalsEnabled,
  joinableOuraDay,
  noShowDue,
  splitFinishers,
  type EventGoals,
} from "../scoring/index.js";
import { addMember, publicGroup, requireMember } from "./groups.js";
import { nightForDay, requireSleepSource } from "./sleep.js";

export type EventInput = {
  title?: string;
  stakeCents: number;
  nightCount?: number;
  targetDay?: string;
  requireScore: boolean;
  minScore?: number;
  requireDuration: boolean;
  minSleepMinutes?: number;
  requireBedtime: boolean;
  bedtimeBeforeHour?: number;
};

export function goalsOf(pot: Pot): EventGoals {
  return {
    requireScore: pot.requireScore,
    minScore: pot.minScore,
    requireDuration: pot.requireDuration,
    minSleepMinutes: pot.minSleepMinutes,
    requireBedtime: pot.requireBedtime,
    bedtimeBeforeHour: pot.bedtimeBeforeHour,
  };
}

export function eventDays(pot: Pick<Pot, "targetDay" | "nightCount">): string[] {
  return Array.from({ length: Math.max(1, pot.nightCount) }, (_, i) => addDays(pot.targetDay, i));
}

function parseGoals(input: EventInput): EventGoals & { nightCount: number; title: string } {
  const goals: EventGoals = {
    requireScore: input.requireScore,
    minScore: input.minScore ?? 75,
    requireDuration: input.requireDuration,
    minSleepMinutes: input.minSleepMinutes ?? 420,
    requireBedtime: input.requireBedtime,
    bedtimeBeforeHour: input.bedtimeBeforeHour ?? 23,
  };
  if (!goalsEnabled(goals)) {
    throw new HttpError(400, "Turn on at least one goal");
  }
  if (goals.minScore < 1 || goals.minScore > 100) {
    throw new HttpError(400, "Sleep score goal must be 1–100");
  }
  if (goals.minSleepMinutes < 60 || goals.minSleepMinutes > 14 * 60) {
    throw new HttpError(400, "Sleep length goal must be between 1 and 14 hours");
  }
  if (goals.bedtimeBeforeHour < 0 || goals.bedtimeBeforeHour > 23) {
    throw new HttpError(400, "Bedtime hour must be 0–23");
  }
  const nightCount = input.nightCount ?? 1;
  if (nightCount < 1 || nightCount > 14) {
    throw new HttpError(400, "Events run 1 to 14 nights");
  }
  return {
    ...goals,
    nightCount,
    title: (input.title ?? "").trim() || describeGoals(goals),
  };
}

export async function createEvent(options: EventInput & { user: User; groupId: string }): Promise<Pot> {
  await requireMember(options.groupId, options.user.id);
  await requireSleepSource(options.user.id);

  if (options.stakeCents < 100 || options.stakeCents > 50_000) {
    throw new HttpError(400, "Entry fee must be between $1 and $500");
  }

  const parsed = parseGoals(options);
  const targetDay = options.targetDay ?? joinableOuraDay(options.user.timezone);
  if (!canJoinNight(targetDay, options.user.timezone)) {
    throw new HttpError(400, "That night is already locked for you");
  }

  const days = Array.from({ length: parsed.nightCount }, (_, i) => addDays(targetDay, i));
  const [pot] = await db
    .insert(pots)
    .values({
      groupId: options.groupId,
      kind: parsed.nightCount === 1 ? "night" : "week",
      title: parsed.title,
      stakeCents: options.stakeCents,
      targetDay,
      weekEndDay: days[days.length - 1],
      nightCount: parsed.nightCount,
      requireScore: parsed.requireScore,
      minScore: parsed.minScore,
      requireDuration: parsed.requireDuration,
      minSleepMinutes: parsed.minSleepMinutes,
      requireBedtime: parsed.requireBedtime,
      bedtimeBeforeHour: parsed.bedtimeBeforeHour,
      status: "live",
      createdBy: options.user.id,
    })
    .returning();

  try {
    await joinEvent(options.user, pot.id);
  } catch (error) {
    await db.delete(pots).where(eq(pots.id, pot.id));
    throw error;
  }
  return pot;
}

export async function joinPublicEvent(user: User, eventId: string): Promise<Pot> {
  const pot = await loadPot(eventId);
  const [group] = await db.select().from(groups).where(eq(groups.id, pot.groupId)).limit(1);
  if (group?.kind !== "public") {
    throw new HttpError(400, "That is not a public event");
  }
  await addMember(pot.groupId, user.id);
  await joinEvent(user, pot.id);
  return pot;
}

export async function listPublicEvents() {
  const room = await publicGroup();
  const live = await db.select().from(pots).where(eq(pots.status, "live"));
  const events = live.filter((pot) => pot.groupId === room.id);

  const counts = await Promise.all(
    events.map(async (event) => {
      const rows = await db.select().from(potEntries).where(eq(potEntries.potId, event.id));
      return { id: event.id, joined: rows.length, poolCents: rows.length * event.stakeCents };
    })
  );
  const byId = new Map(counts.map((row) => [row.id, row]));

  return {
    events: events.map((event) => ({
      ...event,
      goals: describeGoals(goalsOf(event)),
      joined: byId.get(event.id)?.joined ?? 0,
      poolCents: byId.get(event.id)?.poolCents ?? 0,
    })),
  };
}

export async function ensurePublicEvents(): Promise<void> {
  const group = await publicGroup();
  const targetDay = joinableOuraDay("America/New_York");
  const templates: EventInput[] = [
    {
      title: "Score 75+",
      stakeCents: 500,
      nightCount: 1,
      requireScore: true,
      minScore: 75,
      requireDuration: false,
      requireBedtime: false,
    },
    {
      title: "Seven hours",
      stakeCents: 500,
      nightCount: 1,
      requireScore: false,
      requireDuration: true,
      minSleepMinutes: 420,
      requireBedtime: false,
    },
    {
      title: "In bed by 11 · 7h · 75",
      stakeCents: 1000,
      nightCount: 7,
      requireScore: true,
      minScore: 75,
      requireDuration: true,
      minSleepMinutes: 420,
      requireBedtime: true,
      bedtimeBeforeHour: 23,
    },
  ];

  for (const template of templates) {
    const parsed = parseGoals(template);
    const [existing] = await db
      .select()
      .from(pots)
      .where(
        and(
          eq(pots.groupId, group.id),
          eq(pots.targetDay, targetDay),
          eq(pots.title, parsed.title),
          eq(pots.status, "live")
        )
      )
      .limit(1);
    if (existing) {
      continue;
    }
    const days = Array.from({ length: parsed.nightCount }, (_, i) => addDays(targetDay, i));
    await db.insert(pots).values({
      groupId: group.id,
      kind: parsed.nightCount === 1 ? "night" : "week",
      title: parsed.title,
      stakeCents: template.stakeCents,
      targetDay,
      weekEndDay: days[days.length - 1],
      nightCount: parsed.nightCount,
      requireScore: parsed.requireScore,
      minScore: parsed.minScore,
      requireDuration: parsed.requireDuration,
      minSleepMinutes: parsed.minSleepMinutes,
      requireBedtime: parsed.requireBedtime,
      bedtimeBeforeHour: parsed.bedtimeBeforeHour,
      status: "live",
    });
  }
}

export async function joinEvent(user: User, potId: string): Promise<void> {
  const pot = await loadPot(potId);
  if (pot.status !== "live") {
    throw new HttpError(400, "This event is already settled");
  }

  await requireMember(pot.groupId, user.id);
  await requireSleepSource(user.id);

  if (!canJoinNight(pot.targetDay, user.timezone)) {
    throw new HttpError(400, "Lock-in has passed for you");
  }

  const [already] = await db
    .select()
    .from(potEntries)
    .where(and(eq(potEntries.potId, pot.id), eq(potEntries.userId, user.id)))
    .limit(1);
  if (already) {
    return;
  }

  await ensureWallet(user.id);
  const days = eventDays(pot);

  const entry = await db.transaction(async (tx) => {
    await debitForEntryInTx(tx, user.id, pot.id, pot.stakeCents);
    const [created] = await tx
      .insert(potEntries)
      .values({
        potId: pot.id,
        userId: user.id,
        lockedBaseline: 0,
      })
      .returning();
    await tx.insert(potNights).values(days.map((day) => ({ potEntryId: created.id, day })));
    return created;
  });

  await scoreKnownNights(user.id, entry.id, days, pot);
}

export async function listMyPots(userId: string) {
  const entries = await db.select().from(potEntries).where(eq(potEntries.userId, userId));
  if (!entries.length) {
    return { pots: [] };
  }

  const potIds = [...new Set(entries.map((entry) => entry.potId))];
  const rows = await db.select().from(pots).where(inArray(pots.id, potIds));
  const live = rows.filter((pot) => pot.status === "live");
  const done = rows.filter((pot) => pot.status !== "live").slice(0, 8);

  return {
    pots: [...live, ...done].map((pot) => ({
      ...pot,
      goalLabel: describeGoals(goalsOf(pot)),
      joined: true,
    })),
  };
}

export async function potDetail(potId: string, userId: string) {
  const pot = await loadPot(potId);
  await requireMember(pot.groupId, userId);
  await applyDueNoShows(pot);

  const [group] = await db.select().from(groups).where(eq(groups.id, pot.groupId)).limit(1);
  const entries = await db.select().from(potEntries).where(eq(potEntries.potId, pot.id));
  const nights = entries.length
    ? await db
        .select()
        .from(potNights)
        .where(
          inArray(
            potNights.potEntryId,
            entries.map((entry) => entry.id)
          )
        )
    : [];

  const people = entries.length
    ? await db
        .select({ id: users.id, name: users.name, timezone: users.timezone })
        .from(users)
        .where(
          inArray(
            users.id,
            entries.map((entry) => entry.userId)
          )
        )
    : [];
  const byUser = new Map(people.map((person) => [person.id, person]));
  const goals = goalsOf(pot);

  return {
    pot,
    goals,
    goalLabel: describeGoals(goals),
    group,
    isPublic: group?.kind === "public",
    poolCents: entries.length * pot.stakeCents,
    entries: entries.map((entry) => {
      const personNights = nights.filter((night) => night.potEntryId === entry.id);
      const finished = eventFinished(personNights);
      return {
        ...entry,
        name: byUser.get(entry.userId)?.name ?? "Unknown",
        nights: personNights,
        finished,
        nightsHit: personNights.filter((night) => night.passed).length,
      };
    }),
  };
}

export async function tryResolvePot(potId: string): Promise<boolean> {
  const pot = await loadPot(potId);
  if (pot.status === "resolved") {
    return false;
  }

  await applyDueNoShows(pot);

  const entries = await db.select().from(potEntries).where(eq(potEntries.potId, pot.id));
  if (entries.length === 0) {
    if (await everyNightDue(pot, entries)) {
      await db
        .update(pots)
        .set({ status: "resolved", resolvedAt: new Date() })
        .where(eq(pots.id, pot.id));
      return true;
    }
    return false;
  }

  const nights = await db
    .select()
    .from(potNights)
    .where(
      inArray(
        potNights.potEntryId,
        entries.map((entry) => entry.id)
      )
    );

  const ready = entries.every((entry) => {
    const personNights = nights.filter((night) => night.potEntryId === entry.id);
    return (
      personNights.length > 0 &&
      personNights.every(
        (night) => night.noShow || night.sleepScore !== null || night.durationSeconds !== null
      )
    );
  });

  if (!ready) {
    return false;
  }

  if (entries.length === 1 && !(await everyNightDue(pot, entries))) {
    return false;
  }

  const payouts = splitFinishers({
    stakeCents: pot.stakeCents,
    players: entries.map((entry) => ({
      userId: entry.userId,
      finished: eventFinished(nights.filter((night) => night.potEntryId === entry.id)),
    })),
  });
  const payoutByUser = new Map(payouts.map((payout) => [payout.userId, payout.payoutCents]));

  for (const entry of entries) {
    await ensureWallet(entry.userId);
  }

  await db.transaction(async (tx) => {
    for (const entry of entries) {
      const payoutCents = payoutByUser.get(entry.userId) ?? 0;
      const deltaCents = payoutCents - pot.stakeCents;

      await tx.update(potEntries).set({ payoutCents }).where(eq(potEntries.id, entry.id));
      await tx.insert(ledgerLines).values({
        groupId: pot.groupId,
        potId: pot.id,
        userId: entry.userId,
        deltaCents,
      });

      const [member] = await tx
        .select()
        .from(groupMembers)
        .where(and(eq(groupMembers.groupId, pot.groupId), eq(groupMembers.userId, entry.userId)))
        .limit(1);

      if (member) {
        await tx
          .update(groupMembers)
          .set({ balanceCents: member.balanceCents + deltaCents })
          .where(and(eq(groupMembers.groupId, pot.groupId), eq(groupMembers.userId, entry.userId)));
      }

      const finished = eventFinished(nights.filter((night) => night.potEntryId === entry.id));
      const walletKind = finished ? "win" : "refund";
      await creditPotPayoutInTx(tx, entry.userId, pot.id, payoutCents, walletKind);
    }

    await tx
      .update(pots)
      .set({ status: "resolved", resolvedAt: new Date() })
      .where(eq(pots.id, pot.id));
  });

  return true;
}

export async function resolveLivePotsForUser(userId: string): Promise<void> {
  const entries = await db.select().from(potEntries).where(eq(potEntries.userId, userId));
  for (const potId of new Set(entries.map((entry) => entry.potId))) {
    await tryResolvePot(potId);
  }
}

export async function tickPots(): Promise<void> {
  await ensurePublicEvents();
  const live = await db.select().from(pots).where(eq(pots.status, "live"));
  for (const pot of live) {
    await tryResolvePot(pot.id);
  }
}

export async function onSleepSynced(userId: string): Promise<void> {
  const entries = await db.select().from(potEntries).where(eq(potEntries.userId, userId));
  for (const entry of entries) {
    const pot = await loadPot(entry.potId);
    const nights = await db.select().from(potNights).where(eq(potNights.potEntryId, entry.id));
    await scoreKnownNights(
      userId,
      entry.id,
      nights.map((night) => night.day),
      pot
    );
  }
  await resolveLivePotsForUser(userId);
}

async function scoreKnownNights(
  userId: string,
  entryId: string,
  days: string[],
  pot: Pot
): Promise<void> {
  const [person] = await db
    .select({ timezone: users.timezone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const timezone = person?.timezone ?? "UTC";
  const goals = goalsOf(pot);

  for (const day of days) {
    const night = await nightForDay(userId, day);
    if (!night) {
      continue;
    }

    const checks = evaluateNight(goals, {
      score: night.score,
      totalSleepSeconds: night.totalSleepSeconds,
      bedtimeStart: night.bedtimeStart,
      timezone,
    });

    await db
      .update(potNights)
      .set({
        sleepScore: night.score,
        durationSeconds: night.totalSleepSeconds,
        bedtimeStart: night.bedtimeStart,
        passed: checks.passed,
        noShow: false,
        edge: checks.passed ? 1 : 0,
      })
      .where(and(eq(potNights.potEntryId, entryId), eq(potNights.day, day)));
  }
}

async function applyDueNoShows(pot: Pot): Promise<void> {
  const entries = await db.select().from(potEntries).where(eq(potEntries.potId, pot.id));
  if (!entries.length) {
    return;
  }

  const people = await db
    .select({ id: users.id, timezone: users.timezone })
    .from(users)
    .where(
      inArray(
        users.id,
        entries.map((entry) => entry.userId)
      )
    );
  const tz = new Map(people.map((person) => [person.id, person.timezone]));
  const nights = await db
    .select()
    .from(potNights)
    .where(
      inArray(
        potNights.potEntryId,
        entries.map((entry) => entry.id)
      )
    );

  for (const entry of entries) {
    const zone = tz.get(entry.userId) ?? "UTC";
    for (const night of nights.filter((row) => row.potEntryId === entry.id)) {
      if (night.sleepScore !== null || night.noShow) {
        continue;
      }
      if (!noShowDue(night.day, zone)) {
        continue;
      }
      await db
        .update(potNights)
        .set({
          passed: false,
          noShow: true,
          edge: 0,
        })
        .where(eq(potNights.id, night.id));
    }
  }
}

async function everyNightDue(pot: Pot, entries: { id: string; userId: string }[]): Promise<boolean> {
  const days = eventDays(pot);
  if (!entries.length) {
    return days.every((day) => noShowDue(day, "UTC"));
  }

  const people = await db
    .select({ id: users.id, timezone: users.timezone })
    .from(users)
    .where(
      inArray(
        users.id,
        entries.map((entry) => entry.userId)
      )
    );

  return entries.every((entry) => {
    const zone = people.find((person) => person.id === entry.userId)?.timezone ?? "UTC";
    return days.every((day) => noShowDue(day, zone));
  });
}

async function loadPot(potId: string): Promise<Pot> {
  const [pot] = await db.select().from(pots).where(eq(pots.id, potId)).limit(1);
  if (!pot) {
    throw new HttpError(404, "Event not found");
  }
  return pot;
}
