import { and, desc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { groupMembers, groups, pots, users, type Group, type User } from "../db/schema.js";
import { inviteCode } from "../lib/crypto.js";
import { HttpError } from "../lib/http.js";
import { BUCKET_LABEL, type BaselineBucket, minimizeTransfers } from "../scoring/index.js";
import { computeBaseline } from "../scoring/baseline.js";
import { validNights } from "./sleep.js";

const PUBLIC_ROOMS: { bucket: BaselineBucket | null; name: string }[] = [
  { bucket: null, name: "Public" },
];

export async function ensurePublicGroups(): Promise<void> {
  for (const room of PUBLIC_ROOMS) {
    const [existing] = await db
      .select()
      .from(groups)
      .where(and(eq(groups.kind, "public"), eq(groups.name, room.name)))
      .limit(1);

    if (!existing) {
      await db.insert(groups).values({
        name: room.name,
        kind: "public",
        baselineBucket: room.bucket,
        inviteCode: null,
        ownerId: null,
      });
    }
  }
}

export async function publicGroup(): Promise<Group> {
  await ensurePublicGroups();
  const [group] = await db
    .select()
    .from(groups)
    .where(and(eq(groups.kind, "public"), eq(groups.name, "Public")))
    .limit(1);

  if (!group) {
    throw new HttpError(500, "Public room missing");
  }
  return group;
}

export async function createPrivateGroup(user: User, name: string): Promise<Group> {
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    throw new HttpError(400, "Give the group a name");
  }

  let code = inviteCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const [clash] = await db.select().from(groups).where(eq(groups.inviteCode, code)).limit(1);
    if (!clash) {
      break;
    }
    code = inviteCode();
  }

  const [group] = await db
    .insert(groups)
    .values({
      name: trimmed,
      kind: "private",
      inviteCode: code,
      ownerId: user.id,
    })
    .returning();

  await db.insert(groupMembers).values({
    groupId: group.id,
    userId: user.id,
    balanceCents: 0,
  });

  return group;
}

export async function joinGroupByCode(user: User, rawCode: string): Promise<Group> {
  const code = rawCode.trim().toUpperCase();
  const [group] = await db.select().from(groups).where(eq(groups.inviteCode, code)).limit(1);
  if (!group || group.kind !== "private") {
    throw new HttpError(404, "No group with that invite code");
  }

  await addMember(group.id, user.id);
  return group;
}

export async function addMember(groupId: string, userId: string): Promise<void> {
  await db
    .insert(groupMembers)
    .values({ groupId, userId, balanceCents: 0 })
    .onConflictDoNothing();
}

export async function requireMember(groupId: string, userId: string) {
  const [row] = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)))
    .limit(1);

  if (!row) {
    throw new HttpError(403, "You are not in this group");
  }
  return row;
}

export async function listMyGroups(userId: string) {
  const rows = await db
    .select({
      group: groups,
      balanceCents: groupMembers.balanceCents,
    })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(eq(groupMembers.userId, userId))
    .orderBy(groups.createdAt);

  return rows
    .filter((row) => row.group.kind === "private" || row.group.name === "Public")
    .map((row) => ({
      ...row.group,
      balanceCents: row.balanceCents,
      bucketLabel: row.group.baselineBucket ? BUCKET_LABEL[row.group.baselineBucket] : null,
    }));
}

export async function groupDetail(groupId: string, userId: string) {
  const [group] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
  if (!group) {
    throw new HttpError(404, "Group not found");
  }
  await requireMember(groupId, userId);

  const members = await db
    .select({
      userId: users.id,
      name: users.name,
      timezone: users.timezone,
      venmoHandle: users.venmoHandle,
      cashAppHandle: users.cashAppHandle,
      balanceCents: groupMembers.balanceCents,
    })
    .from(groupMembers)
    .innerJoin(users, eq(users.id, groupMembers.userId))
    .where(eq(groupMembers.groupId, groupId));

  const withBaselines = await Promise.all(
    members.map(async (member) => {
      const nights = await validNights(member.userId);
      const scores = nights
        .map((night) => night.score)
        .filter((score): score is number => score !== null);
      return {
        ...member,
        baseline: computeBaseline(scores),
        nightsOnFile: nights.length,
      };
    })
  );

  const livePots = await db
    .select()
    .from(pots)
    .where(and(eq(pots.groupId, groupId), eq(pots.status, "live")))
    .orderBy(desc(pots.createdAt));

  const recentPots = await db
    .select()
    .from(pots)
    .where(eq(pots.groupId, groupId))
    .orderBy(desc(pots.createdAt))
    .limit(12);

  return {
    group,
    members: withBaselines,
    livePots,
    recentPots,
  };
}

export async function settleUp(groupId: string, userId: string) {
  const detail = await groupDetail(groupId, userId);
  const transfers = minimizeTransfers(
    detail.members.map((member) => ({
      userId: member.userId,
      cents: member.balanceCents,
    }))
  );

  const byId = new Map(detail.members.map((member) => [member.userId, member]));

  return {
    group: detail.group,
    balances: detail.members,
    transfers: transfers.map((transfer) => {
      const from = byId.get(transfer.fromUserId)!;
      const to = byId.get(transfer.toUserId)!;
      return {
        ...transfer,
        fromName: from.name,
        toName: to.name,
        venmoUrl: payUrl("venmo", to.venmoHandle, transfer.cents, detail.group.name),
        cashAppUrl: payUrl("cashapp", to.cashAppHandle, transfer.cents, detail.group.name),
      };
    }),
  };
}

function payUrl(
  kind: "venmo" | "cashapp",
  handle: string | null,
  cents: number,
  groupName: string
): string | null {
  if (!handle) {
    return null;
  }
  const clean = handle.replace(/^[@$]/, "");
  const dollars = (cents / 100).toFixed(2);
  const note = encodeURIComponent(`Sleepa · ${groupName}`);
  if (kind === "venmo") {
    return `https://venmo.com/?txn=pay&audience=private&recipients=${encodeURIComponent(clean)}&amount=${dollars}&note=${note}`;
  }
  return `https://cash.app/$${encodeURIComponent(clean)}/${dollars}`;
}

export async function markSettled(groupId: string, userId: string): Promise<void> {
  await requireMember(groupId, userId);
  const [group] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
  if (!group) {
    throw new HttpError(404, "Group not found");
  }
  if (group.ownerId !== userId && group.kind === "private") {
    throw new HttpError(403, "Only the group owner can zero the tab");
  }

  await db.update(groupMembers).set({ balanceCents: 0 }).where(eq(groupMembers.groupId, groupId));
}
