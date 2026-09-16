import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  groupMembers,
  groups,
  potEntries,
  pots,
  type Group,
  type Pot,
  type User,
} from "../db/schema.js";
import { HttpError } from "../lib/http.js";
import { describeGoals, goalKinds, lockAt, type GoalKind } from "../scoring/index.js";
import { addMember, createPrivateGroup, joinGroupByCode, publicGroup } from "./groups.js";
import { createEvent, entryCounts, goalsOf, type EventInput } from "./pots.js";

/**
 * A challenge is one event plus the room it lives in: private challenges get
 * their own invite-only room, public ones share the open room.
 */
export type ChallengeVisibility = "private" | "public";

export type Challenge = {
  id: string;
  title: string;
  visibility: ChallengeVisibility;
  goalLabel: string;
  goalKinds: GoalKind[];
  stakeCents: number;
  poolCents: number;
  joined: number;
  joinedByMe: boolean;
  nightCount: number;
  startDay: string;
  locksAt: string;
  status: string;
  inviteCode: string | null;
};

export type ChallengeInput = EventInput & {
  visibility: ChallengeVisibility;
  title: string;
};

const SETTLED_LIMIT = 12;

/** Live challenges in every room you can see, plus the settled ones you played. */
export async function listChallenges(user: User): Promise<Challenge[]> {
  const room = await publicGroup();
  const memberships = await db
    .select({ groupId: groupMembers.groupId })
    .from(groupMembers)
    .where(eq(groupMembers.userId, user.id));

  const rows = await db
    .select({ pot: pots, group: groups })
    .from(pots)
    .innerJoin(groups, eq(groups.id, pots.groupId))
    .where(inArray(pots.groupId, [...new Set([room.id, ...memberships.map((row) => row.groupId)])]))
    .orderBy(desc(pots.createdAt));

  const mine = await myPotIds(user.id);
  const live = rows.filter((row) => row.pot.status === "live");
  const settled = rows
    .filter((row) => row.pot.status !== "live" && mine.has(row.pot.id))
    .slice(0, SETTLED_LIMIT);

  return toChallenges(user, [...live, ...settled], mine);
}

export async function createChallenge(
  options: ChallengeInput & { user: User }
): Promise<Challenge> {
  const title = options.title.trim();
  if (title.length < 2 || title.length > 60) {
    throw new HttpError(400, "Name a challenge with 2 to 60 characters");
  }

  if (options.visibility === "public") {
    const room = await publicGroup();
    await addMember(room.id, options.user.id);
    const pot = await createEvent({ ...options, title, groupId: room.id });
    return challengeFor(options.user, pot.id);
  }

  const room = await createPrivateGroup(options.user, title);
  try {
    const pot = await createEvent({ ...options, title, groupId: room.id });
    return challengeFor(options.user, pot.id);
  } catch (error) {
    await db.delete(groups).where(eq(groups.id, room.id));
    throw error;
  }
}

/**
 * An invite code lets you into the room. Entering the challenge still costs
 * money, so that stays a deliberate second step.
 */
export async function joinChallengeByCode(user: User, code: string): Promise<Challenge | null> {
  const room = await joinGroupByCode(user, code);
  const [open] = await db
    .select({ id: pots.id })
    .from(pots)
    .where(and(eq(pots.groupId, room.id), eq(pots.status, "live")))
    .orderBy(desc(pots.createdAt))
    .limit(1);

  return open ? challengeFor(user, open.id) : null;
}

export async function challengeFor(user: User, potId: string): Promise<Challenge> {
  const [row] = await db
    .select({ pot: pots, group: groups })
    .from(pots)
    .innerJoin(groups, eq(groups.id, pots.groupId))
    .where(eq(pots.id, potId))
    .limit(1);

  if (!row) {
    throw new HttpError(404, "Challenge not found");
  }
  const [challenge] = await toChallenges(user, [row], await myPotIds(user.id));
  return challenge;
}

async function myPotIds(userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ potId: potEntries.potId })
    .from(potEntries)
    .where(eq(potEntries.userId, userId));
  return new Set(rows.map((row) => row.potId));
}

async function toChallenges(
  user: User,
  rows: { pot: Pot; group: Group }[],
  mine: Set<string>
): Promise<Challenge[]> {
  const counts = await entryCounts(rows.map((row) => row.pot.id));

  return rows.map(({ pot, group }) => {
    const goals = goalsOf(pot);
    const joined = counts.get(pot.id) ?? 0;
    const visibility = group.kind === "public" ? "public" : "private";

    return {
      id: pot.id,
      title: pot.title,
      visibility,
      goalLabel: describeGoals(goals),
      goalKinds: goalKinds(goals),
      stakeCents: pot.stakeCents,
      poolCents: joined * pot.stakeCents,
      joined,
      joinedByMe: mine.has(pot.id),
      nightCount: pot.nightCount,
      startDay: pot.targetDay,
      locksAt: lockAt(pot.targetDay, user.timezone).toISO()!,
      status: pot.status,
      inviteCode: visibility === "private" ? group.inviteCode : null,
    };
  });
}
