import { Hono } from "hono";
import { z } from "zod";
import { requireUser } from "../auth/session.js";
import { env, publicApiOrigin } from "../env.js";
import { HttpError, requestClientIp } from "../lib/http.js";
import {
  confirmBankLink,
  confirmDeposit,
  confirmPayoutCard,
  confirmTransfer,
  createBankLinkSession,
  createDepositIntent,
  createOnboardingLink,
  createTransferIntent,
  getPayoutSetup,
  getWalletView,
  handleStripeEvent,
  lookupPayee,
  requireStripe,
  transferFromWallet,
  withdraw,
} from "../services/wallet.js";

export const walletRoutes = new Hono();

walletRoutes.get("/", async (c) => {
  const user = await requireUser(c);
  return c.json(await getWalletView(user.id, requestClientIp(c.req.raw.headers)));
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

walletRoutes.post("/bank-session", async (c) => {
  const user = await requireUser(c);
  return c.json(await createBankLinkSession(user.id, user.email, user.name));
});

walletRoutes.post("/bank-confirm", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ setupIntentId: z.string().min(1) }).parse(await c.req.json());
  return c.json(await confirmBankLink(user.id, body.setupIntentId, requestClientIp(c.req.raw.headers)));
});

walletRoutes.post("/payout-card", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ token: z.string().min(1) }).parse(await c.req.json());
  return c.json(await confirmPayoutCard(user.id, body.token, requestClientIp(c.req.raw.headers)));
});

walletRoutes.post("/connect-status", async (c) => {
  const user = await requireUser(c);
  return c.json(await getPayoutSetup(user.id, requestClientIp(c.req.raw.headers)));
});

walletRoutes.post("/onboarding-link", async (c) => {
  const user = await requireUser(c);
  return c.json(await createOnboardingLink(user.id, user.email, user.name, publicApiOrigin(c.req.url)));
});

walletRoutes.get("/onboarding-return", (c) => {
  return c.redirect(`${env.MOBILE_APP_SCHEME}://wallet/payout`);
});

walletRoutes.get("/onboarding-refresh", (c) => {
  return c.redirect(`${env.MOBILE_APP_SCHEME}://wallet/payout?refresh=1`);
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
  const secrets = [env.STRIPE_WEBHOOK_SECRET, env.STRIPE_CONNECT_WEBHOOK_SECRET].filter(Boolean);
  let event;
  for (const secret of secrets) {
    try {
      event = stripe.webhooks.constructEvent(raw, signature, secret);
      break;
    } catch {
      // try the Connect signing secret next
    }
  }
  if (!event) {
    throw new HttpError(400, "Invalid Stripe signature");
  }
  await handleStripeEvent(event);
  return c.json({ ok: true });
});
