import { eq, sql } from "drizzle-orm";
import { DateTime } from "luxon";
import { client, db } from "../db/index.js";
import { potEntries, potNights, pots, users, wallets } from "../db/schema.js";
import { addMember, createPrivateGroup } from "../services/groups.js";
import { tryResolvePot } from "../services/pots.js";
import { debitForEntryInTx, ensureWallet } from "../services/wallet.js";

const STAKE_CENTS = 1000;
const LOSER_EMAIL = "ben@sleepa.test";

async function userByEmail(email: string) {
  const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!row) {
    throw new Error(`No user ${email}. Log in on the phone first, then pass that exact email.`);
  }
  return row;
}

async function fundForStake(userId: string) {
  const wallet = await ensureWallet(userId);
  if (wallet.availableCents >= STAKE_CENTS) {
    return;
  }
  const need = STAKE_CENTS - wallet.availableCents;
  await db
    .update(wallets)
    .set({
      availableCents: sql`${wallets.availableCents} + ${need}`,
      updatedAt: new Date(),
    })
    .where(eq(wallets.userId, userId));
}

async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email.includes("@")) {
    console.error("Usage: pnpm demo:payout -- you@email.com");
    process.exit(1);
  }

  const winner = await userByEmail(email);
  const loser = await userByEmail(LOSER_EMAIL);
  await fundForStake(winner.id);
  await fundForStake(loser.id);

  const day = DateTime.utc().minus({ days: 1 }).toISODate()!;
  const group = await createPrivateGroup(winner, "Payout drill");
  await addMember(group.id, loser.id);

  const [pot] = await db
    .insert(pots)
    .values({
      groupId: group.id,
      kind: "night",
      title: "Payout drill",
      stakeCents: STAKE_CENTS,
      targetDay: day,
      weekEndDay: day,
      nightCount: 1,
      requireScore: false,
      minScore: 75,
      requireDuration: true,
      minSleepMinutes: 420,
      requireBedtime: false,
      status: "live",
      createdBy: winner.id,
    })
    .returning();

  await db.transaction(async (tx) => {
    for (const person of [winner, loser]) {
      await debitForEntryInTx(tx, person.id, pot.id, STAKE_CENTS);
      const [entry] = await tx
        .insert(potEntries)
        .values({ potId: pot.id, userId: person.id, lockedBaseline: 0 })
        .returning();
      const passed = person.id === winner.id;
      await tx.insert(potNights).values({
        potEntryId: entry.id,
        day,
        sleepScore: passed ? 88 : 61,
        durationSeconds: passed ? 8 * 3600 : 3 * 3600,
        bedtimeStart: `${day}T04:00:00.000Z`,
        passed,
        noShow: false,
      });
    }
  });

  const resolved = await tryResolvePot(pot.id);
  const [winnerWallet] = await db.select().from(wallets).where(eq(wallets.userId, winner.id)).limit(1);
  const [loserWallet] = await db.select().from(wallets).where(eq(wallets.userId, loser.id)).limit(1);

  console.log(
    resolved
      ? `Settled. ${winner.email} hit 8h, ${loser.email} missed. Pool $20 went to the finisher.`
      : "Did not settle. Check the pot nights."
  );
  console.log(`${winner.email} available ${((winnerWallet?.availableCents ?? 0) / 100).toFixed(2)}`);
  console.log(`${loser.email} available ${((loserWallet?.availableCents ?? 0) / 100).toFixed(2)}`);
  console.log(`Open Sleepa as ${winner.email} → Home → Payout drill, and Wallet → History.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end({ timeout: 5 });
  });
