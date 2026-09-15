import { and, asc, desc, eq, gte, isNotNull, isNull, or, sql } from "drizzle-orm";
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
  walletMovementTotals,
} from "./walletAmounts.js";
import {
  hasPayoutDestination,
  instantPayoutDestination,
  instantPayoutFailure,
  pickInstantPayout,
  takeChargeSources,
  type ChargeSlice,
} from "./walletInstant.js";
import { profileFieldsDue, splitDisplayName, type PayoutSetup } from "./walletPayouts.js";

export type { PayoutSetup } from "./walletPayouts.js";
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

export async function getWalletView(userId: string, clientIp = "") {
  const setup = await getPayoutSetup(userId, clientIp).catch((): PayoutSetup => ({
    payoutsEnabled: false,
    identityDue: false,
    bankLinked: false,
    instantEligible: false,
  }));
  await voidAbandonedDeposits(userId).catch(() => undefined);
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
    .where(
      and(
        eq(walletTxns.userId, userId),
        or(
          eq(walletTxns.status, "posted"),
          and(eq(walletTxns.kind, "withdrawal"), eq(walletTxns.status, "pending"))
        )
      )
    )
    .orderBy(desc(walletTxns.createdAt))
    .limit(50);

  const movements = await db
    .select({
      kind: walletTxns.kind,
      status: walletTxns.status,
      amountCents: walletTxns.amountCents,
    })
    .from(walletTxns)
    .where(eq(walletTxns.userId, userId));
  const { spentCents, earnedCents, withdrawnCents } = walletMovementTotals(movements);

  return {
    availableCents: wallet.availableCents,
    pendingCents: wallet.pendingCents,
    spentCents,
    earnedCents,
    withdrawnCents,
    payoutsEnabled: setup.payoutsEnabled,
    identityDue: setup.identityDue,
    bankLinked: setup.bankLinked,
    instantEligible: setup.instantEligible,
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

  return { clientSecret: intent.client_secret, paymentIntentId: intent.id };
}

async function voidAbandonedDeposits(userId: string) {
  const pending = await db
    .select()
    .from(walletTxns)
    .where(
      and(eq(walletTxns.userId, userId), eq(walletTxns.kind, "deposit"), eq(walletTxns.status, "pending"))
    );
  if (!pending.length) {
    return;
  }

  const stripe = stripeConfigured ? requireStripe() : null;
  for (const txn of pending) {
    if (txn.stripePaymentIntentId && stripe) {
      const intent = await stripe.paymentIntents.retrieve(txn.stripePaymentIntentId);
      if (intent.status === "succeeded") {
        await applyDepositSucceeded(intent.id, intent.amount, userId, chargeIdFromIntent(intent));
        continue;
      }
    }

    await db.transaction(async (tx) => {
      await tx.update(walletTxns).set({ status: "failed" }).where(eq(walletTxns.id, txn.id));
      await tx
        .update(wallets)
        .set({
          pendingCents: sql`GREATEST(${wallets.pendingCents} - ${txn.amountCents}, 0)`,
          updatedAt: new Date(),
        })
        .where(eq(wallets.userId, userId));
    });
  }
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
  await applyDepositSucceeded(intent.id, intent.amount, userId, chargeIdFromIntent(intent));
  return getWalletView(userId);
}

function chargeIdFromIntent(intent: Stripe.PaymentIntent) {
  if (typeof intent.latest_charge === "string") {
    return intent.latest_charge;
  }
  return intent.latest_charge?.id ?? null;
}

export async function applyDepositSucceeded(
  paymentIntentId: string,
  amountCents: number,
  userId: string,
  chargeId?: string | null
) {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(walletTxns)
      .where(eq(walletTxns.stripePaymentIntentId, paymentIntentId))
      .limit(1);

    if (existing?.status === "posted") {
      if (chargeId && !existing.stripeChargeId) {
        await tx
          .update(walletTxns)
          .set({ stripeChargeId: chargeId })
          .where(eq(walletTxns.id, existing.id));
      }
      return;
    }

    if (existing) {
      await tx
        .update(walletTxns)
        .set({
          status: "posted",
          amountCents,
          stripeChargeId: chargeId ?? existing.stripeChargeId,
        })
        .where(eq(walletTxns.id, existing.id));
    } else {
      await tx.insert(walletTxns).values({
        userId,
        kind: "deposit",
        status: "posted",
        amountCents,
        stripePaymentIntentId: paymentIntentId,
        stripeChargeId: chargeId,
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

async function platformCanAttachBank(accountId: string) {
  const account = await requireStripe().accounts.retrieve(accountId);
  return account.controller?.requirement_collection === "application";
}

async function createRecipientAccount(userId: string, email: string, name: string) {
  try {
    return await requireStripe().v2.core.accounts.create({
      contact_email: email,
      display_name: name || email,
      dashboard: "none",
      defaults: {
        responsibilities: {
          fees_collector: "application",
          losses_collector: "application",
        },
      },
      identity: {
        country: "us",
        entity_type: "individual",
      },
      configuration: {
        recipient: {
          capabilities: {
            stripe_balance: {
              stripe_transfers: { requested: true },
            },
          },
        },
      },
      metadata: { userId },
    });
  } catch (error) {
    throw new HttpError(502, stripeMessage(error, "Could not start bank link"));
  }
}

async function ensureRecipientAccount(userId: string, email: string, name: string) {
  const wallet = await ensureStripeCustomer(userId);
  if (wallet.stripeConnectAccountId && (await platformCanAttachBank(wallet.stripeConnectAccountId))) {
    return wallet;
  }

  const account = await createRecipientAccount(userId, email, name);
  const [updated] = await db
    .update(wallets)
    .set({ stripeConnectAccountId: account.id, updatedAt: new Date() })
    .where(eq(wallets.userId, userId))
    .returning();
  return updated;
}

function stripeMessage(error: unknown, fallback: string) {
  if (error instanceof Stripe.errors.StripeError && error.message) {
    return error.message;
  }
  return fallback;
}

async function platformAvailableUsd(stripe: Stripe) {
  const balance = await stripe.balance.retrieve();
  return balance.available.find((item) => item.currency === "usd")?.amount ?? 0;
}

export async function createBankLinkSession(userId: string, email: string, name: string) {
  const wallet = await ensureRecipientAccount(userId, email, name);
  const stripe = requireStripe();
  let intent: Stripe.SetupIntent;
  try {
    intent = await stripe.setupIntents.create({
      customer: wallet.stripeCustomerId!,
      payment_method_types: ["us_bank_account"],
      flow_directions: ["outbound"],
      payment_method_options: {
        us_bank_account: {
          verification_method: "instant",
          financial_connections: {
            permissions: ["payment_method"],
          },
        },
      },
      metadata: { userId, kind: "payout_bank" },
    });
  } catch (error) {
    throw new HttpError(502, stripeMessage(error, "Could not start bank link"));
  }
  if (!intent.client_secret) {
    throw new HttpError(502, "Could not start bank link");
  }
  return {
    clientSecret: intent.client_secret,
    setupIntentId: intent.id,
    name,
    email,
  };
}

export async function confirmBankLink(userId: string, setupIntentId: string, clientIp = "") {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const wallet = await ensureRecipientAccount(userId, user?.email ?? "", user?.name ?? "");
  if (!wallet.stripeConnectAccountId || !wallet.stripeCustomerId) {
    throw new HttpError(400, "Link a bank account before cashing out");
  }

  const stripe = requireStripe();
  const intent = await stripe.setupIntents.retrieve(setupIntentId, { expand: ["payment_method"] });
  if (intent.metadata?.userId !== userId || intent.metadata?.kind !== "payout_bank") {
    throw new HttpError(403, "Bank link does not belong to this account");
  }
  if (intent.status !== "succeeded") {
    throw new HttpError(409, "Bank is not linked yet");
  }

  const paymentMethodId =
    typeof intent.payment_method === "string" ? intent.payment_method : intent.payment_method?.id;
  if (!paymentMethodId) {
    throw new HttpError(409, "Bank is not linked yet");
  }

  try {
    const token = await stripe.tokens.create({
      bank_account: { payment_method: paymentMethodId },
      customer: wallet.stripeCustomerId,
    } as Stripe.TokenCreateParams);
    await stripe.accounts.createExternalAccount(wallet.stripeConnectAccountId, {
      external_account: token.id,
    });
  } catch (error) {
    throw new HttpError(502, stripeMessage(error, "Could not save your bank"));
  }

  await completeRecipientProfile(wallet.stripeConnectAccountId, {
    name: user?.name ?? "",
    email: user?.email ?? "",
    ip: clientIp,
  }).catch(() => undefined);
  await setManualPayouts(wallet.stripeConnectAccountId).catch(() => undefined);

  return getWalletView(userId, clientIp);
}

export async function confirmPayoutCard(userId: string, token: string, clientIp = "") {
  if (!token.startsWith("tok_")) {
    throw new HttpError(400, "Card token is missing");
  }
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const wallet = await ensureRecipientAccount(userId, user?.email ?? "", user?.name ?? "");
  if (!wallet.stripeConnectAccountId) {
    throw new HttpError(400, "Add a debit card before cashing out");
  }

  try {
    await requireStripe().accounts.createExternalAccount(wallet.stripeConnectAccountId, {
      external_account: token,
      default_for_currency: true,
    });
  } catch (error) {
    throw new HttpError(502, stripeMessage(error, "Could not save your debit card"));
  }

  await completeRecipientProfile(wallet.stripeConnectAccountId, {
    name: user?.name ?? "",
    email: user?.email ?? "",
    ip: clientIp,
  }).catch(() => undefined);
  await setManualPayouts(wallet.stripeConnectAccountId).catch(() => undefined);

  return getWalletView(userId, clientIp);
}

async function setManualPayouts(accountId: string) {
  await requireStripe().accounts.update(accountId, {
    settings: { payouts: { schedule: { interval: "manual" } } },
  });
}

function identityFieldsDue(account: Stripe.Account) {
  const due = [
    ...(account.requirements?.currently_due ?? []),
    ...(account.requirements?.past_due ?? []),
  ];
  return due.filter((field) => field !== "external_account");
}

function recipientBusinessUrl() {
  if (env.CLIENT_URL.startsWith("https://") && !/localhost|127\.0\.0\.1/.test(env.CLIENT_URL)) {
    return env.CLIENT_URL.replace(/\/$/, "");
  }
  if (env.PUBLIC_API_URL.startsWith("https://")) {
    return env.PUBLIC_API_URL.replace(/\/$/, "");
  }
  return "https://github.com/dk9966/sleepa";
}

async function completeRecipientProfile(
  accountId: string,
  input: { name: string; email: string; ip: string }
) {
  const { firstName, lastName } = splitDisplayName(input.name, input.email);
  const ip = input.ip || "127.0.0.1";
  const payload: Stripe.AccountUpdateParams = {
    business_profile: { url: recipientBusinessUrl() },
    individual: {
      first_name: firstName,
      last_name: lastName,
    },
    tos_acceptance: {
      date: Math.floor(Date.now() / 1000),
      ip,
      service_agreement: "recipient",
    },
  };
  try {
    await requireStripe().accounts.update(accountId, payload);
  } catch {
    await requireStripe().accounts.update(accountId, {
      ...payload,
      tos_acceptance: { date: payload.tos_acceptance?.date, ip },
    });
  }
}

export async function getPayoutSetup(userId: string, clientIp = ""): Promise<PayoutSetup> {
  const wallet = await ensureWallet(userId);
  if (!wallet.stripeConnectAccountId || !stripeConfigured) {
    return { payoutsEnabled: false, identityDue: false, bankLinked: false, instantEligible: false };
  }

  const stripe = requireStripe();
  let account = await stripe.accounts.retrieve(wallet.stripeConnectAccountId, {
    expand: ["external_accounts"],
  });
  const destinations = account.external_accounts?.data ?? [];
  let bankLinked = hasPayoutDestination(destinations);
  if (bankLinked && profileFieldsDue(identityFieldsDue(account))) {
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    await completeRecipientProfile(wallet.stripeConnectAccountId, {
      name: user?.name ?? "",
      email: user?.email ?? "",
      ip: clientIp,
    }).catch(() => undefined);
    account = await stripe.accounts.retrieve(wallet.stripeConnectAccountId, {
      expand: ["external_accounts"],
    });
    bankLinked = hasPayoutDestination(account.external_accounts?.data ?? []);
  }
  const identityDue = !account.payouts_enabled && identityFieldsDue(account).length > 0;
  const instantEligible = Boolean(instantPayoutDestination(account.external_accounts?.data ?? []));
  const payoutsEnabled = Boolean(account.payouts_enabled) && bankLinked;
  if (payoutsEnabled !== wallet.payoutsEnabled) {
    await db
      .update(wallets)
      .set({ payoutsEnabled, updatedAt: new Date() })
      .where(eq(wallets.userId, userId));
  }
  return { payoutsEnabled, identityDue, bankLinked, instantEligible };
}

export async function refreshPayoutsEnabled(userId: string) {
  const setup = await getPayoutSetup(userId);
  const wallet = await ensureWallet(userId);
  return { ...wallet, payoutsEnabled: setup.payoutsEnabled };
}

export async function refreshPayoutsForConnectAccount(accountId: string) {
  const [wallet] = await db
    .select()
    .from(wallets)
    .where(eq(wallets.stripeConnectAccountId, accountId))
    .limit(1);
  if (!wallet) {
    return;
  }
  await getPayoutSetup(wallet.userId);
}

export async function createOnboardingLink(userId: string, email: string, name: string, publicOrigin: string) {
  const wallet = await ensureRecipientAccount(userId, email, name);
  if (!wallet.stripeConnectAccountId) {
    throw new HttpError(502, "Could not start identity check");
  }
  if (!publicOrigin.startsWith("https://")) {
    throw new HttpError(400, "Identity check needs the public HTTPS API");
  }

  const stripe = requireStripe();
  try {
    const link = await stripe.v2.core.accountLinks.create({
      account: wallet.stripeConnectAccountId,
      use_case: {
        type: "account_onboarding",
        account_onboarding: {
          configurations: ["recipient"],
          return_url: `${publicOrigin}/wallet/onboarding-return`,
          refresh_url: `${publicOrigin}/wallet/onboarding-refresh`,
          collection_options: { fields: "currently_due" },
        },
      },
    });
    if (!link.url) {
      throw new HttpError(502, "Could not start identity check");
    }
    return { url: link.url };
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    throw new HttpError(502, stripeMessage(error, "Could not start identity check"));
  }
}

export async function withdraw(userId: string, amountCents: number) {
  const wallet = await refreshPayoutsEnabled(userId);
  assertWithdrawAmount(amountCents, wallet.availableCents, wallet.payoutsEnabled);
  const stripe = requireStripe();
  if (!wallet.stripeConnectAccountId) {
    throw new HttpError(400, "Link a bank account before cashing out");
  }

  const account = await stripe.accounts.retrieve(wallet.stripeConnectAccountId, {
    expand: ["external_accounts"],
  });
  const destination = instantPayoutDestination(account.external_accounts?.data ?? []);

  await backfillChargeIds(stripe);

  let slices: ChargeSlice[] = [];
  let remainder = 0;
  const txnId = await db.transaction(async (tx) => {
    const funders = await tx
      .select()
      .from(walletTxns)
      .where(
        and(
          eq(walletTxns.status, "posted"),
          or(eq(walletTxns.kind, "deposit"), eq(walletTxns.kind, "transfer_out")),
          isNotNull(walletTxns.stripeChargeId)
        )
      )
      .orderBy(asc(walletTxns.createdAt))
      .for("update");

    const allocated = takeChargeSources(
      funders.map((row) => ({
        id: row.id,
        chargeId: row.stripeChargeId!,
        amountCents: Math.abs(row.amountCents),
        usedCents: row.stripeChargeUsedCents,
      })),
      amountCents
    );
    slices = allocated.slices;
    remainder = allocated.remainder;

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

    for (const slice of slices) {
      await tx
        .update(walletTxns)
        .set({
          stripeChargeUsedCents: sql`${walletTxns.stripeChargeUsedCents} + ${slice.amount}`,
        })
        .where(eq(walletTxns.id, slice.id));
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

  if (remainder > 0) {
    const available = await platformAvailableUsd(stripe);
    if (available < remainder) {
      await rollbackWithdraw(userId, txnId, amountCents, slices);
      throw new HttpError(
        409,
        "Card deposits can cash out instantly. This amount still needs settled Stripe funds. Your balance is still in your wallet."
      );
    }
  }

  try {
    const { transfer, created, payoutAmount } = await sendInstantPayout({
      stripe,
      userId,
      txnId,
      amountCents,
      connectId: wallet.stripeConnectAccountId,
      destination,
      slices,
    });
    if (payoutAmount < amountCents) {
      const leftover = amountCents - payoutAmount;
      await db.transaction(async (tx) => {
        await tx
          .update(wallets)
          .set({
            availableCents: sql`${wallets.availableCents} + ${leftover}`,
            pendingCents: sql`GREATEST(${wallets.pendingCents} - ${leftover}, 0)`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.userId, userId));
        await tx
          .update(walletTxns)
          .set({ amountCents: -payoutAmount })
          .where(eq(walletTxns.id, txnId));
      });
    }
    await db
      .update(walletTxns)
      .set({ stripeTransferId: transfer.id, stripePayoutId: created.id })
      .where(eq(walletTxns.id, txnId));
    if (created.status === "paid") {
      await applyPayoutResult(created.id, true);
    } else if (created.status === "failed" || created.status === "canceled") {
      await applyPayoutResult(created.id, false);
    }
  } catch (error) {
    await rollbackWithdraw(userId, txnId, amountCents, slices);
    if (error instanceof HttpError) {
      throw error;
    }
    throw new HttpError(
      502,
      instantPayoutFailure(stripeMessage(error, "Cash out failed. Your balance was put back."))
    );
  }

  return { ok: true, status: "pending" as const };
}

async function backfillChargeIds(stripe: Stripe) {
  const rows = await db
    .select()
    .from(walletTxns)
    .where(
      and(
        eq(walletTxns.status, "posted"),
        or(eq(walletTxns.kind, "deposit"), eq(walletTxns.kind, "transfer_out")),
        isNull(walletTxns.stripeChargeId),
        isNotNull(walletTxns.stripePaymentIntentId)
      )
    );
  for (const row of rows) {
    const intent = await stripe.paymentIntents.retrieve(row.stripePaymentIntentId!);
    const chargeId = chargeIdFromIntent(intent);
    if (chargeId) {
      await db.update(walletTxns).set({ stripeChargeId: chargeId }).where(eq(walletTxns.id, row.id));
    }
  }
}

async function sendInstantPayout(input: {
  stripe: Stripe;
  userId: string;
  txnId: string;
  amountCents: number;
  connectId: string;
  destination: string | null;
  slices: ChargeSlice[];
}) {
  const transferIds: string[] = [];
  const sourced = input.slices.reduce((sum, slice) => sum + slice.amount, 0);
  const remainder = input.amountCents - sourced;
  try {
    for (const slice of input.slices) {
      const transfer = await input.stripe.transfers.create({
        amount: slice.amount,
        currency: "usd",
        destination: input.connectId,
        source_transaction: slice.chargeId,
        metadata: { userId: input.userId, walletTxnId: input.txnId },
      });
      transferIds.push(transfer.id);
    }
    if (remainder > 0) {
      const transfer = await input.stripe.transfers.create({
        amount: remainder,
        currency: "usd",
        destination: input.connectId,
        metadata: { userId: input.userId, walletTxnId: input.txnId },
      });
      transferIds.push(transfer.id);
    }
    const balance = await input.stripe.balance.retrieve(
      { expand: ["instant_available.net_available"] },
      { stripeAccount: input.connectId }
    );
    const plan = pickInstantPayout(
      balance.instant_available ?? [],
      input.amountCents,
      input.destination
    );
    if (!plan || plan.amount <= 0) {
      throw new HttpError(
        409,
        "Instant cash-out isn’t available for this payout method yet. Add a debit card. Your balance is still in your wallet."
      );
    }
    const created = await input.stripe.payouts.create(
      {
        amount: plan.amount,
        currency: "usd",
        method: "instant",
        ...(plan.destination ? { destination: plan.destination } : {}),
        metadata: { userId: input.userId, walletTxnId: input.txnId },
      },
      { stripeAccount: input.connectId }
    );
    return { transfer: { id: transferIds[0] ?? "" }, created, payoutAmount: plan.amount };
  } catch (error) {
    for (const id of transferIds) {
      await input.stripe.transfers.createReversal(id).catch(() => undefined);
    }
    throw error;
  }
}

async function rollbackWithdraw(
  userId: string,
  txnId: string,
  amountCents: number,
  slices: ChargeSlice[]
) {
  await db.transaction(async (tx) => {
    await tx
      .update(wallets)
      .set({
        availableCents: sql`${wallets.availableCents} + ${amountCents}`,
        pendingCents: sql`GREATEST(${wallets.pendingCents} - ${amountCents}, 0)`,
        updatedAt: new Date(),
      })
      .where(eq(wallets.userId, userId));
    for (const slice of slices) {
      await tx
        .update(walletTxns)
        .set({
          stripeChargeUsedCents: sql`GREATEST(${walletTxns.stripeChargeUsedCents} - ${slice.amount}, 0)`,
        })
        .where(eq(walletTxns.id, slice.id));
    }
    await tx.update(walletTxns).set({ status: "failed" }).where(eq(walletTxns.id, txnId));
  });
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
  const chargeId = chargeIdFromIntent(intent);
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
        if (chargeId && !existing.stripeChargeId) {
          await tx
            .update(walletTxns)
            .set({ stripeChargeId: chargeId })
            .where(eq(walletTxns.id, existing.id));
        }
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
          stripeChargeId: chargeId,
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
      await applyDepositSucceeded(intent.id, intent.amount, userId, chargeIdFromIntent(intent));
    }
    return;
  }

  if (event.type === "payout.paid") {
    await applyPayoutResult(event.data.object.id, true);
    return;
  }

  if (event.type === "payout.failed") {
    await applyPayoutResult(event.data.object.id, false);
    return;
  }

  if (event.type === "account.updated" || event.type.includes("account[requirements]")) {
    const accountId = (event.data.object as { id?: string }).id;
    if (accountId) {
      await refreshPayoutsForConnectAccount(accountId);
    }
  }
}
