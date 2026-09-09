import { Hono } from "hono";
import { z } from "zod";
import { requireUser } from "../auth/session.js";
import { env } from "../env.js";
import { HttpError } from "../lib/http.js";
import {
  confirmDeposit,
  confirmTransfer,
  createConnectOnboardingLink,
  createDepositIntent,
  createTransferIntent,
  getWalletView,
  handleStripeEvent,
  lookupPayee,
  refreshPayoutsEnabled,
  requireStripe,
  transferFromWallet,
  withdraw,
} from "../services/wallet.js";

export const walletRoutes = new Hono();

walletRoutes.get("/", async (c) => {
  const user = await requireUser(c);
  return c.json(await getWalletView(user.id));
});

walletRoutes.post("/deposit-intent", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ amountCents: z.number().int() }).parse(await c.req.json());
  return c.json(await createDepositIntent(user.id, body.amountCents));
});

walletRoutes.post("/deposit-confirm", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ paymentIntentId: z.string().min(1) }).parse(await c.req.json());
  return c.json(await confirmDeposit(user.id, body.paymentIntentId));
});

walletRoutes.post("/connect-link", async (c) => {
  const user = await requireUser(c);
  return c.json(await createConnectOnboardingLink(user.id, user.email));
});

walletRoutes.post("/connect-status", async (c) => {
  const user = await requireUser(c);
  const wallet = await refreshPayoutsEnabled(user.id);
  return c.json({ payoutsEnabled: wallet.payoutsEnabled });
});

walletRoutes.post("/withdraw", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ amountCents: z.number().int() }).parse(await c.req.json());
  return c.json(await withdraw(user.id, body.amountCents));
});

walletRoutes.post("/payee", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ email: z.string().min(1) }).parse(await c.req.json());
  return c.json(await lookupPayee(user.id, body.email));
});

walletRoutes.post("/transfer", async (c) => {
  const user = await requireUser(c);
  const body = z
    .object({ toUserId: z.string().uuid(), amountCents: z.number().int() })
    .parse(await c.req.json());
  return c.json(await transferFromWallet(user.id, body.toUserId, body.amountCents));
});

walletRoutes.post("/transfer-intent", async (c) => {
  const user = await requireUser(c);
  const body = z
    .object({ toUserId: z.string().uuid(), amountCents: z.number().int() })
    .parse(await c.req.json());
  return c.json(await createTransferIntent(user.id, body.toUserId, body.amountCents));
});

walletRoutes.post("/transfer-confirm", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ paymentIntentId: z.string().min(1) }).parse(await c.req.json());
  return c.json(await confirmTransfer(user.id, body.paymentIntentId));
});

walletRoutes.post("/stripe-webhook", async (c) => {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new HttpError(400, "Stripe webhooks are not configured");
  }
  const raw = await c.req.text();
  const signature = c.req.header("stripe-signature");
  if (!signature) {
    throw new HttpError(400, "Missing Stripe signature");
  }
  const stripe = requireStripe();
  let event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw new HttpError(400, "Invalid Stripe signature");
  }
  await handleStripeEvent(event);
  return c.json({ ok: true });
});
