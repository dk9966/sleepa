import { and, desc, eq, gte, sql } from "drizzle-orm";
import Stripe from "stripe";
import { db } from "../db/index.js";
import { users, wallets, walletTxns } from "../db/schema.js";
import { env, stripeConfigured } from "../env.js";
import { HttpError } from "../lib/http.js";
import {
  assertDepositAmount,
  assertTransferAmount,
  assertWithdrawAmount,
  MAX_DEPOSIT_CENTS,
  MAX_TRANSFER_CENTS,
  MIN_CARD_TRANSFER_CENTS,
  MIN_DEPOSIT_CENTS,
  MIN_TRANSFER_CENTS,
  MIN_WITHDRAW_CENTS,
} from "./walletAmounts.js";

export {
  assertDepositAmount,
  assertTransferAmount,
  assertWithdrawAmount,
  MAX_DEPOSIT_CENTS,
  MAX_TRANSFER_CENTS,
  MIN_CARD_TRANSFER_CENTS,
  MIN_DEPOSIT_CENTS,
  MIN_TRANSFER_CENTS,
  MIN_WITHDRAW_CENTS,
} from "./walletAmounts.js";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

let stripeClient: Stripe | null = null;

export function requireStripe(): Stripe {
  if (!stripeConfigured) {
    throw new HttpError(400, "Payments are not configured on this server");
  }
  if (!stripeClient) {
    stripeClient = new Stripe(env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
}

export async function ensureWallet(userId: string) {
  const [existing] = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  if (existing) {
    return existing;
  }
  const [created] = await db.insert(wallets).values({ userId }).returning();
  return created;
}

async function ensureStripeCustomer(userId: string) {
  const stripe = requireStripe();
  const wallet = await ensureWallet(userId);
  if (wallet.stripeCustomerId) {
    return wallet;
  }
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const customer = await stripe.customers.create({
    email: user?.email,
    name: user?.name,
    metadata: { userId },
  });
  const [updated] = await db
    .update(wallets)
    .set({ stripeCustomerId: customer.id, updatedAt: new Date() })
    .where(eq(wallets.userId, userId))
    .returning();
  return updated;
}

export async function getWalletView(userId: string) {
  await refreshPayoutsEnabled(userId).catch(() => undefined);
  const wallet = await ensureWallet(userId);
  const rows = await db
    .select({
      id: walletTxns.id,
      kind: walletTxns.kind,
      status: walletTxns.status,
      amountCents: walletTxns.amountCents,
      createdAt: walletTxns.createdAt,
      counterpartyName: users.name,
    })
    .from(walletTxns)
    .leftJoin(users, eq(users.id, walletTxns.counterpartyUserId))
    .where(eq(walletTxns.userId, userId))
    .orderBy(desc(walletTxns.createdAt))
    .limit(50);

  return {
    availableCents: wallet.availableCents,
    pendingCents: wallet.pendingCents,
    payoutsEnabled: wallet.payoutsEnabled,
    hasConnectAccount: Boolean(wallet.stripeConnectAccountId),
    stripeConfigured,
    publishableKey: env.STRIPE_PUBLISHABLE_KEY || null,
    minDepositCents: MIN_DEPOSIT_CENTS,
    maxDepositCents: MAX_DEPOSIT_CENTS,
    minWithdrawCents: MIN_WITHDRAW_CENTS,
    minTransferCents: MIN_TRANSFER_CENTS,
    minCardTransferCents: MIN_CARD_TRANSFER_CENTS,
    maxTransferCents: MAX_TRANSFER_CENTS,
    txns: rows,
  };
}

export async function createDepositIntent(userId: string, amountCents: number) {
  assertDepositAmount(amountCents);
  const wallet = await ensureStripeCustomer(userId);
  const stripe = requireStripe();
  const intent = await stripe.paymentIntents.create({
    amount: amountCents,
    currency: "usd",
    customer: wallet.stripeCustomerId!,
    automatic_payment_methods: { enabled: true },
    metadata: { userId, kind: "deposit" },
  });

  await db.insert(walletTxns).values({
    userId,
    kind: "deposit",
    status: "pending",
    amountCents,
    stripePaymentIntentId: intent.id,
  });
  await db
    .update(wallets)
    .set({
      pendingCents: sql`${wallets.pendingCents} + ${amountCents}`,
      updatedAt: new Date(),
    })
    .where(eq(wallets.userId, userId));

  return { clientSecret: intent.client_secret, paymentIntentId: intent.id };
}

export async function confirmDeposit(userId: string, paymentIntentId: string) {
  const stripe = requireStripe();
  const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (intent.metadata?.userId !== userId) {
    throw new HttpError(403, "Payment does not belong to this account");
  }
  if (intent.status !== "succeeded") {
    throw new HttpError(409, "Payment is not complete yet");
  }
  await applyDepositSucceeded(intent.id, intent.amount, userId);
  return getWalletView(userId);
}

export async function applyDepositSucceeded(
  paymentIntentId: string,
  amountCents: number,
  userId: string
) {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(walletTxns)
      .where(eq(walletTxns.stripePaymentIntentId, paymentIntentId))
      .limit(1);

    if (existing?.status === "posted") {
      return;
    }

    if (existing) {
      await tx
        .update(walletTxns)
        .set({ status: "posted", amountCents })
        .where(eq(walletTxns.id, existing.id));
    } else {
      await tx.insert(walletTxns).values({
        userId,
        kind: "deposit",
        status: "posted",
        amountCents,
        stripePaymentIntentId: paymentIntentId,
      });
    }

    await tx
      .update(wallets)
      .set({
        availableCents: sql`${wallets.availableCents} + ${amountCents}`,
        pendingCents: sql`GREATEST(${wallets.pendingCents} - ${amountCents}, 0)`,
        updatedAt: new Date(),
      })
      .where(eq(wallets.userId, userId));
  });
}

export async function debitForEntryInTx(
  tx: Tx,
  userId: string,
  potId: string,
  stakeCents: number
): Promise<void> {
  const [updated] = await tx
    .update(wallets)
    .set({
      availableCents: sql`${wallets.availableCents} - ${stakeCents}`,
      updatedAt: new Date(),
    })
    .where(and(eq(wallets.userId, userId), gte(wallets.availableCents, stakeCents)))
    .returning();

  if (!updated) {
    const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
    throw new HttpError(402, "Not enough in your wallet", {
      code: "insufficient_funds",
      neededCents: stakeCents,
      availableCents: wallet?.availableCents ?? 0,
    });
  }

  await tx.insert(walletTxns).values({
    userId,
    kind: "entry",
    status: "posted",
    amountCents: -stakeCents,
    potId,
  });
}

export async function creditPotPayoutInTx(
  tx: Tx,
  userId: string,
  potId: string,
  payoutCents: number,
  kind: "win" | "refund"
): Promise<void> {
  if (payoutCents <= 0) {
    return;
  }

  await tx
    .update(wallets)
    .set({
      availableCents: sql`${wallets.availableCents} + ${payoutCents}`,
      updatedAt: new Date(),
    })
    .where(eq(wallets.userId, userId));

  await tx.insert(walletTxns).values({
    userId,
    kind,
    status: "posted",
    amountCents: payoutCents,
    potId,
  });
}

export async function createConnectOnboardingLink(userId: string, email: string) {
  const stripe = requireStripe();
  let wallet = await ensureWallet(userId);

  if (!wallet.stripeConnectAccountId) {
    const account = await stripe.accounts.create({
      type: "express",
      country: "US",
      email,
      capabilities: { transfers: { requested: true } },
      settings: { payouts: { schedule: { interval: "manual" } } },
      metadata: { userId },
    });
    const [updated] = await db
      .update(wallets)
      .set({ stripeConnectAccountId: account.id, updatedAt: new Date() })
      .where(eq(wallets.userId, userId))
      .returning();
    wallet = updated;
  }

  const link = await stripe.accountLinks.create({
    account: wallet.stripeConnectAccountId!,
    refresh_url: `${env.MOBILE_APP_SCHEME}://wallet/connect?refresh=1`,
    return_url: `${env.MOBILE_APP_SCHEME}://wallet/connect?return=1`,
    type: "account_onboarding",
  });

  return { url: link.url };
}

export async function refreshPayoutsEnabled(userId: string) {
  const wallet = await ensureWallet(userId);
  if (!wallet.stripeConnectAccountId || !stripeConfigured) {
    return wallet;
  }

  const stripe = requireStripe();
  const account = await stripe.accounts.retrieve(wallet.stripeConnectAccountId);
  const payoutsEnabled = Boolean(account.payouts_enabled);
  if (payoutsEnabled === wallet.payoutsEnabled) {
    return wallet;
  }

  const [updated] = await db
    .update(wallets)
    .set({ payoutsEnabled, updatedAt: new Date() })
    .where(eq(wallets.userId, userId))
    .returning();
  return updated;
}

async function waitForPayout(stripe: Stripe, payoutId: string, stripeAccount: string) {
  let payout = await stripe.payouts.retrieve(payoutId, { stripeAccount });
  for (let i = 0; i < 6 && payout.status === "pending"; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    payout = await stripe.payouts.retrieve(payoutId, { stripeAccount });
  }
  return payout;
}

export async function withdraw(userId: string, amountCents: number) {
  const wallet = await refreshPayoutsEnabled(userId);
  assertWithdrawAmount(amountCents, wallet.availableCents, wallet.payoutsEnabled);
  const stripe = requireStripe();
  if (!wallet.stripeConnectAccountId) {
    throw new HttpError(400, "Link a bank account before cashing out");
  }

  const txnId = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(wallets)
      .set({
        availableCents: sql`${wallets.availableCents} - ${amountCents}`,
        pendingCents: sql`${wallets.pendingCents} + ${amountCents}`,
        updatedAt: new Date(),
      })
      .where(and(eq(wallets.userId, userId), gte(wallets.availableCents, amountCents)))
      .returning();

    if (!updated) {
      throw new HttpError(402, "Not enough in your wallet", {
        code: "insufficient_funds",
        neededCents: amountCents,
        availableCents: wallet.availableCents,
      });
    }

    const [txn] = await tx
      .insert(walletTxns)
      .values({
        userId,
        kind: "withdrawal",
        status: "pending",
        amountCents: -amountCents,
      })
      .returning();
    return txn.id;
  });

  try {
    const transfer = await stripe.transfers.create({
      amount: amountCents,
      currency: "usd",
      destination: wallet.stripeConnectAccountId,
      metadata: { userId, walletTxnId: txnId },
    });
    const created = await stripe.payouts.create(
      { amount: amountCents, currency: "usd", metadata: { userId, walletTxnId: txnId } },
      { stripeAccount: wallet.stripeConnectAccountId }
    );
    await db
      .update(walletTxns)
      .set({ stripeTransferId: transfer.id, stripePayoutId: created.id })
      .where(eq(walletTxns.id, txnId));
    const payout = await waitForPayout(stripe, created.id, wallet.stripeConnectAccountId);
    if (payout.status === "paid") {
      await applyPayoutResult(payout.id, true);
    } else if (payout.status === "failed" || payout.status === "canceled") {
      await applyPayoutResult(payout.id, false);
    }
  } catch (error) {
    await db.transaction(async (tx) => {
      await tx
        .update(wallets)
        .set({
          availableCents: sql`${wallets.availableCents} + ${amountCents}`,
          pendingCents: sql`GREATEST(${wallets.pendingCents} - ${amountCents}, 0)`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, userId));
      await tx
        .update(walletTxns)
        .set({ status: "failed" })
        .where(eq(walletTxns.id, txnId));
    });
    throw new HttpError(502, "Cash out failed. Your balance was put back.");
  }

  return { ok: true };
}

async function requirePayee(fromUserId: string, toUserId: string) {
  if (fromUserId === toUserId) {
    throw new HttpError(400, "You can't pay yourself");
  }
  const [toUser] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, toUserId))
    .limit(1);
  if (!toUser) {
    throw new HttpError(404, "That Sleepa account wasn’t found");
  }
  await ensureWallet(toUser.id);
  return toUser;
}

export async function lookupPayee(fromUserId: string, email: string) {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed.includes("@")) {
    throw new HttpError(400, "Enter an email");
  }
  const [toUser] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(sql`lower(${users.email}) = ${trimmed}`)
    .limit(1);
  if (!toUser) {
    throw new HttpError(404, "No Sleepa account with that email");
  }
  if (toUser.id === fromUserId) {
    throw new HttpError(400, "You can't pay yourself");
  }
  return { userId: toUser.id, name: toUser.name, email: toUser.email };
}

export async function transferFromWallet(
  fromUserId: string,
  toUserId: string,
  amountCents: number
) {
  assertTransferAmount(amountCents, "wallet");
  await ensureWallet(fromUserId);
  await requirePayee(fromUserId, toUserId);

  await db.transaction(async (tx) => {
    const [debited] = await tx
      .update(wallets)
      .set({
        availableCents: sql`${wallets.availableCents} - ${amountCents}`,
        updatedAt: new Date(),
      })
      .where(and(eq(wallets.userId, fromUserId), gte(wallets.availableCents, amountCents)))
      .returning();

    if (!debited) {
      const [wallet] = await tx.select().from(wallets).where(eq(wallets.userId, fromUserId)).limit(1);
      throw new HttpError(402, "Not enough in your wallet", {
        code: "insufficient_funds",
        neededCents: amountCents,
        availableCents: wallet?.availableCents ?? 0,
      });
    }

    await tx
      .update(wallets)
      .set({
        availableCents: sql`${wallets.availableCents} + ${amountCents}`,
        updatedAt: new Date(),
      })
      .where(eq(wallets.userId, toUserId));

    await tx.insert(walletTxns).values([
      {
        userId: fromUserId,
        kind: "transfer_out",
        status: "posted",
        amountCents: -amountCents,
        counterpartyUserId: toUserId,
      },
      {
        userId: toUserId,
        kind: "transfer_in",
        status: "posted",
        amountCents,
        counterpartyUserId: fromUserId,
      },
    ]);
  });

  return getWalletView(fromUserId);
}

export async function createTransferIntent(
  fromUserId: string,
  toUserId: string,
  amountCents: number
) {
  assertTransferAmount(amountCents, "card");
  await requirePayee(fromUserId, toUserId);
  const wallet = await ensureStripeCustomer(fromUserId);
  const stripe = requireStripe();
  const intent = await stripe.paymentIntents.create({
    amount: amountCents,
    currency: "usd",
    customer: wallet.stripeCustomerId!,
    automatic_payment_methods: { enabled: true },
    metadata: { kind: "p2p", fromUserId, toUserId },
  });
  return { clientSecret: intent.client_secret, paymentIntentId: intent.id };
}

export async function confirmTransfer(fromUserId: string, paymentIntentId: string) {
  const stripe = requireStripe();
  const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (intent.metadata?.kind !== "p2p" || intent.metadata?.fromUserId !== fromUserId) {
    throw new HttpError(403, "Payment does not belong to this account");
  }
  if (intent.status !== "succeeded") {
    throw new HttpError(409, "Payment is not complete yet");
  }
  await applyCardTransferSucceeded(intent);
  return getWalletView(fromUserId);
}

export async function applyCardTransferSucceeded(intent: Stripe.PaymentIntent) {
  const fromUserId = intent.metadata?.fromUserId;
  const toUserId = intent.metadata?.toUserId;
  const amountCents = intent.amount;
  if (!fromUserId || !toUserId || !amountCents) {
    return;
  }

  await ensureWallet(toUserId);

  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(walletTxns)
        .where(eq(walletTxns.stripePaymentIntentId, intent.id))
        .limit(1);
      if (existing) {
        return;
      }

      await tx
        .update(wallets)
        .set({
          availableCents: sql`${wallets.availableCents} + ${amountCents}`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, toUserId));

      await tx.insert(walletTxns).values([
        {
          userId: fromUserId,
          kind: "transfer_out",
          status: "posted",
          amountCents: -amountCents,
          counterpartyUserId: toUserId,
          stripePaymentIntentId: intent.id,
        },
        {
          userId: toUserId,
          kind: "transfer_in",
          status: "posted",
          amountCents,
          counterpartyUserId: fromUserId,
        },
      ]);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return;
    }
    throw error;
  }
}

function isUniqueViolation(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code: unknown }).code === "23505"
  );
}

export async function applyPayoutResult(payoutId: string, paid: boolean) {
  const [txn] = await db
    .select()
    .from(walletTxns)
    .where(eq(walletTxns.stripePayoutId, payoutId))
    .limit(1);
  if (!txn || txn.status === "posted" || txn.status === "failed") {
    return;
  }

  const amount = Math.abs(txn.amountCents);
  await db.transaction(async (tx) => {
    if (paid) {
      await tx
        .update(wallets)
        .set({
          pendingCents: sql`GREATEST(${wallets.pendingCents} - ${amount}, 0)`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, txn.userId));
      await tx.update(walletTxns).set({ status: "posted" }).where(eq(walletTxns.id, txn.id));
      return;
    }

    await tx
      .update(wallets)
      .set({
        availableCents: sql`${wallets.availableCents} + ${amount}`,
        pendingCents: sql`GREATEST(${wallets.pendingCents} - ${amount}, 0)`,
        updatedAt: new Date(),
      })
      .where(eq(wallets.userId, txn.userId));
    await tx.update(walletTxns).set({ status: "failed" }).where(eq(walletTxns.id, txn.id));
  });
}

export async function handleStripeEvent(event: Stripe.Event) {
  if (event.type === "payment_intent.succeeded") {
    const intent = event.data.object;
    if (intent.metadata?.kind === "p2p") {
      await applyCardTransferSucceeded(intent);
      return;
    }
    const userId = intent.metadata?.userId;
    if (userId && intent.amount) {
      await applyDepositSucceeded(intent.id, intent.amount, userId);
    }
    return;
  }

  if (event.type === "payout.paid") {
    await applyPayoutResult(event.data.object.id, true);
    return;
  }

  if (event.type === "payout.failed") {
    await applyPayoutResult(event.data.object.id, false);
  }
}
