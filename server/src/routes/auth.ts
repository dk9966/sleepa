import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { findOrCreateOAuthUser, verifyAppleIdentityToken, verifyGoogleIdToken } from "../auth/oauth.js";
import { hashPassword, verifyPassword } from "../auth/passwords.js";
import { clearSession, createSession, publicUser, requireUser, userFromRequest } from "../auth/session.js";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { appleAuthConfigured, googleAuthConfigured } from "../env.js";
import { HttpError } from "../lib/http.js";
import { ensureWallet } from "../services/wallet.js";

export const authRoutes = new Hono();

const credentials = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8),
});

authRoutes.get("/providers", (c) =>
  c.json({
    apple: appleAuthConfigured,
    google: googleAuthConfigured,
  })
);

authRoutes.post("/register", async (c) => {
  const body = credentials
    .extend({
      name: z.string().min(1),
      timezone: z.string().min(1).default("America/New_York"),
    })
    .parse(await c.req.json());

  const email = body.email.toLowerCase().trim();
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    throw new HttpError(409, "An account with that email already exists");
  }

  const [user] = await db
    .insert(users)
    .values({
      email,
      name: body.name.trim(),
      passwordHash: await hashPassword(body.password),
      timezone: body.timezone,
    })
    .returning();

  await ensureWallet(user.id);
  const token = await createSession(c, user.id);
  return c.json({ token, user: publicUser(user) });
});

authRoutes.post("/login", async (c) => {
  const body = credentials.parse(await c.req.json());
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, body.email.toLowerCase().trim()))
    .limit(1);

  if (!user?.passwordHash || !(await verifyPassword(body.password, user.passwordHash))) {
    throw new HttpError(401, "Wrong email or password");
  }

  const token = await createSession(c, user.id);
  return c.json({ token, user: publicUser(user) });
});

authRoutes.post("/apple", async (c) => {
  const body = z
    .object({
      identityToken: z.string().min(1),
      name: z.string().optional(),
      email: z.string().email().optional(),
      timezone: z.string().min(1).optional(),
    })
    .parse(await c.req.json());

  const claims = await verifyAppleIdentityToken(body.identityToken);
  const user = await findOrCreateOAuthUser({
    provider: "apple",
    subject: claims.subject,
    email: body.email ?? claims.email,
    name: body.name,
    timezone: body.timezone,
  });
  const token = await createSession(c, user.id);
  return c.json({ token, user: publicUser(user) });
});

authRoutes.post("/google", async (c) => {
  const body = z
    .object({
      idToken: z.string().min(1),
      timezone: z.string().min(1).optional(),
    })
    .parse(await c.req.json());

  const claims = await verifyGoogleIdToken(body.idToken);
  const user = await findOrCreateOAuthUser({
    provider: "google",
    subject: claims.subject,
    email: claims.email,
    name: claims.name,
    timezone: body.timezone,
  });
  const token = await createSession(c, user.id);
  return c.json({ token, user: publicUser(user) });
});

authRoutes.post("/logout", async (c) => {
  await clearSession(c);
  return c.json({ ok: true });
});

authRoutes.get("/me", async (c) => {
  const user = await userFromRequest(c);
  if (!user) {
    return c.json({ user: null });
  }
  return c.json({ user: publicUser(user) });
});

authRoutes.patch("/me", async (c) => {
  const user = await requireUser(c);
  const body = z
    .object({
      timezone: z.string().min(1).optional(),
      venmoHandle: z.string().nullable().optional(),
      cashAppHandle: z.string().nullable().optional(),
      name: z.string().min(1).optional(),
    })
    .parse(await c.req.json());

  const [updated] = await db
    .update(users)
    .set({
      timezone: body.timezone ?? user.timezone,
      venmoHandle: body.venmoHandle === undefined ? user.venmoHandle : body.venmoHandle,
      cashAppHandle: body.cashAppHandle === undefined ? user.cashAppHandle : body.cashAppHandle,
      name: body.name ?? user.name,
    })
    .where(eq(users.id, user.id))
    .returning();

  return c.json({ user: publicUser(updated) });
});
